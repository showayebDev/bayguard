import { eq } from "drizzle-orm";
import { db } from "./db";
import {
  auditLogs,
  junctionQueues,
  junctions,
  type Direction,
  type SignalMap,
} from "./schema";

const DEFAULT_JUNCTION_ID = "junction-a";
const DEFAULT_JUNCTION_NAME = "Junction A (Main Logistics Corridor)";

const ALL_RED_SIGNALS: SignalMap = {
  NORTH: "RED",
  SOUTH: "RED",
  EAST: "RED",
  WEST: "RED",
};

const ALL_DIRECTIONS: Direction[] = ["NORTH", "SOUTH", "EAST", "WEST"];

export function ensureDefaultJunctionSeeded(): void {
  const existing = db
    .select({ id: junctions.id })
    .from(junctions)
    .where(eq(junctions.id, DEFAULT_JUNCTION_ID))
    .get();

  if (existing) {
    return;
  }

  db.transaction((tx) => {
    const now = new Date();

    tx.insert(junctions)
      .values({
        id: DEFAULT_JUNCTION_ID,
        name: DEFAULT_JUNCTION_NAME,
        mode: "AUTOMATIC",
        phase: "IDLE",
        activeDirection: null,
        targetDirection: null,
        desiredSignals: { ...ALL_RED_SIGNALS },
        actualSignals: { ...ALL_RED_SIGNALS },
        controllerStatus: "ONLINE",
        version: 1,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    tx.insert(junctionQueues)
      .values(
        ALL_DIRECTIONS.map((direction) => ({
          junctionId: DEFAULT_JUNCTION_ID,
          direction,
          queueCount: 0,
          highestPriorityVehicle: null,
          oldestArrivalAt: null,
          lastServedAt: null,
          lastSequenceNo: 0,
          updatedAt: now,
        }))
      )
      .run();

    tx.insert(auditLogs)
      .values({
        junctionId: DEFAULT_JUNCTION_ID,
        eventType: "JUNCTION_SEEDED",
        direction: "ALL",
        mode: "AUTOMATIC",
        actor: "SYSTEM",
        summary: `Initialized default ${DEFAULT_JUNCTION_NAME} in safe ALL_RED state`,
        metadata: { junction_id: DEFAULT_JUNCTION_ID },
        createdAt: now,
      })
      .run();
  });

  console.log(`🌱 Seeded default junction: ${DEFAULT_JUNCTION_ID}`);
}