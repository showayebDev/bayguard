import { Elysia, t } from "elysia";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "../db/db";
import {
  activeVehicles,
  auditLogs,
  junctionQueues,
  junctions,
  type Direction,
  type JunctionMode,
  type SignalMap,
} from "../db/schema";
import { junctionRunner } from "../engine/runner";
import {
  ActiveVehicleResponseExample,
  ActiveVehicleResponseSchema,
  AuditLogResponseExample,
  AuditLogResponseSchema,
  ErrorResponseSchema,
  JunctionQueueResponseExample,
  JunctionQueueResponseSchema,
  JunctionResponseExample,
  JunctionResponseSchema,
} from "./schemas/response.schemas";

const ALL_RED_SIGNALS: SignalMap = {
  NORTH: "RED",
  SOUTH: "RED",
  EAST: "RED",
  WEST: "RED",
};

const ALL_DIRECTIONS: Direction[] = ["NORTH", "SOUTH", "EAST", "WEST"];

const YELLOW_DURATION_MS = 5_000;
const ALL_RED_DURATION_MS = 2_000;
const DEFAULT_OVERRIDE_TTL_SECONDS = 30;

const CreateJunctionBodySchema = t.Object({
  id: t.String({
    minLength: 2,
    maxLength: 64,
    pattern: "^[a-zA-Z0-9_-]+$",
  }),
  name: t.String({ minLength: 2, maxLength: 100 }),
  initial_controller_status: t.Optional(
    t.Union([t.Literal("ONLINE"), t.Literal("OFFLINE")])
  ),
  operator_id: t.Optional(t.String({ minLength: 1, maxLength: 64 })),
}, {
  examples: [
    {
      id: "junction-a",
      name: "Main Factory Junction",
      initial_controller_status: "ONLINE",
      operator_id: "operator-1",
    },
  ],
});

const CommandBodySchema = t.Object({
  command_id: t.Optional(t.String({ minLength: 1 })),
  command: t.Union([
    t.Literal("MANUAL_GREEN_REQUEST"),
    t.Literal("RETURN_TO_AUTOMATIC"),
  ]),
  direction: t.Optional(
    t.Union([
      t.Literal("NORTH"),
      t.Literal("SOUTH"),
      t.Literal("EAST"),
      t.Literal("WEST"),
    ])
  ),
  duration_seconds: t.Optional(t.Integer({ minimum: 5, maximum: 300 })),
  force_preempt_manual: t.Optional(t.Boolean()),
  operator_id: t.Optional(t.String({ minLength: 1 })),
  reason: t.Optional(t.String({ maxLength: 256 })),
}, {
  examples: [
    {
      command: "MANUAL_GREEN_REQUEST",
      direction: "NORTH",
      duration_seconds: 30,
      operator_id: "operator-1",
      reason: "Clear queued traffic",
    },
    {
      command: "RETURN_TO_AUTOMATIC",
      operator_id: "operator-1",
    },
  ],
});

function buildSignalMapForDirection(
  activeDir: Direction,
  color: "GREEN" | "YELLOW"
): SignalMap {
  return {
    NORTH: activeDir === "NORTH" ? color : "RED",
    SOUTH: activeDir === "SOUTH" ? color : "RED",
    EAST: activeDir === "EAST" ? color : "RED",
    WEST: activeDir === "WEST" ? color : "RED",
  };
}

