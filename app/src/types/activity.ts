/**
 * Agent Activity and Tool execution types.
 */

export type AgentToolType =
  | 'search_company'
  | 'research_company'
  | 'search_news'
  | 'research_topic'
  | 'find_decision_makers'
  | 'find_company_contacts'
  | 'verify_email'
  | 'analyze_account'
  | 'generate_email'
  | 'generate_followup'
  | 'send_email'
  | 'get_email_status'
  | 'save_account'
  | 'save_contact'
  | 'save_activity';

export type ActivityStatus = 'running' | 'completed' | 'failed' | 'paused';

export interface AgentActivityLog {
  id: string;
  timestamp: string;
  action: string;
  account: string;
  status: ActivityStatus;
  toolUsed: AgentToolType | string;
  result: string;
  durationMs: number;
}
