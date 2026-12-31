import React, { useId, useState } from 'react';
import type { EvidenceState } from '../lib/types';

export interface FeatherState {
  name: string;
  state: EvidenceState;
  fill: number; // 0..1 verified share
  length: number; // 0..1 share of expected information
  detail: string;
}

const STROKE: Record<EvidenceState, string> = {
  verified: 'var(--verified)', ai_read: 'var(--ai-read)', conflict: 'var(--conflict)',
  missing: 'var(--missing)', stale: 'var(--ink-muted)',
};

function featherPath(len: number): string {
  const L = 100 * len;
  return `M 0 0 C ${-18 * len} ${-L * 0.35}, ${-16 * len} ${-L * 0.78}, 0 ${-L} C ${16 * len} ${-L * 0.78}, ${18 * len} ${-L * 0.35}, 0 0 Z`;
}

export function Plume({
  feathers, size = 96, interactive = false, onSelect, showLabels = false,
}: {
  feathers: FeatherState[];
  size?: number;
  interactive?: boolean;
  onSelect?: (index: number) => void;
  showLabels?: boolean;
}) {
  const uid = useId().replace(/:/g, '');
  const [hover, setHover] = useState<number | null>(null);
  const angles = feathers.map((_, i) => -78 + i * (156 / Math.max(1, feathers.length - 1)));

  return (
    <div style={{ width: size, height: size }} className="relative inline-block">
      <svg viewBox="-110 -115 220 130" width={size} height={size} role="img" aria-label="Assessment Plume: completeness and verification of the file, not student quality or admission chance.">
        <title>Plume — file completeness and verification</title>
        <desc>{feathers.map((f) => `${f.name}: ${f.detail}`).join('; ')}</desc>
        {feathers.map((f, i) => {
          const id = `${uid}-f${i}`;
          const len = Math.max(0.15, f.length);
          const p = featherPath(len);
          const angle = angles[i];
          const stroke = STROKE[f.state];
          const dash = f.state === 'ai_read' ? '5 4' : f.state === 'missing' ? '1 4' : undefined;
          return (
            <g key={f.name} transform={`rotate(${angle})`} opacity={hover === null || hover === i ? 1 : 0.45}
              onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
              onClick={() => interactive && onSelect?.(i)}
              tabIndex={interactive ? 0 : undefined}
              onFocus={() => setHover(i)} onBlur={() => setHover(null)}
              onKeyDown={(e) => { if (interactive && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onSelect?.(i); } }}
              style={{ cursor: interactive ? 'pointer' : 'default', outline: 'none' }}
              aria-label={`${f.name}: ${f.detail}`}>
              <defs>
                <clipPath id={id}><path d={p} /></clipPath>
              </defs>
              <path d={p} fill={f.state === 'missing' ? 'var(--missing-tint)' : 'transparent'} />
              <rect x={-30} y={-100 * len * f.fill} width={60} height={100 * len * f.fill} fill={stroke} opacity={f.state === 'verified' ? 0.85 : 0.35} clipPath={`url(#${id})`} />
              <path d={p} fill="none" stroke={stroke} strokeWidth={1.6} strokeDasharray={dash} />
              {f.state === 'conflict' && <path d={p} fill="none" stroke={stroke} strokeWidth={3.2} strokeDasharray="1 3" />}
              <line x1={0} y1={0} x2={0} y2={-100 * len} stroke={stroke} strokeWidth={0.8} opacity={0.7} />
            </g>
          );
        })}
        <circle cx={0} cy={0} r={4} fill="var(--ink)" />
      </svg>
      {hover !== null && (
        <div className="absolute z-20 left-1/2 -translate-x-1/2 top-full mt-1 panel px-2 py-1 text-xs whitespace-nowrap" role="status">
          <strong>{feathers[hover].name}</strong>: {feathers[hover].detail}
        </div>
      )}
      {showLabels && (
        <ul className="mt-2 text-xs muted">
          {feathers.map((f) => <li key={f.name}>{f.name} — {f.detail}</li>)}
        </ul>
      )}
    </div>
  );
}

export function plumeFromAssessment(a: {
  studentSnapshot?: any; profileVerified?: boolean; academicProfile?: any; gpaResult?: any;
  progression?: any; gaps?: any[] | null; englishResult?: any; documentsCount?: number; matchesCount?: number;
}): FeatherState[] {
  const has = (v: unknown) => v !== null && v !== undefined && v !== '';
  const snap = a.studentSnapshot ?? {};
  const identityFields = [snap.full_name, snap.reference_number, snap.email, snap.nationality].filter(has).length;
  const docs = a.documentsCount ?? 0;
  const courses = a.gpaResult?.coursesUsed ?? 0;
  const totalCourses = a.gpaResult?.inputs?.length ?? 0;
  return [
    { name: 'Identity', state: identityFields >= 3 ? 'verified' : 'missing', fill: identityFields / 4, length: 1, detail: `${identityFields} of 4 identity fields present` },
    { name: 'Documents', state: docs > 0 ? 'ai_read' : 'missing', fill: docs > 0 ? 0.5 : 0, length: Math.min(1, docs / 3), detail: `${docs} document(s) uploaded` },
    { name: 'Qualifications', state: has(a.academicProfile?.highestLevel) ? (a.profileVerified ? 'verified' : 'ai_read') : 'missing', fill: a.profileVerified ? 1 : 0.4, length: has(a.academicProfile?.highestLevel) ? 1 : 0.2, detail: a.academicProfile?.highestLevel ?? 'No qualification extracted' },
    { name: 'Grades', state: totalCourses > 0 ? (a.profileVerified ? 'verified' : 'ai_read') : 'missing', fill: totalCourses > 0 ? courses / totalCourses : 0, length: totalCourses > 0 ? 1 : 0.2, detail: `${courses} of ${totalCourses} courses verified` },
    { name: 'Progression', state: has(a.progression?.progressionPossible) ? (a.profileVerified ? 'verified' : 'ai_read') : 'missing', fill: a.profileVerified ? 1 : 0.3, length: has(a.progression?.progressionPossible) ? 1 : 0.2, detail: a.progression?.pathways?.[0] ?? 'Not evaluated' },
    { name: 'Timeline', state: Array.isArray(a.gaps) && a.gaps.length ? 'conflict' : (a.profileVerified ? 'verified' : 'ai_read'), fill: a.profileVerified ? 1 : 0.3, length: 1, detail: `${a.gaps?.length ?? 0} gap(s) detected` },
    { name: 'English', state: has(a.englishResult?.testType) ? (a.profileVerified ? 'verified' : 'ai_read') : 'missing', fill: has(a.englishResult?.testType) ? 1 : 0, length: has(a.englishResult?.testType) ? 1 : 0.2, detail: a.englishResult?.testType ? `${a.englishResult.testType} ${a.englishResult.overall ?? ''}` : 'No English test on file' },
    { name: 'Requirements', state: (a.matchesCount ?? 0) > 0 ? 'ai_read' : 'missing', fill: (a.matchesCount ?? 0) > 0 ? 0.6 : 0, length: (a.matchesCount ?? 0) > 0 ? 1 : 0.2, detail: `${a.matchesCount ?? 0} program matches evaluated` },
  ];
}
