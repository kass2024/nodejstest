import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { z } from 'zod';
import { env } from '../config/env.js';
import { all, id, insert, nowIso, one, run, update } from '../db/index.js';
import { getAiProvider, logUsage } from './ai.js';
import { PROMPTS } from '@parrot/core';

const num = z.preprocess((v) => {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'string') {
    const n = Number(v.replace(/[^0-9.\-]/g, ''));
    return isNaN(n) ? null : n;
  }
  return v;
}, z.number().nullable()).optional();
const arr = <T extends z.ZodTypeAny>(item: T) => z.preprocess((v) => (Array.isArray(v) ? v : []), z.array(item));
const obj = <T extends z.ZodTypeAny>(item: T) => z.preprocess((v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}), item);

export const extractionSchema = z.object({
  document_type: z.string().nullable().optional(),
  confidence: num,
  language: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  institution: obj(z.object({
    name: z.string().nullable().optional(),
    country: z.string().nullable().optional(),
    location: z.string().nullable().optional(),
  })).optional(),
  qualification: obj(z.object({
    title: z.string().nullable().optional(),
    level: z.string().nullable().optional(),
    field: z.string().nullable().optional(),
    specialization: z.string().nullable().optional(),
    enrollment_date: z.string().nullable().optional(),
    completion_date: z.string().nullable().optional(),
    graduation_date: z.string().nullable().optional(),
    duration: z.string().nullable().optional(),
    original_language: z.string().nullable().optional(),
  })).optional(),
  courses: arr(z.object({
    code: z.string().nullable().optional(),
    title: z.string().nullable().optional(),
    year: z.string().nullable().optional(),
    semester: z.string().nullable().optional(),
    credits: num,
    credit_system: z.string().nullable().optional(),
    mark: num,
    letter_grade: z.string().nullable().optional(),
    grade_points: num,
    passed: z.boolean().nullable().optional(),
    repeated: z.boolean().nullable().optional(),
    source_page: num,
    confidence: num,
  })),
  reported_gpa: num,
  reported_gpa_scale: num,
  grading_legend: z.string().nullable().optional(),
  test_type: z.string().nullable().optional(),
  overall_score: num,
  components: obj(z.record(z.string(), z.union([z.number(), z.string()]).transform((v) => Number(v)))).nullable().optional(),
  test_date: z.string().nullable().optional(),
  expiry_date: z.string().nullable().optional(),
  employment: arr(z.object({
    employer: z.string().nullable().optional(),
    role: z.string().nullable().optional(),
    start_date: z.string().nullable().optional(),
    end_date: z.string().nullable().optional(),
    months: num,
    source_page: num,
  })),
  education: arr(z.object({
    institution: z.string().nullable().optional(),
    qualification: z.string().nullable().optional(),
    start_date: z.string().nullable().optional(),
    end_date: z.string().nullable().optional(),
    source_page: num,
  })),
  missing_fields: arr(z.string()),
  conflicts: arr(z.string()),
});
export type Extraction = z.infer<typeof extractionSchema>;

const DOC_TYPES = ['transcript', 'certificate', 'language_certificate', 'cv', 'other'];

export function detectTypeFromFilename(filename: string): string {
  const f = filename.toLowerCase();
  if (/ielts|toefl|pte|duolingo|english/.test(f)) return 'language_certificate';
  if (/cv|resume/.test(f)) return 'cv';
  if (/transcript|result|grades/.test(f)) return 'transcript';
  return 'certificate';
}

export function createDocument(input: { assessmentId: string; filename: string; mimeType: string; buffer: Buffer; uploadedBy: string }) {
  const sha256 = crypto.createHash('sha256').update(input.buffer).digest('hex');
  const docId = id('doc');
  const dir = path.join(env.localStoragePath, 'documents', input.assessmentId);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const storagePath = path.join(dir, `${docId}_${input.filename.replace(/[^a-zA-Z0-9._-]/g, '_')}`);
  fs.writeFileSync(storagePath, input.buffer);
  const detected = detectTypeFromFilename(input.filename);
  insert('documents', {
    id: docId, assessment_id: input.assessmentId, filename: input.filename, mime_type: input.mimeType,
    size_bytes: input.buffer.length, sha256, storage_path: storagePath, document_type: detected, detected_type: detected,
    status: 'uploaded', uploaded_by: input.uploadedBy, created_at: nowIso(), updated_at: nowIso(),
  });
  return getDocument(docId);
}

