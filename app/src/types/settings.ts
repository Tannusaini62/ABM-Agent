/**
 * System settings and configuration types.
 */

export interface SystemSettings {
  general: {
    workspaceName: string;
    organization: string;
    timezone: string;
    dateFormat: string;
  };
  aiConfiguration: {
    model: string;
    temperature: number;
    maxOutputTokens: number;
    apiKeyConfigured: boolean;
    maskedApiKey: string;
  };
  database: {
    provider: 'MySQL';
    connected: boolean;
  };
  email: {
    provider: 'Gmail OAuth' | 'SMTP';
    status: 'unconfigured' | 'connected' | 'pending';
    senderAddress: string;
    rateLimitPerHour: number;
  };
  research: {
    searchProvider: 'Google Search API' | 'Custom Search';
    enrichmentEnabled: boolean;
    newsLookbackDays: number;
  };
  agentControls: {
    autonomousExecution: boolean;
    requireHumanApprovalForOutreach: boolean;
    maxParallelAccounts: number;
    activityLoggingLevel: 'info' | 'debug' | 'error';
  };
  security: {
    roleBasedAccess: boolean;
    enforceMfa: boolean;
    auditLogsEnabled: boolean;
  };
}
