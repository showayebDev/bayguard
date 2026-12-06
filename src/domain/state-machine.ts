import type {
  ControllerStatus,
  Direction,
  JunctionMode,
  SignalMap,
  TransitionPhase,
} from "../db/schema";
import {
  selectNextBestDirection,
  type DirectionQueueInput,
} from "./scorer";

export const TIMING_CONSTANTS = {
  YELLOW_DURATION_MS: 5_000,
  ALL_RED_DURATION_MS: 2_000,
  MIN_GREEN_DURATION_MS: 6_000,
  CONTROLLER_ACK_TIMEOUT_MS: 3_000,
} as const;

export const ALL_RED_SIGNALS: SignalMap = {
  NORTH: "RED",
  SOUTH: "RED",
  EAST: "RED",
  WEST: "RED",
};

export interface JunctionDomainState {
  id: string;
  mode: JunctionMode;
  phase: TransitionPhase;
  activeDirection: Direction | null;
  targetDirection: Direction | null;
  desiredSignals: SignalMap;
  actualSignals: SignalMap;
  controllerStatus: ControllerStatus;
  lastCommandStatus: string | null;
  overrideExpiresAt: Date | null;
  phaseEndsAt: Date | null;
  updatedAt: Date;
}

export interface DomainAuditEvent {
  eventType: string;
  direction: Direction | "ALL";
  mode: JunctionMode;
  actor: string;
  summary: string;
  metadata?: Record<string, unknown>;
}

export interface StateTransitionResult {
  changed: boolean;
  nextState: JunctionDomainState;
  auditEvents: DomainAuditEvent[];
  servedDirection?: Direction;
}

export function buildSingleDirectionSignals(
  direction: Direction,
  color: "GREEN" | "YELLOW"
): SignalMap {
  return {
    NORTH: direction === "NORTH" ? color : "RED",
    SOUTH: direction === "SOUTH" ? color : "RED",
    EAST: direction === "EAST" ? color : "RED",
    WEST: direction === "WEST" ? color : "RED",
  };
}

export function assertNoConflictingGreens(signals: SignalMap): void {
  const northSouthGreen =
    signals.NORTH === "GREEN" || signals.SOUTH === "GREEN";
  const eastWestGreen = signals.EAST === "GREEN" || signals.WEST === "GREEN";
  const greenCount = Object.values(signals).filter(
    (color) => color === "GREEN"
  ).length;

  if ((northSouthGreen && eastWestGreen) || greenCount > 1) {
    throw new Error(
      `SAFETY VIOLATION: Conflicting greens detected (${JSON.stringify(signals)})`
    );
  }
}

export function triggerEmergencyPreemption(
  state: JunctionDomainState,
  emergencyDirection: Direction,
  now: Date
): StateTransitionResult {
  if (state.mode === "DEGRADED" || state.controllerStatus === "OFFLINE") {
    return {
      changed: false,
      nextState: state,
      auditEvents: [
        {
          eventType: "EMERGENCY_PREEMPT_BLOCKED",
          direction: emergencyDirection,
          mode: state.mode,
          actor: "DOMAIN_ENGINE",
          summary: `Emergency preemption for ${emergencyDirection} held due to ${state.mode} fail-safe state`,
        },
      ],
    };
  }

  if (
    state.phase === "GREEN" &&
    state.activeDirection === emergencyDirection &&
    state.desiredSignals[emergencyDirection] === "GREEN"
  ) {
    return {
      changed: true,
      nextState: {
        ...state,
        mode: "EMERGENCY",
        targetDirection: emergencyDirection,
        overrideExpiresAt: null,
        updatedAt: now,
      },
      auditEvents: [
        {
          eventType: "EMERGENCY_PREEMPTION_ACTIVE",
          direction: emergencyDirection,
          mode: "EMERGENCY",
          actor: "DOMAIN_ENGINE",
          summary: `Emergency vehicle granted immediate GREEN hold on ${emergencyDirection}`,
        },
      ],
    };
  }

  if (state.phase === "GREEN" && state.activeDirection) {
    const desiredSignals = buildSingleDirectionSignals(
      state.activeDirection,
      "YELLOW"
    );
    assertNoConflictingGreens(desiredSignals);

    return {
      changed: true,
      nextState: {
        ...state,
        mode: "EMERGENCY",
        phase: "YELLOW",
        targetDirection: emergencyDirection,
        desiredSignals,
        phaseEndsAt: new Date(
          now.getTime() + TIMING_CONSTANTS.YELLOW_DURATION_MS
        ),
        overrideExpiresAt: null,
        lastCommandStatus: "PENDING",
        updatedAt: now,
      },
      auditEvents: [
        {
          eventType: "EMERGENCY_PREEMPTION_STARTED",
          direction: emergencyDirection,
          mode: "EMERGENCY",
          actor: "DOMAIN_ENGINE",
          summary: `Emergency preemption triggered for ${emergencyDirection}; clearing ${state.activeDirection} via 5s YELLOW`,
        },
      ],
    };
  }

  if (state.phase === "IDLE") {
    return {
      changed: true,
      nextState: {
        ...state,
        mode: "EMERGENCY",
        phase: "ALL_RED",
        targetDirection: emergencyDirection,
        desiredSignals: { ...ALL_RED_SIGNALS },
        phaseEndsAt: new Date(
          now.getTime() + TIMING_CONSTANTS.ALL_RED_DURATION_MS
        ),
        overrideExpiresAt: null,
        lastCommandStatus: "PENDING",
        updatedAt: now,
      },
      auditEvents: [
        {
          eventType: "EMERGENCY_PREEMPTION_STARTED",
          direction: emergencyDirection,
          mode: "EMERGENCY",
          actor: "DOMAIN_ENGINE",
          summary: `Emergency preemption triggered for ${emergencyDirection}; entering 2s ALL_RED clearance`,
        },
      ],
    };
  }

  return {
    changed: true,
    nextState: {
      ...state,
      mode: "EMERGENCY",
      targetDirection: emergencyDirection,
      overrideExpiresAt: null,
      updatedAt: now,
    },
    auditEvents: [
      {
        eventType: "EMERGENCY_RETARGETED",
        direction: emergencyDirection,
        mode: "EMERGENCY",
        actor: "DOMAIN_ENGINE",
        summary: `Emergency preemption retargeted ongoing ${state.phase} clearance to ${emergencyDirection}`,
      },
    ],
  };
}

