/**
 * People & Decision Maker Research domain types for mFilterIt ABM Agent (Phase 4).
 * Strictly grounded in real verified public evidence, with Fact vs Interpretation discipline.
 */

export type PersonEmploymentStatus = 'current' | 'uncertain' | 'former' | 'unknown';
export type PersonConfidence = 'high' | 'medium' | 'low';
export type PersonVerificationStatus = 'verified' | 'needs_verification' | 'unverified';

export type PersonSourceType =
  | 'official_company'
  | 'leadership_page'
  | 'press_release'
  | 'news'
  | 'professional_profile'
  | 'conference'
  | 'interview'
  | 'industry'
  | 'other_public';

export type PersonFindingType = 'fact' | 'signal' | 'interpretation' | 'unknown';

export interface PersonSource {
  id?: string;
  person_id?: string;
  source_title: string;
  source_url: string;
  source_domain: string;
  source_type: PersonSourceType | string;
  published_date?: string;
  accessed_at: string;
  evidence: string;
  created_at?: string;
}

export interface PersonFinding {
  id?: string;
  research_run_id?: string;
  person_id?: string;
  finding: string;
  finding_type: PersonFindingType;
  confidence: PersonConfidence;
  source_id?: string;
  created_at?: string;
}

export interface PersonRelevance {
  matched_job_title: boolean;
  matched_department: boolean;
  matched_seniority: boolean;
  matched_geography?: boolean;
  reason: string;
}

export interface VerifiedEmail {
  id: string;
  person_id: string;
  email: string;
  verified_at: string;
}

export interface OTPVerification {
  id: string;
  email: string;
  otp_hash: string;
  expires_at: string;
  attempts: number;
  status: 'pending' | 'verified' | 'failed';
  created_at: string;
}

export interface Person {
  id: string;
  campaign_id?: string;
  target_account_id: string;
  account_id?: string;
  full_name: string;
  current_job_title: string;
  department: string;
  seniority?: string;
  location: string;
  professional_profile_url: string | null;
  employment_status: PersonEmploymentStatus;
  confidence: PersonConfidence;
  verification_status: PersonVerificationStatus;
  role_verified?: boolean;
  email_status?: string;
  relevance_reason: string;
  relevance?: PersonRelevance;
  icp_match_score?: number;
  company_name?: string;
  employment_evidence_date?: string;
  email?: string;
  email_address?: string;
  sources?: PersonSource[];
  findings?: PersonFinding[];
  verified_emails?: VerifiedEmail[];
  // Apollo & Mailchimp Integration Tracking
  apollo_organization_id?: string;
  apollo_person_id?: string;
  apollo_last_synced_at?: string;
  apollo_enriched?: boolean;
  apollo_enriched_at?: string;
  source?: 'Mailchimp' | 'Apollo' | 'Web Research' | string;
  mailchimp_account_id?: string;
  mailchimp_audience_id?: string;
  mailchimp_member_id?: string;
  mailchimp_contact_id?: string;
  mailchimp_email_type?: string;
  mailchimp_status?: string;
  mailchimp_vip?: boolean;
  mailchimp_tags?: string[];
  mailchimp_timestamp_opt?: string;
  mailchimp_timestamp_signup?: string;
  mailchimp_last_changed?: string;
  mailchimp_last_synced_at?: string;
  mailchimp_sync_status?: 'synced' | 'failed' | 'pending';
  created_at: string;
  updated_at: string;
}

export interface PeopleResearchRun {
  id: string;
  campaign_id: string;
  target_account_id: string;
  status: 'not_started' | 'in_progress' | 'completed' | 'failed';
  research_depth: 'standard' | 'deep';
  target_roles: string[];
  target_departments: string[];
  started_at: string;
  completed_at?: string;
  people_found_count?: number;
  created_at: string;
  updated_at: string;
}

