import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { can, useAuth } from '../lib/auth';
import { Panel, Stat, Loading, Empty, ErrorBox, Table } from '../components/ui';
import { StatusBadge } from '../components/EvidenceThread';
import { Plume, plumeFromAssessment } from '../components/Plume';

const nameOf = (a: any) => a.studentSnapshot?.full_name ?? a.studentSnapshot?.first_name ?? a.misStudentId;
const nextStep = (a: any) => !a.academicProfile ? 'Documents to read' : !a.profileVerified ? 'Profile to verify' : !a.gpaResult ? 'GPA to calculate' : 'Ready for review';
const age = (iso: string) => {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  return days < 1 ? 'Updated today' : days === 1 ? 'Updated yesterday' : `Waiting ${days} days`;
};
const count = (v: unknown) => (v == null ? 'Missing' : Number(v).toLocaleString());

export default function Desk() {
  const { user, permissions } = useAuth();
  const seesOperations = can(permissions, 'admin:analytics');
  const analytics = useQuery({ queryKey: ['analytics'], queryFn: () => api<any>('/admin/analytics'), enabled: seesOperations });
  const assessments = useQuery({ queryKey: ['assessments'], queryFn: () => api<any[]>('/assessments') });
  const all = assessments.data ?? [];
  const waiting = all.filter((a) => a.status !== 'approved').sort((x, y) => String(x.updatedAt).localeCompare(String(y.updatedAt)));
  const a = analytics.data;

  return (
    <div className={`grid gap-5 items-start ${seesOperations ? 'xl:grid-cols-[minmax(0,1fr)_330px]' : ''}`}>
      <div className="space-y-5 min-w-0">
        <section className="panel">
          <div className="px-[18px] pt-6 pb-5 border-b border-[var(--line)]">
            <p className="muted">Hello, {user?.name}</p>
            <h2 className="display mt-1">{assessments.isLoading ? 'Checking your files' : waiting.length === 0 ? 'Nothing is waiting for you' : `${waiting.length} ${waiting.length === 1 ? 'file needs' : 'files need'} attention`}</h2>
          </div>
          {assessments.isError ? <div className="p-4"><ErrorBox message={(assessments.error as Error).message} /></div> : assessments.isLoading ? <div className="p-5"><Loading /></div> : waiting.length === 0 ? (
            <Empty title="Start an assessment by choosing a student from the MIS." action={<Link className="btn" to="/assess/students">Choose a student</Link>} />
          ) : waiting.slice(0, 12).map((x) => (
            <Link key={x.id} to={`/assess/${x.id}`} className="queue-row plain">
              <Plume feathers={plumeFromAssessment(x)} size={52} />
              <div className="min-w-0"><div className="font-semibold truncate">{nameOf(x)}</div><div className="text-xs muted truncate">{x.studentSnapshot?.reference_number ?? x.misStudentId}, {x.reference}</div></div>
              <div className="min-w-0"><div>{nextStep(x)}</div><div className="text-xs muted">{age(x.updatedAt)}</div></div>
              <ArrowRight size={17} className="muted" aria-hidden="true" />
            </Link>
          ))}
        </section>
        {all.length > 0 && (
          <Panel title="Recent assessments" actions={<Link to="/assess" className="text-[13px] font-semibold">See all</Link>}>
            <Table>
              <thead><tr><th>Student</th><th>Assessment</th><th>Updated</th><th>Status</th></tr></thead>
              <tbody>{all.slice(0, 8).map((x) => <tr key={x.id}><td><Link to={`/assess/${x.id}`} className="font-semibold">{nameOf(x)}</Link></td><td className="mono">{x.reference}</td><td>{new Date(x.updatedAt).toLocaleDateString()}</td><td><StatusBadge status={x.status} /></td></tr>)}</tbody>
            </Table>
          </Panel>
        )}
      </div>
      {seesOperations && (
        <div className="space-y-5">
          <Panel title="Operations">
            {analytics.isError ? <ErrorBox message={(analytics.error as Error).message} /> : !a ? <Loading rows={6} /> : <>
              <Stat label="Total assessments" value={count(a.totalAssessments)} />
              <Stat label="This month" value={count(a.thisMonth)} />
              <Stat label="Awaiting review" value={count(a.awaitingReview)} />
              <Stat label="Approved" value={count(a.approved)} />
              <Stat label="Documents processed" value={count(a.documentsProcessed)} />
              <Stat label="Programs evaluated" value={count(a.recommendedPrograms)} />
              <Stat label="AI calls that succeeded" value={a.successRate === null ? 'No calls yet' : `${a.successRate}%`} />
            </>}
          </Panel>
          {a && <Panel title="Catalogue and AI">
            <Stat label="Universities" value={count(a.universities)} />
            <Stat label="Programs" value={count(a.programs)} />
            <Stat label="Active programs" value={count(a.activePrograms)} />
            <Stat label="AI tokens" value={count(a.aiTokens)} />
            <Stat label="Estimated AI cost" value={a.aiCostUsd != null ? `$${Number(a.aiCostUsd).toFixed(2)}` : 'Missing'} />
            <Stat label="Monthly budget" value={a.monthlyBudgetUsd != null ? `$${a.monthlyBudgetUsd}` : 'Not set'} />
          </Panel>}
        </div>
      )}
    </div>
  );
}
