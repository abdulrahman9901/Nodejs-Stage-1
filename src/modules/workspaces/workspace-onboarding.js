import crypto from "node:crypto";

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
      state.workspaces = draft.workspaces;
      state.memberships = draft.memberships;
      state.auditLogs = draft.auditLogs;
      return result;
    },
  };
}

export async function onboardWorkspaceAtomically(db, { name, ownerId, failAudit = false } = {}) {
  if (!name || typeof name !== "string" || !ownerId || typeof ownerId !== "string") {
    const err = new Error("Both workspace name and ownerId are required");
    err.statusCode = 422;
    err.errorCode = "VALIDATION_ERROR";
    throw err;
  }

  // TODO(student): Bug! Writing directly without db.$transaction() leaves partial records on failure!
  const workspace = {
    id: `ws_${crypto.randomUUID().slice(0, 8)}`,
    name: name.trim(),
    ownerId,
  };
  db.state.workspaces.push(workspace);

  const membership = {
    workspaceId: workspace.id,
    userId: ownerId,
    role: "OWNER",
  };
  db.state.memberships.push(membership);

  if (failAudit) {
    throw new Error("Audit log write failed");
  }

  const auditLog = {
    action: "WORKSPACE_ONBOARDED",
    workspaceId: workspace.id,
    actorId: ownerId,
  };
  db.state.auditLogs.push(auditLog);

  return { workspace, membership, auditLog };
}

export class TtlCache {
  constructor(nowFn = () => Date.now()) {
    this.nowFn = nowFn;
    this.store = new Map();
  }

  async getOrSet(key, ttlMs, fetcherFn) {
    // TODO(student): Return { value, cacheHit: true } when cached & not expired;
    //                otherwise call fetcherFn(), store with expiresAt = nowFn() + ttlMs, return { value, cacheHit: false }
    void key;
    void ttlMs;
    const value = await fetcherFn();
    return { value, cacheHit: false };
  }

  invalidate(key) {
    this.store.delete(key);
  }
}
