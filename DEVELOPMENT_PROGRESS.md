# PARROT AI — development progress

Last updated: 2026-12-31 (local machine, Node 26.15.1, npm 11.21.3, no Docker/PostgreSQL/Redis installed).

## Access confirmed

- Local MIS: `https://localhost/mis.visaconsultantcanada.com/` (XAMPP Apache 2.4, PHP 8.5, MariaDB 10.11). DB `visaeofi_mis` user `visaeofi_mis_user`.
- MIS data: 1,377 students (`student_applications`), 117 universities, 5,194 programs (4,318 active across destinations), 178 countries, 10 program levels, scholarships in `full_scholarships`.
- Gemini key reused from the MIS `.env` (`GEMINI_API_KEY` / `GOOGLE_AI_API_KEY`), model `gemini-2.5-flash`.
- No Docker desktop, PostgreSQL or Redis on the build machine. Dockerfiles and Compose files are written but not executed locally.
- Live cPanel (`visaeofi@162.0.229.135:21098`) not touched; deployment is documented and waits for authorisation.

## Phase status

| Phase | Status | Evidence |
|---|---|---|
| 1 Foundation | Done locally | Monorepo, SQLite schema, auth (login/refresh/logout/forgot/reset), roles + permissions, audit log, health |
| 2 Design system | Done locally | Tokens light/dark, density, restyled base components, 6 signature components, `/design` gallery, shell, screens. Screenshots/axe/Playwright not run (no browser tooling) |
| 3 MIS integration | Done locally | PHP REST API in local MIS, service token, mockless live client, student search, full/incremental sync, MIS Integration page, outage fallback to cache with stale flag |
| 4 Document intelligence | Done locally | Upload, type detection, Gemini multimodal extraction, JSON validation/coercion, corrections audit, verification workspace |
| 5 Academic assessment | Done locally | 10 approved grading rules, credit-weighted GPA, progression, gaps, English, manual review flags, reproducible inputs |
| 6 Matching | Done locally | Requirement enrichment layer, deterministic eligibility + preference breakdown, Flight Map + Requirement Ledger, scholarships, country comparison, knowledge base with optional embeddings |
| 7 Reports and approval | Done locally | Results dossier, report studio, immutable snapshots, approval, PDF download |
| 8 Production readiness | In progress | Dockerfiles, Compose dev + production, Nginx config, integration guide, OpenAPI, backup/restore docs; no Docker runtime test yet |

## End-to-end test actually run (2026-12-31)

Sequence executed against the built API (`apps/api/dist/index.js`) on port 4000 and the local MIS:

1. `POST /api/v1/auth/login` as `admin@parrot.ai` → access token returned.
2. `GET /api/v1/mis/students?search=methode` → MIS student `1507` (`SR-59`) returned.
3. `POST /api/v1/assessments` → assessment `PAI-2026-4699`.
4. `POST /api/v1/documents/upload` with `tests/fixtures/synthetic-transcript.pdf` → stored, detected `transcript`.
5. `POST /api/v1/documents/{id}/process` → Gemini extracted University of Rwanda, Bachelor of Science in Computer Science, 4 courses (78/65/85/72), reported GPA 3.4/4.0, grading legend, missing fields and empty conflicts.
6. Set grading rule `ca-4`, `POST /assessments/{id}/process` → GPA 3.45 / 4.0, 13 credits, weighted average 3.45, 4 courses used, `requiresManualReview=false`; progression Bachelor's → Master's possible.
7. `POST /assessments/{id}/verify` → profile verified.
8. `POST /assessments/{id}/match-programs` with `{"country":"CA"}` → 50 results: 7 `insufficient_information` (enriched, missing English score) and 43 `manual_assessment_required` (no verified requirements), correct ordering and missing-information lists.
9. `POST /assessments/{id}/generate-report` → version 1 snapshot; `POST .../report/approve` → approved; `GET .../report/pdf` → 4,155-byte valid PDF (`tests/fixtures/generated-report.pdf`).
10. Full MIS sync via `POST /api/v1/admin/mis/sync {"type":"full"}` → 117 universities, 5,194 programs in ~2s.

## Tests executed

