import { Elysia, t } from "elysia";
import { and, eq } from "drizzle-orm";
import { db } from "../db/db";
import { auditLogs, junctions, type SignalMap } from "../db/schema";
import { junctionRunner } from "../engine/runner";
import {
  ErrorResponseSchema,
  JunctionResponseExample,
  JunctionResponseSchema,
} from "./schemas/response.schemas";

const ALL_RED_SIGNALS: SignalMap = {
  NORTH: "RED",
  SOUTH: "RED",
  EAST: "RED",
  WEST: "RED",
};

const CONTROLLER_ACK_TIMEOUT_MS = 3_000;

const ControllerAckBodySchema = t.Object({
  junction_id: t.String({ minLength: 1 }),
  command_id: t.Optional(t.String({ minLength: 1 })),
  response: t.Union([
    t.Literal("ACK"),
    t.Literal("NACK"),
    t.Literal("OFFLINE"),
    t.Literal("DELAYED_ACK"),
  ]),
  delay_ms: t.Optional(t.Integer({ minimum: 1, maximum: 30_000 })),
  reason: t.Optional(t.String({ maxLength: 256 })),
}, {
  examples: [
    {
      junction_id: "junction-a",
      command_id: "command-001",
      response: "ACK",
    },
    {
      junction_id: "junction-a",
      command_id: "command-002",
      response: "DELAYED_ACK",
      delay_ms: 1500,
    },
  ],
});

