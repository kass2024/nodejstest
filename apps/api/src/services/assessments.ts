import { computeGpa, evaluateProgression, computeGaps, evaluateEnglish, GRADING_RULES, matchPrograms, matchScholarships, type GradingRule, type StudentAcademicProfile, type EnrichedProgram, type TimelineEntry, type CourseInput } from '@parrot/core';
import type { Eligibility, MatchResult, Requirement } from '@parrot/shared';
import { all, id, insert, nowIso, one, run, update } from '../db/index.js';
import { cacheStudent, MisApiClient } from '../integrations/mis/mis-client.js';
import type { MisStudent } from '@parrot/shared';

export function gradingRules(): GradingRule[] {
  const rows = all<Record<string, unknown>>('SELECT * FROM grading_rules ORDER BY jurisdiction');
  if (!rows.length) return GRADING_RULES;
  return rows.map((r) => ({
    id: String(r.id), educationSystem: String(r.education_system), jurisdiction: String(r.jurisdiction),
    scaleType: r.scale_type as GradingRule['scaleType'], scaleMin: Number(r.scale_min), scaleMax: Number(r.scale_max),
    passMark: Number(r.pass_mark), method: String(r.method), source: String(r.source),
    verifiedAt: String(r.verified_at), effectiveFrom: String(r.effective_from), version: String(r.version), approved: Boolean(r.approved),
  }));
}

export function createAssessment(userId: string, misStudentId: string, snapshot?: MisStudent) {
  const existing = one<Record<string, unknown>>('SELECT * FROM assessments WHERE mis_student_id = ? AND status = ? ORDER BY created_at DESC LIMIT 1', misStudentId, 'draft');
  const ref = `PAI-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 9000) + 1000)}`;
  const assessmentId = id('asm');
  const snap = snapshot ?? null;
  insert('assessments', {
    id: assessmentId, organization_id: 'default', reference: ref, mis_student_id: misStudentId,
    student_snapshot: JSON.stringify(snap ?? {}), mis_retrieved_at: nowIso(), owner_id: userId,
    stage: 'Student', status: 'draft', created_at: nowIso(), updated_at: nowIso(),
  });
  auditAssessment(assessmentId, userId, 'assessment_created', { misStudentId });
  return getAssessment(assessmentId);
}

export function auditAssessment(assessmentId: string, userId: string | null, action: string, details?: unknown): void {
  insert('assessment_audit_logs', { assessment_id: assessmentId, user_id: userId, action, details: details ? JSON.stringify(details) : null, created_at: nowIso() });
}

export function getAssessment(assessmentId: string) {
  const row = one<Record<string, unknown>>('SELECT * FROM assessments WHERE id = ?', assessmentId);
  if (!row) return null;
  return parseAssessment(row);
}

