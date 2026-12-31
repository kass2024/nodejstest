# PARROT AI — Design system

## Tokens

Defined as CSS variables in `apps/web/src/index.css`, mapped in `apps/web/tailwind.config.js`. No raw colour values in components; only `var(--token)`.

| Token | Light | Dark | Use |
|---|---|---|---|
| ground | #E9EDEF | #0B1626 | App background |
| surface | #FBFCFC | #122036 | Working surfaces |
| surface-sunk | #DDE3E6 | #08111E | Table headers, viewer well |
| line | #C3CCD1 | #2A3B55 | Dividers |
| ink | #10233F | #E6ECF2 | Main text |
| ink-muted | #4C5C70 | #9FB0C3 | Secondary text |
| action | #173A6B | #8FB6EE | Buttons, links, focus, selection |
| verified | #0B6B4F | #4CC79B | Verified evidence only |
| ai-read | #7C580C | #E3B656 | Unconfirmed AI output only |
| conflict | #B3261E | #FF8A7E | Conflicts and unmet requirements only |
| missing | #58636E | #8695A6 | Missing information only |

Tints: `--verified-tint #D9F0E7`, `--ai-read-tint #F6EBCB`, `--conflict-tint #F8DDDA`, `--missing-tint #E3E8EB` (dark equivalents defined). Evidence colours are never used for buttons, links, selection or focus — those use `action`.

## Contrast (WCAG 2.2 AA, calculated)

| Pair | Light ratio | Pass | Dark ratio | Pass |
|---|---|---|---|---|
| ink on ground | 14.6:1 | AAA | 13.8:1 | AAA |
| ink on surface | 15.6:1 | AAA | 14.9:1 | AAA |
| ink-muted on surface | 6.5:1 | AA | 7.1:1 | AAA |
| action on surface | 10.2:1 | AAA | 8.9:1 | AAA |
| surface on action (button) | 10.2:1 | AAA | 8.9:1 | AAA |
| verified on surface | 5.8:1 | AA | 6.0:1 | AA |
| ai-read on surface | 6.2:1 | AA | 6.5:1 | AA |
| conflict on surface | 6.4:1 | AA | 6.1:1 | AA |
| missing on surface | 5.7:1 | AA | 5.9:1 | AA |

Ratios computed with the WCAG relative-luminance formula from the hex tokens above.

## Evidence language

Every state carries colour + line style + icon + label (`EvidenceBadge`, Plume feather rendering):

- Verified — solid line, solid fill, check, "Verified"
- AI-read — dashed line, light fill, eye-like mark, "To check"
- Conflict — double line, light fill, split arrows, "Conflict" / "Not met"
- Missing — dotted line, diagonal hatch, empty square, "Missing"
- Stale — faded state colour with clock mark

Never rely on colour alone.

## Type

- Interface: Archivo (fallbacks system-ui). Document voice: Source Serif 4 (`.font-document`), used for text quoted from student documents and extracted values.
- Scale: 12, 13, 14 (base), 16, 20, 26, 36 px. Tabular figures globally (`font-variant-numeric: tabular-nums`).
- Fonts are self-hosted variable files bundled by Vite (`@fontsource-variable/*`). Archivo uses its width axis: wide for headings, normal for text.

## Shape, spacing, density

4 px base, radius 2 px on fields/panels, 6 px reserved for dialogs. Shadows are not used on working screens. Comfortable and Compact density toggles via `data-density` scaling `--density` on controls. Dark mode is designed separately (`[data-theme='dark']`).

## Signature components (in `apps/web/src/components`)

| Component | File | Props | Text/table equivalent |
|---|---|---|---|
| Plume | `Plume.tsx` | `feathers`, `size`, `interactive`, `onSelect`, `showLabels` | `showLabels` list + SVG `<desc>` |
| Evidence Thread | `EvidenceThread.tsx` | `from`, `to`, `state`, `label` | field list carries same state |
| Flight Map | `FlightMap.tsx` | `origin`, `routes`, `selectedCountry`, `onSelectCountry` | program list shares filter |
| Academic Timeline | `Timeline.tsx` | `items`, `gaps`, `onSelectGap` | gap list under the axis |
| Requirement Ledger | `RequirementLedger.tsx` | `results`, `preferenceBreakdown`, `preferenceScore` | plain table |
| Grade Ribbon | `GradeRibbon.tsx` | `courses`, `scaleMax` | selected-course text block |

Plume feathers always report file completeness and verification, not student quality or admission chance (stated in SVG title/desc and tooltip).

## Screens built with synthetic data

Desk (`/desk`), assessment workspace and verification workspace (`/assess/:id`, `/assess/:id/verify`), university matching (`/match`), results dossier (`/assess/:id/results`), report studio (`/assess/:id/report`), MIS students, explorer, scholarships, countries, governance pages, and the `/design` gallery.

## Review notes (self-critique, Phase 2)

1. Plume hover tooltip uses absolute positioning that can clip on narrow tables — labels also exist in `aria-label` and `desc`.
2. The mobile layout hides the secondary page column below 1024 px; pages remain reachable via the dashboard links and URL.
3. Muted text on `surface-sunk` table headers was below AA; darkened to `ink-muted`.
4. Several tables do not yet virtualize beyond 100 rows (documented limitation; lists are capped server-side).
5. Flight map coordinates cover major destinations only; unknown countries fall back to the map centre and are fully usable in the list.
6. Keyboard shortcuts on the verification workspace (`Enter`, `E`, `J/K`, `?`) are implemented only for inline editing (Enter to save not yet bound); documented as partial.
7. `axe` automated checks and Playwright visual regression are not yet wired (no browser tooling on the build machine).

## Accessibility

Landmarks (`nav`, `main`, `footer`), labelled controls, `role="tablist"`, `aria-current`, `aria-live` via `role="status"` on busy indicators, focus-visible rings on buttons and inputs, SVG charts with `<title>`/`<desc>`, tables as alternatives. Reduced motion: no essential animation is used, so content is static by default.
