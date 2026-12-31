import crypto from 'node:crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { loginSchema, hasPermission, ROLE_PERMISSIONS, type Role } from '@parrot/shared';
import { env } from '../config/env.js';
import { insert, nowIso, run, update, id } from '../db/index.js';
import { ACCESS_COOKIE, REFRESH_COOKIE, audit, cookieOptions, findUserByEmail, getUserById, hashPassword, listUsers, revokeAllSessions, rotateRefreshToken, signAccessToken, storeRefreshToken, verifyPassword, type AuthedRequest } from '../services/auth.js';
import { authenticate, requirePermission } from '../services/auth.js';
import { mailEnabled, sendPasswordResetEmail } from '../services/mail.js';
import { createResetLink, resetPasswordWithToken, RESET_TTL_MINUTES } from '../services/password-reset.js';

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

// Keyed by the email typed, not the IP: behind the proxy every visitor can share one IP.
const forgotLimiter = rateLimit({
  windowMs: 15 * 60_000, limit: 5, standardHeaders: true, legacyHeaders: false,
  keyGenerator: (req) => String(req.body?.email ?? '').trim().toLowerCase(),
  handler: (_req, res) => { res.status(429).json({ success: false, error: { code: 'RATE_LIMITED', message: 'Too many reset requests for this email. Wait 15 minutes, then try again.', request_id: id('req') } }); },
});

authRouter.post('/forgot-password', forgotLimiter, (req, res) => {
  const parsed = z.object({ email: z.string().trim().email() }).safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Enter a valid email address.', request_id: id('req') } }); return; }
  // The answer is identical whether or not the account exists, and never contains the link.
  res.json({ success: true, data: { emailEnabled: mailEnabled() } });

  const row = findUserByEmail(parsed.data.email);
  if (!row || !row.active) return;
  const local = /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(env.appUrl);
  if (!mailEnabled() && !local) return;
  const { link } = createResetLink(String(row.id));
  audit(getUserById(String(row.id)), 'password_reset_requested', 'user', String(row.id));
  if (mailEnabled()) {
    sendPasswordResetEmail(String(row.email), String(row.name), link, RESET_TTL_MINUTES)
      .catch((err) => console.error('[mail] password reset email failed:', err instanceof Error ? err.message : err));
  } else {
    console.log(`[password-reset] Email is not configured. Local link: ${link}`);
  }
});

authRouter.post('/reset-password', (req, res) => {
  const parsed = z.object({ token: z.string().min(1), password: z.string().min(8).max(200) }).safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Use a password of at least 8 characters.', request_id: id('req') } }); return; }
  const userId = resetPasswordWithToken(parsed.data.token, parsed.data.password);
  if (!userId) { res.status(400).json({ success: false, error: { code: 'INVALID_TOKEN', message: 'This reset link has expired or was already used. Request a new one.', request_id: id('req') } }); return; }
  audit(getUserById(userId), 'password_reset_completed', 'user', userId);
  res.clearCookie(REFRESH_COOKIE, { path: '/' });
  res.clearCookie(ACCESS_COOKIE, { path: '/' });
  res.json({ success: true, data: { ok: true } });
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
usersRouter.post('/:id/reset-link', authenticate, requirePermission('admin:users'), (req: AuthedRequest, res) => {
  const target = getUserById(String(req.params.id));
  if (!target) { res.status(404).json({ success: false, error: { code: 'RESOURCE_NOT_FOUND', message: 'Active user not found.', request_id: id('req') } }); return; }
  if (target.role === 'super_admin' && req.user!.role !== 'super_admin') { res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Only a super administrator can reset this account.', request_id: id('req') } }); return; }
  const data = createResetLink(target.id);
  audit(req.user!, 'password_reset_link_created', 'user', target.id);
  res.json({ success: true, data });
});
