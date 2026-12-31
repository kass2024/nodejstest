import type { Eligibility, MatchResult, Requirement, RequirementResult } from '@parrot/shared';
import { normalizeGpaTo4, evaluateProgression, evaluateEnglish, type GradingRule } from './academic.js';

export interface StudentAcademicProfile {
  highestLevel: string | null;
  gradingRuleId: string | null;
  gpa: number | null;
  gpaScaleMax: number | null;
  percentage: number | null;
  english: { testType: string | null; overall: number | null; components?: Record<string, number>; expiryDate?: string | null } | null;
  workExperienceMonths: number | null;
  preferredField: string | null;
  preferredCountries: string[];
  budget: number | null;
  budgetCurrency: string | null;
  intake: string | null;
  careerObjective: string | null;
}

export interface EnrichedProgram {
  misUniversityId: string;
  misProgramId: string;
  universityName: string;
  programName: string;
  countryCode: string | null;
  country: string | null;
  studyLevel: string | null;
  fieldOfStudy: string | null;
  tuitionFee: number | null;
  tuitionCurrency: string | null;
  tuitionPeriod: string | null;
  partnershipStatus: string | null;
  requirements: Requirement[];
  requirementVerifiedAt: string | null;
  misSyncedAt: string | null;
  officialUrl: string | null;
}

export interface MatchingWeights {
  academicRelevance: number;
  academicPerformance: number;
  englishAlignment: number;
  financialAlignment: number;
  intake: number;
  otherPreferences: number;
}

export const DEFAULT_WEIGHTS: MatchingWeights = {
  academicRelevance: 0.30, academicPerformance: 0.20, englishAlignment: 0.15,
  financialAlignment: 0.15, intake: 0.10, otherPreferences: 0.10,
};

export function evaluateRequirements(profile: StudentAcademicProfile, requirements: Requirement[]): RequirementResult[] {
  return requirements.map((req) => {
    let studentValue: unknown = null;
    let met: boolean | null = null;
    switch (req.key) {
      case 'qualification_level': {
        const prog = evaluateProgression(profile.highestLevel, String(req.value ?? ''));
        studentValue = profile.highestLevel;
        met = prog.progressionPossible;
        break;
      }
      case 'minimum_gpa': {
        const studentOn4 = profile.gpa != null && profile.gpaScaleMax ? normalizeGpaTo4(profile.gpa, profile.gpaScaleMax) : null;
        studentValue = studentOn4;
        met = studentOn4 == null ? null : studentOn4 >= Number(req.value);
        break;
      }
      case 'minimum_percentage': {
        studentValue = profile.percentage;
        met = profile.percentage == null ? null : profile.percentage >= Number(req.value);
        break;
      }
      case 'english_overall': {
        studentValue = profile.english?.overall ?? null;
        met = studentValue == null ? null : Number(studentValue) >= Number(req.value);
        break;
      }
      case 'english_test': {
        studentValue = profile.english?.testType ?? null;
        const allowed = Array.isArray(req.value) ? req.value.map(String) : [String(req.value ?? '')];
        met = studentValue == null ? null : allowed.includes(String(studentValue));
        break;
      }
      case 'work_experience_months': {
        studentValue = profile.workExperienceMonths;
        met = profile.workExperienceMonths == null ? null : profile.workExperienceMonths >= Number(req.value);
        break;
      }
      case 'field_of_study': {
        studentValue = profile.preferredField;
        met = profile.preferredField == null ? null : String(profile.preferredField).toLowerCase() === String(req.value).toLowerCase();
        break;
      }
      case 'english_requirement': {
        studentValue = profile.english?.testType ?? null;
        met = profile.english == null ? null : req.operator === 'exists';
        break;
      }
      default: {
        studentValue = null;
        met = null;
      }
    }
    const state: RequirementResult['state'] = met === true ? 'verified' : met === false ? 'conflict' : 'missing';
    return { requirement: req, studentValue, met, state, note: met === null ? 'Insufficient verified information.' : undefined };
  });
}

