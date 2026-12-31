import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { Panel, Loading, Empty, ErrorBox, Field, PasswordInput, Stat, Table, Busy } from '../components/ui';

export default function Govern() {
  const { page = 'mis' } = useParams();
  const qc = useQueryClient();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [form, setForm] = useState<any>({});

  const run = async (label: string, fn: () => Promise<any>) => {
    setBusy(label); setError('');
    try { await fn(); qc.invalidateQueries(); } catch (err) { setError(err instanceof Error ? err.message : 'Failed'); }
    finally { setBusy(''); }
  };

  if (page === 'mis') return <MisPage busy={busy} error={error} run={run} />;
  if (page === 'grading') return <GradingPage busy={busy} error={error} run={run} />;
  if (page === 'ai-usage') return <AiUsagePage />;
  if (page === 'audit') return <AuditPage />;
  if (page === 'users') return <UsersPage busy={busy} error={error} run={run} />;
  if (page === 'knowledge') return <KnowledgePage busy={busy} error={error} run={run} form={form} setForm={setForm} />;
  if (page === 'settings') return <SettingsPage busy={busy} error={error} run={run} />;
  return <Empty title="Unknown governance page." />;
}

function MisPage({ busy, error, run }: any) {
  const status = useQuery({ queryKey: ['mis-status'], queryFn: () => api<any>('/admin/mis/status') });
  const s = status.data;
  return (
    <div className="space-y-5">
      {error && <ErrorBox message={error} />}
      {busy && <Busy label={busy} />}
      <div className="grid lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-5 items-start">
        <Panel title="Connection" actions={<div className="flex flex-wrap gap-2">
          <button className="btn btn-ghost" onClick={() => run('Testing connection', () => api('/admin/mis/test-connection', { method: 'POST' }))}>Test connection</button>
          <button className="btn" onClick={() => run('Running incremental sync', () => api('/admin/mis/sync', { method: 'POST', json: { type: 'incremental' } }))}>Incremental sync</button>
          <button className="btn btn-secondary" onClick={() => run('Running full sync', () => api('/admin/mis/sync', { method: 'POST', json: { type: 'full' } }))}>Full sync</button>
        </div>}>
          {status.isLoading ? <Loading /> : !s ? <Empty title="MIS status unavailable." /> : (
            <>
              <Stat label="API URL" value={s.apiUrl} />
              <Stat label="Connection status" value={s.connection?.status ?? 'unknown'} />
              <Stat label="Live health" value={s.live ? 'Reachable' : 'Unreachable'} />
              <Stat label="Token" value={s.connection?.token ?? 'Not set'} />
              <Stat label="Last connected" value={s.connection?.last_connected_at ? new Date(s.connection.last_connected_at).toLocaleString() : 'never'} />
              <Stat label="Last synchronization" value={s.connection?.last_sync_at ? new Date(s.connection.last_sync_at).toLocaleString() : 'never'} />
              <Stat label="Last full reconciliation" value={s.connection?.last_full_sync_at ? new Date(s.connection.last_full_sync_at).toLocaleString() : 'never'} />
            </>
          )}
        </Panel>
        <Panel title="Cached catalogue">
          {s && <>
            <Stat label="Universities" value={s.counts.universities} />
            <Stat label="Programs" value={s.counts.programs} />
            <Stat label="Active programs" value={s.counts.activePrograms} />
            <Stat label="Students cached on demand" value={s.counts.students} />
          </>}
        </Panel>
      </div>
      <Panel title="Synchronization jobs">
        {s && (s.jobs ?? []).length === 0 ? <Empty title="No synchronization jobs yet." /> : (
          <Table><thead><tr><th>Job</th><th>Type</th><th>Status</th><th>Universities</th><th>Programs</th><th>Students</th><th>Started</th><th>Finished</th></tr></thead>
            <tbody>{(s?.jobs ?? []).map((j: any) => <tr key={j.id}><td className="mono">{j.id}</td><td>{j.type}</td><td>{j.status}</td><td>{j.universities_synced}</td><td>{j.programs_synced}</td><td>{j.students_synced}</td><td>{j.started_at ? new Date(j.started_at).toLocaleString() : '—'}</td><td>{j.finished_at ? new Date(j.finished_at).toLocaleString() : '—'}</td></tr>)}</tbody></Table>
        )}
      </Panel>
      <Panel title="Logs">
        {(s?.logs ?? []).slice(0, 20).map((l: any) => <div key={l.id} className="text-xs py-1 border-b border-[var(--line)]"><span className="mono">{new Date(l.created_at).toLocaleTimeString()}</span> [{l.level}] {l.message}</div>)}
      </Panel>
    </div>
  );
}

