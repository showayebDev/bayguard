import { t } from "elysia";

const DirectionSchema = t.Union([
  t.Literal("NORTH"),
  t.Literal("SOUTH"),
  t.Literal("EAST"),
  t.Literal("WEST"),
]);

const SignalColorSchema = t.Union([
  t.Literal("RED"),
  t.Literal("YELLOW"),
  t.Literal("GREEN"),
]);

export const SignalMapSchema = t.Object({
  NORTH: SignalColorSchema,
  SOUTH: SignalColorSchema,
  EAST: SignalColorSchema,
  WEST: SignalColorSchema,
});

export const JunctionResponseExample = {
  id: "junction-a",
  name: "Main Factory Junction",
  mode: "AUTOMATIC",
  phase: "GREEN",
  activeDirection: "NORTH",
  targetDirection: "NORTH",
  desiredSignals: {
    NORTH: "GREEN",
    SOUTH: "RED",
    EAST: "RED",
    WEST: "RED",
  },
  actualSignals: {
    NORTH: "GREEN",
    SOUTH: "RED",
    EAST: "RED",
    WEST: "RED",
  },
  controllerStatus: "ONLINE",
  lastCommandId: "command-001",
  lastCommandStatus: "ACK",
  overrideExpiresAt: null,
  phaseEndsAt: "2026-12-06T14:00:00.000Z",
  version: 12,
  createdAt: "2026-12-06T13:00:00.000Z",
  updatedAt: "2026-12-06T13:59:55.000Z",
};

export const JunctionQueueResponseExample = {
  id: 1,
  junctionId: "junction-a",
  direction: "NORTH",
  queueCount: 2,
  highestPriorityVehicle: "TRUCK",
  oldestArrivalAt: "2026-12-06T13:58:00.000Z",
  lastServedAt: null,
  lastSequenceNo: 18,
  updatedAt: "2026-12-06T13:59:55.000Z",
};

export const ActiveVehicleResponseExample = {
  id: 1,
  junctionId: "junction-a",
  vehicleId: "vehicle-42",
  vehicleType: "TRUCK",
  direction: "NORTH",
  arrivedAt: "2026-12-06T13:58:00.000Z",
};

export const AuditLogResponseExample = {
  id: 1,
  junctionId: "junction-a",
  eventType: "VEHICLE_ARRIVED",
  direction: "NORTH",
  mode: "AUTOMATIC",
  actor: "vehicle-42",
  summary: "TRUCK (vehicle-42) VEHICLE_ARRIVED at NORTH. Queue: 2",
  metadata: { event_id: "event-001", sequence_no: 18, queue_count: 2 },
  createdAt: "2026-12-06T13:59:55.000Z",
};

export const JunctionResponseSchema = t.Object({
  id: t.String(),
  name: t.String(),
  mode: t.Union([
    t.Literal("AUTOMATIC"),
    t.Literal("MANUAL"),
    t.Literal("EMERGENCY"),
    t.Literal("DEGRADED"),
  ]),
  phase: t.Union([
    t.Literal("IDLE"),
    t.Literal("GREEN"),
    t.Literal("YELLOW"),
    t.Literal("ALL_RED"),
  ]),
  activeDirection: t.Nullable(DirectionSchema),
  targetDirection: t.Nullable(DirectionSchema),
  desiredSignals: SignalMapSchema,
  actualSignals: SignalMapSchema,
  controllerStatus: t.Union([
    t.Literal("ONLINE"),
    t.Literal("OFFLINE"),
    t.Literal("DEGRADED"),
  ]),
  lastCommandId: t.Nullable(t.String()),
  lastCommandStatus: t.Nullable(t.String()),
  overrideExpiresAt: t.Nullable(t.Date()),
  phaseEndsAt: t.Nullable(t.Date()),
  version: t.Number(),
  createdAt: t.Date(),
  updatedAt: t.Date(),
}, { examples: [JunctionResponseExample] });

export const JunctionQueueResponseSchema = t.Object({
  id: t.Number(),
  junctionId: t.String(),
  direction: DirectionSchema,
  queueCount: t.Number(),
  highestPriorityVehicle: t.Nullable(
    t.Union([
      t.Literal("EMERGENCY"),
      t.Literal("TRUCK"),
      t.Literal("FORKLIFT"),
      t.Literal("EMPLOYEE_VEHICLE"),
    ])
  ),
  oldestArrivalAt: t.Nullable(t.Date()),
  lastServedAt: t.Nullable(t.Date()),
  lastSequenceNo: t.Number(),
  updatedAt: t.Date(),
}, { examples: [JunctionQueueResponseExample] });

export const ActiveVehicleResponseSchema = t.Object({
  id: t.Number(),
  junctionId: t.String(),
  vehicleId: t.String(),
  vehicleType: t.Union([
    t.Literal("EMERGENCY"),
    t.Literal("TRUCK"),
    t.Literal("FORKLIFT"),
    t.Literal("EMPLOYEE_VEHICLE"),
  ]),
  direction: DirectionSchema,
  arrivedAt: t.Date(),
}, { examples: [ActiveVehicleResponseExample] });

export const AuditLogResponseSchema = t.Object({
  id: t.Number(),
  junctionId: t.String(),
  eventType: t.String(),
  direction: t.Nullable(t.Union([DirectionSchema, t.Literal("ALL")])),
  mode: t.Union([
    t.Literal("AUTOMATIC"),
    t.Literal("MANUAL"),
    t.Literal("EMERGENCY"),
    t.Literal("DEGRADED"),
  ]),
  actor: t.String(),
  summary: t.String(),
  metadata: t.Nullable(t.Record(t.String(), t.Any())),
  createdAt: t.Date(),
}, { examples: [AuditLogResponseExample] });

export const ErrorResponseSchema = t.Object({
  ok: t.Literal(false),
  code: t.Optional(t.String()),
  error: t.String(),
}, {
  examples: [{ ok: false, error: "The request could not be completed" }],
});
