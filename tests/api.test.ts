import { beforeEach, describe, expect, test } from "bun:test";

const originalDbFileName = process.env.DB_FILE_NAME;
process.env.DB_FILE_NAME = ":memory:";

const { sqlite } = await import("../src/db/db");
const { ensureDefaultJunctionSeeded } = await import("../src/db/seed");
const { api } = await import("../src/api");

if (originalDbFileName === undefined) {
  delete process.env.DB_FILE_NAME;
} else {
  process.env.DB_FILE_NAME = originalDbFileName;
}

sqlite.exec(`
  CREATE TABLE junctions (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    mode TEXT NOT NULL DEFAULT 'AUTOMATIC',
    phase TEXT NOT NULL DEFAULT 'IDLE',
    active_direction TEXT,
    target_direction TEXT,
    desired_signals TEXT NOT NULL,
    actual_signals TEXT NOT NULL,
    controller_status TEXT NOT NULL DEFAULT 'ONLINE',
    last_command_id TEXT,
    last_command_status TEXT,
    override_expires_at INTEGER,
    phase_ends_at INTEGER,
    version INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE junction_queues (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    junction_id TEXT NOT NULL REFERENCES junctions(id) ON DELETE CASCADE,
    direction TEXT NOT NULL,
    queue_count INTEGER NOT NULL DEFAULT 0,
    highest_priority_vehicle TEXT,
    oldest_arrival_at INTEGER,
    last_served_at INTEGER,
    last_sequence_no INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE telemetry_events (
    event_id TEXT PRIMARY KEY NOT NULL,
    junction_id TEXT NOT NULL REFERENCES junctions(id) ON DELETE CASCADE,
    vehicle_id TEXT NOT NULL,
    vehicle_type TEXT NOT NULL,
    direction TEXT NOT NULL,
    event_type TEXT NOT NULL,
    sequence_no INTEGER NOT NULL,
    event_timestamp INTEGER NOT NULL,
    processing_status TEXT NOT NULL,
    received_at INTEGER NOT NULL
  );
  CREATE TABLE audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    junction_id TEXT NOT NULL REFERENCES junctions(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL,
    direction TEXT,
    mode TEXT NOT NULL,
    actor TEXT NOT NULL DEFAULT 'SYSTEM',
    summary TEXT NOT NULL,
    metadata TEXT,
    created_at INTEGER NOT NULL
  );
`);

function resetDatabase() {
  sqlite.exec(`
    DELETE FROM telemetry_events;
    DELETE FROM audit_logs;
    DELETE FROM junction_queues;
    DELETE FROM junctions;
  `);
  ensureDefaultJunctionSeeded();
}

function request(
  path: string,
  method = "GET",
  body?: unknown
): Promise<Response> {
  return api.handle(
    new Request(`http://localhost/api${path}`, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  );
}

async function readFirstStreamEvent(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Expected an SSE response body");
  const { value } = await reader.read();
  await reader.cancel();
  return new TextDecoder().decode(value);
}

function telemetryBody(overrides: Record<string, unknown> = {}) {
  return {
    event_id: "event-001",
    junction_id: "junction-a",
    vehicle_id: "vehicle-001",
    vehicle_type: "TRUCK",
    direction: "NORTH",
    event_type: "VEHICLE_ARRIVED",
    sequence_no: 1,
    timestamp: "2026-12-06T12:00:00.000Z",
    ...overrides,
  };
}

beforeEach(resetDatabase);

describe("junction API routes", () => {
  test("GET /junctions lists configured junctions, including an empty result", async () => {
    const response = await request("/junctions/");
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.junctions).toHaveLength(1);

    sqlite.exec("DELETE FROM junctions");
    const emptyResponse = await request("/junctions/");
    const emptyBody = await emptyResponse.json();
    expect(emptyResponse.status).toBe(200);
    expect(emptyBody.junctions).toEqual([]);
  });

  test("POST /junctions creates a junction and rejects duplicates and invalid input", async () => {
    const payload = { id: "Junction_B", name: "Loading Bay B" };
    const response = await request("/junctions/", "POST", payload);
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.ok).toBe(true);
    expect(body.junction.id).toBe("junction_b");
    expect(body.queues).toHaveLength(4);

    const duplicate = await request("/junctions/", "POST", payload);
    expect(duplicate.status).toBe(409);
    expect((await duplicate.json()).code).toBe("JUNCTION_ALREADY_EXISTS");

    const invalid = await request("/junctions/", "POST", { id: "bad id", name: "X" });
    expect(invalid.status).toBe(422);
  });

  test("GET /junctions/:id returns junction state or a not-found error", async () => {
    const response = await request("/junctions/junction-a");
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.junction.id).toBe("junction-a");
    expect(body.queues).toHaveLength(4);

    const missing = await request("/junctions/missing");
    expect(missing.status).toBe(404);
    expect((await missing.json()).error).toContain("not found");
  });

  test("POST /junctions/:id/commands applies commands and reports command errors", async () => {
    const applied = await request("/junctions/junction-a/commands", "POST", {
      command: "MANUAL_GREEN_REQUEST",
      command_id: "manual-north",
      direction: "NORTH",
    });
    expect(applied.status).toBe(200);
    expect((await applied.json()).status).toBe("TRANSITION_STARTED");

    const conflict = await request("/junctions/junction-a/commands", "POST", {
      command: "MANUAL_GREEN_REQUEST",
      direction: "SOUTH",
    });
    expect(conflict.status).toBe(409);
    expect((await conflict.json()).code).toBe("CONFLICTING_MANUAL_OVERRIDE");

    const missingDirection = await request("/junctions/junction-a/commands", "POST", {
      command: "MANUAL_GREEN_REQUEST",
    });
    expect(missingDirection.status).toBe(400);

    const missingJunction = await request("/junctions/missing/commands", "POST", {
      command: "RETURN_TO_AUTOMATIC",
    });
    expect(missingJunction.status).toBe(404);
  });

  test("GET /junctions/:id/history returns filtered logs or a not-found error", async () => {
    const response = await request(
      "/junctions/junction-a/history?event_type=JUNCTION_SEEDED&direction=ALL&mode=AUTOMATIC&limit=1"
    );
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.pagination.limit).toBe(1);
    expect(body.logs[0].eventType).toBe("JUNCTION_SEEDED");

    const missing = await request("/junctions/missing/history");
    expect(missing.status).toBe(404);

    const invalidFilter = await request("/junctions/junction-a/history?direction=INVALID");
    expect(invalidFilter.status).toBe(422);
  });
});

