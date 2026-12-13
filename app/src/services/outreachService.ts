import { apiClient } from './apiClient';
import { EmailDraft } from '../types/outreach';

class OutreachService {
  async generateEmailDrafts(personId: string, context?: any): Promise<EmailDraft[]> {
    return apiClient<EmailDraft[]>(`/api/people/${personId}/email-drafts`, {
      method: 'POST',
      body: context ? JSON.stringify(context) : undefined,
    });
  }

  async getPersonEmailDrafts(personId: string): Promise<EmailDraft[]> {
    try {
      return await apiClient<EmailDraft[]>(`/api/people/${personId}/email-drafts`);
    } catch {
      return [];
    }
  }

  async getEmailDraftDetails(draftId: string): Promise<EmailDraft> {
    return apiClient<EmailDraft>(`/api/email-drafts/${draftId}`);
  }

  async updateEmailDraft(draftId: string, updates: Partial<EmailDraft>): Promise<EmailDraft> {
    return apiClient<EmailDraft>(`/api/email-drafts/${draftId}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
  }

  async approveEmailDraft(draftId: string): Promise<EmailDraft> {
    return apiClient<EmailDraft>(`/api/email-drafts/${draftId}/approve`, {
      method: 'POST',
    });
  }

  async rejectEmailDraft(draftId: string, reason?: string): Promise<EmailDraft> {
    return apiClient<EmailDraft>(`/api/email-drafts/${draftId}/reject`, {
      method: 'POST',
      body: JSON.stringify({ rejection_reason: reason }),
    });
  }

  async getCampaignOutreachMetrics(campaignId: string): Promise<any> {
    return apiClient<any>(`/api/campaigns/${campaignId}/outreach-metrics`);
  }

  async getEmailDrafts(params: { status?: string; campaign_id?: string } = {}): Promise<EmailDraft[]> {
    const query = new URLSearchParams(params as any).toString();
    return apiClient<EmailDraft[]>(`/api/email-drafts${query ? `?${query}` : ''}`);
  }
}

export const outreachService = new OutreachService();
