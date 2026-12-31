import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Link, useLocation, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { LayoutGrid, ClipboardList, Compass, FileText, ShieldCheck, Search, Sun, Moon, LogOut, Menu, Plus, Rows3, Rows4, UserRound, CornerDownLeft } from 'lucide-react';
import { AuthProvider, useAuth, can } from '../lib/auth';
import { api } from '../lib/api';
import Login from '../pages/Login';
import { ForgotPassword, ResetPassword } from '../pages/PasswordReset';
import { BrandMark } from '../components/PlumeArt';
import { Loading } from '../components/ui';

const Desk = lazy(() => import('../pages/Desk'));
const Students = lazy(() => import('../pages/Students'));
const Assessments = lazy(() => import('../pages/Assessments'));
const AssessmentWorkspace = lazy(() => import('../pages/AssessmentWorkspace'));
const Documents = lazy(() => import('../pages/Documents'));
const Profiles = lazy(() => import('../pages/Profiles'));
const Matching = lazy(() => import('../pages/Matching'));
const Scholarships = lazy(() => import('../pages/Scholarships'));
const Countries = lazy(() => import('../pages/Countries'));
const Explorer = lazy(() => import('../pages/Explorer'));
const Reports = lazy(() => import('../pages/Reports'));
const Govern = lazy(() => import('../pages/Govern'));
const Design = lazy(() => import('../pages/Design'));

const qc = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } });

interface Page { to: string; label: string; intro: string; perm?: string }
const WORKSPACES: { id: string; label: string; icon: typeof LayoutGrid; pages: Page[] }[] = [
  { id: 'desk', label: 'Desk', icon: LayoutGrid, pages: [{ to: '/desk', label: 'Dashboard', intro: 'What needs you now, and how the work is moving.' }] },
  { id: 'assess', label: 'Assess', icon: ClipboardList, pages: [
    { to: '/assess', label: 'All Assessments', intro: 'Every student file, with how much of it is complete and checked.' },
    { to: '/assess/new', label: 'New AI Assessment', intro: 'Find the student in the MIS to open their file.', perm: 'assessments:write' },
    { to: '/assess/students', label: 'MIS Students', intro: 'Read-only. Student records are managed in the MIS.' },
    { to: '/assess/documents', label: 'Document Center', intro: 'Documents belong to an assessment. Open one to upload or read them.' },
    { to: '/assess/profiles', label: 'Academic Profiles', intro: 'Qualifications and grades built from student documents.' },
  ] },
  { id: 'match', label: 'Match', icon: Compass, pages: [
    { to: '/match', label: 'University Matching', intro: 'Browse programs by country. Open an assessment to match them to a student.' },
    { to: '/match/scholarships', label: 'Scholarship Finder', intro: 'Scholarships recorded in the MIS. No award is guaranteed.' },
    { to: '/match/countries', label: 'Country Comparison', intro: 'Recorded values only. Anything unknown is marked missing, never estimated.' },
    { to: '/match/explorer', label: 'University Explorer', intro: 'Universities and programs synchronized from the MIS.' },
  ] },
  { id: 'publish', label: 'Publish', icon: FileText, pages: [{ to: '/publish/reports', label: 'Reports', intro: 'Approved reports, and drafts still in progress.' }] },
  { id: 'govern', label: 'Govern', icon: ShieldCheck, pages: [
    { to: '/govern/knowledge', label: 'Knowledge Base', intro: 'Approved sources the assistant may use to explain results.' },
    { to: '/govern/grading', label: 'Grading Systems', intro: 'Only approved rules can calculate a GPA.', perm: 'admin:grading' },
    { to: '/govern/mis', label: 'MIS Integration', intro: 'Connection to the MIS and the synchronized catalogue.', perm: 'admin:mis' },
    { to: '/govern/ai-usage', label: 'AI Usage Analytics', intro: 'What the AI was asked to do, and what it cost.', perm: 'admin:analytics' },
    { to: '/govern/users', label: 'User Management', intro: 'Staff accounts, roles, sessions and password resets.', perm: 'admin:users' },
    { to: '/govern/audit', label: 'Audit Logs', intro: 'Who did what, and when.', perm: 'audit:read' },
    { to: '/govern/settings', label: 'Settings', intro: 'Options for the whole organization.', perm: 'admin:settings' },
  ] },
];

