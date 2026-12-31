import React from 'react';
import type { RequirementResult } from '../lib/types';
import { EvidenceBadge } from './EvidenceThread';

export function RequirementLedger({ results, preferenceBreakdown, preferenceScore }: {
  results: RequirementResult[];
  preferenceBreakdown?: { component: string; weight: number; score: number | null; note: string }[];
  preferenceScore?: number | null;
}) {
  const mandatory = results.filter((r) => r.requirement.mandatory);
  const optional = results.filter((r) => !r.requirement.mandatory);
  const row = (r: RequirementResult, i: number) => (
    <tr key={i}>
      <td>{r.requirement.label}{r.requirement.sourceUrl ? <div className="text-xs"><a href={r.requirement.sourceUrl} target="_blank" rel="noreferrer">Official source</a> · verified {r.requirement.verifiedAt ? new Date(r.requirement.verifiedAt).toLocaleDateString() : 'date missing'}</div> : null}</td>
      <td><EvidenceBadge state={r.state} label={r.met === true ? 'Met' : r.met === false ? 'Not met' : 'Missing'} /></td>
      <td className="font-document">{r.studentValue === null || r.studentValue === undefined ? '—' : String(r.studentValue)}</td>
    </tr>
  );
  return (
    <div>
      <table className="ledger">
        <thead><tr><th>Program requires</th><th>Result</th><th>Student has</th></tr></thead>
        <tbody>
          <tr><td colSpan={3} className="text-xs muted">Mandatory requirements</td></tr>
          {mandatory.length ? mandatory.map(row) : <tr><td colSpan={3} className="muted">No verified mandatory requirements recorded. Manual assessment required.</td></tr>}
          {optional.length > 0 && <tr><td colSpan={3} className="text-xs muted">Preferences</td></tr>}
          {optional.map(row)}
        </tbody>
      </table>
      {preferenceBreakdown && (
        <div className="mt-3 text-xs">
          <div className="font-semibold">Preference match: {preferenceScore ?? 'not scored'} — not an admission probability</div>
          <table className="ledger mt-1">
            <thead><tr><th>Component</th><th>Weight</th><th>Score</th><th>Note</th></tr></thead>
            <tbody>
              {preferenceBreakdown.map((p, i) => (
                <tr key={i}><td>{p.component}</td><td>{Math.round(p.weight * 100)}%</td><td>{p.score === null ? 'not scored' : p.score.toFixed(2)}</td><td>{p.note}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
