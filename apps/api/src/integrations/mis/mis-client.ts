import { env } from '../../config/env.js';
import { misProgramSchema, misScholarshipSchema, misStudentSchema, misUniversitySchema, type MisProgram, type MisScholarship, type MisStudent, type MisUniversity } from '@parrot/shared';
import { z } from 'zod';
import { insert, nowIso, run } from '../../db/index.js';

export class MisApiError extends Error {
  constructor(message: string, public status?: number, public code?: string) { super(message); this.name = 'MisApiError'; }
}

interface Envelope<T> { success: boolean; data: T; meta?: { page: number; limit: number; total: number; next_cursor: string | null }; error?: { code: string; message: string } }

const circuit = { failures: 0, openUntil: 0 };

export class MisApiClient {
  constructor(private baseUrl = env.misApiBaseUrl, private token = env.misApiToken) {}

  private async request<T>(path: string, schema: z.ZodType<T, any, any>, params: Record<string, string | number | undefined> = {}): Promise<{ data: T; meta?: Envelope<T>['meta'] }> {
    if (Date.now() < circuit.openUntil) throw new MisApiError('MIS circuit breaker open; retry shortly.', 503, 'MIS_UNAVAILABLE');
    const url = new URL(`${this.baseUrl.replace(/\/$/, '')}${path}`);
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') url.searchParams.set(k, String(v));
    let lastErr: unknown;
    for (let attempt = 0; attempt <= env.misApiMaxRetries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), env.misApiTimeoutMs);
      try {
        const res = await fetch(url, { headers: { Authorization: `Bearer ${this.token}`, Accept: 'application/json', 'X-Correlation-Id': crypto.randomUUID() }, signal: controller.signal });
        clearTimeout(timer);
        const body = await res.json().catch(() => null) as Envelope<T> | null;
        if (res.status === 429 || res.status >= 500) {
          lastErr = new MisApiError(body?.error?.message ?? `MIS responded ${res.status}`, res.status, body?.error?.code);
          if (attempt < env.misApiMaxRetries) { await new Promise((r) => setTimeout(r, 500 * Math.pow(2, attempt))); continue; }
          throw lastErr;
        }
        if (!res.ok || !body || !body.success) throw new MisApiError(body?.error?.message ?? `MIS responded ${res.status}`, res.status, body?.error?.code);
        const parsed = schema.parse(body.data);
        circuit.failures = 0;
        return { data: parsed, meta: body.meta };
      } catch (err) {
        clearTimeout(timer);
        lastErr = err;
        if (err instanceof z.ZodError) throw new MisApiError('MIS response failed validation: ' + err.message, 502, 'MIS_INVALID_RESPONSE');
        if (attempt < env.misApiMaxRetries) { await new Promise((r) => setTimeout(r, 500 * Math.pow(2, attempt))); continue; }
      }
    }
    circuit.failures++;
    if (circuit.failures >= 5) circuit.openUntil = Date.now() + 30000;
    throw lastErr instanceof Error ? lastErr : new MisApiError('MIS request failed', 503, 'MIS_UNAVAILABLE');
  }

  async health(): Promise<boolean> {
    try {
      const res = await fetch(`${this.baseUrl.replace(/\/$/, '')}/health`, { signal: AbortSignal.timeout(5000) });
      return res.ok;
    } catch { return false; }
  }

  async testConnection(): Promise<{ ok: boolean; message: string; latencyMs: number }> {
    const started = Date.now();
    try {
      const res = await this.request('/students', z.object({}).passthrough().optional().or(z.array(z.any())), { limit: 1 });
      return { ok: true, message: `Connected to MIS. ${Array.isArray(res.data) ? 'Student endpoint reachable.' : 'OK'}`, latencyMs: Date.now() - started };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : 'Connection failed', latencyMs: Date.now() - started };
    }
  }

  async listStudents(params: { search?: string; page?: number; limit?: number; reference_number?: string; status?: string; updated_since?: string } = {}): Promise<{ data: MisStudent[]; meta?: Envelope<MisStudent>['meta'] }> {
    return this.request('/students', z.array(misStudentSchema), params);
  }

  async getStudent(id: string): Promise<MisStudent> {
    const res = await this.request(`/students/${encodeURIComponent(id)}`, misStudentSchema);
    return res.data;
  }

  async listUniversities(params: { country?: string; name?: string; page?: number; limit?: number } = {}): Promise<{ data: MisUniversity[]; meta?: Envelope<MisUniversity>['meta'] }> {
    return this.request('/universities', z.array(misUniversitySchema), params);
  }

  async listPrograms(params: { university_id?: string; country?: string; study_level?: string; name?: string; active?: number; page?: number; limit?: number; updated_since?: string } = {}): Promise<{ data: MisProgram[]; meta?: Envelope<MisProgram>['meta'] }> {
    return this.request('/programs', z.array(misProgramSchema), params);
  }

  async listScholarships(): Promise<MisScholarship[]> {
    const res = await this.request('/scholarships', z.array(misScholarshipSchema));
    return res.data;
  }

  async changes(since: string): Promise<{ students: MisStudent[]; programs: MisProgram[]; cursor: string }> {
    const schema = z.object({ students: z.array(misStudentSchema), programs: z.array(misProgramSchema), cursor: z.string() });
    const res = await this.request('/changes', schema, { updated_since: since });
    return res.data;
  }

  async fetchAllPages<T>(path: string, schema: z.ZodType<T, any, any>, params: Record<string, string | number | undefined> = {}): Promise<T[]> {
    const out: T[] = [];
    let page = 1;
    for (let guard = 0; guard < 500; guard++) {
      const res = await this.request(path, z.array(schema), { ...params, page, limit: env.misApiPageSize });
      out.push(...res.data);
      if (!res.meta?.next_cursor) break;
      page = Number(res.meta.next_cursor);
    }
    return out;
  }
}

