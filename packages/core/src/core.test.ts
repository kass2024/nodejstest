import { describe, expect, it } from 'vitest';
import { computeGpa, GRADING_RULES, evaluateProgression, computeGaps, evaluateEnglish, normalizeGpaTo4 } from '../src/academic.js';
import { matchPrograms, DEFAULT_WEIGHTS, classifyEligibility, evaluateRequirements, type StudentAcademicProfile, type EnrichedProgram } from '../src/matching.js';

const rule = (id: string) => GRADING_RULES.find((r) => r.id === id) ?? null;

describe('grading engine', () => {
  it('computes credit-weighted percentage for Kenya', () => {
    const r = computeGpa([
      { title: 'Math', credits: 3, mark: 80 },
      { title: 'Physics', credits: 2, mark: 60 },
    ], rule('ke-8-4-4'));
    expect(r.supported).toBe(true);
    expect(r.weightedAverage).toBe(72);
    expect(r.requiresManualReview).toBe(false);
  });

  it('computes 4.0 GPA from letter grades', () => {
    const r = computeGpa([
      { title: 'A', credits: 3, mark: null, letterGrade: 'A' },
      { title: 'B', credits: 3, mark: null, letterGrade: 'B' },
    ], rule('us-4'));
    expect(r.gpa).toBe(3.5);
  });

  it('requires manual review when rule is unapproved or missing', () => {
    expect(computeGpa([{ title: 'X', credits: 3, mark: 70 }], null).requiresManualReview).toBe(true);
    const unapproved = { ...rule('us-4')!, approved: false };
    expect(computeGpa([{ title: 'X', credits: 3, mark: 3 }], unapproved).requiresManualReview).toBe(true);
  });

  it('flags out-of-range marks', () => {
    const r = computeGpa([{ title: 'X', credits: 3, mark: 150 }], rule('ke-8-4-4'));
    expect(r.supported).toBe(false);
    expect(r.requiresManualReview).toBe(true);
  });

  it('normalises to 4.0', () => {
    expect(normalizeGpaTo4(15, 20)).toBe(3);
  });
});

describe('progression, gaps and english', () => {
  it('evaluates bachelor to masters progression', () => {
    const p = evaluateProgression("Bachelor's", "Master's");
    expect(p.progressionPossible).toBe(true);
  });
  it('detects gaps in timeline', () => {
    const gaps = computeGaps([
      { type: 'study', label: 'Bachelor', start: '2018-09-01', end: '2022-06-30', documented: true },
      { type: 'study', label: 'Master', start: '2023-09-01', end: '2025-06-30', documented: true },
    ], new Date('2026-01-01'));
    expect(gaps.some((g) => g.months >= 12)).toBe(true);
  });
  it('evaluates english requirement', () => {
    const e = evaluateEnglish({ testType: 'IELTS', overall: 6.5, components: { writing: 6.0 } }, { overall: 6.5, components: { writing: 6.0 } });
    expect(e.meetsRequirement).toBe(true);
  });
});

describe('matching engine', () => {
  const profile: StudentAcademicProfile = {
    highestLevel: "Bachelor's", gradingRuleId: 'us-4', gpa: 3.2, gpaScaleMax: 4, percentage: null,
    english: { testType: 'IELTS', overall: 6.5, components: {} },
    workExperienceMonths: 12, preferredField: 'Computer Science', preferredCountries: ['CA'],
    budget: 30000, budgetCurrency: 'CAD', intake: 'Fall 2026', careerObjective: null,
  };
  const program = (over: Partial<EnrichedProgram> = {}): EnrichedProgram => ({
    misUniversityId: 'UNI-1', misProgramId: 'PRG-1', universityName: 'Test University', programName: 'MSc CS',
    countryCode: 'CA', country: 'Canada', studyLevel: "Master's", fieldOfStudy: 'Computer Science',
    tuitionFee: 25000, tuitionCurrency: 'CAD', tuitionPeriod: 'per year', partnershipStatus: null,
    requirements: [
      { key: 'qualification_level', label: 'Bachelor degree', mandatory: true, operator: 'gte', value: "Master's" },
      { key: 'minimum_gpa', label: 'Minimum GPA 3.0/4.0', mandatory: true, operator: 'gte', value: 3.0 },
      { key: 'english_overall', label: 'IELTS 6.5', mandatory: true, operator: 'gte', value: 6.5 },
    ],
    requirementVerifiedAt: '2026-01-01', misSyncedAt: '2026-01-01', officialUrl: null, ...over,
  });

  it('classifies meets verified requirements', () => {
    const res = matchPrograms(profile, [program()]);
    expect(res[0].eligibility).toBe('meets_verified_requirements');
    expect(res[0].preferenceScore).not.toBeNull();
  });

  it('never overrides unmet mandatory requirement', () => {
    const res = matchPrograms(profile, [program({ requirements: [
      { key: 'minimum_gpa', label: 'Minimum GPA 3.8/4.0', mandatory: true, operator: 'gte', value: 3.8 },
    ] })]);
    expect(res[0].eligibility).toBe('requirements_not_met');
  });

  it('marks missing information when requirement data is absent', () => {
    const res = matchPrograms({ ...profile, gpa: null }, [program()]);
    expect(res[0].eligibility).toBe('insufficient_information');
  });

  it('filters by allowed countries', () => {
    const res = matchPrograms(profile, [program()], DEFAULT_WEIGHTS, { allowedCountries: ['GB'] });
    expect(res).toHaveLength(0);
  });

  it('classifyEligibility handles mandatory and optional', () => {
    const results = evaluateRequirements({ ...profile, preferredField: null }, [
      { key: 'minimum_gpa', label: 'GPA', mandatory: true, operator: 'gte', value: 3.0 },
      { key: 'field_of_study', label: 'Field', mandatory: false, operator: 'eq', value: 'Computer Science' },
    ]);
    expect(classifyEligibility(results)).toBe('potentially_eligible');
  });
});
