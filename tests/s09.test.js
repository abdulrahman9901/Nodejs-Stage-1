import test from "node:test";
import assert from "node:assert/strict";
import {
  hashPassword,
  verifyPassword,
  signHmac,
  verifyHmac,
  signJwt,
  verifyJwt,
  sanitizeUserDto,
} from "../src/modules/auth/crypto-auth.js";
import { AuthService } from "../src/modules/auth/auth.service.js";
import { createApp } from "../src/app.js";

test("S09: Salted async scrypt password hashes differ for same password and verify accurately", async () => {
  const h1 = await hashPassword("Secret123!");
  const h2 = await hashPassword("Secret123!");
  assert.notEqual(h1, h2, "Unique random salt must produce different hashes");
  assert.equal(h1.includes("Secret123!"), false);
  assert.equal(await verifyPassword("Secret123!", h1), true);
  assert.equal(await verifyPassword("WrongPass!", h1), false);
});

test("S09: JWT signs, verifies, and rejects tampered or expired tokens", () => {
  const secret = "super_strong_256bit_course_secret";
  const token = signJwt({ sub: "user_1", role: "MEMBER" }, secret, 300);
  const decoded = verifyJwt(token, secret);
  assert.equal(decoded.sub, "user_1");
  assert.equal(decoded.role, "MEMBER");

  const [h, , s] = token.split(".");
  const fakePayload = Buffer.from(JSON.stringify({ sub: "user_1", role: "ADMIN" })).toString("base64url");
  assert.throws(() => verifyJwt(`${h}.${fakePayload}.${s}`, secret), /INVALID_SIGNATURE/);
  assert.throws(() => verifyJwt(`${h}.${fakePayload}.short`, secret), /INVALID_SIGNATURE/);

  const expiredToken = signJwt({ sub: "user_1" }, secret, -10);
  assert.throws(() => verifyJwt(expiredToken, secret), /TOKEN_EXPIRED/);
});

test("S09: sanitizeUserDto strips passwordHash completely", () => {
  const dto = sanitizeUserDto({ id: "1", email: "a@b.com", passwordHash: "salt:hash" });
  assert.equal("passwordHash" in dto, false);
});

