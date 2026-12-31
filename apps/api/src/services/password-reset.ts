import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { id, insert, nowIso, one, run, update } from '../db/index.js';
import { hashPassword, revokeAllSessions } from './auth.js';

export const RESET_TTL_MINUTES = 60;

const sha256 = (value: string) => crypto.createHash('sha256').update(value).digest('hex');

/** Creates a single-use link and cancels any earlier one. Only the token hash is stored. */
export function createResetLink(userId: string): { link: string; expiresAt: string } {
  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + RESET_TTL_MINUTES * 60_000).toISOString();
  run('UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL', nowIso(), userId);
  insert('password_reset_tokens', { id: id('prt'), user_id: userId, token_hash: sha256(token), expires_at: expiresAt, created_at: nowIso() });
  // The token sits in the fragment so it never reaches server or proxy logs.
  return { link: `${env.appUrl.replace(/\/+$/, '')}/reset-password#token=${token}`, expiresAt };
}

/** Returns the user id when the password was changed, or null when the link is not usable. */
export function resetPasswordWithToken(token: string, password: string): string | null {
  const row = one<{ id: string; user_id: string }>(
    `SELECT t.id, t.user_id FROM password_reset_tokens t JOIN users u ON u.id = t.user_id
     WHERE t.token_hash = ? AND t.used_at IS NULL AND t.expires_at > ? AND u.active = 1`, sha256(token), nowIso());
  if (!row) return null;
  if (run('UPDATE password_reset_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL', nowIso(), row.id).changes !== 1) return null;
  update('users', row.user_id, { password_hash: hashPassword(password), updated_at: nowIso() });
  revokeAllSessions(row.user_id);
  return row.user_id;
}