export const controllerRoutes = new Elysia({ prefix: "/controller" })
  .post(
  "/ack",
  {
    body: ControllerAckBodySchema,
    response: {
      200: t.Object({
        ok: t.Literal(true),
        status: t.Union([
          t.Literal("ACK_APPLIED"),
          t.Literal("TIMEOUT_DEGRADED"),
          t.Literal("FAIL_SAFE_TRIGGERED"),
        ]),
        junction: JunctionResponseSchema,
      }, {
        examples: [
          {
            ok: true,
            status: "ACK_APPLIED",
            junction: JunctionResponseExample,
          },
        ],
      }),
      202: t.Object({
        ok: t.Literal(true),
        status: t.Literal("DELAYED_ACK_ACCEPTED"),
        delay_ms: t.Number(),
        command_id: t.String(),
        junction: JunctionResponseSchema,
      }, {
        examples: [
          {
            ok: true,
            status: "DELAYED_ACK_ACCEPTED",
            delay_ms: 1500,
            command_id: "command-001",
            junction: JunctionResponseExample,
          },
        ],
      }),
      404: ErrorResponseSchema,
      409: ErrorResponseSchema,
    },
    detail: {
      tags: ["Controller"],
      summary:
        "Simulate physical PLC controller feedback (ACK, NACK, OFFLINE, DELAYED_ACK)",
    },
  },
  async ({ body, status }) =>
    junctionRunner.withJunctionLock(body.junction_id, async () => {
    const now = new Date();

    const [junction] = await db
      .select()
      .from(junctions)
      .where(eq(junctions.id, body.junction_id))
      .limit(1);

    if (!junction) {
      return status(404, {
        ok: false,
        error: `Junction '${body.junction_id}' not found`,
      });
    }

    // Optional command_id validation if a pending command exists
    if (
      body.command_id &&
      junction.lastCommandId &&
      junction.lastCommandId !== body.command_id
    ) {
      return status(409, {
        ok: false,
        code: "STALE_COMMAND_ID",
        error: `Command '${body.command_id}' does not match latest command '${junction.lastCommandId}'`,
      });
    }

    // 1. Immediate ACK: sync actualSignals with desiredSignals and restore ONLINE status
    if (body.response === "ACK") {
      const recoveredFromDegraded = junction.mode === "DEGRADED";
      const nextMode = recoveredFromDegraded ? "AUTOMATIC" : junction.mode;

      const [updated] = await db
        .update(junctions)
        .set({
          actualSignals: { ...junction.desiredSignals },
          controllerStatus: "ONLINE",
          lastCommandId: body.command_id ?? junction.lastCommandId,
          lastCommandStatus: "ACK",
          mode: nextMode,
          version: junction.version + 1,
          updatedAt: now,
        })
        .where(
          and(
            eq(junctions.id, body.junction_id),
            eq(junctions.version, junction.version)
          )
        )
        .returning();

      if (!updated) {
        return status(409, {
          ok: false,
          code: "CONCURRENT_MODIFICATION",
          error: "Junction state changed concurrently; please retry",
        });
      }

      await db.insert(auditLogs).values({
        junctionId: body.junction_id,
        eventType: recoveredFromDegraded
          ? "CONTROLLER_RECOVERED"
          : "CONTROLLER_ACK",
        direction: "ALL",
        mode: updated.mode,
        actor: "PLC_CONTROLLER",
        summary: recoveredFromDegraded
          ? "Controller ACK received; recovered from DEGRADED to AUTOMATIC"
          : "Controller ACK received; actualSignals synchronized with desiredSignals",
        metadata: {
          command_id: body.command_id ?? junction.lastCommandId ?? null,
          actual_signals: updated.actualSignals,
        },
      });

      return {
        ok: true,
        status: "ACK_APPLIED",
        junction: updated,
      };
    }

    // 2. DELAYED_ACK: non-blocking handling (never sleep inside HTTP handler)
    if (body.response === "DELAYED_ACK") {
      const delayMs = body.delay_ms ?? 1_500;
      const commandId = body.command_id ?? junction.lastCommandId ?? crypto.randomUUID();

      // If delay exceeds safety ACK timeout, enter DEGRADED / FAIL_SAFE immediately
      if (delayMs > CONTROLLER_ACK_TIMEOUT_MS) {
        const [degraded] = await db
          .update(junctions)
          .set({
            mode: "DEGRADED",
            phase: "IDLE",
            activeDirection: null,
            targetDirection: null,
            phaseEndsAt: null,
            desiredSignals: { ...ALL_RED_SIGNALS },
            controllerStatus: "DEGRADED",
            lastCommandId: commandId,
            lastCommandStatus: "TIMEOUT",
            version: junction.version + 1,
            updatedAt: now,
          })
          .where(
            and(
              eq(junctions.id, body.junction_id),
              eq(junctions.version, junction.version)
            )
          )
          .returning();

        if (!degraded) {
          return status(409, {
            ok: false,
            code: "CONCURRENT_MODIFICATION",
            error: "Junction state changed concurrently; please retry",
          });
        }

        await db.insert(auditLogs).values({
          junctionId: body.junction_id,
          eventType: "CONTROLLER_ACK_TIMEOUT",
          direction: "ALL",
          mode: "DEGRADED",
          actor: "PLC_CONTROLLER",
          summary: `Controller ACK delay (${delayMs}ms) exceeded ${CONTROLLER_ACK_TIMEOUT_MS}ms threshold; entered DEGRADED fail-safe`,
          metadata: { command_id: commandId, delay_ms: delayMs },
        });

        return {
          ok: true,
          status: "TIMEOUT_DEGRADED",
          junction: degraded,
        };
      }

      // Within safety threshold: mark PENDING and schedule non-blocking background sync
      const [pending] = await db
        .update(junctions)
        .set({
          lastCommandId: commandId,
          lastCommandStatus: "PENDING",
          version: junction.version + 1,
          updatedAt: now,
        })
        .where(
          and(
            eq(junctions.id, body.junction_id),
            eq(junctions.version, junction.version)
          )
        )
        .returning();

      if (!pending) {
        return status(409, {
          ok: false,
          code: "CONCURRENT_MODIFICATION",
          error: "Junction state changed concurrently; please retry",
        });
      }

      await db.insert(auditLogs).values({
        junctionId: body.junction_id,
        eventType: "CONTROLLER_DELAYED_ACK_SCHEDULED",
        direction: "ALL",
        mode: pending.mode,
        actor: "PLC_CONTROLLER",
        summary: `Scheduled non-blocking controller ACK in ${delayMs}ms`,
        metadata: { command_id: commandId, delay_ms: delayMs },
      });

      setTimeout(() => {
        void junctionRunner.withJunctionLock(body.junction_id, async () => {
          try {
          const [latest] = await db
            .select()
            .from(junctions)
            .where(eq(junctions.id, body.junction_id))
            .limit(1);

          // Abort delayed sync if junction entered DEGRADED/OFFLINE or a newer command superseded it
          if (
            !latest ||
            latest.mode === "DEGRADED" ||
            latest.controllerStatus === "OFFLINE" ||
            latest.lastCommandId !== commandId
          ) {
            return;
          }

          await db
            .update(junctions)
            .set({
              actualSignals: { ...latest.desiredSignals },
              controllerStatus: "ONLINE",
              lastCommandStatus: "ACK",
              version: latest.version + 1,
              updatedAt: new Date(),
            })
            .where(
              and(
                eq(junctions.id, body.junction_id),
                eq(junctions.version, latest.version)
              )
            );

          await db.insert(auditLogs).values({
            junctionId: body.junction_id,
            eventType: "CONTROLLER_DELAYED_ACK_APPLIED",
            direction: "ALL",
            mode: latest.mode,
            actor: "PLC_CONTROLLER",
            summary: `Delayed controller ACK completed after ${delayMs}ms; actualSignals synced`,
            metadata: { command_id: commandId, delay_ms: delayMs },
          });
          } catch (err) {
            console.error("Failed to apply delayed controller ACK:", err);
          }
        });
      }, delayMs);

      return status(202, {
        ok: true,
        status: "DELAYED_ACK_ACCEPTED",
        delay_ms: delayMs,
        command_id: commandId,
        junction: pending,
      });
    }

    // 3. NACK or OFFLINE: enter DEGRADED / FAIL_SAFE immediately and command ALL_RED
    const nextControllerStatus =
      body.response === "OFFLINE" ? "OFFLINE" : "DEGRADED";

    const [failedSafe] = await db
      .update(junctions)
      .set({
        mode: "DEGRADED",
        phase: "IDLE",
        activeDirection: null,
        targetDirection: null,
        phaseEndsAt: null,
        desiredSignals: { ...ALL_RED_SIGNALS },
        controllerStatus: nextControllerStatus,
        lastCommandId: body.command_id ?? junction.lastCommandId,
        lastCommandStatus: body.response,
        version: junction.version + 1,
        updatedAt: now,
      })
      .where(
        and(
          eq(junctions.id, body.junction_id),
          eq(junctions.version, junction.version)
        )
      )
      .returning();

    if (!failedSafe) {
      return status(409, {
        ok: false,
        code: "CONCURRENT_MODIFICATION",
        error: "Junction state changed concurrently; please retry",
      });
    }

    await db.insert(auditLogs).values({
      junctionId: body.junction_id,
      eventType: `CONTROLLER_${body.response}`,
      direction: "ALL",
      mode: "DEGRADED",
      actor: "PLC_CONTROLLER",
      summary: `Controller reported ${body.response}; entered DEGRADED fail-safe mode with desiredSignals = ALL_RED`,
      metadata: {
        command_id: body.command_id ?? junction.lastCommandId ?? null,
        reason: body.reason ?? null,
        desired_signals: failedSafe.desiredSignals,
        actual_signals: failedSafe.actualSignals,
      },
    });

    return {
      ok: true,
      status: "FAIL_SAFE_TRIGGERED",
      junction: failedSafe,
    };
    })
);
