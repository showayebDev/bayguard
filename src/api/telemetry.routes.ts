import { Elysia, t } from "elysia";
import { and, eq } from "drizzle-orm";
import { db } from "../db/db";
import {
  activeVehicles,
  auditLogs,
  junctionQueues,
  junctions,
  telemetryEvents,
} from "../db/schema";
import { junctionRunner } from "../engine/runner";
import { VEHICLE_PRIORITY_WEIGHTS } from "../domain/scorer";
import { ErrorResponseSchema } from "./schemas/response.schemas";

const TelemetryBodySchema = t.Object({
  event_id: t.String({ minLength: 1 }),
  junction_id: t.Optional(t.String({ minLength: 1 })),
  vehicle_id: t.String({ minLength: 1 }),
  vehicle_type: t.Union([
    t.Literal("EMERGENCY"),
    t.Literal("TRUCK"),
    t.Literal("FORKLIFT"),
    t.Literal("EMPLOYEE_VEHICLE"),
  ]),
  direction: t.Union([
    t.Literal("NORTH"),
    t.Literal("SOUTH"),
    t.Literal("EAST"),
    t.Literal("WEST"),
  ]),
  event_type: t.Union([
    t.Literal("VEHICLE_ARRIVED"),
    t.Literal("VEHICLE_CLEARED"),
  ]),
  sequence_no: t.Integer({ minimum: 1 }),
  timestamp: t.String({ format: "date-time" }),
}, {
  examples: [
    {
      event_id: "event-001",
      junction_id: "junction-a",
      vehicle_id: "vehicle-42",
      vehicle_type: "TRUCK",
      direction: "NORTH",
      event_type: "VEHICLE_ARRIVED",
      sequence_no: 18,
      timestamp: "2026-12-06T13:59:55.000Z",
    },
  ],
});

type TelemetryResult =
  | {
      kind: "ok";
      body:
        | {
            ok: true;
            status: "DUPLICATE";
            event_id: string;
            message: string;
          }
        | {
            ok: true;
            status: "OUT_OF_ORDER_IGNORED";
            event_id: string;
          }
        | {
            ok: true;
            status: "APPLIED";
            event_id: string;
            direction: "NORTH" | "SOUTH" | "EAST" | "WEST";
            queue_count: number;
          };
    }
  | {
      kind: "not_found";
      body: { ok: false; error: string };
    }
  | {
      kind: "conflict";
      body: { ok: false; code: string; error: string };
    };

