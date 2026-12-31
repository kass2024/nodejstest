import React from 'react';
import { ArrowLeftRight, Check, CircleDot, Clock, Eye, Square, UserRound, type LucideIcon } from 'lucide-react';
import { ELIGIBILITY_LABEL, type Eligibility, type EvidenceState } from '../lib/types';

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

const BADGE: Record<EvidenceState, { cls: string; icon: LucideIcon }> = {
  verified: { cls: 'state-verified', icon: Check }, ai_read: { cls: 'state-ai', icon: Eye },
  conflict: { cls: 'state-conflict', icon: ArrowLeftRight }, missing: { cls: 'state-missing', icon: Square },
  stale: { cls: 'state-stale', icon: Clock },
};

export function EvidenceBadge({ state, label }: { state: EvidenceState; label: string }) {
  const { cls, icon: Icon } = BADGE[state];
  return <span className={`evidence ${cls}`}><Icon size={12} strokeWidth={2.4} aria-hidden="true" />{label}</span>;
}

/** Unsettled results use ink, not an evidence colour. */
export function EligibilityBadge({ value }: { value: Eligibility }) {
  const label = ELIGIBILITY_LABEL[value] ?? value;
  if (value === 'meets_verified_requirements') return <EvidenceBadge state="verified" label={label} />;
  if (value === 'requirements_not_met') return <EvidenceBadge state="conflict" label={label} />;
  if (value === 'potentially_eligible' || value === 'conditionally_eligible') return <span className="evidence state-open"><CircleDot size={12} strokeWidth={2.4} aria-hidden="true" />{label}</span>;
  if (value === 'manual_assessment_required') return <span className="evidence state-missing"><UserRound size={12} strokeWidth={2.4} aria-hidden="true" />{label}</span>;
  return <EvidenceBadge state="missing" label={label} />;
}

export function StatusBadge({ status }: { status: string }) {
  if (status === 'approved') return <EvidenceBadge state="verified" label="Approved" />;
  const label = status.replace(/_/g, ' ');
  return <span className="evidence state-open"><CircleDot size={12} strokeWidth={2.4} aria-hidden="true" />{label.charAt(0).toUpperCase() + label.slice(1)}</span>;
}
