import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Own throwaway database: these tests change passwords.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'parrot-reset-'));

describe('password reset', () => {
  let app: Express;
  let db: typeof import('./db/index.js');
  const ids: Record<string, string> = {};
  const login = (email: string, password: string) => request(app).post('/api/v1/auth/login').send({ email, password });
  const reset = (token: string, password: string) => request(app).post('/api/v1/auth/reset-password').send({ token, password });
  const linkFor = async (target: string, as = 'root') => {
    const token = (await login(`${as}@test.dev`, 'original-pass')).body.data.accessToken;
    return request(app).post(`/api/v1/admin/users/${ids[target]}/reset-link`).set('Authorization', `Bearer ${token}`);
  };
  const tokenOf = (link: string) => link.split('#token=')[1];

  beforeAll(async () => {
    process.env.DB_PATH = path.join(dir, 'test.db');
    process.env.SMTP_HOST = '';
    process.env.LOG_LEVEL = 'silent';
    db = await import('./db/index.js');
    const { hashPassword } = await import('./services/auth.js');
    app = (await import('./app.js')).createApp();
    for (const [name, role] of [['root', 'super_admin'], ['manager', 'administrator'], ['ana', 'education_counsellor'], ['ben', 'education_counsellor']]) {
      ids[name] = db.id('usr');
      db.insert('users', { id: ids[name], email: `${name}@test.dev`, name, role, password_hash: hashPassword('original-pass'), active: 1 });
    }
  });
  afterAll(() => { db.closeDb(); fs.rmSync(dir, { recursive: true, force: true }); });

  it('answers the same for known and unknown emails and never returns a token', async () => {
    const known = await request(app).post('/api/v1/auth/forgot-password').send({ email: 'ana@test.dev' });
    const unknown = await request(app).post('/api/v1/auth/forgot-password').send({ email: 'nobody@test.dev' });
    expect(known.status).toBe(200);
    expect(known.body).toEqual(unknown.body);
    expect(JSON.stringify(known.body)).not.toMatch(/token/i);
  });

  it('changes the password once, stores only a hash and ends old sessions', async () => {
    const session = await login('ana@test.dev', 'original-pass');
    const cookies = session.headers['set-cookie'] as unknown as string[];
    const token = tokenOf((await linkFor('ana')).body.data.link);
    expect(db.one('SELECT id FROM password_reset_tokens WHERE token_hash = ?', token)).toBeUndefined();
    expect((await reset(token, 'brand-new-pass')).status).toBe(200);
    expect((await reset(token, 'another-pass-1')).status).toBe(400);
    expect((await login('ana@test.dev', 'original-pass')).status).toBe(401);
    expect((await login('ana@test.dev', 'brand-new-pass')).status).toBe(200);
    expect((await request(app).post('/api/v1/auth/refresh').set('Cookie', cookies)).status).toBe(401);
  });

  it('rejects expired, replaced and made-up links, and short passwords', async () => {
    const first = tokenOf((await linkFor('ben')).body.data.link);
    const second = tokenOf((await linkFor('ben')).body.data.link);
    expect((await reset(first, 'brand-new-pass')).status).toBe(400);
    expect((await reset(second, 'short')).status).toBe(400);
    db.run('UPDATE password_reset_tokens SET expires_at = ? WHERE user_id = ?', '2020-01-01T00:00:00.000Z', ids.ben);
    expect((await reset(second, 'brand-new-pass')).status).toBe(400);
    expect((await reset('made-up', 'brand-new-pass')).status).toBe(400);
  });

  it('limits who can create reset links', async () => {
    expect((await linkFor('root', 'ben')).status).toBe(403);
    expect((await linkFor('root', 'manager')).status).toBe(403);
    expect((await linkFor('ben', 'manager')).status).toBe(200);
  });

  it('limits repeated requests for one email', async () => {
    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push((await request(app).post('/api/v1/auth/forgot-password').send({ email: 'flood@test.dev' })).status);
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
  });
});
