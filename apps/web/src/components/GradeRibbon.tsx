import React, { useState } from 'react';

export interface RibbonCourse { title: string; mark: number | null; credits: number | null; letterGrade?: string | null; semester?: string | null; failed?: boolean; repeated?: boolean; sourcePage?: number | null; scaleMax?: number | null }

export function GradeRibbon({ courses, scaleMax = 100 }: { courses: RibbonCourse[]; scaleMax?: number }) {
  const [selected, setSelected] = useState<RibbonCourse | null>(null);
  const groups: Record<string, RibbonCourse[]> = {};
  for (const c of courses) {
    const key = c.semester || 'Unsorted';
    (groups[key] ??= []).push(c);
  }
  return (
    <div className="panel p-4">
      <div className="flex items-end gap-4 overflow-x-auto pb-2" style={{ minHeight: 100 }}>
        {Object.entries(groups).map(([sem, list]) => (
          <div key={sem} className="flex items-end gap-1 border-r border-[var(--line)] pr-3">
            <div className="text-xs muted self-start mr-1">{sem}</div>
            {list.map((c, i) => {
              const h = c.mark != null ? Math.max(6, (c.mark / scaleMax) * 80) : 6;
              const failed = c.failed || (c.mark != null && c.mark < 40);
              return (
                <button key={i} onClick={() => setSelected(c)} title={`${c.title}: ${c.mark ?? 'missing'}${c.letterGrade ? ' (' + c.letterGrade + ')' : ''}`}
                  aria-label={`${c.title}: ${c.mark ?? 'missing'}`}
                  style={{ height: h, width: failed ? 5 : 8, borderRadius: failed ? 0 : 2, background: failed ? 'var(--conflict)' : c.repeated ? 'var(--ai-read)' : 'var(--ink)', transform: failed ? 'skewX(-12deg)' : undefined }} />
              );
            })}
          </div>
        ))}
        {!courses.length && <div className="muted text-sm">No courses extracted.</div>}
      </div>
      {selected && (
        <div className="mt-3 text-xs panel p-2">
          <strong>{selected.title}</strong> — mark {selected.mark ?? 'missing'}, credits {selected.credits ?? 'missing'}
          {selected.letterGrade ? `, grade ${selected.letterGrade}` : ''}{selected.sourcePage ? `, source page ${selected.sourcePage}` : ''}
          {selected.repeated ? ', repeated course' : ''}{selected.failed ? ', failed course' : ''}
        </div>
      )}
      <div className="text-xs muted mt-2">Tick height is the original mark on its original scale. Failed courses are skewed and scarlet; repeated courses are gold. Never mix scales on one axis.</div>
    </div>
  );
}
