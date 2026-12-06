import { describe, expect, test } from "bun:test";
import type { Direction } from "../src/db/schema";
import {
  ALL_RED_SIGNALS,
  assertNoConflictingGreens,
  buildSingleDirectionSignals,
  evaluateJunctionTick,
  triggerEmergencyPreemption,
  type JunctionDomainState,
} from "../src/domain/state-machine";
import {
  scoreDirection,
  selectNextBestDirection,
  type DirectionQueueInput,
} from "../src/domain/scorer";

const now = new Date("2026-12-06T12:00:00.000Z");

function createState(
  overrides: Partial<JunctionDomainState> = {}
): JunctionDomainState {
  return {
    id: "junction-a",
    mode: "AUTOMATIC",
    phase: "IDLE",
    activeDirection: null,
    targetDirection: null,
    desiredSignals: { ...ALL_RED_SIGNALS },
    actualSignals: { ...ALL_RED_SIGNALS },
    controllerStatus: "ONLINE",
    lastCommandStatus: "ACK",
    overrideExpiresAt: null,
    phaseEndsAt: null,
    updatedAt: now,
    ...overrides,
  };
}

function createQueue(
  direction: Direction,
  overrides: Partial<DirectionQueueInput> = {}
): DirectionQueueInput {
  return {
    direction,
    queueCount: 1,
    highestPriorityVehicle: null,
    oldestArrivalAt: null,
    lastServedAt: null,
    ...overrides,
  };
}

describe("direction scoring", () => {
  test("combines queue size, vehicle priority, wait, and starvation scores", () => {
    const scored = scoreDirection(
      createQueue("NORTH", {
        queueCount: 2,
        highestPriorityVehicle: "TRUCK",
        oldestArrivalAt: new Date(now.getTime() - 10_000),
        lastServedAt: new Date(now.getTime() - 30_000),
      }),
      now.getTime()
    );

    expect(scored.score).toBe(85);
    expect(scored.breakdown).toEqual({
      queueScore: 20,
      priorityScore: 30,
      waitScore: 15,
      starvationScore: 20,
    });
  });

  test("prioritizes emergency traffic and returns null for empty queues", () => {
    const queues = [
      createQueue("NORTH", { queueCount: 100 }),
      createQueue("SOUTH", {
        highestPriorityVehicle: "EMERGENCY",
      }),
    ];

    expect(selectNextBestDirection(queues, now.getTime())?.direction).toBe(
      "SOUTH"
    );
    expect(
      selectNextBestDirection(
        [createQueue("NORTH", { queueCount: 0 })],
        now.getTime()
      )
    ).toBeNull();
  });
});

describe("junction state machine", () => {
  test("rejects conflicting green signals", () => {
    expect(() =>
      assertNoConflictingGreens({
        NORTH: "GREEN",
        SOUTH: "RED",
        EAST: "GREEN",
        WEST: "RED",
      })
    ).toThrow(/SAFETY VIOLATION/);
    expect(() =>
      assertNoConflictingGreens({
        NORTH: "GREEN",
        SOUTH: "GREEN",
        EAST: "RED",
        WEST: "RED",
      })
    ).toThrow(/SAFETY VIOLATION/);
    expect(() =>
      assertNoConflictingGreens(buildSingleDirectionSignals("NORTH", "GREEN"))
    ).not.toThrow();
  });

  test("preempts green only through yellow and all-red clearance", () => {
    const greenState = createState({
      phase: "GREEN",
      activeDirection: "NORTH",
      desiredSignals: {
        NORTH: "GREEN",
        SOUTH: "RED",
        EAST: "RED",
        WEST: "RED",
      },
    });
    const preemption = triggerEmergencyPreemption(greenState, "SOUTH", now);

    expect(preemption.nextState.phase).toBe("YELLOW");
    expect(preemption.nextState.desiredSignals.NORTH).toBe("YELLOW");
    expect(preemption.nextState.targetDirection).toBe("SOUTH");

    const acknowledgedYellow = {
      ...preemption.nextState,
      lastCommandStatus: "ACK",
      updatedAt: new Date(now.getTime() + 1_000),
    };
    const allRed = evaluateJunctionTick(
      acknowledgedYellow,
      [],
      new Date(now.getTime() + 5_000)
    );
    expect(allRed.nextState.phase).toBe("ALL_RED");
    expect(allRed.nextState.desiredSignals).toEqual(ALL_RED_SIGNALS);

    const acknowledgedAllRed = {
      ...allRed.nextState,
      lastCommandStatus: "ACK",
      updatedAt: new Date(now.getTime() + 5_500),
    };
    const granted = evaluateJunctionTick(
      acknowledgedAllRed,
      [],
      new Date(now.getTime() + 7_000)
    );
    expect(granted.nextState.phase).toBe("GREEN");
    expect(granted.nextState.activeDirection).toBe("SOUTH");
    expect(granted.nextState.desiredSignals.SOUTH).toBe("GREEN");
    expect(
      Object.values(granted.nextState.desiredSignals).filter(
        (signal) => signal === "GREEN"
      )
    ).toHaveLength(1);
  });

  test("emergency preemption overrides a manual green and clears its TTL", () => {
    const manualState = createState({
      mode: "MANUAL",
      phase: "GREEN",
      activeDirection: "SOUTH",
      targetDirection: "SOUTH",
      desiredSignals: buildSingleDirectionSignals("SOUTH", "GREEN"),
      overrideExpiresAt: new Date(now.getTime() + 25_000),
    });

    const result = triggerEmergencyPreemption(manualState, "WEST", now);

    expect(result.nextState.mode).toBe("EMERGENCY");
    expect(result.nextState.phase).toBe("YELLOW");
    expect(result.nextState.desiredSignals.SOUTH).toBe("YELLOW");
    expect(result.nextState.desiredSignals.WEST).toBe("RED");
    expect(result.nextState.targetDirection).toBe("WEST");
    expect(result.nextState.overrideExpiresAt).toBeNull();
  });

  test("expires manual overrides and resumes automatic mode", () => {
    const expiredManual = createState({
      mode: "MANUAL",
      phase: "GREEN",
      activeDirection: "NORTH",
      desiredSignals: buildSingleDirectionSignals("NORTH", "GREEN"),
      overrideExpiresAt: new Date(now.getTime() - 100),
      phaseEndsAt: new Date(now.getTime() + 5_000),
    });

    const result = evaluateJunctionTick(expiredManual, [], now);

    expect(result.changed).toBe(true);
    expect(result.nextState.mode).toBe("AUTOMATIC");
    expect(result.nextState.overrideExpiresAt).toBeNull();
    expect(result.auditEvents[0]?.eventType).toBe("MANUAL_OVERRIDE_EXPIRED");
  });

  test("moves to degraded all-red when a pending controller command times out", () => {
    const pendingState = createState({
      phase: "GREEN",
      activeDirection: "NORTH",
      desiredSignals: {
        NORTH: "GREEN",
        SOUTH: "RED",
        EAST: "RED",
        WEST: "RED",
      },
      lastCommandStatus: "PENDING",
    });

    const result = evaluateJunctionTick(
      pendingState,
      [],
      new Date(now.getTime() + 3_001)
    );

    expect(result.nextState.mode).toBe("DEGRADED");
    expect(result.nextState.phase).toBe("IDLE");
    expect(result.nextState.desiredSignals).toEqual(ALL_RED_SIGNALS);
    expect(result.nextState.lastCommandStatus).toBe("TIMEOUT");
  });
});