function GradingPage({ busy, error, run }: any) {
  const rules = useQuery({ queryKey: ['grading-rules'], queryFn: () => api<any[]>('/admin/grading-rules') });
  const enrich = useQuery({ queryKey: ['enrichments'], queryFn: () => api<any[]>('/admin/program-enrichments') });
  return (
    <div className="space-y-5">
      {error && <ErrorBox message={error} />}
      {busy && <Busy label={busy} />}
      <Panel title="Grading systems and rules">
        {rules.isLoading ? <Loading /> : (
          <Table><thead><tr><th>Rule</th><th>Jurisdiction</th><th>Scale</th><th>Method</th><th>Source</th><th>Verified</th><th>Version</th><th>Approved</th><th></th></tr></thead>
            <tbody>{(rules.data ?? []).map((r) => <tr key={r.id}><td>{r.educationSystem}</td><td>{r.jurisdiction}</td><td>{r.scaleMin}–{r.scaleMax}</td><td>{r.method}</td><td>{r.source}</td><td>{r.verifiedAt}</td><td>{r.version}</td><td>{r.approved ? 'Yes' : 'No'}</td><td>{!r.approved && <button className="btn btn-secondary" onClick={() => run('Approving rule', () => api(`/admin/grading-rules/${r.id}/approve`, { method: 'POST' }))}>Approve</button>}</td></tr>)}</tbody></Table>
        )}
      </Panel>
      <Panel title="Program requirement enrichments">
        {enrich.isLoading ? <Loading /> : (enrich.data ?? []).length === 0 ? <Empty title="No enrichments yet." /> : (
          <Table><thead><tr><th>Program</th><th>University</th><th>Requirements</th><th>Verified</th><th>Version</th></tr></thead>
            <tbody>{(enrich.data ?? []).map((e) => <tr key={e.id}><td>{e.program_name ?? e.mis_program_id}</td><td>{e.university_name ?? e.mis_university_id}</td><td>{(e.requirements ?? []).map((r: any) => r.label).join('; ')}</td><td>{e.verified_at ? new Date(e.verified_at).toLocaleDateString() : 'Not verified'}</td><td>{e.version}</td></tr>)}</tbody></Table>
        )}
      </Panel>
    </div>
  );
}

function AiUsagePage() {
  const usage = useQuery({ queryKey: ['ai-usage'], queryFn: () => api<any>('/admin/ai-usage') });
  const d = usage.data;
  return (
    <div className="space-y-5">
      <Panel>
        {usage.isLoading ? <Loading /> : !d ? <Empty title="No AI usage recorded yet." /> : (
          <>
            <Stat label="Monthly budget (USD)" value={d.monthlyBudgetUsd ?? 'Not set'} />
            <Table className="mt-4"><thead><tr><th>Model</th><th>Calls</th><th>Estimated cost (USD)</th></tr></thead><tbody>{(d.byModel ?? []).map((m: any) => <tr key={m.model}><td>{m.model}</td><td>{m.calls}</td><td>{Number(m.cost_usd).toFixed(4)}</td></tr>)}</tbody></Table>
            <Table className="mt-4"><thead><tr><th>Task</th><th>Model</th><th>Calls</th><th>Input tokens</th><th>Output tokens</th><th>Cost (USD)</th></tr></thead><tbody>{(d.byTask ?? []).map((t: any, i: number) => <tr key={i}><td>{t.task}</td><td>{t.model}</td><td>{t.calls}</td><td>{t.input_tokens}</td><td>{t.output_tokens}</td><td>{Number(t.cost_usd).toFixed(4)}</td></tr>)}</tbody></Table>
            <Table className="mt-4"><thead><tr><th>Time</th><th>Task</th><th>Model</th><th>Tokens</th><th>Cost</th><th>Success</th></tr></thead><tbody>{(d.logs ?? []).slice(0, 40).map((l: any) => <tr key={l.id}><td>{new Date(l.created_at).toLocaleString()}</td><td>{l.task}</td><td>{l.model}</td><td>{l.input_tokens + l.output_tokens}</td><td>{Number(l.estimated_cost_usd).toFixed(5)}</td><td>{l.success ? 'Yes' : 'No'}</td></tr>)}</tbody></Table>
          </>
        )}
      </Panel>
    </div>
  );
}

