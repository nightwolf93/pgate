import type { Request, Response, NextFunction } from "express";

/**
 * Express middleware that protects routes with a Bearer token.
 * The token can be sent as:
 *   - Authorization: Bearer <key>
 *   - Query param: ?key=<key>
 *
 * Also exposes GET /_api/auth/check so the dashboard can detect
 * whether auth is required and if the current key is valid.
 */
export function createAuthMiddleware(authKey: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    // Auth check endpoint — always accessible
    if (req.method === "GET" && req.path === "/auth/check") {
      const token = extractToken(req);
      if (!token) {
        res.json({ required: true, valid: false });
        return;
      }
      res.json({ required: true, valid: token === authKey });
      return;
    }

    const token = extractToken(req);
    if (token === authKey) {
      next();
      return;
    }

    res.status(401).json({ error: "Unauthorized — provide a valid auth key" });
  };
}

function extractToken(req: Request): string | null {
  // Check Authorization header
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    return authHeader.slice(7);
  }

  // Check query param
  const keyParam = req.query.key;
  if (typeof keyParam === "string" && keyParam) {
    return keyParam;
  }

  return null;
}
