import React, { useMemo } from 'react';

const n = (v: number) => v.toFixed(1);

/** Barbs drawn as one path: each leaves the shaft and curves up to the feather's edge. */
function feather(length: number, width: number, barbs: number) {
  const edge = (t: number) => width * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.72)), 0.8);
  let lines = '';
  for (let i = 1; i < barbs; i++) {
    const t = 0.16 + (0.8 * i) / barbs;
    const tip = Math.min(0.995, t + 0.13);
    for (const side of [-1, 1]) lines += `M0 ${n(-t * length)}Q${n(side * edge(tip) * 0.55)} ${n(-(t + 0.02) * length)} ${n(side * edge(tip))} ${n(-tip * length)}`;
  }
  const points = Array.from({ length: 25 }, (_, i) => i / 24);
  const side = (s: number, list: number[]) => list.map((t) => `${n(s * edge(t))} ${n(-t * length)}`).join('L');
  return { lines, outline: `M${side(-1, points)}L${side(1, [...points].reverse())}Z`, shaft: `M0 0L0 ${n(-length)}` };
}

const LONG = ['open', 'verified', 'open', 'verified', 'verified', 'read', 'open', 'read', 'open'] as const;
const INK = { open: 'var(--rail-muted)', verified: 'var(--verified)', read: 'var(--ai-read)' };

/** The Plume as an engraving, used on the sign-in screens only. */
export function PlumeArt({ className, style }: { className?: string; style?: React.CSSProperties }) {
  const long = useMemo(() => feather(430, 46, 46), []);
  const short = useMemo(() => feather(215, 34, 26), []);
  return (
    <svg className={className} style={style} viewBox="-440 -450 880 480" aria-hidden="true" fill="none" strokeLinecap="round">
      {LONG.map((kind, i) => {
        const delay = `${i * 70}ms`;
        return (
          <g key={i} transform={`rotate(${-80 + i * 20})`} stroke={INK[kind]}>
            {kind === 'verified' && <path className="quill-fill" style={{ animationDelay: `${700 + i * 70}ms` }} d={long.outline} fill={INK[kind]} fillOpacity={0.2} stroke="none" />}
            <path d={long.lines} strokeWidth={0.9} opacity={kind === 'open' ? 0.55 : 0.85} className="quill-fill" style={{ animationDelay: `${300 + i * 70}ms` }} />
            <path d={long.outline} pathLength={1} className="quill" style={{ animationDelay: delay }} strokeWidth={1.3} />
            <path d={long.shaft} pathLength={1} className="quill" style={{ animationDelay: delay }} strokeWidth={2} />
          </g>
        );
      })}
      {Array.from({ length: 8 }, (_, i) => (
        <g key={i} transform={`rotate(${-70 + i * 20})`} stroke="var(--rail-ink)">
          <path className="quill-fill" style={{ animationDelay: `${600 + i * 50}ms` }} d={short.outline} fill="var(--rail)" stroke="none" />
          <path d={short.lines} strokeWidth={0.8} opacity={0.6} className="quill-fill" style={{ animationDelay: `${700 + i * 50}ms` }} />
          <path d={short.outline} pathLength={1} className="quill" style={{ animationDelay: `${450 + i * 50}ms` }} strokeWidth={1} />
          <path d={short.shaft} strokeWidth={1.4} className="quill-fill" style={{ animationDelay: `${600 + i * 50}ms` }} />
        </g>
      ))}
    </svg>
  );
}

/** Certificate-style guilloche rosette. */
export function Guilloche({ className, style }: { className?: string; style?: React.CSSProperties }) {
  const paths = useMemo(() => Array.from({ length: 9 }, (_, k) => {
    const pts: string[] = [];
    for (let i = 0; i <= 360; i++) {
      const a = (i / 360) * Math.PI * 2;
      const r = 300 + 88 * Math.sin(12 * a + (k * Math.PI) / 9) + 34 * Math.cos(5 * a - (k * Math.PI) / 9);
      pts.push(`${n(r * Math.cos(a))} ${n(r * Math.sin(a))}`);
    }
    return `M${pts.join('L')}Z`;
  }), []);
  return <svg className={className} style={style} viewBox="-430 -430 860 860" aria-hidden="true" fill="none" stroke="var(--rail-muted)" strokeWidth={0.7}>{paths.map((d, i) => <path key={i} d={d} />)}</svg>;
}

export function BrandMark({ size = 30 }: { size?: number }) {
  return (
    <svg viewBox="-28 -30 56 33" width={size} height={size * 0.6} aria-hidden="true">
      {[-66, -33, 0, 33, 66].map((a) => <path key={a} transform={`rotate(${a})`} d="M0 0C-7-9-6-21 0-27 6-21 7-9 0 0Z" fill="currentColor" opacity={a === 0 ? 1 : Math.abs(a) === 33 ? 0.8 : 0.5} />)}
    </svg>
  );
}
