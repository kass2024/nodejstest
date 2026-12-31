import React from 'react';
import type { Eligibility } from '../lib/types';

export interface Route { countryCode: string; country: string; count: number; bestEligibility: Eligibility; x: number; y: number }

const ELIG_COLOR: Record<Eligibility, string> = {
  meets_verified_requirements: 'var(--verified)',
  potentially_eligible: 'var(--ink)',
  conditionally_eligible: 'var(--ink)',
  requirements_not_met: 'var(--conflict)',
  insufficient_information: 'var(--missing)',
  manual_assessment_required: 'var(--missing)',
};

// Simplified custom projection (not a standard web map).
const CONTINENTS = [
  'M 95 60 C 120 40, 160 45, 175 70 C 185 95, 150 120, 120 115 C 100 105, 85 80, 95 60 Z', // North America
  'M 150 130 C 180 125, 200 150, 190 185 C 180 210, 160 205, 150 180 C 145 165, 140 140, 150 130 Z', // South America
  'M 210 65 C 240 55, 275 70, 280 100 C 275 125, 245 130, 225 115 C 210 100, 205 80, 210 65 Z', // Europe
  'M 220 125 C 250 120, 275 140, 270 175 C 255 200, 230 190, 220 165 C 215 150, 215 135, 220 125 Z', // Africa
  'M 290 75 C 340 55, 400 70, 420 100 C 410 130, 350 135, 310 120 C 285 105, 280 90, 290 75 Z', // Asia
  'M 380 155 C 405 150, 425 170, 415 190 C 400 200, 380 190, 375 175 Z', // Australia
];

export function FlightMap({
  origin, routes, selectedCountry, onSelectCountry, size = 460,
}: {
  origin: { code: string; x: number; y: number };
  routes: Route[];
  selectedCountry?: string | null;
  onSelectCountry?: (code: string | null) => void;
  size?: number;
}) {
  return (
    <div className="panel" style={{ padding: 8 }}>
      <svg viewBox="0 0 460 230" width="100%" height={size * 0.5} role="img" aria-label="Flight map of destination countries with matching programs. The list below carries the same information.">
        <title>Flight map — destinations with matching programs</title>
        <desc>{routes.map((r) => `${r.country}: ${r.count} programs, best state ${r.bestEligibility}`).join('; ')}</desc>
        <g fill="var(--surface-sunk)" stroke="var(--line)" strokeWidth="0.8">
          {CONTINENTS.map((d, i) => <path key={i} d={d} />)}
        </g>
        {routes.map((r) => {
          const color = ELIG_COLOR[r.bestEligibility];
          const selected = selectedCountry === r.countryCode;
          const dash = r.bestEligibility === 'insufficient_information' || r.bestEligibility === 'manual_assessment_required' ? '4 3' : undefined;
          const width = Math.min(6, 1.5 + Math.log2(r.count + 1));
          return (
            <g key={r.countryCode} onClick={() => onSelectCountry?.(selected ? null : r.countryCode)} style={{ cursor: 'pointer' }}
              role={onSelectCountry ? 'button' : undefined} aria-label={`${r.country}: ${r.count} programs`}>
              <path d={`M ${origin.x} ${origin.y} Q ${(origin.x + r.x) / 2} ${Math.min(origin.y, r.y) - 30}, ${r.x} ${r.y}`} fill="none" stroke={color} strokeWidth={selected ? width + 1.5 : width} strokeDasharray={dash} opacity={selectedCountry && !selected ? 0.35 : 0.9} />
              <circle cx={r.x} cy={r.y} r={selected ? 7 : 5} fill={color} />
              <text x={r.x + 9} y={r.y + 4} fontSize={11} fill="var(--ink)">{r.country} ({r.count})</text>
            </g>
          );
        })}
        <circle cx={origin.x} cy={origin.y} r={6} fill="var(--action)" />
        <text x={origin.x - 6} y={origin.y + 18} fontSize={10} fill="var(--ink-muted)">Origin: {origin.code}</text>
      </svg>
      <div className="text-xs muted px-2 pb-1">Custom simplified projection. Line style shows the best eligibility state; thickness shows program count. The list below is fully usable alone.</div>
    </div>
  );
}