| Command | Result |
|---|---|
| `npm run test -w packages/core` | 13 passed (grading, progression, gaps, English, matching, eligibility) |
| `npm run test -w apps/api` | 5 passed (health, auth guard, login, cached catalogue, analytics) |
| `npm run build -w apps/web` | passed, `index.js` 323.86 kB (96.81 kB gzip), CSS 13.68 kB |
| `npm run build -w packages/shared` / `packages/core` / `apps/api` | passed |

Not run: Playwright/axe/visual regression, Docker compose build (Docker not installed locally).

## Files created

- `package.json`, `.env`, `.env.example`, `AGENTS.md`, `README.md`, `.gitignore`, `.dockerignore`, `docker-compose.yml`, `docker-compose.production.yml`
- `packages/shared`: `src/index.ts`, `package.json`, `tsconfig.json`
- `packages/core`: `src/academic.ts`, `src/matching.ts`, `src/prompts.ts`, `src/gemini.ts`, `src/index.ts`, `src/core.test.ts`
- `apps/api`: `src/app.ts`, `src/index.ts`, `src/api.test.ts`, `src/config/env.ts`, `src/db/{index.ts,schema.sqlite,seed.ts}`, `src/integrations/mis/{mis-client.ts,mis-sync.service.ts}`, `src/services/{auth.ts,ai.ts,documents.ts,assessments.ts,reports.ts}`, `src/routes/{auth.ts,mis.ts,documents.ts,assessments.ts,admin.ts}`, `Dockerfile`, `scripts/copy-assets.mjs`
- `apps/web`: `index.html`, `vite.config.ts`, `tailwind.config.js`, `postcss.config.js`, `Dockerfile`, `src/main.tsx`, `src/index.css`, `src/app/App.tsx`, `src/lib/{api.ts,types.ts,auth.tsx}`, `src/components/{Plume.tsx,EvidenceThread.tsx,FlightMap.tsx,Timeline.tsx,RequirementLedger.tsx,GradeRibbon.tsx,ui.tsx}`, `src/pages/{Login,Desk,Students,Assessments,AssessmentWorkspace,Documents,Profiles,Matching,Scholarships,Countries,Explorer,Reports,Govern,Design}.tsx`
- `integrations/php-mis-api/reference-implementation/{index.php,.htaccess}` and `documentation/README.md`
- `infrastructure/nginx/nginx.conf`
- `docs/{MASTER_PROMPT.md,DECISIONS.md,DESIGN_SYSTEM.md,DEPLOYMENT.md,openapi.yaml}`
- `tests/fixtures/{synthetic-transcript.pdf,generated-report.pdf}`

## Files modified outside this repository

- `C:\xampp\htdocs\mis.visaconsultantcanada.com\api\v1\index.php` (new)
- `C:\xampp\htdocs\mis.visaconsultantcanada.com\api\v1\.htaccess` (new)
- Local MIS DB `visaeofi_mis`: new tables `mis_api_tokens`, `mis_api_logs` only. No existing table altered.

## Database changes (PARROT AI)

SQLite `apps/api/data/parrot.db`, schema in `apps/api/src/db/schema.sqlite`: organizations, users, refresh_tokens, audit_logs, mis_connections, mis_sync_jobs, mis_sync_logs, mis university/program/student/requirement/scholarship caches, grading_rules, assessments, assessment_audit_logs, documents, document_extractions, document_corrections, academic_profiles, program_matches, scholarship_matches, knowledge_sources, ai_usage_logs, assessment_reports, system_settings, scholarship_enrichments.

Seeded: 3 users, 10 grading rules, 7 settings, 10 sample requirement enrichments, 3 knowledge entries, MIS catalogue.

## Blockers / next steps

- Docker not installed locally → run `docker compose build` and the end-to-end smoke test on a machine with Docker before live deployment.
- Live cPanel MIS needs `api/v1` files and a new token (requires authorisation).
- Replace sample enrichments with verified official requirements.
- Add Playwright + axe + visual snapshots; self-host fonts; add CSRF token; add malware scan/S3 for production.
- PostgreSQL/pgvector/Redis/BullMQ migration path documented in `docs/DECISIONS.md`.