test("S09: Auth endpoints hash passwords, strip DTOs, issue JWTs, serve /auth/me, and prevent User Enumeration", async () => {
  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const regRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "sara@taskhub.dev", name: "Sara", password: "Password123!" }),
    });
    assert.equal(regRes.status, 201);
    const regBody = await regRes.json();
    assert.equal(regBody.data.email, "sara@taskhub.dev");
    assert.equal("passwordHash" in regBody.data, false);

    const unknownEmailRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "nobody@taskhub.dev", password: "Password123!" }),
    });
    const wrongPassRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "sara@taskhub.dev", password: "WrongPassword!" }),
    });
    assert.equal(unknownEmailRes.status, 401);
    assert.equal(wrongPassRes.status, 401);
    const unknownBody = await unknownEmailRes.json();
    const wrongPassBody = await wrongPassRes.json();
    assert.equal(unknownBody.message, wrongPassBody.message);

    const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "sara@taskhub.dev", password: "Password123!" }),
    });
    assert.equal(loginRes.status, 200);
    const loginBody = await loginRes.json();
    assert.ok(loginBody.data.accessToken);
    assert.equal("passwordHash" in loginBody.data.user, false);

    const unauthMe = await fetch(`${baseUrl}/api/v1/auth/me`);
    assert.equal(unauthMe.status, 401);

    const meRes = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${loginBody.data.accessToken}` },
    });
    assert.equal(meRes.status, 200);
    const meBody = await meRes.json();
    assert.equal(meBody.data.email, "sara@taskhub.dev");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("S09: HMAC-SHA256 signs payloads, verifies authentic signatures, and rejects tampering", () => {
  const secret = "taskhub_webhook_signing_secret";
  const payload = JSON.stringify({ event: "task.completed", taskId: "t_42" });
  const sig = signHmac(payload, secret, "hex");

  assert.equal(verifyHmac(payload, sig, secret, "hex"), true);
  assert.equal(verifyHmac(JSON.stringify({ event: "task.deleted", taskId: "t_42" }), sig, secret, "hex"), false);
  assert.equal(verifyHmac(payload, sig, "wrong_secret", "hex"), false);
  assert.equal(verifyHmac(payload, "short", secret, "hex"), false);
});

test("S09: RBAC enforces 401 vs 403 on /api/v1/auth/users and HMAC protects /api/v1/webhooks/tasks", async () => {
  const authService = new AuthService("test_jwt_secret", "test_webhook_secret");
  await authService.register({ email: "member@taskhub.dev", name: "Mona", password: "Password123!", role: "MEMBER" });
  await authService.register({ email: "admin@taskhub.dev", name: "Omar", password: "Password123!", role: "ADMIN" });

  const { accessToken: memberToken } = await authService.login({ email: "member@taskhub.dev", password: "Password123!" });
  const { accessToken: adminToken } = await authService.login({ email: "admin@taskhub.dev", password: "Password123!" });

  const app = createApp(authService);
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. RBAC: Unauthenticated -> 401
    const noAuth = await fetch(`${baseUrl}/api/v1/auth/users`);
    assert.equal(noAuth.status, 401);

    // 2. RBAC: Authenticated MEMBER -> 403 FORBIDDEN_ROLE
    const memberRes = await fetch(`${baseUrl}/api/v1/auth/users`, {
      headers: { Authorization: `Bearer ${memberToken}` },
    });
    assert.equal(memberRes.status, 403);
    const memberBody = await memberRes.json();
    assert.equal(memberBody.errorCode, "FORBIDDEN_ROLE");

    // 3. RBAC: Authenticated ADMIN -> 200 OK with sanitized users
    const adminRes = await fetch(`${baseUrl}/api/v1/auth/users`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminRes.status, 200);
    const adminBody = await adminRes.json();
    assert.equal(adminBody.data.length, 2);
    assert.equal("passwordHash" in adminBody.data[0], false);

    // 4. Webhook HMAC: Missing or tampered signature -> 401
    const webhookPayload = { event: "task.created", taskId: "t_99" };
    const badWebhook = await fetch(`${baseUrl}/api/v1/webhooks/tasks`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-TaskHub-Signature": "deadbeef",
      },
      body: JSON.stringify(webhookPayload),
    });
    assert.equal(badWebhook.status, 401);

    // 5. Webhook HMAC: Valid HMAC-SHA256 signature -> 200 OK
    const validSig = signHmac(JSON.stringify(webhookPayload), "test_webhook_secret", "hex");
    const okWebhook = await fetch(`${baseUrl}/api/v1/webhooks/tasks`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-TaskHub-Signature": validSig,
      },
      body: JSON.stringify(webhookPayload),
    });
    assert.equal(okWebhook.status, 200);
    const okWebhookBody = await okWebhook.json();
    assert.equal(okWebhookBody.data.event, "task.created");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("S09: Dual-token login sets HttpOnly refreshToken cookie, /refresh issues new accessToken, and /logout revokes it", async () => {
  const app = createApp(new AuthService("test_jwt", "test_webhook", "test_refresh"));
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "nadia@taskhub.dev", name: "Nadia", password: "Password123!" }),
    });

    const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "nadia@taskhub.dev", password: "Password123!" }),
    });
    assert.equal(loginRes.status, 200);
    const loginBody = await loginRes.json();
    assert.ok(loginBody.data.accessToken);
    assert.equal("refreshToken" in loginBody.data, false, "Refresh token must stay in HttpOnly cookie, not JSON");

    const setCookie = loginRes.headers.get("set-cookie") || "";
    assert.ok(setCookie.includes("refreshToken="));
    assert.ok(setCookie.toLowerCase().includes("httponly"));
    const cookiePair = setCookie.split(";")[0];

    // 1. Missing refresh cookie -> 401
    const noCookieRes = await fetch(`${baseUrl}/api/v1/auth/refresh`, { method: "POST" });
    assert.equal(noCookieRes.status, 401);

    // 2. Valid HttpOnly refresh cookie -> 200 + fresh accessToken that works on /auth/me
    const refreshRes = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
      method: "POST",
      headers: { Cookie: cookiePair },
    });
    assert.equal(refreshRes.status, 200);
    const refreshBody = await refreshRes.json();
    assert.ok(refreshBody.data.accessToken);

    const meRes = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${refreshBody.data.accessToken}` },
    });
    assert.equal(meRes.status, 200);

    // 3. Logout revokes refresh token -> subsequent /refresh returns 401
    const logoutRes = await fetch(`${baseUrl}/api/v1/auth/logout`, {
      method: "POST",
      headers: { Cookie: cookiePair },
    });
    assert.equal(logoutRes.status, 200);

    const afterLogoutRes = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
      method: "POST",
      headers: { Cookie: cookiePair },
    });
    assert.equal(afterLogoutRes.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("S09: Full middleware chain on POST /workspaces/:workspaceId/tasks enforces 401 -> 403 -> 422 -> 201", async () => {
  const authService = new AuthService("test_jwt", "test_webhook", "test_refresh");
  await authService.register({ email: "member2@taskhub.dev", name: "Ali", password: "Password123!", role: "MEMBER" });
  await authService.register({ email: "admin2@taskhub.dev", name: "Laila", password: "Password123!", role: "ADMIN" });

  const { accessToken: memberToken } = await authService.login({ email: "member2@taskhub.dev", password: "Password123!" });
  const { accessToken: adminToken } = await authService.login({ email: "admin2@taskhub.dev", password: "Password123!" });

  const app = createApp(authService);
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const { port } = server.address();
  const wsId = "65f1a9c0e4b0a1d2c3f4e5a6";
  const url = `http://127.0.0.1:${port}/api/v1/workspaces/${wsId}/tasks`;

  try {
    // 1. No token -> 401 UNAUTHENTICATED (authenticate)
    const r401 = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Ship S09" }),
    });
    assert.equal(r401.status, 401);

    // 2. MEMBER role -> 403 FORBIDDEN_ROLE (authorizeRoles)
    const r403 = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${memberToken}` },
      body: JSON.stringify({ title: "Ship S09" }),
    });
    assert.equal(r403.status, 403);

    // 3. ADMIN role + invalid body -> 422 VALIDATION_ERROR (validate)
    const r422 = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ title: "ab" }),
    });
    assert.equal(r422.status, 422);

    // 4. ADMIN role + valid body -> 201 Created (controller)
    const r201 = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ title: "  Ship S09 Auth Pipeline  " }),
    });
    assert.equal(r201.status, 201);
    const body = await r201.json();
    assert.equal(body.data.title, "Ship S09 Auth Pipeline");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
