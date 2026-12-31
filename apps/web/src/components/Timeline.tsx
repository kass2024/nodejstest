import React from 'react';

export interface TimelineItem { type: 'study' | 'work' | 'language_test'; label: string; start: string; end?: string | null; documented?: boolean }
export interface TimelineGap { start: string; end: string; months: number; classification: string; note: string }

function t(s: string) { return new Date(s).getTime(); }

export function AcademicTimeline({ items, gaps, onSelectGap }: { items: TimelineItem[]; gaps: TimelineGap[]; onSelectGap?: (gap: TimelineGap) => void }) {
  const all = [...items.map((i) => [t(i.start), i.end ? t(i.end) : t(i.start)]), ...gaps.map((g) => [t(g.start), t(g.end)])].flat();
  const min = Math.min(...all, Date.now() - 10 * 365 * 86400000);
  const max = Math.max(...all, Date.now());
  const span = Math.max(1, max - min);
  const pct = (v: number) => ((v - min) / span) * 100;
  const tracks: TimelineItem['type'][] = ['study', 'work', 'language_test'];

  return (
    <div className="panel p-4">
      <div className="relative" style={{ height: 150 }}>
        {tracks.map((tr, idx) => (
          <div key={tr} className="absolute left-0 right-0" style={{ top: idx * 46 }}>
            <div className="text-xs muted" style={{ marginBottom: 4 }}>{tr.replace('_', ' ')}</div>
            <div style={{ height: 1, background: 'var(--line)' }} />
            {items.filter((i) => i.type === tr).map((i, k) => {
              const s = pct(t(i.start)); const e = i.end ? pct(t(i.end)) : Math.min(100, s + 2);
              return (
                <div key={k} title={`${i.label} (${i.start}${i.end ? ' to ' + i.end : ''})`}
                  className="absolute top-1 flex items-center px-1 text-xs overflow-hidden"
                  style={{ left: `${s}%`, width: `${Math.max(1.5, e - s)}%`, height: 26, background: tr === 'study' ? 'var(--surface-sunk)' : tr === 'work' ? 'var(--ground)' : 'var(--ai-read-tint)', border: '1px solid var(--line)', borderRadius: 2 }}>
                  {i.label}
                </div>
              );
            })}
          </div>
        ))}
        {gaps.map((g, k) => {
          const s = pct(t(g.start)); const e = pct(t(g.end));
          return (
            <button key={k} onClick={() => onSelectGap?.(g)} title={`${g.note} (${g.months} months, ${g.classification})`}
              className="absolute hatch text-xs border border-dashed border-[var(--missing)] px-1"
              style={{ left: `${s}%`, width: `${Math.max(1.5, e - s)}%`, top: 96, height: 32 }}>
              {g.months}m gap
            </button>
          );
        })}
      </div>
      <div className="flex justify-between text-xs muted mt-1"><span>{new Date(min).toLocaleDateString()}</span><span>{new Date(max).toLocaleDateString()}</span></div>
      {gaps.length > 0 && (
        <ul className="mt-3 text-xs">
          {gaps.map((g, i) => <li key={i}>{g.start} to {g.end} — {g.months} months — {g.classification}. {g.note}</li>)}
        </ul>
      )}
    </div>
  );
}
