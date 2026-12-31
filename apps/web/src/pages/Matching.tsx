import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useParams, Link } from 'react-router-dom';
import { api } from '../lib/api';
import { Panel, Loading, Empty, ErrorBox } from '../components/ui';
import { FlightMap, type Route } from '../components/FlightMap';
import { RequirementLedger } from '../components/RequirementLedger';
import { ELIGIBILITY_LABEL, type MatchResult } from '../lib/types';

const COORDS: Record<string, { x: number; y: number }> = {
  CA: { x: 115, y: 70 }, US: { x: 125, y: 95 }, GB: { x: 225, y: 85 }, IE: { x: 215, y: 90 },
  DE: { x: 240, y: 90 }, FR: { x: 232, y: 100 }, BE: { x: 235, y: 95 }, NL: { x: 238, y: 88 },
  FI: { x: 265, y: 70 }, SE: { x: 255, y: 70 }, AU: { x: 395, y: 170 }, NZ: { x: 430, y: 185 },
  CN: { x: 350, y: 100 }, IN: { x: 320, y: 125 }, KE: { x: 250, y: 155 }, RW: { x: 245, y: 160 },
  UG: { x: 250, y: 155 }, TZ: { x: 255, y: 165 }, NG: { x: 230, y: 145 }, GH: { x: 225, y: 150 },
  ZA: { x: 250, y: 190 }, PK: { x: 310, y: 115 }, BD: { x: 340, y: 125 }, ET: { x: 265, y: 150 },
  CD: { x: 240, y: 165 }, BI: { x: 248, y: 160 },
};

