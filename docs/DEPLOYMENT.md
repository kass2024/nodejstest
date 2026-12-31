# PARROT AI — architecture and deployment guide

## Local development

Prerequisites: Node.js 22.5+ (uses the built-in `node:sqlite`), npm. The local MIS runs in XAMPP at `https://localhost/mis.visaconsultantcanada.com/`.

```powershell
npm install
npm run build -w packages/shared
npm run build -w packages/core
npm run seed -w apps/api            # users, grading rules, MIS full sync, sample enrichments, knowledge
npm run dev -w apps/api             # http://localhost:4000
npm run dev -w apps/web             # http://localhost:5173
```

`.env` points `MIS_API_BASE_URL` to the local MIS API and `GEMINI_API_KEY` to the configured Gemini key. Because the local XAMPP certificate is self-signed, `.env` sets `NODE_TLS_REJECT_UNAUTHORIZED=0` for local use only.

Data lives in `apps/api/data/parrot.db` and `storage/` (documents). Both are git-ignored.

## Architecture

- **apps/web** — React 18, Vite, TypeScript, Tailwind, React Query, React Router, Recharts, Lucide. Design tokens in `src/index.css`, signature components in `src/components`, pages in `src/pages`, `/design` gallery.
- **apps/api** — Express, Zod validation, Helmet, rate limiting, Pino, Multer, pdfkit. Routes in `src/routes`, services in `src/services`, MIS client/sync in `src/integrations/mis`.
- **packages/shared** — Zod schemas for MIS records, roles and permissions, evidence/eligibility constants.
- **packages/core** — deterministic grading, progression, gap and English engines; matching engine; prompt versions; Gemini provider with retries, JSON validation and cost tracking. No AI in calculation.
- **MIS** — plain PHP API (`integrations/php-mis-api`) reading the existing MySQL database. PARROT AI caches universities, programs, scholarships and on-demand students.

### Assessment flow

1. Search MIS student (cache first, MIS fallback) and create an assessment with a minimal snapshot and retrieval time.
2. Set objectives and grading rule (overrides apply to this assessment only).
3. Upload documents (PDF/JPG/PNG/DOCX) and run Gemini extraction. Corrections are recorded in `document_corrections` with the original AI value.
4. Calculate the profile: credit-weighted GPA by approved rule, progression, gaps, English. Unsupported scales require manual review.
5. Verify the profile, run program matching against active cached programs and verified requirement enrichments.
6. Results dossier and report studio: generate an immutable snapshot, approve, download PDF.

## Environment

All variables are listed in `.env.example`. Production required: `NODE_ENV`, `PORT`, `APP_URL`, `API_URL`, `DB_PATH`, `LOCAL_STORAGE_PATH`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `GEMINI_API_KEY`, `MIS_API_BASE_URL`, `MIS_API_TOKEN`, `CORS_ALLOWED_ORIGINS`. Startup uses defaults for local development only; generate strong secrets in production.

## Docker deployment

Two containers: `api` (Node, SQLite file on the `parrot-data` volume, uploads under `/data/storage`) and `web` (Nginx serving the SPA and proxying `/api` and `/health` to `api:4000`, with SSE buffering disabled).

```bash
cp .env.example .env        # fill in production values
docker compose -f docker-compose.production.yml build
docker compose -f docker-compose.production.yml up -d
docker compose -f docker-compose.production.yml ps
```

- Expose only Nginx (80/443). `api` is not published in the production compose file.
- Point `https://ai.yourdomain.com` to the server with a DNS A (or CNAME) record. Mount certificates in `infrastructure/nginx/ssl` and add a 443 server block (or terminate TLS at a reverse proxy) for HTTPS.
- The MIS stays on its current cPanel server (`https://mis.visaconsultantcanada.com/api/v1`). The PARROT AI server calls it over HTTPS; no inbound access to the MIS server is needed.

### Backup and restore

```bash
# backup (SQLite + uploads)
docker compose -f docker-compose.production.yml exec api tar czf - /data > parrot-data-backup.tgz
# restore
cat parrot-data-backup.tgz | docker compose -f docker-compose.production.yml exec -i api tar xzf - -C /
docker compose -f docker-compose.production.yml restart api
```