export const junctionRoutes = new Elysia({ prefix: "/junctions" })
  .get(
    "/",
    {
      response: {
        200: t.Object({
          ok: t.Literal(true),
          junctions: t.Array(JunctionResponseSchema),
        }, {
          examples: [
            { ok: true, junctions: [JunctionResponseExample] },
          ],
        }),
      },
      detail: {
        tags: ["Junctions"],
        summary: "List all configured junctions",
      },
    },
    async () => {
      const list = await db.select().from(junctions);
      return { ok: true, junctions: list };
    }
  )
  .post(
    "/",
    {
      body: CreateJunctionBodySchema,
      response: {
        201: t.Object({
          ok: t.Literal(true),
          junction: JunctionResponseSchema,
          queues: t.Array(JunctionQueueResponseSchema),
        }, {
          examples: [
            {
              ok: true,
              junction: JunctionResponseExample,
              queues: [JunctionQueueResponseExample],
            },
          ],
        }),
        409: ErrorResponseSchema,
      },
      detail: {
        tags: ["Junctions"],
        summary: "Dynamically create and configure a new factory junction",
      },
    },
    async ({ body, status }) => {
      const normalizedId = body.id.trim().toLowerCase();
      return junctionRunner.withJunctionLock(normalizedId, async () => {
      const trimmedName = body.name.trim();
      const actor = body.operator_id?.trim() || "OPERATOR";
      const controllerStatus = body.initial_controller_status ?? "ONLINE";
      const initialMode =
        controllerStatus === "OFFLINE" ? "DEGRADED" : "AUTOMATIC";

      // 1. Check for duplicate junction ID
      const [existing] = await db
        .select({ id: junctions.id })
        .from(junctions)
        .where(eq(junctions.id, normalizedId))
        .limit(1);

      if (existing) {
        return status(409, {
          ok: false,
          code: "JUNCTION_ALREADY_EXISTS",
          error: `Junction '${normalizedId}' already exists`,
        });
      }

  // 2. Atomically create junction, 4 directional queues, and initial audit log
    const result = db.transaction((tx) => {
      const now = new Date();

      const createdJunction = tx
        .insert(junctions)
        .values({
          id: normalizedId,
          name: trimmedName,
          mode: initialMode,
          phase: "IDLE",
          activeDirection: null,
          targetDirection: null,
          desiredSignals: { ...ALL_RED_SIGNALS },
          actualSignals: { ...ALL_RED_SIGNALS },
          controllerStatus,
          version: 1,
          createdAt: now,
          updatedAt: now,
        })
        .returning()
        .get();

      const createdQueues = tx
        .insert(junctionQueues)
        .values(
          ALL_DIRECTIONS.map((direction) => ({
            junctionId: normalizedId,
            direction,
            queueCount: 0,
            highestPriorityVehicle: null,
            oldestArrivalAt: null,
            lastServedAt: null,
            lastSequenceNo: 0,
            updatedAt: now,
          }))
        )
        .returning()
        .all();

      tx.insert(auditLogs)
        .values({
          junctionId: normalizedId,
          eventType: "JUNCTION_CREATED",
          direction: "ALL",
          mode: initialMode,
          actor,
          summary: `Dynamically provisioned '${trimmedName}' (${normalizedId}) in safe ALL_RED state (controller: ${controllerStatus})`,
          metadata: {
            junction_id: normalizedId,
            name: trimmedName,
            initial_controller_status: controllerStatus,
            directions: ALL_DIRECTIONS,
          },
          createdAt: now,
        })
        .run();

      return {
        junction: createdJunction,
        queues: createdQueues,
      };
    });
      return status(201, {
        ok: true,
        junction: result.junction,
        queues: result.queues,
      });
      });
    }
  )
  .get(
    "/:id",
    {
      params: t.Object({
        id: t.String({ minLength: 1, examples: ["junction-a"] }),
      }, {
        examples: [{ id: "junction-a" }],
      }),
      response: {
        200: t.Object({
          ok: t.Literal(true),
          junction: JunctionResponseSchema,
          queues: t.Array(JunctionQueueResponseSchema),
          active_vehicles: t.Array(ActiveVehicleResponseSchema),
        }, {
          examples: [
            {
              ok: true,
              junction: JunctionResponseExample,
              queues: [JunctionQueueResponseExample],
              active_vehicles: [ActiveVehicleResponseExample],
            },
          ],
        }),
        404: ErrorResponseSchema,
      },
      detail: {
        tags: ["Junctions"],
        summary: "Get current state and directional queues for a junction",
      },
    },
    async ({ params: { id }, status }) => {
      const [junction] = await db
        .select()
        .from(junctions)
        .where(eq(junctions.id, id))
        .limit(1);

      if (!junction) {
        return status(404, { ok: false, error: `Junction '${id}' not found` });
      }

      const queues = await db
        .select()
        .from(junctionQueues)
        .where(eq(junctionQueues.junctionId, id));

      const activeVehicleRows = await db
        .select()
        .from(activeVehicles)
        .where(eq(activeVehicles.junctionId, id))
        .orderBy(asc(activeVehicles.id));

      return {
        ok: true,
        junction,
        queues,
        active_vehicles: activeVehicleRows,
      };
    }
  )
  .post(
    "/:id/commands",
    {
      params: t.Object({
        id: t.String({ minLength: 1, examples: ["junction-a"] }),
      }, {
        examples: [{ id: "junction-a" }],
      }),
      body: CommandBodySchema,
      response: {
        200: t.Union([
          t.Object({
            ok: t.Literal(true),
            status: t.Literal("NO_OP"),
            message: t.String(),
            junction: JunctionResponseSchema,
          }, {
            examples: [
              {
                ok: true,
                status: "NO_OP",
                message: "Junction is already in AUTOMATIC mode",
                junction: JunctionResponseExample,
              },
            ],
          }),
          t.Object({
            ok: t.Literal(true),
            status: t.Union([
              t.Literal("APPLIED"),
              t.Literal("EXTENDED"),
              t.Literal("TRANSITION_STARTED"),
            ]),
            command_id: t.String(),
            junction: JunctionResponseSchema,
          }, {
            examples: [
              {
                ok: true,
                status: "TRANSITION_STARTED",
                command_id: "command-002",
                junction: JunctionResponseExample,
              },
            ],
          }),
        ]),
        400: ErrorResponseSchema,
        404: ErrorResponseSchema,
        409: ErrorResponseSchema,
      },
      detail: {
        tags: ["Junctions"],
        summary:
          "Submit operator intent (MANUAL_GREEN_REQUEST or RETURN_TO_AUTOMATIC) with safety arbitration",
      },
    },
    async ({ params: { id }, body, status }) =>
      junctionRunner.withJunctionLock(id, async () => {
      const commandId = body.command_id ?? crypto.randomUUID();
      const actor = body.operator_id ?? "OPERATOR";
      const now = new Date();

      const [junction] = await db
        .select()
        .from(junctions)
        .where(eq(junctions.id, id))
        .limit(1);

      if (!junction) {
        return status(404, {
          ok: false,
          error: `Junction '${id}' not found`,
        });
      }

      // 1. Validate direction requirement for MANUAL_GREEN_REQUEST
      if (body.command === "MANUAL_GREEN_REQUEST" && !body.direction) {
        return status(400, {
          ok: false,
          error: "Field 'direction' is required when command is MANUAL_GREEN_REQUEST",
        });
      }

      // 2. Safety Arbitration: EMERGENCY preemption strictly outranks operator commands
      if (junction.mode === "EMERGENCY") {
        await db.insert(auditLogs).values({
          junctionId: id,
          eventType: "COMMAND_REJECTED",
          direction: body.direction ?? "ALL",
          mode: junction.mode,
          actor,
          summary: `Rejected ${body.command}: active EMERGENCY preemption on ${junction.targetDirection ?? junction.activeDirection}`,
          metadata: { command_id: commandId, command: body.command },
        });

        return status(409, {
          ok: false,
          code: "EMERGENCY_ACTIVE",
          error: "Cannot execute operator command while EMERGENCY preemption is active",
        });
      }

      // 3. Safety Arbitration: DEGRADED / OFFLINE fail-safe state blocks manual green overrides
      if (
        junction.mode === "DEGRADED" ||
        junction.controllerStatus === "OFFLINE"
      ) {
        await db.insert(auditLogs).values({
          junctionId: id,
          eventType: "COMMAND_REJECTED",
          direction: body.direction ?? "ALL",
          mode: junction.mode,
          actor,
          summary: `Rejected ${body.command}: junction is in ${junction.mode} (${junction.controllerStatus}) fail-safe state`,
          metadata: { command_id: commandId, command: body.command },
        });

        return status(409, {
          ok: false,
          code: "FAIL_SAFE_ACTIVE",
          error:
            "Junction is in DEGRADED/OFFLINE fail-safe mode. Controller ACK recovery is required first.",
        });
      }

      // 4. Handle RETURN_TO_AUTOMATIC
      if (body.command === "RETURN_TO_AUTOMATIC") {
        if (junction.mode === "AUTOMATIC") {
          return {
            ok: true,
            status: "NO_OP",
            message: "Junction is already in AUTOMATIC mode",
            junction,
          };
        }

        const [updated] = await db
          .update(junctions)
          .set({
            mode: "AUTOMATIC",
            overrideExpiresAt: null,
            lastCommandId: commandId,
            lastCommandStatus: "PENDING",
            version: junction.version + 1,
            updatedAt: now,
          })
          .where(
            and(
              eq(junctions.id, id),
              eq(junctions.version, junction.version)
            )
          )
          .returning();

        if (!updated) {
          return status(409, {
            ok: false,
            code: "CONCURRENT_MODIFICATION",
            error: "Junction state changed concurrently; please retry command",
          });
        }

        await db.insert(auditLogs).values({
          junctionId: id,
          eventType: "RETURN_TO_AUTOMATIC",
          direction: "ALL",
          mode: "AUTOMATIC",
          actor,
          summary: `Operator (${actor}) returned junction '${id}' to AUTOMATIC mode`,
          metadata: { command_id: commandId, reason: body.reason ?? null },
        });

        return {
          ok: true,
          status: "APPLIED",
          command_id: commandId,
          junction: updated,
        };
      }

      // 5. Handle MANUAL_GREEN_REQUEST
      const requestedDir = body.direction!;
      const ttlSeconds = body.duration_seconds ?? DEFAULT_OVERRIDE_TTL_SECONDS;
      const overrideExpiresAt = new Date(now.getTime() + ttlSeconds * 1000);

      // Policy for conflicting manual commands:
      // If MANUAL mode is already active for a different direction, reject unless force_preempt_manual is true
      const currentManualTarget =
        junction.targetDirection ?? junction.activeDirection;
      if (
        junction.mode === "MANUAL" &&
        currentManualTarget &&
        currentManualTarget !== requestedDir &&
        !body.force_preempt_manual
      ) {
        await db.insert(auditLogs).values({
          junctionId: id,
          eventType: "COMMAND_CONFLICT",
          direction: requestedDir,
          mode: junction.mode,
          actor,
          summary: `Conflicting MANUAL_GREEN_REQUEST for ${requestedDir} rejected while ${currentManualTarget} override is active`,
          metadata: {
            command_id: commandId,
            active_manual_direction: currentManualTarget,
          },
        });

        return status(409, {
          ok: false,
          code: "CONFLICTING_MANUAL_OVERRIDE",
          error: `Manual override is currently active for ${currentManualTarget}. Pass force_preempt_manual: true or send RETURN_TO_AUTOMATIC first.`,
        });
      }

      // If requested direction is already GREEN and steady, extend override TTL without resetting signals
      if (
        junction.phase === "GREEN" &&
        junction.activeDirection === requestedDir &&
        junction.desiredSignals[requestedDir] === "GREEN"
      ) {
        const [extended] = await db
          .update(junctions)
          .set({
            mode: "MANUAL",
            targetDirection: requestedDir,
            overrideExpiresAt,
            lastCommandId: commandId,
            lastCommandStatus: "ACK",
            version: junction.version + 1,
            updatedAt: now,
          })
          .where(
            and(
              eq(junctions.id, id),
              eq(junctions.version, junction.version)
            )
          )
          .returning();

        if (!extended) {
          return status(409, {
            ok: false,
            code: "CONCURRENT_MODIFICATION",
            error: "Junction state changed concurrently; please retry command",
          });
        }

        await db.insert(auditLogs).values({
          junctionId: id,
          eventType: "MANUAL_OVERRIDE_EXTENDED",
          direction: requestedDir,
          mode: "MANUAL",
          actor,
          summary: `Extended MANUAL green hold on ${requestedDir} for ${ttlSeconds}s`,
          metadata: {
            command_id: commandId,
            overrideExpiresAt: overrideExpiresAt.toISOString(),
          },
        });

        return {
          ok: true,
          status: "EXTENDED",
          command_id: commandId,
          junction: extended,
        };
      }

      // Enforce Hard Safety Invariant #2: Never transition GREEN -> GREEN directly.
      // Determine the immediate safe next phase based on current phase.
      let nextPhase = junction.phase;
      let nextDesiredSignals = { ...junction.desiredSignals };
      let nextPhaseEndsAt = junction.phaseEndsAt;

      if (junction.phase === "GREEN" && junction.activeDirection) {
        // Must clear active green via mandatory 5s YELLOW phase first
        nextPhase = "YELLOW";
        nextDesiredSignals = buildSignalMapForDirection(
          junction.activeDirection,
          "YELLOW"
        );
        nextPhaseEndsAt = new Date(now.getTime() + YELLOW_DURATION_MS);
      } else if (junction.phase === "IDLE") {
        // From all-red IDLE, enter mandatory 2s ALL_RED clearance buffer before energizing GREEN
        nextPhase = "ALL_RED";
        nextDesiredSignals = { ...ALL_RED_SIGNALS };
        nextPhaseEndsAt = new Date(now.getTime() + ALL_RED_DURATION_MS);
      }
      // If already in YELLOW or ALL_RED, keep the ongoing clearance countdown intact
      // and update targetDirection so the state machine grants GREEN to requestedDir once ALL_RED completes.

      const [updated] = await db
        .update(junctions)
        .set({
          mode: "MANUAL",
          phase: nextPhase,
          targetDirection: requestedDir,
          desiredSignals: nextDesiredSignals,
          phaseEndsAt: nextPhaseEndsAt,
          overrideExpiresAt,
          lastCommandId: commandId,
          lastCommandStatus: "PENDING",
          version: junction.version + 1,
          updatedAt: now,
        })
        .where(
          and(
            eq(junctions.id, id),
            eq(junctions.version, junction.version)
          )
        )
        .returning();

      if (!updated) {
        return status(409, {
          ok: false,
          code: "CONCURRENT_MODIFICATION",
          error: "Junction state changed concurrently; please retry command",
        });
      }

      await db.insert(auditLogs).values({
        junctionId: id,
        eventType: "MANUAL_GREEN_REQUEST",
        direction: requestedDir,
        mode: "MANUAL",
        actor,
        summary: `Operator (${actor}) requested MANUAL green for ${requestedDir} (transition phase: ${nextPhase}, TTL: ${ttlSeconds}s)`,
        metadata: {
          command_id: commandId,
          transition_phase: nextPhase,
          overrideExpiresAt: overrideExpiresAt.toISOString(),
          reason: body.reason ?? null,
        },
      });

      return {
        ok: true,
        status: "TRANSITION_STARTED",
        command_id: commandId,
        junction: updated,
      };
      })
  )
  .get(
    "/:id/history",
    {
      params: t.Object({
        id: t.String({ minLength: 1, examples: ["junction-a"] }),
      }, {
        examples: [{ id: "junction-a" }],
      }),
      query: t.Object({
        event_type: t.Optional(
          t.String({ minLength: 1, examples: ["VEHICLE_ARRIVED"] })
        ),
        direction: t.Optional(
          t.Enum(
            {
              NORTH: "NORTH",
              SOUTH: "SOUTH",
              EAST: "EAST",
              WEST: "WEST",
              ALL: "ALL",
            },
            { examples: ["NORTH"] }
          )
        ),
        mode: t.Optional(
          t.Enum(
            {
              AUTOMATIC: "AUTOMATIC",
              MANUAL: "MANUAL",
              EMERGENCY: "EMERGENCY",
              DEGRADED: "DEGRADED",
            },
            { examples: ["AUTOMATIC"] }
          )
        ),
        limit: t.Optional(
          t.Numeric({ minimum: 1, maximum: 500, examples: [50] })
        ),
        offset: t.Optional(t.Numeric({ minimum: 0, examples: [0] })),
      }, {
        examples: [
          {
            event_type: "VEHICLE_ARRIVED",
            direction: "NORTH",
            mode: "AUTOMATIC",
            limit: 50,
            offset: 0,
          },
        ],
      }),
      response: {
        200: t.Object({
          ok: t.Literal(true),
          junction_id: t.String(),
          filters: t.Object({
            event_type: t.Nullable(t.String()),
            direction: t.Nullable(
              t.Union([
                t.Literal("NORTH"),
                t.Literal("SOUTH"),
                t.Literal("EAST"),
                t.Literal("WEST"),
                t.Literal("ALL"),
              ])
            ),
            mode: t.Nullable(
              t.Union([
                t.Literal("AUTOMATIC"),
                t.Literal("MANUAL"),
                t.Literal("EMERGENCY"),
                t.Literal("DEGRADED"),
              ])
            ),
          }),
          pagination: t.Object({
            limit: t.Number(),
            offset: t.Number(),
            count: t.Number(),
          }),
          logs: t.Array(AuditLogResponseSchema),
        }, {
          examples: [
            {
              ok: true,
              junction_id: "junction-a",
              filters: {
                event_type: "VEHICLE_ARRIVED",
                direction: "NORTH",
                mode: "AUTOMATIC",
              },
              pagination: { limit: 50, offset: 0, count: 1 },
              logs: [AuditLogResponseExample],
            },
          ],
        }),
        404: ErrorResponseSchema,
      },
      detail: {
        tags: ["Audit"],
        summary: "Retrieve filterable immutable audit logs for a specific junction",
      },
    },
    async ({ params: { id }, query, status }) => {
      const direction = query.direction as Direction | "ALL" | undefined;
      const mode = query.mode as JunctionMode | undefined;

      // 1. Verify junction exists before querying logs
      const [junction] = await db
        .select({ id: junctions.id })
        .from(junctions)
        .where(eq(junctions.id, id))
        .limit(1);

      if (!junction) {
        return status(404, {
          ok: false,
          error: `Junction '${id}' not found`,
        });
      }

      // 2. Build dynamic filter predicates matching audit_logs_filters_idx
      const conditions = [eq(auditLogs.junctionId, id)];

      if (query.event_type) {
        conditions.push(eq(auditLogs.eventType, query.event_type.trim()));
      }
      if (direction) {
        conditions.push(eq(auditLogs.direction, direction));
      }
      if (mode) {
        conditions.push(eq(auditLogs.mode, mode));
      }

      const limit = query.limit ?? 100;
      const offset = query.offset ?? 0;

      // 3. Fetch newest immutable audit entries first
      const logs = await db
        .select()
        .from(auditLogs)
        .where(and(...conditions))
        .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
        .limit(limit)
        .offset(offset);

      return {
        ok: true,
        junction_id: id,
        filters: {
          event_type: query.event_type ?? null,
          direction: direction ?? null,
          mode: mode ?? null,
        },
        pagination: {
          limit,
          offset,
          count: logs.length,
        },
        logs,
      };
    }
  );