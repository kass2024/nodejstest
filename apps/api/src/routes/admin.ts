import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requirePermission, audit, type AuthedRequest } from '../services/auth.js';
import { all, id, insert, nowIso, one, run, update } from '../db/index.js';
import { gradingRules } from '../services/assessments.js';
import { getAiProvider, logUsage } from '../services/ai.js';
import { env } from '../config/env.js';
import { PROMPTS } from '@parrot/core';

export const adminRouter = Router();

// Grading rules
adminRouter.get('/grading-rules', authenticate, requirePermission('admin:grading'), (_req, res) => {
  res.json({ success: true, data: gradingRules() });
});
adminRouter.post('/grading-rules', authenticate, requirePermission('admin:grading'), (req: AuthedRequest, res) => {
  const schema = z.object({
    id: z.string().min(1), educationSystem: z.string(), jurisdiction: z.string(), scaleType: z.string(),
    scaleMin: z.number(), scaleMax: z.number(), passMark: z.number(), method: z.string(), source: z.string(),
    verifiedAt: z.string(), effectiveFrom: z.string(), version: z.string().default('1.0'), approved: z.boolean().default(false),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.message, request_id: id('req') } }); return; }
  const d = parsed.data;
  insert('grading_rules', { id: d.id, education_system: d.educationSystem, jurisdiction: d.jurisdiction, scale_type: d.scaleType, scale_min: d.scaleMin, scale_max: d.scaleMax, pass_mark: d.passMark, method: d.method, source: d.source, verified_at: d.verifiedAt, effective_from: d.effectiveFrom, version: d.version, approved: d.approved ? 1 : 0, created_at: nowIso(), updated_at: nowIso() });
  audit(req.user!, 'grading_rule_created', 'grading_rule', d.id);
  res.status(201).json({ success: true, data: d });
});
adminRouter.patch('/grading-rules/:id', authenticate, requirePermission('admin:grading'), (req: AuthedRequest, res) => {
  const patch: Record<string, unknown> = { updated_at: nowIso() };
  const map: Record<string, string> = { method: 'method', source: 'source', version: 'version', approved: 'approved', scaleMin: 'scale_min', scaleMax: 'scale_max', passMark: 'pass_mark', verifiedAt: 'verified_at' };
  for (const [k, v] of Object.entries(req.body ?? {})) if (map[k]) patch[map[k]] = typeof v === 'boolean' ? (v ? 1 : 0) : v;
  update('grading_rules', String(req.params.id), patch);
  audit(req.user!, 'grading_rule_updated', 'grading_rule', String(req.params.id), Object.keys(patch));
  res.json({ success: true, data: { id: String(req.params.id) } });
});
adminRouter.post('/grading-rules/:id/approve', authenticate, requirePermission('admin:grading'), (req: AuthedRequest, res) => {
  update('grading_rules', String(req.params.id), { approved: 1, updated_at: nowIso() });
  audit(req.user!, 'grading_rule_approved', 'grading_rule', String(req.params.id));
  res.json({ success: true, data: { id: String(req.params.id), approved: true } });
});

