import React, { useState, useEffect } from 'react';
import { Bot, ArrowUpRight, Cpu, Loader2 } from 'lucide-react';
import { EmptyState } from '../common/EmptyState';
import { activityService } from '../../services/activityService';
import { AgentActivityLog } from '../../types/activity';
import { ActivityLog } from '../activity/ActivityLog';

interface AgentActivitySectionProps {
  onViewActivityLogs: () => void;
}

export const AgentActivitySection: React.FC<AgentActivitySectionProps> = ({
  onViewActivityLogs,
}) => {
  const [logs, setLogs] = useState<AgentActivityLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadLogs = async () => {
      try {
        const data = await activityService.getLogs();
        setLogs(data.slice(0, 5)); // Just show last 5
      } catch (err) {
        console.error('Failed to load activity logs:', err);
      } finally {
        setLoading(false);
      }
    };
    loadLogs();
  }, []);

  return (
    <div className="rounded-xl border border-[#ECE4F3] bg-white p-5 flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-md bg-[#530093]/10 text-[#530093] flex items-center justify-center">
            <Cpu className="w-3.5 h-3.5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#1C1726] tracking-tight">
              Recent AI work
            </h2>
            <p className="text-[11px] text-[#5E5870]">
              What the AI assistant did recently
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onViewActivityLogs}
          className="text-xs font-medium text-[#530093] hover:text-[#3A0068] inline-flex items-center gap-1 transition-colors"
        >
          <span>Audit view</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="py-20 flex justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-[#530093]" />
          </div>
        ) : logs.length === 0 ? (
          <EmptyState
            icon={Bot}
            title="No agent activity recorded yet."
            description="Start campaign research to see agent execution traces."
            className="py-10 border-0 bg-transparent"
          />
        ) : (
          <ActivityLog logs={logs} />
        )}
      </div>
    </div>
  );
};
