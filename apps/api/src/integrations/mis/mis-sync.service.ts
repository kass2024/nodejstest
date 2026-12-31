import { all, getDb, id, nowIso, one, run, update } from '../../db/index.js';
import { MisApiClient, cacheProgram, cacheScholarship, cacheStudent, cacheUniversity, logSync } from './mis-client.js';

let running = false;

export interface SyncResult {
  jobId: string;
  type: string;
  universities: number;
  programs: number;
  students: number;
  durationMs: number;
}

export async function runSync(type: 'full' | 'incremental' | 'universities' | 'programs' = 'incremental', client = new MisApiClient()): Promise<SyncResult> {
  if (running) throw new Error('A synchronization is already running.');
  running = true;
  const jobId = id('job');
  const started = Date.now();
  run(`INSERT INTO mis_sync_jobs (id, connection_id, type, status, progress, total, started_at, created_at) VALUES (?,?,?,?,?,?,?,?)`, jobId, 'default', type, 'running', 0, 0, nowIso(), nowIso());
  let universities = 0, programs = 0, students = 0;
  try {
    if (type === 'full' || type === 'universities') {
      logSync(jobId, 'Fetching universities from MIS');
      const list = await client.fetchAllPages('/universities', (await import('@parrot/shared')).misUniversitySchema);
      const db = getDb();
      db.exec('BEGIN');
      try {
        db.exec('DELETE FROM mis_university_cache');
        for (const u of list) cacheUniversity(u);
        db.exec('COMMIT');
      } catch (e) { db.exec('ROLLBACK'); throw e; }
      universities = list.length;
      logSync(jobId, `Universities synchronized: ${universities}`);
    }
    if (type === 'full' || type === 'programs') {
      logSync(jobId, 'Fetching programs from MIS');
      const list = await client.fetchAllPages('/programs', (await import('@parrot/shared')).misProgramSchema);
      const db = getDb();
      db.exec('BEGIN');
      try {
        db.exec('DELETE FROM mis_program_cache');
        for (const p of list) cacheProgram(p);
        db.exec('COMMIT');
      } catch (e) { db.exec('ROLLBACK'); throw e; }
      programs = list.length;
      logSync(jobId, `Programs synchronized: ${programs}`);
    }
    if (type === 'incremental') {
      const last = one<{ last_sync_at: string | null }>('SELECT last_sync_at FROM mis_connections WHERE id = ?', 'default');
      const since = last?.last_sync_at ?? '1970-01-01T00:00:00Z';
      logSync(jobId, `Incremental changes since ${since}`);
      const changes = await client.changes(since);
      const db = getDb();
      db.exec('BEGIN');
      try {
        for (const p of changes.programs) cacheProgram(p);
        for (const s of changes.students) cacheStudent(s);
        db.exec('COMMIT');
      } catch (e) { db.exec('ROLLBACK'); throw e; }
      programs = changes.programs.length;
      students = changes.students.length;
    }
    try {
      const scholarships = await client.listScholarships();
      for (const s of scholarships) cacheScholarship(s);
    } catch (e) {
      logSync(jobId, `Scholarships not available from MIS: ${e instanceof Error ? e.message : 'error'}`, 'warn');
    }
    const durationMs = Date.now() - started;
    update('mis_sync_jobs', jobId, { status: 'completed', progress: 100, universities_synced: universities, programs_synced: programs, students_synced: students, finished_at: nowIso() });
    update('mis_connections', 'default', { status: 'connected', last_sync_at: nowIso(), last_connected_at: nowIso(), ...(type === 'full' ? { last_full_sync_at: nowIso() } : {}) });
    logSync(jobId, `Sync completed in ${durationMs} ms`);
    return { jobId, type, universities, programs, students, durationMs };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    update('mis_sync_jobs', jobId, { status: 'failed', error: message, finished_at: nowIso() });
    update('mis_connections', 'default', { status: 'error' });
    logSync(jobId, `Sync failed: ${message}`, 'error');
    throw err;
  } finally {
    running = false;
  }
}

export function getSyncStatus() {
  const connection = one<Record<string, unknown>>('SELECT * FROM mis_connections WHERE id = ?', 'default');
  const counts = {
    universities: one<{ c: number }>('SELECT COUNT(*) AS c FROM mis_university_cache')?.c ?? 0,
    programs: one<{ c: number }>('SELECT COUNT(*) AS c FROM mis_program_cache')?.c ?? 0,
    activePrograms: one<{ c: number }>('SELECT COUNT(*) AS c FROM mis_program_cache WHERE active = 1')?.c ?? 0,
    students: one<{ c: number }>('SELECT COUNT(*) AS c FROM mis_student_cache')?.c ?? 0,
  };
  const jobs = all<Record<string, unknown>>('SELECT * FROM mis_sync_jobs ORDER BY created_at DESC LIMIT 20');
  const logs = all<Record<string, unknown>>('SELECT * FROM mis_sync_logs ORDER BY id DESC LIMIT 50');
  return { connection, counts, jobs, logs };
}

export function ensureConnection(baseUrl: string, token: string): void {
  const existing = one<Record<string, unknown>>('SELECT id FROM mis_connections WHERE id = ?', 'default');
  if (!existing) {
    run('INSERT INTO mis_connections (id, organization_id, base_url, token, status) VALUES (?,?,?,?,?)', 'default', 'default', baseUrl, token, 'unknown');
  } else {
    update('mis_connections', 'default', { base_url: baseUrl, token });
  }
}
