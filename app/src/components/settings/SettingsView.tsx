import React, { useState } from 'react';
import {
  Settings,
  Sparkles,
  Database,
  Mail,
  Search,
  Sliders,
  Shield,
  Save,
  CheckCircle2,
  Lock,
  EyeOff,
  Eye,
  Info,
  Zap,
} from 'lucide-react';
import { SenderAccountsSettings } from './SenderAccountsSettings';
import { IntegrationsSettings } from './IntegrationsSettings';
import { GoogleDriveCard } from './GoogleDriveCard';
import { DataStorageStatus } from './DataStorageStatus';
import { OutlookCard } from './OutlookCard';
import { ChangePasswordCard } from './ChangePasswordCard';
import { SystemSettings } from '../../types/settings';

interface SettingsViewProps {
  onShowSuccess: (title: string, message?: string) => void;
  initialTab?: 'general' | 'integrations' | 'ai' | 'database' | 'email' | 'research' | 'agent' | 'security';
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  onShowSuccess,
  initialTab = 'general',
}) => {
  const [activeTab, setActiveTab] = useState<
    'general' | 'integrations' | 'ai' | 'database' | 'email' | 'research' | 'agent' | 'security'
  >(initialTab);

  const [settings, setSettings] = useState<SystemSettings>({
    general: {
      workspaceName: 'mFilterIt Enterprise Growth',
      organization: 'mFilterIt Security Technologies',
      timezone: 'Asia/Kolkata (IST)',
      dateFormat: 'YYYY-MM-DD',
    },
    aiConfiguration: {
      model: 'gemini-2.5-flash',
      temperature: 0.2,
      maxOutputTokens: 2048,
      apiKeyConfigured: true,
      maskedApiKey: '••••••••••••••••••••••••••••••••3A9x',
    },
    database: {
      provider: 'MySQL',
      connected: false,
    },
    email: {
      provider: 'Gmail OAuth',
      status: 'pending',
      senderAddress: 'tannusaini663@gmail.com',
      rateLimitPerHour: 40,
    },
    research: {
      searchProvider: 'Google Search API',
      enrichmentEnabled: false,
      newsLookbackDays: 30,
    },
    agentControls: {
      autonomousExecution: false,
      requireHumanApprovalForOutreach: true,
      maxParallelAccounts: 3,
      activityLoggingLevel: 'info',
    },
    security: {
      roleBasedAccess: true,
      enforceMfa: true,
      auditLogsEnabled: true,
    },
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onShowSuccess('Settings Updated', 'Configuration values saved for current session.');
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#1C1726] tracking-tight">
            System & Agent Settings
          </h2>
          <p className="text-xs text-[#5E5870]">
            Configure model behavior, credentials, database connections, and human-in-the-loop controls
          </p>
        </div>

        <button
          type="button"
          onClick={handleSave}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#530093] hover:bg-[#3A0068] rounded-lg transition-colors whitespace-nowrap shadow-xs self-start sm:self-auto"
        >
          <Save className="w-4 h-4" />
          <span>Save Changes</span>
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-[#ECE4F3] pb-px overflow-x-auto">
        {[
          { id: 'general', label: 'General', icon: Settings },
          { id: 'integrations', label: 'Integrations', icon: Zap },
          { id: 'ai', label: 'AI Configuration', icon: Sparkles },
          { id: 'database', label: 'Data storage', icon: Database },
          { id: 'research', label: 'Research', icon: Search },
          { id: 'agent', label: 'Agent Controls', icon: Sliders },
          { id: 'security', label: 'Security', icon: Shield },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`flex items-center gap-2 px-3.5 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                active
                  ? 'border-[#530093] text-[#530093] font-semibold'
                  : 'border-transparent text-[#5E5870] hover:text-[#1C1726]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Settings Forms */}
      <div className="bg-white rounded-xl border border-[#ECE4F3] p-6 space-y-6">
        {/* TAB 1: General */}
        {activeTab === 'general' && (
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[#1C1726]">Workspace Settings</h3>
              <p className="text-xs text-[#5E5870]">Primary enterprise identity</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#1C1726] mb-1.5">
                  Workspace Name
                </label>
                <input
                  type="text"
                  value={settings.general.workspaceName}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      general: { ...settings.general, workspaceName: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#ECE4F3] bg-white text-[#1C1726] focus:border-[#530093] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1C1726] mb-1.5">
                  Organization
                </label>
                <input
                  type="text"
                  value={settings.general.organization}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      general: { ...settings.general, organization: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#ECE4F3] bg-white text-[#1C1726] focus:border-[#530093] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1C1726] mb-1.5">
                  Timezone
                </label>
                <input
                  type="text"
                  value={settings.general.timezone}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      general: { ...settings.general, timezone: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#ECE4F3] bg-white text-[#1C1726] focus:border-[#530093] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1C1726] mb-1.5">
                  Date Format
                </label>
                <input
                  type="text"
                  value={settings.general.dateFormat}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      general: { ...settings.general, dateFormat: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#ECE4F3] bg-white text-[#1C1726] focus:border-[#530093] focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {/* TAB: Integrations */}
        {activeTab === 'integrations' && (
          <><OutlookCard /><GoogleDriveCard /><IntegrationsSettings /></>
        )}
        {activeTab === 'ai' && (
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[#1C1726]">Google Gemini Configuration</h3>
              <p className="text-xs text-[#5E5870]">
                Underlying model parameters for ABM reasoning, account research synthesis, and email generation
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#FAF8FC] border border-[#ECE4F3] space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold text-[#1C1726]">API Key Status</span>
                  <p className="text-[11px] text-[#5E5870]">
                    Injected via secure environment variable GEMINI_API_KEY
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Configured in Secrets
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#5E5870] mb-1">
                  Masked Secret Token
                </label>
                <div className="flex items-center gap-2 font-mono text-xs text-[#1C1726] bg-white p-2 rounded-lg border border-[#ECE4F3]">
                  <Lock className="w-3.5 h-3.5 text-[#5E5870]" />
                  <span>{settings.aiConfiguration.maskedApiKey}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#1C1726] mb-1.5">
                  Gemini Foundation Model
                </label>
                <select
                  value={settings.aiConfiguration.model}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      aiConfiguration: { ...settings.aiConfiguration, model: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#ECE4F3] bg-white text-[#1C1726] focus:border-[#530093] focus:outline-none"
                >
                  <option value="gemini-2.5-flash">gemini-2.5-flash (Recommended for ABM Agent & Tools)</option>
                  <option value="gemini-2.5-pro">gemini-2.5-pro (Deep Account Dossier Analysis)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1C1726] mb-1.5">
                  Temperature ({settings.aiConfiguration.temperature})
                </label>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={settings.aiConfiguration.temperature}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      aiConfiguration: {
                        ...settings.aiConfiguration,
                        temperature: parseFloat(e.target.value),
                      },
                    })
                  }
                  className="w-full accent-[#530093]"
                />
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: Data storage (live) */}
        {activeTab === 'database' && <DataStorageStatus />}

        {/* TAB 5: Research */}
        {activeTab === 'research' && (
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[#1C1726]">Research Engine Parameters</h3>
              <p className="text-xs text-[#5E5870]">Search providers and data lookback windows</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#1C1726] mb-1.5">
                  Search Engine Provider
                </label>
                <select
                  value={settings.research.searchProvider}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      research: {
                        ...settings.research,
                        searchProvider: e.target.value as typeof settings.research.searchProvider,
                      },
                    })
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#ECE4F3] bg-white text-[#1C1726] focus:border-[#530093] focus:outline-none"
                >
                  <option value="Google Search API">Google Search Grounding / Serper</option>
                  <option value="Custom Search">Custom Web Crawler</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1C1726] mb-1.5">
                  News Lookback Window (Days)
                </label>
                <input
                  type="number"
                  value={settings.research.newsLookbackDays}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      research: {
                        ...settings.research,
                        newsLookbackDays: parseInt(e.target.value) || 30,
                      },
                    })
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#ECE4F3] bg-white text-[#1C1726] focus:border-[#530093] focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: Agent Controls */}
        {activeTab === 'agent' && (
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[#1C1726]">Agent Autonomy & Safeguards</h3>
              <p className="text-xs text-[#5E5870]">
                Strict human-in-the-loop policies to govern AI actions
              </p>
            </div>

            <div className="space-y-3">
              <label className="flex items-start gap-3 p-3.5 rounded-xl border border-[#ECE4F3] hover:bg-[#FAF8FC] cursor-pointer transition-colors">
                <input
                  type="checkbox"
                  checked={settings.agentControls.requireHumanApprovalForOutreach}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      agentControls: {
                        ...settings.agentControls,
                        requireHumanApprovalForOutreach: e.target.checked,
                      },
                    })
                  }
                  className="mt-0.5 accent-[#530093]"
                />
                <div>
                  <span className="text-xs font-semibold text-[#1C1726] block">
                    Require Human Approval for Outbound Emails
                  </span>
                  <span className="text-[11px] text-[#5E5870]">
                    Every email draft generated by the agent must be reviewed by a human marketer before transmission.
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-3 p-3.5 rounded-xl border border-[#ECE4F3] hover:bg-[#FAF8FC] cursor-pointer transition-colors">
                <input
                  type="checkbox"
                  checked={settings.agentControls.autonomousExecution}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      agentControls: {
                        ...settings.agentControls,
                        autonomousExecution: e.target.checked,
                      },
                    })
                  }
                  className="mt-0.5 accent-[#530093]"
                />
                <div>
                  <span className="text-xs font-semibold text-[#1C1726] block">
                    Autonomous Schedule Execution
                  </span>
                  <span className="text-[11px] text-[#5E5870]">
                    Allow the agent to automatically poll for new accounts and run research cadences.
                  </span>
                </div>
              </label>
            </div>
          </div>
        )}

        {/* TAB 7: Security */}
        {activeTab === 'security' && (
          <div className="space-y-4">
            <ChangePasswordCard />
            <div>
              <h3 className="text-sm font-semibold text-[#1C1726]">Enterprise Security & Audit</h3>
              <p className="text-xs text-[#5E5870]">
                Role-based access control, secret hygiene, and compliance logging
              </p>
            </div>

            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 flex items-center justify-between">
                <span>Secret Protection: No credentials or tokens exposed to client runtime.</span>
                <Shield className="w-4 h-4 text-emerald-700" />
              </div>

              <div className="p-4 rounded-xl border border-[#ECE4F3] space-y-2 text-xs text-[#5E5870]">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#1C1726]">Role-Based Access Control</span>
                  <span className="text-emerald-700 font-medium">Enforced</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#1C1726]">Two-Factor Authentication</span>
                  <span className="text-emerald-700 font-medium">Enabled</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
