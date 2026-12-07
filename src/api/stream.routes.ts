import { Elysia, sse, t } from "elysia";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "../db/db";
import {
  activeVehicles,
  auditLogs,
  junctionQueues,
  junctions,
} from "../db/schema";

const STREAM_INTERVAL_MS = 500;

function waitForNextTick(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

async function readStreamSnapshot(targetId?: string) {
  const allJunctions = await db.select().from(junctions);
  const activeJunction = targetId
    ? allJunctions.find((j) => j.id === targetId) ?? null
    : allJunctions[0] ?? null;

  if (!activeJunction) {
    return {
      kind: "missing" as const,
      error: targetId
        ? `Junction '${targetId}' not found`
        : "No junctions configured",
    };
  }

  const queues = await db
    .select()
    .from(junctionQueues)
    .where(eq(junctionQueues.junctionId, activeJunction.id));

  const vehicles = await db
    .select()
    .from(activeVehicles)
    .where(eq(activeVehicles.junctionId, activeJunction.id))
    .orderBy(asc(activeVehicles.id));

  const recentLogs = await db
    .select()
    .from(auditLogs)
    .where(eq(auditLogs.junctionId, activeJunction.id))
    .orderBy(desc(auditLogs.id))
    .limit(15);

  // Compute lightweight state fingerprint to emit updates only on state change
  const queueSig = queues
    .map((q) => `${q.direction}:${q.queueCount}:${q.lastSequenceNo}`)
    .join("|");
  const vehicleSig = vehicles
    .map((vehicle) => `${vehicle.vehicleId}:${vehicle.direction}:${vehicle.vehicleType}`)
    .join("|");
  const latestLogId = recentLogs[0]?.id ?? 0;
  const fingerprint = `${activeJunction.id}:${activeJunction.version}:${activeJunction.phase}:${activeJunction.mode}:${activeJunction.controllerStatus}:${queueSig}:${vehicleSig}:${latestLogId}:${allJunctions.length}`;

  return {
    kind: "state" as const,
    fingerprint,
    data: {
      ok: true,
      timestamp: new Date().toISOString(),
      junctions: allJunctions,
      junction: activeJunction,
      queues,
      active_vehicles: vehicles,
      recent_logs: recentLogs,
    },
  };
}

export const streamRoutes = new Elysia({ prefix: "/stream" }).get(
  "/",
  {
    query: t.Object({
      junction_id: t.Optional(
        t.String({ minLength: 1, examples: ["junction-a"] })
      ),
    }, {
      examples: [{ junction_id: "junction-a" }],
    }),
    response: {
      200: t.Any({
        examples: [
          "event: error\ndata: {\"ok\":false,\"error\":\"Junction 'junction-a' not found\"}\n\n",
        ],
      }),
    },
    detail: {
      tags: ["Stream"],
      summary: "Real-time Server-Sent Events (SSE) stream for live junction state",
    },
  },
  async function* ({ query, request, set }) {
    // Headers must be set before the first chunk is yielded in Elysia SSE generators
    set.headers["cache-control"] = "no-cache, no-transform";
    set.headers.connection = "keep-alive";

    let lastFingerprint = "";
    let force = true;

    while (!request.signal.aborted) {
      try {
        const snapshot = await readStreamSnapshot(query.junction_id);

        if (snapshot.kind === "missing") {
          if (force) {
            yield sse({
              event: "error",
              data: {
                ok: false,
                error: snapshot.error,
              },
            });
          }
        } else if (force || snapshot.fingerprint !== lastFingerprint) {
          lastFingerprint = snapshot.fingerprint;
          yield sse({
            event: "state",
            data: snapshot.data,
          });
        }
      } catch (err) {
        console.error("SSE snapshot push failed:", err);
      }

      force = false;
      await waitForNextTick(STREAM_INTERVAL_MS, request.signal);
    }
  }
);