function AuditPage() {
  const logs = useQuery({ queryKey: ['audit'], queryFn: () => api<any>('/admin/audit-logs') });
  return (
    <div className="space-y-5">
      <Panel title="Accounts and system">
        {logs.isLoading ? <Loading /> : <Table><thead><tr><th>Time</th><th>User</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead><tbody>{(logs.data?.audit ?? []).map((l: any) => <tr key={l.id}><td>{new Date(l.created_at).toLocaleString()}</td><td>{l.user_id ?? '—'}</td><td>{l.action}</td><td>{l.entity_type ?? '—'} {l.entity_id ?? ''}</td><td className="text-xs">{l.details ?? ''}</td></tr>)}</tbody></Table>}
      </Panel>
      <Panel title="Assessment audit">
        {logs.isLoading ? <Loading /> : <Table><thead><tr><th>Time</th><th>Assessment</th><th>User</th><th>Action</th><th>Details</th></tr></thead><tbody>{(logs.data?.assessmentAudit ?? []).map((l: any) => <tr key={l.id}><td>{new Date(l.created_at).toLocaleString()}</td><td className="mono">{l.assessment_id}</td><td>{l.user_id ?? '—'}</td><td>{l.action}</td><td className="text-xs">{l.details ?? ''}</td></tr>)}</tbody></Table>}
      </Panel>
    </div>
  );
}

