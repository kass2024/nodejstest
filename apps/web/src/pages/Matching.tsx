import React, { useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useParams, Link } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import { api } from '../lib/api';
import { Panel, Loading, Empty, ErrorBox, Table } from '../components/ui';
import { EligibilityBadge } from '../components/EvidenceThread';
import { countryCodeOf, FlightMap, type Route } from '../components/FlightMap';
import { RequirementLedger } from '../components/RequirementLedger';
import { ELIGIBILITY_LABEL, type MatchResult } from '../lib/types';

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
    queryKey: ['explorer-programs', country, search],
    queryFn: () => api<any[]>(`/mis/programs?limit=60&country=${encodeURIComponent(country ?? '')}&search=${encodeURIComponent(search)}`),
    enabled: !assessmentMode,
    placeholderData: keepPreviousData,
  });
  const totals = useQuery({ queryKey: ['mis-countries'], queryFn: () => api<any[]>('/mis/countries'), enabled: !assessmentMode });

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
    if (!assessmentMode) return (totals.data ?? []).filter((c) => c.programs > 0 && c.country_code).map((c) => ({ code: String(c.country_code), country: String(c.country ?? c.country_code), count: Number(c.programs), best: 'manual_assessment_required' as const }));
    const map = new Map<string, { country: string; count: number; best: MatchResult['eligibility'] }>();
    const order = ['meets_verified_requirements', 'potentially_eligible', 'conditionally_eligible', 'manual_assessment_required', 'insufficient_information', 'requirements_not_met'];
    for (const m of list) {
      const code = m.countryCode ?? 'UNKNOWN';
      const cur = map.get(code);
      if (!cur) map.set(code, { country: m.country ?? code, count: 1, best: m.eligibility });
      else { cur.count++; if (order.indexOf(m.eligibility) < order.indexOf(cur.best)) cur.best = m.eligibility; }
    }
    return Array.from(map.entries()).map(([code, v]) => ({ code, ...v }));
  }, [assessmentMode, totals.data, list]);
  const routes: Route[] = useMemo(() => countries.map((c) => ({ countryCode: c.code, country: c.country, count: c.count, bestEligibility: c.best })), [countries]);
  // No recorded residence means no starting point: never assume one.
  const origin = assessmentMode ? countryCodeOf(assessment.data?.studentSnapshot?.country_of_residence) : null;

  const available = assessmentMode || search ? filtered.length : country ? countries.find((c) => c.code === country)?.count ?? 0 : (totals.data ?? []).reduce((n, c) => n + Number(c.programs), 0);
  const heading = !assessmentMode && search ? 'Search results' : `${available.toLocaleString()} programs`;
  const shortened = filtered.length > 60 || (!assessmentMode && filtered.length === 60);

  if (assessmentMode && matches.isLoading) return <Loading rows={5} />;
  if (assessmentMode && matches.isError) return <ErrorBox message={(matches.error as Error).message} />;

  const toggleCompare = (m: MatchResult) => {
    setCompare((cur) => cur.find((x) => x.misProgramId === m.misProgramId) ? cur.filter((x) => x.misProgramId !== m.misProgramId) : cur.length < 4 ? [...cur, m] : cur);
  };

  return (
    <div className="space-y-5">
      {assessmentMode && <div className="flex gap-2"><Link className="btn btn-ghost" to={`/assess/${id}`}>Back to assessment</Link></div>}
      <div className={`grid gap-5 items-start ${selected ? 'xl:grid-cols-[minmax(0,1fr)_430px]' : ''}`}>
        <div className="space-y-5 min-w-0">
          <FlightMap origin={origin} routes={routes} selectedCountry={country} onSelectCountry={setCountry} />
          <Panel title={heading} actions={<span className="with-icon max-w-xs"><Search size={15} aria-hidden="true" /><input className="input" aria-label="Filter programs" placeholder="University or program" value={search} onChange={(e) => setSearch(e.target.value)} /></span>}>
            <div className="flex flex-wrap gap-2 mb-3" role="group" aria-label="Filter by country">
              {countries.map((c) => <button key={c.code} className="btn btn-ghost" aria-pressed={country === c.code} onClick={() => setCountry(country === c.code ? null : c.code)}>{c.country} <span className="font-normal">{c.count.toLocaleString()}</span></button>)}
            </div>
            {explorer.isLoading ? <Loading rows={6} /> : explorer.isError ? <ErrorBox message={(explorer.error as Error).message} /> : filtered.length === 0 ? <Empty title="No programs match the current filters." /> : (
              <Table>
                <thead><tr><th>Program</th><th>Country</th><th>Level</th><th>Fee</th><th>Eligibility</th><th>Preference</th><th></th></tr></thead>
                <tbody>
                  {filtered.slice(0, 60).map((m) => (
                    <tr key={m.misProgramId} onClick={() => setSelected(m)} aria-selected={selected?.misProgramId === m.misProgramId} style={{ cursor: 'pointer' }}>
                      <td style={{ minWidth: 220 }}><button className="row-link">{m.programName}</button><div className="text-xs muted">{m.universityName}</div></td><td>{m.country ?? 'Missing'}</td><td>{m.studyLevel ?? 'Missing'}</td>
                      <td>{m.tuitionFee != null ? `${m.tuitionCurrency ?? ''} ${m.tuitionFee.toLocaleString()} ${m.tuitionPeriod ?? ''}` : 'Missing'}</td>
                      <td><EligibilityBadge value={m.eligibility} /></td><td>{m.preferenceScore ?? <span className="muted">Not scored</span>}</td>
                      <td><button className="btn btn-ghost" aria-pressed={Boolean(compare.find((x) => x.misProgramId === m.misProgramId))} onClick={(e) => { e.stopPropagation(); toggleCompare(m); }}>{compare.find((x) => x.misProgramId === m.misProgramId) ? 'Comparing' : 'Compare'}</button></td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
            {shortened && <p className="text-xs muted mt-3">Showing the first 60. Filter by country or name to narrow the list.</p>}
            {assessmentMode && filtered.length === 0 && <div className="mt-2 text-xs muted">No matches yet. Run matching from the assessment workspace.</div>}
          </Panel>
        </div>
        {selected && (
          <div className="xl:sticky xl:top-5 xl:max-h-[calc(100dvh-40px)] xl:overflow-y-auto">
            <Panel title="Requirements" actions={<button className="icon-btn -mr-2" onClick={() => setSelected(null)} aria-label="Close requirements"><X size={16} /></button>}>
              <h3 style={{ fontSize: 17 }}>{selected.programName}</h3><div className="mb-3">{selected.universityName}</div><EligibilityBadge value={selected.eligibility} />
              <div className="text-xs muted mt-3 mb-4">{selected.country ?? 'Country missing'} · partnership: {selected.partnershipStatus ?? 'not recorded'} · MIS {selected.misUniversityId}/{selected.misProgramId}</div>
              {selected.requirements.length === 0 ? <Empty title="No verified requirements recorded. Manual assessment required." /> : <RequirementLedger results={selected.requirements} preferenceBreakdown={selected.preferenceBreakdown} preferenceScore={selected.preferenceScore} />}
              {selected.sourceUrls.length > 0 && <div className="text-xs mt-2">Sources: {selected.sourceUrls.map((u, i) => <a key={i} href={u} target="_blank" rel="noreferrer" className="mr-2">[{i + 1}]</a>)}</div>}
              <div className="text-xs muted mt-1">Requirement verified: {selected.requirementVerifiedAt ? new Date(selected.requirementVerifiedAt).toLocaleDateString() : 'not verified'} · MIS synced: {selected.misSyncedAt ? new Date(selected.misSyncedAt).toLocaleDateString() : 'unknown'}</div>
            </Panel>
          </div>
        )}
      </div>
      {compare.length > 0 && (
        <Panel title={`Compare programs (${compare.length} of 4)`}>
          <Table>
            <thead><tr><th>Field</th>{compare.map((m) => <th key={m.misProgramId}>{m.programName}<div className="font-normal">{m.universityName}</div></th>)}</tr></thead>
            <tbody>
              {(['country', 'studyLevel', 'tuitionFee', 'eligibility', 'preferenceScore'] as const).map((k) => (
                <tr key={k}><td className="muted">{{ country: 'Country', studyLevel: 'Study level', tuitionFee: 'Tuition fee', eligibility: 'Eligibility', preferenceScore: 'Preference match' }[k]}</td>{compare.map((m) => <td key={m.misProgramId}>{k === 'eligibility' ? ELIGIBILITY_LABEL[m.eligibility] : String((m as any)[k] ?? 'Missing')}</td>)}</tr>
              ))}
            </tbody>
          </Table>
        </Panel>
      )}
    </div>
  );
}
