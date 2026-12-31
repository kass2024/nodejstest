import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { Panel, Loading, Empty, Table } from '../components/ui';

export default function Explorer() {
  const [search, setSearch] = useState('');
  const [level, setLevel] = useState('');
  const unis = useQuery({ queryKey: ['explorer-unis', search], queryFn: () => api<any[]>(`/mis/universities?search=${encodeURIComponent(search)}`) });
  const progs = useQuery({ queryKey: ['explorer-progs', level], queryFn: () => api<any[]>(`/mis/programs?limit=100${level ? `&level=${encodeURIComponent(level)}` : ''}`) });
  const levels = useQuery({ queryKey: ['explorer-levels'], queryFn: () => api<any[]>('/mis/programs?limit=200') });
  const uniqueLevels = Array.from(new Set((levels.data ?? []).map((p) => p.study_level).filter(Boolean))) as string[];

  return (
    <div className="grid lg:grid-cols-2 gap-5 items-start">
      <Panel title="Universities" actions={<span className="small">{(unis.data ?? []).length} found</span>}>
        <input className="input" aria-label="Search universities" placeholder="Search universities" value={search} onChange={(e) => setSearch(e.target.value)} />
        {unis.isLoading ? <Loading /> : (unis.data ?? []).length === 0 ? <Empty title="No universities found in the MIS cache." /> : (
          <Table><thead><tr><th>University</th><th>Country</th></tr></thead><tbody>{unis.data!.slice(0, 100).map((u) => <tr key={u.mis_university_id}><td className="font-semibold">{u.name}</td><td>{u.country ?? 'Missing'}</td></tr>)}</tbody></Table>
        )}
      </Panel>
      <Panel title="Programs" actions={<span className="small">First {(progs.data ?? []).length} shown</span>}>
        <select className="select" aria-label="Study level" value={level} onChange={(e) => setLevel(e.target.value)}><option value="">All study levels</option>{uniqueLevels.map((l) => <option key={l} value={l}>{l}</option>)}</select>
        {progs.isLoading ? <Loading /> : (
          <Table><thead><tr><th>Program</th><th>University</th><th>Level</th><th>Country</th></tr></thead><tbody>{progs.data!.slice(0, 100).map((p) => <tr key={p.mis_program_id}><td className="font-semibold">{p.name}</td><td>{p.university_name ?? 'Missing'}</td><td>{p.study_level ?? 'Missing'}</td><td>{p.country ?? 'Missing'}</td></tr>)}</tbody></Table>
        )}
      </Panel>
    </div>
  );
}
