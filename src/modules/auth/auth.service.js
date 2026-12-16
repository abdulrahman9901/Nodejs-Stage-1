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

    // User Enumeration Defense: identical 401 status & message whether email is missing or password is wrong
    if (!user || !(await verifyPassword(password || "", user.passwordHash))) {
      const err = new Error("Invalid email or password");
      err.statusCode = 401;
      err.errorCode = "INVALID_CREDENTIALS";
      throw err;
    }

    const accessToken = signJwt(
      { sub: user.id, email: user.email, role: user.role },
      this.jwtSecret,
      900
    );
    const refreshToken = signJwt(
      { sub: user.id },
      this.refreshSecret,
      7 * 24 * 3600
    );

    return {
      accessToken,
      refreshToken,
      user: sanitizeUserDto(user),
    };
  }

  refresh(refreshToken) {
    if (!refreshToken || this.userRepo.isRefreshTokenRevoked(refreshToken)) {
      const err = new Error("Invalid or revoked refresh token");
      err.statusCode = 401;
      err.errorCode = "INVALID_REFRESH_TOKEN";
      throw err;
    }

    let decoded;
    try {
      decoded = verifyJwt(refreshToken, this.refreshSecret);
    } catch {
      const err = new Error("Invalid or expired refresh token");
      err.statusCode = 401;
      err.errorCode = "INVALID_REFRESH_TOKEN";
      throw err;
    }

    const user = this.userRepo.findById(decoded.sub);
    if (!user) {
      const err = new Error("User not found");
      err.statusCode = 401;
      err.errorCode = "INVALID_REFRESH_TOKEN";
      throw err;
    }

    const accessToken = signJwt(
      { sub: user.id, email: user.email, role: user.role },
      this.jwtSecret,
      900
    );

    return {
      accessToken,
      user: sanitizeUserDto(user),
    };
  }

  logout(refreshToken) {
    if (refreshToken) {
      this.userRepo.revokeRefreshToken(refreshToken);
    }
  }

  listUsers() {
    return this.userRepo.findAll().map(sanitizeUserDto);
  }
}
