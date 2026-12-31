export interface GradingRule {
  id: string;
  educationSystem: string;
  jurisdiction: string;
  scaleType: 'percentage' | 'gpa_4' | 'gpa_4_3' | 'gpa_5' | 'gpa_7' | 'gpa_10' | 'gpa_20' | 'letter' | 'classification';
  scaleMin: number;
  scaleMax: number;
  passMark: number;
  method: string;
  source: string;
  verifiedAt: string;
  effectiveFrom: string;
  version: string;
  approved: boolean;
}

export interface CourseInput {
  code?: string | null;
  title: string;
  credits: number | null;
  mark: number | null;
  letterGrade?: string | null;
  gradePoints?: number | null;
  passed?: boolean | null;
  repeated?: boolean | null;
  scale?: string | null;
}

export interface GpaResult {
  supported: boolean;
  reason?: string;
  gpa: number | null;
  gpaScaleMax: number | null;
  weightedAverage: number | null;
  percentage: number | null;
  totalCredits: number;
  totalQualityPoints: number | null;
  ruleId: string | null;
  ruleVersion: string | null;
  method: string | null;
  inputs: CourseInput[];
  coursesUsed: number;
  coursesExcluded: number;
  requiresManualReview: boolean;
}

const LETTER_4: Record<string, number> = {
  'A+': 4.0, A: 4.0, 'A-': 3.7, 'B+': 3.3, B: 3.0, 'B-': 2.7,
  'C+': 2.3, C: 2.0, 'C-': 1.7, 'D+': 1.3, D: 1.0, 'D-': 0.7, F: 0.0,
};

export const GRADING_RULES: GradingRule[] = [
  {
    id: 'ke-8-4-4', educationSystem: 'Kenya 8-4-4 / CBC', jurisdiction: 'Kenya', scaleType: 'percentage',
    scaleMin: 0, scaleMax: 100, passMark: 40, method: 'Credit-weighted percentage average',
    source: 'Kenya National Qualifications Authority guidance', verifiedAt: '2026-01-15', effectiveFrom: '2020-01-01',
    version: '1.0', approved: true,
  },
  {
    id: 'rw-20', educationSystem: 'Rwanda 20-point', jurisdiction: 'Rwanda', scaleType: 'gpa_20',
    scaleMin: 0, scaleMax: 20, passMark: 10, method: 'Credit-weighted GPA on 20-point scale',
    source: 'Higher Education Council Rwanda grading guidance', verifiedAt: '2026-01-15', effectiveFrom: '2018-01-01',
    version: '1.0', approved: true,
  },
  {
    id: 'ug-5', educationSystem: 'Uganda 5-point', jurisdiction: 'Uganda', scaleType: 'gpa_5',
    scaleMin: 0, scaleMax: 5, passMark: 2, method: 'Credit-weighted GPA on 5-point scale',
    source: 'Uganda National Council for Higher Education', verifiedAt: '2026-01-15', effectiveFrom: '2015-01-01',
    version: '1.0', approved: true,
  },
  {
    id: 'tz-5', educationSystem: 'Tanzania 5-point', jurisdiction: 'Tanzania', scaleType: 'gpa_5',
    scaleMin: 0, scaleMax: 5, passMark: 2, method: 'Credit-weighted GPA on 5-point scale',
    source: 'Tanzania Commission for Universities', verifiedAt: '2026-01-15', effectiveFrom: '2016-01-01',
    version: '1.0', approved: true,
  },
  {
    id: 'in-10', educationSystem: 'India 10-point CGPA', jurisdiction: 'India', scaleType: 'gpa_10',
    scaleMin: 0, scaleMax: 10, passMark: 4, method: 'Credit-weighted CGPA on 10-point scale',
    source: 'UGC India credit framework', verifiedAt: '2026-01-15', effectiveFrom: '2018-01-01',
    version: '1.0', approved: true,
  },
  {
    id: 'ng-5', educationSystem: 'Nigeria 5-point', jurisdiction: 'Nigeria', scaleType: 'gpa_5',
    scaleMin: 0, scaleMax: 5, passMark: 2, method: 'Credit-weighted GPA on 5-point scale',
    source: 'NUC Nigeria grading guidance', verifiedAt: '2026-01-15', effectiveFrom: '2015-01-01',
    version: '1.0', approved: true,
  },
  {
    id: 'gh-4', educationSystem: 'Ghana 4-point', jurisdiction: 'Ghana', scaleType: 'gpa_4',
    scaleMin: 0, scaleMax: 4, passMark: 1.5, method: 'Credit-weighted GPA on 4-point scale',
    source: 'National Accreditation Board Ghana', verifiedAt: '2026-01-15', effectiveFrom: '2015-01-01',
    version: '1.0', approved: true,
  },
  {
    id: 'uk-class', educationSystem: 'United Kingdom honours', jurisdiction: 'United Kingdom', scaleType: 'classification',
    scaleMin: 0, scaleMax: 4, passMark: 1, method: 'Degree classification mapping (First 4.0, 2:1 3.3, 2:2 2.7, Third 2.0)',
    source: 'UK ENIC band guidance', verifiedAt: '2026-01-15', effectiveFrom: '2014-01-01',
    version: '1.0', approved: true,
  },
  {
    id: 'us-4', educationSystem: 'United States 4-point', jurisdiction: 'United States', scaleType: 'gpa_4',
    scaleMin: 0, scaleMax: 4, passMark: 2, method: 'Credit-weighted GPA on 4-point scale',
    source: 'US regional accreditation conventions', verifiedAt: '2026-01-15', effectiveFrom: '2010-01-01',
    version: '1.0', approved: true,
  },
  {
    id: 'ca-4', educationSystem: 'Canada 4-point', jurisdiction: 'Canada', scaleType: 'gpa_4',
    scaleMin: 0, scaleMax: 4, passMark: 1.7, method: 'Credit-weighted GPA on 4-point scale',
    source: 'Canadian university grading conventions', verifiedAt: '2026-01-15', effectiveFrom: '2010-01-01',
    version: '1.0', approved: true,
  },
];