export function evaluateJunctionTick(
  state: JunctionDomainState,
  queues: DirectionQueueInput[],
  now: Date
): StateTransitionResult {
  const nowMs = now.getTime();
  const auditEvents: DomainAuditEvent[] = [];
  let current = { ...state };
  let changed = false;

  if (current.mode !== "DEGRADED") {
    const isOffline = current.controllerStatus === "OFFLINE";
    const isAckTimedOut =
      current.lastCommandStatus === "PENDING" &&
      nowMs - current.updatedAt.getTime() >
        TIMING_CONSTANTS.CONTROLLER_ACK_TIMEOUT_MS;

    if (isOffline || isAckTimedOut) {
      current = {
        ...current,
        mode: "DEGRADED",
        phase: "IDLE",
        activeDirection: null,
        targetDirection: null,
        phaseEndsAt: null,
        desiredSignals: { ...ALL_RED_SIGNALS },
        controllerStatus: isOffline ? "OFFLINE" : "DEGRADED",
        lastCommandStatus: isOffline ? "OFFLINE" : "TIMEOUT",
        updatedAt: now,
      };
      auditEvents.push({
        eventType: "FAIL_SAFE_DEGRADED",
        direction: "ALL",
        mode: "DEGRADED",
        actor: "DOMAIN_ENGINE",
        summary: isOffline
          ? "Controller OFFLINE detected; commanded safe ALL_RED"
          : "Controller ACK timed out (>3s); entered DEGRADED fail-safe mode",
      });
      return { changed: true, nextState: current, auditEvents };
    }
  }

  if (current.mode === "DEGRADED") {
    return { changed: false, nextState: current, auditEvents: [] };
  }

  if (
    current.mode === "MANUAL" &&
    current.overrideExpiresAt &&
    nowMs >= current.overrideExpiresAt.getTime()
  ) {
    current = {
      ...current,
      mode: "AUTOMATIC",
      overrideExpiresAt: null,
      updatedAt: now,
    };
    changed = true;
    auditEvents.push({
      eventType: "MANUAL_OVERRIDE_EXPIRED",
      direction: current.activeDirection ?? "ALL",
      mode: "AUTOMATIC",
      actor: "DOMAIN_ENGINE",
      summary: "Manual override TTL expired; returned to AUTOMATIC scheduling",
    });
  }

  if (current.mode === "EMERGENCY" && current.phase === "GREEN") {
    const activeQueue = queues.find(
      (queue) => queue.direction === current.activeDirection
    );
    const hasEmergencyRemaining =
      activeQueue?.queueCount &&
      activeQueue.queueCount > 0 &&
      activeQueue.highestPriorityVehicle === "EMERGENCY";

    if (!hasEmergencyRemaining) {
      current = {
        ...current,
        mode: "AUTOMATIC",
        updatedAt: now,
      };
      changed = true;
      auditEvents.push({
        eventType: "EMERGENCY_CLEARED_AUTO_RESUME",
        direction: current.activeDirection ?? "ALL",
        mode: "AUTOMATIC",
        actor: "DOMAIN_ENGINE",
        summary: `Emergency corridor ${current.activeDirection} cleared; resuming AUTOMATIC mode`,
      });
    }
  }

  const deadlineReached =
    current.phaseEndsAt !== null &&
    nowMs >= current.phaseEndsAt.getTime();

  if (current.phase === "YELLOW" && deadlineReached) {
    current = {
      ...current,
      phase: "ALL_RED",
      activeDirection: null,
      desiredSignals: { ...ALL_RED_SIGNALS },
      phaseEndsAt: new Date(nowMs + TIMING_CONSTANTS.ALL_RED_DURATION_MS),
      lastCommandStatus: "PENDING",
      updatedAt: now,
    };
    auditEvents.push({
      eventType: "PHASE_ALL_RED",
      direction: "ALL",
      mode: current.mode,
      actor: "DOMAIN_ENGINE",
      summary: "YELLOW clearance completed; entered mandatory 2s ALL_RED buffer",
    });
    return { changed: true, nextState: current, auditEvents };
  }

  if (current.phase === "ALL_RED" && deadlineReached) {
    const grantDirection =
      current.targetDirection ??
      selectNextBestDirection(queues, nowMs)?.direction ??
      null;

    if (!grantDirection) {
      current = {
        ...current,
        phase: "IDLE",
        activeDirection: null,
        targetDirection: null,
        desiredSignals: { ...ALL_RED_SIGNALS },
        phaseEndsAt: null,
        updatedAt: now,
      };
      return { changed: true, nextState: current, auditEvents };
    }

    const desiredSignals = buildSingleDirectionSignals(
      grantDirection,
      "GREEN"
    );
    assertNoConflictingGreens(desiredSignals);
    current = {
      ...current,
      phase: "GREEN",
      activeDirection: grantDirection,
      targetDirection: null,
      desiredSignals,
      phaseEndsAt: new Date(nowMs + TIMING_CONSTANTS.MIN_GREEN_DURATION_MS),
      lastCommandStatus: "PENDING",
      updatedAt: now,
    };
    auditEvents.push({
      eventType: "PHASE_GREEN",
      direction: grantDirection,
      mode: current.mode,
      actor: "DOMAIN_ENGINE",
      summary: `ALL_RED buffer completed; granted GREEN to ${grantDirection}`,
    });
    return {
      changed: true,
      nextState: current,
      auditEvents,
      servedDirection: grantDirection,
    };
  }

  if (current.phase === "IDLE") {
    const target =
      current.mode === "MANUAL" && current.targetDirection
        ? { direction: current.targetDirection, score: 999 }
        : selectNextBestDirection(queues, nowMs);

    if (target) {
      current = {
        ...current,
        phase: "ALL_RED",
        targetDirection: target.direction,
        desiredSignals: { ...ALL_RED_SIGNALS },
        phaseEndsAt: new Date(nowMs + TIMING_CONSTANTS.ALL_RED_DURATION_MS),
        lastCommandStatus: "PENDING",
        updatedAt: now,
      };
      auditEvents.push({
        eventType: "PHASE_ALL_RED",
        direction: target.direction,
        mode: current.mode,
        actor: "DOMAIN_ENGINE",
        summary: `Scheduled ${target.direction} (score: ${target.score}); initiating 2s ALL_RED clearance`,
      });
      return { changed: true, nextState: current, auditEvents };
    }

    return { changed, nextState: current, auditEvents };
  }

  if (
    current.phase === "GREEN" &&
    current.activeDirection &&
    deadlineReached
  ) {
    if (current.mode === "MANUAL" || current.mode === "EMERGENCY") {
      return { changed, nextState: current, auditEvents };
    }

    const activeDirection = current.activeDirection;
    const bestNext = selectNextBestDirection(
      queues,
      nowMs,
      activeDirection
    );
    if (bestNext && bestNext.direction !== activeDirection) {
      const desiredSignals = buildSingleDirectionSignals(
        activeDirection,
        "YELLOW"
      );
      assertNoConflictingGreens(desiredSignals);
      current = {
        ...current,
        phase: "YELLOW",
        targetDirection: bestNext.direction,
        desiredSignals,
        phaseEndsAt: new Date(nowMs + TIMING_CONSTANTS.YELLOW_DURATION_MS),
        lastCommandStatus: "PENDING",
        updatedAt: now,
      };
      auditEvents.push({
        eventType: "PHASE_YELLOW",
        direction: activeDirection,
        mode: current.mode,
        actor: "DOMAIN_ENGINE",
        summary: `Switching from ${activeDirection} to ${bestNext.direction} (score: ${bestNext.score}); entering 5s YELLOW`,
      });
      return { changed: true, nextState: current, auditEvents };
    }
  }

  return { changed, nextState: current, auditEvents };
}
