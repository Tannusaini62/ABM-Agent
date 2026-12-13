import axios from 'axios';

const api = axios.create({
  baseURL: '',
});

export interface ApolloAccount {
  id: string;
  name: string;
  website_url: string;
  domain: string;
  primary_phone: string;
  languages: string[];
  alexa_ranking: number;
  twitter_url: string;
  linkedin_url: string;
  facebook_url: string;
  street_address: string;
  city: string;
  state: string;
  country: string;
  postal_code: string;
  logo_url: string;
  short_description: string;
  annual_revenue: number;
  total_funding: number;
  latest_funding_round_date: string;
  latest_funding_amount: number;
  latest_funding_round_name: string;
}

export interface ApolloUsageEvent {
  id: string;
  account_id: string;
  operation: string;
  endpoint: string;
  page?: number;
  per_page?: number;
  credits_used: number;
  requested_count: number;
  returned_count: number;
  campaign_id?: string | null;
  task_id?: string | null;
  provider_response_id?: string | null;
  http_status?: number;
  rate_limits?: any;
  success?: boolean;
  error_code?: string | null;
  error_message?: string | null;
  created_at: string;
}

export interface ApolloCreditUsage {
  credits_available: string;
  credits_used: number;
  credits_remaining: string;
  search_usage: number;
  enrichment_usage: number;
  last_checked: string;
  current_account: {
    provider_name: string;
    provider_account_id: string;
    connected_at?: string;
    last_tested_at?: string;
    api_key_masked?: string;
  };
  rate_limits: {
    requests_24h_left?: string | number;
    limit_24h?: string | number;
    requests_hourly_left?: string | number;
    limit_hourly?: string | number;
  };
  capabilities: {
    organization_search: string;
    organization_enrichment: string;
    people_search: string;
    people_enrichment: string;
  };
  history: ApolloUsageEvent[];
}

export interface ApolloCreditEstimate {
  requested_companies: number;
  maximum_companies_per_page: number;
  pages_required: number;
  estimated_search_credits: number;
  note: string;
}

export const apolloService = {
  async getStatus(): Promise<any> {
    const res = await api.get('/api/integrations/status');
    return res.data.apollo;
  },

  async testConnection(): Promise<any> {
    const res = await api.get('/api/apollo/test');
    return res.data;
  },

  async switchAccount(apiKey: string): Promise<any> {
    const res = await api.post('/api/apollo/switch-account', { api_key: apiKey });
    return res.data;
  },

  async disconnect(): Promise<any> {
    const res = await api.post('/api/apollo/disconnect');
    return res.data;
  },

  async getUsage(): Promise<ApolloCreditUsage> {
    const res = await api.get('/api/apollo/usage');
    return res.data;
  },

  async estimateSearch(requestedCount: number): Promise<ApolloCreditEstimate> {
    const res = await api.post('/api/apollo/estimate-search', { requested_count: requestedCount });
    return res.data;
  },

  async searchAccounts(filters: any): Promise<any> {
    const res = await api.post('/api/apollo/organizations/search', filters);
    return res.data;
  },

  async searchOrganizations(filters: any): Promise<any> {
    const res = await api.post('/api/apollo/organizations/search', filters);
    return res.data;
  },

  async enrichOrganizations(accountIds: string[], domains?: string[]): Promise<any> {
    const res = await api.post('/api/apollo/enrich/organizations', { account_ids: accountIds, domains });
    return res.data;
  },

  async searchPeople(filters: any): Promise<any> {
    const res = await api.post('/api/apollo/search/people', filters);
    return res.data;
  }
};
