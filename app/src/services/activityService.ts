import { apiClient } from './apiClient';
import { AgentActivityLog } from '../types/activity';

class ActivityService {
  async getLogs(filters: { campaign_id?: string; account_id?: string } = {}): Promise<AgentActivityLog[]> {
    const params = new URLSearchParams(filters as any).toString();
    return apiClient<AgentActivityLog[]>(`/api/activity/logs${params ? `?${params}` : ''}`);
  }
}

export const activityService = new ActivityService();