const CLASS_MAP: Record<string, number> = {
  'first class': 4.0, 'first': 4.0, 'second class upper': 3.3, 'second upper': 3.3, '2:1': 3.3,
  'second class lower': 2.7, 'second lower': 2.7, '2:2': 2.7, 'third class': 2.0, 'third': 2.0, pass: 2.0,
};

export function normalizeGpaTo4(gpa: number, scaleMax: number): number {
  if (scaleMax <= 0) return 0;
  return Math.round((gpa / scaleMax) * 4 * 100) / 100;
}

export function computeGpa(courses: CourseInput[], rule: GradingRule | null): GpaResult {
  const base: GpaResult = {
    supported: false, gpa: null, gpaScaleMax: null, weightedAverage: null, percentage: null,
    totalCredits: 0, totalQualityPoints: null, ruleId: rule?.id ?? null, ruleVersion: rule?.version ?? null,
    method: rule?.method ?? null, inputs: courses, coursesUsed: 0, coursesExcluded: courses.length,
    requiresManualReview: true,
  };
  if (!rule) return { ...base, reason: 'No approved grading rule selected for this qualification.' };
  if (!rule.approved) return { ...base, reason: 'Selected grading rule is not approved.' };
  if (!courses.length) return { ...base, reason: 'No courses supplied.' };

  const used = courses.filter((c) => c.credits !== null && c.credits > 0 && (c.mark !== null || c.letterGrade || c.gradePoints !== null));
  const excluded = courses.length - used.length;
  const totalCredits = used.reduce((s, c) => s + (c.credits ?? 0), 0);
  if (totalCredits === 0) return { ...base, coursesExcluded: excluded, reason: 'No course has both credits and a mark.' };

  const pointsOf = (c: CourseInput): number | null => {
    if (c.gradePoints !== null && c.gradePoints !== undefined) return c.gradePoints;
    if (rule.scaleType === 'percentage') return c.mark;
    if (rule.scaleType === 'classification') {
      const key = (c.letterGrade ?? '').toLowerCase().trim();
      return CLASS_MAP[key] ?? null;
    }
    if (rule.scaleType === 'letter' || rule.scaleType === 'gpa_4') {
      if (c.letterGrade) {
        const l = c.letterGrade.toUpperCase().trim();
        if (l in LETTER_4) return LETTER_4[l];
      }
      if (rule.scaleType === 'gpa_4' && c.mark !== null) return c.mark;
    }
    if (c.mark !== null) return c.mark;
    return null;
  };

  let quality = 0;
  let creditsWithPoints = 0;
  for (const c of used) {
    const p = pointsOf(c);
    if (p === null) continue;
    quality += p * (c.credits ?? 0);
    creditsWithPoints += c.credits ?? 0;
  }
  if (creditsWithPoints === 0) {
    return { ...base, totalCredits, coursesExcluded: excluded, reason: 'Marks could not be mapped to the selected grading scale.' };
  }

  const weighted = quality / creditsWithPoints;
  const outOfRange = weighted < rule.scaleMin || weighted > rule.scaleMax;
  if (outOfRange) {
    return { ...base, totalCredits, coursesExcluded: excluded, reason: 'Calculated average falls outside the selected scale; manual review required.' };
  }

  const gpa = rule.scaleType === 'percentage' ? null : Math.round(weighted * 100) / 100;
  return {
    supported: true,
    gpa,
    gpaScaleMax: rule.scaleType === 'percentage' ? null : rule.scaleMax,
    weightedAverage: Math.round(weighted * 100) / 100,
    percentage: rule.scaleType === 'percentage' ? Math.round(weighted * 100) / 100 : null,
    totalCredits,
    totalQualityPoints: Math.round(quality * 100) / 100,
    ruleId: rule.id,
    ruleVersion: rule.version,
    method: rule.method,
    inputs: courses,
    coursesUsed: used.length,
    coursesExcluded: excluded,
    requiresManualReview: false,
  };
}

