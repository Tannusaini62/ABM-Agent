import axios from 'axios';

const api = axios.create({
  baseURL: '',
});

// Simple interceptor to retry requests on network errors or transient 502/503 errors (e.g. during server restart)
api.interceptors.response.use(
  response => response,
  async (error: any) => {
    if (axios.isCancel(error) || error.name === 'CanceledError' || error.name === 'AbortError') {
      return Promise.reject(error);
    }
    const { config } = error;
    if (!config) return Promise.reject(error);

    // Initialise retry count
    config.__retryCount = config.__retryCount || 0;

    // Only retry on network errors or 502/503/504 status codes
    const isNetworkError = !error.response;
    const isTransientError = error.response && [502, 503, 504].includes(error.response.status);

    if ((isNetworkError || isTransientError) && config.__retryCount < 3) {
      config.__retryCount += 1;
      const backoffDelay = Math.min(1000 * Math.pow(2, config.__retryCount), 5000);
      console.warn(`[Axios Interceptor] Transient error detected (${error.message}). Retrying in ${backoffDelay}ms (Attempt ${config.__retryCount}/3)...`);
      await new Promise(resolve => setTimeout(resolve, backoffDelay));
      return api(config);
    }

    // Fallback default values for specific critical get APIs during permanent offline downtime
    if (config.method === 'get') {
      if (config.url.endsWith('/steps')) {
        console.warn(`[Axios Fallback] Falling back to empty array for steps due to persistent error:`, error.message);
        return { data: [] };
      }
      if (config.url.includes('/tasks')) {
        console.warn(`[Axios Fallback] Falling back to null/empty array for tasks due to persistent error:`, error.message);
        return { data: config.url.endsWith('/tasks') ? [] : null };
      }
    }

    return Promise.reject(error);
  }
);

export interface AgentTask {
  id: string;
  goal: string;
  geography: string;
  status: 'QUEUED' | 'PLANNING' | 'RESEARCHING' | 'VALIDATING' | 'COMPLETED' | 'COMPLETED_WITH_NO_RESULTS' | 'COMPLETED_WITH_ERRORS' | 'FAILED' | 'CANCELLED' | string;
  started_at?: string;
  updated_at?: string;
  completed_at?: string | null;
  current_step?: string;
  progress?: number;
  error?: string;
  provider?: string;
  retry_count?: number;
  current_step_id: string | null;
  confidence: number;
  reasoning?: string;
  plan_summary?: string;
  findings?: any[];
  error_message?: string;
  failed_stage?: string;
  failed_at?: string;
  created_at: string;
}

export interface AgentStep {
  id: string;
  task_id: string;
  order: number;
  type: string;
  description: string;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  tool_used: string | null;
  observation: string | null;
  result: any | null;
  error: string | null;
}

export const agentService = {
  async createTask(goal: string, geography: string): Promise<AgentTask> {
    const res = await api.post('/api/agent/tasks', { goal, geography });
    return res.data;
  },

  async getTasks(options?: { signal?: AbortSignal }): Promise<AgentTask[]> {
    const res = await api.get('/api/agent/tasks', options);
    return res.data;
  },

  async getTask(id: string, options?: { signal?: AbortSignal }): Promise<AgentTask> {
    const res = await api.get(`/api/agent/tasks/${id}`, options);
    return res.data;
  },

  async getTaskSteps(id: string, options?: { signal?: AbortSignal }): Promise<AgentStep[]> {
    const res = await api.get(`/api/agent/tasks/${id}/steps`, options);
    return res.data;
  },

  async cancelTask(id: string): Promise<AgentTask> {
    const res = await api.post(`/api/agent/tasks/${id}/cancel`);
    return res.data;
  },

  async runMarketResearch(industry: string, geography: string) {
    const res = await api.post('/api/market/research', { industry, geography });
    return res.data;
  },

  async sendConversationalFollowUp(taskId: string, instruction: string) {
    const res = await api.post(`/api/agent/tasks/${taskId}/conversational-followup`, { instruction });
    return res.data;
  }
};
