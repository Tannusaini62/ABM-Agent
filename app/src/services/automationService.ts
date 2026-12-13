import { apiClient } from './apiClient';

export interface Automation {
  id: string;
  campaign_id: string;
  name: string;
  status: 'active' | 'paused' | 'completed' | 'archived';
  approval_mode: 'approval_required' | 'fully_automated';
  timezone: string;
  send_window_start: string;
  send_window_end: string;
  business_days_only: boolean;
  campaigns?: { name: string };
  automation_steps?: AutomationStep[];
  automation_enrollments?: AutomationEnrollment[];
  enrollment_count?: number;
  reply_count?: number;
  created_at: string;
  updated_at: string;
}

export interface AutomationStep {
  id: string;
  automation_id: string;
  step_order: number;
  step_type: 'initial_email' | 'follow_up' | 'thank_you' | 'final_follow_up';
  delay_value: number;
  delay_unit: 'hours' | 'days';
  condition_type: 'no_reply' | 'positive_reply';
  template_id?: string;
  email_draft_id?: string;
  auto_generate: boolean;
  requires_approval: boolean;
  active: boolean;
}

export interface AutomationEnrollment {
  id: string;
  automation_id: string;
  campaign_id: string;
  account_id: string;
  person_id: string;
  person_email_id: string;
  current_step: number;
  status: 'active' | 'waiting' | 'scheduled' | 'sent' | 'replied' | 'paused' | 'stopped' | 'completed' | 'failed';
  enrolled_at: string;
  next_action_at: string;
  last_action_at?: string;
  stop_reason?: string;
  timezone: string;
  people?: {
    full_name: string;
    company_name: string;
  };
}

export interface AutomationStats {
  active_sequences: number;
  scheduled_followups: number;
  emails_sent: number;
  replies: number;
  positive_replies: number;
  sequences_stopped: number;
  meetings: number;
}

class AutomationService {
  async getAutomations(): Promise<Automation[]> {
    return apiClient<Automation[]>('/api/automations');
  }

  async getAutomation(id: string): Promise<Automation> {
    return apiClient<Automation>(`/api/automations/${id}`);
  }

  async createAutomation(data: any): Promise<Automation> {
    return apiClient<Automation>('/api/automations', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async enrollContacts(automationId: string, personIds: string[]): Promise<any> {
    return apiClient<any>(`/api/automations/${automationId}/enroll`, {
      method: 'POST',
      body: JSON.stringify({ person_ids: personIds }),
    });
  }

  async getStats(): Promise<AutomationStats> {
    return apiClient<AutomationStats>('/api/automation/stats');
  }

  async getActivity(): Promise<any[]> {
    return apiClient<any[]>('/api/automation/activity');
  }

  async runWorker(): Promise<any> {
    return apiClient<any>('/api/automation/worker/run', {
      method: 'POST',
    });
  }
}

export const automationService = new AutomationService();
