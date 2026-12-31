import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, apiBlob, uploadFile } from '../lib/api';
import { Panel, Loading, ErrorBox, Field, Tabs, Empty } from '../components/ui';
import { Plume, plumeFromAssessment } from '../components/Plume';
import { EvidenceBadge } from '../components/EvidenceThread';
import { GradeRibbon } from '../components/GradeRibbon';
import { AcademicTimeline } from '../components/Timeline';
import { RequirementLedger } from '../components/RequirementLedger';
import type { Assessment, DocumentRow, MatchResult } from '../lib/types';
import { ELIGIBILITY_LABEL } from '../lib/types';

const STAGES = ['Student', 'Documents', 'Verify', 'Assess and match', 'Approve'];

export default function AssessmentWorkspace({ mode }: { mode: 'new' | 'workspace' | 'verify' | 'results' | 'report' }) {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [activeTab, setActiveTab] = useState('overview');
  const [prefs, setPrefs] = useState<any>({});

  const assessment = useQuery({ queryKey: ['assessment', id], queryFn: () => api<Assessment>(`/assessments/${id}`), enabled: !!id });
  const documents = useQuery({ queryKey: ['documents', id], queryFn: () => api<DocumentRow[]>(`/documents?assessmentId=${id}`), enabled: !!id });
  const matches = useQuery({ queryKey: ['matches', id], queryFn: () => api<MatchResult[]>(`/assessments/${id}/program-matches`), enabled: !!id });
  const scholarships = useQuery({ queryKey: ['scholarships', id], queryFn: () => api<any[]>(`/assessments/${id}/scholarship-matches`), enabled: !!id });
  const report = useQuery({ queryKey: ['report', id], queryFn: () => api<any>(`/assessments/${id}/report`), enabled: !!id, retry: false });
  const studentResults = useQuery({ queryKey: ['new-student-search', studentSearch], queryFn: () => api<any[]>(`/mis/students?search=${encodeURIComponent(studentSearch)}&limit=8`), enabled: mode === 'new' && studentSearch.length > 1, retry: false });

  useEffect(() => { if (assessment.data) setPrefs(assessment.data.preferences ?? {}); }, [assessment.data?.id]);

  const a = assessment.data;
  const docs = documents.data ?? [];
  const ms = matches.data ?? [];

  const refresh = () => { qc.invalidateQueries({ queryKey: ['assessment', id] }); qc.invalidateQueries({ queryKey: ['documents', id] }); qc.invalidateQueries({ queryKey: ['matches', id] }); qc.invalidateQueries({ queryKey: ['scholarships', id] }); qc.invalidateQueries({ queryKey: ['report', id] }); };

  const run = async (label: string, fn: () => Promise<any>) => {
    setBusy(label); setError('');
    try { await fn(); refresh(); } catch (err) { setError(err instanceof Error ? err.message : 'Something went wrong'); }
    finally { setBusy(''); }
  };

  const startNew = async (student: any) => {
    await run('Creating assessment', async () => {
      const created = await api<any>('/assessments', { json: { misStudentId: student.id, snapshot: student } });
      navigate(`/assess/${created.id}`);
    });
  };

  const savePrefs = () => run('Saving', () => api(`/assessments/${id}`, { method: 'PATCH', json: { preferences: prefs } }));
  const upload = async (file: File) => {
    const fd = new FormData(); fd.append('assessmentId', id!); fd.append('file', file);
    await run(`Uploading ${file.name}`, () => uploadFile('/documents/upload', fd));
  };
  const processDoc = (docId: string) => run('Reading document with Gemini', () => api(`/documents/${docId}/process`, { method: 'POST' }));
  const processAll = async () => { for (const d of docs) { if (d.status === 'uploaded' || d.status === 'failed') await processDoc(d.id); } };
  const processAssessment = () => run('Calculating academic profile', () => api(`/assessments/${id}/process`, { method: 'POST' }));
  const verifyProfile = () => run('Verifying profile', () => api(`/assessments/${id}/verify`, { method: 'POST' }));
  const runMatch = () => run('Matching programs', () => api(`/assessments/${id}/match-programs`, { method: 'POST', json: {} }));
  const runScholarships = () => run('Matching scholarships', () => api(`/assessments/${id}/match-scholarships`, { method: 'POST' }));
  const analyseAndPropose = async () => {
    setBusy('Analysing documents and proposing programs'); setError('');
    try {
      await api(`/assessments/${id}/analyse`, { method: 'POST', json: {} });
      refresh();
      navigate(`/assess/${id}/results`);
    } catch (err) { setError(err instanceof Error ? err.message : 'Analysis failed'); }
    finally { setBusy(''); }
  };
  const genReport = () => run('Generating report', () => api(`/assessments/${id}/generate-report`, { method: 'POST' }));
  const approve = () => run('Approving report', () => api(`/assessments/${id}/report/approve`, { method: 'POST' }));
  const downloadPdf = async () => {
    try { const blob = await apiBlob(`/assessments/${id}/report/pdf`); const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = `parrot-report-${a?.reference ?? id}.pdf`; link.click(); URL.revokeObjectURL(url); }
    catch (err) { setError(err instanceof Error ? err.message : 'Download failed'); }
  };

  if (mode === 'new') {
    const preStudent = sp.get('student');
    return (
      <div className="space-y-4">
        <Panel title="1. Find MIS student">
          <p className="text-xs muted mb-2">Search the MIS by name, reference number or email. Students are never registered here.</p>
          <input className="input mb-2" placeholder="Search MIS students…" value={studentSearch} onChange={(e) => setStudentSearch(e.target.value)} aria-label="Search MIS students" />
          {preStudent && <div className="text-xs muted mb-2">Prefilled student id: {preStudent}</div>}
          {studentResults.isLoading && <Loading rows={2} />}
          {studentResults.isError && <ErrorBox message={(studentResults.error as Error).message} />}
          {(studentResults.data ?? []).map((s) => (
            <div key={s.id} className="flex items-center justify-between py-2 border-b border-[var(--line)] text-sm">
              <span>{s.full_name} <span className="muted">· {s.reference_number ?? s.id} · {s.email ?? 'no email'}</span></span>
              <button className="btn" onClick={() => startNew(s)}>Start assessment</button>
            </div>
          ))}
          {studentSearch.length > 1 && !studentResults.isLoading && (studentResults.data ?? []).length === 0 && <Empty title="No matching MIS student. Register the student in the MIS, then search again." />}
          {error && <div className="mt-2"><ErrorBox message={error} /></div>}
        </Panel>
      </div>
    );
  }

  if (!id || assessment.isLoading) return <Loading rows={5} />;
  if (assessment.isError || !a) return <ErrorBox message={(assessment.error as Error)?.message ?? 'Assessment not found'} />;

  const featherData = { ...a, documentsCount: docs.length, matchesCount: ms.length };
  const snapshot = a.studentSnapshot ?? {};
  const stageIndex = STAGES.indexOf(a.stage);
  const stage = mode === 'verify' ? 'Verify' : mode === 'results' || mode === 'report' ? 'Approve' : a.stage;

  const setStage = (s: string) => run('Updating stage', () => api(`/assessments/${id}`, { method: 'PATCH', json: { stage: s } }));

  return (
    <div className="space-y-4">
      <div className="panel p-4 flex flex-wrap items-center gap-4">
        <Plume feathers={plumeFromAssessment(featherData)} size={96} />
        <div className="flex-1 min-w-[220px]">
          <div className="text-lg font-semibold">{snapshot.full_name ?? a.misStudentId}</div>
          <div className="text-xs muted">MIS reference: <span className="mono">{snapshot.reference_number ?? a.misStudentId}</span> · Assessment {a.reference} · Retrieved {a.misRetrievedAt ? new Date(a.misRetrievedAt).toLocaleString() : '—'}</div>
          <div className="mt-2 flex flex-wrap gap-1">
            {STAGES.map((s, i) => (
              <button key={s} className="px-2 py-1 text-xs border rounded-field" onClick={() => setStage(s)}
                style={{ borderColor: s === stage ? 'var(--action)' : 'var(--line)', background: s === stage ? 'var(--action)' : 'transparent', color: s === stage ? 'var(--surface)' : 'var(--ink)', borderRadius: 2 }}>
                {i + 1}. {s}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {mode === 'verify' && <Link className="btn btn-ghost" to={`/assess/${id}`}>Back to workspace</Link>}
          <Link className="btn btn-ghost" to={`/assess/${id}/results`}>Results</Link>
          <Link className="btn btn-ghost" to={`/assess/${id}/match`}>Matching</Link>
          <Link className="btn btn-ghost" to={`/assess/${id}/report`}>Report</Link>
        </div>
      </div>
      {error && <ErrorBox message={error} />}
      {busy && <div className="text-sm" role="status" style={{ color: 'var(--ai-read)' }}>{busy}…</div>}

      {mode === 'workspace' && (
        <>
          <div className="grid lg:grid-cols-3 gap-4">
            <Panel title="2. Confirm student information" className="lg:col-span-2">
              <div className="grid sm:grid-cols-2 gap-x-6 text-sm">
                {[['Name', snapshot.full_name], ['Reference', snapshot.reference_number ?? snapshot.id], ['Email', snapshot.email], ['Phone', snapshot.phone], ['Nationality', snapshot.nationality], ['Residence', snapshot.country_of_residence], ['Preferred level', snapshot.preferred_study_level], ['Destinations', (snapshot.preferred_destinations ?? []).join(', ')], ['Intake', snapshot.preferred_intake]].map(([k, v]) => (
                  <div key={String(k)} className="flex justify-between py-1.5 border-b border-[var(--line)]"><span className="muted">{k}</span><span className="font-document">{v || 'Missing'}</span></div>
                ))}
              </div>
              <div className="text-xs muted mt-2">Minimal snapshot saved with MIS ID and retrieval time. Overrides below apply only to this assessment.</div>
            </Panel>
            <Panel title="3. Study objectives">
              <Field label="Target level"><input className="input" value={prefs.targetLevel ?? ''} onChange={(e) => setPrefs({ ...prefs, targetLevel: e.target.value })} placeholder="Master's" /></Field>
              <Field label="Field of study"><input className="input" value={prefs.fieldOfStudy ?? ''} onChange={(e) => setPrefs({ ...prefs, fieldOfStudy: e.target.value })} placeholder="Computer Science" /></Field>
              <Field label="Preferred countries (comma separated codes)"><input className="input" value={(prefs.countries ?? []).join(',')} onChange={(e) => setPrefs({ ...prefs, countries: e.target.value.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean) })} placeholder="CA,GB" /></Field>
              <Field label="Intake"><input className="input" value={prefs.intake ?? ''} onChange={(e) => setPrefs({ ...prefs, intake: e.target.value })} placeholder="Fall 2026" /></Field>
              <Field label="Budget"><input className="input" type="number" value={prefs.budget ?? ''} onChange={(e) => setPrefs({ ...prefs, budget: e.target.value ? Number(e.target.value) : undefined })} /></Field>
              <Field label="Budget currency"><input className="input" value={prefs.budgetCurrency ?? ''} onChange={(e) => setPrefs({ ...prefs, budgetCurrency: e.target.value })} placeholder="CAD" /></Field>
              <Field label="Grading rule"><select className="select" value={prefs.gradingRuleId ?? ''} onChange={(e) => setPrefs({ ...prefs, gradingRuleId: e.target.value })}><option value="">Choose approved rule…</option>{GRADING_RULES.map((r) => <option key={r.id} value={r.id}>{r.jurisdiction} — {r.educationSystem}</option>)}</select></Field>
              <button className="btn" onClick={savePrefs} disabled={!!busy}>Save objectives</button>
            </Panel>
          </div>

          <Panel title="4–5. Academic documents" actions={<button className="btn btn-secondary" onClick={processAll} disabled={!!busy || docs.length === 0}>Process uploaded documents</button>}>
            <label className="block border border-dashed border-[var(--line)] p-6 text-center mb-3 cursor-pointer" style={{ background: 'var(--surface-sunk)' }}>
              <input type="file" className="hidden" multiple accept=".pdf,.jpg,.jpeg,.png,.docx" onChange={(e) => { for (const f of Array.from(e.target.files ?? [])) upload(f); e.target.value = ''; }} />
              <span>Drop or choose documents — PDF, JPG, PNG, DOCX. Files are stored privately and scanned.</span>
            </label>
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <button className="btn" onClick={analyseAndPropose} disabled={!!busy || docs.length === 0}>Analyse &amp; propose programs</button>
              <span className="text-xs muted">Reads the uploaded documents, builds the academic profile, evaluates every program in the MIS and explains what to study.</span>
            </div>
            {docs.length === 0 ? <Empty title="No documents yet. Upload transcripts, certificates or English test results." /> : (
              <table className="ledger">
                <thead><tr><th>Document</th><th>Detected type</th><th>Status</th><th>Stage</th><th></th></tr></thead>
                <tbody>
                  {docs.map((d) => (
                    <tr key={d.id}>
                      <td>{d.filename}<div className="text-xs muted">{(d.size_bytes / 1024).toFixed(0)} KB · {d.mime_type}</div></td>
                      <td>{d.document_type ?? '—'}</td>
                      <td><EvidenceBadge state={d.status === 'ready_to_check' ? 'ai_read' : d.status === 'failed' ? 'conflict' : 'missing'} label={d.status.replace(/_/g, ' ')} /></td>
                      <td className="text-xs muted">{d.processing_stage ?? '—'}{d.error ? ` — ${d.error}` : ''}</td>
                      <td><button className="btn btn-ghost" onClick={() => processDoc(d.id)} disabled={!!busy}>Read with AI</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>

          <Panel title="6. Verification" actions={<Link className="btn btn-secondary" to={`/assess/${id}/verify`}>Open verification workspace</Link>}>
            <p className="text-sm">Check what the AI extracted against the original documents. Checks what the document says, not whether it is genuine.</p>
          </Panel>

          <Panel title="7–9. Academic assessment and matching" actions={<div className="flex gap-2"><button className="btn btn-secondary" onClick={processAssessment} disabled={!!busy}>Calculate profile</button><button className="btn btn-secondary" onClick={verifyProfile} disabled={!!busy}>Verify profile</button><button className="btn btn-secondary" onClick={runMatch} disabled={!!busy}>Match programs</button><button className="btn btn-secondary" onClick={runScholarships} disabled={!!busy}>Match scholarships</button></div>}>
            <ProfileSummary a={a} />
            {ms.length > 0 && <div className="mt-3 text-sm">{ms.length} program matches. <Link to={`/assess/${id}/results`}>See what to study</Link> · <Link to={`/assess/${id}/match`}>Open matching</Link></div>}
            {scholarships.data && scholarships.data.length > 0 && <div className="mt-1 text-sm">{scholarships.data.length} scholarship matches. <Link to="/match/scholarships">Open scholarship finder</Link></div>}
          </Panel>

          <Panel title="10–11. Report and approval" actions={<div className="flex gap-2"><button className="btn" onClick={genReport} disabled={!!busy}>Generate report</button><button className="btn btn-secondary" onClick={approve} disabled={!!busy || !report.data}>Approve report</button><button className="btn btn-ghost" onClick={downloadPdf} disabled={!report.data}>Download PDF</button></div>}>
            {report.data ? <div className="text-sm">Latest report version {report.data.version} — <strong>{report.data.status === 'approved' ? 'Approved' : 'Draft, not approved'}</strong>. <Link to={`/assess/${id}/report`}>Open report studio</Link></div> : <p className="muted text-sm">No report generated yet.</p>}
          </Panel>
        </>
      )}

      {mode === 'verify' && (
        <VerifyWorkspace id={id} docs={docs} busy={busy} onCorrect={(docId, fieldPath, value) => run('Saving correction', () => api(`/documents/${docId}/extraction`, { method: 'PATCH', json: { fieldPath, correctedValue: value } }))} />
      )}

      {mode === 'results' && (
        <ResultsDossier a={a} ms={ms} scholarships={scholarships.data ?? []} />
      )}

      {mode === 'report' && (
        <Panel title="Report studio" actions={<div className="flex gap-2"><button className="btn" onClick={genReport} disabled={!!busy}>Generate new version</button><button className="btn btn-secondary" onClick={approve} disabled={!!busy || !report.data}>Approve report</button><button className="btn btn-ghost" onClick={downloadPdf} disabled={!report.data}>Download PDF</button></div>}>
          {!report.data ? <Empty title="No report yet. Generate a report to preview it here." /> : (
            <div className="space-y-2">
              <div className="text-sm">Version {report.data.version} · <strong>{report.data.status === 'approved' ? 'Approved' : 'Draft, not approved'}</strong> · generated {new Date(report.data.createdAt).toLocaleString()}</div>
              {report.data.status !== 'approved' && <div className="text-xs" style={{ color: 'var(--conflict)' }}>Draft, not approved</div>}
              <div className="panel p-6" style={{ background: '#fff', color: '#10233F' }}>
                <div className="engraved p-6 mb-4" style={{ background: '#173A6B', color: '#fff' }}>
                  <div className="flex items-center gap-4"><Plume feathers={plumeFromAssessment(featherData)} size={72} /><div><div style={{ fontSize: 26 }}>Assessment report</div><div className="text-sm">{a.reference} · {snapshot.full_name}</div></div></div>
                </div>
                <h3>Executive summary</h3><p className="mt-1 mb-3">{a.summary || 'Summary not yet written.'}</p>
                <h3>Academic profile</h3>
                <ProfileSummary a={a} />
                <h3 className="mt-3">Program recommendations</h3>
                <table className="ledger mt-1"><thead><tr><th>University</th><th>Program</th><th>Country</th><th>Eligibility</th><th>Preference</th></tr></thead><tbody>{ms.slice(0, 15).map((m) => <tr key={m.misProgramId}><td>{m.universityName}</td><td>{m.programName}</td><td>{m.country ?? 'Missing'}</td><td>{ELIGIBILITY_LABEL[m.eligibility]}</td><td>{m.preferenceScore ?? '—'}</td></tr>)}</tbody></table>
                <p className="text-xs mt-4 muted">This assessment is preliminary and is not an official admission decision, formal credential evaluation, scholarship award or immigration decision.</p>
              </div>
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}

function ProfileSummary({ a }: { a: Assessment }) {
  const gpa = a.gpaResult;
  const prof = a.academicProfile;
  return (
    <div className="text-sm space-y-1">
      <div>Highest qualification: <strong>{prof?.highestLevel ?? 'Missing'}</strong></div>
      <div>GPA: <strong>{prof?.gpa ?? 'Missing'}{prof?.gpaScaleMax ? ` / ${prof.gpaScaleMax}` : ''}</strong>{prof?.percentage != null ? ` · ${prof.percentage}%` : ''}</div>
      {gpa && (
        <div className="text-xs muted">
          Rule: {gpa.ruleId ?? 'none'} v{gpa.ruleVersion ?? '-'} · {gpa.method ?? 'No approved rule'} · courses used {gpa.coursesUsed}, excluded {gpa.coursesExcluded}
          {gpa.requiresManualReview ? ` · Manual review required: ${gpa.reason ?? ''}` : ''}
        </div>
      )}
      {prof?.english?.testType && <div>English: {prof.english.testType} {prof.english.overall ?? ''}</div>}
      {a.progression?.pathways?.length > 0 && <div>Progression: {a.progression.pathways.join('; ')}</div>}
      <div className="text-xs muted">Profile verified: {a.profileVerified ? 'Yes' : 'No'}</div>
    </div>
  );
}

function VerifyWorkspace({ id, docs, busy, onCorrect }: { id: string; docs: DocumentRow[]; busy: string; onCorrect: (docId: string, fieldPath: string, value: unknown) => void }) {
  const [docId, setDocId] = useState<string | null>(docs[0]?.id ?? null);
  useEffect(() => { if (!docId && docs[0]) setDocId(docs[0].id); }, [docs]);
  const detail = useQuery({ queryKey: ['document-detail', docId], queryFn: () => api<any>(`/documents/${docId}`), enabled: !!docId });
  const doc = detail.data;
  const extraction = doc?.extractions?.[0] ? JSON.parse(doc.extractions[0].extraction) : null;
  const [editing, setEditing] = useState<{ path: string; value: string } | null>(null);

  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <Panel title="Original document">
        <div className="flex gap-2 mb-3 flex-wrap">
          {docs.map((d) => <button key={d.id} className="btn btn-ghost" onClick={() => setDocId(d.id)} style={{ borderColor: d.id === docId ? 'var(--action)' : undefined }}>{d.filename}</button>)}
        </div>
        {!docId ? <Empty title="No documents uploaded." /> : detail.isLoading ? <Loading /> : (
          <div className="panel p-4" style={{ background: '#fff', color: '#10233F', minHeight: 260 }}>
            <div className="text-xs muted">Stored file: {doc?.filename} · {doc?.mime_type}</div>
            <div className="mt-3 font-document" style={{ fontSize: 15 }}>{extraction?.qualification?.title ?? 'Document preview'}</div>
            <p className="text-xs mt-2 muted">The original file is stored privately and served through the API. Extracted values appear on the right.</p>
            <ul className="text-xs mt-2">
              {(extraction?.courses ?? []).slice(0, 12).map((c: any, i: number) => <li key={i}>{c.title} — {c.mark ?? 'missing'} {c.letter_grade ? `(${c.letter_grade})` : ''} {c.source_page ? `· page ${c.source_page}` : ''}</li>)}
            </ul>
          </div>
        )}
      </Panel>
      <Panel title="Extracted fields" actions={<span className="text-xs muted">Checks what the document says, not whether it is genuine.</span>}>
        {!extraction ? <Empty title="No extraction yet. Use “Read with AI” in the workspace." /> : (
          <div className="space-y-2 text-sm">
            {busy && <div className="text-xs" style={{ color: 'var(--ai-read)' }}>{busy}…</div>}
            {[['qualification.title', extraction.qualification?.title], ['qualification.level', extraction.qualification?.level], ['institution.name', extraction.institution?.name], ['reported_gpa', extraction.reported_gpa], ['test_type', extraction.test_type], ['overall_score', extraction.overall_score]].map(([path, value]) => (
              <div key={String(path)} className="flex items-center justify-between gap-2 py-1.5 border-b border-[var(--line)]">
                <span className="muted text-xs">{path}</span>
                {(editing && editing.path === path) ? (
                  <span className="flex gap-1">
                    <input className="input" value={(editing?.value ?? '')} onChange={(e) => setEditing({ path: String(path), value: e.target.value })} />
                    <button className="btn btn-secondary" onClick={() => { const v = (editing?.value ?? ''); const num = Number(v); onCorrect(docId!, String(path), v !== '' && !isNaN(num) ? num : v); setEditing(null); }}>Save</button>
                  </span>
                ) : (
                  <span className="flex items-center gap-2"><span className="font-document">{value === null || value === undefined ? 'Missing' : String(value)}</span><EvidenceBadge state={value == null ? 'missing' : 'ai_read'} label={value == null ? 'Missing' : 'To check'} /><button className="btn btn-ghost" onClick={() => setEditing({ path: String(path), value: value == null ? '' : String(value) })}>Edit</button></span>
                )}
              </div>
            ))}
            {(doc?.corrections ?? []).length > 0 && <div className="text-xs muted mt-2">Corrections recorded: {doc.corrections.length}. Original AI values are kept in the audit history.</div>}
          </div>
        )}
      </Panel>
    </div>
  );
}

function ResultsDossier({ a, ms, scholarships }: { a: Assessment; ms: MatchResult[]; scholarships: any[] }) {
  const prof = a.academicProfile;
  const courses = (a.gpaResult?.inputs ?? []).map((c: any) => ({ title: c.title, mark: c.mark, credits: c.credits, letterGrade: c.letterGrade, failed: c.passed === false, repeated: c.repeated }));
  const [section, setSection] = useState(ms.length ? 'proposal' : 'summary');
  const sections = [['proposal', 'What to study'], ['summary', 'Summary'], ['qualifications', 'Qualifications'], ['grades', 'Grades and GPA'], ['progression', 'Progression'], ['timeline', 'Timeline'], ['english', 'English'], ['matches', 'All programs'], ['scholarships', 'Scholarships'], ['next', 'Next steps']];
  const grouped = ms.reduce<Record<string, MatchResult[]>>((acc, m) => { (acc[m.eligibility] ??= []).push(m); return acc; }, {});
  return (
    <div className="grid lg:grid-cols-4 gap-4">
      <aside className="panel p-3 space-y-1 lg:sticky lg:top-4 self-start">
        {sections.map(([k, label]) => <button key={k} className="block w-full text-left px-2 py-1.5 text-sm" style={{ background: section === k ? 'var(--surface-sunk)' : 'transparent', borderRadius: 2 }} onClick={() => setSection(k)}>{label}</button>)}
      </aside>
      <div className="lg:col-span-3 space-y-4">
        <Panel>
          <div className="flex items-center gap-4"><Plume feathers={plumeFromAssessment({ ...a, documentsCount: 1, matchesCount: ms.length })} size={96} /><div><h2>{a.studentSnapshot?.full_name}</h2><div className="text-xs muted">Assessment {a.reference} · MIS {a.studentSnapshot?.reference_number ?? a.misStudentId} · {a.status}</div></div></div>
          <p className="mt-3 text-sm whitespace-pre-line">{a.summary || 'Plain-language summary has not been written yet. Use “Analyse & propose programs” in the workspace.'}</p>
        </Panel>
        {section === 'proposal' && (
          <Panel title="What to study — recommended programs">
            {ms.length === 0 ? <Empty title="No recommendations yet. Upload documents and use “Analyse & propose programs”." action={<Link className="btn" to={`/assess/${a.id}`}>Open workspace</Link>} /> : (
              <>
                <div className="text-xs muted mb-3">Ordered by eligibility first, then preference match. A preference score is not an admission probability. Mandatory requirements always come first in the ledger.</div>
                {(['meets_verified_requirements', 'potentially_eligible', 'conditionally_eligible', 'insufficient_information', 'requirements_not_met', 'manual_assessment_required'] as const).map((key) => {
                  const list = grouped[key] ?? [];
                  if (!list.length) return null;
                  return (
                    <div key={key} className="mb-4">
                      <h3 className="mb-1">{ELIGIBILITY_LABEL[key]} <span className="text-xs muted">({list.length})</span></h3>
                      {list.slice(0, 10).map((m) => (
                        <div key={m.misProgramId} className="py-2 border-b border-[var(--line)]">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="font-semibold text-sm">{m.universityName} — {m.programName}</div>
                              <div className="text-xs muted">{m.country ?? 'Country missing'} · {m.studyLevel ?? 'Level missing'} · preference {m.preferenceScore ?? 'not scored'} · MIS {m.misUniversityId}/{m.misProgramId}</div>
                            </div>
                            <EvidenceBadge state={m.eligibility === 'meets_verified_requirements' ? 'verified' : m.eligibility === 'requirements_not_met' ? 'conflict' : m.eligibility === 'insufficient_information' || m.eligibility === 'manual_assessment_required' ? 'missing' : 'ai_read'} label={ELIGIBILITY_LABEL[m.eligibility]} />
                          </div>
                          {m.explanation && <p className="text-sm mt-1">{m.explanation}</p>}
                          {m.missingInformation.length > 0 && <div className="text-xs mt-1" style={{ color: 'var(--missing)' }}>Missing: {m.missingInformation.join(', ')}</div>}
                          <div className="mt-1"><Link className="text-xs" to={`/assess/${a.id}/match`}>Open requirement ledger</Link></div>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </>
            )}
          </Panel>
        )}
        {section === 'summary' && <Panel title="Strengths and missing requirements"><ProfileSummary a={a} /><div className="text-xs muted mt-2">Every calculated figure opens to show its inputs, rule, version and source (see Grades and GPA).</div></Panel>}
        {section === 'qualifications' && <Panel title="Qualifications">{(prof?.highestLevel ? [prof.highestLevel] : []).map((q: string) => <div key={q} className="font-document">{q}</div>)}{!prof?.highestLevel && <Empty title="No qualification extracted. Upload and verify documents." />}</Panel>}
        {section === 'grades' && <Panel title="Grade Ribbon and GPA">{courses.length > 0 ? <GradeRibbon courses={courses} scaleMax={a.gpaResult?.gpaScaleMax ?? 100} /> : <Empty title="No courses extracted." />}<div className="mt-3"><ProfileSummary a={a} /></div></Panel>}
        {section === 'progression' && <Panel title="Progression">{a.progression ? <div className="text-sm">{a.progression.pathways?.join('; ')}<div className="text-xs muted mt-1">{a.progression.notes?.join(' ')}</div></div> : <Empty title="Progression not evaluated." />}</Panel>}
        {section === 'timeline' && <Panel title="Academic Timeline"><AcademicTimeline items={a.academicProfile?.timeline ?? []} gaps={a.gaps ?? []} /></Panel>}
        {section === 'english' && <Panel title="English">{a.englishResult ? <div className="text-sm">{a.englishResult.testType ?? 'No test'} — overall {a.englishResult.overall ?? 'Missing'}. {a.englishResult.notes?.join(' ')}</div> : <Empty title="No English qualification on file." />}</Panel>}
        {section === 'matches' && <Panel title="Recommended programs">{ms.length === 0 ? <Empty title="No program matches yet." action={<Link className="btn" to={`/assess/${a.id}/match`}>Run matching</Link>} /> : ms.slice(0, 20).map((m) => <div key={m.misProgramId} className="py-2 border-b border-[var(--line)] text-sm"><div className="font-semibold">{m.universityName} — {m.programName}</div><div className="text-xs muted">{m.country ?? 'Country missing'} · {ELIGIBILITY_LABEL[m.eligibility]} · preference {m.preferenceScore ?? 'not scored'} · MIS {m.misUniversityId}/{m.misProgramId}</div></div>)}</Panel>}
        {section === 'scholarships' && <Panel title="Scholarships">{scholarships.length === 0 ? <Empty title="No scholarship matches yet." /> : scholarships.map((s) => <div key={s.id} className="py-2 border-b border-[var(--line)] text-sm">{s.name} — {ELIGIBILITY_LABEL[s.eligibility as keyof typeof ELIGIBILITY_LABEL] ?? s.eligibility}</div>)}</Panel>}
        {section === 'next' && <Panel title="Next steps"><p className="text-sm">Review the verification workspace, confirm missing requirements, and approve the report when ready.</p><div className="flex gap-2 mt-2"><Link className="btn" to={`/assess/${a.id}/report`}>Report studio</Link><Link className="btn btn-ghost" to={`/assess/${a.id}/verify`}>Verification workspace</Link></div></Panel>}
      </div>
    </div>
  );
}

const GRADING_RULES = [
  { id: 'ke-8-4-4', jurisdiction: 'Kenya', educationSystem: 'Kenya 8-4-4 / CBC' },
  { id: 'rw-20', jurisdiction: 'Rwanda', educationSystem: 'Rwanda 20-point' },
  { id: 'ug-5', jurisdiction: 'Uganda', educationSystem: 'Uganda 5-point' },
  { id: 'tz-5', jurisdiction: 'Tanzania', educationSystem: 'Tanzania 5-point' },
  { id: 'in-10', jurisdiction: 'India', educationSystem: 'India 10-point CGPA' },
  { id: 'ng-5', jurisdiction: 'Nigeria', educationSystem: 'Nigeria 5-point' },
  { id: 'gh-4', jurisdiction: 'Ghana', educationSystem: 'Ghana 4-point' },
  { id: 'uk-class', jurisdiction: 'United Kingdom', educationSystem: 'United Kingdom honours' },
  { id: 'us-4', jurisdiction: 'United States', educationSystem: 'United States 4-point' },
  { id: 'ca-4', jurisdiction: 'Canada', educationSystem: 'Canada 4-point' },
];
