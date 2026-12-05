import crypto from "node:crypto";

/**
 * Hash raw refresh tokens before storing in the database so DB leaks cannot hijack sessions.
 */
export function hashToken(rawToken) {
  return crypto.createHash("sha256").update(String(rawToken)).digest("hex");
}

/**
 * Refresh token rotation service with family-wide theft/reuse detection.
 */
export class RefreshTokenService {
  constructor() {
    this.tokens = new Map();
  }

  issueTokenPair(userId, familyId = crypto.randomUUID()) {
    const accessToken = `atk_${crypto.randomUUID()}`;
    const refreshToken = `rtk_${crypto.randomBytes(32).toString("hex")}`;
    const tokenHash = hashToken(refreshToken);

    this.tokens.set(tokenHash, {
      tokenHash,
      userId,
      familyId,
      revoked: false,
      replacedByHash: null,
      createdAt: new Date().toISOString(),
    });

    return { accessToken, refreshToken, familyId };
  }

  revokeFamily(familyId) {
    let count = 0;
    for (const record of this.tokens.values()) {
      if (record.familyId === familyId) {
        record.revoked = true;
        count += 1;
      }
    }
    return count;
  }

  rotateRefreshToken(rawRefreshToken) {
    const tokenHash = hashToken(rawRefreshToken);
    const record = this.tokens.get(tokenHash);

    if (!record) {
      const err = new Error("Invalid refresh token");
      err.statusCode = 401;
      err.errorCode = "INVALID_REFRESH_TOKEN";
      throw err;
    }

    if (record.revoked === true) {
      // Reuse of an already-rotated token indicates theft: lock down the entire session family
      this.revokeFamily(record.familyId);
      const err = new Error("Refresh token reuse detected; entire session family revoked");
      err.statusCode = 401;
      err.errorCode = "TOKEN_REUSE_DETECTED";
      throw err;
    }

    record.revoked = true;
    const nextPair = this.issueTokenPair(record.userId, record.familyId);
    record.replacedByHash = hashToken(nextPair.refreshToken);
    return nextPair;
  }
}
