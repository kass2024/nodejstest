import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { StatusBadge } from '../components/EvidenceThread';
import { api } from '../lib/api';
import { Panel, Loading, Empty, Table } from '../components/ui';

export default function Reports() {
  const assessments = useQuery({ queryKey: ['assessments'], queryFn: () => api<any[]>('/assessments') });
  const approved = (assessments.data ?? []).filter((a) => a.status === 'approved');
  return (
    <div className="space-y-4">
      <Panel title="Approved reports">
        {assessments.isLoading ? <Loading /> : approved.length === 0 ? <Empty title="No approved reports yet. Approve an assessment to publish its report." /> : (
          <Table><thead><tr><th>Reference</th><th>Student</th><th>Approved</th><th></th></tr></thead><tbody>{approved.map((a) => <tr key={a.id}><td className="mono">{a.reference}</td><td>{a.studentSnapshot?.full_name ?? a.misStudentId}</td><td>{a.approvedAt ? new Date(a.approvedAt).toLocaleString() : '—'}</td><td><Link className="btn btn-secondary" to={`/assess/${a.id}/report`}>Open report</Link></td></tr>)}</tbody></Table>
        )}
      </Panel>
      <Panel title="All report files">
        {assessments.isLoading ? <Loading /> : <Table><thead><tr><th>Reference</th><th>Student</th><th>Status</th><th></th></tr></thead><tbody>{(assessments.data ?? []).map((a) => <tr key={a.id}><td className="mono">{a.reference}</td><td>{a.studentSnapshot?.full_name ?? a.misStudentId}</td><td><StatusBadge status={a.status} /></td><td><Link className="btn btn-ghost" to={`/assess/${a.id}/report`}>Report studio</Link></td></tr>)}</tbody></Table>}
      </Panel>
    </div>
  );
}
