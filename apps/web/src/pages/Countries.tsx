import React, { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { Panel, Loading } from '../components/ui';

export default function Countries() {
  const unis = useQuery({ queryKey: ['unis-all'], queryFn: () => api<any[]>('/mis/universities?search=') });
  const progs = useQuery({ queryKey: ['progs-all'], queryFn: () => api<any[]>('/mis/programs?limit=200') });
  const rows = useMemo(() => {
    const map = new Map<string, { country: string; universities: number; programs: number; tuitionKnown: number }>();
    for (const u of unis.data ?? []) {
      const code = u.country_code ?? 'UNKNOWN';
      const cur = map.get(code) ?? { country: u.country ?? code, universities: 0, programs: 0, tuitionKnown: 0 };
      cur.universities++; map.set(code, cur);
    }
    for (const p of progs.data ?? []) {
      const code = p.country_code ?? 'UNKNOWN';
      const cur = map.get(code) ?? { country: p.country ?? code, universities: 0, programs: 0, tuitionKnown: 0 };
      cur.programs++; if (p.tuition_fee != null) cur.tuitionKnown++; map.set(code, cur);
    }
    return Array.from(map.entries()).map(([code, v]) => ({ code, ...v })).sort((a, b) => b.universities - a.universities);
  }, [unis.data, progs.data]);

  return (
    <Panel title="Country comparison">
      <p className="text-xs muted mb-3">Values come from the MIS cache and verified enrichment. Empty values are marked missing, never estimated. Academic and immigration eligibility are kept separate.</p>
      {unis.isLoading ? <Loading /> : (
        <table className="ledger">
          <thead><tr><th>Country</th><th>Universities in MIS</th><th>Programs (sample of 200)</th><th>Tuition recorded</th><th>Verified tuition</th><th>Immigration / work info</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.code}><td>{r.country}</td><td>{r.universities}</td><td>{r.programs}</td><td>{r.tuitionKnown > 0 ? `${r.tuitionKnown} programs` : 'Missing'}</td><td>{r.tuitionKnown > 0 ? 'From MIS records' : 'Missing'}</td><td>Missing (official government source not yet verified)</td></tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}
