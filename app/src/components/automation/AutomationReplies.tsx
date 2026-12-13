import React, { useState, useEffect } from 'react';
import { 
  MessageSquare, 
  User, 
  Building2, 
  Tag, 
  Calendar, 
  ExternalLink,
  ChevronRight,
  Filter,
  Search,
  CheckCircle2,
  AlertCircle,
  Clock,
  Loader2
} from 'lucide-react';
import { automationService } from '../../services/automationService';

export const AutomationReplies: React.FC = () => {
  const [replies, setReplies] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    loadReplies();
  }, []);

  const loadReplies = async () => {
    setLoading(true);
    try {
      // Reusing activity or creating new service method if needed
      const data = await automationService.getActivity();
      setReplies(data.filter(a => a.action?.toLowerCase().includes('reply') || a.event_type === 'replied'));
    } catch (err) {
      console.error('Failed to load replies', err);
    } finally {
      setLoading(false);
    }
  };

  const getClassificationBadge = (classification: string) => {
    switch (classification?.toLowerCase()) {
      case 'positive':
      case 'meeting_request':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 uppercase">Positive</span>;
      case 'negative':
      case 'unsubscribe':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-800 uppercase">Negative</span>;
      default:
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 uppercase">Neutral / Inquiry</span>;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#1C1726]">Intelligent Reply Detection</h2>
          <p className="text-xs text-[#5E5870] mt-1">AI-powered monitoring for inbound campaign responses and intent classification.</p>
        </div>
        <div className="flex items-center gap-2">
          <select 
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="p-2 text-xs font-bold rounded-xl border border-[#ECE4F3] bg-white outline-none focus:border-[#530093]"
          >
            <option value="all">All Intents</option>
            <option value="positive">Positive / Meeting</option>
            <option value="neutral">Neutral / Inquiry</option>
            <option value="negative">Negative / Stop</option>
          </select>
          <button 
            onClick={loadReplies}
            className="p-2 rounded-xl border border-[#ECE4F3] hover:bg-white transition-colors"
          >
            <Clock className="w-4 h-4 text-[#5E5870]" />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 bg-white rounded-3xl border border-[#ECE4F3]">
          <Loader2 className="w-8 h-8 text-[#530093] animate-spin mb-4" />
          <p className="text-sm font-medium text-gray-500">Scanning for campaign replies...</p>
        </div>
      ) : replies.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 bg-white rounded-3xl border border-dashed border-[#ECE4F3]">
          <div className="w-16 h-16 rounded-full bg-[#FAF8FC] flex items-center justify-center mb-4">
            <MessageSquare className="w-8 h-8 text-[#530093] opacity-20" />
          </div>
          <h3 className="text-lg font-bold text-[#1C1726]">No replies detected yet</h3>
          <p className="text-sm text-[#5E5870] max-w-xs text-center mt-2">
            The agent is actively monitoring for campaign responses and classifying buyer intent.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {replies.map((reply, i) => (
            <div key={i} className="bg-white rounded-2xl border border-[#ECE4F3] p-6 hover:shadow-md transition-all group">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-xl bg-[#530093]/10 text-[#530093] flex items-center justify-center shrink-0">
                    <User className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h4 className="font-bold text-[#1C1726]">{reply.account || 'Prospect'}</h4>
                      {getClassificationBadge(reply.classification || 'neutral')}
                    </div>
                    <p className="text-xs font-medium text-[#5E5870] flex items-center gap-2">
                      <Building2 className="w-3 h-3" /> {reply.company || 'Enterprise Account'}
                    </p>
                    <div className="pt-2">
                       <div className="p-4 rounded-xl bg-[#FAF8FC] border border-[#ECE4F3] text-sm text-[#1C1726] italic leading-relaxed">
                         "{reply.result || reply.snippet || 'Reply snippet not captured.'}"
                       </div>
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                   <p className="text-[10px] font-bold text-[#A098AE] uppercase mb-2">
                     {new Date(reply.timestamp || Date.now()).toLocaleDateString()}
                   </p>
                   <div className="flex items-center gap-2 justify-end">
                      <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Auto-Stopped
                      </span>
                   </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
