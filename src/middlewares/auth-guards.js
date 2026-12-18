import { verifyJwt, verifyHmac } from "../modules/auth/crypto-auth.js";

export function authenticate(jwtSecret) {
  return (req, res, next) => {
    const authHeader = req.headers?.authorization || "";
    if (!authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        errorCode: "UNAUTHENTICATED",
        message: "Missing or invalid Bearer token",
      });
    }

    try {
      const token = authHeader.slice("Bearer ".length).trim();
      const decoded = verifyJwt(token, jwtSecret);
      req.user = {
        id: decoded.sub,
        email: decoded.email,
        role: decoded.role,
      };
      return next();
    } catch {
      return res.status(401).json({
        success: false,
        errorCode: "UNAUTHENTICATED",
        message: "Invalid or expired token",
      });
    }
  };
}

export function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        errorCode: "UNAUTHENTICATED",
        message: "Authentication required",
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        errorCode: "FORBIDDEN_ROLE",
        message: `Role '${req.user.role}' is not permitted to access this resource`,
      });
    }

    return next();
  };
}

export function verifyWebhookHmac(webhookSecret) {
  return (req, res, next) => {
    const signature = req.headers?.["x-taskhub-signature"] || "";
    const rawPayload = JSON.stringify(req.body || {});
    if (!verifyHmac(rawPayload, signature, webhookSecret, "hex")) {
      return res.status(401).json({
        success: false,
        errorCode: "INVALID_WEBHOOK_SIGNATURE",
        message: "Missing or tampered HMAC-SHA256 webhook signature",
      });
    }
    return next();
  };
}
