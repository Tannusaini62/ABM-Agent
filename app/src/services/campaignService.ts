/**
 * Campaign Service & Repository.
 * Communicates directly with backend API endpoints backed by MySQL.
 * Service-role credentials remain strictly server-side.
 */

import { apiClient } from './apiClient';
import { Campaign, TargetAccount, CampaignCreateInput } from '../types/campaign';

class CampaignService {
  async getCampaigns(): Promise<Campaign[]> {
    return apiClient<Campaign[]>('/api/campaigns');
  }

  async getCampaign(id: string): Promise<Campaign> {
    return apiClient<Campaign>(`/api/campaigns/${id}`);
  }

  async createCampaign(data: CampaignCreateInput): Promise<Campaign> {
    const payload = {
      name: data.name,
      description: data.description,
      target_geography: data.target_geography || data.targetGeography || [],
      target_industries: data.target_industries || data.targetIndustries || [],
      company_sizes: data.company_sizes || data.companySize || [],
      target_job_titles: data.target_job_titles || data.targetJobTitles || [],
      account_list: data.account_list || data.targetAccountList || [],
      objective: data.objective,
      status: data.status || 'active',
      target_solution: data.target_solution || data.targetSolution,
      solution_id: data.solution_id || data.solutionId,
      solution_title: data.solution_title || data.solutionTitle,
      target_pillar: data.target_pillar,
      solution_url: data.solution_url,
    };

    return apiClient<Campaign>('/api/campaigns', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateCampaign(id: string, data: Partial<Campaign>): Promise<Campaign> {
    return apiClient<Campaign>(`/api/campaigns/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteCampaign(id: string): Promise<{ success: boolean; deleted_id: string }> {
    return apiClient<{ success: boolean; deleted_id: string }>(`/api/campaigns/${id}`, {
      method: 'DELETE',
    });
  }

  // --- TARGET ACCOUNTS ---

  async getTargetAccounts(campaignId?: string): Promise<TargetAccount[]> {
    if (campaignId) {
      return apiClient<TargetAccount[]>(`/api/campaigns/${campaignId}/accounts`);
    }
    return apiClient<TargetAccount[]>('/api/accounts/all');
  }

  async createTargetAccount(
    campaignId: string,
    data: {
      company_name: string;
      website?: string;
      country?: string;
      industry?: string;
      company_size?: string;
      status?: string;
      research_status?: string;
    }
  ): Promise<TargetAccount> {
    return apiClient<TargetAccount>(`/api/campaigns/${campaignId}/accounts`, {
      method: 'POST',
      body: JSON.stringify({
        company_name: data.company_name,
        website: data.website || '',
        country: data.country || '',
        industry: data.industry || '',
        company_size: data.company_size || '',
        status: data.status || 'target',
        research_status: data.research_status || 'not_started',
      }),
    });
  }

  async updateTargetAccount(
    id: string,
    data: Partial<TargetAccount>
  ): Promise<TargetAccount> {
    return apiClient<TargetAccount>(`/api/accounts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteTargetAccount(id: string): Promise<{ success: boolean; deleted_id: string }> {
    return apiClient<{ success: boolean; deleted_id: string }>(`/api/accounts/${id}`, {
      method: 'DELETE',
    });
  }

  async addBatchIcpAccounts(campaignId: string, items: any[]): Promise<any> {
    return apiClient<any>(`/api/campaigns/${campaignId}/accounts/batch-icp`, {
      method: 'POST',
      body: JSON.stringify({ items }),
    });
  }
}

export const campaignService = new CampaignService();
