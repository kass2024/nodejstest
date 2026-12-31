import React, { useMemo, useState } from 'react';
import { geoEqualEarth, geoGraticule10, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import land from 'world-atlas/land-110m.json';
import type { Eligibility } from '../lib/types';

export interface Route { countryCode: string; country: string; count: number; bestEligibility: Eligibility }

const ELIG_COLOR: Record<Eligibility, string> = {
  meets_verified_requirements: 'var(--verified)', potentially_eligible: 'var(--ink)', conditionally_eligible: 'var(--ink)',
  requirements_not_met: 'var(--conflict)', insufficient_information: 'var(--missing)', manual_assessment_required: 'var(--missing)',
};

/** Approximate country centres: longitude, latitude. */
const PLACES: Record<string, [number, number]> = {
  CA: [-100, 54], US: [-98, 39], MX: [-102, 23], BR: [-52, -10], AR: [-65, -35],
  GB: [-2, 54], IE: [-8, 53], FR: [2.5, 47], BE: [4.5, 50.6], NL: [5.5, 52.2], DE: [10.3, 51], CH: [8.2, 46.8], AT: [14, 47.5], IT: [12.5, 43], ES: [-3.7, 40],
  PT: [-8, 39.6], DK: [9.5, 56], NO: [9, 61], SE: [15.5, 61], FI: [26, 63], PL: [19.3, 52], CZ: [15.4, 49.8], HU: [19.4, 47.1], RO: [25, 46], BG: [25.3, 42.7], GR: [22, 39.3],
  EE: [25.7, 58.7], LV: [25, 57], LT: [24, 55.3], MT: [14.4, 35.9], CY: [33.2, 35], TR: [35, 39], AE: [54, 24], SA: [45, 24], QA: [51.2, 25.3], EG: [30, 27], MA: [-6.5, 32],
  KE: [38, 0.5], RW: [30, -2], UG: [32.4, 1.3], TZ: [35, -6.3], BI: [30, -3.4], CD: [23.7, -3], ET: [39.6, 8.6], NG: [8, 9.6], GH: [-1.2, 8], ZA: [24, -29], BJ: [2.3, 9.6],
  CM: [12.7, 5.7], CI: [-5.6, 7.6], SN: [-14.5, 14.4], ZM: [27.8, -13.5], ZW: [29.9, -19], SS: [30, 7.3], SO: [46, 5.5],
  IN: [79, 22], PK: [69.4, 30], BD: [90.2, 23.9], NP: [84, 28.2], LK: [80.7, 7.6], CN: [104, 35], JP: [138, 36.5], KR: [127.8, 36.4], MY: [102, 4], SG: [103.8, 1.3], TH: [101, 15], VN: [106, 16],
  ID: [114, -2], PH: [122, 12], AU: [134, -25], NZ: [172, -41.5],
};
const W = 960;
const H = 430;
const projection = geoEqualEarth().rotate([-12, 0]).fitExtent([[14, 14], [W - 14, H + 60]], { type: 'MultiPoint', coordinates: [[-150, 0], [174, 0], [12, 78], [12, -60]] });
const path = geoPath(projection);
const LAND = path(feature(land as any, (land as any).objects.land) as any) ?? '';
const GRID = path(geoGraticule10()) ?? '';

export function FlightMap({ origin, routes, selectedCountry, onSelectCountry }: {
  origin: string | null; routes: Route[]; selectedCountry?: string | null; onSelectCountry?: (code: string | null) => void;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const home = origin && PLACES[origin] ? projection(PLACES[origin]) : null;
  const placed = useMemo(() => {
    const labels: { x: number; y: number; w: number }[] = [];
    return routes.filter((r) => PLACES[r.countryCode]).sort((a, b) => b.count - a.count).map((r) => {
      const [x, y] = projection(PLACES[r.countryCode])!;
      const text = `${r.country} ${r.count.toLocaleString()}`;
      const box = { x: x + 12, y, w: text.length * 7.2 };
      // Smaller destinations give up their label rather than overlap; hover or the list still names them.
      const free = !labels.some((l) => Math.abs(l.y - box.y) < 18 && box.x < l.x + l.w && l.x < box.x + box.w);
      if (free) labels.push(box);
      return { ...r, x, y, text, free };
    });
  }, [routes]);
  const unplaced = routes.filter((r) => !PLACES[r.countryCode]);
  const focus = hover ?? selectedCountry;

  return (
    <figure className="panel m-0 overflow-hidden">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" className="block" role="group" aria-label="Map of destination countries with matching programs. The program list below carries the same information.">
        <path d={GRID} fill="none" stroke="var(--line)" strokeWidth={0.5} opacity={0.6} />
        <path d={LAND} fill="var(--surface-sunk)" stroke="var(--line)" strokeWidth={0.8} />
        {[...placed].reverse().map((r) => {
          const color = ELIG_COLOR[r.bestEligibility];
          const open = r.bestEligibility === 'insufficient_information' || r.bestEligibility === 'manual_assessment_required';
          const selected = selectedCountry === r.countryCode;
          const width = Math.min(5, 1.2 + Math.log10(r.count + 1));
          const toggle = () => onSelectCountry?.(selected ? null : r.countryCode);
          return (
            <g key={r.countryCode} opacity={focus && focus !== r.countryCode ? 0.35 : 1} style={{ cursor: 'pointer', transition: 'opacity .15s' }}
              role="button" tabIndex={0} aria-pressed={selected} aria-label={`${r.country}: ${r.count} programs`}
              onClick={toggle} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } }}
              onMouseEnter={() => setHover(r.countryCode)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(r.countryCode)} onBlur={() => setHover(null)}>
              {home && <path d={`M${home[0]} ${home[1]}Q${(home[0] + r.x) / 2} ${Math.min(home[1], r.y) - Math.abs(home[0] - r.x) * 0.22 - 14} ${r.x} ${r.y}`} fill="none" stroke={color} strokeWidth={width} strokeDasharray={open ? '7 5' : undefined} strokeLinecap="round" />}
              <circle cx={r.x} cy={r.y} r={14} fill="transparent" />
              <circle cx={r.x} cy={r.y} r={selected ? 8 : 5.5} fill={open && !selected ? 'var(--surface)' : color} stroke={color} strokeWidth={2} />
              {(r.free || focus === r.countryCode) && <text x={r.x + 12} y={r.y + 4.5} fontSize={13} fontWeight={600} fill="var(--ink)" stroke="var(--surface)" strokeWidth={4} paintOrder="stroke" strokeLinejoin="round">{r.text}</text>}
            </g>
          );
        })}
        {home && <g><circle cx={home[0]} cy={home[1]} r={7} fill="var(--action)" stroke="var(--surface)" strokeWidth={2.5} /><text x={home[0]} y={home[1] + 23} textAnchor="middle" fontSize={12} fontWeight={600} fill="var(--action)" stroke="var(--surface)" strokeWidth={4} paintOrder="stroke">Student in {new Intl.DisplayNames(['en'], { type: 'region' }).of(origin!)}</text></g>}
      </svg>
      <figcaption className="px-4 py-2.5 text-xs muted border-t border-[var(--line)]">
        {home ? 'Lines run from the student to each destination. Thicker means more programs.' : 'Select a country to filter the list.'} Dashed lines and hollow dots mean requirements still need checking.
        {unplaced.length > 0 && ` Not on the map: ${unplaced.map((r) => `${r.country} (${r.count})`).join(', ')}.`}
      </figcaption>
    </figure>
  );
}

export const countryCodeOf = (value: string | null | undefined): string | null => {
  if (!value) return null;
  const v = value.trim();
  if (PLACES[v.toUpperCase()]) return v.toUpperCase();
  const names = new Intl.DisplayNames(['en'], { type: 'region' });
  return Object.keys(PLACES).find((c) => names.of(c)?.toLowerCase() === v.toLowerCase()) ?? null;
};
