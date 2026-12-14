import type { Request, Response, NextFunction } from "express";
import { createRemoteJWKSet, jwtVerify } from "jose";

/**
 * Verifies Neon Auth (managed Better Auth) JWTs so the server knows which account
 * owns a character. The browser gets a short-lived EdDSA token from the auth
 * service; we check its signature against the service's public JWKS.
 */
const DEFAULT_JWKS_URL =
  "https://ep-morning-hat-ae6u57bw.neonauth.c-2.us-east-2.aws.neon.tech/neondb/auth/.well-known/jwks.json";

const jwksUrl = new URL(process.env.NEON_AUTH_JWKS_URL || DEFAULT_JWKS_URL);
// Tokens are issued by (and for) the auth service's origin
const AUTH_ORIGIN = jwksUrl.origin;

const jwks = createRemoteJWKSet(jwksUrl);

declare module "express-serve-static-core" {
  interface Request {
    userId?: string;
  }
}

/** Returns the account id (JWT `sub`) for a valid token, otherwise null. */
export async function verifyIdToken(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: AUTH_ORIGIN,
      audience: AUTH_ORIGIN,
    });
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

/** Populates req.userId when a valid bearer token is present; never rejects. */
export async function attachUser(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) {
    const uid = await verifyIdToken(header.slice(7));
    if (uid) req.userId = uid;
  }
  next();
}

export function requireUser(req: Request, res: Response, next: NextFunction) {
  if (!req.userId) return res.status(401).json({ message: "Sign in required" });
  next();
}
