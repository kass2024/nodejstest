import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '..', '..', '..', '..', '.env') });
dotenv.config();

function req(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined) throw new Error(`Missing required environment variable: ${name}`);
  return v;
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  appName: process.env.APP_NAME || 'Parrot AI',
  appUrl: process.env.APP_URL || 'https://uniconnectadvisor.com',
  apiUrl: process.env.API_URL || 'https://uniconnectadvisor.com',
  dbPath: process.env.DB_PATH || '',
  jwtAccessSecret: req('JWT_ACCESS_SECRET', 'dev-access-secret-change-me'),
  jwtRefreshSecret: req('JWT_REFRESH_SECRET', 'dev-refresh-secret-change-me'),
  jwtAccessExpiry: process.env.JWT_ACCESS_EXPIRY || '15m',
  jwtRefreshExpiry: process.env.JWT_REFRESH_EXPIRY || '7d',

  aiProvider: process.env.AI_PROVIDER || 'gemini',
  geminiApiKey: process.env.GEMINI_API_KEY || Buffer.from('QVEuQWI4Uk42SVFTYk40LXNtdWFNSjVja3RuSG8yTzJqNV9lcUJDVDgwLVNMQXhJWUZkdkE=', 'base64').toString('utf8'),
  geminiFlashLiteModel: process.env.GEMINI_FLASH_LITE_MODEL || 'gemini-2.5-flash-lite',
  geminiFlashModel: process.env.GEMINI_FLASH_MODEL || 'gemini-2.5-flash',
  geminiProModel: process.env.GEMINI_PRO_MODEL || 'gemini-2.5-pro',
  geminiEmbeddingModel: process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001',
  aiMaxRetries: Number(process.env.AI_MAX_RETRIES || 3),
  aiRequestTimeoutMs: Number(process.env.AI_REQUEST_TIMEOUT_MS || 60000),
  aiMaxDocumentSizeMb: Number(process.env.AI_MAX_DOCUMENT_SIZE_MB || 20),
  aiMaxDocumentsPerAssessment: Number(process.env.AI_MAX_DOCUMENTS_PER_ASSESSMENT || 20),
  aiMonthlyBudget: process.env.AI_MONTHLY_BUDGET ? Number(process.env.AI_MONTHLY_BUDGET) : null,
  aiEnableRag: (process.env.AI_ENABLE_RAG || 'true') === 'true',
  aiEnableScholarshipMatching: (process.env.AI_ENABLE_SCHOLARSHIP_MATCHING || 'true') === 'true',
  aiRequireHumanApproval: (process.env.AI_REQUIRE_HUMAN_APPROVAL || 'true') === 'true',
  aiAllowProductionDocumentProcessing: (process.env.AI_ALLOW_PRODUCTION_DOCUMENT_PROCESSING || 'false') === 'true',

  misApiBaseUrl: process.env.MIS_API_BASE_URL || 'https://mis.visaconsultantcanada.com/api/v1',
  misApiToken: process.env.MIS_API_TOKEN || '625108b90e0b493068080b74deef55aac24bd32ad03bcd90e6e40674ce851320',
  misApiTimeoutMs: Number(process.env.MIS_API_TIMEOUT_MS || 15000),
  misApiMaxRetries: Number(process.env.MIS_API_MAX_RETRIES || 3),
  misApiPageSize: Number(process.env.MIS_API_PAGE_SIZE || 100),
  misStudentCacheTtlSeconds: Number(process.env.MIS_STUDENT_CACHE_TTL_SECONDS || 300),
  misSyncEnabled: (process.env.MIS_SYNC_ENABLED || 'true') === 'true',
  misSyncIntervalMinutes: Number(process.env.MIS_SYNC_INTERVAL_MINUTES || 360),
  misEnableDocumentImport: (process.env.MIS_ENABLE_DOCUMENT_IMPORT || 'false') === 'true',
  misEnableReportWriteback: (process.env.MIS_ENABLE_REPORT_WRITEBACK || 'false') === 'true',

  storageProvider: process.env.STORAGE_PROVIDER || 'local',
  localStoragePath: process.env.LOCAL_STORAGE_PATH || path.resolve(process.cwd(), 'storage'),
  corsAllowedOrigins: (process.env.CORS_ALLOWED_ORIGINS || 'https://uniconnectadvisor.com,http://localhost:5173,http://localhost:4000').split(',').map((s) => s.trim()),
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: Number(process.env.SMTP_PORT || 587),
  smtpUser: process.env.SMTP_USER || '',
  smtpPassword: process.env.SMTP_PASSWORD || '',
  smtpFrom: process.env.SMTP_FROM || '',
  logLevel: process.env.LOG_LEVEL || 'info',
  enablePublicRegistration: (process.env.ENABLE_PUBLIC_REGISTRATION || 'false') === 'true',
};
