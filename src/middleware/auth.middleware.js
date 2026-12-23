
import { verifyAccessToken } from "../services/auth.service.js";

// Protect API routes using a Bearer authentication token.
export function requireAuth(req, res, next) {
  const authorization = req.headers.authorization;

  if (!authorization || !authorization.startsWith("Bearer ")) {
    return res.status(401).json({
      success: false,
      error: "Authentication required. Provide a Bearer token."
    });
  }

  const token = authorization.slice(7).trim();

  if (!token) {
    return res.status(401).json({
      success: false,
      error: "Authentication token is missing."
    });
  }

  try {
    const user = verifyAccessToken(token);

    // Attach the authenticated user to this request.
    req.user = user;

    next();
  } catch {
    return res.status(401).json({
      success: false,
      error: "Invalid or expired authentication token."
    });
  }
}
