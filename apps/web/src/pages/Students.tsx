import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { RefreshCw, Search } from 'lucide-react';
import { api } from '../lib/api';
import { Panel, Loading, Empty, ErrorBox, Stat, Table } from '../components/ui';
import type { MisStudent } from '../lib/types';

export default function Students() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<MisStudent | null>(null);
  const students = useQuery({
    queryKey: ['mis-students', search],
    queryFn: () => api<MisStudent[]>(`/mis/students?search=${encodeURIComponent(search)}&limit=25`),
    retry: false,
  });

  const startAssessment = async (s: MisStudent) => {
    const created = await api<any>('/assessments', { json: { misStudentId: s.id, snapshot: s } });
    navigate(`/assess/${created.id}`);
  };

  const details: [string, React.ReactNode][] = selected ? [
    ['Reference', selected.reference_number ?? selected.id], ['Email', selected.email], ['Phone', selected.phone], ['Nationality', selected.nationality],
    ['Residence', selected.country_of_residence], ['Level', selected.preferred_study_level], ['Destinations', (selected.preferred_destinations ?? []).join(', ')],
    ['Intake', selected.preferred_intake], ['Retrieved', selected.retrieved_at ? new Date(selected.retrieved_at).toLocaleString() : 'Just now'],
  ] : [];

  return (
    <div className="grid lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
      <Panel actions={<>
        <span className="with-icon max-w-md"><Search size={15} aria-hidden="true" /><input className="input" placeholder="Name, reference or email" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search MIS students" /></span>
        <button className="btn btn-ghost" onClick={() => students.refetch()} disabled={students.isFetching}><RefreshCw size={14} className={students.isFetching ? 'spin' : ''} aria-hidden="true" />Refresh</button>
      </>}>
        {students.isLoading ? <Loading rows={6} /> : students.isError ? <ErrorBox message={(students.error as Error).message} /> : (students.data ?? []).length === 0 ? (
          <Empty title="No students found. Try another name or reference number." />
        ) : (
          <Table>
            <thead><tr><th>Name</th><th>Reference</th><th>Email</th><th>Destination</th><th>Level</th></tr></thead>
            <tbody>
              {(students.data ?? []).map((s) => (
                <tr key={s.id} onClick={() => setSelected(s)} aria-selected={selected?.id === s.id} style={{ cursor: 'pointer' }}>
                  <td><button className="row-link">{s.full_name ?? [s.first_name, s.last_name].filter(Boolean).join(' ')}</button></td>
                  <td className="mono">{s.reference_number ?? s.id}</td>
                  <td>{s.email ?? <span className="muted">Missing</span>}</td>
                  <td>{(s.preferred_destinations ?? []).join(', ') || <span className="muted">Missing</span>}</td>
                  <td>{s.preferred_study_level ?? <span className="muted">Missing</span>}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>
      <div className="lg:sticky lg:top-5">
        <Panel title={selected ? selected.full_name ?? 'Student' : 'Student details'}>
          {!selected ? <Empty title="Select a student to see their details and start an assessment." /> : (
            <>
              {details.map(([label, value]) => <Stat key={label} label={label} value={value || <span className="muted font-normal">Missing</span>} />)}
              <button className="btn btn-lg w-full mt-4" onClick={() => startAssessment(selected)}>Start assessment</button>
            </>
          )}
        </Panel>
      </div>
    </div>
  );
}
