import { Router } from 'express';
import multer from 'multer';
import fs from 'node:fs';
import { z } from 'zod';
import { authenticate, requirePermission, audit, type AuthedRequest } from '../services/auth.js';
import { createDocument, getDocument, listCorrections, listDocuments, listExtractions, processDocument, saveCorrection } from '../services/documents.js';
import { env } from '../config/env.js';
import { id, run } from '../db/index.js';

export const documentsRouter = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: env.aiMaxDocumentSizeMb * 1024 * 1024 } });

const ALLOWED_MIME = new Set(['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']);

documentsRouter.post('/upload', authenticate, requirePermission('documents:write'), upload.single('file'), async (req: AuthedRequest, res) => {
  const assessmentId = String(req.body?.assessmentId ?? '');
  const file = req.file;
  if (!assessmentId || !file) { res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'assessmentId and a file are required.', request_id: id('req') } }); return; }
  if (!ALLOWED_MIME.has(file.mimetype)) { res.status(400).json({ success: false, error: { code: 'UNSUPPORTED_FILE', message: 'Only PDF, JPG, PNG and DOCX files are accepted.', request_id: id('req') } }); return; }
  const doc = createDocument({ assessmentId, filename: file.originalname, mimeType: file.mimetype, buffer: file.buffer, uploadedBy: req.user!.id });
  audit(req.user!, 'document_uploaded', 'document', String(doc?.id), { assessmentId, filename: file.originalname });
  res.status(201).json({ success: true, data: doc });
});

documentsRouter.post('/import-from-mis', authenticate, requirePermission('documents:write'), (_req, res) => {
  res.json({ success: true, data: [], meta: { note: 'MIS document import is not enabled for this connection.' } });
});

documentsRouter.get('/:id', authenticate, requirePermission('documents:read'), (req, res) => {
  const doc = getDocument(String(req.params.id));
  if (!doc) { res.status(404).json({ success: false, error: { code: 'RESOURCE_NOT_FOUND', message: 'Document not found.', request_id: id('req') } }); return; }
  res.json({ success: true, data: { ...doc, extractions: listExtractions(String(req.params.id)), corrections: listCorrections(String(req.params.id)) } });
});

documentsRouter.get('/:id/status', authenticate, requirePermission('documents:read'), (req, res) => {
  const doc = getDocument(String(req.params.id));
  if (!doc) { res.status(404).json({ success: false, error: { code: 'RESOURCE_NOT_FOUND', message: 'Document not found.', request_id: id('req') } }); return; }
  res.json({ success: true, data: { id: doc.id, status: doc.status, processing_stage: doc.processing_stage, error: doc.error } });
});

documentsRouter.post('/:id/process', authenticate, requirePermission('documents:write'), async (req: AuthedRequest, res) => {
  const doc = getDocument(String(req.params.id));
  if (!doc) { res.status(404).json({ success: false, error: { code: 'RESOURCE_NOT_FOUND', message: 'Document not found.', request_id: id('req') } }); return; }
  try {
    const result = await processDocument(String(req.params.id), String(doc.assessment_id), req.body?.documentType);
    audit(req.user!, 'document_processed', 'document', String(req.params.id), { extractionId: result.extractionId });
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(502).json({ success: false, error: { code: 'AI_PROCESSING_FAILED', message: err instanceof Error ? err.message : 'Processing failed.', request_id: id('req') } });
  }
});

documentsRouter.patch('/:id/extraction', authenticate, requirePermission('documents:write'), (req: AuthedRequest, res) => {
  const schema = z.object({ fieldPath: z.string().min(1), correctedValue: z.unknown() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.message, request_id: id('req') } }); return; }
  const corrections = saveCorrection(String(req.params.id), parsed.data.fieldPath, parsed.data.correctedValue, req.user!.id);
  audit(req.user!, 'document_field_corrected', 'document', String(req.params.id), { fieldPath: parsed.data.fieldPath });
  res.json({ success: true, data: { corrections } });
});

documentsRouter.post('/:id/verify', authenticate, requirePermission('documents:write'), (req: AuthedRequest, res) => {
  const doc = getDocument(String(req.params.id));
  if (!doc) { res.status(404).json({ success: false, error: { code: 'RESOURCE_NOT_FOUND', message: 'Document not found.', request_id: id('req') } }); return; }
  audit(req.user!, 'document_verified', 'document', String(req.params.id));
  res.json({ success: true, data: { id: doc.id, status: 'verified' } });
});

documentsRouter.delete('/:id', authenticate, requirePermission('documents:write'), (req: AuthedRequest, res) => {
  const doc = getDocument(String(req.params.id));
  if (!doc) { res.status(404).json({ success: false, error: { code: 'RESOURCE_NOT_FOUND', message: 'Document not found.', request_id: id('req') } }); return; }
  try { fs.unlinkSync(String(doc.storage_path)); } catch { /* ignore */ }
  run('DELETE FROM documents WHERE id = ?', String(req.params.id));
  audit(req.user!, 'document_deleted', 'document', String(req.params.id));
  res.json({ success: true, data: { ok: true } });
});

documentsRouter.get('/', authenticate, requirePermission('documents:read'), (req, res) => {
  const assessmentId = String(req.query.assessmentId ?? '');
  res.json({ success: true, data: assessmentId ? listDocuments(assessmentId) : [] });
});