// Program enrichments
adminRouter.get('/program-enrichments', authenticate, requirePermission('admin:grading'), (_req, res) => {
  const rows = all<Record<string, unknown>>('SELECT e.*, p.name AS program_name, p.university_name FROM mis_requirement_cache e LEFT JOIN mis_program_cache p ON p.mis_program_id = e.mis_program_id ORDER BY e.updated_at DESC LIMIT 200');
  res.json({ success: true, data: rows.map((r) => ({ ...r, requirements: JSON.parse(String(r.requirements)) })) });
});
adminRouter.post('/program-enrichments', authenticate, requirePermission('admin:grading'), (req: AuthedRequest, res) => {
  const schema = z.object({ misProgramId: z.string(), misUniversityId: z.string(), requirements: z.array(z.any()), officialUrl: z.string().nullable().optional(), sourceNote: z.string().nullable().optional(), verified: z.boolean().default(false) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.message, request_id: id('req') } }); return; }
  const d = parsed.data;
  const existing = one<{ id: string; version: number }>('SELECT id, version FROM mis_requirement_cache WHERE mis_program_id = ?', d.misProgramId);
  if (existing) {
    update('mis_requirement_cache', existing.id, { requirements: JSON.stringify(d.requirements), official_url: d.officialUrl ?? null, source_note: d.sourceNote ?? null, verified_at: d.verified ? nowIso() : null, verified_by: d.verified ? req.user!.id : null, version: existing.version + 1, updated_at: nowIso() });
  } else {
    insert('mis_requirement_cache', { id: id('reqc'), mis_program_id: d.misProgramId, mis_university_id: d.misUniversityId, requirements: JSON.stringify(d.requirements), official_url: d.officialUrl ?? null, source_note: d.sourceNote ?? null, verified_at: d.verified ? nowIso() : null, verified_by: d.verified ? req.user!.id : null, version: 1, created_at: nowIso(), updated_at: nowIso() });
  }
  audit(req.user!, 'program_enrichment_saved', 'program_enrichment', d.misProgramId);
  res.json({ success: true, data: { misProgramId: d.misProgramId } });
});
adminRouter.patch('/program-enrichments/:id', authenticate, requirePermission('admin:grading'), (req: AuthedRequest, res) => {
  const patch: Record<string, unknown> = { updated_at: nowIso() };
  if (req.body?.requirements) patch.requirements = JSON.stringify(req.body.requirements);
  if (req.body?.officialUrl !== undefined) patch.official_url = req.body.officialUrl;
  if (req.body?.verified) { patch.verified_at = nowIso(); patch.verified_by = req.user!.id; }
  update('mis_requirement_cache', String(req.params.id), patch);
  audit(req.user!, 'program_enrichment_updated', 'program_enrichment', String(req.params.id));
  res.json({ success: true, data: { id: String(req.params.id) } });
});
adminRouter.post('/program-enrichments/:id/verify', authenticate, requirePermission('admin:grading'), (req: AuthedRequest, res) => {
  update('mis_requirement_cache', String(req.params.id), { verified_at: nowIso(), verified_by: req.user!.id, updated_at: nowIso() });
  audit(req.user!, 'program_enrichment_verified', 'program_enrichment', String(req.params.id));
  res.json({ success: true, data: { id: String(req.params.id), verified: true } });
});

// Analytics / AI usage / audit logs
adminRouter.get('/analytics', authenticate, requirePermission('admin:analytics'), (_req, res) => {
  const count = (sql: string) => one<{ c: number }>(sql)?.c ?? 0;
  res.json({ success: true, data: {
    totalAssessments: count('SELECT COUNT(*) AS c FROM assessments'),
    thisMonth: count("SELECT COUNT(*) AS c FROM assessments WHERE created_at >= datetime('now','start of month')"),
    awaitingReview: count("SELECT COUNT(*) AS c FROM assessments WHERE status IN ('in_review','draft')"),
    approved: count("SELECT COUNT(*) AS c FROM assessments WHERE status = 'approved'"),
    documentsProcessed: count('SELECT COUNT(*) AS c FROM documents'),
    recommendedPrograms: count('SELECT COUNT(*) AS c FROM program_matches'),
    successRate: (() => { const total = count('SELECT COUNT(*) AS c FROM ai_usage_logs'); const ok = count('SELECT COUNT(*) AS c FROM ai_usage_logs WHERE success = 1'); return total ? Math.round((ok / total) * 100) : null; })(),
    universities: count('SELECT COUNT(*) AS c FROM mis_university_cache'),
    programs: count('SELECT COUNT(*) AS c FROM mis_program_cache'),
    activePrograms: count('SELECT COUNT(*) AS c FROM mis_program_cache WHERE active = 1'),
    aiTokens: count('SELECT COALESCE(SUM(input_tokens + output_tokens),0) AS c FROM ai_usage_logs'),
    aiCostUsd: Math.round((one<{ c: number }>('SELECT COALESCE(SUM(estimated_cost_usd),0) AS c FROM ai_usage_logs')?.c ?? 0) * 1e6) / 1e6,
    monthlyBudgetUsd: env.aiMonthlyBudget,
  } });
});
adminRouter.get('/ai-usage', authenticate, requirePermission('admin:analytics'), (_req, res) => {
  const rows = all<Record<string, unknown>>('SELECT * FROM ai_usage_logs ORDER BY id DESC LIMIT 200');
  const byTask = all<Record<string, unknown>>('SELECT task, model, COUNT(*) AS calls, SUM(input_tokens) AS input_tokens, SUM(output_tokens) AS output_tokens, SUM(estimated_cost_usd) AS cost_usd FROM ai_usage_logs GROUP BY task, model ORDER BY cost_usd DESC');
  const byModel = all<Record<string, unknown>>('SELECT model, COUNT(*) AS calls, SUM(estimated_cost_usd) AS cost_usd FROM ai_usage_logs GROUP BY model ORDER BY cost_usd DESC');
  res.json({ success: true, data: { logs: rows, byTask, byModel, monthlyBudgetUsd: env.aiMonthlyBudget } });
});
adminRouter.get('/audit-logs', authenticate, requirePermission('audit:read'), (_req, res) => {
  const rows = all<Record<string, unknown>>('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 200');
  const assessmentLogs = all<Record<string, unknown>>('SELECT * FROM assessment_audit_logs ORDER BY id DESC LIMIT 200');
  res.json({ success: true, data: { audit: rows, assessmentAudit: assessmentLogs } });
});

