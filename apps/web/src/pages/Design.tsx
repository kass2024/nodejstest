import React from 'react';
import { Plume, type FeatherState } from '../components/Plume';
import { EvidenceBadge } from '../components/EvidenceThread';
import { GradeRibbon } from '../components/GradeRibbon';
import { AcademicTimeline } from '../components/Timeline';
import { RequirementLedger } from '../components/RequirementLedger';
import { FlightMap } from '../components/FlightMap';

const STATES: FeatherState[] = [
  { name: 'Identity', state: 'verified', fill: 1, length: 1, detail: '4 of 4 fields verified' },
  { name: 'Documents', state: 'ai_read', fill: 0.5, length: 1, detail: '2 documents uploaded' },
  { name: 'Qualifications', state: 'verified', fill: 1, length: 1, detail: "Bachelor's degree verified" },
  { name: 'Grades', state: 'ai_read', fill: 0.6, length: 1, detail: '38 of 42 courses verified' },
  { name: 'Progression', state: 'missing', fill: 0, length: 0.5, detail: 'Not evaluated' },
  { name: 'Timeline', state: 'conflict', fill: 0.4, length: 0.8, detail: '1 gap detected' },
  { name: 'English', state: 'verified', fill: 1, length: 1, detail: 'IELTS 6.5 verified' },
  { name: 'Requirements', state: 'ai_read', fill: 0.5, length: 0.9, detail: '4 program matches evaluated' },
];

export default function Design() {
  return (
    <div className="p-6 space-y-6" style={{ background: 'var(--ground)' }}>
      <div className="flex justify-between items-center">
        <h1>PARROT AI design gallery</h1>
        <div className="flex gap-2">
          <button className="btn btn-ghost" onClick={() => document.documentElement.setAttribute('data-theme', document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark')}>Toggle theme</button>
        </div>
      </div>
      <section className="panel p-4">
        <h2>Evidence states</h2>
        <div className="flex gap-3 mt-3 flex-wrap">
          <EvidenceBadge state="verified" label="Verified" /><EvidenceBadge state="ai_read" label="To check" />
          <EvidenceBadge state="conflict" label="Conflict" /><EvidenceBadge state="missing" label="Missing" /><EvidenceBadge state="stale" label="Stale" />
        </div>
        <p className="text-xs muted mt-2">Never colour alone: line, icon and label each identify the state.</p>
      </section>
      <section className="panel p-4">
        <h2>Plume — 96 px and 24 px</h2>
        <div className="flex items-center gap-6 mt-3"><Plume feathers={STATES} size={96} interactive /><Plume feathers={STATES} size={24} /></div>
      </section>
      <section className="panel p-4">
        <h2>Grade Ribbon</h2>
        <GradeRibbon courses={[{ title: 'Math', mark: 82, credits: 3, semester: 'Sem 1' }, { title: 'Physics', mark: 55, credits: 3, semester: 'Sem 1' }, { title: 'CS', mark: 91, credits: 4, semester: 'Sem 2' }, { title: 'Stats', mark: 38, credits: 3, semester: 'Sem 2', failed: true }]} />
      </section>
      <section className="panel p-4">
        <h2>Academic Timeline</h2>
        <AcademicTimeline items={[{ type: 'study', label: "Bachelor's", start: '2019-09-01', end: '2023-06-30', documented: true }, { type: 'work', label: 'Internship', start: '2024-01-01', end: '2024-06-30', documented: true }]} gaps={[{ start: '2023-07-01', end: '2024-01-01', months: 6, classification: 'undocumented', note: 'Gap between study and work.' }]} />
      </section>
      <section className="panel p-4">
        <h2>Requirement Ledger</h2>
        <RequirementLedger results={[
          { requirement: { key: 'minimum_gpa', label: 'Minimum GPA 3.0/4.0', mandatory: true, operator: 'gte', value: 3.0 }, studentValue: 3.2, met: true, state: 'verified' },
          { requirement: { key: 'english_overall', label: 'IELTS 6.5', mandatory: true, operator: 'gte', value: 6.5 }, studentValue: 6.0, met: false, state: 'conflict' },
          { requirement: { key: 'work_experience_months', label: 'Work experience (preferred)', mandatory: false, operator: 'gte', value: 12 }, studentValue: null, met: null, state: 'missing' },
        ]} preferenceBreakdown={[{ component: 'academicRelevance', weight: 0.3, score: 1, note: 'Field comparison' }]} preferenceScore={0.72} />
      </section>
      <section className="panel p-4">
        <h2>Flight Map</h2>
        <FlightMap origin={{ code: 'KE', x: 250, y: 155 }} routes={[
          { countryCode: 'CA', country: 'Canada', count: 12, bestEligibility: 'meets_verified_requirements', x: 115, y: 70 },
          { countryCode: 'GB', country: 'United Kingdom', count: 5, bestEligibility: 'potentially_eligible', x: 225, y: 85 },
          { countryCode: 'AU', country: 'Australia', count: 3, bestEligibility: 'insufficient_information', x: 395, y: 170 },
        ]} />
      </section>
    </div>
  );
}
