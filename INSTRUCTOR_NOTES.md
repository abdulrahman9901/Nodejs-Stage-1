# Instructor Explain Guide — Session 9: Password Hashing, HMAC, JWTs & RBAC

## Setup
```bash
npm install
npm run dev
```

## Live Demos (~2h Session Flow)
1. **Salted Password Hashing (`src/modules/auth/crypto-auth.js`)**:
   - Show why a unique 16-byte random salt + async `scryptAsync` produces a different hash every time even for the exact same password (defeating rainbow tables).
   - Explain constant-time `crypto.timingSafeEqual` (and checking buffer lengths first!).
2. **HMAC-SHA256 Message Integrity (`signHmac` & `verifyHmac` + `POST /api/v1/webhooks/tasks`)**:
   - Contrast plain SHA-256 (integrity only, anyone can recompute) vs HMAC-SHA256 (integrity + authenticity via shared secret key).
   - Demo `verifyWebhookHmac(webhookSecret)` rejecting missing/tampered `X-TaskHub-Signature` headers (`401 INVALID_WEBHOOK_SIGNATURE`) and accepting a valid HMAC signature (`200`).
3. **RFC 7519 JWT Signing & Tamper Detection (`signJwt` & `verifyJwt`)**:
   - Show how `signJwt` and `verifyJwt` literally reuse `signHmac` / `verifyHmac` with `"base64url"` over `header.payload`.
   - Show how modifying the payload (`role: "MEMBER"` → `"ADMIN"`) breaks the HMAC signature check, and how `exp` enforces short-lived tokens.
4. **RBAC Guards (`src/middlewares/auth-guards.js`)**:
   - Walk through `authenticate(jwtSecret)` (`401 UNAUTHENTICATED`) chained with `authorizeRoles("ADMIN", "MANAGER")` (`403 FORBIDDEN_ROLE`) on `GET /api/v1/auth/users`.
   - Contrast `401 Unauthorized` (missing/invalid JWT) vs `403 Forbidden` (valid JWT, insufficient role).
5. **User Enumeration Defense & DTO Sanitization (`src/modules/auth/auth.service.js`)**:
   - Show why returning `404 "Email not found"` vs `401 "Wrong password"` lets attackers harvest registered emails, and how returning a single `401 "Invalid email or password"` fixes it.
   - Test `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `GET /api/v1/auth/users`, and `POST /api/v1/webhooks/tasks` live in Postman.
6. **Verify**: Run `npm test` (7/7 tests pass).
