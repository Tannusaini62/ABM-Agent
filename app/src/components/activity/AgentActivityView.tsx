import React, { useState, useEffect } from 'react';
import { Bot, RefreshCw, Filter, Sparkles, Shield, Wrench, Loader2 } from 'lucide-react';
import { AgentActivityLog, AgentToolType } from '../../types/activity';
import { ActivityLog } from './ActivityLog';
import { activityService } from '../../services/activityService';

interface AgentActivityViewProps {
  onShowSuccess?: (title: string, message?: string) => void;
}

const REGISTERED_AGENT_TOOLS: Array<{ name: AgentToolType; category: string; description: string }> = [
  { name: 'search_company', category: 'Research', description: 'Executes Google search to discover target corporate domains' },
  { name: 'research_company', category: 'Research', description: 'Gathers firmographics, tech stack, and marketing signals' },
  { name: 'search_news', category: 'Signals', description: 'Monitors PR, fraud complaints, and funding rounds' },
  { name: 'research_topic', category: 'Research', description: 'Deep-dives into ad fraud vulnerabilities per vertical' },
  { name: 'find_decision_makers', category: 'Contacts', description: 'Identifies marketing, growth, and brand executives' },
  { name: 'find_company_contacts', category: 'Contacts', description: 'Resolves verified email patterns and social profiles' },
  { name: 'verify_email', category: 'Verification', description: 'SMTP and MX record deliverability checking' },
  { name: 'analyze_account', category: 'Intelligence', description: 'Synthesizes pain points and mFilterIt solution match' },
  { name: 'generate_email', category: 'Outreach', description: 'Gemini function call for personalized value proposition' },
  { name: 'generate_followup', category: 'Outreach', description: 'Context-aware sequence replies based on engagement' },
  { name: 'send_email', category: 'Outreach', description: 'Gmail OAuth / SMTP secure outbound dispatcher' },
  { name: 'get_email_status', category: 'Telemetry', description: 'Checks delivery, opens, and replies' },
  { name: 'save_account', category: 'Database', description: 'Saves the account record' },
  { name: 'save_contact', category: 'Database', description: 'Saves the contact record' },
  { name: 'save_activity', category: 'Audit', description: 'Appends immutable event log for agent telemetry' },
];

export const AgentActivityView: React.FC<AgentActivityViewProps> = ({
  onShowSuccess,
}) => {
  const [logs, setLogs] = useState<AgentActivityLog[]>([]);
  const [loading, setLoading] = useState(true);

  const loadLogs = async () => {
    setLoading(true);
    try {
      const data = await activityService.getLogs();
      setLogs(data);
    } catch (err) {
      console.error('Failed to load activity logs:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = async () => {
    await loadLogs();
    if (onShowSuccess) {
      onShowSuccess('Activity Stream Updated', 'Fetched latest telemetry and agent audit logs.');
    }
  };

  useEffect(() => {
    loadLogs();
  }, []);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h2 className="text-xl font-bold text-[#1C1726] tracking-tight">
              Agent Activity & Audit Log
            </h2>
            <span className="text-[10px] font-mono text-[#530093] bg-[#530093]/10 px-2 py-0.5 rounded-sm">
              Event Stream
            </span>
          </div>
          <p className="text-xs text-[#5E5870]">
            Autonomous task execution telemetry, function calling traces, and safety audits
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#530093] hover:bg-[#3A0068] rounded-lg transition-colors whitespace-nowrap shadow-xs self-start sm:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Activity Logs</span>
        </button>
      </div>

      {/* Future Tool Schema Showcase (Architecture Readiness) */}
      <div className="p-5 rounded-xl border border-[#ECE4F3] bg-white space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wrench className="w-4 h-4 text-[#530093]" />
            <h3 className="text-xs font-semibold text-[#1C1726]">
              Configured Agent Tool Schemas (Phase 2 Ready)
            </h3>
          </div>
          <span className="text-[11px] text-[#5E5870] font-mono">
            {REGISTERED_AGENT_TOOLS.length} Tools Ready
          </span>
        </div>
        <p className="text-xs text-[#5E5870] leading-relaxed">
          The following Gemini tool definitions and backend interfaces are wired into the architecture. In Phase 2, the orchestrator triggers them autonomously:
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2">
          {REGISTERED_AGENT_TOOLS.map((tool) => (
            <div
              key={tool.name}
              className="p-3 rounded-lg bg-[#FAF8FC] border border-[#ECE4F3] flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="font-mono text-xs font-semibold text-[#530093]">
                    {tool.name}
                  </span>
                  <span className="text-[10px] text-[#5E5870] bg-white border border-[#ECE4F3] px-1.5 py-0.5 rounded">
                    {tool.category}
                  </span>
                </div>
                <p className="text-[11px] text-[#5E5870] leading-tight">
                  {tool.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Main Activity Log Table / Empty State */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#1C1726]">
            Live Event History
          </h3>
          <button onClick={loadLogs} className="p-1 hover:bg-[#FAF8FC] rounded-md transition-colors">
            <RefreshCw className={`w-3.5 h-3.5 text-[#5E5870] ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
        {loading ? (
          <div className="flex items-center justify-center py-20">
             <Loader2 className="w-8 h-8 animate-spin text-[#530093]" />
          </div>
        ) : (
          <ActivityLog logs={logs} />
        )}
      </div>
    </div>
  );
};
