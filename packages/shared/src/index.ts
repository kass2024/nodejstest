import { z } from 'zod';

export const ROLES = [
  'super_admin',
  'administrator',
  'education_counsellor',
  'senior_counsellor',
  'academic_reviewer',
  'read_only',
] as const;
export type Role = (typeof ROLES)[number];

export const EVIDENCE_STATES = ['verified', 'ai_read', 'conflict', 'missing', 'stale'] as const;
export type EvidenceState = (typeof EVIDENCE_STATES)[number];

export const ELIGIBILITY = [
  'meets_verified_requirements',
  'potentially_eligible',
  'conditionally_eligible',
  'requirements_not_met',
  'insufficient_information',
  'manual_assessment_required',
] as const;
export type Eligibility = (typeof ELIGIBILITY)[number];

export const PLUME_FEATHERS = [
  'Identity',
  'Documents',
  'Qualifications',
  'Grades',
  'Progression',
  'Timeline',
  'English',
  'Requirements',
] as const;
export type PlumeFeather = (typeof PLUME_FEATHERS)[number];

export const ASSESSMENT_STAGES = ['Student', 'Documents', 'Verify', 'Assess and match', 'Approve'] as const;

export const ROLE_PERMISSIONS: Record<Role, string[]> = {
  super_admin: ['*'],
  administrator: [
    'students:read', 'assessments:read', 'assessments:write', 'assessments:approve',
    'documents:read', 'documents:write', 'matching:run', 'reports:read', 'reports:generate',
    'reports:approve', 'admin:users', 'admin:mis', 'admin:grading', 'admin:knowledge',
    'admin:settings', 'admin:analytics', 'audit:read',
  ],
  senior_counsellor: [
    'students:read', 'assessments:read', 'assessments:write', 'assessments:approve',
    'documents:read', 'documents:write', 'matching:run', 'reports:read', 'reports:generate',
    'reports:approve', 'admin:knowledge', 'audit:read',
  ],
  education_counsellor: [
    'students:read', 'assessments:read', 'assessments:write', 'documents:read',
    'documents:write', 'matching:run', 'reports:read', 'reports:generate',
  ],
  academic_reviewer: [
    'students:read', 'assessments:read', 'assessments:approve', 'documents:read',
    'documents:write', 'reports:read', 'reports:approve', 'admin:grading', 'audit:read',
  ],
  read_only: ['students:read', 'assessments:read', 'documents:read', 'reports:read'],
};

export function hasPermission(role: Role, permission: string): boolean {
  const perms = ROLE_PERMISSIONS[role] ?? [];
  return perms.includes('*') || perms.includes(permission);
}

export const misStudentSchema = z.object({
  id: z.string(),
  reference_number: z.string().nullable().optional(),
  first_name: z.string().nullable().optional(),
  middle_name: z.string().nullable().optional(),
  last_name: z.string().nullable().optional(),
  full_name: z.string().optional(),
  email: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  nationality: z.string().nullable().optional(),
  country_of_residence: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
  preferred_study_level: z.string().nullable().optional(),
  preferred_field_of_study: z.string().nullable().optional(),
  preferred_destinations: z.array(z.string()).optional().default([]),
  preferred_intake: z.string().nullable().optional(),
  tuition_budget: z.number().nullable().optional(),
  budget_currency: z.string().nullable().optional(),
  assigned_counsellor_id: z.string().nullable().optional(),
  status: z.string().optional(),
  application_id: z.string().nullable().optional(),
  created_at: z.string().nullable().optional(),
  updated_at: z.string().nullable().optional(),
});
export type MisStudent = z.infer<typeof misStudentSchema>;

export const misUniversitySchema = z.object({
  id: z.string(),
  name: z.string(),
  country_code: z.string().nullable().optional(),
  country: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
  website: z.string().nullable().optional(),
  institution_type: z.string().nullable().optional(),
  partnership_status: z.string().nullable().optional(),
  active: z.boolean().optional().default(true),
  region_id: z.string().nullable().optional(),
  updated_at: z.string().nullable().optional(),
});
export type MisUniversity = z.infer<typeof misUniversitySchema>;

export const misProgramSchema = z.object({
  id: z.string(),
  university_id: z.string(),
  university_name: z.string().nullable().optional(),
  name: z.string(),
  study_level: z.string().nullable().optional(),
  field_of_study: z.string().nullable().optional(),
  duration_months: z.number().nullable().optional(),
  country_code: z.string().nullable().optional(),
  country: z.string().nullable().optional(),
  tuition_fee: z.number().nullable().optional(),
  tuition_currency: z.string().nullable().optional(),
  tuition_fee_period: z.string().nullable().optional(),
  application_fee: z.number().nullable().optional(),
  official_url: z.string().nullable().optional(),
  status: z.string().optional(),
  updated_at: z.string().nullable().optional(),
});
export type MisProgram = z.infer<typeof misProgramSchema>;

export const misScholarshipSchema = z.object({
  id: z.string(),
  name: z.string(),
  funder: z.string().nullable().optional(),
  country: z.string().nullable().optional(),
  study_level: z.string().nullable().optional(),
  supervisor_required: z.string().nullable().optional(),
  english_requirement: z.string().nullable().optional(),
  official_url: z.string().nullable().optional(),
  university_link: z.string().nullable().optional(),
  updated_at: z.string().nullable().optional(),
});
export type MisScholarship = z.infer<typeof misScholarshipSchema>;

export const apiEnvelope = <T>(data: T) => ({ success: true as const, data });

export interface Requirement {
  key: string;
  label: string;
  mandatory: boolean;
  operator: 'gte' | 'lte' | 'eq' | 'in' | 'exists' | 'truthy';
  value?: unknown;
  sourceUrl?: string | null;
  verifiedAt?: string | null;
}

export interface RequirementResult {
  requirement: Requirement;
  studentValue: unknown;
  met: boolean | null;
  state: EvidenceState;
  note?: string;
}

export interface MatchResult {
  misUniversityId: string;
  misProgramId: string;
  universityName: string;
  programName: string;
  countryCode: string | null;
  country: string | null;
  studyLevel: string | null;
  tuitionFee: number | null;
  tuitionCurrency: string | null;
  tuitionPeriod: string | null;
  partnershipStatus: string | null;
  eligibility: Eligibility;
  preferenceScore: number | null;
  preferenceBreakdown: { component: string; weight: number; score: number | null; note: string }[];
  requirements: RequirementResult[];
  missingInformation: string[];
  explanation: string | null;
  sourceUrls: string[];
  requirementVerifiedAt: string | null;
  misSyncedAt: string | null;
}

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});