export default function Matching({ assessmentMode = false }: { assessmentMode?: boolean }) {
  const { id } = useParams();
  const [country, setCountry] = useState<string | null>(null);
  const [selected, setSelected] = useState<MatchResult | null>(null);
  const [search, setSearch] = useState('');
  const [compare, setCompare] = useState<MatchResult[]>([]);

  const matches = useQuery({
    queryKey: ['matches', id],
    queryFn: () => api<MatchResult[]>(`/assessments/${id}/program-matches`),
    enabled: assessmentMode && !!id,
  });
  const assessment = useQuery({ queryKey: ['assessment', id], queryFn: () => api<any>(`/assessments/${id}`), enabled: assessmentMode && !!id });
  const explorer = useQuery({
    queryKey: ['explorer-programs'],
    queryFn: () => api<any[]>('/mis/programs?limit=200'),
    enabled: !assessmentMode,
  });

  const list: MatchResult[] = useMemo(() => {
    if (assessmentMode) return matches.data ?? [];
    return (explorer.data ?? []).map((p) => ({
      misUniversityId: String(p.mis_university_id), misProgramId: String(p.mis_program_id), universityName: String(p.university_name ?? 'Unknown'), programName: String(p.name),
      countryCode: p.country_code ?? null, country: p.country ?? null, studyLevel: p.study_level ?? null,
      tuitionFee: p.tuition_fee ?? null, tuitionCurrency: p.tuition_currency ?? null, tuitionPeriod: p.tuition_fee_period ?? null,
      partnershipStatus: null, eligibility: 'manual_assessment_required' as const, preferenceScore: null, preferenceBreakdown: [],
      requirements: [], missingInformation: ['No verified requirements recorded'], explanation: null, sourceUrls: [], requirementVerifiedAt: null, misSyncedAt: p.synced_at ?? null,
    }));
  }, [assessmentMode, matches.data, explorer.data]);

  const filtered = list.filter((m) => (!country || m.countryCode === country) && (!search || `${m.universityName} ${m.programName}`.toLowerCase().includes(search.toLowerCase())));
  const countries = useMemo(() => {
    const map = new Map<string, { country: string; count: number; best: MatchResult['eligibility'] }>();
    const order = ['meets_verified_requirements', 'potentially_eligible', 'conditionally_eligible', 'manual_assessment_required', 'insufficient_information', 'requirements_not_met'];
    for (const m of list) {
      const code = m.countryCode ?? 'UNKNOWN';
      const cur = map.get(code);
      if (!cur) map.set(code, { country: m.country ?? code, count: 1, best: m.eligibility });
      else { cur.count++; if (order.indexOf(m.eligibility) < order.indexOf(cur.best)) cur.best = m.eligibility; }
    }
    return Array.from(map.entries()).map(([code, v]) => ({ code, ...v }));
  }, [list]);
  const originCode = assessment.data?.studentSnapshot?.country_of_residence ?? 'KE';
  const routes: Route[] = countries.slice(0, 14).map((c) => ({ countryCode: c.code, country: c.country, count: c.count, bestEligibility: c.best, x: COORDS[c.code]?.x ?? 300, y: COORDS[c.code]?.y ?? 120 }));
  const origin = { code: originCode, x: COORDS[originCode]?.x ?? 250, y: COORDS[originCode]?.y ?? 155 };

  if (assessmentMode && matches.isLoading) return <Loading rows={5} />;
  if (assessmentMode && matches.isError) return <ErrorBox message={(matches.error as Error).message} />;

  const toggleCompare = (m: MatchResult) => {
    setCompare((cur) => cur.find((x) => x.misProgramId === m.misProgramId) ? cur.filter((x) => x.misProgramId !== m.misProgramId) : cur.length < 4 ? [...cur, m] : cur);
  };

  return (
    <div className="space-y-4">
      {assessmentMode && <div className="flex gap-2"><Link className="btn btn-ghost" to={`/assess/${id}`}>Back to assessment</Link></div>}
      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          <FlightMap origin={origin} routes={routes} selectedCountry={country} onSelectCountry={setCountry} />
          <Panel title={`Program list (${filtered.length})`} actions={<input className="input max-w-xs" placeholder="Filter by university or program…" value={search} onChange={(e) => setSearch(e.target.value)} />}>
            {filtered.length === 0 ? <Empty title="No programs match the current filters." /> : (
              <table className="ledger">
                <thead><tr><th>University</th><th>Program</th><th>Country</th><th>Level</th><th>Fee</th><th>Eligibility</th><th>Preference</th><th></th></tr></thead>
                <tbody>
                  {filtered.slice(0, 60).map((m) => (
                    <tr key={m.misProgramId} onClick={() => setSelected(m)} style={{ cursor: 'pointer', background: selected?.misProgramId === m.misProgramId ? 'var(--surface-sunk)' : undefined }}>
                      <td>{m.universityName}</td><td>{m.programName}</td><td>{m.country ?? 'Missing'}</td><td>{m.studyLevel ?? 'Missing'}</td>
                      <td>{m.tuitionFee != null ? `${m.tuitionCurrency ?? ''} ${m.tuitionFee.toLocaleString()} ${m.tuitionPeriod ?? ''}` : 'Missing'}</td>
                      <td>{ELIGIBILITY_LABEL[m.eligibility]}</td><td>{m.preferenceScore ?? '—'}</td>
                      <td><button className="btn btn-ghost" onClick={(e) => { e.stopPropagation(); toggleCompare(m); }}>{compare.find((x) => x.misProgramId === m.misProgramId) ? 'Remove' : 'Compare'}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {assessmentMode && filtered.length === 0 && <div className="mt-2 text-xs muted">No matches yet. Run matching from the assessment workspace.</div>}
          </Panel>
        </div>
        <div className="space-y-4">
          <Panel title="Country filter">
            <div className="flex flex-wrap gap-1">
              {countries.map((c) => <button key={c.code} className="btn btn-ghost" onClick={() => setCountry(country === c.code ? null : c.code)} style={{ borderColor: country === c.code ? 'var(--action)' : undefined }}>{c.country} ({c.count})</button>)}
              {country && <button className="btn btn-secondary" onClick={() => setCountry(null)}>Clear</button>}
            </div>
          </Panel>
          {selected && (
            <Panel title="Requirement Ledger">
              <div className="text-sm font-semibold">{selected.universityName} — {selected.programName}</div>
              <div className="text-xs muted mb-2">{selected.country ?? 'Country missing'} · {ELIGIBILITY_LABEL[selected.eligibility]} · partnership: {selected.partnershipStatus ?? 'not recorded'} · MIS {selected.misUniversityId}/{selected.misProgramId}</div>
              {selected.requirements.length === 0 ? <Empty title="No verified requirements recorded. Manual assessment required." /> : <RequirementLedger results={selected.requirements} preferenceBreakdown={selected.preferenceBreakdown} preferenceScore={selected.preferenceScore} />}
              {selected.sourceUrls.length > 0 && <div className="text-xs mt-2">Sources: {selected.sourceUrls.map((u, i) => <a key={i} href={u} target="_blank" rel="noreferrer" className="mr-2">[{i + 1}]</a>)}</div>}
              <div className="text-xs muted mt-1">Requirement verified: {selected.requirementVerifiedAt ? new Date(selected.requirementVerifiedAt).toLocaleDateString() : 'not verified'} · MIS synced: {selected.misSyncedAt ? new Date(selected.misSyncedAt).toLocaleDateString() : 'unknown'}</div>
            </Panel>
          )}
        </div>
      </div>
      {compare.length > 0 && (
        <Panel title={`Compare programs (${compare.length} of 4)`}>
          <table className="ledger">
            <thead><tr><th>Field</th>{compare.map((m) => <th key={m.misProgramId}>{m.universityName} — {m.programName}</th>)}</tr></thead>
            <tbody>
              {(['country', 'studyLevel', 'tuitionFee', 'eligibility', 'preferenceScore'] as const).map((k) => (
                <tr key={k}><td>{k}</td>{compare.map((m) => <td key={m.misProgramId}>{k === 'eligibility' ? ELIGIBILITY_LABEL[m.eligibility] : String((m as any)[k] ?? 'Missing')}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </div>
  );
}
