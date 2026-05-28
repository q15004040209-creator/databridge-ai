/**
 * DataBridge AI — JWT Authentication Middleware
 * Verifies Bearer tokens and attaches user info to the request.
 */

import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-do-not-use-in-production';

export interface AuthUser {
  userId: string;
  email: string;
  plan: 'free' | 'pro' | 'enterprise';
}

/**
 * Express middleware that:
 *  1. Reads Bearer token from Authorization header
 *  2. Verifies with JWT_SECRET
 *  3. Attaches user object to req.user
 *  4. Returns 401 if missing or invalid
 */
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing or malformed Authorization header' });
    return;
  }

  const token = header.slice(7); // strip "Bearer "
  try {
    const payload = jwt.verify(token, JWT_SECRET) as AuthUser & { iat: number; exp: number };
    (req as any).user = payload;
    next();
  } catch (err) {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

/**
 * Generate a signed JWT for a user payload.
 * Expires in 7 days by default.
 */
export function generateToken(user: AuthUser, expiresIn = '7d'): string {
  return jwt.sign(user, JWT_SECRET, { expiresIn });
}

/**
 * For development: mint a long-lived test token for user ID 1.
 */
export function devToken(): string {
  return generateToken({
    userId: '00000000-0000-0000-0000-000000000001',
    email: 'admin@databridge.ai',
    plan: 'enterprise',
  });
}

export default { requireAuth, generateToken, devToken };