# Student Lab — Session 12: Production Hardening, Refresh Tokens, Atomic Transactions & API Testing

## Setup
```bash
npm install
npm test
```

---

## Part A: Perimeter Security Hardening (`src/middlewares/security-hardening.js`) (~20 min)
1. **`securityHeadersMiddleware(req, res, next)`**:
   - Set `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Strict-Transport-Security: max-age=31536000; includeSubDomains`, and `X-XSS-Protection: 0`, then call `next()`.
2. **`createCorsMiddleware(allowedOrigins)`**:
   - Always set `Vary: Origin`.
   - If `req.headers.origin` is missing, call `next()`.
   - If `allowedOrigins.includes(origin)`, set `Access-Control-Allow-Origin`, `Access-Control-Allow-Credentials`, `Access-Control-Allow-Methods`, and `Access-Control-Allow-Headers`. Respond `204` on `OPTIONS`, else call `next()`.
   - If the origin is untrusted, return `403` with `{ success: false, errorCode: "ORIGIN_NOT_ALLOWED", message: "CORS origin is not allowed" }`.
3. **`createRateLimiter({ windowMs, maxRequests, nowFn })`**:
   - Track request count per IP within `windowMs`, set `X-RateLimit-Limit` and `X-RateLimit-Remaining`.
   - When `entry.count > maxRequests`, set `Retry-After` (in seconds) and return `429` with `errorCode: "RATE_LIMIT_EXCEEDED"`.

---

## Part B: Refresh Token Rotation & Reuse Detection (`src/modules/auth/refresh-token-service.js`) (~20 min)
1. Store refresh tokens hashed with `hashToken()` (never store raw tokens as keys in `this.tokens`).
2. In `rotateRefreshToken(rawRefreshToken)`:
   - Look up the token by its SHA-256 hash; if missing, throw an `Error` with `statusCode = 401` and `errorCode = "INVALID_REFRESH_TOKEN"`.
   - If `record.revoked === true`, call `this.revokeFamily(record.familyId)` to lock down the entire session family and throw `401` with `errorCode = "TOKEN_REUSE_DETECTED"`.
   - Otherwise, mark `record.revoked = true`, issue a new token pair in the same `familyId`, link `replacedByHash`, and return the new pair.

---

## Part C: Atomic `$transaction` & TTL Cache-Aside (`src/modules/workspaces/workspace-onboarding.js`) (~20 min)
1. In `onboardWorkspaceAtomically(db, { name, ownerId, failAudit })`:
   - Wrap workspace creation, `OWNER` membership creation, and `WORKSPACE_ONBOARDED` audit log inside `await db.$transaction(async (tx) => { ... })` so a failure rolls back 100% of writes.
2. In `TtlCache.getOrSet(key, ttlMs, fetcherFn)`:
   - Return `{ value: entry.value, cacheHit: true }` when cached and `now < entry.expiresAt`.
   - Otherwise fetch fresh data, store it with `expiresAt = this.nowFn() + ttlMs`, and return `{ value, cacheHit: false }`.

---

## Part D: Write an HTTP Rate-Limit Integration Test (`tests/s12.test.js`) (~10 min)
1. Open the final test in `tests/s12.test.js`.
2. Replace the `assert.fail("TODO(student)...")` stub by sending a 4th `POST /api/v1/auth/login` request and asserting `throttled.status === 429` and `Number(throttled.headers.get("retry-after")) >= 1`.
3. Run `npm test` — all **9/9 tests** must pass!
