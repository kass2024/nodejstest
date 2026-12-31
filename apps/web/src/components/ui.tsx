import React, { useState } from 'react';
import { AlertTriangle, Eye, EyeOff, LoaderCircle } from 'lucide-react';

export function Panel({ title, children, className = '', actions }: { title?: string; children: React.ReactNode; className?: string; actions?: React.ReactNode }) {
  return (
    <section className={`panel min-w-0 ${className}`}>
      {(title || actions) && <div className="panel-head">{title && <h2>{title}</h2>}{actions}</div>}
      <div className="panel-body">{children}</div>
    </section>
  );
}

export function Table({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`table-wrap ${className}`}><table className="ledger">{children}</table></div>;
}

/** An unfilled plume: the place where evidence will go. */
export function Empty({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <div className="py-8 px-4 flex flex-col items-center text-center">
      <svg viewBox="-60 -62 120 66" width="92" height="50" aria-hidden="true" fill="none" stroke="var(--missing)" strokeWidth="1.2" strokeDasharray="1 4" strokeLinecap="round">
        {[-72, -48, -24, 0, 24, 48, 72].map((a) => <path key={a} transform={`rotate(${a})`} d="M0 0C-9-18-8-42 0-56 8-42 9-18 0 0Z" />)}
      </svg>
      <p className="muted mt-3 max-w-[46ch]">{title}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Loading({ rows = 3 }: { rows?: number }) {
  return <div className="space-y-3" role="status" aria-label="Loading">{Array.from({ length: rows }).map((_, i) => <div key={i} className="h-5 animate-pulse" style={{ background: 'var(--surface-sunk)', width: `${94 - (i % 3) * 14}%` }} />)}</div>;
}

export function ErrorBox({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-2 px-3 py-2.5 text-sm" style={{ border: '3px double var(--conflict)', background: 'var(--conflict-tint)', color: 'var(--conflict)' }} role="alert">
      <AlertTriangle size={16} className="shrink-0 mt-0.5" aria-hidden="true" /><span>{message}</span>
    </div>
  );
}

export function Busy({ label }: { label: string }) {
  return <div className="callout flex items-center gap-2" role="status"><LoaderCircle size={15} className="spin" aria-hidden="true" />{label}…</div>;
}

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block mb-3.5 min-w-0">
      <span className="block text-[13px] font-semibold mb-1.5">{label}</span>
      {children}
      {hint && <span className="block text-xs muted mt-1.5">{hint}</span>}
    </label>
  );
}

export function PasswordInput({ label, hint, className = '', ...input }: { label: string; hint?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const id = React.useId();
  const [shown, setShown] = useState(false);
  const [caps, setCaps] = useState(false);
  const note = caps ? 'Caps Lock is on.' : hint;
  return (
    <div className="mb-3.5 min-w-0">
      <label htmlFor={id} className="block text-[13px] font-semibold mb-1.5">{label}</label>
      <div className="relative">
        <input {...input} id={id} type={shown ? 'text' : 'password'} className={`input ${className}`} style={{ paddingRight: 48 }}
          autoCapitalize="none" spellCheck={false} aria-describedby={note ? `${id}-note` : undefined}
          onKeyUp={(e) => setCaps(e.getModifierState('CapsLock'))} onBlur={() => setCaps(false)} />
        <button type="button" className="icon-btn absolute right-0 top-0 muted" style={{ height: '100%', width: 44 }} onClick={() => setShown(!shown)}
          aria-label={shown ? 'Hide password' : 'Show password'} title={shown ? 'Hide password' : 'Show password'}>
          {shown ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
      {note && <span id={`${id}-note`} className="block text-xs muted mt-1.5">{note}</span>}
    </div>
  );
}

export function Tabs({ tabs, active, onChange }: { tabs: { id: string; label: string }[]; active: string; onChange: (id: string) => void }) {
  return (
    <div className="flex gap-1 border-b border-[var(--line)] mb-4 overflow-x-auto" role="tablist">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={active === t.id} onClick={() => onChange(t.id)} className="px-3 py-2 text-sm border-b-2 -mb-px"
          style={{ borderColor: active === t.id ? 'var(--action)' : 'transparent', fontWeight: active === t.id ? 600 : 400 }}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="stat"><span className="muted">{label}</span><span>{value}</span></div>;
}
