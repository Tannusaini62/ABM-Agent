/**
 * Ideal Customer Profile (ICP) types for mFilterIt ABM Agent.
 */

export interface ICPDefinition {
  id?: string;
  campaign_id?: string;
  campaignId?: string;
  industries: string[];
  geographies: string[];
  headcount_ranges: string[];
  revenue_ranges: string[];
  technology_signals: string[];
  company_types?: string[];
  business_models?: string[];
  solution_relevance?: string[];
  exclusion_criteria?: string;
  target_roles?: string[];
  explanation?: string;
  departments: string[];
  job_titles: string[];
  seniority_levels: string[];
  qualification_criteria: string;
  created_at?: string;
  updated_at?: string;
  // Aliases for compatibility
  name?: string;
  targetGeography?: string[];
  companySize?: string[];
  revenueRange?: string[];
  techBusinessSignals?: string[];
  targetDepartments?: string[];
  targetJobTitles?: string[];
  targetSeniority?: string[];
  qualificationCriteria?: string;
  updatedAt?: string;
}
