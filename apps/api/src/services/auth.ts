import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import { env } from '../config/env.js';
import { all, one, run, insert, nowIso, id } from '../db/index.js';
import { hasPermission, type Role } from '@parrot/shared';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  organizationId: string;
  misCounsellorId: string | null;
}

export interface AuthedRequest extends Request {
  user?: AuthUser;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hash] = parts;
  const computed = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(computed, 'hex'));
}

export function signAccessToken(user: AuthUser): string {
  return jwt.sign({ sub: user.id, email: user.email, name: user.name, role: user.role, org: user.organizationId, mis: user.misCounsellorId }, env.jwtAccessSecret, { expiresIn: env.jwtAccessExpiry } as jwt.SignOptions);
}

export function signRefreshToken(userId: string): { token: string; tokenHash: string; expiresAt: string } {
  const token = jwt.sign({ sub: userId, jti: crypto.randomUUID() }, env.jwtRefreshSecret, { expiresIn: env.jwtRefreshExpiry } as jwt.SignOptions);
  const decoded = jwt.decode(token) as { exp?: number } | null;
  const expiresAt = new Date((decoded?.exp ?? Math.floor(Date.now() / 1000) + 604800) * 1000).toISOString();
  return { token, tokenHash: crypto.createHash('sha256').update(token).digest('hex'), expiresAt };
}

export function storeRefreshToken(userId: string): string {
  const { token, tokenHash, expiresAt } = signRefreshToken(userId);
  insert('refresh_tokens', { id: id('rt'), user_id: userId, token_hash: tokenHash, expires_at: expiresAt, revoked: 0 });
  return token;
}

export function rotateRefreshToken(oldToken: string): { userId: string; token: string } | null {
  const hash = crypto.createHash('sha256').update(oldToken).digest('hex');
  const row = one<{ id: string; user_id: string; expires_at: string; revoked: number }>('SELECT * FROM refresh_tokens WHERE token_hash = ?', hash);
  if (!row || row.revoked || new Date(row.expires_at) < new Date()) return null;
  run('UPDATE refresh_tokens SET revoked = 1 WHERE id = ?', row.id);
  return { userId: row.user_id, token: storeRefreshToken(row.user_id) };
}

export function revokeAllSessions(userId: string): void {
  run('UPDATE refresh_tokens SET revoked = 1 WHERE user_id = ?', userId);
}

export function getUserById(userId: string): AuthUser | null {
  const row = one<Record<string, unknown>>('SELECT * FROM users WHERE id = ? AND active = 1', userId);
  if (!row) return null;
  return { id: String(row.id), email: String(row.email), name: String(row.name), role: row.role as Role, organizationId: String(row.organization_id), misCounsellorId: row.mis_counsellor_id ? String(row.mis_counsellor_id) : null };
}

export function authenticate(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) { res.status(401).json({ success: false, error: { code: 'UNAUTHENTICATED', message: 'Authentication required.', request_id: id('req') } }); return; }
  try {
    const payload = jwt.verify(token, env.jwtAccessSecret) as { sub: string };
    const user = getUserById(payload.sub);
    if (!user) { res.status(401).json({ success: false, error: { code: 'UNAUTHENTICATED', message: 'User no longer active.', request_id: id('req') } }); return; }
    req.user = user;
    next();
  } catch {
    res.status(401).json({ success: false, error: { code: 'UNAUTHENTICATED', message: 'Invalid or expired token.', request_id: id('req') } });
  }
}

export function requirePermission(permission: string) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) { res.status(401).json({ success: false, error: { code: 'UNAUTHENTICATED', message: 'Authentication required.', request_id: id('req') } }); return; }
    if (!hasPermission(req.user.role, permission)) {
      res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: `Missing permission: ${permission}`, request_id: id('req') } });
      return;
    }
    next();
  };
}

export function audit(user: AuthUser | null, action: string, entityType?: string, entityId?: string, details?: unknown): void {
  insert('audit_logs', {
    organization_id: user?.organizationId ?? 'default',
    user_id: user?.id ?? null,
    action, entity_type: entityType ?? null, entity_id: entityId ?? null,
    details: details ? JSON.stringify(details) : null,
    created_at: nowIso(),
  });
}

export const ACCESS_COOKIE = 'parrot_access';
export const REFRESH_COOKIE = 'parrot_refresh';

export function cookieOptions(maxAgeMs: number) {
  return { httpOnly: true, secure: env.nodeEnv === 'production', sameSite: 'lax' as const, maxAge: maxAgeMs, path: '/' };
}

export function findUserByEmail(email: string): Record<string, unknown> | undefined {
  return one<Record<string, unknown>>('SELECT * FROM users WHERE lower(email) = lower(?)', email);
}

export function listUsers() {
  return all<Record<string, unknown>>('SELECT id, email, name, role, mis_counsellor_id, active, created_at FROM users ORDER BY created_at');
}
