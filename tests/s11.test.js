import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import {
  parsePaginationParams,
  parseTaskFilters,
  runPaginatedQuery,
} from "../src/modules/tasks/query-engine.js";
import { createGracefulShutdown } from "../src/utils/graceful-shutdown.js";
import { AppEventBus, APP_EVENTS } from "../src/utils/event-bus.js";
import { createApp } from "../src/app.js";

async function startTestServer(app) {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const { port } = server.address();
  return {
    server,
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

test("S11: parsePaginationParams computes skip/take, caps limit at 100, and whitelists sortBy", () => {
  const p = parsePaginationParams({
    page: "3",
    limit: "500",
    sortBy: "passwordHash",
    order: "asc",
  });
  assert.equal(p.page, 3);
  assert.equal(p.limit, 100);
  assert.equal(p.skip, 200);
  assert.equal(p.take, 100);
  assert.equal(p.sortBy, "createdAt");
  assert.equal(p.order, "asc");

  const fallback = parsePaginationParams({ page: "-5", limit: "0", order: "INVALID" });
  assert.equal(fallback.page, 1);
  assert.equal(fallback.limit, 10);
  assert.equal(fallback.order, "desc");
});

test("S11: parseTaskFilters whitelists status, parses numeric priorities, and trims search", () => {
  const filters = parseTaskFilters({
    status: "todo",
    minPriority: "3",
    maxPriority: "5",
    search: "  Task #05  ",
  });
  assert.deepEqual(filters, {
    status: "TODO",
    minPriority: 3,
    maxPriority: 5,
    search: "Task #05",
  });

  const ignored = parseTaskFilters({
    status: "DROP_TABLE",
    priority: "not-a-number",
    search: "   ",
  });
  assert.deepEqual(ignored, {});
});

test("S11: runPaginatedQuery runs findMany and count in parallel and computes meta accurately", async () => {
  const calls = [];
  const res = await runPaginatedQuery(
    async (args) => {
      calls.push(`find:${args.page}:${args.filters.status || "ALL"}`);
      return [{ id: "1" }, { id: "2" }];
    },
    async (args) => {
      calls.push(`count:${args.filters.status || "ALL"}`);
      return 25;
    },
    { page: 2, limit: 10, status: "DONE" }
  );

  assert.equal(calls.length, 2);
  assert.deepEqual(res.filters, { status: "DONE" });
  assert.deepEqual(res.meta, {
    page: 2,
    limit: 10,
    totalDocs: 25,
    totalPages: 3,
    hasNextPage: true,
    hasPrevPage: true,
  });

  const empty = await runPaginatedQuery(
    async () => [],
    async () => 0,
    { page: 1, limit: 10 }
  );
  assert.equal(empty.meta.totalPages, 1);
  assert.equal(empty.meta.hasNextPage, false);
  assert.equal(empty.meta.hasPrevPage, false);
});

test("S11: createGracefulShutdown flips readiness, drains HTTP before DB, and is idempotent", async () => {
  const events = [];
  const fakeServer = {
    close(cb) {
      events.push("2-http-closed");
      cb();
    },
  };
  const fakePrisma = {
    async $disconnect() {
      events.push("3-db-disconnected");
    },
  };

  const shutdown = createGracefulShutdown({
    server: fakeServer,
    prisma: fakePrisma,
    onStateChange: (state) => events.push(`1-state-${state}`),
  });

  const first = await shutdown("SIGTERM");
  const second = await shutdown("SIGINT");

  assert.deepEqual(first, { executed: true, signal: "SIGTERM", forced: false });
  assert.deepEqual(second, { executed: false, signal: "SIGINT", forced: false });
  assert.deepEqual(events, ["1-state-draining", "2-http-closed", "3-db-disconnected"]);
});

test("S11: createGracefulShutdown triggers force-exit fallback if HTTP drain hangs", async () => {
  let forcedSignal = null;
  const hungServer = {
    close() {
      // Never invokes callback (simulates hung keep-alive socket)
    },
  };

  const shutdown = createGracefulShutdown({
    server: hungServer,
    prisma: null,
    timeoutMs: 30,
    onForceExit: (signal) => {
      forcedSignal = signal;
    },
  });

  const result = await shutdown("SIGTERM");
  assert.deepEqual(result, { executed: true, signal: "SIGTERM", forced: true });
  assert.equal(forcedSignal, "SIGTERM");
});

test("S11: GET /api/v1/tasks serves paginated, sorted, and filtered tasks via Clean Architecture", async () => {
  const { baseUrl, close } = await startTestServer(createApp());

  try {
    // 1. Pagination + sort
    const res = await fetch(`${baseUrl}/api/v1/tasks?page=2&limit=5&sortBy=priority&order=asc`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.length, 5);
    assert.deepEqual(body.meta, {
      page: 2,
      limit: 5,
      totalDocs: 25,
      totalPages: 5,
      hasNextPage: true,
      hasPrevPage: true,
    });

    // 2. Dynamic filtering + search
    const filteredRes = await fetch(
      `${baseUrl}/api/v1/tasks?status=TODO&minPriority=4&search=Task`
    );
    assert.equal(filteredRes.status, 200);
    const filteredBody = await filteredRes.json();
    assert.ok(filteredBody.data.length > 0);
    for (const task of filteredBody.data) {
      assert.equal(task.status, "TODO");
      assert.ok(task.priority >= 4);
      assert.ok(task.title.includes("Task"));
    }
    assert.equal(filteredBody.meta.totalDocs, filteredBody.data.length);
  } finally {
    await close();
  }
});

test("S11: /health and /ready probes + API drain guard respond properly during shutdown", async () => {
  const app = createApp();
  const { baseUrl, close } = await startTestServer(app);

  try {
    const healthRes = await fetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    assert.equal((await healthRes.json()).status, "ok");

    const readyBefore = await fetch(`${baseUrl}/ready`);
    assert.equal(readyBefore.status, 200);
    assert.equal((await readyBefore.json()).status, "ready");

    // Simulate SIGTERM entering drain mode
    app.setShuttingDown(true);

    const readyDuring = await fetch(`${baseUrl}/ready`);
    assert.equal(readyDuring.status, 503);
    assert.equal((await readyDuring.json()).status, "draining");

    const apiDuring = await fetch(`${baseUrl}/api/v1/tasks`);
    assert.equal(apiDuring.status, 503);
    assert.equal((await apiDuring.json()).errorCode, "SERVICE_UNAVAILABLE");
  } finally {
    await close();
  }
});

test("S11: S10 Clean Architecture modules (uploads & workspaces) remain wired and protected", async () => {
  const { baseUrl, close } = await startTestServer(createApp());

  try {
    const uploadRes = await fetch(`${baseUrl}/api/v1/uploads`, { method: "POST" });
    assert.equal(uploadRes.status, 401);

    const wsDeleteRes = await fetch(`${baseUrl}/api/v1/workspaces/ws_1`, { method: "DELETE" });
    assert.equal(wsDeleteRes.status, 401);
  } finally {
    await close();
  }
});

test("S11: AppEventBus emits domain & lifecycle events, handles errors safely, and disposes listeners", async () => {
  const eventBus = new AppEventBus({ maxAuditLogs: 5 });
  const app = createApp({ eventBus });
  const received = [];

  const unsubscribe = eventBus.subscribeScoped(APP_EVENTS.TASKS_QUERIED, (payload) => {
    received.push(payload);
  });

  // Safe "error" listener prevents Node.js crash on emitted errors
  eventBus.emit("error", new Error("Simulated non-fatal listener error"));
  assert.equal(eventBus.errors.length, 1);

  const { baseUrl, close } = await startTestServer(app);
  try {
    const res = await fetch(`${baseUrl}/api/v1/tasks?page=1&limit=5&status=TODO`);
    assert.equal(res.status, 200);
    assert.equal(received.length, 1);
    assert.equal(received[0].page, 1);
    assert.equal(received[0].filters.status, "TODO");

    unsubscribe();
    await fetch(`${baseUrl}/api/v1/tasks?page=2&limit=5`);
    assert.equal(received.length, 1, "Unsubscribed scoped listener must not fire again");
  } finally {
    await close();
  }

  // Verify graceful shutdown emits lifecycle events and disposes listeners
  const shutdown = createGracefulShutdown({
    server: { close(cb) { cb(); } },
    prisma: null,
    eventBus,
  });
  await shutdown("SIGTERM");

  const eventNames = eventBus.auditLog.map((e) => e.event);
  assert.ok(eventNames.includes(APP_EVENTS.TASKS_QUERIED));
  assert.ok(eventNames.includes(APP_EVENTS.SHUTDOWN_STARTED));
  assert.ok(eventNames.includes(APP_EVENTS.SHUTDOWN_COMPLETED));
  assert.equal(eventBus.listenerCount(APP_EVENTS.TASKS_QUERIED), 0, "dispose() must remove listeners");
});

test("S11: AppEventBus streams domain, stdin & shutdown events to NDJSON file and flushes on dispose", async () => {
  const tmpFile = path.join(os.tmpdir(), `taskhub-s11-events-${Date.now()}.ndjson`);
  const eventBus = new AppEventBus({ logFilePath: tmpFile });

  try {
    eventBus.emit(APP_EVENTS.CONSOLE_INPUT, { message: "operator check" });
    eventBus.emit(APP_EVENTS.TASK_CREATED, { taskId: "task_99", title: "Ship S11" });

    const shutdown = createGracefulShutdown({
      server: { close(cb) { cb(); } },
      prisma: null,
      eventBus,
    });
    await shutdown("SIGINT");

    const raw = await fs.readFile(tmpFile, "utf-8");
    const lines = raw.trim().split("\n").map((line) => JSON.parse(line));
    const events = lines.map((l) => l.event);

    assert.deepEqual(events, [
      APP_EVENTS.CONSOLE_INPUT,
      APP_EVENTS.TASK_CREATED,
      APP_EVENTS.SHUTDOWN_STARTED,
      APP_EVENTS.SHUTDOWN_COMPLETED,
    ]);
    assert.equal(lines[0].payload.message, "operator check");
  } finally {
    await fs.rm(tmpFile, { force: true });
  }
});

test("S11: AppEventBus captures every HTTP API call and domain action across Auth, Workspaces, Tasks & Uploads", async () => {
  const eventBus = new AppEventBus({ maxAuditLogs: 100 });
  const app = createApp({ eventBus });
  const { baseUrl, close } = await startTestServer(app);

  try {
    // 1. Register + Login
    const regRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "events@taskhub.dev",
        name: "Event Tester",
        password: "Password123!",
        role: "MANAGER",
      }),
    });
    assert.equal(regRes.status, 201);

    const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "events@taskhub.dev",
        password: "Password123!",
      }),
    });
    assert.equal(loginRes.status, 200);
    const { data: loginData } = await loginRes.json();
    const token = loginData.accessToken;

    // 2. Create Workspace
    const wsRes = await fetch(`${baseUrl}/api/v1/workspaces`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ name: "Observability Hub" }),
    });
    assert.equal(wsRes.status, 201);

    // 3. Trigger Upload Rejection (emits upload.rejected + http.error)
    const upRes = await fetch(`${baseUrl}/api/v1/uploads`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ originalName: "evil.exe", mimetype: "application/x-msdownload", size: 100 }),
    });
    assert.equal(upRes.status, 415);

    const recorded = eventBus.auditLog.map((e) => e.event);
    assert.ok(recorded.includes(APP_EVENTS.HTTP_REQUEST_COMPLETED));
    assert.ok(recorded.includes(APP_EVENTS.AUTH_REGISTERED));
    assert.ok(recorded.includes(APP_EVENTS.AUTH_LOGGED_IN));
    assert.ok(recorded.includes(APP_EVENTS.WORKSPACE_CREATED));
    assert.ok(recorded.includes(APP_EVENTS.UPLOAD_REJECTED));
    assert.ok(recorded.includes(APP_EVENTS.HTTP_ERROR));
  } finally {
    await close();
  }
});

