import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { Panel, Loading, Empty } from '../components/ui';
import { Plume, plumeFromAssessment } from '../components/Plume';

export default function Assessments() {
  const list = useQuery({ queryKey: ['assessments'], queryFn: () => api<any[]>('/assessments') });
  return (
    <div className="space-y-4">
      <div className="flex gap-2"><Link className="btn" to="/assess/new">New AI Assessment</Link></div>
      <Panel title="All assessments">
        {list.isLoading ? <Loading /> : (list.data ?? []).length === 0 ? (
          <Empty title="No assessments yet. Start one from MIS Students." action={<Link className="btn" to="/assess/students">MIS Students</Link>} />
        ) : (
          <table className="ledger">
            <thead><tr><th>Plume</th><th>Reference</th><th>Student</th><th>MIS ref</th><th>Status</th><th>Updated</th><th></th></tr></thead>
            <tbody>
              {(list.data ?? []).map((a) => (
                <tr key={a.id}>
                  <td><Plume feathers={plumeFromAssessment(a)} size={26} /></td>
                  <td className="mono">{a.reference}</td>
                  <td>{a.studentSnapshot?.full_name ?? a.misStudentId}</td>
                  <td className="mono">{a.studentSnapshot?.reference_number ?? a.misStudentId}</td>
                  <td>{a.status.replace(/_/g, ' ')}</td>
                  <td>{new Date(a.updatedAt).toLocaleString()}</td>
                  <td className="flex gap-1"><Link className="btn btn-secondary" to={`/assess/${a.id}`}>Open</Link><Link className="btn btn-ghost" to={`/assess/${a.id}/results`}>Results</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </div>
  );
}
