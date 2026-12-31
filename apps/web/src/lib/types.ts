export type EvidenceState = 'verified' | 'ai_read' | 'conflict' | 'missing' | 'stale';
export type Eligibility = 'meets_verified_requirements' | 'potentially_eligible' | 'conditionally_eligible' | 'requirements_not_met' | 'insufficient_information' | 'manual_assessment_required';

export const ELIGIBILITY_LABEL: Record<Eligibility, string> = {
  meets_verified_requirements: 'Meets verified requirements',
  potentially_eligible: 'Potentially eligible',
  conditionally_eligible: 'Conditionally eligible',
  requirements_not_met: 'Requirements not met',
  insufficient_information: 'Insufficient information',
  manual_assessment_required: 'Manual assessment required',
};

export const EVIDENCE_LABEL: Record<EvidenceState, string> = {
  verified: 'Verified',
  ai_read: 'To check',
  conflict: 'Conflict',
  missing: 'Missing',
  stale: 'Stale',
};

export interface User { id: string; email: string; name: string; role: string; organizationId: string; misCounsellorId: string | null }

export interface MisStudent {
  id: string; reference_number?: string | null; first_name?: string | null; last_name?: string | null;
  full_name?: string; email?: string | null; phone?: string | null; nationality?: string | null;
  country_of_residence?: string | null; preferred_study_level?: string | null; preferred_destinations?: string[];
  preferred_intake?: string | null; assigned_counsellor_id?: string | null; status?: string; updated_at?: string | null;
  retrieved_at?: string | null; application_id?: string | null;
}

export interface Assessment {
  id: string; reference: string; misStudentId: string; studentSnapshot: MisStudent; misRetrievedAt: string | null;
  stage: string; status: string; preferences: Record<string, any>; academicProfile: any; gpaResult: any;
  progression: any; gaps: any[] | null; englishResult: any; profileVerified: boolean; summary: string | null;
  comments: string | null; approvedBy: string | null; approvedAt: string | null; createdAt: string; updatedAt: string;
}

export interface RequirementResult {
  requirement: { key: string; label: string; mandatory: boolean; operator?: string; value?: unknown; sourceUrl?: string | null; verifiedAt?: string | null };
  studentValue: unknown; met: boolean | null; state: EvidenceState; note?: string;
}

export interface MatchResult {
  misUniversityId: string; misProgramId: string; universityName: string; programName: string;
  countryCode: string | null; country: string | null; studyLevel: string | null;
  tuitionFee: number | null; tuitionCurrency: string | null; tuitionPeriod: string | null;
  partnershipStatus: string | null; eligibility: Eligibility; preferenceScore: number | null;
  preferenceBreakdown: { component: string; weight: number; score: number | null; note: string }[];
  requirements: RequirementResult[]; missingInformation: string[]; explanation: string | null;
  sourceUrls: string[]; requirementVerifiedAt: string | null; misSyncedAt: string | null;
}

export interface DocumentRow {
  id: string; assessment_id: string; filename: string; mime_type: string; size_bytes: number;
  document_type: string | null; detected_type: string | null; status: string; processing_stage: string | null;
  error: string | null; created_at: string; extractions?: { id: string; extraction: string; model: string; confidence: number | null }[];
  corrections?: any[];
}
