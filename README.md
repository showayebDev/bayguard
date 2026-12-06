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

## Docker

Build the production image:

```sh
docker build -t bayguard .
```

Create a persistent volume and initialize its SQLite schema with the migration
target. Run the migration when deploying schema changes:

```sh
docker volume create bayguard-data
docker build --target migrate -t bayguard-migrate .
docker run --rm \
  -v bayguard-data:/data \
  -e DB_FILE_NAME=file:/data/bay-interlock.sqlite \
  bayguard-migrate
```

Start the application with the same volume:

```sh
docker run -d \
  --name bayguard \
  --restart unless-stopped \
  -p 3000:3000 \
  -v bayguard-data:/data \
  bayguard
```

The runtime image runs as the unprivileged `bun` user, includes a `/health`
health check, and excludes development dependencies. Keep the `/data` volume
for database persistence; do not run multiple app containers against the same
SQLite database because the in-memory junction mutex is process-local. Configure
the port with `-e PORT=<port>` and publish the same container port accordingly.

### Publish to GitHub Container Registry

The **Publish Docker image** workflow can be started manually from the
repository's **Actions** tab. It builds `linux/amd64` and `linux/arm64` images
and publishes them to GHCR using the version in `package.json` as a tag, along
with `latest`. Bump the package version before running the workflow when
publishing a new version.

```sh
docker pull ghcr.io/showayebdev/bayguard:latest
```

The image is published under the `showayebDev/bayguard` GitHub repository's
Packages. Adjust its package visibility in GitHub package settings if it
should be publicly pullable.

## 1. Architecture & Concurrency Strategy

The application is divided into four layers:

- **Transport (`src/api/`)**: Elysia routes validate telemetry, operator commands, controller feedback, and SSE connections.
- **Domain engine (`src/domain/`)**: Pure TypeScript scoring and state-transition logic, without HTTP or database dependencies.
- **Persistence (`src/db/`)**: SQLite junction state, active vehicles, telemetry, and immutable event history, accessed through Drizzle ORM.
- **Coordinator (`src/engine/`)**: A per-junction asynchronous mutex and a 250 ms background ticker.

Telemetry ingestion, operator commands, controller feedback, dynamic junction creation, emergency preemption, and scheduler ticks use the same per-junction mutex. This prevents in-process read/modify/write races for a junction. Junction state updates also use the `version` column for optimistic concurrency checks, and telemetry changes to active vehicles, queue summaries, telemetry records, and audit records commit in one SQLite transaction.

The concurrency guarantee targets one running application process. The in-memory mutex is not shared across multiple server processes; deploy one process per SQLite database unless database-level coordination is added. SQLite transactions still protect the atomicity of each telemetry write.

Telemetry ingestion is idempotent by `event_id`, and stale sequence numbers are recorded as out of order without changing queues. Each active `vehicle_id` can be queued once per junction. A clearance must match the active vehicle's ID, direction, and type; unknown or mismatched clearances are rejected with HTTP 409 and do not alter the queue. Queue priority and oldest-arrival time are recomputed from remaining active vehicles after a matching clearance. The live SSE snapshot includes active vehicle records so the operator console can submit matching clearances.

## 2. Scheduling & State Machine

### Safety rules

- At most one direction may have a GREEN signal at a time.
- A normal direction change follows GREEN → YELLOW (5 seconds) → ALL_RED (2 seconds) → GREEN.
- Clients request high-level actions; they cannot directly set signal colors.
- Desired and actual signals are tracked separately. Controller NACK, OFFLINE, or an ACK timeout places the junction in DEGRADED with desired signals set to ALL_RED.
- `ALL_RED` in this simulator is a command to the controller, not proof that physical lamps are red. Actual signals remain unchanged until simulated controller feedback confirms them.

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

Junction state, aggregate queues, active vehicle identities, telemetry, audit events, and absolute phase/override deadlines are stored in SQLite. On restart, the ticker resumes from the persisted phase and evaluates its deadline; it does not skip the YELLOW or ALL_RED phase. Since older database versions stored aggregate queue counts without active vehicle identities, an upgraded database with non-zero legacy queues must be reconciled before processing any telemetry for those directions. A count/identity mismatch returns HTTP 409 rather than guessing which vehicle is present or left.

If a command remains PENDING beyond the ACK timeout, the next scheduler tick moves the junction to DEGRADED and commands desired signals to ALL_RED. Actual signals remain separately recorded until controller feedback updates them.

This project is a simulator, not a certified traffic controller. A production deployment needs physical controller reconciliation and fail-safe verification during startup and recovery.

## 4. Assumptions & Requirements

- The factory layout requires strict exclusivity: only one of NORTH, SOUTH, EAST, or WEST may be GREEN at once.
- A `vehicle_id` represents one active vehicle at a junction. A repeated arrival while that ID is already queued is rejected; a clearance must match its recorded ID, direction, and vehicle type.
- Emergency mode remains active while the active direction's queue reports EMERGENCY as its highest-priority vehicle; clearing the queue allows automatic resumption.
- The controller endpoint simulates PLC ACK, delayed ACK, NACK, and OFFLINE feedback. It is an integration point, not a hardware driver.
- A simulator NACK/OFFLINE response sets desired signals to ALL_RED and marks the junction DEGRADED, but cannot physically force or verify signal state. Do not use this app as a certified or safety-rated controller.
- The per-junction mutex is process-local; this SQLite configuration is intended to run as a single application process.
- The operator console uses Tailwind's CDN build and therefore needs network access to load Tailwind styles.

## 5. Implementation Status & Next Steps

Implemented:

- Junction creation, telemetry ingestion, operator commands, controller feedback, audit history, and live SSE state updates.
- Deterministic phase scoring, emergency preemption, manual override expiration, and a 250 ms scheduler.
- Vehicle-level active queues, matching clearances, atomic telemetry/event/audit writes, and serialized per-junction state-changing routes.
- A browser-based operator console with signal/queue status, telemetry simulation, controls, audit filters, request loading states, and a concurrent request stress test.
- Domain and API tests runnable with `bun run test`, plus Playwright end-to-end coverage via `bun run test:e2e`.

Potential production work includes an MQTT adapter for PLC integration, operator authentication and role-based access control, startup reconciliation with physical controllers, and Prometheus metrics.

## 6. AI/Tool Usage

- **Tools Used:** Antigravity and GitHub Copilot.
- **How AI Was Used:**
  - **System Architecture & Domain Modeling:** Assisted in breaking down the 4-layer industrial IoT architecture (Transport, Domain Engine, Persistence, and Controller Adapter) and structuring the pure, framework-agnostic state machine transitions (`GREEN -> YELLOW -> ALL_RED -> GREEN`).
  - **Deterministic Scheduling & Scoring Formula:** Helped formulate and refine the multi-factor phase scoring algorithm (combining queue size, vehicle priority hierarchy, wait time, and starvation protection) as well as arbitration policies for emergency preemption and manual overrides.
  - **Implementation & Verification:** Assisted with boilerplate code completion, Drizzle ORM query typing, unit test scaffolding (`tests/domain.test.ts`), and documentation structuring.
- **Human Review & Verification:** All generated code, concurrency locks, and safety invariants were manually reviewed, adjusted, and verified via TypeScript type-checking (`tsc --noEmit`) and automated domain unit tests (`bun test`). Independent engineering validation is still required before deploying against physical PLC hardware.
