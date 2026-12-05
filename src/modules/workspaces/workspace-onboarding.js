import crypto from "node:crypto";

/**
 * In-memory store modeling Prisma's interactive $transaction(fn) rollback semantics.
 */
export function createTransactionalStore(initial = {}) {
  const state = {
    workspaces: [...(initial.workspaces || [])],
    memberships: [...(initial.memberships || [])],
    auditLogs: [...(initial.auditLogs || [])],
  };

  return {
    state,
    async $transaction(fn) {
      const draft = {
        workspaces: state.workspaces.map((w) => ({ ...w })),
        memberships: state.memberships.map((m) => ({ ...m })),
        auditLogs: state.auditLogs.map((a) => ({ ...a })),
      };

      const tx = {
        workspace: {
          async create(record) {
            draft.workspaces.push(record);
            return record;
          },
        },
        membership: {
          async create(record) {
            draft.memberships.push(record);
            return record;
          },
        },
        auditLog: {
          async create(record) {
            draft.auditLogs.push(record);
            return record;
          },
        },
      };

      const result = await fn(tx);

      // Commit all draft changes only after the entire transaction callback resolves cleanly
      state.workspaces = draft.workspaces;
      state.memberships = draft.memberships;
      state.auditLogs = draft.auditLogs;

      return result;
    },
  };
}

/**
 * Atomically create Workspace + OWNER Membership + AuditLog, rolling back all writes on failure.
 */
export async function onboardWorkspaceAtomically(db, { name, ownerId, failAudit = false } = {}) {
  if (!name || typeof name !== "string" || !ownerId || typeof ownerId !== "string") {
    const err = new Error("Both workspace name and ownerId are required");
    err.statusCode = 422;
    err.errorCode = "VALIDATION_ERROR";
    throw err;
  }

  return db.$transaction(async (tx) => {
    const workspace = await tx.workspace.create({
      id: `ws_${crypto.randomUUID().slice(0, 8)}`,
      name: name.trim(),
      ownerId,
    });

    const membership = await tx.membership.create({
      workspaceId: workspace.id,
      userId: ownerId,
      role: "OWNER",
    });

    if (failAudit) {
      throw new Error("Audit log write failed");
    }

    const auditLog = await tx.auditLog.create({
      action: "WORKSPACE_ONBOARDED",
      workspaceId: workspace.id,
      actorId: ownerId,
    });

    return { workspace, membership, auditLog };
  });
}

/**
 * TTL Cache-Aside helper with explicit invalidation for write-through consistency.
 */
export class TtlCache {
  constructor(nowFn = () => Date.now()) {
    this.nowFn = nowFn;
    this.store = new Map();
  }

  async getOrSet(key, ttlMs, fetcherFn) {
    const now = this.nowFn();
    const entry = this.store.get(key);

    if (entry && now < entry.expiresAt) {
      return { value: entry.value, cacheHit: true };
    }

    const value = await fetcherFn();
    this.store.set(key, {
      value,
      expiresAt: this.nowFn() + ttlMs,
    });

    return { value, cacheHit: false };
  }

  invalidate(key) {
    this.store.delete(key);
  }
}
