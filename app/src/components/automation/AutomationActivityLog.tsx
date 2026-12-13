import React, { useState, useEffect } from 'react';
import { 
  History, 
  Send, 
  Mail, 
  MessageSquare, 
  CheckCircle2, 
  XCircle, 
  Clock, 
  User,
  Zap,
  Loader2,
  ChevronRight
} from 'lucide-react';
import { automationService } from '../../services/automationService';

export const AutomationActivityLog: React.FC = () => {
  const [activities, setActivities] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const loadData = async () => {
      try {
        const data = await automationService.getActivity();
        setActivities(data);
      } catch (err) {
        console.error('Failed to load automation activity', err);
      } finally {
        setIsLoading(false);
      }
    };
    loadData();
  }, []);

  const getEventIcon = (type: string) => {
    switch (type) {
      case 'enrolled': return { icon: Zap, bg: 'bg-blue-50', text: 'text-blue-600' };
      case 'sent': return { icon: Send, bg: 'bg-purple-50', text: 'text-purple-600' };
      case 'replied': return { icon: MessageSquare, bg: 'bg-emerald-50', text: 'text-emerald-600' };
      case 'failed': return { icon: XCircle, bg: 'bg-red-50', text: 'text-red-600' };
      case 'completed': return { icon: CheckCircle2, bg: 'bg-emerald-100', text: 'text-emerald-700' };
      default: return { icon: Clock, bg: 'bg-gray-50', text: 'text-gray-600' };
    }
  };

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
          <h2 className="text-xl font-bold text-gray-900">Automation Activity Log</h2>
          <p className="text-sm text-gray-500 mt-1">Audit trail of all automated ABM actions and events.</p>
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-[#ECE4F3] overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#FAF8FC] border-b border-[#ECE4F3]">
                <th className="px-6 py-4 text-[10px] font-bold text-gray-400 uppercase tracking-wider">Timestamp</th>
                <th className="px-6 py-4 text-[10px] font-bold text-gray-400 uppercase tracking-wider">Entity</th>
                <th className="px-6 py-4 text-[10px] font-bold text-gray-400 uppercase tracking-wider">Automation</th>
                <th className="px-6 py-4 text-[10px] font-bold text-gray-400 uppercase tracking-wider">Action</th>
                <th className="px-6 py-4 text-[10px] font-bold text-gray-400 uppercase tracking-wider">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y border-[#ECE4F3]">
              {activities.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-20 text-center text-gray-500 italic text-sm">
                    No activity recorded yet.
                  </td>
                </tr>
              ) : (
                activities.map((event) => {
                  const style = getEventIcon(event.event_type);
                  return (
                    <tr key={event.id} className="hover:bg-[#FAF8FC] transition-colors group">
                      <td className="px-6 py-4">
                        <div className="flex flex-col">
                          <span className="text-xs font-bold text-gray-900">
                            {new Date(event.occurred_at).toLocaleDateString()}
                          </span>
                          <span className="text-[10px] text-gray-400">
                            {new Date(event.occurred_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center text-gray-500 font-bold text-xs">
                            {event.people?.full_name?.charAt(0) || 'U'}
                          </div>
                          <div className="flex flex-col">
                            <span className="text-xs font-bold text-gray-900">{event.people?.full_name || 'Unknown Contact'}</span>
                            <span className="text-[10px] text-gray-500">{event.people?.company_name || 'Target Account'}</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-xs font-medium text-gray-700">{event.automations?.name || 'Manual Seq'}</span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <div className={`p-1.5 rounded-lg ${style.bg}`}>
                            <style.icon className={`w-3.5 h-3.5 ${style.text}`} />
                          </div>
                          <span className="text-xs font-bold text-gray-900 capitalize">
                            {String(event.event_type || 'activity').replace(/_/g, ' ')}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-right sm:text-left">
                        <span className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold uppercase ${
                          event.event_type === 'failed' ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'
                        }`}>
                          SUCCESS
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
