/**
 * People & Decision Maker Research Service for mFilterIt ABM Agent (Phase 4).
 * Interacts with FastAPI / Express backend people research endpoints.
 */

import { apiClient } from './apiClient';
import {
  Person,
  PersonSource,
  PeopleResearchRun,
  PeopleResearchInput,
  EmailIntelligence,
  AutonomousResearchRun,
  AutonomousDiscoveredCompany,
  AutonomousSignal,
} from '../types/people';

class PeopleService {
  async startPeopleResearch(
    accountId: string,
    input?: PeopleResearchInput
  ): Promise<{ run: PeopleResearchRun; people: Person[] }> {
    return apiClient<{ run: PeopleResearchRun; people: Person[] }>(
      `/api/accounts/${accountId}/people-research`,
      {
        method: 'POST',
        body: JSON.stringify(input || {}),
      }
    );
  }

  // --- AUTONOMOUS AI RESEARCH AGENT ---

  async startAutonomousResearch(
    instruction: string,
    campaignId?: string,
    options?: {
      companies_requested?: number;
      people_per_company?: number;
      research_depth?: 'standard' | 'deep';
    }
  ): Promise<AutonomousResearchRun> {
    return apiClient<AutonomousResearchRun>('/api/research/autonomous', {
      method: 'POST',
      body: JSON.stringify({ 
        instruction, 
        campaign_id: campaignId,
        ...options
      }),
    });
  }

  async getAutonomousResearchRun(runId: string): Promise<AutonomousResearchRun> {
    return apiClient<AutonomousResearchRun>(`/api/research/autonomous/${runId}`);
  }

  async getAutonomousDiscoveredCompanies(runId: string): Promise<AutonomousDiscoveredCompany[]> {
    return apiClient<AutonomousDiscoveredCompany[]>(`/api/research/autonomous/${runId}/companies`);
  }

  async getAutonomousDiscoveredPeople(runId: string): Promise<Person[]> {
    return apiClient<Person[]>(`/api/research/autonomous/${runId}/people`);
  }

  async getAutonomousDiscoveredSignals(runId: string): Promise<AutonomousSignal[]> {
    return apiClient<AutonomousSignal[]>(`/api/research/autonomous/${runId}/signals`);
  }

  async getAutonomousResearchHistory(): Promise<AutonomousResearchRun[]> {
    return apiClient<AutonomousResearchRun[]>('/api/research/autonomous');
  }

  // --- PHASE 5: EMAIL INTELLIGENCE ---

  async discoverEmail(personId: string): Promise<EmailIntelligence> {
    return apiClient<EmailIntelligence>(`/api/people/${personId}/discover-email`, {
      method: 'POST',
    });
  }

  async getPersonEmailIntelligence(personId: string): Promise<EmailIntelligence[]> {
    return apiClient<EmailIntelligence[]>(`/api/people/${personId}/email-intelligence`);
  }

  async getCampaignEmailIntelligence(campaignId: string): Promise<EmailIntelligence[]> {
    return apiClient<EmailIntelligence[]>(`/api/campaigns/${campaignId}/email-intelligence`);
  }

  async getAccountPeople(accountId: string): Promise<Person[]> {
    return apiClient<Person[]>(`/api/accounts/${accountId}/people`);
  }

  async getAccountPeopleResearchHistory(accountId: string): Promise<PeopleResearchRun[]> {
    return apiClient<PeopleResearchRun[]>(`/api/accounts/${accountId}/people-research`);
  }

  async getPerson(personId: string): Promise<Person> {
    return apiClient<Person>(`/api/people/${personId}`);
  }

  async getPersonSources(personId: string): Promise<PersonSource[]> {
    return apiClient<PersonSource[]>(`/api/people/${personId}/sources`);
  }

  async rerunPeopleResearch(
    runId: string
  ): Promise<{ run: PeopleResearchRun; people: Person[] }> {
    return apiClient<{ run: PeopleResearchRun; people: Person[] }>(
      `/api/people-research/${runId}/rerun`,
      {
        method: 'POST',
      }
    );
  }

  async updatePerson(personId: string, updates: Partial<Person>): Promise<Person> {
    return apiClient<Person>(`/api/people/${personId}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
  }

  async getAllPeople(filters?: Record<string, string>): Promise<Person[]> {
    const params = new URLSearchParams();
    if (filters) {
      Object.entries(filters).forEach(([key, val]) => {
        if (val) params.append(key, val);
      });
    }
    const query = params.toString() ? `?${params.toString()}` : '';
    return apiClient<Person[]>(`/api/people${query}`);
  }

  async getCampaignPeople(campaignId: string): Promise<Person[]> {
    return apiClient<Person[]>(`/api/campaigns/${campaignId}/people`);
  }

  // --- PHASE 7: BUSINESS EMAIL VERIFICATION ---

  async sendOTP(email: string, personId: string): Promise<{ success: boolean; message: string }> {
    return apiClient<{ success: boolean; message: string }>('/api/verify/send-otp', {
      method: 'POST',
      body: JSON.stringify({ email, person_id: personId }),
    });
  }

  async confirmOTP(email: string, otp: string, personId: string): Promise<{ success: boolean; message: string; verifiedEmail: any }> {
    return apiClient<{ success: boolean; message: string; verifiedEmail: any }>('/api/verify/confirm-otp', {
      method: 'POST',
      body: JSON.stringify({ email, otp, person_id: personId }),
    });
  }

  async getVerifiedEmails(personId: string): Promise<any[]> {
    return apiClient<any[]>(`/api/people/${personId}/verified-emails`);
  }
}

export const peopleService = new PeopleService();
