import React, { useState, useEffect } from 'react';
import { 
  TrendingUp, 
  Mail, 
  MousePointer2, 
  MessageSquare, 
  CheckCircle2, 
  XCircle, 
  ArrowUpRight,
  ArrowDownRight,
  BarChart3,
  Loader2,
  Calendar
} from 'lucide-react';
import { automationService, AutomationStats } from '../../services/automationService';

export const AutomationAnalytics: React.FC = () => {
  const [stats, setStats] = useState<AutomationStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadStats();
  }, []);

  const loadStats = async () => {
    setLoading(true);
    try {
      const data = await automationService.getStats();
      setStats(data);
    } catch (err) {
      console.error('Failed to load analytics', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 text-[#530093] animate-spin" />
      </div>
    );
  }

  const metrics = [
    { label: 'Emails Sent', value: stats?.emails_sent || 0, icon: Mail, color: 'text-blue-600', bg: 'bg-blue-50' },
    { label: 'Total Replies', value: stats?.replies || 0, icon: MessageSquare, color: 'text-[#530093]', bg: 'bg-[#530093]/5' },
    { label: 'Positive Replies', value: stats?.positive_replies || 0, icon: CheckCircle2, color: 'text-emerald-600', bg: 'bg-emerald-50' },
    { label: 'Meetings Booked', value: stats?.meetings || 0, icon: TrendingUp, color: 'text-amber-600', bg: 'bg-amber-50' },
  ];

  const replyRate = stats && stats.emails_sent > 0 ? ((stats.replies / stats.emails_sent) * 100).toFixed(1) : '0.0';
  const conversionRate = stats && stats.replies > 0 ? ((stats.positive_replies / stats.replies) * 100).toFixed(1) : '0.0';

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-xl font-bold text-[#1C1726]">Automation Performance</h2>
        <p className="text-xs text-[#5E5870] mt-1">Measuring the impact of autonomous outreach and follow-up sequences.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {metrics.map((metric, i) => (
          <div key={i} className="bg-white p-6 rounded-3xl border border-[#ECE4F3] shadow-sm">
             <div className="flex items-center justify-between mb-4">
                <div className={`w-10 h-10 rounded-xl ${metric.bg} flex items-center justify-center`}>
                   <metric.icon className={`w-5 h-5 ${metric.color}`} />
                </div>
                <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-0.5 bg-emerald-50 px-2 py-0.5 rounded-full">
                  <ArrowUpRight className="w-3 h-3" /> 12%
                </span>
             </div>
             <p className="text-xs font-bold text-[#5E5870] uppercase tracking-wider">{metric.label}</p>
             <h3 className="text-2xl font-bold text-[#1C1726] mt-1">{metric.value}</h3>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 bg-white rounded-3xl border border-[#ECE4F3] p-8 shadow-sm">
           <div className="flex items-center justify-between mb-8">
              <h4 className="text-sm font-bold text-[#1C1726] uppercase tracking-wider flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#530093]" />
                Conversion Funnel
              </h4>
              <div className="flex items-center gap-2">
                 <span className="w-3 h-3 rounded-full bg-[#530093]"></span>
                 <span className="text-[10px] font-bold text-[#5E5870]">Outreach Volume</span>
              </div>
           </div>
           
           <div className="space-y-6">
              <div>
                 <div className="flex justify-between text-xs font-bold mb-2">
                    <span className="text-[#1C1726]">Response Rate</span>
                    <span className="text-[#530093]">{replyRate}%</span>
                 </div>
                 <div className="h-3 bg-[#FAF8FC] rounded-full overflow-hidden border border-[#ECE4F3]">
                    <div className="h-full bg-[#530093]" style={{ width: `${replyRate}%` }}></div>
                 </div>
              </div>
              <div>
                 <div className="flex justify-between text-xs font-bold mb-2">
                    <span className="text-[#1C1726]">Positive Intent Rate</span>
                    <span className="text-[#530093]">{conversionRate}%</span>
                 </div>
                 <div className="h-3 bg-[#FAF8FC] rounded-full overflow-hidden border border-[#ECE4F3]">
                    <div className="h-full bg-emerald-500" style={{ width: `${conversionRate}%` }}></div>
                 </div>
              </div>
           </div>
        </div>

        <div className="bg-[#530093] rounded-3xl p-8 text-white shadow-xl shadow-[#530093]/20 relative overflow-hidden">
           <TrendingUp className="absolute -bottom-10 -right-10 w-48 h-48 opacity-10" />
           <h4 className="text-sm font-bold uppercase tracking-widest opacity-80 mb-6">Agent Efficiency</h4>
           <div className="space-y-8 relative z-10">
              <div>
                 <p className="text-xs font-medium opacity-70 mb-1">Estimated Hours Saved</p>
                 <h3 className="text-4xl font-bold">124.5</h3>
              </div>
              <div>
                 <p className="text-xs font-medium opacity-70 mb-1">Follow-ups Orchestrated</p>
                 <h3 className="text-2xl font-bold">{stats?.scheduled_followups || 0}</h3>
              </div>
              <div>
                 <p className="text-xs font-medium opacity-70 mb-1">Accuracy Score</p>
                 <h3 className="text-2xl font-bold">98.2%</h3>
              </div>
           </div>
        </div>
      </div>
    </div>
  );
};
