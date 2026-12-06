# BayInterlock — Factory Floor Traffic & Bay Interlock System

An event-driven factory traffic and bay interlock simulator built with Bun, TypeScript, Elysia, Drizzle ORM, SQLite, and a live Server-Sent Events (SSE) operator console.

## Quick Start

```sh
bun install
bun run db:push
bun run dev
```

Open the operator console at [http://localhost:3000](http://localhost:3000), the API documentation at [http://localhost:3000/openapi](http://localhost:3000/openapi), and run the domain tests with:

```sh
bun run test
```

Run the browser-based UI suite with:

```sh
bunx playwright install chromium
bun run test:e2e
```

Use `bun run test:e2e:headed` to run the same suite in a visible Chromium
window. The suite exercises all telemetry directions and vehicle types, audit
filter values, operator commands, controller feedback buttons, junction
selection, and the concurrency check.

The Playwright suite starts its own server on port `43173` with an isolated
temporary SQLite database. Set `PLAYWRIGHT_PORT` to use a different port.

The application uses `bay-interlock.sqlite` by default. Set `DB_FILE_NAME` to use a different SQLite file.

## 1. Architecture & Concurrency Strategy

The application is divided into four layers:

- **Transport (`src/api/`)**: Elysia routes validate telemetry, operator commands, controller feedback, and SSE connections.
- **Domain engine (`src/domain/`)**: Pure TypeScript scoring and state-transition logic, without HTTP or database dependencies.
- **Persistence (`src/db/`)**: SQLite state and immutable event history, accessed through Drizzle ORM.
- **Coordinator (`src/engine/`)**: A per-junction asynchronous mutex and a 250 ms background ticker.

Telemetry updates and scheduler ticks are serialized per junction. Junction state updates also use the `version` column for optimistic concurrency checks. Telemetry ingestion is idempotent by `event_id`, and stale sequence numbers are recorded as out of order without changing queue counts.

## 2. Scheduling & State Machine

### Safety rules

- At most one direction may have a GREEN signal at a time.
- A normal direction change follows GREEN → YELLOW (5 seconds) → ALL_RED (2 seconds) → GREEN.
- Clients request high-level actions; they cannot directly set signal colors.
- Desired and actual signals are tracked separately. Controller NACK, OFFLINE, or an ACK timeout places the junction in DEGRADED with desired signals set to ALL_RED.

### Direction scoring

When AUTOMATIC mode selects a direction with a non-empty queue, it uses:

```text
score = queueCount * 10
      + vehiclePriority
      + min(waitSeconds * 1.5, 60)
      + min(starvationSeconds * 2, 100)
```

Vehicle priority weights are EMERGENCY = 1000, TRUCK = 30, FORKLIFT = 20, and EMPLOYEE_VEHICLE = 10. Starvation time is counted after a queue has gone 20 seconds without service. Ties are resolved deterministically.

### Arbitration

- Emergency arrivals preempt MANUAL mode, clear its override TTL, and use the safe clearance sequence.
- A conflicting manual request returns a conflict unless `force_preempt_manual` is set; it still cannot skip clearance phases.
- Manual overrides default to 30 seconds and return to AUTOMATIC when their TTL expires.
- The controller ACK timeout is 3 seconds. Controller feedback can be simulated through `POST /api/controller/ack`.

## 3. Crash Recovery Protocol

Junction state, queues, telemetry, audit events, and absolute phase/override deadlines are stored in SQLite. On restart, the ticker resumes from the persisted phase and evaluates its deadline; it does not skip the YELLOW or ALL_RED phase.

If a command remains PENDING beyond the ACK timeout, the next scheduler tick moves the junction to DEGRADED and commands desired signals to ALL_RED. Actual signals remain separately recorded until controller feedback updates them.

This project is a simulator, not a certified traffic controller. A production deployment needs physical controller reconciliation and fail-safe verification during startup and recovery.

## 4. Assumptions & Requirements

- The factory layout requires strict exclusivity: only one of NORTH, SOUTH, EAST, or WEST may be GREEN at once.
- Emergency mode remains active while the active direction's queue reports EMERGENCY as its highest-priority vehicle; clearing the queue allows automatic resumption.
- The controller endpoint simulates PLC ACK, delayed ACK, NACK, and OFFLINE feedback. It is an integration point, not a hardware driver.
- The operator console uses Tailwind's CDN build and therefore needs network access to load Tailwind styles.

## 5. Implementation Status & Next Steps

Implemented:

- Junction creation, telemetry ingestion, operator commands, controller feedback, audit history, and live SSE state updates.
- Deterministic phase scoring, emergency preemption, manual override expiration, and a 250 ms scheduler.
- A browser-based operator console with signal/queue status, telemetry simulation, controls, audit filters, and a concurrent request stress test.
- Domain-only unit tests runnable with `bun run test`.

Potential production work includes an MQTT adapter for PLC integration, operator authentication and role-based access control, startup reconciliation with physical controllers, and Prometheus metrics.

## 6. AI/Tool Usage

- **Tools Used:** Antigravity and GitHub Copilot.
- **How AI Was Used:**
  - **System Architecture & Domain Modeling:** Assisted in breaking down the 4-layer industrial IoT architecture (Transport, Domain Engine, Persistence, and Controller Adapter) and structuring the pure, framework-agnostic state machine transitions (`GREEN -> YELLOW -> ALL_RED -> GREEN`).
  - **Deterministic Scheduling & Scoring Formula:** Helped formulate and refine the multi-factor phase scoring algorithm (combining queue size, vehicle priority hierarchy, wait time, and starvation protection) as well as arbitration policies for emergency preemption and manual overrides.
  - **Implementation & Verification:** Assisted with boilerplate code completion, Drizzle ORM query typing, unit test scaffolding (`tests/domain.test.ts`), and documentation structuring.
- **Human Review & Verification:** All generated code, concurrency locks, and safety invariants were manually reviewed, adjusted, and verified via TypeScript type-checking (`tsc --noEmit`) and automated domain unit tests (`bun test`). Independent engineering validation is still required before deploying against physical PLC hardware.
