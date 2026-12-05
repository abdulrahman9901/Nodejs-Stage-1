/**
 * Defense-in-depth HTTP security headers (helmet-style baseline).
 */
export function securityHeadersMiddleware(_req, res, next) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  res.setHeader("X-XSS-Protection", "0");
  return next();
}

/**
 * Strict CORS allowlist middleware with preflight OPTIONS support.
 */
export function createCorsMiddleware(allowedOrigins = []) {
  return (req, res, next) => {
    res.setHeader("Vary", "Origin");
    const origin = req.headers.origin;

    // Non-browser / same-origin server-to-server requests without an Origin header pass through
    if (!origin) {
      return next();
    }

    if (allowedOrigins.includes(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization,X-Request-Id");

      if (req.method === "OPTIONS") {
        return res.status(204).end();
      }
      return next();
    }

    return res.status(403).json({
      success: false,
      errorCode: "ORIGIN_NOT_ALLOWED",
      message: "CORS origin is not allowed",
    });
  };
}

/**
 * In-memory fixed-window rate limiter with standard RateLimit & Retry-After headers.
 */
export function createRateLimiter({
  windowMs = 60_000,
  maxRequests = 5,
  nowFn = () => Date.now(),
} = {}) {
  const hits = new Map();

  return (req, res, next) => {
    const clientKey = req.headers["x-forwarded-for"] || req.ip || "127.0.0.1";
    const now = nowFn();
    let entry = hits.get(clientKey);

    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(clientKey, entry);
    }

    entry.count += 1;
    const remaining = Math.max(0, maxRequests - entry.count);

    res.setHeader("X-RateLimit-Limit", String(maxRequests));
    res.setHeader("X-RateLimit-Remaining", String(remaining));

    if (entry.count > maxRequests) {
      const retryAfterSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader("Retry-After", String(retryAfterSeconds));
      return res.status(429).json({
        success: false,
        errorCode: "RATE_LIMIT_EXCEEDED",
        message: "Too many requests, please retry later",
      });
    }

    return next();
  };
}
