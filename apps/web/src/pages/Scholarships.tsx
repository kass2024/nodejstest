import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { Panel, Loading, Empty } from '../components/ui';
import { ELIGIBILITY_LABEL } from '../lib/types';

export default function Scholarships() {
  const list = useQuery({ queryKey: ['mis-scholarships'], queryFn: () => api<any[]>('/mis/scholarships') });
  return (
    <div className="space-y-4">
      <Panel title="Scholarship finder">
        <p className="text-xs muted mb-3">Scholarships come from the MIS where available. Requirements are shown with their source and verification date. No award is guaranteed.</p>
        {list.isLoading ? <Loading /> : (list.data ?? []).length === 0 ? <Empty title="No scholarships available in the MIS cache. Run a MIS synchronization." /> : (
          <table className="ledger">
            <thead><tr><th>Scholarship</th><th>Funder</th><th>Country</th><th>Level</th><th>English requirement</th><th>Official link</th></tr></thead>
            <tbody>
              {(list.data ?? []).map((s) => (
                <tr key={s.mis_scholarship_id}>
                  <td>{s.name}</td><td>{s.funder ?? 'Missing'}</td><td>{s.country ?? 'Missing'}</td><td>{s.study_level ?? 'Missing'}</td>
                  <td>{s.english_requirement ?? 'Missing'}</td><td>{s.official_url ? <a href={s.official_url} target="_blank" rel="noreferrer">Official page</a> : 'Missing'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </div>
  );
}
