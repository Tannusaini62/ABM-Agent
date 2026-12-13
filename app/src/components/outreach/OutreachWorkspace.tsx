import React, { useState, useEffect } from 'react';
import {
  Send,
  Mail,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Search,
  Filter,
  Users,
  ChevronRight,
  ExternalLink,
} from 'lucide-react';
import { EmailDraft } from '../../types/outreach';
import { outreachService } from '../../services/outreachService';
import { EmailDraftModal } from './EmailDraftModal';
import { EmptyState } from '../common/EmptyState';

interface OutreachWorkspaceProps {
  campaignId: string;
}

export const OutreachWorkspace: React.FC<OutreachWorkspaceProps> = ({ campaignId }) => {
  const [metrics, setMetrics] = useState<any>(null);
  const [drafts, setDrafts] = useState<EmailDraft[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const [isModalOpen, setIsEmailModalOpen] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [metricsData, draftsData] = await Promise.all([
        outreachService.getCampaignOutreachMetrics(campaignId),
        outreachService.getEmailDrafts({ campaign_id: campaignId })
      ]);
      setMetrics(metricsData);
      setDrafts(draftsData);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [campaignId]);

  return (
    <div className="space-y-6">
      {loading && !metrics ? (
         <div className="flex items-center justify-center py-10">
            <Loader2 className="w-8 h-8 animate-spin text-[#530093]" />
         </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          <div className="p-5 rounded-xl border border-[#ECE4F3] bg-white space-y-1">
            <span className="text-[10px] font-bold text-[#5E5870] uppercase">Decision Makers</span>
            <p className="text-2xl font-bold text-[#1C1726]">{metrics?.people_researched || 0}</p>
          </div>
          <div className="p-5 rounded-xl border border-[#ECE4F3] bg-white space-y-1">
            <span className="text-[10px] font-bold text-[#5E5870] uppercase">Verified Emails</span>
            <p className="text-2xl font-bold text-emerald-600">{metrics?.verified_emails || 0}</p>
          </div>
          <div className="p-5 rounded-xl border border-[#ECE4F3] bg-white space-y-1">
            <span className="text-[10px] font-bold text-[#5E5870] uppercase">Total Drafts</span>
            <p className="text-2xl font-bold text-[#530093]">{metrics?.drafts_generated || 0}</p>
          </div>
          <div className="p-5 rounded-xl border border-[#ECE4F3] bg-white space-y-1">
            <span className="text-[10px] font-bold text-[#5E5870] uppercase">Pending Review</span>
            <p className="text-2xl font-bold text-amber-600">{metrics?.awaiting_review || 0}</p>
          </div>
          <div className="p-5 rounded-xl border border-[#ECE4F3] bg-white space-y-1">
            <span className="text-[10px] font-bold text-[#5E5870] uppercase">Approved</span>
            <p className="text-2xl font-bold text-emerald-600">{metrics?.approved_drafts || 0}</p>
          </div>
          <div className="p-5 rounded-xl border border-[#ECE4F3] bg-white space-y-1">
            <span className="text-[10px] font-bold text-[#5E5870] uppercase">Rejected</span>
            <p className="text-2xl font-bold text-red-600">{metrics?.rejected_drafts || 0}</p>
          </div>
        </div>
      )}

      <div className="space-y-4">
        <h3 className="text-base font-bold text-[#1C1726]">Email Outreach Drafts</h3>
        {drafts.length === 0 ? (
          <div className="p-8 rounded-2xl border border-dashed border-[#ECE4F3] bg-white text-center">
            <div className="w-16 h-16 rounded-full bg-[#FAF8FC] flex items-center justify-center mx-auto mb-4">
              <Mail className="w-8 h-8 text-[#530093]/20" />
            </div>
            <h4 className="text-sm font-bold text-[#1C1726] mb-1">No outreach drafts generated yet.</h4>
            <p className="text-xs text-[#5E5870] max-w-md mx-auto mb-6">
              Navigate to the <span className="font-bold">"Decision Makers"</span> tab to generate personalized AI drafts for discovered leads.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {drafts.map((draft) => (
              <div 
                key={draft.id} 
                className="group p-4 bg-white border border-[#ECE4F3] rounded-xl hover:shadow-md transition-all cursor-pointer"
                onClick={() => {
                  setSelectedPersonId(draft.person_id);
                  setIsEmailModalOpen(true);
                }}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full bg-[#530093]/10 flex items-center justify-center">
                       <Mail className="w-4 h-4 text-[#530093]" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-[#1C1726]">{draft.person?.full_name}</h4>
                      <p className="text-[10px] text-[#5E5870]">{draft.person?.company_name}</p>
                    </div>
                  </div>
                  <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                    draft.status === 'sent' ? 'bg-emerald-50 text-emerald-700' :
                    draft.status === 'pending_approval' ? 'bg-amber-50 text-amber-700' :
                    'bg-slate-50 text-slate-600'
                  }`}>
                    {draft.status}
                  </span>
                </div>
                <div className="space-y-1">
                  <p className="text-[11px] font-bold text-[#1C1726] line-clamp-1">{draft.subject}</p>
                  <p className="text-[11px] text-[#5E5870] line-clamp-2 leading-relaxed">{draft.body}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <EmailDraftModal
        isOpen={isModalOpen}
        personId={selectedPersonId}
        onClose={() => {
          setIsEmailModalOpen(false);
          setSelectedPersonId(null);
        }}
        onStatusChange={loadData}
      />
    </div>
  );
};
