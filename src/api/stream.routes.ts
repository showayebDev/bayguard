import { Elysia, t } from "elysia";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "../db/db";
import {
  activeVehicles,
  auditLogs,
  junctionQueues,
  junctions,
} from "../db/schema";

const STREAM_INTERVAL_MS = 500;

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
  ({ query, request }) => {
    const encoder = new TextEncoder();
    let timer: ReturnType<typeof setInterval> | null = null;
    let lastFingerprint = "";

    const stream = new ReadableStream({
      async start(controller) {
        const sendEvent = (event: string, data: unknown) => {
          const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
          controller.enqueue(encoder.encode(payload));
        };

        const pushSnapshot = async (force = false) => {
          try {
            const targetId = query.junction_id;

            const allJunctions = await db.select().from(junctions);
            const activeJunction = targetId
              ? allJunctions.find((j) => j.id === targetId) ?? null
              : allJunctions[0] ?? null;

            if (!activeJunction) {
              if (force) {
                sendEvent("error", {
                  ok: false,
                  error: targetId
                    ? `Junction '${targetId}' not found`
                    : "No junctions configured",
                });
              }
              return;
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

            if (force || fingerprint !== lastFingerprint) {
              lastFingerprint = fingerprint;
              sendEvent("state", {
                ok: true,
                timestamp: new Date().toISOString(),
                junctions: allJunctions,
                junction: activeJunction,
                queues,
                active_vehicles: vehicles,
                recent_logs: recentLogs,
              });
            }
          } catch (err) {
            console.error("SSE snapshot push failed:", err);
          }
        };

        // Send initial state immediately upon connection
        await pushSnapshot(true);

        // Poll SQLite state every 500ms and push diffs without page reload
        timer = setInterval(() => {
          void pushSnapshot(false);
        }, STREAM_INTERVAL_MS);

        // Clean up interval when client disconnects
        request.signal.addEventListener("abort", () => {
          if (timer) {
            clearInterval(timer);
            timer = null;
          }
          try {
            controller.close();
          } catch {
            // Stream already closed
          }
        });
      },
      cancel() {
        if (timer) {
          clearInterval(timer);
          timer = null;
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  }
);