export function classifyEligibility(results: RequirementResult[]): Eligibility {
  if (results.length === 0) return 'manual_assessment_required';
  const mandatory = results.filter((r) => r.requirement.mandatory);
  if (mandatory.some((r) => r.met === false)) return 'requirements_not_met';
  if (mandatory.some((r) => r.met === null)) return 'insufficient_information';
  const optionalUnknown = results.some((r) => !r.requirement.mandatory && r.met === null);
  if (optionalUnknown) return 'potentially_eligible';
  return 'meets_verified_requirements';
}

function scoreComponent(profile: StudentAcademicProfile, program: EnrichedProgram, results: RequirementResult[]): { relevance: number | null; performance: number | null; english: number | null; financial: number | null; intake: number | null; other: number | null; notes: Record<string, string> } {
  const notes: Record<string, string> = {};
  let relevance: number | null = null;
  if (profile.preferredField && program.fieldOfStudy) {
    relevance = profile.preferredField.toLowerCase() === program.fieldOfStudy.toLowerCase() ? 1 : 0.5;
    notes.relevance = 'Field comparison';
  } else if (program.fieldOfStudy) {
    relevance = 0.5;
    notes.relevance = 'Student field not supplied; neutral score';
  }
  let performance: number | null = null;
  const gpaReq = results.find((r) => r.requirement.key === 'minimum_gpa');
  if (gpaReq && typeof gpaReq.studentValue === 'number') {
    const min = Number(gpaReq.requirement.value);
    performance = Math.min(1, gpaReq.studentValue / Math.max(min, 1));
    notes.performance = 'Verified GPA against minimum requirement';
  } else if (profile.gpa != null && profile.gpaScaleMax) {
    performance = Math.min(1, normalizeGpaTo4(profile.gpa, profile.gpaScaleMax) / 4);
    notes.performance = 'GPA normalised to 4.0 for ranking only';
  }
  let english: number | null = null;
  const engReq = results.find((r) => r.requirement.key === 'english_overall');
  if (engReq && typeof engReq.studentValue === 'number') {
    english = Math.min(1, engReq.studentValue / Math.max(Number(engReq.requirement.value), 1));
    notes.english = 'English score against minimum';
  } else if (profile.english?.overall != null) {
    english = Math.min(1, profile.english.overall / 9);
    notes.english = 'English score band';
  }
  let financial: number | null = null;
  if (profile.budget != null && program.tuitionFee != null) {
    financial = profile.budget >= program.tuitionFee ? 1 : Math.max(0, profile.budget / program.tuitionFee);
    notes.financial = 'Tuition against budget';
  }
  let intake: number | null = null;
  if (profile.intake && program.requirements.some((r) => r.key === 'intake')) {
    intake = 1;
    notes.intake = 'Intake available';
  } else if (profile.intake) {
    intake = 0.5;
    notes.intake = 'Intake not confirmed in MIS';
  }
  let other: number | null = null;
  if (profile.preferredCountries.length && program.countryCode) {
    other = profile.preferredCountries.includes(program.countryCode) ? 1 : 0.5;
    notes.other = 'Preferred destination alignment';
  }
  return { relevance, performance, english, financial, intake, other, notes };
}

