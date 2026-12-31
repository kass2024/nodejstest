import PDFDocument from 'pdfkit';
import { all, id, insert, nowIso, one, update } from '../db/index.js';
import { getAssessment, getProgramMatches, getScholarshipMatches, gradingRules } from './assessments.js';

export function buildReportSnapshot(assessmentId: string) {
  const assessment = getAssessment(assessmentId);
  if (!assessment) throw new Error('Assessment not found');
  const matches = getProgramMatches(assessmentId);
  const scholarships = getScholarshipMatches(assessmentId);
  const docs = all<Record<string, unknown>>('SELECT id, filename, document_type, status FROM documents WHERE assessment_id = ?', assessmentId);
  const rule = gradingRules().find((r) => r.id === (assessment.gpaResult as Record<string, unknown> | null)?.ruleId) ?? null;
  return {
    assessment, matches, scholarships, documents: docs, gradingRule: rule,
    generatedAt: nowIso(),
    disclaimer: 'This assessment is preliminary and is not an official admission decision, formal credential evaluation, scholarship award or immigration decision.',
  };
}

export function generateReport(assessmentId: string, userId: string) {
  const snapshot = buildReportSnapshot(assessmentId);
  const existing = one<{ version: number }>('SELECT MAX(version) AS version FROM assessment_reports WHERE assessment_id = ?', assessmentId);
  const version = (existing?.version ?? 0) + 1;
  const reportId = id('rep');
  insert('assessment_reports', { id: reportId, assessment_id: assessmentId, version, snapshot: JSON.stringify(snapshot), status: 'draft', generated_by: userId, created_at: nowIso() });
  update('assessments', assessmentId, { updated_at: nowIso() });
  return { id: reportId, assessmentId, version, status: 'draft', snapshot };
}

export function getLatestReport(assessmentId: string) {
  const row = one<Record<string, unknown>>('SELECT * FROM assessment_reports WHERE assessment_id = ? ORDER BY version DESC LIMIT 1', assessmentId);
  if (!row) return null;
  return { id: String(row.id), assessmentId: String(row.assessment_id), version: Number(row.version), status: String(row.status), snapshot: JSON.parse(String(row.snapshot)), generatedBy: row.generated_by, approvedBy: row.approved_by, approvedAt: row.approved_at, createdAt: row.created_at };
}

export function approveReport(assessmentId: string, userId: string) {
  const report = getLatestReport(assessmentId);
  if (!report) throw new Error('No report has been generated.');
  update('assessment_reports', report.id, { status: 'approved', approved_by: userId, approved_at: nowIso() });
  update('assessments', assessmentId, { status: 'approved', approved_by: userId, approved_at: nowIso(), updated_at: nowIso() });
  return getLatestReport(assessmentId);
}

export function renderReportPdf(assessmentId: string): Promise<Buffer> {
  const report = getLatestReport(assessmentId);
  if (!report) return Promise.reject(new Error('No report has been generated.'));
  const snap = report.snapshot as Record<string, any>;
  const a = snap.assessment;
  const doc = new PDFDocument({ size: 'A4', margins: { top: 60, bottom: 60, left: 56, right: 56 }, bufferPages: true });
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));

  doc.fontSize(22).fillColor('#10233F').text('PARROT AI', { align: 'left' });
  doc.moveDown(0.3).fontSize(10).fillColor('#4C5C70').text('Intelligent Academic Assessment. Global Education Opportunities.');
  doc.moveDown(2);
  doc.fontSize(26).fillColor('#10233F').text('Assessment report');
  doc.moveDown(0.5).fontSize(11).fillColor('#4C5C70');
  doc.text(`Assessment reference: ${a.reference}`);
  doc.text(`MIS student reference: ${(a.studentSnapshot?.reference_number ?? a.misStudentId)}`);
  doc.text(`Student: ${a.studentSnapshot?.full_name ?? 'Unknown'}`);
  doc.text(`Status: ${report.status === 'approved' ? 'Approved' : 'Draft, not approved'}`);
  doc.text(`Generated: ${new Date(String(report.createdAt)).toLocaleString()}`);
  doc.moveDown(1);
  doc.fontSize(12).fillColor('#B3261E').text(report.status === 'approved' ? 'Approved by an authorised reviewer.' : 'Draft, not approved');
  doc.moveDown(1.5);

  const section = (title: string, body: string) => {
    doc.fontSize(14).fillColor('#10233F').text(title);
    doc.moveDown(0.3).fontSize(10).fillColor('#4C5C70').text(body || 'Not available (missing).');
    doc.moveDown(1);
  };

  section('Executive summary', a.summary || 'Summary not yet written.');
  section('Academic profile', `Highest qualification level: ${a.academicProfile?.highestLevel ?? 'Missing'}\nGPA: ${a.academicProfile?.gpa ?? 'Missing'}${a.academicProfile?.gpaScaleMax ? ' / ' + a.academicProfile.gpaScaleMax : ''}\nPercentage: ${a.academicProfile?.percentage ?? 'Missing'}\nEnglish: ${a.academicProfile?.english?.testType ?? 'Missing'} ${a.academicProfile?.english?.overall ?? ''}`);
  section('GPA calculation', a.gpaResult ? `${a.gpaResult.method ?? 'No approved rule'}\nWeighted average: ${a.gpaResult.weightedAverage ?? 'Missing'}\nRule: ${a.gpaResult.ruleId ?? 'None'} version ${a.gpaResult.ruleVersion ?? '-'}\nCourses used: ${a.gpaResult.coursesUsed ?? 0}, excluded: ${a.gpaResult.coursesExcluded ?? 0}${a.gpaResult.requiresManualReview ? '\nManual review required: ' + (a.gpaResult.reason ?? '') : ''}` : 'Not calculated.');
  section('Progression', a.progression ? `${a.progression.pathways?.join('; ') || 'None'}\n${a.progression.notes?.join(' ') || ''}` : 'Missing');
  section('Study gaps', Array.isArray(a.gaps) && a.gaps.length ? a.gaps.map((g: any) => `${g.start} to ${g.end} (${g.months} months) — ${g.classification}. ${g.note}`).join('\n') : 'No gaps of 3 months or more detected.');
  section('Recommended universities and programs', (snap.matches as any[]).slice(0, 15).map((m: any) => `${m.universityName} — ${m.programName} (${m.country ?? 'country missing'}) | Eligibility: ${m.eligibility} | Preference score: ${m.preferenceScore ?? 'not scored'} | MIS IDs: ${m.misUniversityId}/${m.misProgramId}`).join('\n') || 'No matches run.');
  section('Scholarships', (snap.scholarships as any[]).map((s: any) => `${s.name} — ${s.eligibility}`).join('\n') || 'No scholarship matches run.');
  section('Limitations', snap.disclaimer);
  section('Approval', report.status === 'approved' ? `Approved at ${report.approvedAt ?? 'unknown'}` : 'Not approved.');

  doc.fontSize(8).fillColor('#58636E').text(`Sources: MIS synchronization data and verified requirement records referenced above. Report version ${report.version}.`);
  doc.end();
  return done;
}
