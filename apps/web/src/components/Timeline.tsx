import React from 'react';

export interface TimelineItem { type: 'study' | 'work' | 'language_test'; label: string; start: string; end?: string | null; documented?: boolean }
export interface TimelineGap { start: string; end: string; months: number; classification: string; note: string }

const time = (s: string) => new Date(s).getTime();
const month = (v: number | string) => new Date(v).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
const TRACKS: [TimelineItem['type'], string][] = [['study', 'Study'], ['work', 'Work'], ['language_test', 'Language tests']];

export function AcademicTimeline({ items, gaps, onSelectGap }: { items: TimelineItem[]; gaps: TimelineGap[]; onSelectGap?: (gap: TimelineGap) => void }) {
  const dates = [...items.flatMap((i) => [i.start, i.end ?? i.start]), ...gaps.flatMap((g) => [g.start, g.end])].map(time).filter(Number.isFinite);
  if (!dates.length) return <p className="muted">No dated study, work or test records yet.</p>;
  const min = Math.min(...dates);
  const max = Math.max(...dates, min + 86400000);
  const pct = (v: number) => ((v - min) / (max - min)) * 100;
  const bar = (start: string, end?: string | null) => {
    const left = Math.min(98, pct(time(start)));
    return { left: `${left}%`, width: `${Math.max(2, (end ? pct(time(end)) : left) - left)}%` };
  };
  const row = (label: string, children: React.ReactNode) => (
    <div key={label} className="grid items-center" style={{ gridTemplateColumns: '104px minmax(0, 1fr)' }}>
      <div className="text-xs font-semibold muted">{label}</div>
      <div className="relative" style={{ height: 40, borderBottom: '1px solid var(--line)' }}>{children}</div>
    </div>
  );
  return (
    <div>
      <div className="overflow-x-auto"><div style={{ minWidth: 460 }}>
        {TRACKS.map(([type, label]) => row(label, items.filter((i) => i.type === type && Number.isFinite(time(i.start))).map((i, k) => (
          <div key={k} title={`${i.label}, ${month(i.start)}${i.end ? ` to ${month(i.end)}` : ''}`} className="absolute flex items-center px-2 text-xs font-document whitespace-nowrap overflow-hidden"
            style={{ ...bar(i.start, i.end), top: 6, height: 28, background: type === 'study' ? 'var(--action)' : 'var(--surface-sunk)', color: type === 'study' ? 'var(--surface)' : 'var(--ink)', border: `1px solid ${type === 'study' ? 'var(--action)' : 'var(--ink-muted)'}` }}>{i.label}</div>
        ))))}
        {gaps.length > 0 && row('To explain', gaps.map((g, k) => (
          <button key={k} onClick={() => onSelectGap?.(g)} title={g.note} className="absolute hatch text-xs px-1 whitespace-nowrap overflow-hidden"
            style={{ ...bar(g.start, g.end), top: 6, height: 28, border: '1px dotted var(--missing)', color: 'var(--ink)' }}>{g.months} mo</button>
        )))}
        <div className="flex justify-between text-xs muted mt-1.5" style={{ marginLeft: 104 }}><span>{month(min)}</span><span>{month(max)}</span></div>
      </div></div>
      {gaps.length > 0 && (
        <ul className="mt-4 text-[13px] space-y-1.5 list-none p-0">
          {gaps.map((g, i) => <li key={i}><strong>{month(g.start)} to {month(g.end)}</strong>, {g.months} months, {g.classification.replace(/_/g, ' ')}. <span className="muted">{g.note}</span></li>)}
        </ul>
      )}
    </div>
  );
}
