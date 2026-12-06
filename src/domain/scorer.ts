import type { Direction, VehicleType } from "../db/schema";

export interface DirectionQueueInput {
  direction: Direction;
  queueCount: number;
  highestPriorityVehicle: VehicleType | null;
  oldestArrivalAt: Date | null;
  lastServedAt: Date | null;
}

export interface ScoredDirection {
  direction: Direction;
  score: number;
  breakdown: {
    queueScore: number;
    priorityScore: number;
    waitScore: number;
    starvationScore: number;
  };
}

export const VEHICLE_PRIORITY_WEIGHTS: Record<VehicleType, number> = {
  EMERGENCY: 1000,
  TRUCK: 30,
  FORKLIFT: 20,
  EMPLOYEE_VEHICLE: 10,
};

const QUEUE_SIZE_MULTIPLIER = 10;
const WAIT_TIME_PER_SEC = 1.5;
const MAX_WAIT_SCORE = 60;
const STARVATION_THRESHOLD_MS = 20_000;
const STARVATION_PER_SEC = 2.0;
const MAX_STARVATION_SCORE = 100;

export function scoreDirection(
  input: DirectionQueueInput,
  nowMs: number
): ScoredDirection {
  if (input.queueCount <= 0) {
    return {
      direction: input.direction,
      score: 0,
      breakdown: {
        queueScore: 0,
        priorityScore: 0,
        waitScore: 0,
        starvationScore: 0,
      },
    };
  }

  const queueScore = input.queueCount * QUEUE_SIZE_MULTIPLIER;
  const priorityScore = input.highestPriorityVehicle
    ? VEHICLE_PRIORITY_WEIGHTS[input.highestPriorityVehicle]
    : 0;
  const waitMs = input.oldestArrivalAt
    ? Math.max(0, nowMs - input.oldestArrivalAt.getTime())
    : 0;
  const waitScore = Math.min(
    (waitMs / 1000) * WAIT_TIME_PER_SEC,
    MAX_WAIT_SCORE
  );
  const idleSinceMs = input.lastServedAt
    ? nowMs - input.lastServedAt.getTime()
    : waitMs;
  const starvationExcessMs = Math.max(
    0,
    idleSinceMs - STARVATION_THRESHOLD_MS
  );
  const starvationScore = Math.min(
    (starvationExcessMs / 1000) * STARVATION_PER_SEC,
    MAX_STARVATION_SCORE
  );

  const totalScore = Number(
    (queueScore + priorityScore + waitScore + starvationScore).toFixed(2)
  );

  return {
    direction: input.direction,
    score: totalScore,
    breakdown: {
      queueScore,
      priorityScore,
      waitScore: Number(waitScore.toFixed(2)),
      starvationScore: Number(starvationScore.toFixed(2)),
    },
  };
}

export function selectNextBestDirection(
  queues: DirectionQueueInput[],
  nowMs: number,
  excludeDirection?: Direction | null
): ScoredDirection | null {
  const candidates = queues
    .filter((queue) => queue.queueCount > 0)
    .map((queue) => scoreDirection(queue, nowMs))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (excludeDirection) {
        if (a.direction === excludeDirection) return 1;
        if (b.direction === excludeDirection) return -1;
      }
      return a.direction.localeCompare(b.direction);
    });

  return candidates[0] ?? null;
}
