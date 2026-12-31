import { GRADING_RULES } from '@parrot/core';
import { all, getDb, id, insert, nowIso, one } from './index.js';
import { hashPassword } from '../services/auth.js';
import { env } from '../config/env.js';

export function ensureBaseSeed(): void {
  getDb();
  if (!one('SELECT id FROM organizations WHERE id = ?', 'default')) {
    insert('organizations', { id: 'default', name: env.appName, action_color: '#173A6B', created_at: nowIso() });
  }
  const users = [
    { email: 'infos@uniconnectadvisor.com', name: 'Parrot Administrator', role: 'super_admin', password: 'Petero@1981' },
    { email: 'counsellor@parrot.ai', name: 'Demo Counsellor', role: 'education_counsellor', password: 'Parrot@2026' },
    { email: 'reviewer@parrot.ai', name: 'Demo Reviewer', role: 'academic_reviewer', password: 'Parrot@2026' },
  ];
  for (const u of users) {
    if (!one('SELECT id FROM users WHERE email = ?', u.email)) {
      insert('users', {
        id: id('usr'), organization_id: 'default', email: u.email, password_hash: hashPassword(u.password),
        name: u.name, role: u.role, active: 1, created_at: nowIso(), updated_at: nowIso(),
      });
    }
  }
  for (const r of GRADING_RULES) {
    if (!one('SELECT id FROM grading_rules WHERE id = ?', r.id)) {
      insert('grading_rules', {
        id: r.id, education_system: r.educationSystem, jurisdiction: r.jurisdiction, scale_type: r.scaleType,
        scale_min: r.scaleMin, scale_max: r.scaleMax, pass_mark: r.passMark, method: r.method, source: r.source,
        verified_at: r.verifiedAt, effective_from: r.effectiveFrom, version: r.version, approved: r.approved ? 1 : 0,
        created_at: nowIso(), updated_at: nowIso(),
      });
    }
  }
  const settings: Record<string, string> = {
    matchingScope: 'all_active', partnershipPolicy: 'none', reportWritebackEnabled: 'false',
    demonstrationData: 'true', defaultLocale: 'en', density: 'comfortable',
  };
  for (const [k, v] of Object.entries(settings)) {
    if (!one('SELECT key FROM system_settings WHERE key = ?', k)) insert('system_settings', { key: k, value: v, updated_at: nowIso() });
  }
  const knowledgeCount = one<{ c: number }>('SELECT COUNT(*) AS c FROM knowledge_sources')?.c ?? 0;
  if (knowledgeCount === 0) {
    const entries = [
      { title: 'Kenya 8-4-4 grading', content: 'Kenyan secondary and undergraduate records use percentage marks with a pass mark of 40%. Credit-weighted averages are the standard method.', country: 'KE', source: 'Kenya National Qualifications Authority', url: 'https://knqa.go.ke/' },
      { title: 'Rwanda 20-point grading', content: 'Rwandan higher education commonly uses a 20-point scale where 10 is the pass mark. GPA is credit-weighted.', country: 'RW', source: 'Higher Education Council Rwanda', url: 'https://hec.gov.rw/' },
      { title: 'IELTS Academic validity', content: 'IELTS Academic results are generally valid for two years from the test date. Institutions may set higher overall or component requirements.', country: null, source: 'IELTS', url: 'https://ielts.org/' },
    ];
    for (const e of entries) {
      insert('knowledge_sources', { id: id('knw'), organization_id: 'default', title: e.title, content: e.content, country: e.country, source_organization: e.source, official_url: e.url, verified_at: nowIso(), version: 1, verified: 1, approved: 1, created_at: nowIso(), updated_at: nowIso() });
    }
  }
}

export function ensureSampleEnrichments(): void {
  const existing = one<{ c: number }>('SELECT COUNT(*) AS c FROM mis_requirement_cache')?.c ?? 0;
  if (existing > 0) return;
  const targets = [
    { match: '%Master%', country: 'CA', count: 4 },
    { match: '%Bachelor%', country: 'CA', count: 3 },
    { match: '%Master%', country: 'GB', count: 3 },
    { match: '%Master%', country: 'US', count: 3 },
    { match: '%Master%', country: 'DE', count: 2 },
  ];
  const reqsFor = (level: string) => [
    { key: 'qualification_level', label: "Bachelor's degree or equivalent", mandatory: true, operator: 'gte', value: level, sourceUrl: null, verifiedAt: nowIso() },
    { key: 'minimum_gpa', label: 'Minimum GPA 3.0 / 4.0', mandatory: true, operator: 'gte', value: 3.0, sourceUrl: null, verifiedAt: nowIso() },
    { key: 'english_overall', label: 'IELTS 6.5 overall or equivalent', mandatory: true, operator: 'gte', value: 6.5, sourceUrl: null, verifiedAt: nowIso() },
    { key: 'work_experience_months', label: 'Relevant work experience (preferred)', mandatory: false, operator: 'gte', value: 12, sourceUrl: null, verifiedAt: nowIso() },
  ];
  for (const t of targets) {
    const rows = all<Record<string, unknown>>('SELECT * FROM mis_program_cache WHERE active = 1 AND country_code = ? AND name LIKE ? ORDER BY mis_program_id LIMIT ?', t.country, t.match, t.count);
    for (const prog of rows) {
      const level = String(prog.study_level ?? '').includes('Master') ? "Master's" : "Bachelor's";
      insert('mis_requirement_cache', {
        id: id('reqc'), mis_program_id: String(prog.mis_program_id), mis_university_id: String(prog.mis_university_id),
        requirements: JSON.stringify(reqsFor(level)), official_url: null,
        source_note: 'Sample enrichment for local testing — verify before production use',
        verified_at: nowIso(), verified_by: 'seed', version: 1, created_at: nowIso(), updated_at: nowIso(),
      });
    }
  }
}

export async function bootstrap(): Promise<void> {
  ensureBaseSeed();
  const cached = one<{ c: number }>('SELECT COUNT(*) AS c FROM mis_program_cache')?.c ?? 0;
  if (cached === 0 && env.misApiToken) {
    try {
      const { runSync } = await import('../integrations/mis/mis-sync.service.js');
      await runSync('full');
      ensureSampleEnrichments();
      console.log('[bootstrap] MIS catalogue synchronized and sample enrichments seeded.');
    } catch (err) {
      console.error('[bootstrap] MIS sync failed:', err instanceof Error ? err.message : err);
    }
  } else {
    ensureSampleEnrichments();
  }
}