// Settings
adminRouter.get('/settings', authenticate, requirePermission('admin:settings'), (_req, res) => {
  const rows = all<Record<string, unknown>>('SELECT * FROM system_settings');
  const settings: Record<string, string> = {};
  for (const r of rows) settings[String(r.key)] = String(r.value);
  res.json({ success: true, data: settings });
});
adminRouter.patch('/settings', authenticate, requirePermission('admin:settings'), (req: AuthedRequest, res) => {
  for (const [k, v] of Object.entries(req.body ?? {})) {
    run('INSERT INTO system_settings (key, value, updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at', k, String(v), nowIso());
  }
  audit(req.user!, 'settings_updated', 'settings', undefined, Object.keys(req.body ?? {}));
  res.json({ success: true, data: { ok: true } });
});

// Knowledge base
adminRouter.get('/knowledge', authenticate, requirePermission('students:read'), (_req, res) => {
  res.json({ success: true, data: all<Record<string, unknown>>('SELECT id, title, content, country, source_organization, official_url, mis_university_id, mis_program_id, verified_at, version, verified, approved, created_at, updated_at FROM knowledge_sources ORDER BY updated_at DESC LIMIT 200') });
});
adminRouter.post('/knowledge', authenticate, requirePermission('admin:knowledge'), async (req: AuthedRequest, res) => {
  const schema = z.object({ title: z.string().min(1), content: z.string().min(1), country: z.string().nullable().optional(), sourceOrganization: z.string().nullable().optional(), officialUrl: z.string().nullable().optional(), misUniversityId: z.string().nullable().optional(), misProgramId: z.string().nullable().optional(), verified: z.boolean().default(false) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.message, request_id: id('req') } }); return; }
  const d = parsed.data;
  const kId = id('knw');
  insert('knowledge_sources', { id: kId, organization_id: req.user!.organizationId, title: d.title, content: d.content, country: d.country ?? null, source_organization: d.sourceOrganization ?? null, official_url: d.officialUrl ?? null, mis_university_id: d.misUniversityId ?? null, mis_program_id: d.misProgramId ?? null, verified_at: d.verified ? nowIso() : null, version: 1, verified: d.verified ? 1 : 0, approved: 0, created_at: nowIso(), updated_at: nowIso() });
  if (env.aiEnableRag && env.geminiApiKey) {
    try {
      const { vector, usage } = await getAiProvider().embed({ task: 'knowledge_embedding', text: `${d.title}\n${d.content}` });
      logUsage(usage);
      update('knowledge_sources', kId, { embedding: JSON.stringify(vector) });
    } catch (err) { /* embedding optional; keyword search still works */ }
  }
  audit(req.user!, 'knowledge_created', 'knowledge', kId);
  res.status(201).json({ success: true, data: { id: kId } });
});
adminRouter.post('/knowledge/:id/verify', authenticate, requirePermission('admin:knowledge'), (req: AuthedRequest, res) => {
  update('knowledge_sources', String(req.params.id), { verified: 1, approved: 1, verified_at: nowIso(), updated_at: nowIso() });
  audit(req.user!, 'knowledge_verified', 'knowledge', String(req.params.id));
  res.json({ success: true, data: { id: String(req.params.id), verified: true } });
});
adminRouter.get('/knowledge/search', authenticate, requirePermission('students:read'), (req, res) => {
  const q = String(req.query.q ?? '').trim();
  const rows = all<Record<string, unknown>>("SELECT id, title, content, country, official_url, verified_at FROM knowledge_sources WHERE approved = 1 AND (title LIKE ? OR content LIKE ?) ORDER BY updated_at DESC LIMIT 20", `%${q}%`, `%${q}%`);
  res.json({ success: true, data: rows });
});

