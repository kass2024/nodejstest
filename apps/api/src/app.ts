import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { authRouter, usersRouter } from './routes/auth.js';
import { misRouter, misAdminRouter, initMisConnection } from './routes/mis.js';
import { documentsRouter } from './routes/documents.js';
import { assessmentsRouter } from './routes/assessments.js';
import { adminRouter, knowledgeRouter, eventsRouter } from './routes/admin.js';
import { id } from './db/index.js';

export function createApp() {
  initMisConnection();
  const app = express();
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cors({ origin: env.corsAllowedOrigins, credentials: true }));
  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));
  app.use(pinoHttp({ level: env.logLevel, redact: ['req.headers.authorization', 'req.headers.cookie'] }));
  app.use(rateLimit({ windowMs: 60_000, limit: 600, standardHeaders: true, legacyHeaders: false }));

  app.get('/health', (_req, res) => res.json({ success: true, data: { ok: true, uptime: process.uptime(), time: new Date().toISOString() } }));
  app.get('/ready', (_req, res) => res.json({ success: true, data: { ready: true } }));

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/admin/users', usersRouter);
  app.use('/api/v1/mis', misRouter);
  app.use('/api/v1/admin/mis', misAdminRouter);
  app.use('/api/v1/documents', documentsRouter);
  app.use('/api/v1/assessments', assessmentsRouter);
  app.use('/api/v1/admin', adminRouter);
  app.use('/api/v1/knowledge', knowledgeRouter);
  app.use('/api/v1/events', eventsRouter);

  app.use('/api/v1', (_req, res) => {
    res.status(404).json({ success: false, error: { code: 'RESOURCE_NOT_FOUND', message: 'Endpoint not found.', request_id: id('req') } });
  });

  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: env.nodeEnv === 'production' ? 'An unexpected error occurred.' : err.message, request_id: id('req') } });
  });

  return app;
}
