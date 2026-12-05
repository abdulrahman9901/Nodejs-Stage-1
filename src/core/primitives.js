import { EventEmitter } from "node:events";
import { Readable, Transform, Writable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGzip, createGunzip } from "node:zlib";

export function getUtf8ContentLength(text) {
  // TODO(student): Bug! text.length counts UTF-16 code units, not UTF-8 bytes!
  return text.length;
}

export function createSafeZeroBuffer(size) {
  // TODO(student): Return a zero-filled Buffer of `size` bytes using Buffer.alloc()
  return Buffer.allocUnsafe(size);
}

export class AuditEventBus extends EventEmitter {
  constructor() {
    super();
    this.logs = [];
    this.errors = [];
    this.readyAt = null;
    // TODO(student): Use this.once("ready", ...) to set this.readyAt = new Date().toISOString()
    // TODO(student): Listen for "audit" events and push { timestamp, ...entry } into this.logs
    // TODO(student): Attach a safe "error" listener that pushes err.message (or String(err))
    //                into this.errors so unhandled "error" events never crash Node.js!
  }

  subscribeScoped(eventName, handler) {
    // TODO(student): Register `handler` on `eventName` and return an unsubscribe() function calling this.off(...)
    return () => {};
  }
}

export function createPiiRedactingTransform() {
  // TODO(student): Return a Transform stream that replaces emails with [REDACTED_EMAIL]
  //                and "Bearer <token>" with "Bearer [REDACTED_TOKEN]"
  return new Transform({
    transform(chunk, _encoding, callback) {
      callback(null, chunk);
    },
  });
}

export async function readJsonBodyWithLimit(req, maxBytes = 64 * 1024) {
  // TODO(student): Iterate `for await (const chunk of req)`, track totalBytes,
  //                throw an Error with err.statusCode = 413 if totalBytes > maxBytes,
  //                concat chunks with Buffer.concat(), and JSON.parse (throw err.statusCode = 400 on invalid JSON)
  return { data: {}, bytes: 0 };
}

export async function compressTextWithPipeline(inputText) {
  // TODO(student): Use pipeline(Readable.from([inputText]), createGzip(), collectStream)
  return Buffer.from(inputText);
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
