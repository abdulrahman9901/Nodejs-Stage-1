# Student Lab — Session 9: Password Hashing, HMAC, JWTs, Dual-Token Cookies & RBAC

## Setup
```bash
npm install
```

## Part A: Fix Password Hashing, HMAC, JWT Verification & DTO Leaks (~20 min)
1. Open `src/modules/auth/crypto-auth.js`.
2. **`hashPassword(plainPassword)`**: Generate a 16-byte random hex salt and derive a 64-byte key with `await scryptAsync(plainPassword, salt, 64)`, returning `"${salt}:${derived}"`.
3. **`verifyPassword(plainPassword, storedHash)`**: Split the stored salt and hash, re-derive the key asynchronously with `await scryptAsync(...)`, verify matching byte lengths, and compare with `crypto.timingSafeEqual`.
4. **`verifyHmac(payload, signature, secret, encoding = "hex")`**:
   - Recompute `expected = signHmac(payload, secret, encoding)`.
   - Convert both strings to `Buffer`, return `false` if lengths differ, and compare using `crypto.timingSafeEqual`.
5. **`verifyJwt(token, secret)`**:
   - Verify `"${header}.${body}"` against `sig` using `verifyHmac(..., "base64url")`, throwing `new Error("INVALID_SIGNATURE")` on failure.
   - Decode the payload and reject expired tokens (`decoded.exp < Math.floor(Date.now() / 1000)`) by throwing `new Error("TOKEN_EXPIRED")`.
6. **`sanitizeUserDto(user)`**: Strip `passwordHash` before returning the user object.

## Part B: User Enumeration Defense & Dual-Token Refresh / Logout (~20 min)
1. Open `src/modules/auth/auth.service.js`:
   - **`login({ email, password })`**:
     - Fix User Enumeration so **both** missing user and wrong password throw `statusCode = 401` (`errorCode = "INVALID_CREDENTIALS"`) with the exact same message: `"Invalid email or password"`.
     - Sign a 7-day `refreshToken` using `this.refreshSecret` (`{ sub: user.id }`, `7 * 24 * 3600`) and return `{ accessToken, refreshToken, user: sanitizeUserDto(user) }`.
   - **`refresh(refreshToken)`**:
     - Reject missing or revoked (`this.userRepo.isRefreshTokenRevoked(refreshToken)`) tokens with `401` (`errorCode = "INVALID_REFRESH_TOKEN"`).
     - Verify `refreshToken` with `verifyJwt(refreshToken, this.refreshSecret)` (catching errors and throwing `401 INVALID_REFRESH_TOKEN`).
     - Look up the user via `this.userRepo.findById(decoded.sub)` (throwing `401` if not found) and return a fresh `{ accessToken, user: sanitizeUserDto(user) }`.
   - **`logout(refreshToken)`**:
     - Revoke `refreshToken` via `this.userRepo.revokeRefreshToken(refreshToken)` when provided.
2. Open `src/modules/auth/auth.controller.js`:
   - **`login`**: Set the `refreshToken` in an **`HttpOnly` cookie** (`httpOnly: true`, `secure: process.env.NODE_ENV === "production"`, `sameSite: "strict"`, `maxAge: 7 * 24 * 60 * 60 * 1000`) and return **only** `{ accessToken, user }` in the JSON `data` (never expose `refreshToken` in JSON).
   - **`logout`**: Read `refreshToken` from `getCookie(req, "refreshToken") || req.body?.refreshToken || ""`, call `this.authService.logout(token)`, and clear the cookie with `res.clearCookie("refreshToken")`.

## Part C: RBAC Guard & Middleware Pipeline Chaining (~15 min)
1. Open `src/middlewares/auth-guards.js` and implement **`authorizeRoles(...allowedRoles)`**:
   - If `!req.user` → return `401` with `errorCode: "UNAUTHENTICATED"`.
   - If `!allowedRoles.includes(req.user.role)` → return `403` with `errorCode: "FORBIDDEN_ROLE"`.
   - Otherwise call `next()`.
2. Open `src/modules/auth/auth.routes.js`:
   - Wire `validate(registerSchema)` before `controller.register` on `POST /register`.
3. Open `src/modules/tasks/task.routes.js`:
   - Chain the full security & validation middleware pipeline in strict order:
     - `GET /`: `authenticate(jwtSecret)` → `validate(taskQuerySchema)` → `controller.list`
     - `POST /`: `authenticate(jwtSecret)` → `authorizeRoles("ADMIN", "MANAGER")` → `validate(createTaskSchema)` → `controller.create`

## Part D: Verify (~10 min)
1. Run `npm test` — all **9/9** tests must pass!
2. Run `npm run dev` and import `postman/TaskHub_Session_09.postman_collection.json` to test the full flow:
   - `POST /api/v1/auth/register` (validated with Zod `registerSchema`)
   - `POST /api/v1/auth/login` (sets `HttpOnly` `refreshToken` cookie, returns `accessToken`)
   - `POST /api/v1/auth/refresh` & `POST /api/v1/auth/logout`
   - `GET /api/v1/auth/me` & `GET /api/v1/auth/users` (`401` vs `403` vs `200`)
   - `POST /api/v1/webhooks/tasks` (HMAC-SHA256 `X-TaskHub-Signature`)
   - `POST /api/v1/workspaces/:workspaceId/tasks` (`401` → `403` → `422` → `201`)
