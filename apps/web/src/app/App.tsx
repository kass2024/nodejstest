import React, { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Link, useLocation, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { LayoutGrid, ClipboardList, Compass, FileText, ShieldCheck, Search, Sun, Moon, LogOut } from 'lucide-react';
import { AuthProvider, useAuth, can } from '../lib/auth';
import { api } from '../lib/api';
import Login from '../pages/Login';
import Desk from '../pages/Desk';
import Students from '../pages/Students';
import Assessments from '../pages/Assessments';
import AssessmentWorkspace from '../pages/AssessmentWorkspace';
import Documents from '../pages/Documents';
import Profiles from '../pages/Profiles';
import Matching from '../pages/Matching';
import Scholarships from '../pages/Scholarships';
import Countries from '../pages/Countries';
import Explorer from '../pages/Explorer';
import Reports from '../pages/Reports';
import Govern from '../pages/Govern';
import Design from '../pages/Design';

const qc = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } });

const WORKSPACES = [
  { id: 'desk', label: 'Desk', icon: LayoutGrid, pages: [{ to: '/desk', label: 'Dashboard' }] },
  { id: 'assess', label: 'Assess', icon: ClipboardList, pages: [
    { to: '/assess/new', label: 'New AI Assessment' }, { to: '/assess', label: 'All Assessments' },
    { to: '/assess/students', label: 'MIS Students' }, { to: '/assess/documents', label: 'Document Center' }, { to: '/assess/profiles', label: 'Academic Profiles' },
  ] },
  { id: 'match', label: 'Match', icon: Compass, pages: [
    { to: '/match', label: 'University Matching' }, { to: '/match/scholarships', label: 'Scholarship Finder' },
    { to: '/match/countries', label: 'Country Comparison' }, { to: '/match/explorer', label: 'University Explorer' },
  ] },
  { id: 'publish', label: 'Publish', icon: FileText, pages: [{ to: '/publish/reports', label: 'Reports' }] },
  { id: 'govern', label: 'Govern', icon: ShieldCheck, pages: [
    { to: '/govern/knowledge', label: 'Knowledge Base' }, { to: '/govern/grading', label: 'Grading Systems' },
    { to: '/govern/mis', label: 'MIS Integration' }, { to: '/govern/ai-usage', label: 'AI Usage Analytics' },
    { to: '/govern/users', label: 'User Management' }, { to: '/govern/audit', label: 'Audit Logs' }, { to: '/govern/settings', label: 'Settings' },
  ] },
];