export const STUDY_LEVEL_ORDER: Record<string, number> = {
  'secondary': 1, 'high school': 1, 'foundation': 2, 'certificate': 2,
  'diploma': 3, 'advanced diploma': 3, 'undergraduate': 4, "bachelor's": 4, "bachelor's degree": 4, 'bachelor': 4,
  'postgraduate diploma': 5, 'graduate certificate': 5, "master's": 6, 'master': 6, 'masters': 6,
  'phd': 7, 'doctorate': 7, 'doctoral': 7,
};

export interface ProgressionResult {
  studentHighestLevel: string | null;
  targetLevel: string | null;
  levelOrderStudent: number | null;
  levelOrderTarget: number | null;
  progressionPossible: boolean | null;
  pathways: string[];
  notes: string[];
}

export function evaluateProgression(studentHighestLevel: string | null, targetLevel: string | null): ProgressionResult {
  const s = studentHighestLevel ? STUDY_LEVEL_ORDER[studentHighestLevel.toLowerCase()] ?? null : null;
  const t = targetLevel ? STUDY_LEVEL_ORDER[targetLevel.toLowerCase()] ?? null : null;
  if (s === null || t === null) {
    return { studentHighestLevel, targetLevel, levelOrderStudent: s, levelOrderTarget: t, progressionPossible: null, pathways: [], notes: ['Qualification level or target level is not recognised; manual review required.'] };
  }
  const possible = t >= s;
  const pathways: string[] = [];
  const notes: string[] = [];
  if (t === s) { pathways.push('Direct entry at the same level'); notes.push('Target level is equal to the highest verified qualification.'); }
  else if (t === s + 1) { pathways.push('Direct progression to the next level'); }
  else if (t > s + 1) { pathways.push('Progression with a bridging or foundation qualification'); notes.push('Target level is more than one level above the highest qualification.'); }
  else { pathways.push('Advanced entry or postgraduate pathway may apply'); notes.push('Target level is below the highest qualification; advanced standing may be possible.'); }
  return { studentHighestLevel, targetLevel, levelOrderStudent: s, levelOrderTarget: t, progressionPossible: possible, pathways, notes };
}

