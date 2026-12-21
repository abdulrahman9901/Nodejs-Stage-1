import {
  hashPassword,
  verifyPassword,
  signJwt,
  verifyJwt,
  sanitizeUserDto,
} from "./crypto-auth.js";
import { UserRepository } from "./user.repository.js";
import { APP_EVENTS } from "../../utils/event-bus.js";

export class AuthService {
  constructor(
    jwtSecret = "taskhub_s09_jwt_secret",
    webhookSecret = "taskhub_s09_webhook_secret",
    refreshSecret = "taskhub_s09_refresh_secret",
    userRepo = new UserRepository(),
    eventBus = null
  ) {
    this.jwtSecret = jwtSecret;
    this.webhookSecret = webhookSecret;
    this.refreshSecret = refreshSecret;
    this.userRepo = userRepo;
    this.eventBus = eventBus;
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

    const dto = sanitizeUserDto(user);
    this.eventBus?.emit(APP_EVENTS.AUTH_REGISTERED, {
      userId: dto.id,
      email: dto.email,
      role: dto.role,
    });
    return dto;
  }

  async login({ email, password }) {
    const cleanEmail = email?.trim().toLowerCase() || "";
    const user = this.userRepo.findByEmail(cleanEmail);

    // User Enumeration Defense: identical 401 status & message whether email is missing or password is wrong
    if (!user || !(await verifyPassword(password || "", user.passwordHash))) {
      this.eventBus?.emit(APP_EVENTS.AUTH_LOGIN_FAILED, { email: cleanEmail });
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

    const dto = sanitizeUserDto(user);
    this.eventBus?.emit(APP_EVENTS.AUTH_LOGGED_IN, {
      userId: dto.id,
      email: dto.email,
      role: dto.role,
    });

    return {
      accessToken,
      refreshToken,
      user: dto,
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

    const dto = sanitizeUserDto(user);
    this.eventBus?.emit(APP_EVENTS.AUTH_REFRESHED, { userId: dto.id });

    return {
      accessToken,
      user: dto,
    };
  }

  logout(refreshToken) {
    if (refreshToken) {
      this.userRepo.revokeRefreshToken(refreshToken);
      this.eventBus?.emit(APP_EVENTS.AUTH_LOGGED_OUT, { revoked: true });
    }
  }

  listUsers() {
    return this.userRepo.findAll().map(sanitizeUserDto);
  }
}
