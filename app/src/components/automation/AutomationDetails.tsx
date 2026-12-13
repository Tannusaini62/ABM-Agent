import React, { useState, useEffect } from 'react';
import { 
  ArrowLeft, 
  Users, 
  Clock, 
  CheckCircle2, 
  XCircle, 
  Mail, 
  MoreVertical,
  Loader2,
  Calendar,
  Send,
  MessageSquare
} from 'lucide-react';
import { automationService, Automation, AutomationEnrollment } from '../../services/automationService';

interface AutomationDetailsProps {
  id: string;
  onBack: () => void;
}

export const AutomationDetails: React.FC<AutomationDetailsProps> = ({ id, onBack }) => {
  const [automation, setAutomation] = useState<Automation | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const loadData = async () => {
      try {
        const data = await automationService.getAutomation(id);
        setAutomation(data);
      } catch (err) {
        console.error('Failed to load automation details', err);
      } finally {
        setIsLoading(false);
      }
    };
    loadData();
  }, [id]);

  if (isLoading || !automation) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-10 h-10 animate-spin text-[#530093]" />
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <button 
            onClick={onBack}
            className="p-2 rounded-xl text-gray-400 hover:bg-white hover:text-[#530093] border border-transparent hover:border-[#ECE4F3] transition-all"
          >
            <ArrowLeft className="w-6 h-6" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{automation.name}</h1>
            <div className="flex items-center gap-3 mt-1 text-sm text-gray-500 font-medium">
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                Started {new Date(automation.created_at).toLocaleDateString()}
              </span>
              <span className="w-1 h-1 rounded-full bg-gray-300" />
              <span>{automation.campaign_id}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button className="px-4 py-2 bg-white text-gray-700 text-sm font-bold rounded-xl border border-[#ECE4F3] hover:bg-[#FAF8FC] transition-all shadow-sm">
            Pause Sequence
          </button>
          <button className="px-4 py-2 bg-white text-red-600 text-sm font-bold rounded-xl border border-red-100 hover:bg-red-50 transition-all shadow-sm">
            Archive
          </button>
        </div>
      </div>

      {/* Enrollment Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Enrolled', value: automation.automation_enrollments?.length || 0, icon: Users, color: 'text-blue-600' },
          { label: 'Active', value: automation.automation_enrollments?.filter(e => e.status === 'active').length || 0, icon: Clock, color: 'text-amber-600' },
          { label: 'Completed', value: automation.automation_enrollments?.filter(e => e.status === 'completed').length || 0, icon: CheckCircle2, color: 'text-emerald-600' },
          { label: 'Stopped', value: automation.automation_enrollments?.filter(e => e.status === 'stopped').length || 0, icon: XCircle, color: 'text-red-600' },
        ].map((stat, idx) => (
          <div key={idx} className="bg-white p-5 rounded-2xl border border-[#ECE4F3] shadow-xs">
            <div className="flex items-center gap-2 mb-2">
              <stat.icon className={`w-4 h-4 ${stat.color}`} />
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">{stat.label}</span>
            </div>
            <p className="text-xl font-bold text-gray-900">{stat.value}</p>
          </div>
        ))}
      </div>

      {/* Sequence Roadmap */}
      <div className="bg-white p-6 rounded-3xl border border-[#ECE4F3] shadow-sm space-y-6">
        <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider">Sequence Roadmap</h3>
        <div className="relative">
          <div className="absolute left-6 top-0 bottom-0 w-0.5 bg-gray-100" />
          <div className="space-y-8 relative">
            {automation.automation_steps?.map((step, idx) => (
              <div key={step.id} className="flex gap-6 items-start">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 z-10 ${idx === 0 ? 'bg-[#530093] text-white shadow-lg shadow-[#530093]/20' : 'bg-white border-2 border-gray-100 text-gray-400'}`}>
                  <span className="text-sm font-bold">{idx + 1}</span>
                </div>
                <div className="flex-1 pt-1">
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-sm font-bold text-gray-900 capitalize">{String(step.step_type || 'step').replace(/_/g, ' ')}</h4>
                    <span className="text-[10px] font-bold text-[#530093] bg-[#530093]/5 px-2 py-0.5 rounded uppercase">
                      {idx === 0 ? 'Start' : `Day ${step.delay_value}`}
                    </span>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#FAF8FC] border border-[#ECE4F3] space-y-3">
                    <div className="flex items-center gap-2 text-[10px] text-gray-500 font-bold uppercase tracking-wider">
                      <Mail className="w-3.5 h-3.5" />
                      <span>{step.auto_generate ? 'AI Personalized Draft' : 'Manual Template'}</span>
                    </div>
                    <p className="text-xs text-gray-600 leading-relaxed">
                      {step.step_type === 'initial_email' ? 'Initial high-relevance outreach based on company research and ICP fit.' : 
                       step.step_type === 'follow_up' ? `Automated nudge sent if no reply after ${step.delay_value} days.` :
                       'Final professional follow-up or value-add resource share.'}
                    </p>
                    <div className="flex items-center gap-4 pt-1">
                      <span className="text-[10px] text-gray-400 font-medium">Condition: <strong className="text-gray-900">{String(step.condition_type || 'always').replace(/_/g, ' ')}</strong></span>
                      <span className="text-[10px] text-gray-400 font-medium">Approval: <strong className="text-gray-900">{step.requires_approval ? 'Required' : 'Auto-send'}</strong></span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Enrollment Table */}
      <div className="bg-white rounded-3xl border border-[#ECE4F3] overflow-hidden shadow-sm">
        <div className="px-6 py-4 border-b border-[#ECE4F3] bg-[#FAF8FC]/50">
          <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider">Campaign Contact Status</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#FAF8FC] border-b border-[#ECE4F3]">
                <th className="px-6 py-4 text-[10px] font-bold text-gray-400 uppercase tracking-wider">Contact</th>
                <th className="px-6 py-4 text-[10px] font-bold text-gray-400 uppercase tracking-wider">Status</th>
                <th className="px-6 py-4 text-[10px] font-bold text-gray-400 uppercase tracking-wider">Current Step</th>
                <th className="px-6 py-4 text-[10px] font-bold text-gray-400 uppercase tracking-wider">Next Action</th>
                <th className="px-6 py-4 text-[10px] font-bold text-gray-400 uppercase tracking-wider text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y border-[#ECE4F3]">
              {!automation.automation_enrollments || automation.automation_enrollments.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-gray-500 italic text-sm">
                    No contacts enrolled in this sequence.
                  </td>
                </tr>
              ) : (
                automation.automation_enrollments.map((enr) => (
                  <tr key={enr.id} className="hover:bg-[#FAF8FC] transition-colors group">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-[#530093]/10 flex items-center justify-center text-[#530093] font-bold text-xs shrink-0">
                          {enr.people?.full_name?.charAt(0) || 'C'}
                        </div>
                        <div className="flex flex-col">
                          <span className="text-xs font-bold text-gray-900">{enr.people?.full_name || 'Target Lead'}</span>
                          <span className="text-[10px] text-gray-500">{enr.people?.company_name || 'Target Account'}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold uppercase ${
                        enr.status === 'active' ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' :
                        enr.status === 'stopped' ? 'bg-red-50 text-red-700 border border-red-100' :
                        'bg-gray-50 text-gray-700 border border-gray-100'
                      }`}>
                        {enr.status}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <div className="p-1.5 rounded bg-gray-50 text-gray-600">
                          <Mail className="w-3.5 h-3.5" />
                        </div>
                        <span className="text-xs font-bold text-gray-900">Step {enr.current_step + 1}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col">
                        <span className="text-xs font-bold text-gray-900">{new Date(enr.next_action_at).toLocaleDateString()}</span>
                        <span className="text-[10px] text-gray-400">{new Date(enr.next_action_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button className="p-2 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-900 transition-all">
                        <MoreVertical className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