export function matchPrograms(
  profile: StudentAcademicProfile,
  programs: EnrichedProgram[],
  weights: MatchingWeights = DEFAULT_WEIGHTS,
  options: { partnershipPolicy?: 'none' | 'prefer_partners'; allowedCountries?: string[]; maxResults?: number } = {},
): MatchResult[] {
  const results: MatchResult[] = [];
  for (const program of programs) {
    if (options.allowedCountries?.length && program.countryCode && !options.allowedCountries.includes(program.countryCode)) continue;
    const reqResults = evaluateRequirements(profile, program.requirements);
    const eligibility = classifyEligibility(reqResults);
    const comp = scoreComponent(profile, program, reqResults);
    const parts: { component: string; weight: number; score: number | null; note: string }[] = [
      { component: 'academicRelevance', weight: weights.academicRelevance, score: comp.relevance, note: comp.notes.relevance ?? 'No data' },
      { component: 'academicPerformance', weight: weights.academicPerformance, score: comp.performance, note: comp.notes.performance ?? 'No data' },
      { component: 'englishAlignment', weight: weights.englishAlignment, score: comp.english, note: comp.notes.english ?? 'No data' },
      { component: 'financialAlignment', weight: weights.financialAlignment, score: comp.financial, note: comp.notes.financial ?? 'No data' },
      { component: 'intake', weight: weights.intake, score: comp.intake, note: comp.notes.intake ?? 'No data' },
      { component: 'otherPreferences', weight: weights.otherPreferences, score: comp.other, note: comp.notes.other ?? 'No data' },
    ];
    const available = parts.filter((p) => p.score !== null);
    const weightSum = available.reduce((s, p) => s + p.weight, 0);
    const preferenceScore = weightSum > 0 ? Math.round((available.reduce((s, p) => s + (p.score ?? 0) * p.weight, 0) / weightSum) * 100) / 100 : null;
    const missing = reqResults.filter((r) => r.met === null).map((r) => r.requirement.label);
    results.push({
      misUniversityId: program.misUniversityId,
      misProgramId: program.misProgramId,
      universityName: program.universityName,
      programName: program.programName,
      countryCode: program.countryCode,
      country: program.country,
      studyLevel: program.studyLevel,
      tuitionFee: program.tuitionFee,
      tuitionCurrency: program.tuitionCurrency,
      tuitionPeriod: program.tuitionPeriod,
      partnershipStatus: program.partnershipStatus,
      eligibility,
      preferenceScore,
      preferenceBreakdown: parts,
      requirements: reqResults,
      missingInformation: missing,
      explanation: null,
      sourceUrls: program.requirements.map((r) => r.sourceUrl).filter((u): u is string => Boolean(u)),
      requirementVerifiedAt: program.requirementVerifiedAt,
      misSyncedAt: program.misSyncedAt,
    });
  }
  const order: Record<Eligibility, number> = {
    meets_verified_requirements: 0, potentially_eligible: 1, conditionally_eligible: 2,
    insufficient_information: 3, requirements_not_met: 4, manual_assessment_required: 5,
  };
  results.sort((a, b) => {
    if (options.partnershipPolicy === 'prefer_partners') {
      const pa = a.partnershipStatus ? 0 : 1;
      const pb = b.partnershipStatus ? 0 : 1;
      if (pa !== pb) return pa - pb;
    }
    if (order[a.eligibility] !== order[b.eligibility]) return order[a.eligibility] - order[b.eligibility];
    return (b.preferenceScore ?? 0) - (a.preferenceScore ?? 0);
  });
  return options.maxResults ? results.slice(0, options.maxResults) : results;
}

export function matchScholarships(
  profile: StudentAcademicProfile,
  scholarships: { id: string; name: string; funder: string | null; country: string | null; studyLevel: string | null; englishRequirement: string | null; officialUrl: string | null; requirements: Requirement[]; verifiedAt: string | null }[],
): { id: string; name: string; funder: string | null; country: string | null; studyLevel: string | null; eligibility: Eligibility; requirements: RequirementResult[]; missing: string[]; officialUrl: string | null; verifiedAt: string | null }[] {
  return scholarships.map((s) => {
    const reqs = [...s.requirements];
    if (s.studyLevel) reqs.push({ key: 'qualification_level', label: `Study level: ${s.studyLevel}`, mandatory: true, operator: 'eq', value: s.studyLevel });
    const results = evaluateRequirements(profile, reqs);
    const eligibility = classifyEligibility(results);
    return {
      id: s.id, name: s.name, funder: s.funder, country: s.country, studyLevel: s.studyLevel,
      eligibility, requirements: results, missing: results.filter((r) => r.met === null).map((r) => r.requirement.label),
      officialUrl: s.officialUrl, verifiedAt: s.verifiedAt,
    };
  });
}

export function ruleById(rules: GradingRule[], id: string | null): GradingRule | null {
  if (!id) return null;
  return rules.find((r) => r.id === id) ?? null;
}

export function checkEnglishRequirement(profile: StudentAcademicProfile, req: Requirement): boolean | null {
  const res = evaluateEnglish(profile.english, { overall: req.key === 'english_overall' ? Number(req.value) : null });
  return res.meetsRequirement;
}
