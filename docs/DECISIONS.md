# PARROT AI — Architecture decisions

Status date: 2026-12-31.

## D1. Storage: `node:sqlite` locally instead of PostgreSQL/Prisma

The build machine has no Docker, PostgreSQL or Redis. To deliver a working local application quickly, the API uses Node's built-in SQLite (`node:sqlite`) with a plain SQL schema (`apps/api/src/db/schema.sqlite`) and a repository layer (`apps/api/src/db/index.ts`). All queries are isolated there, so a PostgreSQL/Prisma migration changes only that layer. pgvector retrieval is replaced by keyword search plus optional stored Gemini embeddings (`knowledge_sources.embedding`).

## D2. Background jobs: in-process instead of Redis/BullMQ

MIS synchronization runs in-process (`mis-sync.service.ts`) with duplicate-run protection and a configurable interval. The HTTP API awaits sync when triggered manually. A BullMQ worker package can be added without changing the engine code in `packages/core`.

## D3. MIS API: plain PHP reference implementation added to the MIS

The existing MIS had no versioned REST API. Added `api/v1/index.php` + `.htaccess` under the MIS webroot (XAMPP locally) using the existing `db.php` mysqli connection. It creates `mis_api_tokens` and `mis_api_logs` tables on demand. Service token: `parrot_local_dev_9f7c4a2b3e8d1c6f5a0b9e8d7c6b5a4f` (stored as sha256 hash). Scopes: students/universities/programs/requirements/intakes/documents/scholarships read.

Mapping notes (actual MIS schema):
- Students live in `student_applications` (1,377 rows). `id` is the external student id, `user_id` is the reference number, `intended_study_level` the preferred level, `destination` the preferred destinations, `assigned_to_admin_id` the counsellor.
- Universities: `universities` joined to `countries`; regions in `regions`.
- Programs: `programs` joined to `program_levels` (5,194 rows, 117 universities).
- `countries.country_code` is empty in the MIS, so the API derives ISO codes from country names (`country_code_for()`).
- Scholarships: `full_scholarships` (requires supervisor / English certificate columns).
- The MIS has no admission requirement, intake, tuition or document API — these remain enrichment/optional layers.

## D4. Gemini models

Routing: `gemini-2.5-flash-lite` for certificates/CVs/classification, `gemini-2.5-flash` for transcripts and routine extraction, `gemini-2.5-pro` configured for complex cases, `gemini-embedding-001` for embeddings. All model ids are environment variables. `@google/genai` SDK. Extraction schema is lenient: numeric strings and `null` arrays are coerced because Gemini may return `"78%"` or `null`.

## D5. Eligibility classification rules

Implemented in `packages/core/src/matching.ts`:

| Classification | Rule |
|---|---|
| Meets verified requirements | At least one requirement exists; every mandatory requirement is met and no requirement is unknown |
| Potentially eligible | All mandatory requirements met; at least one optional requirement unknown |
| Conditionally eligible | Reserved for conditional-admission rules in enrichment (not produced by the base rule set) |
| Requirements not met | Any mandatory requirement is not met |
| Insufficient information | No mandatory failure, but at least one mandatory requirement is unknown |
| Manual assessment required | No verified requirements exist for the program |

Ordering: meets > potentially > conditionally > insufficient > not met > manual.

## D6. Sample requirement enrichments

The MIS holds no admission requirements. Seed adds 10 sample enrichments for real programs (CA/GB/US/DE) with explicit `source_note = "Sample enrichment for local testing — verify before production use"`. They are synthetic and must be replaced with verified official requirements.

## D7. Design tokens and fonts

Tokens in `apps/web/src/index.css` exactly as the specification table. Archivo and Source Serif 4 are self-hosted through `@fontsource-variable` packages. `/design` gallery shows every signature component in all states and both themes.

## D8. Report PDF

Generated server-side with `pdfkit` (no headless Chromium available on the build machine). A4, margins, cover block with Plume seal area, numbered sections, draft/approved mark, limitations. A Chromium-based renderer can replace `renderReportPdf` without changing snapshots.

## D9. Auth

Argon2id not available in stock Node crypto; ESM `crypto.scrypt` with per-user salt is used (`scrypt$salt$hash`). Access JWT 15m, rotating refresh token 7d stored hashed, HttpOnly cookies, role + permission checks on every admin/assessment route, audit logs. CSRF relies on SameSite=Lax plus Authorization header for API calls; a CSRF token should be added if cookie-only flows are introduced.

## D10. Local TLS

Local XAMPP MIS uses a self-signed certificate on `https://localhost/...`; `.env` sets `NODE_TLS_REJECT_UNAUTHORIZED=0` for local tests only. Production must use `https://mis.visaconsultantcanada.com/api/v1` with a valid certificate and remove that flag.

## D11. Deployment

Docker Compose runs `api` (Node) + `web` (Nginx serving the built SPA and proxying `/api` to the API) with SQLite on a persistent volume. The MIS remains on its own server and is called over HTTPS via `MIS_API_BASE_URL`. `docker-compose.production.yml` adds resource limits, restart policies and health checks. PostgreSQL/Redis/ClamAV containers can be added when required.

## D12. Password reset

Reset links hold a random 256-bit token; only its SHA-256 hash is stored (`password_reset_tokens`). A link works once, expires after 60 minutes, and cancels earlier links. Changing the password ends every session. `/auth/forgot-password` gives the same answer for every email and never returns the link. The link is built from `APP_URL`, never from the request host, with the token in the URL fragment so it stays out of server logs. Without SMTP, an administrator creates a link in User Management; only a super administrator can do so for another super administrator. On a local `APP_URL` the link is also printed in the API console.
