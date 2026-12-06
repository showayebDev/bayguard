import { and, eq } from "drizzle-orm";
import { db } from "../db/db";
import {
  auditLogs,
  junctionQueues,
  junctions,
  type Direction,
} from "../db/schema";
import {
  evaluateJunctionTick,
  triggerEmergencyPreemption,
  type DomainAuditEvent,
} from "../domain/state-machine";

const TICK_INTERVAL_MS = 250;

class JunctionCoordinator {
  private readonly locks = new Map<string, Promise<void>>();
  private ticker: ReturnType<typeof setInterval> | null = null;

  public async withJunctionLock<T>(
    junctionId: string,
    task: () => Promise<T>
  ): Promise<T> {
    const previous = this.locks.get(junctionId) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    const tail = previous.then(() => current);
    this.locks.set(junctionId, tail);

    await previous;
    try {
      return await task();
    } finally {
      release();
      if (this.locks.get(junctionId) === tail) {
        this.locks.delete(junctionId);
      }
    }
  }

  public async handleEmergencyArrival(
    junctionId: string,
    direction: Direction
  ): Promise<void> {
    await this.withJunctionLock(junctionId, async () => {
      const [junction] = await db
        .select()
        .from(junctions)
        .where(eq(junctions.id, junctionId))
        .limit(1);

      if (!junction) {
        throw new Error(`Junction '${junctionId}' not found for emergency arrival`);
      }

      const now = new Date();
      const result = triggerEmergencyPreemption(junction, direction, now);

      if (result.changed) {
        const [updated] = await db
          .update(junctions)
          .set({
            mode: result.nextState.mode,
            phase: result.nextState.phase,
            activeDirection: result.nextState.activeDirection,
            targetDirection: result.nextState.targetDirection,
            desiredSignals: result.nextState.desiredSignals,
            phaseEndsAt: result.nextState.phaseEndsAt,
            overrideExpiresAt: result.nextState.overrideExpiresAt,
            lastCommandStatus: result.nextState.lastCommandStatus,
            version: junction.version + 1,
            updatedAt: now,
          })
          .where(
            and(
              eq(junctions.id, junctionId),
              eq(junctions.version, junction.version)
            )
          )
          .returning();

        if (!updated) {
          throw new Error(
            `Junction '${junctionId}' changed while applying emergency preemption`
          );
        }
      }

      await this.insertAuditEvents(junctionId, result.auditEvents, now);
    });
  }

  public async tickJunction(junctionId: string): Promise<void> {
    await this.withJunctionLock(junctionId, async () => {
      const [junction] = await db
        .select()
        .from(junctions)
        .where(eq(junctions.id, junctionId))
        .limit(1);

      if (!junction) return;

      const queues = await db
        .select()
        .from(junctionQueues)
        .where(eq(junctionQueues.junctionId, junctionId));
      const now = new Date();
      const result = evaluateJunctionTick(junction, queues, now);

      if (!result.changed) return;

      const [updated] = await db
        .update(junctions)
        .set({
          mode: result.nextState.mode,
          phase: result.nextState.phase,
          activeDirection: result.nextState.activeDirection,
          targetDirection: result.nextState.targetDirection,
          desiredSignals: result.nextState.desiredSignals,
          controllerStatus: result.nextState.controllerStatus,
          lastCommandStatus: result.nextState.lastCommandStatus,
          overrideExpiresAt: result.nextState.overrideExpiresAt,
          phaseEndsAt: result.nextState.phaseEndsAt,
          version: junction.version + 1,
          updatedAt: now,
        })
        .where(
          and(
            eq(junctions.id, junctionId),
            eq(junctions.version, junction.version)
          )
        )
        .returning();

      if (!updated) return;

      if (result.servedDirection) {
        await db
          .update(junctionQueues)
          .set({ lastServedAt: now, updatedAt: now })
          .where(
            and(
              eq(junctionQueues.junctionId, junctionId),
              eq(junctionQueues.direction, result.servedDirection)
            )
          );
      }

      await this.insertAuditEvents(junctionId, result.auditEvents, now);
    });
  }

  public start(): void {
    if (this.ticker) return;

    this.ticker = setInterval(async () => {
      try {
        const allJunctions = await db
          .select({ id: junctions.id })
          .from(junctions);
        await Promise.all(
          allJunctions.map(({ id }) => this.tickJunction(id))
        );
      } catch (error) {
        console.error("Background junction tick failed:", error);
      }
    }, TICK_INTERVAL_MS);
    console.log(
      `Junction background ticker started (${TICK_INTERVAL_MS}ms)`
    );
  }

  private async insertAuditEvents(
    junctionId: string,
    events: DomainAuditEvent[],
    createdAt: Date
  ): Promise<void> {
    for (const event of events) {
      await db.insert(auditLogs).values({
        junctionId,
        eventType: event.eventType,
        direction: event.direction,
        mode: event.mode,
        actor: event.actor,
        summary: event.summary,
        metadata: event.metadata ?? null,
        createdAt,
      });
    }
  }
}

export const junctionRunner = new JunctionCoordinator();
