
export interface SenderAccount {
  id: string;
  display_name: string;
  email_address: string;
  provider: 'microsoft';
  status: 'connected' | 'disconnected' | 'authorization_required' | 'error';
  connected_at: string;
  last_used_at?: string;
}

export interface EmailSend {
  id: string;
  email_draft_id: string;
  campaign_id: string;
  account_id: string;
  person_id: string;
  sender_account_id: string;
  sender_email: string;
  recipient_email: string;
  subject: string;
  status: 'pending' | 'sending' | 'sent' | 'failed';
  sent_at?: string;
  failure_reason?: string;
  created_at: string;
}

class SenderService {
  async getAuthUrl(): Promise<{ url: string }> {
    const res = await fetch('/api/outlook/auth-url');
    if (!res.ok) throw new Error('Failed to get auth URL');
    return res.json();
  }

  async getSenderAccounts(): Promise<SenderAccount[]> {
    const res = await fetch('/api/sender-accounts');
    if (!res.ok) throw new Error('Failed to fetch sender accounts');
    return res.json();
  }

  async deleteSenderAccount(id: string): Promise<void> {
    const res = await fetch(`/api/sender-accounts/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('Failed to delete sender account');
  }

  async sendEmail(draftId: string, senderAccountId: string, confirmed: boolean, verifiedEmailId?: string | null): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`/api/email-drafts/${draftId}/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        sender_account_id: senderAccountId, 
        human_confirmed: confirmed,
        verified_email_id: verifiedEmailId
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to send email');
    return data;
  }

  async getCampaignSends(campaignId: string): Promise<EmailSend[]> {
    const res = await fetch(`/api/campaigns/${campaignId}/sends`);
    if (!res.ok) throw new Error('Failed to fetch campaign sends');
    return res.json();
  }
}

export const senderService = new SenderService();
