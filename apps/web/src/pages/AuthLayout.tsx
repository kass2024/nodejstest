import React from 'react';
import { BrandMark, Guilloche, PlumeArt } from '../components/PlumeArt';

export function AuthLayout({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <div className="auth">
      <div className="auth-art">
        <Guilloche className="absolute pointer-events-none" style={{ width: 'min(130%, 900px)', left: '50%', bottom: 0, transform: 'translate(-50%, 50%)', opacity: 0.2 }} />
        <PlumeArt className="absolute pointer-events-none" style={{ width: 'min(100%, 860px)', left: '50%', bottom: -18, transform: 'translateX(-50%)' }} />
        <div className="relative">
          <div className="flex items-center gap-3 font-semibold" style={{ fontStretch: '116%', fontSize: 17 }}><BrandMark size={34} /> PARROT AI</div>
          <div className="auth-tagline mt-9 max-w-[470px]">
            <p className="display">Intelligent academic assessment. Global education opportunities.</p>
          </div>
        </div>
      </div>
      <main className="auth-form">
        <div>
          <h1 className="display" style={{ fontSize: 30 }}>{title}</h1>
          {intro && <p className="muted mt-2" style={{ fontSize: 15 }}>{intro}</p>}
          <div className="mt-7">{children}</div>
        </div>
      </main>
    </div>
  );
}
