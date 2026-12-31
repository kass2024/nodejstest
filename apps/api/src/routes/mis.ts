import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requirePermission, audit, type AuthedRequest } from '../services/auth.js';
import { MisApiClient, cacheStudent } from '../integrations/mis/mis-client.js';
import { ensureConnection, getSyncStatus, runSync } from '../integrations/mis/mis-sync.service.js';
import { all, id, one } from '../db/index.js';
import { env } from '../config/env.js';

export const misRouter = Router();

function client() { return new MisApiClient(); }

misRouter.get('/students', authenticate, requirePermission('students:read'), async (req, res) => {
  const search = String(req.query.search ?? '').trim();
  const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 20)));
  const cached = all<Record<string, unknown>>(
    `SELECT * FROM mis_student_cache WHERE (? = '' OR full_name LIKE ? OR email LIKE ? OR reference_number LIKE ? OR mis_student_id LIKE ?) ORDER BY full_name LIMIT ?`,
    search, `%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`, limit);
  if (cached.length && !req.query.refresh) {
    res.json({ success: true, data: cached.map(mapCachedStudent), meta: { source: 'cache', count: cached.length } });
    return;
  }
  try {
    const { data, meta } = await client().listStudents({ search, limit, page: Number(req.query.page ?? 1) });
    for (const s of data) cacheStudent(s);
    res.json({ success: true, data, meta: { ...meta, source: 'mis' } });
  } catch (err) {
    if (cached.length) {
      res.json({ success: true, data: cached.map(mapCachedStudent), meta: { source: 'cache', stale: true, warning: err instanceof Error ? err.message : 'MIS unavailable' } });
      return;
    }
    res.status(503).json({ success: false, error: { code: 'MIS_UNAVAILABLE', message: err instanceof Error ? err.message : 'MIS is not responding.', request_id: id('req') } });
  }
});

misRouter.get('/students/:id', authenticate, requirePermission('students:read'), async (req, res) => {
  try {
    const s = await client().getStudent(String(req.params.id));
    cacheStudent(s);
    res.json({ success: true, data: s, meta: { source: 'mis' } });
  } catch (err) {
    const cached = one<Record<string, unknown>>('SELECT * FROM mis_student_cache WHERE mis_student_id = ?', String(req.params.id));
    if (cached) { res.json({ success: true, data: mapCachedStudent(cached), meta: { source: 'cache', stale: true } }); return; }
    res.status(404).json({ success: false, error: { code: 'RESOURCE_NOT_FOUND', message: err instanceof Error ? err.message : 'Student not found.', request_id: id('req') } });
  }
});

misRouter.get('/students/:id/documents', authenticate, requirePermission('students:read'), async (req, res) => {
  if (!env.misEnableDocumentImport) { res.json({ success: true, data: [], meta: { note: 'MIS document import is disabled.' } }); return; }
  res.json({ success: true, data: [] });
});

misRouter.get('/universities', authenticate, requirePermission('students:read'), async (req, res) => {
  const search = String(req.query.search ?? '').trim();
  const rows = all<Record<string, unknown>>(
    `SELECT * FROM mis_university_cache WHERE (? = '' OR name LIKE ?) ORDER BY name LIMIT 200`, search, `%${search}%`);
  res.json({ success: true, data: rows, meta: { source: 'cache', count: rows.length } });
});

misRouter.get('/universities/:id', authenticate, requirePermission('students:read'), (req, res) => {
  const row = one<Record<string, unknown>>('SELECT * FROM mis_university_cache WHERE mis_university_id = ?', String(req.params.id));
  if (!row) { res.status(404).json({ success: false, error: { code: 'RESOURCE_NOT_FOUND', message: 'University not found in cache.', request_id: id('req') } }); return; }
  res.json({ success: true, data: row });
});

misRouter.get('/universities/:id/programs', authenticate, requirePermission('students:read'), (req, res) => {
  const rows = all<Record<string, unknown>>('SELECT * FROM mis_program_cache WHERE mis_university_id = ? AND active = 1 ORDER BY name', String(req.params.id));
  res.json({ success: true, data: rows });
});

misRouter.get('/countries', authenticate, requirePermission('students:read'), (_req, res) => {
  const rows = all<Record<string, unknown>>(
    `SELECT country_code, MAX(country) AS country, SUM(universities) AS universities, SUM(programs) AS programs, SUM(tuition_known) AS tuition_known FROM (
       SELECT country_code, country, 1 AS universities, 0 AS programs, 0 AS tuition_known FROM mis_university_cache
       UNION ALL
       SELECT country_code, country, 0, 1, CASE WHEN tuition_fee IS NULL THEN 0 ELSE 1 END FROM mis_program_cache WHERE active = 1
     ) GROUP BY COALESCE(country_code, country) ORDER BY programs DESC, universities DESC`);
  res.json({ success: true, data: rows, meta: { source: 'cache', count: rows.length } });
});

