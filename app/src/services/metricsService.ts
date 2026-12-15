import { apiClient } from './apiClient';

export interface GlobalMetrics {
  db_error?: string | null;
  on_backup?: boolean;
  campaigns: number;
  target_accounts: number;
  companies?: number;
  industries?: number;
  opened_emails?: number;
  people_emailed?: number;
  tracked_people?: number;
  open_rate?: number;
  accounts_discovered: number;
  accounts_researched: number;
  accounts_qualified: number;
  accounts_not_qualified: number;
  outreach_ready: number;
  outreach_approved: number;
  emails_sent: number;
  delivery_results: string;
  bounce_count: number;
  unsubscribe_count: number;
  contacts: number;
  opens: number;
  clicks: number;
  replies: number;
  engaged_accounts: number;
  converted_accounts: number;
  last_updated: string;
  data_source: string;
  // Dashboard legacy compatibility
  qualified: number;
  verified_emails: number;
  active_automations: number;
  positive_replies: number;
}

class MetricsService {
  async getGlobalMetrics(): Promise<GlobalMetrics> {
    return apiClient<GlobalMetrics>('/api/metrics/global');
  }

  async getOptimizations(): Promise<any[]> {
    return apiClient<any[]>('/api/metrics/optimizations');
  }
}

export const metricsService = new MetricsService();