export function cacheStudent(s: MisStudent): void {
  const row = {
    id: `stu_${s.id}`, mis_student_id: s.id, reference_number: s.reference_number ?? null,
    full_name: s.full_name ?? [s.first_name, s.last_name].filter(Boolean).join(' '),
    first_name: s.first_name ?? null, last_name: s.last_name ?? null, email: s.email ?? null, phone: s.phone ?? null,
    nationality: s.nationality ?? null, country_of_residence: s.country_of_residence ?? null, city: s.city ?? null,
    preferred_study_level: s.preferred_study_level ?? null, preferred_field_of_study: s.preferred_field_of_study ?? null,
    preferred_destinations: JSON.stringify(s.preferred_destinations ?? []), preferred_intake: s.preferred_intake ?? null,
    tuition_budget: s.tuition_budget ?? null, budget_currency: s.budget_currency ?? null,
    assigned_counsellor_id: s.assigned_counsellor_id ?? null, status: s.status ?? null, application_id: s.application_id ?? null,
    mis_updated_at: s.updated_at ?? null, retrieved_at: nowIso(),
  };
  run(`INSERT INTO mis_student_cache (id, mis_student_id, reference_number, full_name, first_name, last_name, email, phone, nationality, country_of_residence, city, preferred_study_level, preferred_field_of_study, preferred_destinations, preferred_intake, tuition_budget, budget_currency, assigned_counsellor_id, status, application_id, mis_updated_at, retrieved_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(mis_student_id) DO UPDATE SET reference_number=excluded.reference_number, full_name=excluded.full_name, first_name=excluded.first_name, last_name=excluded.last_name, email=excluded.email, phone=excluded.phone, nationality=excluded.nationality, country_of_residence=excluded.country_of_residence, city=excluded.city, preferred_study_level=excluded.preferred_study_level, preferred_field_of_study=excluded.preferred_field_of_study, preferred_destinations=excluded.preferred_destinations, preferred_intake=excluded.preferred_intake, tuition_budget=excluded.tuition_budget, budget_currency=excluded.budget_currency, assigned_counsellor_id=excluded.assigned_counsellor_id, status=excluded.status, application_id=excluded.application_id, mis_updated_at=excluded.mis_updated_at, retrieved_at=excluded.retrieved_at`,
    row.id, row.mis_student_id, row.reference_number, row.full_name, row.first_name, row.last_name, row.email, row.phone, row.nationality, row.country_of_residence, row.city, row.preferred_study_level, row.preferred_field_of_study, row.preferred_destinations, row.preferred_intake, row.tuition_budget, row.budget_currency, row.assigned_counsellor_id, row.status, row.application_id, row.mis_updated_at, row.retrieved_at);
}

