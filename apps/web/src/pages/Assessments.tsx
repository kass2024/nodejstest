import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { Panel, Loading, Empty, Table } from '../components/ui';
import { StatusBadge } from '../components/EvidenceThread';
import { Plume, plumeFromAssessment } from '../components/Plume';

export default function Assessments() {
  const list = useQuery({ queryKey: ['assessments'], queryFn: () => api<any[]>('/assessments') });
  return (
    <div className="space-y-4">
      <Panel>
        {list.isLoading ? <Loading /> : (list.data ?? []).length === 0 ? (
          <Empty title="No assessments yet. Start one from MIS Students." action={<Link className="btn" to="/assess/students">MIS Students</Link>} />
        ) : (
          <Table>
            <thead><tr><th>File</th><th>Reference</th><th>Student</th><th>MIS ref</th><th>Status</th><th>Updated</th><th></th></tr></thead>
            <tbody>
              {(list.data ?? []).map((a) => (
                <tr key={a.id}>
                  <td><Plume feathers={plumeFromAssessment(a)} size={48} /></td>
                  <td className="mono">{a.reference}</td>
                  <td className="font-semibold">{a.studentSnapshot?.full_name ?? a.misStudentId}</td>
                  <td className="mono">{a.studentSnapshot?.reference_number ?? a.misStudentId}</td>
                  <td><StatusBadge status={a.status} /></td>
                  <td>{new Date(a.updatedAt).toLocaleString()}</td>
                  <td><div className="flex gap-2 justify-end"><Link className="btn btn-secondary" to={`/assess/${a.id}`}>Open</Link><Link className="btn btn-ghost" to={`/assess/${a.id}/results`}>Results</Link></div></td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>
    </div>
  );
}
