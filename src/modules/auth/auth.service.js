import {
  hashPassword,
  verifyPassword,
  signJwt,
  verifyJwt,
  sanitizeUserDto,
} from "./crypto-auth.js";
import { UserRepository } from "./user.repository.js";

export class AuthService {
  constructor(
    jwtSecret = "taskhub_s09_jwt_secret",
    webhookSecret = "taskhub_s09_webhook_secret",
    refreshSecret = "taskhub_s09_refresh_secret",
    userRepo = new UserRepository()
  ) {
    this.jwtSecret = jwtSecret;
    this.webhookSecret = webhookSecret;
    this.refreshSecret = refreshSecret;
    this.userRepo = userRepo;
  }

  async register({ email, name, password, role = "MEMBER" }) {
    const cleanEmail = email?.trim().toLowerCase() || "";
    if (!cleanEmail || !password || password.length < 6) {
      const err = new Error("Valid email and password (>= 6 chars) are required");
      err.statusCode = 422;
      err.errorCode = "VALIDATION_ERROR";
      throw err;
    }

    const exists = this.userRepo.findByEmail(cleanEmail);
    if (exists) {
      const err = new Error("Email is already registered");
      err.statusCode = 409;
      err.errorCode = "EMAIL_TAKEN";
      throw err;
    }

    const user = this.userRepo.create({
      email: cleanEmail,
      name: name?.trim() || "Member",
      role,
      passwordHash: await hashPassword(password),
    });

    return sanitizeUserDto(user);
  }

  async login({ email, password }) {
    const cleanEmail = email?.trim().toLowerCase() || "";
    const user = this.userRepo.findByEmail(cleanEmail);

    // TODO(student): SECURITY BUG (User Enumeration)!
    // Returning different status codes / messages for "email not found" vs "wrong password"
    // lets attackers harvest registered user emails!
    // Fix this so BOTH cases throw statusCode = 401 (errorCode = "INVALID_CREDENTIALS")
    // with the exact same message: "Invalid email or password"
    if (!user) {
      const err = new Error("User with that email does not exist");
      err.statusCode = 404;
      err.errorCode = "USER_NOT_FOUND";
      throw err;
    }

    if (!(await verifyPassword(password || "", user.passwordHash))) {
      const err = new Error("Incorrect password for this account");
      err.statusCode = 401;
      err.errorCode = "WRONG_PASSWORD";
      throw err;
    }

    const accessToken = signJwt(
      { sub: user.id, email: user.email, role: user.role },
      this.jwtSecret,
      900
    );

    // TODO(student): Dual-Token Auth!
    // Sign a 7-day refreshToken using this.refreshSecret ({ sub: user.id }, 7 * 24 * 3600)
    // and include it in the returned object: { accessToken, refreshToken, user: sanitizeUserDto(user) }.
    return {
      accessToken,
      user: sanitizeUserDto(user),
    };
  }

  refresh(refreshToken) {
    // TODO(student): Implement refresh token verification & rotation!
    // 1. If !refreshToken or this.userRepo.isRefreshTokenRevoked(refreshToken),
    //    throw 401 (errorCode = "INVALID_REFRESH_TOKEN").
    // 2. Verify refreshToken with verifyJwt(refreshToken, this.refreshSecret);
    //    catch errors and throw 401 (errorCode = "INVALID_REFRESH_TOKEN").
    // 3. Look up user via this.userRepo.findById(decoded.sub); if missing, throw 401.
    // 4. Sign and return a fresh { accessToken, user: sanitizeUserDto(user) }.
    void refreshToken;
    void verifyJwt;
    const err = new Error("Refresh flow not implemented yet");
    err.statusCode = 501;
    err.errorCode = "NOT_IMPLEMENTED";
    throw err;
  }

  logout(refreshToken) {
    // TODO(student): Revoke refreshToken via this.userRepo.revokeRefreshToken(refreshToken) if provided.
    void refreshToken;
  }

  listUsers() {
    return this.userRepo.findAll().map(sanitizeUserDto);
  }
}
