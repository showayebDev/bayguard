import { Elysia, t } from "elysia";
import { and, eq } from "drizzle-orm";
import { db } from "../db/db";
import {
  auditLogs,
  junctionQueues,
  junctions,
  telemetryEvents,
} from "../db/schema";
import { junctionRunner } from "../engine/runner";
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
    const result = await junctionRunner.withJunctionLock(
      junctionId,
      async (): Promise<TelemetryResult> => {
        const [existingEvent] = await db
          .select()
          .from(telemetryEvents)
          .where(eq(telemetryEvents.eventId, body.event_id))
          .limit(1);

        if (existingEvent) {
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

        const [junction] = await db
          .select()
          .from(junctions)
          .where(eq(junctions.id, junctionId))
          .limit(1);

        if (!junction) {
          return {
            kind: "not_found" as const,
            body: {
              ok: false,
              error: `Junction '${junctionId}' not found`,
            },
          };
        }

        const [queueRow] = await db
          .select()
          .from(junctionQueues)
          .where(
            and(
              eq(junctionQueues.junctionId, junctionId),
              eq(junctionQueues.direction, body.direction)
            )
          )
          .limit(1);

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
          await db.insert(telemetryEvents).values({
            eventId: body.event_id,
            junctionId,
            vehicleId: body.vehicle_id,
            vehicleType: body.vehicle_type,
            direction: body.direction,
            eventType: body.event_type,
            sequenceNo: body.sequence_no,
            eventTimestamp: parsedTime,
            processingStatus: "OUT_OF_ORDER_IGNORED",
          });

          await db.insert(auditLogs).values({
            junctionId,
            eventType: "TELEMETRY_OUT_OF_ORDER",
            direction: body.direction,
            mode: junction.mode,
            actor: "TELEMETRY_INGEST",
            summary: `Ignored out-of-order seq ${body.sequence_no} (last: ${queueRow.lastSequenceNo}) for ${body.vehicle_id}`,
            metadata: { event_id: body.event_id, sequence_no: body.sequence_no },
          });

          return {
            kind: "ok" as const,
            body: {
              ok: true,
              status: "OUT_OF_ORDER_IGNORED",
              event_id: body.event_id,
            },
          };
        }

        const delta = body.event_type === "VEHICLE_ARRIVED" ? 1 : -1;
        const nextCount = Math.max(0, queueRow.queueCount + delta);
        const priorityRank = {
          EMERGENCY: 4,
          TRUCK: 3,
          FORKLIFT: 2,
          EMPLOYEE_VEHICLE: 1,
        };

        let nextHighest = queueRow.highestPriorityVehicle;
        if (nextCount === 0) {
          nextHighest = null;
        } else if (body.event_type === "VEHICLE_ARRIVED") {
          if (
            !nextHighest ||
            priorityRank[body.vehicle_type] > priorityRank[nextHighest]
          ) {
            nextHighest = body.vehicle_type;
          }
        }

        await db
          .update(junctionQueues)
          .set({
            queueCount: nextCount,
            highestPriorityVehicle: nextHighest,
            oldestArrivalAt:
              body.event_type === "VEHICLE_ARRIVED" && queueRow.queueCount === 0
                ? parsedTime
                : nextCount === 0
                ? null
                : queueRow.oldestArrivalAt,
            lastSequenceNo: body.sequence_no,
            updatedAt: new Date(),
          })
          .where(eq(junctionQueues.id, queueRow.id));

        await db.insert(telemetryEvents).values({
          eventId: body.event_id,
          junctionId,
          vehicleId: body.vehicle_id,
          vehicleType: body.vehicle_type,
          direction: body.direction,
          eventType: body.event_type,
          sequenceNo: body.sequence_no,
          eventTimestamp: parsedTime,
          processingStatus: "APPLIED",
        });

        await db.insert(auditLogs).values({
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
        });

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
      }
    );

    if (result.kind === "not_found") {
      return status(404, result.body);
    }

    if (emergencyArrival) {
      await junctionRunner.handleEmergencyArrival(junctionId, body.direction);
    }

    return result.body;
  }
);