export interface PeopleResearchInput {
  account_id?: string;
  campaign_id?: string;
  target_departments?: string[];
  target_job_titles?: string[];
  target_seniority?: string;
  location?: string;
  research_depth?: 'standard' | 'deep';
}

// --- AUTONOMOUS AI RESEARCH AGENT TYPES ---

export interface AutonomousResearchPlan {
  geography: string;
  industries: string[];
  company_signals: string[];
  company_size?: string;
  technologies?: string[];
  target_departments: string[];
  target_roles: string[];
  seniority: string;
  required_research_topics: string[];
  exclusions: string[];
  companies_requested: number;
  people_per_company: number;
  mfilterit_context?: string;
}

export type AutonomousResearchStatus = 
  | 'idle' 
  | 'understanding_instruction'
  | 'creating_research_plan'
  | 'discovering_companies'
  | 'evaluating_companies'
  | 'researching_decision_makers'
  | 'verifying_current_roles'
  | 'collecting_business_signals'
  | 'applying_icp'
  | 'validating_sources'
  | 'saving_results'
  | 'planning' 
  | 'discovery' 
  | 'qualification' 
  | 'people_discovery' 
  | 'verification' 
  | 'completed' 
  | 'failed';

export interface AutonomousSignal {
  id: string;
  run_id: string;
  company_id?: string;
  company_name: string;
  signal: string;
  signal_type: string;
  date?: string;
  relevance: string;
  source?: string;
}

export interface AutonomousResearchRun {
  id: string;
  campaign_id?: string;
  instruction: string;
  user_instruction?: string;
  plan: AutonomousResearchPlan | null;
  parsed_research_plan?: AutonomousResearchPlan | null;
  status: AutonomousResearchStatus;
  stage_number?: number;
  stage_name?: string;
  current_step?: string;
  companies_found: number;
  companies_discovered?: number;
  companies_qualified: number;
  people_found: number;
  people_discovered?: number;
  people_verified: number;
  signals_discovered?: number;
  sources_count?: number;
  started_at?: string;
  completed_at?: string;
  error?: string;
  created_at: string;
  updated_at: string;
}

export interface AutonomousDiscoveredCompany {
  id: string;
  run_id: string;
  company_name: string;
  domain: string;
  country: string;
  industry: string;
  description: string;
  signals: string[];
  qualification: 'qualified' | 'partially_qualified' | 'not_qualified';
  qualification_reason: string;
  icp_match_score: number;
  sources: { title: string; url: string }[];
  confidence: number;
  created_at: string;
}

// --- PHASE 5: EMAIL INTELLIGENCE TYPES ---

export type EmailStatus = 'verified' | 'unverified' | 'invalid' | 'not_found' | 'needs_verification';

export interface EmailSource {
  id?: string;
  email_intelligence_id?: string;
  source_title: string;
  source_url: string;
  source_domain: string;
  source_type: 'official_company' | 'contact_page' | 'leadership_page' | 'press_release' | 'conference' | 'professional_profile' | 'public_business_source' | 'verification' | 'other_public';
  evidence: string;
  accessed_at: string;
  created_at?: string;
}

export interface EmailVerificationHistory {
  id?: string;
  email_intelligence_id?: string;
  email: string;
  status: EmailStatus;
  verification_method?: string;
  syntax_valid?: boolean;
  domain_valid?: boolean;
  mx_valid?: boolean;
  evidence?: string;
  verified_at: string;
}

export interface EmailIntelligence {
  id: string;
  person_id: string;
  account_id: string;
  campaign_id: string;
  email: string | null;
  status: EmailStatus;
  confidence: PersonConfidence;
  syntax_valid: boolean;
  domain_valid: boolean;
  mx_valid: boolean;
  source_confirmed: boolean;
  verification_method?: string;
  last_verified_at?: string;
  email_sources?: EmailSource[];
  email_verification_history?: EmailVerificationHistory[];
  created_at: string;
  updated_at: string;
}
