import {
  integer,
  sqliteTable,
  text,
  uniqueIndex,
  index,
} from "drizzle-orm/sqlite-core";

export type Direction = "NORTH" | "SOUTH" | "EAST" | "WEST";
export type SignalColor = "RED" | "YELLOW" | "GREEN";
export type JunctionMode = "AUTOMATIC" | "MANUAL" | "EMERGENCY" | "DEGRADED";
export type TransitionPhase = "IDLE" | "GREEN" | "YELLOW" | "ALL_RED";
export type ControllerStatus = "ONLINE" | "OFFLINE" | "DEGRADED";
export type VehicleType =
  | "EMERGENCY"
  | "TRUCK"
  | "FORKLIFT"
  | "EMPLOYEE_VEHICLE";
export type TelemetryEventType = "VEHICLE_ARRIVED" | "VEHICLE_CLEARED";

export type SignalMap = Record<Direction, SignalColor>;

export const junctions = sqliteTable("junctions", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  mode: text("mode").$type<JunctionMode>().notNull().default("AUTOMATIC"),
  phase: text("phase").$type<TransitionPhase>().notNull().default("IDLE"),
  activeDirection: text("active_direction").$type<Direction | null>(),
  targetDirection: text("target_direction").$type<Direction | null>(),
  desiredSignals: text("desired_signals", { mode: "json" })
    .$type<SignalMap>()
    .notNull(),
  actualSignals: text("actual_signals", { mode: "json" })
    .$type<SignalMap>()
    .notNull(),
  controllerStatus: text("controller_status")
    .$type<ControllerStatus>()
    .notNull()
    .default("ONLINE"),
  lastCommandId: text("last_command_id"),
  lastCommandStatus: text("last_command_status"), // PENDING | ACK | NACK | TIMEOUT | OFFLINE
  overrideExpiresAt: integer("override_expires_at", { mode: "timestamp" }),
  phaseEndsAt: integer("phase_ends_at", { mode: "timestamp" }),
  version: integer("version").notNull().default(1),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const junctionQueues = sqliteTable(
  "junction_queues",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    junctionId: text("junction_id")
      .notNull()
      .references(() => junctions.id, { onDelete: "cascade" }),
    direction: text("direction").$type<Direction>().notNull(),
    queueCount: integer("queue_count").notNull().default(0),
    highestPriorityVehicle: text("highest_priority_vehicle").$type<VehicleType>(),
    oldestArrivalAt: integer("oldest_arrival_at", { mode: "timestamp" }),
    lastServedAt: integer("last_served_at", { mode: "timestamp" }),
    lastSequenceNo: integer("last_sequence_no").notNull().default(0),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    uniqueIndex("junction_queues_junction_direction_idx").on(
      table.junctionId,
      table.direction,
    ),
  ],
);

export const activeVehicles = sqliteTable(
  "active_vehicles",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    junctionId: text("junction_id")
      .notNull()
      .references(() => junctions.id, { onDelete: "cascade" }),
    vehicleId: text("vehicle_id").notNull(),
    vehicleType: text("vehicle_type").$type<VehicleType>().notNull(),
    direction: text("direction").$type<Direction>().notNull(),
    arrivedAt: integer("arrived_at", { mode: "timestamp" }).notNull(),
  },
  (table) => [
    uniqueIndex("active_vehicles_junction_vehicle_idx").on(
      table.junctionId,
      table.vehicleId,
    ),
    index("active_vehicles_junction_direction_idx").on(
      table.junctionId,
      table.direction,
    ),
  ],
);

export const telemetryEvents = sqliteTable(
  "telemetry_events",
  {
    eventId: text("event_id").primaryKey(),
    junctionId: text("junction_id")
      .notNull()
      .references(() => junctions.id, { onDelete: "cascade" }),
    vehicleId: text("vehicle_id").notNull(),
    vehicleType: text("vehicle_type").$type<VehicleType>().notNull(),
    direction: text("direction").$type<Direction>().notNull(),
    eventType: text("event_type").$type<TelemetryEventType>().notNull(),
    sequenceNo: integer("sequence_no").notNull(),
    eventTimestamp: integer("event_timestamp", { mode: "timestamp" }).notNull(),
    processingStatus: text("processing_status").notNull(), // APPLIED | DUPLICATE | OUT_OF_ORDER_IGNORED | REJECTED
    receivedAt: integer("received_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    index("telemetry_events_junction_seq_idx").on(
      table.junctionId,
      table.sequenceNo,
    ),
  ],
);

export const auditLogs = sqliteTable(
  "audit_logs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    junctionId: text("junction_id")
      .notNull()
      .references(() => junctions.id, { onDelete: "cascade" }),
    eventType: text("event_type").notNull(),
    direction: text("direction").$type<Direction | "ALL">(),
    mode: text("mode").$type<JunctionMode>().notNull(),
    actor: text("actor").notNull().default("SYSTEM"),
    summary: text("summary").notNull(),
    metadata: text("metadata", { mode: "json" }).$type<Record<string, unknown>>(),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    index("audit_logs_junction_created_idx").on(
      table.junctionId,
      table.createdAt,
    ),
    index("audit_logs_filters_idx").on(
      table.junctionId,
      table.eventType,
      table.direction,
      table.mode,
    ),
  ],
);

export type Junction = typeof junctions.$inferSelect;
export type NewJunction = typeof junctions.$inferInsert;

export type JunctionQueue = typeof junctionQueues.$inferSelect;
export type NewJunctionQueue = typeof junctionQueues.$inferInsert;

export type ActiveVehicle = typeof activeVehicles.$inferSelect;
export type NewActiveVehicle = typeof activeVehicles.$inferInsert;

export type TelemetryEvent = typeof telemetryEvents.$inferSelect;
export type NewTelemetryEvent = typeof telemetryEvents.$inferInsert;

export type AuditLog = typeof auditLogs.$inferSelect;
export type NewAuditLog = typeof auditLogs.$inferInsert;