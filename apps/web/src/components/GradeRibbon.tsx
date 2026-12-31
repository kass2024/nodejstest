import React, { useState } from 'react';

export interface RibbonCourse { title: string; mark: number | null; credits: number | null; letterGrade?: string | null; semester?: string | null; failed?: boolean; repeated?: boolean; sourcePage?: number | null; scaleMax?: number | null }

const SCALES = [4, 4.3, 5, 7, 10, 20, 100];

export function GradeRibbon({ courses, scaleMax }: { courses: RibbonCourse[]; scaleMax?: number }) {
  const [selected, setSelected] = useState<number | null>(null);
  // Marks keep their original scale, which can differ from the converted GPA scale.
  const highest = Math.max(0, ...courses.map((c) => c.mark ?? 0));
  const max = scaleMax && scaleMax >= highest ? scaleMax : SCALES.find((s) => s >= highest) ?? highest;
  const groups: Record<string, number[]> = {};
  courses.forEach((c, i) => (groups[c.semester || 'All courses'] ??= []).push(i));
  const current = selected === null ? null : courses[selected];
  if (!courses.length) return <p className="muted">No courses extracted.</p>;
  return (
    <div>
      <div className="flex gap-6 overflow-x-auto pb-2">
        {Object.entries(groups).map(([semester, list]) => (
          <div key={semester}>
            <div className="flex items-end gap-1 px-1" style={{ height: 128, borderBottom: '1.5px solid var(--ink)', background: 'repeating-linear-gradient(to top, transparent 0 31px, var(--line) 31px 32px)' }}>
              {list.map((i) => {
                const c = courses[i];
                const color = c.mark == null ? 'var(--missing)' : c.failed ? 'var(--conflict)' : 'var(--action)';
                return (
                  <button key={i} onClick={() => setSelected(selected === i ? null : i)} aria-pressed={selected === i}
                    aria-label={`${c.title}: ${c.mark ?? 'mark missing'}${c.failed ? ', not passed' : ''}${c.repeated ? ', repeated' : ''}`} title={`${c.title}: ${c.mark ?? 'missing'}`}
                    className="h-full flex flex-col justify-end items-center cursor-pointer" style={{ width: 30, background: 'none', border: 0, padding: 0 }}>
                    <span className="text-[11px] font-document" style={{ color }}>{c.mark ?? '?'}</span>
                    <span className={c.mark == null ? 'hatch' : ''} style={{
                      display: 'block', width: selected === i ? 20 : 12, height: c.mark == null ? 14 : Math.max(4, (c.mark / max) * 100),
                      background: c.mark == null ? undefined : c.failed ? 'transparent' : color, border: `2px ${c.mark == null ? 'dotted' : 'solid'} ${color}`,
                      borderTopWidth: c.repeated ? 6 : 2, borderTopStyle: c.repeated ? 'double' : undefined, borderTopColor: c.repeated ? 'var(--surface)' : color,
                    }} />
                  </button>
                );
              })}
            </div>
            <div className="text-xs muted mt-1.5">{semester}</div>
          </div>
        ))}
      </div>
      {current && (
        <div className="callout mt-3" role="status">
          <strong className="font-document">{current.title}</strong>: mark {current.mark ?? 'missing'}, credits {current.credits ?? 'missing'}
          {current.letterGrade ? `, grade ${current.letterGrade}` : ''}{current.sourcePage ? `, page ${current.sourcePage}` : ''}{current.repeated ? ', repeated' : ''}{current.failed ? ', not passed' : ''}
        </div>
      )}
      <p className="text-xs muted mt-3">Bar height is the original mark out of {max}. Outlined bars were not passed; a split top means repeated. Select a bar for details.</p>
    </div>
  );
}
