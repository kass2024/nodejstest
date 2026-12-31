import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { Panel, Loading, Empty, Table } from '../components/ui';
import { EvidenceBadge } from '../components/EvidenceThread';

export default function Profiles() {
  const assessments = useQuery({ queryKey: ['assessments'], queryFn: () => api<any[]>('/assessments') });
  const withProfiles = (assessments.data ?? []).filter((a) => a.academicProfile);
  return (
    <Panel>
      {assessments.isLoading ? <Loading /> : withProfiles.length === 0 ? <Empty title="No academic profiles yet. Process an assessment to build one." /> : (
        <Table>
          <thead><tr><th>Student</th><th>Assessment</th><th>Highest level</th><th>GPA</th><th>Grading rule</th><th>Verified</th><th></th></tr></thead>
          <tbody>{withProfiles.map((a) => (
            <tr key={a.id}><td>{a.studentSnapshot?.full_name ?? a.misStudentId}</td><td className="mono">{a.reference}</td><td>{a.academicProfile?.highestLevel ?? 'Missing'}</td>
              <td>{a.academicProfile?.gpa ?? 'Missing'}{a.academicProfile?.gpaScaleMax ? ` / ${a.academicProfile.gpaScaleMax}` : ''}</td><td>{a.academicProfile?.gradingRuleId ?? 'None'}</td>
              <td><EvidenceBadge state={a.profileVerified ? 'verified' : 'ai_read'} label={a.profileVerified ? 'Verified' : 'To check'} /></td><td><Link className="btn btn-secondary" to={`/assess/${a.id}/results`}>Results</Link></td></tr>
          ))}</tbody>
        </Table>
      )}
    </Panel>
  );
}
