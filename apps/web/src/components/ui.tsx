import React from 'react';

export function Panel({ title, children, className = '', actions }: { title?: string; children: React.ReactNode; className?: string; actions?: React.ReactNode }) {
  return (
    <section className={`panel p-4 ${className}`}>
      {title && <div className="flex items-center justify-between mb-3"><h2>{title}</h2>{actions}</div>}
      {children}
    </section>
  );
}

export function Empty({ title, action }: { title: string; action?: React.ReactNode }) {
  return <div className="panel p-6 text-center"><div className="muted mb-3">{title}</div>{action}</div>;
}

export function Loading({ rows = 3 }: { rows?: number }) {
  return <div className="space-y-2">{Array.from({ length: rows }).map((_, i) => <div key={i} className="panel h-9 animate-pulse" />)}</div>;
}

export function ErrorBox({ message }: { message: string }) {
  return <div className="panel p-3 text-sm" style={{ borderColor: 'var(--conflict)', color: 'var(--conflict)' }} role="alert">{message}</div>;
}

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block mb-3">
      <span className="block text-xs muted mb-1">{label}</span>
      {children}
      {hint && <span className="block text-xs muted mt-1">{hint}</span>}
    </label>
  );
}

export function Tabs({ tabs, active, onChange }: { tabs: { id: string; label: string }[]; active: string; onChange: (id: string) => void }) {
  return (
    <div className="flex gap-1 border-b border-[var(--line)] mb-4" role="tablist">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={active === t.id} onClick={() => onChange(t.id)}
          className="px-3 py-2 text-sm border-b-2 -mb-px"
          style={{ borderColor: active === t.id ? 'var(--action)' : 'transparent', fontWeight: active === t.id ? 600 : 400 }}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="flex justify-between py-1.5 border-b border-[var(--line)] text-sm"><span className="muted">{label}</span><span className="mono font-semibold">{value}</span></div>;
}
