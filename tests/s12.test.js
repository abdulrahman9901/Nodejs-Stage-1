import test from "node:test";
import assert from "node:assert/strict";
import {
  createCorsMiddleware,
  createRateLimiter,
  securityHeadersMiddleware,
} from "../src/middlewares/security-hardening.js";
import { hashToken, RefreshTokenService } from "../src/modules/auth/refresh-token-service.js";
import {
  createTransactionalStore,
  onboardWorkspaceAtomically,
  TtlCache,
} from "../src/modules/workspaces/workspace-onboarding.js";
import { createApp } from "../src/app.js";

function createMockRes() {
  const headers = {};
  return {
    statusCode: 200,
    body: null,
    ended: false,
    headers,
    setHeader(key, value) {
      headers[key.toLowerCase()] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      this.ended = true;
      return this;
    },
    end() {
      this.ended = true;
      return this;
    },
  };
}

test("S12: securityHeadersMiddleware sets nosniff, DENY, HSTS and hides X-Powered-By", async () => {
  const res = createMockRes();
  let nextCalled = false;
  securityHeadersMiddleware({}, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(res.headers["x-content-type-options"], "nosniff");
  assert.equal(res.headers["x-frame-options"], "DENY");
  assert.equal(res.headers["referrer-policy"], "no-referrer");
  assert.match(res.headers["strict-transport-security"], /max-age=31536000/);

  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  try {
    const { port } = server.address();
    const httpRes = await fetch(`http://127.0.0.1:${port}/api/v1/workspaces/stats`);
    assert.equal(httpRes.headers.get("x-powered-by"), null);
    assert.equal(httpRes.headers.get("x-content-type-options"), "nosniff");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("S12: createCorsMiddleware allows trusted origin and rejects untrusted origin with 403", () => {
  const cors = createCorsMiddleware(["https://app.taskhub.dev"]);

  // 1. Trusted preflight OPTIONS -> 204
  const preflightRes = createMockRes();
  cors({ method: "OPTIONS", headers: { origin: "https://app.taskhub.dev" } }, preflightRes, () => {});
  assert.equal(preflightRes.statusCode, 204);
  assert.equal(preflightRes.headers["access-control-allow-origin"], "https://app.taskhub.dev");
  assert.equal(preflightRes.headers["vary"], "Origin");

  // 2. Untrusted origin -> 403 ORIGIN_NOT_ALLOWED
  const blockedRes = createMockRes();
  let nextCalled = false;
  cors({ method: "GET", headers: { origin: "https://evil.attacker.com" } }, blockedRes, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, false);
  assert.equal(blockedRes.statusCode, 403);
  assert.equal(blockedRes.body.errorCode, "ORIGIN_NOT_ALLOWED");
});

test("S12: createRateLimiter tracks remaining quota and returns 429 + Retry-After when exceeded", () => {
  let now = 1_000_000;
  const limiter = createRateLimiter({ windowMs: 30_000, maxRequests: 2, nowFn: () => now });
  const req = { ip: "10.0.0.1", headers: {} };

  const res1 = createMockRes();
  limiter(req, res1, () => {});
  assert.equal(res1.statusCode, 200);
  assert.equal(res1.headers["x-ratelimit-remaining"], "1");

  const res2 = createMockRes();
  limiter(req, res2, () => {});
  assert.equal(res2.statusCode, 200);
  assert.equal(res2.headers["x-ratelimit-remaining"], "0");

  const res3 = createMockRes();
  limiter(req, res3, () => {});
  assert.equal(res3.statusCode, 429);
  assert.equal(res3.body.errorCode, "RATE_LIMIT_EXCEEDED");
  assert.equal(res3.headers["retry-after"], "30");
});

test("S12: RefreshTokenService hashes tokens with SHA-256 and rotates valid refresh tokens", () => {
  const service = new RefreshTokenService();
  const initial = service.issueTokenPair("user_42");

  // Raw refresh token must NOT be stored directly as a Map key
  assert.equal(service.tokens.has(initial.refreshToken), false);
  assert.equal(service.tokens.has(hashToken(initial.refreshToken)), true);

  const rotated = service.rotateRefreshToken(initial.refreshToken);
  assert.notEqual(rotated.refreshToken, initial.refreshToken);
  assert.equal(rotated.familyId, initial.familyId);
  assert.equal(service.tokens.get(hashToken(initial.refreshToken)).revoked, true);
});

test("S12: RefreshTokenService reuse detection revokes the entire session family", () => {
  const service = new RefreshTokenService();
  const first = service.issueTokenPair("user_99");
  const second = service.rotateRefreshToken(first.refreshToken);

  // Attacker replays the already-rotated first refresh token
  assert.throws(
    () => service.rotateRefreshToken(first.refreshToken),
    (err) => err.statusCode === 401 && err.errorCode === "TOKEN_REUSE_DETECTED"
  );

  // The legitimate user's second token in the same family must now ALSO be revoked
  assert.throws(
    () => service.rotateRefreshToken(second.refreshToken),
    (err) => err.statusCode === 401 && err.errorCode === "TOKEN_REUSE_DETECTED"
  );
});

test("S12: onboardWorkspaceAtomically commits all 3 records on success and rolls back 100% on failure", async () => {
  const db = createTransactionalStore();

  await assert.rejects(
    () => onboardWorkspaceAtomically(db, { name: "Acme", ownerId: "u1", failAudit: true }),
    /Audit log write failed/
  );
  assert.equal(db.state.workspaces.length, 0);
  assert.equal(db.state.memberships.length, 0);
  assert.equal(db.state.auditLogs.length, 0);

  const created = await onboardWorkspaceAtomically(db, { name: "Acme", ownerId: "u1" });
  assert.equal(created.membership.role, "OWNER");
  assert.equal(db.state.workspaces.length, 1);
  assert.equal(db.state.memberships.length, 1);
  assert.equal(db.state.auditLogs.length, 1);
});

test("S12: TtlCache caches reads, expires after TTL, and refreshes after invalidate()", async () => {
  let clock = 10_000;
  const cache = new TtlCache(() => clock);
  let dbCalls = 0;

  const first = await cache.getOrSet("stats", 5_000, async () => {
    dbCalls += 1;
    return { count: dbCalls };
  });
  assert.equal(first.cacheHit, false);
  assert.equal(first.value.count, 1);

  const second = await cache.getOrSet("stats", 5_000, async () => {
    dbCalls += 1;
    return { count: dbCalls };
  });
  assert.equal(second.cacheHit, true);
  assert.equal(second.value.count, 1);

  clock += 6_000;
  const expired = await cache.getOrSet("stats", 5_000, async () => {
    dbCalls += 1;
    return { count: dbCalls };
  });
  assert.equal(expired.cacheHit, false);
  assert.equal(expired.value.count, 2);

  cache.invalidate("stats");
  const afterInvalidate = await cache.getOrSet("stats", 5_000, async () => {
    dbCalls += 1;
    return { count: dbCalls };
  });
  assert.equal(afterInvalidate.cacheHit, false);
  assert.equal(afterInvalidate.value.count, 3);
});

test("S12: Express HTTP integration verifies CORS, cache invalidation on onboard, and login rate limit (429)", async () => {
  const app = createApp({ allowedOrigins: ["https://app.taskhub.dev"], authMaxRequests: 3 });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Untrusted CORS origin is blocked
    const badOrigin = await fetch(`${baseUrl}/api/v1/workspaces/stats`, {
      headers: { Origin: "https://evil.example" },
    });
    assert.equal(badOrigin.status, 403);

    // 2. Cache MISS -> HIT -> onboard invalidates -> MISS with updated count
    const stats1 = await fetch(`${baseUrl}/api/v1/workspaces/stats`);
    assert.equal(stats1.headers.get("x-cache"), "MISS");
    const stats2 = await fetch(`${baseUrl}/api/v1/workspaces/stats`);
    assert.equal(stats2.headers.get("x-cache"), "HIT");

    const onboard = await fetch(`${baseUrl}/api/v1/workspaces/onboard`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Engineering", ownerId: "user_1" }),
    });
    assert.equal(onboard.status, 201);

    const stats3 = await fetch(`${baseUrl}/api/v1/workspaces/stats`);
    assert.equal(stats3.headers.get("x-cache"), "MISS");
    const stats3Json = await stats3.json();
    assert.equal(stats3Json.data.totalWorkspaces, 1);

    // 3. Rate-limited auth endpoint allows 3 requests and blocks the 4th with 429 + Retry-After
    for (let i = 0; i < 3; i++) {
      const ok = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: "user_1" }),
      });
      assert.equal(ok.status, 200);
    }

    const throttled = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: "user_1" }),
    });
    assert.equal(throttled.status, 429);
    assert.ok(Number(throttled.headers.get("retry-after")) >= 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
