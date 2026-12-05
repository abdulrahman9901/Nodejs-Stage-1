import { EventEmitter } from "node:events";
import { Readable, Transform, Writable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGzip, createGunzip } from "node:zlib";

export function getUtf8ContentLength(text) {
  return Buffer.byteLength(text, "utf-8");
}

export function createSafeZeroBuffer(size) {
  // Always use Buffer.alloc() for sensitive/new buffers; allocUnsafe() can expose old memory
  return Buffer.alloc(size);
}

export class AuditEventBus extends EventEmitter {
  constructor() {
    super();
    this.logs = [];
    this.errors = [];
    this.readyAt = null;

    this.once("ready", () => {
      this.readyAt = new Date().toISOString();
    });

    this.on("audit", (entry) => {
      this.logs.push({ timestamp: new Date().toISOString(), ...entry });
    });

    // Safe error listener: prevents unhandled "error" events from crashing Node.js
    this.on("error", (err) => {
      this.errors.push(err instanceof Error ? err.message : String(err));
    });
  }

  subscribeScoped(eventName, handler) {
    this.on(eventName, handler);
    return () => {
      this.off(eventName, handler);
    };
  }
}

export function createPiiRedactingTransform() {
  return new Transform({
    transform(chunk, _encoding, callback) {
      const text = chunk.toString("utf-8");
      const redacted = text
        .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, "[REDACTED_EMAIL]")
        .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED_TOKEN]");
      callback(null, redacted);
    },
  });
}

export async function readJsonBodyWithLimit(req, maxBytes = 64 * 1024) {
  const chunks = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > maxBytes) {
      const err = new Error(`Payload exceeds ${maxBytes} bytes limit`);
      err.statusCode = 413;
      throw err;
    }
    chunks.push(chunk);
  }

  const raw = Buffer.concat(chunks).toString("utf-8").trim();
  if (!raw) {
    return { data: {}, bytes: 0 };
  }

  try {
    return { data: JSON.parse(raw), bytes: totalBytes };
  } catch {
    const err = new Error("Invalid JSON payload");
    err.statusCode = 400;
    throw err;
  }
}

export async function compressTextWithPipeline(inputText) {
  const chunks = [];
  const collect = new Writable({
    write(chunk, _enc, cb) {
      chunks.push(chunk);
      cb();
    },
  });
  await pipeline(Readable.from([inputText]), createGzip(), collect);
  return Buffer.concat(chunks);
}

export async function decompressBuffer(gzBuffer) {
  const chunks = [];
  const collect = new Writable({
    write(chunk, _enc, cb) {
      chunks.push(chunk);
      cb();
    },
  });
  await pipeline(Readable.from([gzBuffer]), createGunzip(), collect);
  return Buffer.concat(chunks).toString("utf-8");
}