export function parseAssessment(row: Record<string, unknown>) {
  return {
    id: String(row.id), reference: String(row.reference), misStudentId: String(row.mis_student_id),
    studentSnapshot: safeJson(row.student_snapshot, {}), misRetrievedAt: row.mis_retrieved_at,
    ownerId: row.owner_id, stage: row.stage, status: row.status,
    preferences: safeJson(row.preferences, {}), academicProfile: safeJson(row.academic_profile, null),
    gpaResult: safeJson(row.gpa_result, null), progression: safeJson(row.progression, null),
    gaps: safeJson(row.gaps, null), englishResult: safeJson(row.english_result, null),
    profileVerified: Boolean(row.profile_verified), summary: row.summary, comments: row.comments,
    approvedBy: row.approved_by, approvedAt: row.approved_at,
    createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

function safeJson<T>(value: unknown, fallback: T): T {
  if (typeof value !== 'string') return fallback;
  try { return JSON.parse(value) as T; } catch { return fallback; }
}

export function listAssessments(filters: { status?: string; ownerId?: string } = {}) {
  const where: string[] = []; const params: unknown[] = [];
  if (filters.status) { where.push('status = ?'); params.push(filters.status); }
  if (filters.ownerId) { where.push('owner_id = ?'); params.push(filters.ownerId); }
  const rows = all<Record<string, unknown>>(`SELECT * FROM assessments ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY updated_at DESC`, ...params);
  return rows.map(parseAssessment);
}

export function updateAssessment(assessmentId: string, userId: string, patch: Record<string, unknown>) {
  const allowed: Record<string, unknown> = {};
  const map: Record<string, string> = { stage: 'stage', preferences: 'preferences', comments: 'comments', status: 'status', summary: 'summary' };
  for (const [k, v] of Object.entries(patch)) {
    if (map[k]) allowed[map[k]] = typeof v === 'object' ? JSON.stringify(v) : v;
  }
  allowed.updated_at = nowIso();
  update('assessments', assessmentId, allowed);
  auditAssessment(assessmentId, userId, 'assessment_updated', patch);
  return getAssessment(assessmentId);
}

export function refreshStudentFromMis(assessmentId: string, studentId: string, client = new MisApiClient()) {
  return client.getStudent(studentId).then((s) => {
    cacheStudent(s);
    update('assessments', assessmentId, { student_snapshot: JSON.stringify(s), mis_retrieved_at: nowIso(), updated_at: nowIso() });
    auditAssessment(assessmentId, null, 'mis_student_refreshed', { misStudentId: studentId });
    return getAssessment(assessmentId);
  });
}

function latestExtraction(docId: string): Record<string, unknown> | null {
  const row = one<Record<string, unknown>>('SELECT * FROM document_extractions WHERE document_id = ? ORDER BY created_at DESC LIMIT 1', docId);
  if (!row) return null;
  return safeJson(row.extraction, {});
}

export function buildAcademicProfile(assessmentId: string): { profile: StudentAcademicProfile; gpaResult: ReturnType<typeof computeGpa>; progression: ReturnType<typeof evaluateProgression>; gaps: ReturnType<typeof computeGaps>; englishResult: ReturnType<typeof evaluateEnglish>; qualifications: unknown[]; courses: CourseInput[]; timeline: TimelineEntry[] } {
  const assessment = getAssessment(assessmentId);
  if (!assessment) throw new Error('Assessment not found');
  const prefs = assessment.preferences as Record<string, unknown>;
  const docs = all<Record<string, unknown>>('SELECT * FROM documents WHERE assessment_id = ?', assessmentId);
  const courses: CourseInput[] = [];
  const qualifications: Record<string, unknown>[] = [];
  const timeline: TimelineEntry[] = [];
  let english: StudentAcademicProfile['english'] = null;
  let reportedGpa: number | null = null;
  let reportedGpaScale: number | null = null;
  let highestLevel: string | null = null;
  let workMonths: number | null = null;
  let workStart: string | null = null;
  let workEnd: string | null = null;

  for (const doc of docs) {
    const ext = latestExtraction(String(doc.id));
    if (!ext) continue;
    const q = ext.qualification as Record<string, unknown> | undefined;
    const inst = ext.institution as Record<string, unknown> | undefined;
    if (q) {
      qualifications.push({ documentId: doc.id, filename: doc.filename, institution: inst ?? null, ...q });
      const level = (q.level as string) ?? null;
      if (level) highestLevel = pickHigherLevel(highestLevel, level);
      const start = (q.enrollment_date as string) ?? (q.completion_date as string) ?? null;
      const end = (q.graduation_date as string) ?? (q.completion_date as string) ?? null;
      if (start) timeline.push({ type: 'study', label: String(q.title ?? 'Study'), start, end, documented: true });
    }
    for (const c of (ext.courses as Record<string, unknown>[] | undefined) ?? []) {
      courses.push({
        code: (c.code as string) ?? null, title: String(c.title ?? 'Untitled course'), credits: c.credits != null ? Number(c.credits) : null,
        mark: c.mark != null ? Number(c.mark) : null, letterGrade: (c.letter_grade as string) ?? null,
        gradePoints: c.grade_points != null ? Number(c.grade_points) : null, passed: (c.passed as boolean) ?? null, repeated: (c.repeated as boolean) ?? null,
      });
    }
    if (ext.reported_gpa != null) reportedGpa = Number(ext.reported_gpa);
    if (ext.reported_gpa_scale != null) reportedGpaScale = Number(ext.reported_gpa_scale);
    if (ext.test_type || ext.overall_score != null) {
      english = { testType: (ext.test_type as string) ?? null, overall: ext.overall_score != null ? Number(ext.overall_score) : null, components: (ext.components as Record<string, number>) ?? {}, expiryDate: (ext.expiry_date as string) ?? null };
      if (ext.test_date) timeline.push({ type: 'language_test', label: String(ext.test_type ?? 'English test'), start: String(ext.test_date), end: null, documented: true });
    }
    for (const e of (ext.employment as Record<string, unknown>[] | undefined) ?? []) {
      if (e.months != null) workMonths = (workMonths ?? 0) + Number(e.months);
      if (e.start_date) { workStart = String(e.start_date); workEnd = e.end_date ? String(e.end_date) : null; timeline.push({ type: 'work', label: String(e.role ?? e.employer ?? 'Work'), start: String(e.start_date), end: workEnd, documented: true }); }
    }
  }

  const ruleId = (prefs.gradingRuleId as string) || (assessment.academicProfile as Record<string, unknown> | null)?.gradingRuleId as string | undefined || null;
  const rule = gradingRules().find((r) => r.id === ruleId) ?? null;
  const gpaResult = computeGpa(courses, rule);
  const gpa = gpaResult.gpa ?? reportedGpa;
  const gpaScaleMax = gpaResult.gpaScaleMax ?? reportedGpaScale;
  const targetLevel = (prefs.targetLevel as string) || (assessment.studentSnapshot as Record<string, unknown>)?.preferred_study_level as string || null;
  const progression = evaluateProgression(highestLevel, targetLevel);
  const gaps = computeGaps(timeline);
  const englishResult = evaluateEnglish(english, null);

  const profile: StudentAcademicProfile = {
    highestLevel, gradingRuleId: rule?.id ?? null, gpa, gpaScaleMax,
    percentage: gpaResult.percentage, english,
    workExperienceMonths: workMonths,
    preferredField: (prefs.fieldOfStudy as string) || (assessment.studentSnapshot as Record<string, unknown>)?.preferred_field_of_study as string || null,
    preferredCountries: (prefs.countries as string[]) ?? ((assessment.studentSnapshot as Record<string, unknown>)?.preferred_destinations as string[]) ?? [],
    budget: prefs.budget != null ? Number(prefs.budget) : null,
    budgetCurrency: (prefs.budgetCurrency as string) ?? null,
    intake: (prefs.intake as string) ?? null,
    careerObjective: (prefs.careerObjective as string) ?? null,
  };

  return { profile, gpaResult, progression, gaps, englishResult, qualifications, courses, timeline };
}

function pickHigherLevel(a: string | null, b: string): string {
  const order: Record<string, number> = { secondary: 1, foundation: 2, certificate: 2, diploma: 3, undergraduate: 4, bachelor: 4, "bachelor's": 4, postgraduate: 5, master: 6, "master's": 6, masters: 6, phd: 7, doctorate: 7 };
  const rank = (v: string | null) => { if (!v) return 0; const l = v.toLowerCase(); for (const [k, n] of Object.entries(order)) if (l.includes(k)) return n; return 0; };
  return rank(b) >= rank(a) ? b : (a ?? b);
}

export function processAssessment(assessmentId: string, userId: string) {
  const built = buildAcademicProfile(assessmentId);
  const profileRow = {
    id: id('prof'), assessment_id: assessmentId, highest_level: built.profile.highestLevel,
    grading_rule_id: built.profile.gradingRuleId, gpa: built.profile.gpa, gpa_scale_max: built.profile.gpaScaleMax,
    percentage: built.profile.percentage, english: JSON.stringify(built.profile.english),
    work_experience_months: built.profile.workExperienceMonths, qualifications: JSON.stringify(built.qualifications),
    courses: JSON.stringify(built.courses), verified: 0, updated_at: nowIso(),
  };
  run(`INSERT INTO academic_profiles (id, assessment_id, highest_level, grading_rule_id, gpa, gpa_scale_max, percentage, english, work_experience_months, qualifications, courses, verified, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(assessment_id) DO UPDATE SET highest_level=excluded.highest_level, grading_rule_id=excluded.grading_rule_id, gpa=excluded.gpa, gpa_scale_max=excluded.gpa_scale_max, percentage=excluded.percentage, english=excluded.english, work_experience_months=excluded.work_experience_months, qualifications=excluded.qualifications, courses=excluded.courses, updated_at=excluded.updated_at`,
    profileRow.id, profileRow.assessment_id, profileRow.highest_level, profileRow.grading_rule_id, profileRow.gpa, profileRow.gpa_scale_max, profileRow.percentage, profileRow.english, profileRow.work_experience_months, profileRow.qualifications, profileRow.courses, profileRow.verified, profileRow.updated_at);
  update('assessments', assessmentId, {
    academic_profile: JSON.stringify(built.profile), gpa_result: JSON.stringify(built.gpaResult),
    progression: JSON.stringify(built.progression), gaps: JSON.stringify(built.gaps),
    english_result: JSON.stringify(built.englishResult), stage: 'Assess and match', updated_at: nowIso(),
  });
  auditAssessment(assessmentId, userId, 'assessment_processed', { gradingRuleId: built.profile.gradingRuleId, gpa: built.profile.gpa });
  return built;
}

export function verifyProfile(assessmentId: string, userId: string) {
  update('assessments', assessmentId, { profile_verified: 1, updated_at: nowIso() });
  run('UPDATE academic_profiles SET verified = 1, updated_at = ? WHERE assessment_id = ?', nowIso(), assessmentId);
  auditAssessment(assessmentId, userId, 'profile_verified');
  return getAssessment(assessmentId);
}

export function getEnrichedPrograms(filters: { country?: string; level?: string; field?: string; universityId?: string } = {}): EnrichedProgram[] {
  const where = ['p.active = 1']; const params: unknown[] = [];
  if (filters.country) { where.push('p.country_code = ?'); params.push(filters.country); }
  if (filters.level) { where.push('p.study_level = ?'); params.push(filters.level); }
  if (filters.field) { where.push('lower(p.field_of_study) = lower(?)'); params.push(filters.field); }
  if (filters.universityId) { where.push('p.mis_university_id = ?'); params.push(filters.universityId); }
  const rows = all<Record<string, unknown>>(`SELECT p.*, r.requirements AS reqs, r.official_url AS req_url, r.verified_at AS req_verified FROM mis_program_cache p LEFT JOIN mis_requirement_cache r ON r.mis_program_id = p.mis_program_id WHERE ${where.join(' AND ')}`, ...params);
  return rows.map((r) => ({
    misUniversityId: String(r.mis_university_id), misProgramId: String(r.mis_program_id),
    universityName: String(r.university_name ?? 'Unknown university'), programName: String(r.name),
    countryCode: (r.country_code as string) ?? null, country: (r.country as string) ?? null,
    studyLevel: (r.study_level as string) ?? null, fieldOfStudy: (r.field_of_study as string) ?? null,
    tuitionFee: r.tuition_fee != null ? Number(r.tuition_fee) : null, tuitionCurrency: (r.tuition_currency as string) ?? null,
    tuitionPeriod: (r.tuition_fee_period as string) ?? null, partnershipStatus: null,
    requirements: r.reqs ? safeJson<Requirement[]>(r.reqs, []) : [],
    requirementVerifiedAt: (r.req_verified as string) ?? null, misSyncedAt: (r.synced_at as string) ?? null,
    officialUrl: (r.req_url as string) ?? (r.official_url as string) ?? null,
  }));
}

export function runProgramMatching(assessmentId: string, userId: string, options: { country?: string; level?: string; field?: string; universityId?: string; partnershipPolicy?: 'none' | 'prefer_partners'; maxResults?: number } = {}) {
  const assessment = getAssessment(assessmentId);
  if (!assessment) throw new Error('Assessment not found');
  const built = buildAcademicProfile(assessmentId);
  const programs = getEnrichedPrograms({ country: options.country, level: options.level, field: options.field, universityId: options.universityId });
  const matches = matchPrograms(built.profile, programs, undefined, { partnershipPolicy: options.partnershipPolicy, maxResults: options.maxResults ?? 50 });
  run('DELETE FROM program_matches WHERE assessment_id = ?', assessmentId);
  for (const m of matches) {
    insert('program_matches', { id: id('pm'), assessment_id: assessmentId, mis_program_id: m.misProgramId, mis_university_id: m.misUniversityId, eligibility: m.eligibility, preference_score: m.preferenceScore, match_data: JSON.stringify(m), explanation: m.explanation, created_at: nowIso() });
  }
  auditAssessment(assessmentId, userId, 'program_matching_run', { count: matches.length });
  return matches;
}

export function getProgramMatches(assessmentId: string): MatchResult[] {
  const rows = all<Record<string, unknown>>('SELECT * FROM program_matches WHERE assessment_id = ? ORDER BY preference_score DESC', assessmentId);
  return rows.map((r) => safeJson<MatchResult>(r.match_data, {} as MatchResult));
}

export function runScholarshipMatching(assessmentId: string, userId: string) {
  const built = buildAcademicProfile(assessmentId);
  const rows = all<Record<string, unknown>>('SELECT e.*, s.name, s.funder, s.country, s.study_level, s.english_requirement, s.official_url, s.mis_updated_at FROM scholarship_enrichments e JOIN mis_scholarship_cache s ON s.mis_scholarship_id = e.mis_scholarship_id');
  const scholarships = rows.map((r) => ({
    id: String(r.mis_scholarship_id), name: String(r.name), funder: (r.funder as string) ?? null,
    country: (r.country as string) ?? null, studyLevel: (r.study_level as string) ?? null,
    englishRequirement: (r.english_requirement as string) ?? null, officialUrl: (r.official_url as string) ?? null,
    requirements: safeJson<Requirement[]>(r.requirements, []), verifiedAt: (r.verified_at as string) ?? null,
  }));
  const matches = matchScholarships(built.profile, scholarships);
  run('DELETE FROM scholarship_matches WHERE assessment_id = ?', assessmentId);
  for (const m of matches) {
    insert('scholarship_matches', { id: id('sm'), assessment_id: assessmentId, mis_scholarship_id: m.id, eligibility: m.eligibility, match_data: JSON.stringify(m), created_at: nowIso() });
  }
  auditAssessment(assessmentId, userId, 'scholarship_matching_run', { count: matches.length });
  return matches;
}

export function getScholarshipMatches(assessmentId: string) {
  const rows = all<Record<string, unknown>>('SELECT * FROM scholarship_matches WHERE assessment_id = ?', assessmentId);
  return rows.map((r) => safeJson(r.match_data, {}));
}

export function approveAssessment(assessmentId: string, userId: string) {
  const assessment = getAssessment(assessmentId);
  if (!assessment) throw new Error('Assessment not found');
  if (!assessment.profileVerified) throw new Error('Academic profile must be verified before approval.');
  const matches = getProgramMatches(assessmentId);
  if (matches.some((m) => m.eligibility === 'manual_assessment_required' || m.eligibility === 'insufficient_information')) {
    // allowed but warn; approval still requires explicit reviewer action
  }
  update('assessments', assessmentId, { status: 'approved', approved_by: userId, approved_at: nowIso(), stage: 'Approve', updated_at: nowIso() });
  auditAssessment(assessmentId, userId, 'assessment_approved');
  return getAssessment(assessmentId);
}