export interface TimelineEntry {
  type: 'study' | 'work' | 'language_test';
  label: string;
  start: string;
  end?: string | null;
  documented?: boolean;
}

export interface Gap {
  start: string;
  end: string;
  months: number;
  classification: 'documented' | 'partially_documented' | 'undocumented' | 'requires_clarification';
  note: string;
}

export function monthsBetween(a: Date, b: Date): number {
  return Math.max(0, Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24 * 30.44)));
}

export function computeGaps(entries: TimelineEntry[], now: Date = new Date()): Gap[] {
  const intervals = entries
    .map((e) => ({ start: new Date(e.start), end: e.end ? new Date(e.end) : null, documented: e.documented ?? false, label: e.label }))
    .filter((e) => !isNaN(e.start.getTime()))
    .sort((a, b) => a.start.getTime() - b.start.getTime());
  const gaps: Gap[] = [];
  for (let i = 0; i < intervals.length - 1; i++) {
    const cur = intervals[i];
    const next = intervals[i + 1];
    const curEnd = cur.end ?? next.start;
    const months = monthsBetween(curEnd, next.start);
    if (months >= 3) {
      const classification = cur.documented && next.documented ? 'documented' : cur.documented || next.documented ? 'partially_documented' : 'undocumented';
      gaps.push({ start: curEnd.toISOString().slice(0, 10), end: next.start.toISOString().slice(0, 10), months, classification, note: `Gap between ${cur.label} and ${next.label}.` });
    }
  }
  const last = intervals[intervals.length - 1];
  if (last) {
    const lastEnd = last.end ?? last.start;
    const months = monthsBetween(lastEnd, now);
    if (months >= 6) {
      gaps.push({ start: lastEnd.toISOString().slice(0, 10), end: now.toISOString().slice(0, 10), months, classification: last.documented ? 'partially_documented' : 'undocumented', note: `Time since ${last.label}.` });
    }
  }
  return gaps;
}

export interface EnglishResult {
  testType: string | null;
  overall: number | null;
  components: Record<string, number>;
  meetsRequirement: boolean | null;
  validUntil: string | null;
  expired: boolean | null;
  notes: string[];
}

export function evaluateEnglish(
  qualification: { testType: string | null; overall: number | null; components?: Record<string, number>; expiryDate?: string | null } | null,
  requirement: { testType?: string | null; overall?: number | null; components?: Record<string, number> } | null,
): EnglishResult {
  const notes: string[] = [];
  if (!qualification) {
    return { testType: null, overall: null, components: {}, meetsRequirement: null, validUntil: null, expired: null, notes: ['No English qualification on file.'] };
  }
  const expired = qualification.expiryDate ? new Date(qualification.expiryDate) < new Date() : null;
  if (expired) notes.push('English test result has expired.');
  if (!requirement) {
    return { testType: qualification.testType, overall: qualification.overall, components: qualification.components ?? {}, meetsRequirement: null, validUntil: qualification.expiryDate ?? null, expired, notes: [...notes, 'No English requirement recorded for the program.'] };
  }
  const overallOk = requirement.overall == null || (qualification.overall != null && qualification.overall >= requirement.overall);
  let componentsOk = true;
  for (const [k, v] of Object.entries(requirement.components ?? {})) {
    const got = qualification.components?.[k];
    if (got == null || got < v) { componentsOk = false; notes.push(`Component ${k} requirement not met.`); }
  }
  const meets = overallOk && componentsOk && !expired;
  if (!overallOk) notes.push('Overall English score requirement not met.');
  return { testType: qualification.testType, overall: qualification.overall, components: qualification.components ?? {}, meetsRequirement: meets, validUntil: qualification.expiryDate ?? null, expired, notes };
}