function Shell({ children }: { children: React.ReactNode }) {
  const { user, permissions, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [theme, setTheme] = useState<'light' | 'dark'>(() => (localStorage.getItem('parrot_theme') as 'light' | 'dark') || 'light');
  const [density, setDensity] = useState<'comfortable' | 'compact'>(() => (localStorage.getItem('parrot_density') as 'comfortable' | 'compact') || 'comfortable');
  const [cmdOpen, setCmdOpen] = useState(false);
  const [q, setQ] = useState('');

  useEffect(() => { document.documentElement.setAttribute('data-theme', theme); localStorage.setItem('parrot_theme', theme); }, [theme]);
  useEffect(() => { document.documentElement.setAttribute('data-density', density); localStorage.setItem('parrot_density', density); }, [density]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setCmdOpen(true); } if (e.key === 'Escape') setCmdOpen(false); };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, []);

  const ws = WORKSPACES.find((w) => location.pathname.startsWith(w.id === 'desk' ? '/desk' : `/${w.id}`)) ?? WORKSPACES[0];
  const status = useQuery({ queryKey: ['mis-status'], queryFn: () => api<any>('/admin/mis/status'), retry: false, enabled: can(permissions, 'admin:mis') });
  const conn = status.data?.connection;
  const counts = status.data?.counts;

  const allPages = WORKSPACES.flatMap((w) => w.pages);
  const studentSearch = useQuery({ queryKey: ['cmd-students', q], queryFn: () => api<any[]>(`/mis/students?search=${encodeURIComponent(q)}&limit=6`), enabled: cmdOpen && q.length > 1, retry: false });
  const pageMatches = allPages.filter((p) => p.label.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--ground)' }}>
      <div className="flex flex-1 min-h-0">
        <nav className="w-16 md:w-44 shrink-0 border-r border-[var(--line)] p-2 flex flex-col gap-1" style={{ background: 'var(--surface)' }} aria-label="Workspaces">
          <div className="px-2 py-2 font-semibold text-sm hidden md:block">PARROT AI</div>
          {WORKSPACES.map((w) => {
            const Icon = w.icon;
            const active = ws.id === w.id;
            return (
              <Link key={w.id} to={w.pages[0].to} className="flex items-center gap-2 px-2 py-2 text-sm rounded-field"
                style={{ background: active ? 'var(--surface-sunk)' : 'transparent', fontWeight: active ? 600 : 400, borderRadius: 2 }}
                aria-current={active ? 'page' : undefined}>
                <Icon size={16} aria-hidden="true" /><span className="hidden md:inline">{w.label}</span>
              </Link>
            );
          })}
          <div className="mt-auto flex flex-col gap-1">
            <button className="btn btn-ghost justify-center" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} aria-label="Toggle theme">{theme === 'light' ? <Moon size={14} /> : <Sun size={14} />}</button>
            <button className="btn btn-ghost justify-center" onClick={() => setDensity(density === 'comfortable' ? 'compact' : 'comfortable')} aria-label="Toggle density">{density === 'comfortable' ? 'C' : 'K'}</button>
            <button className="btn btn-ghost justify-center" onClick={() => { logout(); navigate('/login'); }} aria-label="Sign out"><LogOut size={14} /></button>
          </div>
        </nav>
        <aside className="w-48 shrink-0 border-r border-[var(--line)] p-3 hidden lg:block" style={{ background: 'var(--surface)' }} aria-label={`${ws.label} pages`}>
          <div className="text-xs muted mb-2">{ws.label}</div>
          {ws.pages.map((p) => (
            <Link key={p.to} to={p.to} className="block px-2 py-1.5 text-sm rounded-field"
              style={{ background: location.pathname === p.to ? 'var(--surface-sunk)' : 'transparent', fontWeight: location.pathname === p.to ? 600 : 400, borderRadius: 2 }}
              aria-current={location.pathname === p.to ? 'page' : undefined}>{p.label}</Link>
          ))}
          <div className="mt-6 text-xs muted">Signed in as<br /><strong>{user?.name}</strong><br />{user?.role.replace(/_/g, ' ')}</div>
        </aside>
        <main className="flex-1 min-w-0 p-4 md:p-6 overflow-x-hidden">
          <div className="flex items-center justify-between mb-4 gap-3">
            <h1>{ws.pages.find((p) => p.to === location.pathname)?.label ?? 'Assessment workspace'}</h1>
            <button className="btn btn-ghost" onClick={() => setCmdOpen(true)}><Search size={14} /> Search <span className="text-xs muted">Ctrl K</span></button>
          </div>
          {children}
        </main>
      </div>
      <footer className="border-t border-[var(--line)] px-4 py-1.5 text-xs flex flex-wrap gap-4 items-center" style={{ background: 'var(--surface)' }} aria-label="System status">
        <span>MIS: <strong style={{ color: conn?.status === 'connected' ? 'var(--verified)' : 'var(--ink-muted)' }}>{conn?.status ?? 'unknown'}</strong></span>
        <span>Last sync: {conn?.last_sync_at ? new Date(conn.last_sync_at).toLocaleString() : 'never'}</span>
        {counts && <span>{counts.universities} universities · {counts.activePrograms} active programs</span>}
        <span className="px-1.5 py-0.5 border border-[var(--ai-read)]" style={{ color: 'var(--ai-read)' }}>Demonstration data</span>
      </footer>

      {cmdOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-24" style={{ background: 'rgba(0,0,0,0.35)' }} onClick={() => setCmdOpen(false)}>
          <div className="panel w-full max-w-lg p-3" role="dialog" aria-label="Command bar" onClick={(e) => e.stopPropagation()}>
            <input autoFocus className="input mb-2" placeholder="Search MIS students, pages…" value={q} onChange={(e) => setQ(e.target.value)} />
            {pageMatches.length > 0 && <div className="text-xs muted mb-1">Pages</div>}
            {pageMatches.map((p) => <button key={p.to} className="block w-full text-left px-2 py-1.5 text-sm hover:bg-[var(--surface-sunk)]" onClick={() => { navigate(p.to); setCmdOpen(false); setQ(''); }}>{p.label}</button>)}
            {q.length > 1 && <div className="text-xs muted mt-2 mb-1">MIS students</div>}
            {(studentSearch.data ?? []).map((s: any) => (
              <button key={s.id} className="block w-full text-left px-2 py-1.5 text-sm hover:bg-[var(--surface-sunk)]"
                onClick={() => { navigate(`/assess/new?student=${encodeURIComponent(s.id)}`); setCmdOpen(false); setQ(''); }}>
                {s.full_name} <span className="muted">· {s.reference_number ?? s.id}</span>
              </button>
            ))}
            {studentSearch.isError && <div className="text-xs muted">MIS search unavailable.</div>}
          </div>
        </div>
      )}
    </div>
  );
}

function Protected({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-8">Loading…</div>;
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
            <Route path="/design" element={<Design />} />
            <Route path="*" element={<Navigate to="/desk" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
