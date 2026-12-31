import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { Panel, Loading, Empty, ErrorBox } from '../components/ui';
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

  return (
    <div className="grid lg:grid-cols-3 gap-4">
      <div className="lg:col-span-2 space-y-3">
        <div className="flex gap-2">
          <input className="input" placeholder="Search name, reference, email…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search MIS students" />
          <button className="btn btn-ghost" onClick={() => students.refetch()}>Refresh</button>
        </div>
        <p className="text-xs muted">Read-only list. Student records are managed in the MIS. Click a row for details.</p>
        <Panel>
          {students.isLoading ? <Loading /> : students.isError ? <ErrorBox message={(students.error as Error).message} /> : (students.data ?? []).length === 0 ? (
            <Empty title="No students found. Search by name or reference number." />
          ) : (
            <table className="ledger">
              <thead><tr><th>Name</th><th>Reference</th><th>Email</th><th>Destination</th><th>Level</th></tr></thead>
              <tbody>
                {(students.data ?? []).map((s) => (
                  <tr key={s.id} onClick={() => setSelected(s)} style={{ cursor: 'pointer', background: selected?.id === s.id ? 'var(--surface-sunk)' : undefined }}>
                    <td>{s.full_name ?? [s.first_name, s.last_name].filter(Boolean).join(' ')}</td>
                    <td className="mono">{s.reference_number ?? s.id}</td>
                    <td>{s.email ?? '—'}</td>
                    <td>{(s.preferred_destinations ?? []).join(', ') || '—'}</td>
                    <td>{s.preferred_study_level ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      </div>
      <div>
        <Panel title="Inspector">
          {!selected ? <p className="muted text-sm">Select a student to see details.</p> : (
            <div className="space-y-2 text-sm">
              <div className="font-semibold">{selected.full_name}</div>
              <div className="text-xs muted">Managed in the MIS</div>
              <div>Reference: <span className="mono">{selected.reference_number ?? selected.id}</span></div>
              <div>Email: {selected.email ?? 'Missing'}</div>
              <div>Phone: {selected.phone ?? 'Missing'}</div>
              <div>Nationality: {selected.nationality ?? 'Missing'}</div>
              <div>Residence: {selected.country_of_residence ?? 'Missing'}</div>
              <div>Level: {selected.preferred_study_level ?? 'Missing'}</div>
              <div>Destinations: {(selected.preferred_destinations ?? []).join(', ') || 'Missing'}</div>
              <div>Intake: {selected.preferred_intake ?? 'Missing'}</div>
              <div>Retrieved: {selected.retrieved_at ? new Date(selected.retrieved_at).toLocaleString() : 'just now'}</div>
              <button className="btn mt-2" onClick={() => startAssessment(selected)}>Start assessment</button>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
