import { describe, expect, it, beforeAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { getDb } from '../src/db/index.js';

process.env.DB_PATH = process.env.DB_PATH || '';

describe('api', () => {
  const app = createApp();
  let token = '';

  beforeAll(() => { getDb(); });

  it('health responds', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it('rejects unauthenticated access', async () => {
    const res = await request(app).get('/api/v1/assessments');
    expect(res.status).toBe(401);
  });

  it('logs in and returns a token', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({ email: 'infos@uniconnectadvisor.com', password: 'Petero@1981' });
    expect(res.status).toBe(200);
    token = res.body.data.accessToken;
    expect(token).toBeTruthy();
  });

  it('returns cached MIS catalogue', async () => {
    const res = await request(app).get('/api/v1/mis/programs?limit=5').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('counts every active program per country', async () => {
    const res = await request(app).get('/api/v1/mis/countries').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    const total = res.body.data.reduce((sum: number, c: { programs: number }) => sum + c.programs, 0);
    const names = res.body.data.map((c: { country_code: string | null; country: string | null }) => c.country_code ?? c.country);
    expect(new Set(names).size).toBe(names.length);
    expect(total).toBe((getDb().prepare('SELECT COUNT(*) AS n FROM mis_program_cache WHERE active = 1').get() as { n: number }).n);
  });

  it('returns analytics', async () => {
    const res = await request(app).get('/api/v1/admin/analytics').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveProperty('totalAssessments');
  });
});