function CommandBar({ pages, onClose }: { pages: Page[]; onClose: () => void }) {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  const students = useQuery({ queryKey: ['cmd-students', q], queryFn: () => api<any[]>(`/mis/students?search=${encodeURIComponent(q)}&limit=6`), enabled: q.length > 1, retry: false });
  const items = [
    ...pages.filter((p) => p.label.toLowerCase().includes(q.toLowerCase())).map((p) => ({ key: p.to, to: p.to, label: p.label, note: '', student: false })),
    ...(q.length > 1 ? students.data ?? [] : []).map((s: any) => ({ key: `s-${s.id}`, to: `/assess/new?student=${encodeURIComponent(s.id)}`, label: s.full_name ?? String(s.id), note: s.reference_number ?? String(s.id), student: true })),
  ];
  const go = (to: string) => { navigate(to); onClose(); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((v) => Math.min(items.length - 1, v + 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((v) => Math.max(0, v - 1)); }
    if (e.key === 'Enter' && items[active]) { e.preventDefault(); go(items[active].to); }
  };
  return (
    <dialog ref={ref} aria-label="Search" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className="p-0 w-[min(560px,calc(100vw-32px))] mt-[12vh] mb-auto mx-auto backdrop:bg-[rgba(9,22,44,0.5)]"
      style={{ background: 'var(--surface)', color: 'var(--ink)', border: '1px solid var(--line)', borderRadius: 'var(--radius-dialog)', boxShadow: 'var(--float)' }}>
      <div className="flex items-center gap-3 px-4 border-b border-[var(--line)]">
        <Search size={18} className="muted shrink-0" aria-hidden="true" />
        <input autoFocus className="flex-1 min-w-0 bg-transparent border-0 outline-none" style={{ height: 54, fontSize: 16, color: 'inherit', fontFamily: 'inherit' }} placeholder="Search students and pages" aria-label="Search students and pages"
          value={q} onChange={(e) => { setQ(e.target.value); setActive(0); }} onKeyDown={onKey} />
      </div>
      <div className="p-2 max-h-[50vh] overflow-y-auto">
        {items.map((item, i) => (
          <button key={item.key} onMouseEnter={() => setActive(i)} onClick={() => go(item.to)} className="w-full flex items-center gap-3 px-3 py-2.5 text-left text-sm cursor-pointer"
            style={{ border: 0, borderRadius: 2, font: 'inherit', background: i === active ? 'var(--surface-sunk)' : 'transparent', color: 'inherit' }}>
            {item.student ? <UserRound size={15} className="muted" aria-hidden="true" /> : <FileText size={15} className="muted" aria-hidden="true" />}
            <span className="flex-1 min-w-0 truncate">{item.label} <span className="muted">{item.note}</span></span>
            {i === active && <CornerDownLeft size={14} className="muted" aria-hidden="true" />}
          </button>
        ))}
        {students.isFetching && <div className="px-3 py-2 text-xs muted">Searching the MIS…</div>}
        {students.isError && <div className="px-3 py-2 text-xs muted">The MIS is not responding, so students cannot be searched right now.</div>}
        {!items.length && !students.isFetching && <div className="px-3 py-6 text-center muted">Nothing found for “{q}”.</div>}
      </div>
    </dialog>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const { user, permissions, logout } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [theme, setTheme] = useState<'light' | 'dark'>(() => (localStorage.getItem('parrot_theme') as 'light' | 'dark') || 'light');
  const [density, setDensity] = useState<'comfortable' | 'compact'>(() => (localStorage.getItem('parrot_density') as 'comfortable' | 'compact') || 'comfortable');
  const [cmdOpen, setCmdOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => { document.documentElement.setAttribute('data-theme', theme); localStorage.setItem('parrot_theme', theme); }, [theme]);
  useEffect(() => { document.documentElement.setAttribute('data-density', density); localStorage.setItem('parrot_density', density); }, [density]);
  useEffect(() => { setNavOpen(false); window.scrollTo(0, 0); }, [pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setCmdOpen(true); } if (e.key === 'Escape') setNavOpen(false); };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, []);

  const workspaces = WORKSPACES.map((w) => ({ ...w, pages: w.pages.filter((p) => !p.perm || can(permissions, p.perm)) })).filter((w) => w.pages.length);
  const ws = workspaces.find((w) => pathname.startsWith(`/${w.id}`)) ?? workspaces[0];
  const page = ws.pages.find((p) => p.to === pathname);
  const title = page?.label ?? 'Assessment workspace';
  useEffect(() => { document.title = `${title} | PARROT AI`; }, [title]);

  const status = useQuery({ queryKey: ['mis-status'], queryFn: () => api<any>('/admin/mis/status'), retry: false, enabled: can(permissions, 'admin:mis') });
  const conn = status.data?.connection;
  const counts = status.data?.counts;

  return (
    <div className="flex min-h-[100dvh]">
      <a href="#main" className="btn absolute left-2 -top-20 focus:top-2 z-[70]">Skip to content</a>
      <aside className="rail" data-open={navOpen || undefined}>
        <Link to="/desk" className="flex items-center gap-3 px-6 pt-6 pb-5 font-semibold" style={{ fontStretch: '116%', fontSize: 16 }}><BrandMark size={32} /> PARROT AI</Link>
        {can(permissions, 'assessments:write') && <Link to="/assess/new" className="rail-new"><Plus size={16} aria-hidden="true" /> New assessment</Link>}
        <nav aria-label="Main" className="px-3.5 flex-1">
          {workspaces.map((w) => {
            const Icon = w.icon;
            const active = ws.id === w.id;
            return (
              <div key={w.id}>
                <Link to={w.pages[0].to} className="rail-ws" data-active={active || undefined} aria-current={active && w.pages.length === 1 ? 'page' : undefined}><Icon size={17} aria-hidden="true" />{w.label}</Link>
                {active && w.pages.length > 1 && <div className="rail-pages">{w.pages.map((p) => <Link key={p.to} to={p.to} aria-current={pathname === p.to ? 'page' : undefined}>{p.label}</Link>)}</div>}
              </div>
            );
          })}
        </nav>
        <div className="px-6 py-4 mt-4 flex items-center gap-2" style={{ borderTop: '1px solid var(--rail-line)' }}>
          <div className="flex-1 min-w-0 text-[13px] leading-tight">
            <div className="font-semibold truncate">{user?.name}</div>
            <div className="truncate mt-0.5" style={{ color: 'var(--rail-muted)' }}>{user?.role.replace(/_/g, ' ')}</div>
          </div>
          <button className="icon-btn -mr-2" onClick={() => { logout(); navigate('/login'); }} aria-label="Sign out" title="Sign out"><LogOut size={16} /></button>
        </div>
      </aside>
      <div className="rail-scrim" onClick={() => setNavOpen(false)} />

      <div className="flex-1 min-w-0 flex flex-col">
        <main id="main" className="flex-1 min-w-0 w-full max-w-[1480px] mx-auto px-4 md:px-8 pt-5 pb-10">
          <div className="flex items-start gap-3 mb-6">
            <button className="icon-btn lg:hidden -ml-2 shrink-0" onClick={() => setNavOpen(true)} aria-label="Open menu" aria-expanded={navOpen}><Menu size={20} /></button>
            <div className="flex-1 min-w-0"><h1 className="mt-0.5">{title}</h1>{page && <p className="muted mt-1">{page.intro}</p>}</div>
            <div className="flex items-center gap-1 shrink-0">
              <button className="btn btn-ghost" onClick={() => setCmdOpen(true)} aria-label="Search students and pages"><Search size={15} aria-hidden="true" /><span className="hidden md:inline">Search</span><kbd className="hidden md:inline text-xs muted font-[inherit]">Ctrl K</kbd></button>
              <button className="icon-btn hidden sm:inline-grid" onClick={() => setDensity(density === 'comfortable' ? 'compact' : 'comfortable')} aria-label={density === 'comfortable' ? 'Use compact rows' : 'Use comfortable rows'} title={density === 'comfortable' ? 'Use compact rows' : 'Use comfortable rows'}>{density === 'comfortable' ? <Rows4 size={17} /> : <Rows3 size={17} />}</button>
              <button className="icon-btn" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} aria-label={theme === 'light' ? 'Use dark theme' : 'Use light theme'} title={theme === 'light' ? 'Use dark theme' : 'Use light theme'}>{theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}</button>
            </div>
          </div>
          <Suspense fallback={<Loading rows={5} />}>{children}</Suspense>
        </main>
        <footer className="border-t border-[var(--line)] px-4 md:px-8 py-2 text-xs flex flex-wrap gap-x-6 gap-y-1 items-center" style={{ background: 'var(--surface)' }} aria-label="System status">
          {can(permissions, 'admin:mis') && <>
            <span className="flex items-center gap-1.5"><span className="muted">MIS</span><strong>{conn?.status ?? 'unknown'}</strong></span>
            <span><span className="muted">Last sync</span> {conn?.last_sync_at ? new Date(conn.last_sync_at).toLocaleString() : 'never'}</span>
            {counts && <span className="muted">{Number(counts.universities).toLocaleString()} universities, {Number(counts.activePrograms).toLocaleString()} active programs</span>}
          </>}
          <span className="font-semibold ml-auto">Demonstration data</span>
        </footer>
      </div>
      {cmdOpen && <CommandBar pages={workspaces.flatMap((w) => w.pages)} onClose={() => setCmdOpen(false)} />}
    </div>
  );
}

