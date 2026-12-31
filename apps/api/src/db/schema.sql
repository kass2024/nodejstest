PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  logo_url TEXT,
  report_cover_url TEXT,
  action_color TEXT DEFAULT '#173A6B',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL DEFAULT 'default',
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'education_counsellor',
  mis_counsellor_id TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  organization_id TEXT NOT NULL DEFAULT 'default',
  user_id TEXT,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  details TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS mis_connections (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL DEFAULT 'default',
  base_url TEXT NOT NULL,
  token TEXT,
  status TEXT DEFAULT 'unknown',
  last_connected_at TEXT,
  last_sync_at TEXT,
  last_full_sync_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS mis_sync_jobs (
  id TEXT PRIMARY KEY,
  connection_id TEXT NOT NULL DEFAULT 'default',
  type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  progress INTEGER DEFAULT 0,
  total INTEGER DEFAULT 0,
  universities_synced INTEGER DEFAULT 0,
  programs_synced INTEGER DEFAULT 0,
  students_synced INTEGER DEFAULT 0,
  error TEXT,
  started_at TEXT,
  finished_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS mis_sync_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id TEXT,
  level TEXT NOT NULL DEFAULT 'info',
  message TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS mis_university_cache (
  id TEXT PRIMARY KEY,
  mis_university_id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  country_code TEXT,
  country TEXT,
  city TEXT,
  website TEXT,
  institution_type TEXT,
  partnership_status TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  region_id TEXT,
  mis_updated_at TEXT,
  synced_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS mis_program_cache (
  id TEXT PRIMARY KEY,
  mis_program_id TEXT NOT NULL UNIQUE,
  mis_university_id TEXT NOT NULL,
  university_name TEXT,
  name TEXT NOT NULL,
  study_level TEXT,
  field_of_study TEXT,
  duration_months INTEGER,
  country_code TEXT,
  country TEXT,
  tuition_fee REAL,
  tuition_currency TEXT,
  tuition_fee_period TEXT,
  application_fee REAL,
  official_url TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  mis_updated_at TEXT,
  synced_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS mis_student_cache (
  id TEXT PRIMARY KEY,
  mis_student_id TEXT NOT NULL UNIQUE,
  reference_number TEXT,
  full_name TEXT,
  first_name TEXT,
  last_name TEXT,
  email TEXT,
  phone TEXT,
  nationality TEXT,
  country_of_residence TEXT,
  city TEXT,
  preferred_study_level TEXT,
  preferred_field_of_study TEXT,
  preferred_destinations TEXT,
  preferred_intake TEXT,
  tuition_budget REAL,
  budget_currency TEXT,
  assigned_counsellor_id TEXT,
  status TEXT,
  application_id TEXT,
  mis_updated_at TEXT,
  retrieved_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS mis_requirement_cache (
  id TEXT PRIMARY KEY,
  mis_program_id TEXT NOT NULL UNIQUE,
  mis_university_id TEXT NOT NULL,
  requirements TEXT NOT NULL,
  official_url TEXT,
  source_note TEXT,
  verified_at TEXT,
  verified_by TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS grading_rules (
  id TEXT PRIMARY KEY,
  education_system TEXT NOT NULL,
  jurisdiction TEXT NOT NULL,
  scale_type TEXT NOT NULL,
  scale_min REAL NOT NULL,
  scale_max REAL NOT NULL,
  pass_mark REAL NOT NULL,
  method TEXT NOT NULL,
  source TEXT NOT NULL,
  verified_at TEXT NOT NULL,
  effective_from TEXT NOT NULL,
  version TEXT NOT NULL DEFAULT '1.0',
  approved INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS assessments (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL DEFAULT 'default',
  reference TEXT NOT NULL,
  mis_student_id TEXT NOT NULL,
  student_snapshot TEXT NOT NULL,
  mis_retrieved_at TEXT,
  owner_id TEXT,
  stage TEXT NOT NULL DEFAULT 'Student',
  status TEXT NOT NULL DEFAULT 'draft',
  preferences TEXT,
  academic_profile TEXT,
  gpa_result TEXT,
  progression TEXT,
  gaps TEXT,
  english_result TEXT,
  profile_verified INTEGER NOT NULL DEFAULT 0,
  summary TEXT,
  comments TEXT,
  approved_by TEXT,
  approved_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS assessment_audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  assessment_id TEXT NOT NULL,
  user_id TEXT,
  action TEXT NOT NULL,
  details TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  assessment_id TEXT NOT NULL,
  filename TEXT NOT NULL,
  mime_type TEXT,
  size_bytes INTEGER,
  sha256 TEXT,
  storage_path TEXT NOT NULL,
  document_type TEXT,
  detected_type TEXT,
  status TEXT NOT NULL DEFAULT 'uploaded',
  page_count INTEGER,
  processing_stage TEXT,
  error TEXT,
  uploaded_by TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS document_extractions (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL,
  extraction TEXT NOT NULL,
  model TEXT,
  prompt_version TEXT,
  confidence REAL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS document_corrections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  document_id TEXT NOT NULL,
  extraction_id TEXT,
  field_path TEXT NOT NULL,
  original_value TEXT,
  corrected_value TEXT,
  corrected_by TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS academic_profiles (
  id TEXT PRIMARY KEY,
  assessment_id TEXT NOT NULL UNIQUE,
  highest_level TEXT,
  grading_rule_id TEXT,
  gpa REAL,
  gpa_scale_max REAL,
  percentage REAL,
  english TEXT,
  work_experience_months INTEGER,
  qualifications TEXT,
  courses TEXT,
  verified INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS program_matches (
  id TEXT PRIMARY KEY,
  assessment_id TEXT NOT NULL,
  mis_program_id TEXT NOT NULL,
  mis_university_id TEXT NOT NULL,
  eligibility TEXT NOT NULL,
  preference_score REAL,
  match_data TEXT NOT NULL,
  explanation TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS scholarship_matches (
  id TEXT PRIMARY KEY,
  assessment_id TEXT NOT NULL,
  mis_scholarship_id TEXT NOT NULL,
  eligibility TEXT NOT NULL,
  match_data TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS knowledge_sources (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL DEFAULT 'default',
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  country TEXT,
  source_organization TEXT,
  official_url TEXT,
  mis_university_id TEXT,
  mis_program_id TEXT,
  published_at TEXT,
  verified_at TEXT,
  effective_from TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  verified INTEGER NOT NULL DEFAULT 0,
  approved INTEGER NOT NULL DEFAULT 0,
  embedding TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ai_usage_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  organization_id TEXT NOT NULL DEFAULT 'default',
  assessment_id TEXT,
  document_id TEXT,
  task TEXT NOT NULL,
  model TEXT NOT NULL,
  prompt_version TEXT,
  input_tokens INTEGER DEFAULT 0,
  output_tokens INTEGER DEFAULT 0,
  estimated_cost_usd REAL DEFAULT 0,
  duration_ms INTEGER DEFAULT 0,
  success INTEGER DEFAULT 1,
  error TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS assessment_reports (
  id TEXT PRIMARY KEY,
  assessment_id TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  snapshot TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  generated_by TEXT,
  approved_by TEXT,
  approved_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS system_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS scholarship_enrichments (
  id TEXT PRIMARY KEY,
  mis_scholarship_id TEXT NOT NULL,
  requirements TEXT NOT NULL,
  official_url TEXT,
  verified_at TEXT,
  verified_by TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_programs_univ ON mis_program_cache(mis_university_id);
CREATE INDEX IF NOT EXISTS idx_programs_country ON mis_program_cache(country_code);
CREATE INDEX IF NOT EXISTS idx_programs_level ON mis_program_cache(study_level);
CREATE INDEX IF NOT EXISTS idx_students_name ON mis_student_cache(full_name);
CREATE INDEX IF NOT EXISTS idx_matches_assessment ON program_matches(assessment_id);
CREATE INDEX IF NOT EXISTS idx_docs_assessment ON documents(assessment_id);
CREATE INDEX IF NOT EXISTS idx_usage_task ON ai_usage_logs(task);

CREATE TABLE IF NOT EXISTS mis_scholarship_cache (
  id TEXT PRIMARY KEY,
  mis_scholarship_id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  funder TEXT,
  country TEXT,
  study_level TEXT,
  english_requirement TEXT,
  official_url TEXT,
  mis_updated_at TEXT,
  synced_at TEXT DEFAULT CURRENT_TIMESTAMP
);