export function getDocument(docId: string) {
  return one<Record<string, unknown>>('SELECT * FROM documents WHERE id = ?', docId);
}

export function listDocuments(assessmentId: string) {
  return all<Record<string, unknown>>('SELECT * FROM documents WHERE assessment_id = ? ORDER BY created_at', assessmentId);
}

export function listExtractions(documentId: string) {
  return all<Record<string, unknown>>('SELECT * FROM document_extractions WHERE document_id = ? ORDER BY created_at DESC', documentId);
}

export function listCorrections(documentId: string) {
  return all<Record<string, unknown>>('SELECT * FROM document_corrections WHERE document_id = ? ORDER BY id DESC', documentId);
}

export async function processDocument(docId: string, assessmentId: string, forceType?: string): Promise<{ extraction: Extraction; extractionId: string }> {
  const doc = getDocument(docId);
  if (!doc) throw new Error('Document not found');
  update('documents', docId, { status: 'processing', processing_stage: 'scanned', updated_at: nowIso() });
  try {
    const buffer = fs.readFileSync(String(doc.storage_path));
    const mime = String(doc.mime_type || 'application/pdf');
    const type = forceType || String(doc.detected_type || 'certificate');
    const promptDef = type === 'transcript' ? PROMPTS.transcriptExtraction
      : type === 'language_certificate' ? PROMPTS.languageCertificateExtraction
      : type === 'cv' ? PROMPTS.cvExtraction
      : PROMPTS.certificateExtraction;
    update('documents', docId, { processing_stage: 'classified', updated_at: nowIso() });
    const provider = getAiProvider();
    const tier = type === 'transcript' ? 'flash' : 'flash_lite';
    const files = (mime === 'application/pdf' || mime.startsWith('image/')) ? [{ mimeType: mime, dataBase64: buffer.toString('base64') }] : [];
    const prompt = files.length ? promptDef.build() : `${promptDef.build()}\n\nThe file could not be attached natively. Filename: ${doc.filename}. If content is unavailable, return nulls and list missing fields.`;
    const { data, usage } = await provider.generateJson({ task: `extract_${type}`, prompt, schema: extractionSchema, modelTier: tier, files, promptVersion: promptDef.version });
    logUsage(usage, assessmentId, docId);
    const extractionId = id('ext');
    insert('document_extractions', {
      id: extractionId, document_id: docId, extraction: JSON.stringify(data), model: usage.model,
      prompt_version: promptDef.version, confidence: data.confidence ?? null, created_at: nowIso(),
    });
    update('documents', docId, {
      status: 'ready_to_check', processing_stage: 'ready_to_check', document_type: data.document_type ?? type,
      detected_type: data.document_type ?? type, error: null, updated_at: nowIso(),
    });
    return { extraction: data, extractionId };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    update('documents', docId, { status: 'failed', error: message, updated_at: nowIso() });
    throw err;
  }
}

export function saveCorrection(documentId: string, fieldPath: string, correctedValue: unknown, userId: string) {
  const latest = one<Record<string, unknown>>('SELECT * FROM document_extractions WHERE document_id = ? ORDER BY created_at DESC LIMIT 1', documentId);
  let originalValue: unknown = null;
  if (latest) {
    const ext = JSON.parse(String(latest.extraction)) as Record<string, unknown>;
    originalValue = fieldPath.split('.').reduce<unknown>((acc, key) => (acc && typeof acc === 'object' ? (acc as Record<string, unknown>)[key] : undefined), ext) ?? null;
  }
  insert('document_corrections', { document_id: documentId, extraction_id: latest ? String(latest.id) : null, field_path: fieldPath, original_value: JSON.stringify(originalValue), corrected_value: JSON.stringify(correctedValue), corrected_by: userId, created_at: nowIso() });
  if (latest) {
    const ext = JSON.parse(String(latest.extraction)) as Record<string, unknown>;
    const keys = fieldPath.split('.');
    let target: Record<string, unknown> = ext;
    for (let i = 0; i < keys.length - 1; i++) {
      if (!target[keys[i]] || typeof target[keys[i]] !== 'object') target[keys[i]] = {};
      target = target[keys[i]] as Record<string, unknown>;
    }
    target[keys[keys.length - 1]] = correctedValue;
    update('document_extractions', String(latest.id), { extraction: JSON.stringify(ext) }, 'id');
  }
  update('documents', documentId, { updated_at: nowIso() });
  return listCorrections(documentId);
}
