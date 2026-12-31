import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { Plume, type FeatherState } from '../components/Plume';

const SIGNIN_FEATHERS: FeatherState[] = [
  { name: 'Identity', state: 'verified', fill: 1, length: 1, detail: 'Verified' },
  { name: 'Documents', state: 'ai_read', fill: 0.5, length: 1, detail: 'To check' },
  { name: 'Qualifications', state: 'verified', fill: 1, length: 1, detail: 'Verified' },
  { name: 'Grades', state: 'ai_read', fill: 0.6, length: 1, detail: 'To check' },
  { name: 'Progression', state: 'missing', fill: 0, length: 0.5, detail: 'Missing' },
  { name: 'Timeline', state: 'conflict', fill: 0.4, length: 0.8, detail: 'Conflict' },
  { name: 'English', state: 'verified', fill: 1, length: 1, detail: 'Verified' },
  { name: 'Requirements', state: 'ai_read', fill: 0.5, length: 0.9, detail: 'To check' },
];

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('infos@uniconnectadvisor.com');
  const [password, setPassword] = useState('Petero@1981');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try { await login(email, password); navigate('/desk'); }
    catch (err) { setError(err instanceof Error ? err.message : 'Sign-in failed'); }
    finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen grid md:grid-cols-2">
      <div className="engraved p-10 flex flex-col justify-center" style={{ background: 'var(--action)', color: 'var(--surface)' }}>
        <div className="flex justify-center"><Plume feathers={SIGNIN_FEATHERS} size={220} /></div>
        <h1 className="mt-6 text-center" style={{ color: 'var(--surface)', fontSize: 36 }}>PARROT AI</h1>
        <p className="text-center mt-1" style={{ color: 'var(--surface)' }}>Intelligent Academic Assessment. Global Education Opportunities.</p>
      </div>
      <div className="p-10 flex flex-col justify-center" style={{ background: 'var(--surface)' }}>
        <form onSubmit={submit} className="max-w-sm mx-auto w-full">
          <h2 className="mb-4">Sign in</h2>
          <label className="block mb-3"><span className="block text-xs muted mb-1">Email</span>
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          </label>
          <label className="block mb-3"><span className="block text-xs muted mb-1">Password</span>
            <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
          </label>
          {error && <div className="mb-3 text-sm" style={{ color: 'var(--conflict)' }} role="alert">{error}</div>}
          <button className="btn w-full justify-center" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          <p className="text-xs muted mt-4">Local demo accounts: admin@parrot.ai, counsellor@parrot.ai, reviewer@parrot.ai — password Parrot@2026.</p>
        </form>
      </div>
    </div>
  );
}
