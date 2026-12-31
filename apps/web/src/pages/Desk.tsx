import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { Panel, Stat, Loading, Empty } from '../components/ui';
import { Plume, plumeFromAssessment } from '../components/Plume';

export default function Desk() {
  const navigate = useNavigate();
  const analytics = useQuery({ queryKey: ['analytics'], queryFn: () => api<any>('/admin/analytics') });
  const assessments = useQuery({ queryKey: ['assessments'], queryFn: () => api<any[]>('/assessments') });
  const queue = (assessments.data ?? []).filter((a) => a.status !== 'approved').slice(0, 12);
  const a = analytics.data;

  return (
    <div className="grid lg:grid-cols-3 gap-4">
      <div className="lg:col-span-2 space-y-4">
        <Panel title="What needs you now" actions={<Link className="btn" to="/assess/new">New assessment</Link>}>
          {assessments.isLoading ? <Loading /> : queue.length === 0 ? (
            <Empty title="No assessments are waiting. Start a new assessment from MIS Students." action={<Link className="btn" to="/assess/students">MIS Students</Link>} />
          ) : (
            <table className="ledger">
              <thead><tr><th>Plume</th><th>Student</th><th>MIS reference</th><th>Blocking</th><th>Owner</th><th></th></tr></thead>
              <tbody>
                {queue.map((asm) => {
                  const snap = asm.studentSnapshot ?? {};
                  const blocking = !asm.profileVerified ? 'Profile not verified' : !asm.gpaResult ? 'GPA not calculated' : 'Awaiting review';
                  return (
                    <tr key={asm.id}>
                      <td><Plume feathers={plumeFromAssessment({ ...asm, documentsCount: 0, matchesCount: 0 })} size={28} /></td>
                      <td>{snap.full_name ?? snap.first_name ?? asm.misStudentId}</td>
                      <td className="mono">{snap.reference_number ?? asm.misStudentId}</td>
                      <td>{blocking}</td>
                      <td className="muted">{asm.ownerId ?? '—'}</td>
                      <td><button className="btn btn-secondary" onClick={() => navigate(`/assess/${asm.id}`)}>Open</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </Panel>
        <Panel title="Recent assessments">
          {assessments.isLoading ? <Loading /> : (assessments.data ?? []).slice(0, 8).map((asm) => (
            <div key={asm.id} className="flex items-center justify-between py-2 border-b border-[var(--line)] text-sm">
              <Link to={`/assess/${asm.id}`}>{asm.reference} — {(asm.studentSnapshot?.full_name) ?? asm.misStudentId}</Link>
              <span className="muted">{asm.status.replace(/_/g, ' ')}</span>
            </div>
          ))}
        </Panel>
      </div>
      <div className="space-y-4">
        <Panel title="Operations ledger">
          {a ? (
            <>
              <Stat label="Total assessments" value={a.totalAssessments} />
              <Stat label="This month" value={a.thisMonth} />
              <Stat label="Awaiting review" value={a.awaitingReview} />
              <Stat label="Approved" value={a.approved} />
              <Stat label="Documents processed" value={a.documentsProcessed} />
              <Stat label="Recommended programs" value={a.recommendedPrograms} />
              <Stat label="Processing success rate" value={a.successRate === null ? 'No AI calls yet' : `${a.successRate}%`} />
            </>
          ) : <Loading />}
        </Panel>
        <Panel title="System strip">
          <Stat label="Synchronized universities" value={a?.universities ?? '—'} />
          <Stat label="Synchronized programs" value={a?.programs ?? '—'} />
          <Stat label="Active programs" value={a?.activePrograms ?? '—'} />
          <Stat label="AI tokens" value={a?.aiTokens ?? 0} />
          <Stat label="Estimated AI cost (USD)" value={a?.aiCostUsd != null ? `$${Number(a.aiCostUsd).toFixed(4)}` : '—'} />
          <Stat label="Monthly budget (USD)" value={a?.monthlyBudgetUsd ?? 'Not set'} />
        </Panel>
      </div>
    </div>
  );
}
