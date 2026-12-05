export function securityHeadersMiddleware(_req, _res, next) {
  // TODO(student): Set X-Content-Type-Options, X-Frame-Options, Referrer-Policy,
  //                Strict-Transport-Security, and X-XSS-Protection headers
  return next();
}

export function createCorsMiddleware(allowedOrigins = []) {
  return (req, res, next) => {
    // TODO(student): Set Vary: Origin, allow requests without Origin,
    //                allow origins in `allowedOrigins` (handling OPTIONS with 204),
    //                and reject untrusted origins with 403 ORIGIN_NOT_ALLOWED
    void allowedOrigins;
    void res;
    return next();
  };
}

export function createRateLimiter({
  windowMs = 60_000,
  maxRequests = 5,
  nowFn = () => Date.now(),
} = {}) {
  const hits = new Map();

  return (_req, _res, next) => {
    // TODO(student): Count requests per IP within `windowMs`, set X-RateLimit-Limit
    //                and X-RateLimit-Remaining, and return 429 + Retry-After when exceeded
    void hits;
    void windowMs;
    void maxRequests;
    void nowFn;
    return next();
  };
}
