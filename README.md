# PARROT AI

Global Student Assessment System. Intelligent Academic Assessment. Global Education Opportunities.

Standalone application (React + Express) that reads students, universities, programs and scholarships from the existing PHP MIS through its REST API, extracts academic documents with Gemini, calculates verified GPA with approved grading rules, matches students to programs and produces human-approved assessment reports.

## Quick start

```powershell
npm install
npm run build -w packages/shared
npm run build -w packages/core
npm run seed -w apps/api
npm run dev -w apps/api
npm run dev -w apps/web     # http://localhost:5173
```

Demo accounts: `admin@parrot.ai`, `counsellor@parrot.ai`, `reviewer@parrot.ai` — password `Parrot@2026`.

See `docs/DEPLOYMENT.md` for local setup, production Docker, the PHP MIS API and live deployment steps. Architecture decisions are in `docs/DECISIONS.md`, design tokens in `docs/DESIGN_SYSTEM.md`, and progress in `DEVELOPMENT_PROGRESS.md`.

## Design gallery

Open `http://localhost:5173/design` (development route) to see tokens and the six signature components: Plume, Evidence Thread, Flight Map, Academic Timeline, Requirement Ledger and Grade Ribbon.
