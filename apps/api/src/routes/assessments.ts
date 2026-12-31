import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requirePermission, audit, type AuthedRequest } from '../services/auth.js';
import { analyseAndPropose, approveAssessment, auditAssessment, createAssessment, getAssessment, getProgramMatches, getScholarshipMatches, listAssessments, processAssessment, runProgramMatching, runScholarshipMatching, updateAssessment, verifyProfile } from '../services/assessments.js';
import { getLatestReport, generateReport, approveReport, renderReportPdf } from '../services/reports.js';
import { id } from '../db/index.js';

export const assessmentsRouter = Router();

assessmentsRouter.post('/', authenticate, requirePermission('assessments:write'), (req: AuthedRequest, res) => {
  const schema = z.object({ misStudentId: z.string().min(1), snapshot: z.unknown().optional() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.message, request_id: id('req') } }); return; }
  const assessment = createAssessment(req.user!.id, parsed.data.misStudentId, parsed.data.snapshot as never);
  audit(req.user!, 'assessment_created', 'assessment', assessment?.id);
  res.status(201).json({ success: true, data: assessment });
});

assessmentsRouter.get('/', authenticate, requirePermission('assessments:read'), (req: AuthedRequest, res) => {
  const status = req.query.status ? String(req.query.status) : undefined;
  const owner = req.query.mine === 'true' ? req.user!.id : undefined;
  res.json({ success: true, data: listAssessments({ status, ownerId: owner }) });
});

assessmentsRouter.get('/:id', authenticate, requirePermission('assessments:read'), (req, res) => {
  const a = getAssessment(String(req.params.id));
  if (!a) { res.status(404).json({ success: false, error: { code: 'RESOURCE_NOT_FOUND', message: 'Assessment not found.', request_id: id('req') } }); return; }
  res.json({ success: true, data: a });
});

assessmentsRouter.patch('/:id', authenticate, requirePermission('assessments:write'), (req: AuthedRequest, res) => {
  const a = updateAssessment(String(req.params.id), req.user!.id, req.body ?? {});
  if (!a) { res.status(404).json({ success: false, error: { code: 'RESOURCE_NOT_FOUND', message: 'Assessment not found.', request_id: id('req') } }); return; }
  res.json({ success: true, data: a });
});

assessmentsRouter.post('/:id/process', authenticate, requirePermission('assessments:write'), (req: AuthedRequest, res) => {
  try {
    const built = processAssessment(String(req.params.id), req.user!.id);
    res.json({ success: true, data: built });
  } catch (err) {
    res.status(400).json({ success: false, error: { code: 'PROCESS_FAILED', message: err instanceof Error ? err.message : 'Processing failed.', request_id: id('req') } });
  }
});

assessmentsRouter.post('/:id/analyse', authenticate, requirePermission('assessments:write'), async (req: AuthedRequest, res) => {
  try {
    const result = await analyseAndPropose(String(req.params.id), req.user!.id);
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(400).json({ success: false, error: { code: 'ANALYSE_FAILED', message: err instanceof Error ? err.message : 'Analysis failed.', request_id: id('req') } });
  }
});

assessmentsRouter.post('/:id/verify', authenticate, requirePermission('assessments:write'), (req: AuthedRequest, res) => {
  try { res.json({ success: true, data: verifyProfile(String(req.params.id), req.user!.id) }); }
  catch (err) { res.status(400).json({ success: false, error: { code: 'VERIFY_FAILED', message: err instanceof Error ? err.message : 'Verification failed.', request_id: id('req') } }); }
});

assessmentsRouter.post('/:id/review', authenticate, requirePermission('assessments:write'), (req: AuthedRequest, res) => {
  const a = updateAssessment(String(req.params.id), req.user!.id, { status: 'in_review', comments: req.body?.comments });
  auditAssessment(String(req.params.id), req.user!.id, 'assessment_reviewed', { comments: req.body?.comments });
  res.json({ success: true, data: a });
});

