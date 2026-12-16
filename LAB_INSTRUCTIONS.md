# Student Lab — Session 9: Password Hashing, HMAC, JWTs & RBAC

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

## Part B: Fix User Enumeration & Implement the RBAC Guard (~15 min)
1. Open `src/modules/auth/auth.service.js` and inspect `login({ email, password })`.
   - Fix `login()` so **both** missing user and wrong password throw `statusCode = 401` (`errorCode = "INVALID_CREDENTIALS"`) with the exact same message: `"Invalid email or password"`.
2. Open `src/middlewares/auth-guards.js` and implement **`authorizeRoles(...allowedRoles)`**:
   - If `!req.user` → return `401` with `errorCode: "UNAUTHENTICATED"`.
   - If `!allowedRoles.includes(req.user.role)` → return `403` with `errorCode: "FORBIDDEN_ROLE"`.
   - Otherwise call `next()`.

## Part C: Verify (~10 min)
1. Run `npm test` — all **7/7** security tests must pass!
2. Run `npm run dev` and test `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `GET /api/v1/auth/users` (`403` for `MEMBER`, `200` for `ADMIN`/`MANAGER`), and `POST /api/v1/webhooks/tasks` (with `X-TaskHub-Signature`) in Postman.