test("S11: AppEventBus.archiveLogs() compresses NDJSON logs via stream.pipeline() + Gzip", async () => {
  const tmpFile = path.join(os.tmpdir(), `taskhub-s11-pipe-${Date.now()}.ndjson`);
  const gzFile = `${tmpFile}.gz`;
  const eventBus = new AppEventBus({ logFilePath: tmpFile });

  try {
    eventBus.emit(APP_EVENTS.CONSOLE_INPUT, { message: "compress me with pipeline" });
    // Wait briefly so the append stream flushes the line before reading
    await new Promise((r) => setTimeout(r, 30));

    const info = await eventBus.archiveLogs(gzFile);
    assert.equal(info.archivePath, gzFile);

    const compressed = await fs.readFile(gzFile);
    const decompressed = gunzipSync(compressed).toString("utf-8").trim();
    const parsed = JSON.parse(decompressed.split("\n")[0]);
    assert.equal(parsed.event, APP_EVENTS.CONSOLE_INPUT);
    assert.equal(parsed.payload.message, "compress me with pipeline");
    assert.ok(eventBus.auditLog.some((e) => e.event === APP_EVENTS.LOGS_ARCHIVED));
  } finally {
    await eventBus.dispose();
    await fs.rm(tmpFile, { force: true });
    await fs.rm(gzFile, { force: true });
  }
});