assessmentsRouter.post('/:id/approve', authenticate, requirePermission('assessments:approve'), (req: AuthedRequest, res) => {
  try {
    const a = approveAssessment(String(req.params.id), req.user!.id);
    audit(req.user!, 'assessment_approved', 'assessment', String(req.params.id));
    res.json({ success: true, data: a });
  } catch (err) {
    res.status(400).json({ success: false, error: { code: 'APPROVAL_BLOCKED', message: err instanceof Error ? err.message : 'Approval failed.', request_id: id('req') } });
  }
});

assessmentsRouter.get('/:id/status', authenticate, requirePermission('assessments:read'), (req, res) => {
  const a = getAssessment(String(req.params.id));
  if (!a) { res.status(404).json({ success: false, error: { code: 'RESOURCE_NOT_FOUND', message: 'Assessment not found.', request_id: id('req') } }); return; }
  res.json({ success: true, data: { id: a.id, status: a.status, stage: a.stage, profileVerified: a.profileVerified } });
});

assessmentsRouter.post('/:id/match-programs', authenticate, requirePermission('matching:run'), (req: AuthedRequest, res) => {
  try {
    const matches = runProgramMatching(String(req.params.id), req.user!.id, req.body ?? {});
    res.json({ success: true, data: matches });
  } catch (err) {
    res.status(400).json({ success: false, error: { code: 'MATCHING_FAILED', message: err instanceof Error ? err.message : 'Matching failed.', request_id: id('req') } });
  }
});

assessmentsRouter.get('/:id/program-matches', authenticate, requirePermission('assessments:read'), (req, res) => {
  res.json({ success: true, data: getProgramMatches(String(req.params.id)) });
});

assessmentsRouter.post('/:id/match-scholarships', authenticate, requirePermission('matching:run'), (req: AuthedRequest, res) => {
  try { res.json({ success: true, data: runScholarshipMatching(String(req.params.id), req.user!.id) }); }
  catch (err) { res.status(400).json({ success: false, error: { code: 'MATCHING_FAILED', message: err instanceof Error ? err.message : 'Scholarship matching failed.', request_id: id('req') } }); }
});

assessmentsRouter.get('/:id/scholarship-matches', authenticate, requirePermission('assessments:read'), (req, res) => {
  res.json({ success: true, data: getScholarshipMatches(String(req.params.id)) });
});

assessmentsRouter.post('/:id/generate-report', authenticate, requirePermission('reports:generate'), (req: AuthedRequest, res) => {
  try { res.json({ success: true, data: generateReport(String(req.params.id), req.user!.id) }); }
  catch (err) { res.status(400).json({ success: false, error: { code: 'REPORT_FAILED', message: err instanceof Error ? err.message : 'Report generation failed.', request_id: id('req') } }); }
});

assessmentsRouter.get('/:id/report', authenticate, requirePermission('reports:read'), (req, res) => {
  const report = getLatestReport(String(req.params.id));
  if (!report) { res.status(404).json({ success: false, error: { code: 'RESOURCE_NOT_FOUND', message: 'No report generated yet.', request_id: id('req') } }); return; }
  res.json({ success: true, data: report });
});

assessmentsRouter.get('/:id/report/pdf', authenticate, requirePermission('reports:read'), async (req, res) => {
  try {
    const buffer = await renderReportPdf(String(req.params.id));
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="parrot-report-${String(req.params.id)}.pdf"`);
    res.send(buffer);
  } catch (err) {
    res.status(404).json({ success: false, error: { code: 'REPORT_NOT_FOUND', message: err instanceof Error ? err.message : 'Report not found.', request_id: id('req') } });
  }
});

assessmentsRouter.post('/:id/report/approve', authenticate, requirePermission('reports:approve'), (req: AuthedRequest, res) => {
  try {
    const report = approveReport(String(req.params.id), req.user!.id);
    audit(req.user!, 'report_approved', 'assessment', String(req.params.id));
    res.json({ success: true, data: report });
  } catch (err) {
    res.status(400).json({ success: false, error: { code: 'APPROVAL_FAILED', message: err instanceof Error ? err.message : 'Approval failed.', request_id: id('req') } });
  }
});
