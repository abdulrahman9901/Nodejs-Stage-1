# Instructor Explain Guide — Session 12: Production Hardening, Refresh Tokens, Atomic Transactions & Automated API Testing

> **Branch**: `instructor/s12-production-hardening-and-testing`  
> **Student Lab Branch**: `student/s12-production-hardening-lab`  
> **Slide Deck**: `Session_12_Production_Hardening_Transactions_and_Testing.pptx`  
> **Estimated Session Duration**: ~120 minutes (2 hours)

---

## 2-Hour Live Teaching Flow

### Block 1: Perimeter Security Hardening (30 min) — `src/middlewares/security-hardening.js`
- **Hide Fingerprinting & Security Headers**: Explain `app.disable("x-powered-by")` and walk through `securityHeadersMiddleware` (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Strict-Transport-Security`).
- **Strict CORS Engineering**: Contrast `cors({ origin: "*" })` vulnerabilities with `createCorsMiddleware(allowedOrigins)` (`Vary: Origin`, `204` `OPTIONS` preflight, `403 ORIGIN_NOT_ALLOWED` rejection).
- **Brute-Force Rate Limiting**: Walk through `createRateLimiter` setting `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and returning `429` + `Retry-After` on login bursts.

### Block 2: Refresh Token Rotation & Reuse Detection (30 min) — `src/modules/auth/refresh-token-service.js`
- **The Revocation Gap**: Explain why long-lived stateless JWTs cannot be revoked instantly on password reset or stolen device.
- **SHA-256 Token Storage**: Show `hashToken(rawToken)` so a database dump never leaks usable refresh tokens.
- **Token Families & Theft Lockdown**: Walk through `rotateRefreshToken()` marking used tokens `revoked = true`, issuing a new pair in the same `familyId`, and calling `revokeFamily()` when an already-revoked token is replayed (`TOKEN_REUSE_DETECTED`).

### Block 3: Atomic `$transaction` & TTL Cache-Aside (30 min) — `src/modules/workspaces/workspace-onboarding.js`
- **All-or-Nothing Consistency**: Explain partial-write corruption when sequential `await` calls fail halfway, and demonstrate `onboardWorkspaceAtomically()` rolling back Workspace + OWNER Membership + AuditLog on failure.
- **TTL Cache-Aside & Invalidation**: Walk through `TtlCache.getOrSet()` serving `X-Cache: MISS` -> `HIT` and `cache.invalidate("workspaces:stats")` on writes (`POST /api/v1/workspaces/onboard`) so dashboards never serve stale counts.

### Block 4: Automated Unit & HTTP Integration Testing (30 min) — `tests/s12.test.js`
- **Unit vs Integration**: Show fast unit tests with mock `res` / injected `nowFn` clocks vs full Express HTTP integration tests using `app.listen(0, "127.0.0.1")` + native `fetch()`.
- **Verification**: Run `npm test` — all **9/9 tests** must pass (1 in `tests/base.test.js` + 8 in `tests/s12.test.js`).
