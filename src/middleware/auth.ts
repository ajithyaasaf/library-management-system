import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { UserRole } from '../types';

const FALLBACK_DEV_SECRET = 'lms_dev_secret_key_not_for_production';

export function getJwtSecret(): string {
  const envSecret = process.env.JWT_SECRET?.trim();
  if (envSecret) return envSecret;

  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET environment variable must be set in production.');
  }
  return FALLBACK_DEV_SECRET;
}

export interface AuthTokenPayload {
  userId: string;
  role: UserRole;
  username?: string;
  registerNumber?: string;
  name?: string;
  email?: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthTokenPayload;
}

export function signAuthToken(payload: AuthTokenPayload): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: '7d' });
}

export function authenticateToken(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    res.status(401).json({ message: 'Authentication token required' });
    return;
  }

  jwt.verify(token, getJwtSecret(), (err, decoded) => {
    if (err || !decoded) {
      res.status(403).json({ message: 'Invalid or expired authentication token' });
      return;
    }
    req.user = decoded as AuthTokenPayload;
    next();
  });
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) {
      const msg =
        roles.length === 1 && roles[0] === 'admin'
          ? 'Administrative privileges required'
          : `Access restricted to: ${roles.join(', ')}`;
      res.status(403).json({ message: msg });
      return;
    }
    next();
  };
}

export const requireAdmin = requireRole('admin');