describe("telemetry API route", () => {
  test("POST /telemetry/events applies events, ignores duplicates and old sequences, and reports errors", async () => {
    const applied = await request(
      "/telemetry/events",
      "POST",
      telemetryBody({ sequence_no: 2 })
    );
    expect(applied.status).toBe(200);
    expect((await applied.json()).status).toBe("APPLIED");

    const duplicate = await request(
      "/telemetry/events",
      "POST",
      telemetryBody({ sequence_no: 2 })
    );
    expect(duplicate.status).toBe(200);
    expect((await duplicate.json()).status).toBe("DUPLICATE");

    const outOfOrder = await request(
      "/telemetry/events",
      "POST",
      telemetryBody({ event_id: "event-old", sequence_no: 1 })
    );
    expect(outOfOrder.status).toBe(200);
    expect((await outOfOrder.json()).status).toBe("OUT_OF_ORDER_IGNORED");

    const missingJunction = await request(
      "/telemetry/events",
      "POST",
      telemetryBody({ event_id: "event-missing", junction_id: "missing" })
    );
    expect(missingJunction.status).toBe(404);

    const invalid = await request("/telemetry/events", "POST", { event_id: "" });
    expect(invalid.status).toBe(422);
  });
});

describe("controller API route", () => {
  test("POST /controller/ack handles ACK, delayed ACK, fail-safe, and errors", async () => {
    const ack = await request("/controller/ack", "POST", {
      junction_id: "junction-a",
      command_id: "ack-command",
      response: "ACK",
    });
    expect(ack.status).toBe(200);
    expect((await ack.json()).status).toBe("ACK_APPLIED");

    const stale = await request("/controller/ack", "POST", {
      junction_id: "junction-a",
      command_id: "stale-command",
      response: "ACK",
    });
    expect(stale.status).toBe(409);
    expect((await stale.json()).code).toBe("STALE_COMMAND_ID");

    const delayed = await request("/controller/ack", "POST", {
      junction_id: "junction-a",
      response: "DELAYED_ACK",
      delay_ms: 1,
    });
    expect(delayed.status).toBe(202);
    expect((await delayed.json()).status).toBe("DELAYED_ACK_ACCEPTED");
    await new Promise((resolve) => setTimeout(resolve, 20));

    const timeout = await request("/controller/ack", "POST", {
      junction_id: "junction-a",
      response: "DELAYED_ACK",
      delay_ms: 3_001,
    });
    expect(timeout.status).toBe(200);
    expect((await timeout.json()).status).toBe("TIMEOUT_DEGRADED");

    const failSafe = await request("/controller/ack", "POST", {
      junction_id: "junction-a",
      response: "OFFLINE",
    });
    expect(failSafe.status).toBe(200);
    expect((await failSafe.json()).status).toBe("FAIL_SAFE_TRIGGERED");

    const missingJunction = await request("/controller/ack", "POST", {
      junction_id: "missing",
      response: "ACK",
    });
    expect(missingJunction.status).toBe(404);

    const invalid = await request("/controller/ack", "POST", {
      junction_id: "junction-a",
      response: "UNKNOWN",
    });
    expect(invalid.status).toBe(422);
  });
});

describe("stream API route", () => {
  test("GET /stream emits state and a not-found event, and validates query input", async () => {
    const response = await request("/stream?junction_id=junction-a");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    expect(await readFirstStreamEvent(response)).toContain("event: state");

    const missing = await request("/stream?junction_id=missing");
    expect(missing.status).toBe(200);
    expect(await readFirstStreamEvent(missing)).toContain("Junction 'missing' not found");

    const invalid = await request("/stream?junction_id=");
    expect(invalid.status).toBe(422);
  });
});
