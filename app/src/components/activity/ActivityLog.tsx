import React from 'react';
import { Bot, Clock, Cpu, CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react';
import { AgentActivityLog } from '../../types/activity';
import { EmptyState } from '../common/EmptyState';

interface ActivityLogProps {
  logs: AgentActivityLog[];
  onRefresh?: () => void;
}

export const ActivityLog: React.FC<ActivityLogProps> = ({ logs, onRefresh }) => {
  if (logs.length === 0) {
    return (
      <EmptyState
        icon={Bot}
        title="No agent execution events recorded."
        description="Every autonomous operation—search_company, find_decision_makers, generate_email, verify_email—will log execution timestamps, tool calls, and results here."
      />
    );
  }

  return (
    <div className="rounded-xl border border-[#ECE4F3] bg-white overflow-hidden shadow-xs">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#FAF8FC] border-b border-[#ECE4F3] text-[#5E5870] font-medium">
            <tr>
              <th className="py-3 px-4">Timestamp</th>
              <th className="py-3 px-4">Action</th>
              <th className="py-3 px-4">Account</th>
              <th className="py-3 px-4">Tool Used</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4">Result</th>
              <th className="py-3 px-4 text-right">Duration</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ECE4F3]">
            {logs.map((log) => (
              <tr key={log.id} className="hover:bg-[#FAF8FC]/60 transition-colors">
                <td className="py-3 px-4 font-mono text-[11px] text-[#5E5870] whitespace-nowrap">
                  {new Date(log.timestamp).toLocaleTimeString()}
                </td>
                <td className="py-3 px-4 font-medium text-[#1C1726]">
                  {log.action}
                </td>
                <td className="py-3 px-4 text-[#5E5870]">
                  {log.account}
                </td>
                <td className="py-3 px-4 font-mono text-[11px] text-[#530093]">
                  {log.toolUsed}
                </td>
                <td className="py-3 px-4">
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md ${
                      log.status === 'completed'
                        ? 'text-emerald-700 bg-emerald-50'
                        : log.status === 'failed'
                        ? 'text-red-700 bg-red-50'
                        : 'text-amber-700 bg-amber-50'
                    }`}
                  >
                    {log.status}
                  </span>
                </td>
                <td className="py-3 px-4 text-[#5E5870] max-w-xs truncate">
                  {log.result}
                </td>
                <td className="py-3 px-4 text-right font-mono tabular-nums text-[#5E5870]">
                  {log.durationMs}ms
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
