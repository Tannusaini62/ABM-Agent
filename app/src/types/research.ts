/**
 * Research domain types for mFilterIt ABM Agent (Phase 3).
 * Strongly typed models separating FACT from INTERPRETATION with verified source links.
 */

export type SourceType =
  | 'official_company'
  | 'press_release'
  | 'news'
  | 'investor'
  | 'careers'
  | 'industry'
  | 'other_public';

export type FindingType = 'fact' | 'interpretation' | 'signal' | 'unknown';
export type ConfidenceLevel = 'high' | 'medium' | 'low';

export interface ResearchSource {
  source_title: string;
  source_url: string;
  source_domain: string;
  source_type: SourceType | string;
  published_date?: string;
  accessed_at: string;
  relevance: string;
}

export interface ResearchFinding {
  id?: string;
  research_report_id?: string;
  finding: string;
  finding_type: FindingType;
  category:
    | 'company'
    | 'digital'
    | 'marketing'
    | 'advertising'
    | 'news'
    | 'business'
    | 'industry'
    | 'abm'
    | 'mfilterit';
  confidence: ConfidenceLevel;
  source_title?: string;
  source_url?: string;
  source_domain?: string;
  published_date?: string;
  created_at?: string;
}

export interface CompanyProfile {
  official_name: string;
  website: string;
  headquarters: string;
  industry: string;
  business_description: string;
  main_products: string[];
  markets_served: string[];
}

export interface DigitalPresence {
  website: string;
  digital_channels: string[];
  ecommerce_properties: string[];
  mobile_app_presence: string;
  digital_initiatives: string[];
  customer_acquisition_signals: string[];
}

export interface RecentSignal {
  title: string;
  summary: string;
  date?: string;
  source: string;
  source_url?: string;
}

export interface MarketingSignals {
  digital_advertising_signals: string[];
  performance_marketing: string[];
  campaign_activity: string[];
  marketing_tech: string[];
}

export interface IndustryContext {
  sector_trends: string[];
  market_drivers: string[];
  regulatory_factors: string[];
}

export interface AbmOpportunities {
  target_angles: string[];
  recommended_focus_areas: string[];
  stakeholder_talking_points: string[];
}

export interface MfilteritRelevance {
  relevance_summary: string;
  potential_solution_areas: string[];
  observations: string[];
  cautions: string;
}

export interface ResearchReport {
  id: string;
  campaign_id?: string;
  target_account_id?: string;
  company_name: string;
  research_status: 'not_started' | 'in_progress' | 'completed' | 'failed';
  summary: string;
  company_profile: CompanyProfile;
  digital_presence: DigitalPresence;
  recent_signals: RecentSignal[];
  marketing_signals: MarketingSignals;
  industry_context: IndustryContext;
  abm_opportunities: AbmOpportunities;
  mfilterit_relevance: MfilteritRelevance;
  qualification?: any;
  sources: ResearchSource[];
  findings?: ResearchFinding[];
  research_started_at: string;
  research_completed_at?: string;
  created_at: string;
  updated_at: string;
}

export interface ResearchHistoryItem {
  id: string;
  target_account_id: string;
  company_name: string;
  research_status: string;
  created_at: string;
  source_count: number;
  finding_count: number;
  summary: string;
}

export interface ResearchInput {
  company_name: string;
  website?: string;
  country?: string;
  industry?: string;
  campaign_id?: string;
  target_account_id?: string;
}

export interface CompanyResearchQuery {
  companyName: string;
  websiteUrl: string;
  country: string;
  industry: string;
}

export interface PeopleResearchQuery {
  company: string;
  targetDepartment: string;
  targetJobTitle: string;
  seniority: string;
  location: string;
}