export function cacheUniversity(u: MisUniversity): void {
  run(`INSERT INTO mis_university_cache (id, mis_university_id, name, country_code, country, city, website, institution_type, partnership_status, active, region_id, mis_updated_at, synced_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(mis_university_id) DO UPDATE SET name=excluded.name, country_code=excluded.country_code, country=excluded.country, city=excluded.city, website=excluded.website, institution_type=excluded.institution_type, partnership_status=excluded.partnership_status, active=excluded.active, region_id=excluded.region_id, mis_updated_at=excluded.mis_updated_at, synced_at=excluded.synced_at`,
    `uni_${u.id}`, u.id, u.name, u.country_code ?? null, u.country ?? null, u.city ?? null, u.website ?? null, u.institution_type ?? null, u.partnership_status ?? null, u.active === false ? 0 : 1, u.region_id ?? null, u.updated_at ?? null, nowIso());
}

export function cacheProgram(p: MisProgram): void {
  run(`INSERT INTO mis_program_cache (id, mis_program_id, mis_university_id, university_name, name, study_level, field_of_study, duration_months, country_code, country, tuition_fee, tuition_currency, tuition_fee_period, application_fee, official_url, active, mis_updated_at, synced_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(mis_program_id) DO UPDATE SET mis_university_id=excluded.mis_university_id, university_name=excluded.university_name, name=excluded.name, study_level=excluded.study_level, field_of_study=excluded.field_of_study, duration_months=excluded.duration_months, country_code=excluded.country_code, country=excluded.country, tuition_fee=excluded.tuition_fee, tuition_currency=excluded.tuition_currency, tuition_fee_period=excluded.tuition_fee_period, application_fee=excluded.application_fee, official_url=excluded.official_url, active=excluded.active, mis_updated_at=excluded.mis_updated_at, synced_at=excluded.synced_at`,
    `prg_${p.id}`, p.id, p.university_id, p.university_name ?? null, p.name, p.study_level ?? null, p.field_of_study ?? null, p.duration_months ?? null, p.country_code ?? null, p.country ?? null, p.tuition_fee ?? null, p.tuition_currency ?? null, p.tuition_fee_period ?? null, p.application_fee ?? null, p.official_url ?? null, p.status === 'inactive' ? 0 : 1, p.updated_at ?? null, nowIso());
}

export function cacheScholarship(s: MisScholarship): void {
  run(`INSERT INTO mis_scholarship_cache (id, mis_scholarship_id, name, funder, country, study_level, english_requirement, official_url, mis_updated_at, synced_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(mis_scholarship_id) DO UPDATE SET name=excluded.name, funder=excluded.funder, country=excluded.country, study_level=excluded.study_level, english_requirement=excluded.english_requirement, official_url=excluded.official_url, mis_updated_at=excluded.mis_updated_at, synced_at=excluded.synced_at`,
    `sch_${s.id}`, s.id, s.name, s.funder ?? null, s.country ?? null, s.study_level ?? null, s.english_requirement ?? null, s.official_url ?? null, s.updated_at ?? null, nowIso());
  run(`INSERT INTO scholarship_enrichments (id, mis_scholarship_id, requirements, official_url, verified_at, verified_by, version, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?)
       ON CONFLICT(id) DO NOTHING`,
    `sch_${s.id}`, s.id, JSON.stringify([]), s.official_url ?? null, s.updated_at ?? null, 'MIS sync', 1, nowIso(), nowIso());
}

export function logSync(jobId: string, message: string, level = 'info'): void {
  insert('mis_sync_logs', { job_id: jobId, level, message, created_at: nowIso() });
}
