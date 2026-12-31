import React from 'react';
import type { EvidenceState } from '../lib/types';

const COLORS: Record<EvidenceState, string> = {
  verified: 'var(--verified)', ai_read: 'var(--ai-read)', conflict: 'var(--conflict)',
  missing: 'var(--missing)', stale: 'var(--ink-muted)',
};

/** A thin line connecting a selected field to its place on the document. */
export function EvidenceThread({ from, to, state, label }: { from: { x: number; y: number }; to: { x: number; y: number }; state: EvidenceState; label?: string }) {
  const color = COLORS[state];
  const dash = state === 'ai_read' ? '6 4' : state === 'missing' ? '2 5' : undefined;
  const midX = (from.x + to.x) / 2;
  return (
    <svg className="pointer-events-none absolute inset-0" width="100%" height="100%" aria-hidden="true">
      <path d={`M ${from.x} ${from.y} C ${midX} ${from.y}, ${midX} ${to.y}, ${to.x} ${to.y}`} fill="none" stroke={color} strokeWidth={1.8} strokeDasharray={dash} />
      <circle cx={from.x} cy={from.y} r={4} fill={color} />
      <circle cx={to.x} cy={to.y} r={4} fill="none" stroke={color} strokeWidth={2} />
      {label && <text x={midX} y={(from.y + to.y) / 2 - 6} textAnchor="middle" fontSize={10} fill={color}>{label}</text>}
    </svg>
  );
}

export function EvidenceBadge({ state, label }: { state: EvidenceState; label: string }) {
  const icon = state === 'verified' ? '✓' : state === 'ai_read' ? '◉' : state === 'conflict' ? '⇄' : state === 'missing' ? '□' : '◷';
  const cls = state === 'verified' ? 'state-verified' : state === 'ai_read' ? 'state-ai' : state === 'conflict' ? 'state-conflict' : 'state-missing';
  return (
    <span className={`inline-flex items-center gap-1 border px-1.5 py-0.5 text-xs ${cls}`} title={label}>
      <span aria-hidden="true">{icon}</span><span>{label}</span>
    </span>
  );
}
