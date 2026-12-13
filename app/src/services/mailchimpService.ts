import axios from 'axios';

const api = axios.create({
  baseURL: '',
});

export interface MailchimpList {
  id: string;
  name: string;
  contact: {
    company: string;
    address1: string;
    city: string;
    state: string;
    zip: string;
    country: string;
  };
  stats: {
    member_count: number;
    unsubscribe_count: number;
    cleaned_count: number;
  };
}

export interface MailchimpSyncLog {
  id: string;
  mailchimp_account_id: string;
  audience_id: string;
  sync_type: string;
  last_synced_at: string;
  sync_status: 'completed' | 'failed' | 'in_progress';
  sync_started_at: string;
  sync_completed_at: string;
  records_created: number;
  records_updated: number;
  records_skipped: number;
  errors?: string[];
}

export interface MailchimpImportPreview {
  audience_id: string;
  total_items: number;
  members_fetched: number;
  new_contacts: number;
  existing_contacts: number;
  updated_contacts: number;
}

export interface MailchimpImportResult {
  success: boolean;
  imported: number;
  updated: number;
  skipped: number;
  failed: number;
  total_processed: number;
  sync_log: MailchimpSyncLog;
}

export const mailchimpService = {
  async getStatus(): Promise<any> {
    const res = await api.get('/api/integrations/status');
    return res.data.mailchimp;
  },

  async testConnection(): Promise<any> {
    const res = await api.get('/api/mailchimp/test');
    return res.data;
  },

  async switchAccount(apiKey: string, serverPrefix?: string): Promise<any> {
    const res = await api.post('/api/mailchimp/switch-account', {
      api_key: apiKey,
      server_prefix: serverPrefix
    });
    return res.data;
  },

  async disconnect(): Promise<any> {
    const res = await api.post('/api/mailchimp/disconnect');
    return res.data;
  },

  async getLists(): Promise<{ lists: MailchimpList[] }> {
    const res = await api.get('/api/mailchimp/lists');
    return res.data;
  },

  async previewImport(audienceId: string): Promise<MailchimpImportPreview> {
    const res = await api.post(`/api/mailchimp/audiences/${audienceId}/preview-import`);
    return res.data;
  },

  async importAudience(audienceId: string, syncType: 'initial' | 'incremental' | 'manual' = 'manual'): Promise<MailchimpImportResult> {
    const res = await api.post(`/api/mailchimp/audiences/${audienceId}/import`, {
      sync_type: syncType
    });
    return res.data;
  },

  async getSyncLogs(): Promise<MailchimpSyncLog[]> {
    const res = await api.get('/api/mailchimp/sync-logs');
    return res.data;
  },

  async addContact(listId: string, contact: { email: string, first_name?: string, last_name?: string, company?: string, title?: string, id?: string, person_id?: string }): Promise<any> {
    const res = await api.post(`/api/mailchimp/lists/${listId}/members`, contact);
    return res.data;
  }
};
