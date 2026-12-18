import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export type AuthUserType = 'citizen' | 'employee';
export type EmployeeRole = 'field_staff' | 'dept_officer' | 'cmo' | 'mayor' | 'admin';

export interface AuthPayload {
  sub: string;
  userType: AuthUserType;
  mobile: string;
  role?: EmployeeRole;
  departmentId?: string;
  empCode?: string;
  name?: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthPayload;
    }
  }
}

export function signAccessToken(payload: AuthPayload): string {
  return jwt.sign(payload, env.jwtAccessSecret, {
    expiresIn: env.jwtAccessExpires as jwt.SignOptions['expiresIn'],
  });
}

export function signRefreshToken(payload: AuthPayload): string {
  return jwt.sign(payload, env.jwtRefreshSecret, {
    expiresIn: env.jwtRefreshExpires as jwt.SignOptions['expiresIn'],
  });
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  try {
    const decoded = jwt.verify(token, env.jwtAccessSecret) as AuthPayload;
    req.auth = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

export function requireCitizen(req: Request, res: Response, next: NextFunction) {
  if (!req.auth || req.auth.userType !== 'citizen') {
    res.status(403).json({ error: 'Citizen access required' });
    return;
  }
  next();
}

export function requireEmployeeRoles(...allowedRoles: EmployeeRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.auth || req.auth.userType !== 'employee' || !req.auth.role) {
      res.status(403).json({ error: 'Municipal staff access required' });
      return;
    }
    if (allowedRoles.length > 0 && !allowedRoles.includes(req.auth.role)) {
      res.status(403).json({ error: 'Insufficient officer role permissions' });
      return;
    }
    next();
  };
}