misRouter.get('/programs', authenticate, requirePermission('students:read'), (req, res) => {
  const q = String(req.query.search ?? '').trim();
  const country = String(req.query.country ?? '').trim();
  const level = String(req.query.level ?? '').trim();
  const universityId = String(req.query.universityId ?? '').trim();
  const limit = Math.min(200, Math.max(1, Number(req.query.limit ?? 50)));
  const rows = all<Record<string, unknown>>(
    `SELECT * FROM mis_program_cache WHERE active = 1
      AND (? = '' OR name LIKE ? OR university_name LIKE ?)
      AND (? = '' OR country_code = ?)
      AND (? = '' OR study_level = ?)
      AND (? = '' OR mis_university_id = ?)
      ORDER BY name LIMIT ?`,
    q, `%${q}%`, `%${q}%`, country, country, level, level, universityId, universityId, limit);
  res.json({ success: true, data: rows, meta: { count: rows.length, source: 'cache' } });
});

misRouter.get('/programs/:id', authenticate, requirePermission('students:read'), (req, res) => {
  const row = one<Record<string, unknown>>('SELECT * FROM mis_program_cache WHERE mis_program_id = ?', String(req.params.id));
  if (!row) { res.status(404).json({ success: false, error: { code: 'RESOURCE_NOT_FOUND', message: 'Program not found in cache.', request_id: id('req') } }); return; }
  res.json({ success: true, data: row });
});

misRouter.get('/programs/:id/requirements', authenticate, requirePermission('students:read'), (req, res) => {
  const row = one<Record<string, unknown>>('SELECT * FROM mis_requirement_cache WHERE mis_program_id = ?', String(req.params.id));
  res.json({ success: true, data: row ? { ...row, requirements: JSON.parse(String(row.requirements)) } : null });
});

misRouter.get('/programs/:id/intakes', authenticate, requirePermission('students:read'), (_req, res) => {
  res.json({ success: true, data: [], meta: { note: 'Intakes are not maintained in the current MIS.' } });
});

misRouter.get('/scholarships', authenticate, requirePermission('students:read'), (_req, res) => {
  res.json({ success: true, data: all<Record<string, unknown>>('SELECT * FROM mis_scholarship_cache ORDER BY name') });
});

export const misAdminRouter = Router();
misAdminRouter.get('/status', authenticate, requirePermission('admin:mis'), async (req, res) => {
  const status = getSyncStatus();
  const connection = status.connection as Record<string, unknown> | undefined;
  const live = await client().health().catch(() => false);
  res.json({ success: true, data: { ...status, connection: connection ? { ...connection, token: connection.token ? '••••••••' : null } : null, live, apiUrl: env.misApiBaseUrl } });
});
misAdminRouter.get('/sync-jobs', authenticate, requirePermission('admin:mis'), (_req, res) => {
  res.json({ success: true, data: all<Record<string, unknown>>('SELECT * FROM mis_sync_jobs ORDER BY created_at DESC LIMIT 50') });
});
misAdminRouter.get('/sync-jobs/:id', authenticate, requirePermission('admin:mis'), (req, res) => {
  const job = one<Record<string, unknown>>('SELECT * FROM mis_sync_jobs WHERE id = ?', String(req.params.id));
  if (!job) { res.status(404).json({ success: false, error: { code: 'RESOURCE_NOT_FOUND', message: 'Job not found.', request_id: id('req') } }); return; }
  res.json({ success: true, data: job });
});
misAdminRouter.get('/sync-logs', authenticate, requirePermission('admin:mis'), (_req, res) => {
  res.json({ success: true, data: all<Record<string, unknown>>('SELECT * FROM mis_sync_logs ORDER BY id DESC LIMIT 100') });
});
misAdminRouter.post('/test-connection', authenticate, requirePermission('admin:mis'), async (req: AuthedRequest, res) => {
  const result = await client().testConnection();
  audit(req.user!, 'mis_test_connection', 'mis_connection', 'default', result);
  res.json({ success: true, data: result });
});
misAdminRouter.post('/sync', authenticate, requirePermission('admin:mis'), async (req: AuthedRequest, res) => {
  const type = z.enum(['full', 'incremental', 'universities', 'programs']).catch('incremental').parse(req.body?.type);
  try {
    const result = await runSync(type);
    audit(req.user!, 'mis_sync', 'mis_connection', 'default', result);
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(503).json({ success: false, error: { code: 'MIS_SYNC_FAILED', message: err instanceof Error ? err.message : 'Sync failed.', request_id: id('req') } });
  }
});

export function initMisConnection(): void {
  ensureConnection(env.misApiBaseUrl, env.misApiToken);
}

function mapCachedStudent(r: Record<string, unknown>) {
  return {
    id: String(r.mis_student_id), reference_number: r.reference_number, first_name: r.first_name, last_name: r.last_name,
    full_name: r.full_name, email: r.email, phone: r.phone, nationality: r.nationality,
    country_of_residence: r.country_of_residence, city: r.city, preferred_study_level: r.preferred_study_level,
    preferred_field_of_study: r.preferred_field_of_study, preferred_destinations: JSON.parse(String(r.preferred_destinations ?? '[]')),
    preferred_intake: r.preferred_intake, tuition_budget: r.tuition_budget, budget_currency: r.budget_currency,
    assigned_counsellor_id: r.assigned_counsellor_id, status: r.status, application_id: r.application_id,
    updated_at: r.mis_updated_at, retrieved_at: r.retrieved_at,
  };
}