export const telemetry = new Elysia({ prefix: "/telemetry" })
  .post(
  "/events",
  {
    body: TelemetryBodySchema,
    response: {
      200: t.Union([
        t.Object({
          ok: t.Literal(true),
          status: t.Literal("DUPLICATE"),
          event_id: t.String(),
          message: t.String(),
        }, {
          examples: [
            {
              ok: true,
              status: "DUPLICATE",
              event_id: "event-001",
              message: "Event already processed",
            },
          ],
        }),
        t.Object({
          ok: t.Literal(true),
          status: t.Literal("OUT_OF_ORDER_IGNORED"),
          event_id: t.String(),
        }, {
          examples: [
            {
              ok: true,
              status: "OUT_OF_ORDER_IGNORED",
              event_id: "event-002",
            },
          ],
        }),
        t.Object({
          ok: t.Literal(true),
          status: t.Literal("APPLIED"),
          event_id: t.String(),
          direction: t.Union([
            t.Literal("NORTH"),
            t.Literal("SOUTH"),
            t.Literal("EAST"),
            t.Literal("WEST"),
          ]),
          queue_count: t.Number(),
        }, {
          examples: [
            {
              ok: true,
              status: "APPLIED",
              event_id: "event-001",
              direction: "NORTH",
              queue_count: 2,
            },
          ],
        }),
      ]),
      400: ErrorResponseSchema,
      404: ErrorResponseSchema,
      409: ErrorResponseSchema,
    },
    detail: {
      tags: ["Telemetry"],
      summary: "Ingest idempotent vehicle arrival and clearance telemetry",
    },
  },
  async ({ body, status }) => {
    const junctionId = body.junction_id ?? "junction-a";
    const parsedTime = new Date(body.timestamp);

    if (Number.isNaN(parsedTime.getTime())) {
      return status(400, { ok: false, error: "Invalid ISO timestamp format" });
    }

    let emergencyArrival = false;
    const result = await junctionRunner.withJunctionLock(junctionId, async () =>
      db.transaction((tx): TelemetryResult => {
        const existingEvent = tx
          .select()
          .from(telemetryEvents)
          .where(eq(telemetryEvents.eventId, body.event_id))
          .get();

        if (existingEvent) {
          if (existingEvent.processingStatus === "REJECTED") {
            return {
              kind: "conflict",
              body: {
                ok: false,
                code: "EVENT_PREVIOUSLY_REJECTED",
                error:
                  "This event ID was previously rejected; correct the event and submit it with a new event_id",
              },
            };
          }

          if (existingEvent.processingStatus === "OUT_OF_ORDER_IGNORED") {
            return {
              kind: "ok" as const,
              body: {
                ok: true,
                status: "OUT_OF_ORDER_IGNORED",
                event_id: body.event_id,
              },
            };
          }

          return {
            kind: "ok" as const,
            body: {
              ok: true,
              status: "DUPLICATE",
              event_id: body.event_id,
              message: "Event already processed",
            },
          };
        }

        const junction = tx
          .select()
          .from(junctions)
          .where(eq(junctions.id, junctionId))
          .get();

        if (!junction) {
          return {
            kind: "not_found" as const,
            body: {
              ok: false,
              error: `Junction '${junctionId}' not found`,
            },
          };
        }

        const queueRow = tx
          .select()
          .from(junctionQueues)
          .where(
            and(
              eq(junctionQueues.junctionId, junctionId),
              eq(junctionQueues.direction, body.direction)
            )
          )
          .get();

        if (!queueRow) {
          return {
            kind: "not_found" as const,
            body: {
              ok: false,
              error: `Queue for direction '${body.direction}' not found`,
            },
          };
        }

        if (body.sequence_no <= queueRow.lastSequenceNo) {
          tx.insert(telemetryEvents).values({
            eventId: body.event_id,
            junctionId,
            vehicleId: body.vehicle_id,
            vehicleType: body.vehicle_type,
            direction: body.direction,
            eventType: body.event_type,
            sequenceNo: body.sequence_no,
            eventTimestamp: parsedTime,
            processingStatus: "OUT_OF_ORDER_IGNORED",
          }).run();

          tx.insert(auditLogs).values({
            junctionId,
            eventType: "TELEMETRY_OUT_OF_ORDER",
            direction: body.direction,
            mode: junction.mode,
            actor: "TELEMETRY_INGEST",
            summary: `Ignored out-of-order seq ${body.sequence_no} (last: ${queueRow.lastSequenceNo}) for ${body.vehicle_id}`,
            metadata: { event_id: body.event_id, sequence_no: body.sequence_no },
          }).run();

          return {
            kind: "ok" as const,
            body: {
              ok: true,
              status: "OUT_OF_ORDER_IGNORED",
              event_id: body.event_id,
            },
          };
        }

        const trackedVehicles = tx
          .select()
          .from(activeVehicles)
          .where(
            and(
              eq(activeVehicles.junctionId, junctionId),
              eq(activeVehicles.direction, body.direction)
            )
          )
          .all();

        if (queueRow.queueCount !== trackedVehicles.length) {
          const error =
            `Queue count for ${body.direction} does not match tracked vehicle records; reconcile this queue before processing telemetry`;
          tx.insert(telemetryEvents).values({
            eventId: body.event_id,
            junctionId,
            vehicleId: body.vehicle_id,
            vehicleType: body.vehicle_type,
            direction: body.direction,
            eventType: body.event_type,
            sequenceNo: body.sequence_no,
            eventTimestamp: parsedTime,
            processingStatus: "REJECTED",
          }).run();

          tx.insert(auditLogs).values({
            junctionId,
            eventType: "TELEMETRY_REJECTED",
            direction: body.direction,
            mode: junction.mode,
            actor: "TELEMETRY_INGEST",
            summary: error,
            metadata: {
              event_id: body.event_id,
              queue_count: queueRow.queueCount,
              tracked_vehicle_count: trackedVehicles.length,
              reason: "QUEUE_RECONCILIATION_REQUIRED",
            },
          }).run();

          return {
            kind: "conflict",
            body: {
              ok: false,
              code: "QUEUE_RECONCILIATION_REQUIRED",
              error,
            },
          };
        }

        const activeVehicle = tx
          .select()
          .from(activeVehicles)
          .where(
            and(
              eq(activeVehicles.junctionId, junctionId),
              eq(activeVehicles.vehicleId, body.vehicle_id)
            )
          )
          .get();

        const rejection =
          body.event_type === "VEHICLE_ARRIVED"
            ? activeVehicle
              ? {
                  code: "VEHICLE_ALREADY_QUEUED",
                  error: `Vehicle '${body.vehicle_id}' is already queued at ${activeVehicle.direction}`,
                }
              : null
            : !activeVehicle
              ? {
                  code: "VEHICLE_NOT_QUEUED",
                  error: `Vehicle '${body.vehicle_id}' is not currently queued`,
                }
              : activeVehicle.direction !== body.direction ||
                  activeVehicle.vehicleType !== body.vehicle_type
                ? {
                    code: "VEHICLE_DETAILS_MISMATCH",
                    error: `Clearance details do not match queued vehicle '${body.vehicle_id}'`,
                  }
                : null;

        if (rejection) {
          tx.insert(telemetryEvents).values({
            eventId: body.event_id,
            junctionId,
            vehicleId: body.vehicle_id,
            vehicleType: body.vehicle_type,
            direction: body.direction,
            eventType: body.event_type,
            sequenceNo: body.sequence_no,
            eventTimestamp: parsedTime,
            processingStatus: "REJECTED",
          }).run();

          tx.insert(auditLogs).values({
            junctionId,
            eventType: "TELEMETRY_REJECTED",
            direction: body.direction,
            mode: junction.mode,
            actor: "TELEMETRY_INGEST",
            summary: rejection.error,
            metadata: {
              event_id: body.event_id,
              vehicle_id: body.vehicle_id,
              sequence_no: body.sequence_no,
              reason: rejection.code,
            },
          }).run();

          return {
            kind: "conflict",
            body: { ok: false, ...rejection },
          };
        }

        if (body.event_type === "VEHICLE_ARRIVED") {
          tx.insert(activeVehicles).values({
            junctionId,
            vehicleId: body.vehicle_id,
            vehicleType: body.vehicle_type,
            direction: body.direction,
            arrivedAt: parsedTime,
          }).run();
        } else {
          tx.delete(activeVehicles)
            .where(
              and(
                eq(activeVehicles.junctionId, junctionId),
                eq(activeVehicles.vehicleId, body.vehicle_id)
              )
            )
            .run();
        }

        const directionVehicles = tx
          .select()
          .from(activeVehicles)
          .where(
            and(
              eq(activeVehicles.junctionId, junctionId),
              eq(activeVehicles.direction, body.direction)
            )
          )
          .all();
        const delta = body.event_type === "VEHICLE_ARRIVED" ? 1 : -1;
        const nextCount = Math.max(0, queueRow.queueCount + delta);
        const priorityByRank = [...directionVehicles].sort(
          (a, b) =>
            VEHICLE_PRIORITY_WEIGHTS[b.vehicleType] -
            VEHICLE_PRIORITY_WEIGHTS[a.vehicleType]
        );
        const isFullyTracked = nextCount === directionVehicles.length;
        const nextHighest =
          nextCount === 0
            ? null
            : isFullyTracked
              ? priorityByRank[0]?.vehicleType ?? null
              : queueRow.highestPriorityVehicle;
        const oldestTrackedArrival = directionVehicles
          .map((vehicle) => vehicle.arrivedAt)
          .sort((a, b) => a.getTime() - b.getTime())[0];

        tx.update(junctionQueues)
          .set({
            queueCount: nextCount,
            highestPriorityVehicle: nextHighest,
            oldestArrivalAt:
              nextCount === 0
                ? null
                : isFullyTracked
                  ? oldestTrackedArrival ?? parsedTime
                  : queueRow.oldestArrivalAt ?? parsedTime,
            lastSequenceNo: body.sequence_no,
            updatedAt: new Date(),
          })
          .where(eq(junctionQueues.id, queueRow.id))
          .run();

        tx.insert(telemetryEvents).values({
          eventId: body.event_id,
          junctionId,
          vehicleId: body.vehicle_id,
          vehicleType: body.vehicle_type,
          direction: body.direction,
          eventType: body.event_type,
          sequenceNo: body.sequence_no,
          eventTimestamp: parsedTime,
          processingStatus: "APPLIED",
        }).run();

        tx.insert(auditLogs).values({
          junctionId,
          eventType: body.event_type,
          direction: body.direction,
          mode: junction.mode,
          actor: body.vehicle_id,
          summary: `${body.vehicle_type} (${body.vehicle_id}) ${body.event_type} at ${body.direction}. Queue: ${nextCount}`,
          metadata: {
            event_id: body.event_id,
            vehicle_type: body.vehicle_type,
            sequence_no: body.sequence_no,
            queue_count: nextCount,
          },
        }).run();

        emergencyArrival =
          body.event_type === "VEHICLE_ARRIVED" &&
          body.vehicle_type === "EMERGENCY";
        return {
          kind: "ok" as const,
          body: {
            ok: true,
            status: "APPLIED",
            event_id: body.event_id,
            direction: body.direction,
            queue_count: nextCount,
          },
        };
      })
    );

    if (result.kind === "not_found") {
      return status(404, result.body);
    }

    if (result.kind === "conflict") {
      return status(409, result.body);
    }

    if (emergencyArrival) {
      await junctionRunner.handleEmergencyArrival(junctionId, body.direction);
    }

    return result.body;
  }
);