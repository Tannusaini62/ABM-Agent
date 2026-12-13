/**
 * Research Service for mFilterIt ABM Agent.
 * Interacts with FastAPI / Express backend research endpoints.
 */

import { apiClient } from './apiClient';
import { ResearchReport, ResearchHistoryItem, ResearchSource, ResearchInput } from '../types/research';

class ResearchService {
  async startAccountResearch(accountId: string): Promise<ResearchReport> {
    return apiClient<ResearchReport>(`/api/accounts/${accountId}/research`, {
      method: 'POST',
    });
  }

  async getAccountResearchHistory(accountId: string): Promise<ResearchHistoryItem[]> {
    return apiClient<ResearchHistoryItem[]>(`/api/accounts/${accountId}/research`);
  }

  async getResearchReport(researchId: string): Promise<ResearchReport> {
    return apiClient<ResearchReport>(`/api/research/${researchId}`);
  }

  async rerunResearch(researchId: string): Promise<ResearchReport> {
    return apiClient<ResearchReport>(`/api/research/${researchId}/rerun`, {
      method: 'POST',
    });
  }

  async getResearchSources(researchId: string): Promise<ResearchSource[]> {
    return apiClient<ResearchSource[]>(`/api/research/${researchId}/sources`);
  }

  async researchCompanyDirect(input: ResearchInput): Promise<ResearchReport> {
    return apiClient<ResearchReport>('/api/research/company', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  async getAllResearchReports(): Promise<ResearchReport[]> {
    return apiClient<ResearchReport[]>('/api/research');
  }

  async getCampaignResearchReports(campaignId: string): Promise<ResearchReport[]> {
    return apiClient<ResearchReport[]>(`/api/campaigns/${campaignId}/research`);
  }
}

export const researchService = new ResearchService();
