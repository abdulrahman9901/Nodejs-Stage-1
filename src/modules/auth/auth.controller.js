function getCookie(req, name) {
  const header = req.headers?.cookie || "";
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return decodeURIComponent(rest.join("="));
  }
  return "";
}

export class AuthController {
  constructor(authService) {
    this.authService = authService;
  }

  register = async (req, res, next) => {
    try {
      const user = await this.authService.register(req.body || {});
      return res.status(201).json({
        success: true,
        message: "User registered",
        data: user,
      });
    } catch (err) {
      return next(err);
    }
  };

  login = async (req, res, next) => {
    try {
      const { accessToken, refreshToken, user } = await this.authService.login(req.body || {});

      // TODO(student): SECURITY BUG! Do NOT return refreshToken in the JSON body!
      // Instead, set an HttpOnly cookie:
      // res.cookie("refreshToken", refreshToken, {
      //   httpOnly: true,
      //   secure: process.env.NODE_ENV === "production",
      //   sameSite: "strict",
      //   maxAge: 7 * 24 * 60 * 60 * 1000,
      // });
      // and return only { accessToken, user } in `data`.
      return res.status(200).json({
        success: true,
        message: "Login successful",
        data: { accessToken, refreshToken, user },
      });
    } catch (err) {
      return next(err);
    }
  };

  me = (req, res) => {
    return res.status(200).json({
      success: true,
      message: "Current user fetched",
      data: req.user,
    });
  };

  listUsers = (_req, res) => {
    return res.status(200).json({
      success: true,
      message: "Users fetched",
      data: this.authService.listUsers(),
    });
  };

  refresh = (req, res, next) => {
    try {
      // TODO(student): Read the refreshToken from getCookie(req, "refreshToken") || req.body?.refreshToken || "",
      // call this.authService.refresh(token), and return 200 with { success: true, message: "Access token refreshed", data: result }.
      const token = getCookie(req, "refreshToken") || req.body?.refreshToken || "";
      const result = this.authService.refresh(token);
      return res.status(200).json({
        success: true,
        message: "Access token refreshed",
        data: result,
      });
    } catch (err) {
      return next(err);
    }
  };

  logout = (req, res) => {
    // TODO(student): Read refreshToken from cookie/body, call this.authService.logout(token),
    // and clear the "refreshToken" cookie with res.clearCookie("refreshToken").
    void getCookie;
    return res.status(200).json({
      success: true,
      message: "Logged out successfully",
    });
  };

  handleTaskWebhook = (req, res) => {
    return res.status(200).json({
      success: true,
      message: "Webhook verified",
      data: {
        event: req.body?.event || "unknown",
        received: true,
      },
    });
  };
}
