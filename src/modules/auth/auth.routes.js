import { Router } from "express";

export function createAuthRouter({ authLimiter, refreshService }) {
  const router = Router();

  router.post("/login", authLimiter, (req, res) => {
    const userId = req.body?.userId || "user_1";
    const pair = refreshService.issueTokenPair(userId);
    return res.status(200).json({
      success: true,
      data: pair,
    });
  });

  router.post("/refresh", authLimiter, (req, res, next) => {
    try {
      const pair = refreshService.rotateRefreshToken(req.body?.refreshToken);
      return res.status(200).json({
        success: true,
        data: pair,
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
