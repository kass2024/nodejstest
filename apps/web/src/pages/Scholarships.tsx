import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { Panel, Loading, Empty, Table } from '../components/ui';
import { ELIGIBILITY_LABEL } from '../lib/types';

export default function Scholarships() {
  const list = useQuery({ queryKey: ['mis-scholarships'], queryFn: () => api<any[]>('/mis/scholarships') });
  return (
    <div className="space-y-4">
      <Panel>
        {list.isLoading ? <Loading /> : (list.data ?? []).length === 0 ? <Empty title="No scholarships available in the MIS cache. Run a MIS synchronization." /> : (
          <Table>
            <thead><tr><th>Scholarship</th><th>Funder</th><th>Country</th><th>Level</th><th>English requirement</th><th>Official link</th></tr></thead>
            <tbody>
              {(list.data ?? []).map((s) => (
                <tr key={s.mis_scholarship_id}>
                  <td className="font-semibold">{s.name}</td><td>{s.funder ?? 'Missing'}</td><td>{s.country ?? 'Missing'}</td><td>{s.study_level ?? 'Missing'}</td>
                  <td>{s.english_requirement ?? 'Missing'}</td><td>{s.official_url ? <a href={s.official_url} target="_blank" rel="noreferrer">Official page</a> : 'Missing'}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>
    </div>
  );
}
