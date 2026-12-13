/**
 * Campaign & Target Account domain models for mFilterIt ABM Agent.
 */

export type CampaignObjective =
  | 'account_research'
  | 'demand_generation'
  | 'outbound_outreach'
  | 'product_awareness'
  | 'lead_generation'
  | 'account_expansion'
  | 'Account Research'
  | 'Demand Generation'
  | 'Outbound Outreach'
  | 'Product Awareness'
  | 'Lead Generation'
  | 'Account Expansion';

export type CampaignStatus = 'draft' | 'active' | 'paused' | 'completed' | 'archived';

export interface Campaign {
  id: string;
  name: string;
  description: string;
  target_geography: string[];
  target_industries: string[];
  company_sizes: string[];
  target_job_titles: string[];
  account_list: string[];
  objective: CampaignObjective | string;
  status: CampaignStatus | string;
  sender_account_id?: string;
  target_solution?: string;
  solution_id?: string;
  solution_title?: string;
  target_pillar?: string;
  solution_url?: string;
  accounts_count?: number;
  emails_sent?: number;
  is_running?: boolean;
  launched_at?: string;
  created_at: string;
  updated_at: string;
  // Aliases for compatibility
  targetGeography?: string[];
  targetIndustries?: string[];
  companySize?: string[];
  targetJobTitles?: string[];
  targetAccountList?: string[];
  targetSolution?: string;
  solutionId?: string;
  solutionTitle?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CampaignCreateInput {
  name: string;
  description: string;
  target_geography?: string[];
  target_industries?: string[];
  company_sizes?: string[];
  target_job_titles?: string[];
  account_list?: string[];
  objective: CampaignObjective | string;
  status?: CampaignStatus | string;
  target_solution?: string;
  solution_id?: string;
  solution_title?: string;
  target_pillar?: string;
  solution_url?: string;
  targetGeography?: string[];
  targetIndustries?: string[];
  companySize?: string[];
  targetJobTitles?: string[];
  targetAccountList?: string[];
  targetSolution?: string;
  solutionId?: string;
  solutionTitle?: string;
}

export type AccountStatus = 
  | 'DISCOVERED' 
  | 'RESEARCHING' 
  | 'QUALIFIED' 
  | 'REVIEW' 
  | 'NOT QUALIFIED' 
  | 'OUTREACH READY' 
  | 'CONTACTED' 
  | 'ENGAGED' 
  | 'CONVERTED' 
  | 'DISQUALIFIED'
  | 'target' 
  | 'researched' 
  | 'qualified' 
  | 'disqualified';
export type AccountResearchStatus = 'not_started' | 'in_progress' | 'completed' | 'failed';

export interface TargetAccount {
  id: string;
  campaign_id?: string;
  campaignId?: string;
  company_name: string;
  companyName?: string;
  website?: string;
  country?: string;
  industry?: string;
  company_size?: string;
  description?: string;
  status: AccountStatus | string;
  research_status: AccountResearchStatus | string;
  qualification_status?: 'QUALIFIED' | 'REVIEW' | 'NOT QUALIFIED' | 'DISQUALIFIED' | string;
  qualification_reason?: string;
  outreach_status?: 'NOT_READY' | 'OUTREACH_READY' | 'CONTACTED' | 'ENGAGED' | 'CONVERTED' | string;
  qualified_at?: string;
  last_researched_at?: string;
  last_contacted_at?: string;
  apollo_organization_id?: string;
  apollo_last_synced_at?: string;
  apollo_enriched?: boolean;
  apollo_enriched_at?: string;
  annual_revenue?: string | number;
  technologies?: string[];
  phone?: string;
  created_at?: string;
  updated_at?: string;
}