function Protected({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-8 max-w-md"><Loading /></div>;
  if (!user) return <Navigate to="/login" replace />;
  return <Shell>{children}</Shell>;
}

export default function App() {
  return (
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/desk" element={<Protected><Desk /></Protected>} />
            <Route path="/assess" element={<Protected><Assessments /></Protected>} />
            <Route path="/assess/new" element={<Protected><AssessmentWorkspace mode="new" /></Protected>} />
            <Route path="/assess/students" element={<Protected><Students /></Protected>} />
            <Route path="/assess/documents" element={<Protected><Documents /></Protected>} />
            <Route path="/assess/profiles" element={<Protected><Profiles /></Protected>} />
            <Route path="/assess/:id" element={<Protected><AssessmentWorkspace mode="workspace" /></Protected>} />
            <Route path="/assess/:id/verify" element={<Protected><AssessmentWorkspace mode="verify" /></Protected>} />
            <Route path="/assess/:id/results" element={<Protected><AssessmentWorkspace mode="results" /></Protected>} />
            <Route path="/assess/:id/match" element={<Protected><Matching assessmentMode /></Protected>} />
            <Route path="/assess/:id/report" element={<Protected><AssessmentWorkspace mode="report" /></Protected>} />
            <Route path="/match" element={<Protected><Matching /></Protected>} />
            <Route path="/match/scholarships" element={<Protected><Scholarships /></Protected>} />
            <Route path="/match/countries" element={<Protected><Countries /></Protected>} />
            <Route path="/match/explorer" element={<Protected><Explorer /></Protected>} />
            <Route path="/publish/reports" element={<Protected><Reports /></Protected>} />
            <Route path="/govern/:page" element={<Protected><Govern /></Protected>} />
            <Route path="/design" element={<Suspense fallback={null}><Design /></Suspense>} />
            <Route path="*" element={<Navigate to="/desk" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