function UsersPage({ busy, error, run }: any) {
  const users = useQuery({ queryKey: ['users'], queryFn: () => api<any[]>('/admin/users') });
  const [form, setForm] = useState({ email: '', name: '', password: '', role: 'education_counsellor' });
  const [link, setLink] = useState<{ name: string; link: string; expiresAt: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const resetLink = (u: any) => { setLink(null); setCopied(false); run('Creating password link', async () => setLink({ name: u.name, ...(await api<any>(`/admin/users/${u.id}/reset-link`, { method: 'POST' })) })); };
  return (
    <div className="space-y-5">
      {error && <ErrorBox message={error} />}
      {busy && <Busy label={busy} />}
      {link && (
        <Panel title={`Password link for ${link.name}`} actions={<button className="btn btn-ghost" onClick={() => setLink(null)}>Close</button>}>
          <p className="mb-3">Send this link privately to {link.name}. Anyone who has it can set the password. It works once, until {new Date(link.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.</p>
          <div className="flex gap-2"><input className="input" readOnly value={link.link} aria-label="Password link" onFocus={(e) => e.target.select()} />
            <button className="btn" onClick={() => navigator.clipboard.writeText(link.link).then(() => setCopied(true), () => setCopied(false))}>{copied ? 'Copied' : 'Copy link'}</button></div>
        </Panel>
      )}
      <Panel title="Users">
        {users.isLoading ? <Loading /> : <Table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Active</th><th></th></tr></thead><tbody>{(users.data ?? []).map((u: any) => <tr key={u.id}><td className="font-semibold">{u.name}</td><td>{u.email}</td><td>{u.role.replace(/_/g, ' ')}</td><td>{u.active ? 'Yes' : 'No'}</td><td><div className="flex gap-2 justify-end"><button className="btn btn-secondary" disabled={!!busy || !u.active} onClick={() => resetLink(u)}>Password link</button><button className="btn btn-ghost" onClick={() => run('Revoking sessions', () => api(`/admin/users/${u.id}/revoke-sessions`, { method: 'POST' }))}>Revoke sessions</button></div></td></tr>)}</tbody></Table>}
      </Panel>
      <Panel title="Create user">
        <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-x-4">
          <Field label="Email"><input className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="Name"><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <PasswordInput label="Password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <Field label="Role"><select className="select" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>{['super_admin', 'administrator', 'senior_counsellor', 'education_counsellor', 'academic_reviewer', 'read_only'].map((r) => <option key={r} value={r}>{r.replace(/_/g, ' ')}</option>)}</select></Field>
        </div>
        <button className="btn" onClick={() => run('Creating user', () => api('/admin/users', { method: 'POST', json: form }).then(() => setForm({ email: '', name: '', password: '', role: 'education_counsellor' })))}>Create user</button>
      </Panel>
    </div>
  );
}

function KnowledgePage({ busy, error, run, form, setForm }: any) {
  const list = useQuery({ queryKey: ['knowledge'], queryFn: () => api<any[]>('/knowledge') });
  return (
    <div className="space-y-5">
      {error && <ErrorBox message={error} />}
      {busy && <Busy label={busy} />}
      <Panel>
        {list.isLoading ? <Loading /> : (list.data ?? []).length === 0 ? <Empty title="No knowledge entries yet." /> : (
          <Table><thead><tr><th>Title</th><th>Country</th><th>Source</th><th>Verified</th><th>Approved</th><th></th></tr></thead>
            <tbody>{(list.data ?? []).map((k: any) => <tr key={k.id}><td>{k.title}</td><td>{k.country ?? '—'}</td><td>{k.source_organization ?? '—'}</td><td>{k.verified ? 'Yes' : 'No'}</td><td>{k.approved ? 'Yes' : 'No'}</td><td>{!k.approved && <button className="btn btn-secondary" onClick={() => run('Verifying knowledge', () => api(`/knowledge/${k.id}/verify`, { method: 'POST' }))}>Verify and approve</button>}</td></tr>)}</tbody></Table>
        )}
      </Panel>
      <Panel title="Import knowledge">
        <div className="grid sm:grid-cols-2 gap-x-4">
          <Field label="Title"><input className="input" value={form.title ?? ''} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          <Field label="Country code"><input className="input" value={form.country ?? ''} onChange={(e) => setForm({ ...form, country: e.target.value })} /></Field>
          <Field label="Source organisation"><input className="input" value={form.sourceOrganization ?? ''} onChange={(e) => setForm({ ...form, sourceOrganization: e.target.value })} /></Field>
          <Field label="Official URL"><input className="input" value={form.officialUrl ?? ''} onChange={(e) => setForm({ ...form, officialUrl: e.target.value })} /></Field>
        </div>
        <Field label="Content"><textarea className="textarea" rows={4} value={form.content ?? ''} onChange={(e) => setForm({ ...form, content: e.target.value })} /></Field>
        <button className="btn" onClick={() => run('Importing knowledge', () => api('/knowledge/import', { method: 'POST', json: form }))}>Import</button>
      </Panel>
    </div>
  );
}

function SettingsPage({ busy, error, run }: any) {
  const settings = useQuery({ queryKey: ['settings'], queryFn: () => api<Record<string, string>>('/admin/settings') });
  const [draft, setDraft] = useState<Record<string, string>>({});
  React.useEffect(() => { if (settings.data) setDraft(settings.data); }, [settings.data]);
  return (
    <Panel className="max-w-2xl">
      {error && <ErrorBox message={error} />}
      {busy && <Busy label={busy} />}
      {settings.isLoading ? <Loading /> : Object.entries(draft).map(([k, v]) => (
        <Field key={k} label={k.replace(/([A-Z])/g, (c) => ` ${c.toLowerCase()}`).replace(/^./, (c) => c.toUpperCase())}><input className="input" value={v} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} /></Field>
      ))}
      <button className="btn" onClick={() => run('Saving settings', () => api('/admin/settings', { method: 'PATCH', json: draft }))}>Save settings</button>
    </Panel>
  );
}
