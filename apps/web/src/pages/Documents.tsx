import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { Panel, Loading, Empty, Table } from '../components/ui';
import { EvidenceBadge } from '../components/EvidenceThread';

export default function Documents() {
  const assessments = useQuery({ queryKey: ['assessments'], queryFn: () => api<any[]>('/assessments') });
  return (
    <div className="space-y-4">
      <Panel>
        {assessments.isLoading ? <Loading /> : (assessments.data ?? []).length === 0 ? <Empty title="No assessments yet. Start one from MIS Students." action={<Link className="btn" to="/assess/students">MIS Students</Link>} /> : (
          <Table>
            <thead><tr><th>Assessment</th><th>Student</th><th>Status</th><th></th></tr></thead>
            <tbody>{(assessments.data ?? []).map((a) => <tr key={a.id}><td className="mono">{a.reference}</td><td>{a.studentSnapshot?.full_name ?? a.misStudentId}</td><td><EvidenceBadge state={a.profileVerified ? 'verified' : 'ai_read'} label={a.profileVerified ? 'Verified' : 'To check'} /></td><td><Link className="btn btn-secondary" to={`/assess/${a.id}`}>Open workspace</Link></td></tr>)}</tbody>
          </Table>
        )}
      </Panel>
    </div>
  );
}
