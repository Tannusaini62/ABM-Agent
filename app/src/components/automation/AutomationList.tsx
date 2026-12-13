import React, { useState, useEffect } from 'react';
import { 
  Zap, 
  MoreVertical, 
  Plus, 
  ChevronRight, 
  Clock, 
  Users, 
  Activity,
  Play,
  Pause,
  Loader2,
  Calendar
} from 'lucide-react';
import { automationService, Automation } from '../../services/automationService';

interface AutomationListProps {
  onSelect: (id: string) => void;
  onCreate: () => void;
}

export const AutomationList: React.FC<AutomationListProps> = ({ onSelect, onCreate }) => {
  const [automations, setAutomations] = useState<Automation[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const loadData = async () => {
      try {
        const data = await automationService.getAutomations();
        setAutomations(data);
      } catch (err) {
        console.error('Failed to load automations', err);
      } finally {
        setIsLoading(false);
      }
    };
    loadData();
  }, []);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-10 h-10 animate-spin text-[#530093]" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Active Sequences</h2>
          <p className="text-sm text-gray-500 mt-1">Manage and monitor your automated ABM workflows.</p>
        </div>
        <button
          onClick={onCreate}
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#530093] text-white text-sm font-bold rounded-xl hover:bg-[#3A0068] transition-all shadow-md"
        >
          <Plus className="w-4 h-4" />
          Create Automation
        </button>
      </div>

      {automations.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 bg-white rounded-3xl border border-dashed border-[#ECE4F3]">
          <div className="w-16 h-16 rounded-full bg-[#FAF8FC] flex items-center justify-center mb-6">
            <Zap className="w-8 h-8 text-[#530093]/20" />
          </div>
          <h3 className="text-lg font-bold text-gray-900 mb-2">No sequences created yet</h3>
          <p className="text-sm text-gray-500 mb-8 max-w-sm text-center">
            Create your first automation sequence to scale your ABM outreach with personalized follow-ups.
          </p>
          <button
            onClick={onCreate}
            className="inline-flex items-center gap-2 px-6 py-2.5 bg-white text-[#530093] text-sm font-bold rounded-xl border border-[#ECE4F3] hover:bg-[#FAF8FC] transition-all shadow-sm"
          >
            <Plus className="w-4 h-4" />
            New Automation
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {automations.map((auto) => (
            <div 
              key={auto.id}
              onClick={() => onSelect(auto.id)}
              className="group bg-white p-6 rounded-2xl border border-[#ECE4F3] shadow-sm hover:shadow-md transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-6"
            >
              <div className="flex items-center gap-5">
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${auto.status === 'active' ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'}`}>
                  {auto.status === 'active' ? <Play className="w-6 h-6" /> : <Pause className="w-6 h-6" />}
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="font-bold text-gray-900 group-hover:text-[#530093] transition-colors">{auto.name}</h3>
                    <span className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold uppercase ${
                      auto.status === 'active' ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' : 'bg-amber-50 text-amber-700 border border-amber-100'
                    }`}>
                      {auto.status}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-gray-500">
                    <span className="flex items-center gap-1">
                      <Activity className="w-3.5 h-3.5" />
                      {auto.campaigns?.name || 'Manual Campaign'}
                    </span>
                    <span className="w-1 h-1 rounded-full bg-gray-300" />
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      Created {new Date(auto.created_at).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-8 self-end sm:self-auto">
                <div className="flex items-center gap-6">
                  <div className="text-center">
                    <p className="text-sm font-bold text-gray-900">{auto.enrollment_count ?? auto.automation_enrollments?.length ?? 0}</p>
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Enrolled</p>
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-bold text-emerald-600">{auto.reply_count ?? 0}</p>
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Replies</p>
                  </div>
                </div>
                <div className="p-2 rounded-lg text-gray-400 group-hover:text-[#530093] group-hover:bg-[#530093]/5 transition-all">
                  <ChevronRight className="w-5 h-5" />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
