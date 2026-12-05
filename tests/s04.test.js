import http from "node:http";
import { Readable, Writable } from "node:stream";
import { pipeline } from "node:stream/promises";
import test from "node:test";
import assert from "node:assert/strict";
import {
  getUtf8ContentLength,
  createSafeZeroBuffer,
  AuditEventBus,
  createPiiRedactingTransform,
  compressTextWithPipeline,
  decompressBuffer,
} from "../src/core/primitives.js";
import { createStreamServer } from "../src/core/raw-http-stream.js";

function rawHttpGet(port, path, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: "127.0.0.1", port, path, method: "GET", headers }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () =>
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks),
        })
      );
    });
    req.on("error", reject);
    req.end();
  });
}

function rawHttpPost(port, path, bodyString, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port,
        path,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(bodyString, "utf-8"),
          ...headers,
        },
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () =>
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks),
          })
        );
      }
    );
    req.on("error", reject);
    req.write(bodyString);
    req.end();
  });
}

test("S04: getUtf8ContentLength measures UTF-8 bytes accurately for Arabic/Emoji", () => {
  assert.equal(getUtf8ContentLength("مرحبا"), 10);
  assert.equal(getUtf8ContentLength("🚀"), 4);
});

test("S04: AuditEventBus captures audit events and safely handles error events", () => {
  const bus = new AuditEventBus();
  bus.emit("audit", { action: "TASK_CREATED", id: "1" });
  assert.equal(bus.logs.length, 1);
  assert.equal(bus.logs[0].action, "TASK_CREATED");

  // Must NOT throw an unhandled EventEmitter error
  assert.doesNotThrow(() => bus.emit("error", new Error("Disk full")));
  assert.equal(bus.errors.length, 1);
  assert.equal(bus.errors[0], "Disk full");
});

test("S04: pipeline Gzip round-trip compresses and restores text cleanly", async () => {
  const raw = "TaskHub audit log line ".repeat(50);
  const gz = await compressTextWithPipeline(raw);
  assert.ok(gz.length < Buffer.byteLength(raw), "Compressed buffer should be smaller than raw text");
  const restored = await decompressBuffer(gz);
  assert.equal(restored, raw);
});

test("S04: raw-http-stream serves UTF-8 greeting, Gzipped NDJSON export, and records audit events", async () => {
  const bus = new AuditEventBus();
  const server = createStreamServer(bus);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();

  try {
    // 1. UTF-8 Arabic + Emoji response must not be truncated
    const greetingRes = await rawHttpGet(port, "/api/v1/greeting");
    assert.equal(greetingRes.statusCode, 200);
    const parsed = JSON.parse(greetingRes.body.toString("utf-8"));
    assert.equal(parsed.message, "مرحبا من TaskHub 🚀");
    assert.equal(Number(greetingRes.headers["content-length"]), greetingRes.body.length);

    // 2. Streaming Gzip export via pipeline()
    const exportRes = await rawHttpGet(port, "/api/v1/export", { "Accept-Encoding": "gzip" });
    assert.equal(exportRes.statusCode, 200);
    assert.equal(exportRes.headers["content-encoding"], "gzip");
    const unzipped = await decompressBuffer(exportRes.body);
    assert.ok(unzipped.includes("TaskHub Export Item #50"));

    // 3. AuditEventBus captured both HTTP events
    assert.equal(bus.logs.length, 2);
    assert.equal(bus.logs[0].action, "GREETING_VIEWED");
    assert.equal(bus.logs[1].action, "EXPORT_STREAMED");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("S04: createSafeZeroBuffer allocates zero-filled Buffer", () => {
  const buf = createSafeZeroBuffer(16);
  assert.equal(buf.length, 16);
  assert.ok(buf.every((byte) => byte === 0), "Every byte in Buffer.alloc() must be 0");
});

test("S04: AuditEventBus supports once('ready') and subscribeScoped() cleanup", () => {
  const bus = new AuditEventBus();
  bus.emit("ready");
  assert.ok(bus.readyAt, "readyAt should be set when 'ready' is emitted");

  let count = 0;
  const unsubscribe = bus.subscribeScoped("audit", () => {
    count++;
  });
  bus.emit("audit", { action: "PING" });
  assert.equal(count, 1);

  unsubscribe();
  bus.emit("audit", { action: "PING_AGAIN" });
  assert.equal(count, 1, "Handler should not fire after unsubscribe()");
});

test("S04: createPiiRedactingTransform redacts emails and Bearer tokens in pipeline", async () => {
  const input = 'user=alice@taskhub.dev auth="Bearer my_secret_token_123"\n';
  const out = [];
  await pipeline(
    Readable.from([input]),
    createPiiRedactingTransform(),
    new Writable({
      write(chunk, _enc, cb) {
        out.push(chunk.toString("utf-8"));
        cb();
      },
    })
  );
  const result = out.join("");
  assert.ok(result.includes("[REDACTED_EMAIL]"));
  assert.ok(result.includes("Bearer [REDACTED_TOKEN]"));
  assert.ok(!result.includes("alice@taskhub.dev"));
  assert.ok(!result.includes("my_secret_token_123"));
});

test("S04: POST /api/v1/ingest streams JSON body, rejects invalid JSON (400), and enforces 1KB limit (413)", async () => {
  const bus = new AuditEventBus();
  const server = createStreamServer(bus);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();

  try {
    const okRes = await rawHttpPost(port, "/api/v1/ingest", JSON.stringify({ task: "Learn Streams" }));
    assert.equal(okRes.statusCode, 201);
    const okJson = JSON.parse(okRes.body.toString("utf-8"));
    assert.equal(okJson.data.task, "Learn Streams");

    const badJsonRes = await rawHttpPost(port, "/api/v1/ingest", "{not-valid-json");
    assert.equal(badJsonRes.statusCode, 400);

    const tooLargeBody = JSON.stringify({ data: "x".repeat(1500) });
    const tooLargeRes = await rawHttpPost(port, "/api/v1/ingest", tooLargeBody);
    assert.equal(tooLargeRes.statusCode, 413);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