// Events SSE
export const eventsRouter = Router();
eventsRouter.get('/', authenticate, (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  const send = () => {
    const jobs = all<Record<string, unknown>>('SELECT id, type, status, progress FROM mis_sync_jobs ORDER BY created_at DESC LIMIT 5');
    res.write(`event: jobs\ndata: ${JSON.stringify(jobs)}\n\n`);
  };
  send();
  const timer = setInterval(send, 5000);
  req.on('close', () => clearInterval(timer));
});

export const knowledgeRouter = Router();
knowledgeRouter.get('/', authenticate, requirePermission('students:read'), (_req, res) => {
  res.json({ success: true, data: all<Record<string, unknown>>('SELECT id, title, content, country, source_organization, official_url, mis_university_id, mis_program_id, verified_at, version, verified, approved, created_at, updated_at FROM knowledge_sources ORDER BY updated_at DESC LIMIT 200') });
});
knowledgeRouter.get('/search', authenticate, requirePermission('students:read'), (req, res) => {
  const q = String(req.query.q ?? '').trim();
  const rows = all<Record<string, unknown>>("SELECT id, title, content, country, official_url, verified_at FROM knowledge_sources WHERE approved = 1 AND (title LIKE ? OR content LIKE ?) ORDER BY updated_at DESC LIMIT 20", `%${q}%`, `%${q}%`);
  res.json({ success: true, data: rows });
});
knowledgeRouter.post('/import', authenticate, requirePermission('admin:knowledge'), async (req: AuthedRequest, res) => {
  const schema = z.object({ title: z.string().min(1), content: z.string().min(1), country: z.string().nullable().optional(), sourceOrganization: z.string().nullable().optional(), officialUrl: z.string().nullable().optional(), misUniversityId: z.string().nullable().optional(), misProgramId: z.string().nullable().optional(), verified: z.boolean().default(false) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.message, request_id: id('req') } }); return; }
  const d = parsed.data;
  const kId = id('knw');
  insert('knowledge_sources', { id: kId, organization_id: req.user!.organizationId, title: d.title, content: d.content, country: d.country ?? null, source_organization: d.sourceOrganization ?? null, official_url: d.officialUrl ?? null, mis_university_id: d.misUniversityId ?? null, mis_program_id: d.misProgramId ?? null, verified_at: d.verified ? nowIso() : null, version: 1, verified: d.verified ? 1 : 0, approved: 0, created_at: nowIso(), updated_at: nowIso() });
  audit(req.user!, 'knowledge_imported', 'knowledge', kId);
  res.status(201).json({ success: true, data: { id: kId } });
});
knowledgeRouter.post('/:id/verify', authenticate, requirePermission('admin:knowledge'), (req: AuthedRequest, res) => {
  update('knowledge_sources', String(req.params.id), { verified: 1, approved: 1, verified_at: nowIso(), updated_at: nowIso() });
  audit(req.user!, 'knowledge_verified', 'knowledge', String(req.params.id));
  res.json({ success: true, data: { id: String(req.params.id), verified: true } });
});
