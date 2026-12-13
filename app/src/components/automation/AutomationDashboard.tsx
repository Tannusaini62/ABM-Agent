import React, { useState, useEffect } from 'react';
import { 
  Zap, 
  Clock, 
  Send, 
  MessageSquare, 
  CheckCircle2, 
  XCircle, 
  Calendar,
  ChevronRight,
  TrendingUp,
  Loader2,
  Play
} from 'lucide-react';
import { automationService, AutomationStats } from '../../services/automationService';

export const AutomationDashboard: React.FC = () => {
  const [stats, setStats] = useState<AutomationStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRunningWorker, setIsRunningWorker] = useState(false);
  const [workerResult, setWorkerResult] = useState<number | null>(null);

  const loadStats = async () => {
    setIsLoading(true);
    try {
      const data = await automationService.getStats();
      setStats(data);
    } catch (err) {
      console.error('Failed to load automation stats', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadStats();
  }, []);

  const handleRunWorker = async () => {
    setIsRunningWorker(true);
    setWorkerResult(null);
    try {
      const res = await automationService.runWorker();
      setWorkerResult(res.processed);
      loadStats();
    } catch (err) {
      console.error('Worker failed', err);
    } finally {
      setIsRunningWorker(false);
    }
  };

  if (isLoading && !stats) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-10 h-10 animate-spin text-[#530093]" />
      </div>
    );
  }

  const statCards = [
    { label: 'Active Sequences', value: stats?.active_sequences || 0, icon: Zap, color: 'text-blue-600', bg: 'bg-blue-50' },
    { label: 'Scheduled Follow-ups', value: stats?.scheduled_followups || 0, icon: Clock, color: 'text-amber-600', bg: 'bg-amber-50' },
    { label: 'Emails Sent', value: stats?.emails_sent || 0, icon: Send, color: 'text-purple-600', bg: 'bg-purple-50' },
    { label: 'Total Replies', value: stats?.replies || 0, icon: MessageSquare, color: 'text-emerald-600', bg: 'bg-emerald-50' },
    { label: 'Positive Replies', value: stats?.positive_replies || 0, icon: TrendingUp, color: 'text-emerald-700', bg: 'bg-emerald-100' },
    { label: 'Sequences Stopped', value: stats?.sequences_stopped || 0, icon: XCircle, color: 'text-red-600', bg: 'bg-red-50' },
    { label: 'Meetings Booked', value: stats?.meetings || 0, icon: Calendar, color: 'text-blue-700', bg: 'bg-blue-100' },
  ];

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Automation Overview</h1>
          <p className="text-sm text-gray-500 mt-1">Real-time performance metrics of your ABM sequences.</p>
        </div>
        <div className="flex items-center gap-3">
          {workerResult !== null && (
            <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-1 rounded-lg border border-emerald-100 animate-in slide-in-from-right-4">
              Worker Last Run: {workerResult} processed
            </span>
          )}
          <button
            onClick={handleRunWorker}
            disabled={isRunningWorker}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#530093] text-white text-sm font-bold rounded-xl hover:bg-[#3A0068] transition-all shadow-md disabled:opacity-50"
          >
            {isRunningWorker ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            Run Automation Worker
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card, idx) => (
          <div key={idx} className="bg-white p-6 rounded-2xl border border-[#ECE4F3] shadow-sm hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between mb-4">
              <div className={`p-2.5 rounded-xl ${card.bg}`}>
                <card.icon className={`w-5 h-5 ${card.color}`} />
              </div>
              <span className="text-xs font-bold text-emerald-600 flex items-center gap-1">
                <TrendingUp className="w-3 h-3" />
                Live
              </span>
            </div>
            <div className="space-y-1">
              <p className="text-2xl font-bold text-gray-900">{card.value}</p>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">{card.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Engagement Funnel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-[#ECE4F3] shadow-sm">
          <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider mb-6">Sequence Engagement Funnel</h3>
          <div className="space-y-4">
            {[
              { label: 'Enrolled', value: stats?.active_sequences || 0, percent: 100 },
              { label: 'Sent', value: stats?.emails_sent || 0, percent: stats?.active_sequences ? (stats.emails_sent / stats.active_sequences * 100) : 0 },
              { label: 'Replied', value: stats?.replies || 0, percent: stats?.emails_sent ? (stats.replies / stats.emails_sent * 100) : 0 },
              { label: 'Positive', value: stats?.positive_replies || 0, percent: stats?.replies ? (stats.positive_replies / stats.replies * 100) : 0 },
            ].map((step, idx) => (
              <div key={idx} className="space-y-1.5">
                <div className="flex justify-between text-xs font-bold">
                  <span className="text-gray-600">{step.label}</span>
                  <span className="text-gray-900">{step.value} ({Math.round(step.percent)}%)</span>
                </div>
                <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-[#530093] transition-all duration-1000 ease-out" 
                    style={{ width: `${Math.min(100, step.percent)}%` }} 
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-[#ECE4F3] shadow-sm flex flex-col items-center justify-center text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-emerald-50 flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8 text-emerald-600" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-gray-900">Automation Health</h3>
            <p className="text-xs text-gray-500 mt-1">AI-Powered outreach is operating within healthy parameters.</p>
          </div>
          <div className="w-full pt-4 border-t border-gray-100">
            <div className="flex justify-between text-xs mb-2">
              <span className="text-gray-500 font-medium">Status</span>
              <span className="text-emerald-600 font-bold">OPTIMAL</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-gray-500 font-medium">Last Worker Run</span>
              <span className="text-gray-900 font-bold">Just now</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
