import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { loginSchema, hasPermission, ROLE_PERMISSIONS, type Role } from '@parrot/shared';
import { env } from '../config/env.js';
import { insert, nowIso, one, run, update, id } from '../db/index.js';
import { ACCESS_COOKIE, REFRESH_COOKIE, audit, cookieOptions, findUserByEmail, getUserById, hashPassword, listUsers, revokeAllSessions, rotateRefreshToken, signAccessToken, storeRefreshToken, verifyPassword, type AuthedRequest } from '../services/auth.js';
import { authenticate, requirePermission } from '../services/auth.js';

export const authRouter = Router();

authRouter.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Email and password are required.', request_id: id('req') } }); return; }
  const row = findUserByEmail(parsed.data.email);
  if (!row || !row.active || !verifyPassword(parsed.data.password, String(row.password_hash))) {
    res.status(401).json({ success: false, error: { code: 'UNAUTHENTICATED', message: 'Invalid email or password.', request_id: id('req') } }); return;
  }
  const user = { id: String(row.id), email: String(row.email), name: String(row.name), role: row.role as Role, organizationId: String(row.organization_id), misCounsellorId: row.mis_counsellor_id ? String(row.mis_counsellor_id) : null };
  const access = signAccessToken(user);
  const refresh = storeRefreshToken(user.id);
  res.cookie(REFRESH_COOKIE, refresh, cookieOptions(7 * 24 * 3600 * 1000));
  res.cookie(ACCESS_COOKIE, access, cookieOptions(15 * 60 * 1000));
  audit(user, 'login', 'user', user.id);
  res.json({ success: true, data: { user, accessToken: access } });
});

authRouter.post('/logout', (req, res) => {
  const refresh = req.cookies?.[REFRESH_COOKIE];
  if (refresh) {
    const hash = crypto.createHash('sha256').update(refresh).digest('hex');
    run('UPDATE refresh_tokens SET revoked = 1 WHERE token_hash = ?', hash);
  }
  res.clearCookie(REFRESH_COOKIE, { path: '/' });
  res.clearCookie(ACCESS_COOKIE, { path: '/' });
  res.json({ success: true, data: { ok: true } });
});

authRouter.post('/refresh', (req, res) => {
  const old = req.cookies?.[REFRESH_COOKIE];
  if (!old) { res.status(401).json({ success: false, error: { code: 'UNAUTHENTICATED', message: 'No refresh token.', request_id: id('req') } }); return; }
  const rotated = rotateRefreshToken(old);
  if (!rotated) { res.status(401).json({ success: false, error: { code: 'UNAUTHENTICATED', message: 'Refresh token invalid or expired.', request_id: id('req') } }); return; }
  const user = getUserById(rotated.userId);
  if (!user) { res.status(401).json({ success: false, error: { code: 'UNAUTHENTICATED', message: 'User not active.', request_id: id('req') } }); return; }
  const access = signAccessToken(user);
  res.cookie(REFRESH_COOKIE, rotated.token, cookieOptions(7 * 24 * 3600 * 1000));
  res.cookie(ACCESS_COOKIE, access, cookieOptions(15 * 60 * 1000));
  res.json({ success: true, data: { user, accessToken: access } });
});

authRouter.post('/forgot-password', (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const row = findUserByEmail(email);
  let token: string | null = null;
  if (row) {
    token = id('rst');
    insert('refresh_tokens', { id: id('rt'), user_id: String(row.id), token_hash: token, expires_at: new Date(Date.now() + 3600_000).toISOString(), revoked: 0, created_at: nowIso() });
  }
  res.json({ success: true, data: { message: 'If the account exists, a reset link has been prepared.', resetToken: token } });
});

authRouter.post('/reset-password', (req, res) => {
  const token = String(req.body?.token ?? '');
  const password = String(req.body?.password ?? '');
  if (!token || password.length < 8) { res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'A token and a password of at least 8 characters are required.', request_id: id('req') } }); return; }
  const row = one<{ user_id: string; expires_at: string; revoked: number }>('SELECT * FROM refresh_tokens WHERE token_hash = ?', token);
  if (!row || row.revoked || new Date(row.expires_at) < new Date()) { res.status(400).json({ success: false, error: { code: 'INVALID_TOKEN', message: 'Reset token is invalid or expired.', request_id: id('req') } }); return; }
  update('users', row.user_id, { password_hash: hashPassword(password), updated_at: nowIso() });
  run('UPDATE refresh_tokens SET revoked = 1 WHERE token_hash = ?', token);
  res.json({ success: true, data: { message: 'Password updated.' } });
});

authRouter.get('/me', authenticate, (req: AuthedRequest, res) => {
  res.json({ success: true, data: { user: req.user, permissions: req.user ? ROLE_PERMISSIONS[req.user.role] : [] } });
});

export const usersRouter = Router();
usersRouter.get('/', authenticate, requirePermission('admin:users'), (_req, res) => {
  res.json({ success: true, data: listUsers() });
});
usersRouter.post('/', authenticate, requirePermission('admin:users'), (req: AuthedRequest, res) => {
  const schema = z.object({ email: z.string().email(), name: z.string().min(1), password: z.string().min(8), role: z.string(), misCounsellorId: z.string().nullable().optional() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.message, request_id: id('req') } }); return; }
  if (findUserByEmail(parsed.data.email)) { res.status(409).json({ success: false, error: { code: 'CONFLICT', message: 'Email already exists.', request_id: id('req') } }); return; }
  const userId = id('usr');
  insert('users', { id: userId, organization_id: req.user!.organizationId, email: parsed.data.email.toLowerCase(), password_hash: hashPassword(parsed.data.password), name: parsed.data.name, role: parsed.data.role, mis_counsellor_id: parsed.data.misCounsellorId ?? null, active: 1, created_at: nowIso(), updated_at: nowIso() });
  audit(req.user!, 'user_created', 'user', userId, { email: parsed.data.email, role: parsed.data.role });
  res.status(201).json({ success: true, data: { id: userId } });
});
usersRouter.patch('/:id', authenticate, requirePermission('admin:users'), (req: AuthedRequest, res) => {
  const patch: Record<string, unknown> = {};
  if (req.body?.name) patch.name = String(req.body.name);
  if (req.body?.role) patch.role = String(req.body.role);
  if (req.body?.active !== undefined) patch.active = req.body.active ? 1 : 0;
  if (req.body?.password) patch.password_hash = hashPassword(String(req.body.password));
  patch.updated_at = nowIso();
  update('users', String(req.params.id), patch);
  audit(req.user!, 'user_updated', 'user', String(req.params.id), Object.keys(patch));
  res.json({ success: true, data: { id: String(req.params.id) } });
});
usersRouter.post('/:id/revoke-sessions', authenticate, requirePermission('admin:users'), (req: AuthedRequest, res) => {
  revokeAllSessions(String(req.params.id));
  audit(req.user!, 'user_sessions_revoked', 'user', String(req.params.id));
  res.json({ success: true, data: { ok: true } });
});
