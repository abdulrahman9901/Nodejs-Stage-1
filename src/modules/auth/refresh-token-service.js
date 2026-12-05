import crypto from "node:crypto";

export function hashToken(rawToken) {
  return crypto.createHash("sha256").update(String(rawToken)).digest("hex");
}

export class RefreshTokenService {
  constructor() {
    this.tokens = new Map();
  }

  issueTokenPair(userId, familyId = crypto.randomUUID()) {
    const accessToken = `atk_${crypto.randomUUID()}`;
    const refreshToken = `rtk_${crypto.randomBytes(32).toString("hex")}`;
    // TODO(student): Store under hashToken(refreshToken), NOT raw refreshToken!
    this.tokens.set(refreshToken, {
      tokenHash: hashToken(refreshToken),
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
    // TODO(student):
    // 1. Look up record by hashToken(rawRefreshToken); throw 401 INVALID_REFRESH_TOKEN if missing
    // 2. If record.revoked === true, call this.revokeFamily(record.familyId) and throw 401 TOKEN_REUSE_DETECTED
    // 3. Mark record.revoked = true, issue next pair in same familyId, set replacedByHash, return nextPair
    void rawRefreshToken;
    throw new Error("TODO(student): implement rotateRefreshToken");
  }
}
