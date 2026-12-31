import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { ErrorBox, Field, PasswordInput } from '../components/ui';
import { AuthLayout } from './AuthLayout';

const BackToSignIn = () => <Link to="/login" className="inline-block mt-5 text-[13px] font-semibold">Back to sign in</Link>;

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [result, setResult] = useState<{ emailEnabled: boolean } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try { setResult(await api('/auth/forgot-password', { json: { email: email.trim() }, retry: false })); }
    catch (err) { setError(err instanceof Error ? err.message : 'Request failed'); }
    finally { setBusy(false); }
  };

  if (result) {
    return result.emailEnabled ? (
      <AuthLayout title="Check your email" intro={`If ${email.trim()} has an account, a reset link is on its way. It works once and expires in 60 minutes.`}>
        <p className="muted">Nothing after a few minutes? Look in your spam folder, or ask your administrator for a link.</p><BackToSignIn />
      </AuthLayout>
    ) : (
      <AuthLayout title="Ask your administrator" intro="This system cannot send email yet, so no link was sent.">
        <p className="muted">An administrator can create a reset link for you under Govern, User Management.</p><BackToSignIn />
      </AuthLayout>
    );
  }
  return (
    <AuthLayout title="Reset your password" intro="Enter your account email to get a reset link.">
      <form onSubmit={submit}>
        <Field label="Email"><input className="input input-lg" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus autoComplete="username" /></Field>
        {error && <div className="mb-4"><ErrorBox message={error} /></div>}
        <button className="btn btn-lg w-full mt-1" disabled={busy}>{busy ? 'Requesting link…' : 'Request reset link'}</button>
      </form>
      <BackToSignIn />
    </AuthLayout>
  );
}

export function ResetPassword() {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError('');
    if (password !== again) { setError('The two passwords are different. Type the same one twice.'); return; }
    setBusy(true);
    try {
      await api('/auth/reset-password', { json: { token, password }, retry: false });
      await logout();
      navigate('/login', { replace: true, state: { passwordReset: true } });
    } catch (err) { setError(err instanceof Error ? err.message : 'Reset failed'); setBusy(false); }
  };

  if (!token) {
    return (
      <AuthLayout title="This link is incomplete" intro="Open the full link again, or request a new one.">
        <Link to="/forgot-password" className="btn btn-lg w-full">Request a new link</Link><BackToSignIn />
      </AuthLayout>
    );
  }
  return (
    <AuthLayout title="Choose a new password" intro="You will be signed out on all your devices.">
      <form onSubmit={submit}>
        <PasswordInput label="New password" hint="At least 8 characters." className="input-lg" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} maxLength={200} autoFocus autoComplete="new-password" />
        <PasswordInput label="Repeat new password" className="input-lg" value={again} onChange={(e) => setAgain(e.target.value)} required autoComplete="new-password" />
        {error && <div className="mb-4"><ErrorBox message={error} /></div>}
        <button className="btn btn-lg w-full mt-1" disabled={busy}>{busy ? 'Changing password…' : 'Change password'}</button>
      </form>
      {error && <Link to="/forgot-password" className="inline-block mt-5 mr-5 text-[13px] font-semibold">Request a new link</Link>}
      <BackToSignIn />
    </AuthLayout>
  );
}
