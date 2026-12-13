/**
 * Outreach and email drafting domain models (Phase 6).
 */

export type EmailDraftStatus = 'draft' | 'needs_review' | 'edited' | 'approved' | 'rejected' | 'ready_for_send' | 'pending_approval' | 'sent';
export type EmailVariantType = 'concise' | 'consultative' | 'insight_led';

export interface EmailDraftSource {
  id: string;
  email_draft_id: string;
  source_id?: string;
  source_type: string;
  claim: string;
  evidence: string;
  source_title?: string;
  source_url?: string;
  source_domain?: string;
  created_at: string;
}

export interface EmailDraftVersion {
  id: string;
  email_draft_id: string;
  version: number;
  subject: string;
  body: string;
  cta: string;
  changed_by?: string;
  change_type?: string;
  created_at: string;
}

export interface EmailDraft {
  id: string;
  campaign_id: string;
  account_id: string;
  person_id: string;
  email_intelligence_id: string | null;
  variant_type: EmailVariantType;
  subject: string;
  body: string;
  cta: string;
  personalization_reason?: string;
  relevant_solution?: string;
  solution_reason?: string;
  status: EmailDraftStatus;
  version: number;
  generated_by?: string;
  generation_run_id?: string;
  rejection_reason?: string;
  approved_at?: string;
  rejected_at?: string;
  created_at: string;
  updated_at: string;
  
  // Enriched fields from GET /api/email-drafts/:id
  email_draft_sources?: EmailDraftSource[];
  email_draft_versions?: EmailDraftVersion[];
  people?: any;
  person?: any;
  target_accounts?: any;
  email_intelligence?: any;
  campaigns?: any;
}

export interface EmailGenerationRun {
  id: string;
  campaign_id: string;
  account_id: string;
  person_id: string;
  model: string;
  status: 'in_progress' | 'completed' | 'failed';
  error_message?: string;
  created_at: string;
}
