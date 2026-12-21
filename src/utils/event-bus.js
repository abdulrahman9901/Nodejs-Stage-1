import { EventEmitter } from "node:events";
import fs from "node:fs";
import path from "node:path";

export const APP_EVENTS = Object.freeze({
  TASK_CREATED: "task.created",
  TASKS_QUERIED: "tasks.queried",
  CONSOLE_INPUT: "console.input",
  SHUTDOWN_STARTED: "lifecycle.shutdown.started",
  SHUTDOWN_COMPLETED: "lifecycle.shutdown.completed",
  SHUTDOWN_FORCED: "lifecycle.shutdown.forced",
});

/**
 * Production Domain & Lifecycle Event Bus (evolves S04's AuditEventBus):
 * - Decouples side effects (file-system NDJSON audit logs, metrics, webhooks) from Services & Shutdown.
 * - Registers an `"error"` listener so unhandled errors never crash the Node.js process.
 * - Optionally streams every event to disk (`logs/events.ndjson`) via `fs.createWriteStream(..., { flags: "a" })`.
 * - Bounds in-memory `auditLog` to `maxAuditLogs` entries to prevent unbounded RAM growth.
 */
export class AppEventBus extends EventEmitter {
  constructor({ maxAuditLogs = 200, logFilePath = null } = {}) {
    super();
    this.maxAuditLogs = maxAuditLogs;
    this.logFilePath = logFilePath;
    this.logStream = null;
    this.auditLog = [];
    this.errors = [];

    // Safe error listener: in Node.js, emitting "error" with no listener throws and crashes!
    this.on("error", (err) => {
      this.errors.push({
        timestamp: new Date().toISOString(),
        message: err instanceof Error ? err.message : String(err),
      });
    });

    // Optional file-system append stream (NDJSON: one JSON object per line)
    if (logFilePath) {
      fs.mkdirSync(path.dirname(logFilePath), { recursive: true });
      this.logStream = fs.createWriteStream(logFilePath, { flags: "a", encoding: "utf-8" });
      this.logStream.on("error", (err) => this.emit("error", err));
    }

    // Built-in decoupled audit subscriber for domain, stdin & lifecycle events
    for (const eventName of Object.values(APP_EVENTS)) {
      this.on(eventName, (payload) => {
        this._recordAudit(eventName, payload);
      });
    }
  }

  _recordAudit(event, payload) {
    const entry = {
      event,
      timestamp: new Date().toISOString(),
      payload,
    };

    this.auditLog.push(entry);
    if (this.auditLog.length > this.maxAuditLogs) {
      this.auditLog.shift();
    }

    if (this.logStream && !this.logStream.writableEnded) {
      this.logStream.write(`${JSON.stringify(entry)}\n`);
    }
  }

  /**
   * Scoped subscription returning an unsubscribe function to prevent listener leaks.
   */
  subscribeScoped(eventName, handler) {
    this.on(eventName, handler);
    return () => {
      this.off(eventName, handler);
    };
  }

  /**
   * Flush buffered file-system log writes and release all listeners during graceful shutdown.
   */
  async dispose() {
    if (this.logStream && !this.logStream.writableEnded) {
      await new Promise((resolve) => {
        this.logStream.end(resolve);
      });
    }
    this.removeAllListeners();
  }
}