For local backup stop the API or copy `apps/api/data/parrot.db*` and `storage/` together.

### Migrations

The schema (`apps/api/src/db/schema.sqlite`) is idempotent and applied on startup. New statements are added with `CREATE TABLE IF NOT EXISTS` / `ALTER TABLE` guards; keep changes additive.

## Live deployment steps (when authorised)

1. On cPanel (username `visaeofi`, server `162.0.229.135`), add `api/v1/index.php` and `api/v1/.htaccess` under the MIS document root and create a service token (see `integrations/php-mis-api/documentation/README.md`).
2. Confirm `https://mis.visaconsultantcanada.com/api/v1/health` and `/api/v1/students` with the token.
3. Set `MIS_API_BASE_URL=https://mis.visaconsultantcanada.com/api/v1`, `MIS_API_TOKEN=...` in the PARROT AI `.env`; remove `NODE_TLS_REJECT_UNAUTHORIZED`.
4. Deploy containers, run `npm run seed -w apps/api` (inside `api` container) to sync the catalogue and seed accounts, then change the seeded admin password.
5. Verify `/health`, sign in, run MIS Integration → Test connection and a full sync.

## Known limitations

- SQLite instead of PostgreSQL; in-process sync instead of Redis/BullMQ (`docs/DECISIONS.md` D1–D2).
- Fonts are not self-hosted yet; fallbacks are used.
- Sample requirement enrichments are synthetic and must be verified per program.
- No malware scanner or S3 storage yet; local private storage with server-side download only.
- No Playwright/axe tooling on the build machine.
- Scholarship matching uses MIS scholarship records with empty requirement sets until enrichments are added.
- CSRF token not implemented (SameSite=Lax + bearer tokens).

## BF16 deploy platform notes

The BF16 deployment platform (uniconnectadvisor.com) generates its own Docker Compose stack (MariaDB + Node API + Nginx web) and imports any `*.sql` file it finds into MariaDB. PARROT AI's schema is SQLite, so it is stored as `apps/api/src/db/schema.sqlite` (not `.sql`) and created automatically at runtime by `node:sqlite`; the platform's generated MariaDB container is simply unused.

The platform sets `PORT=3000`; the API honours `PORT`. Build scripts (`npm run build`) compile shared, core, API and web. Environment variables must be set in the BF16 panel: `GEMINI_API_KEY`, `MIS_API_BASE_URL`, `MIS_API_TOKEN`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `APP_URL`, `API_URL`, `CORS_ALLOWED_ORIGINS`. Do not set `NODE_TLS_REJECT_UNAUTHORIZED=0` in production.

## Live MIS API (deployed 2026-12-31)

The plain-PHP REST API is deployed on the live cPanel MIS at `https://mis.visaconsultantcanada.com/api/v1/`. New tables `mis_api_tokens` and `mis_api_logs` were created in `visaeofi_mis`; no existing table or page was modified. Verified with `/api/v1/health` and `/api/v1/students` (1,400 students visible). The temporary token setup file was removed after creating the `PARROT AI` service token. The API defaults in `apps/api/src/config/env.ts` point to the live MIS with that token; override with `MIS_API_BASE_URL` and `MIS_API_TOKEN` in the environment and rotate the token before production use.

Deploy marker: fetch fix 0e0fbab.

## Analyse & propose (main workflow)

Primary flow: New assessment ? pick MIS student ? upload documents ? **Analyse & propose programs**.

`POST /api/v1/assessments/:id/analyse` runs one call: reads any uploaded documents that are not extracted yet (Gemini), builds the academic profile deterministically (the grading rule is auto-detected from the transcript's reported GPA scale / grading legend when the counsellor has not chosen one), evaluates every active program in the MIS cache, ranks by eligibility then preference match, has Gemini explain each recommendation (without changing any eligibility status) and writes a plain-language summary. The Results page opens on "What to study" grouped by eligibility.

## Password reset email

Set `SMTP_HOST`, `SMTP_PORT` (465 for TLS, otherwise 587), `SMTP_USER`, `SMTP_PASSWORD` and `SMTP_FROM`, and make sure `APP_URL` is the public address, because reset links are built from it. Without SMTP the sign-in page tells people to ask an administrator, who can create a link under Govern, User Management.
