import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { ErrorBox, Field, PasswordInput } from '../components/ui';
import { AuthLayout } from './AuthLayout';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const wasReset = Boolean((useLocation().state as { passwordReset?: boolean } | null)?.passwordReset);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try { await login(email.trim(), password); navigate('/desk'); }
    catch (err) { setError(err instanceof Error ? err.message : 'Sign-in failed'); }
    finally { setBusy(false); }
  };

  return (
    <AuthLayout title="Sign in" intro="Use your PARROT AI staff account.">
      <form onSubmit={submit}>
        {wasReset && !error && <div className="callout mb-4" role="status">Password changed. Sign in with your new password.</div>}
        <Field label="Email"><input className="input input-lg" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus autoComplete="username" /></Field>
        <PasswordInput label="Password" className="input-lg" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
        <div className="flex justify-end -mt-1 mb-4"><Link to="/forgot-password" className="text-[13px] font-semibold">Forgot password?</Link></div>
        {error && <div className="mb-4"><ErrorBox message={error} /></div>}
        <button className="btn btn-lg w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </AuthLayout>
  );
}
