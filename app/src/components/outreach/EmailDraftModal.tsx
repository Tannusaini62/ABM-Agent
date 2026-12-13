import React, { useState, useEffect } from 'react';
import {
  X,
  User,
  Building2,
  Mail,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Edit3,
  Check,
  Send,
  Loader2,
  ExternalLink,
  ChevronRight,
  ShieldAlert,
  Info,
  Copy,
  ThumbsUp,
  ThumbsDown,
} from 'lucide-react';
import { EmailDraft, EmailVariantType } from '../../types/outreach';
import { outreachService } from '../../services/outreachService';
import { senderService, SenderAccount } from '../../services/senderService';
import { campaignService } from '../../services/campaignService';
import { peopleService } from '../../services/peopleService';
import { Campaign } from '../../types/campaign';
import { VerifiedEmail } from '../../types/people';
import { SolutionSelectorModal } from '../solutions/SolutionSelector';
import { MFilterItSolution } from '../../types/solution';
import { solutionService } from '../../services/solutionService';
import { Shield, Sparkles } from 'lucide-react';

interface EmailDraftModalProps {
  isOpen: boolean;
  personId: string | null;
  onClose: () => void;
  onStatusChange?: () => void;
  personData?: any;
}

export const EmailDraftModal: React.FC<EmailDraftModalProps> = ({
  isOpen,
  personId,
  onClose,
  onStatusChange,
  personData,
}) => {
  const [drafts, setDrafts] = useState<EmailDraft[]>([]);
  const [selectedVariant, setSelectedVariant] = useState<EmailVariantType>('concise');
  const [isLoading, setIsLoading] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editData, setEditData] = useState({ subject: '', body: '', cta: '' });
  const [isSaving, setIsSaving] = useState(false);
  const [senderAccount, setSenderAccount] = useState<any>(null);
  const [loadedPerson, setLoadedPerson] = useState<any>(null);

  // Solution State (18 official mFilterIt solutions)
  const [selectedSolution, setSelectedSolution] = useState<MFilterItSolution | null>(null);
  const [isSolutionModalOpen, setIsSolutionModalOpen] = useState(false);

  const currentPerson = personData || loadedPerson;

  // Phase 7: Sending state (Removed Microsoft Dependency)
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [verifiedEmails, setVerifiedEmails] = useState<VerifiedEmail[]>([]);
  const [selectedEmailId, setSelectedEmailId] = useState<string | null>(null);

  const activeDraft = drafts.find(d => d.variant_type === selectedVariant);

  const loadContext = async () => {
    if (!activeDraft?.campaign_id) return;
    try {
      const camp = await campaignService.getCampaign(activeDraft.campaign_id).catch(() => null);
      if (camp) {
        setCampaign(camp);
        if (camp.sender_account_id) {
          const accounts = await senderService.getSenderAccounts().catch(() => []);
          const sender = accounts.find(a => a.id === camp.sender_account_id);
          setSenderAccount(sender || null);
        }
      }
    } catch (err) {
      console.error('Failed to load campaign context', err);
    }
  };

  useEffect(() => {
    if (activeDraft) {
      loadContext();
    }
  }, [activeDraft?.campaign_id]);

  const loadDrafts = async () => {
    const targetId = personId || currentPerson?.id;
    if (!targetId) return;
    setIsLoading(true);
    try {
      if (!personData && personId) {
        try {
          const p = await peopleService.getPerson(personId);
          if (p) setLoadedPerson(p);
        } catch (e) {}
      }
      const [draftData, veEmails] = await Promise.all([
        outreachService.getPersonEmailDrafts(targetId).catch(() => []),
        peopleService.getVerifiedEmails(targetId).catch(() => [])
      ]);
      const safeDrafts = Array.isArray(draftData) ? draftData : [];
      const safeEmails = Array.isArray(veEmails) ? veEmails : [];
      setDrafts(safeDrafts);
      setVerifiedEmails(safeEmails);
      if (safeDrafts.length > 0) {
        setSelectedVariant(safeDrafts[0].variant_type);
        if (safeDrafts[0].relevant_solution && !selectedSolution) {
          const s = solutionService.getSolutionByNameOrTitle(safeDrafts[0].relevant_solution);
          if (s) setSelectedSolution(s);
        }
      }
      if (safeEmails.length > 0) {
        setSelectedEmailId(safeEmails[0].id);
      }
    } catch (err) {
      console.error('Failed to load drafts', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setGenerationError(null);
      loadDrafts();
    }
  }, [isOpen, personId, personData?.id]);

  useEffect(() => {
    if (activeDraft) {
      setEditData({
        subject: activeDraft.subject,
        body: activeDraft.body,
        cta: activeDraft.cta
      });
    }
  }, [activeDraft]);

  const handleGenerate = async () => {
    const targetPersonId = personId || currentPerson?.id || `per_${Date.now().toString(36)}`;
    setIsGenerating(true);
    setGenerationError(null);
    try {
      const p = currentPerson || { id: targetPersonId };
      const newDrafts = await outreachService.generateEmailDrafts(targetPersonId, {
        person: p,
        full_name: p.full_name || p.name,
        company_name: p.company_name || p.company,
        current_job_title: p.current_job_title || p.current_title || p.title,
        relevance: p.relevance || p.relevance_reason,
        solution_id: selectedSolution?.product_id,
        solution_title: selectedSolution?.solution_title,
        solution: selectedSolution?.solution_title,
        solution_url: selectedSolution?.url
      });
      const safeDrafts = Array.isArray(newDrafts) ? newDrafts : [];
      if (safeDrafts.length > 0) {
        setDrafts(safeDrafts);
        setSelectedVariant(safeDrafts[0].variant_type || 'concise');
        onStatusChange?.();
      } else {
        throw new Error('No email drafts were generated. Please try again.');
      }
    } catch (err: any) {
      console.error('Generation failed', err);
      setGenerationError(err?.message || 'Failed to generate drafts. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!activeDraft) return;
    setIsSaving(true);
    try {
      const updated = await outreachService.updateEmailDraft(activeDraft.id, editData);
      setDrafts(prev => prev.map(d => d.id === updated.id ? { ...d, ...updated } : d));
      setIsEditing(false);
      onStatusChange?.();
    } catch (err) {
      console.error('Save failed', err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleApprove = async () => {
    if (!activeDraft) return;
    try {
      const updated = await outreachService.approveEmailDraft(activeDraft.id);
      setDrafts(prev => prev.map(d => d.id === updated.id ? { ...d, ...updated } : d));
      onStatusChange?.();
    } catch (err) {
      console.error('Approval failed', err);
    }
  };

  const handleReject = async () => {
    if (!activeDraft) return;
    try {
      const updated = await outreachService.rejectEmailDraft(activeDraft.id, 'Manually rejected by user');
      setDrafts(prev => prev.map(d => d.id === updated.id ? { ...d, ...updated } : d));
      onStatusChange?.();
    } catch (err) {
      console.error('Rejection failed', err);
    }
  };

  const copyToClipboard = () => {
    if (!activeDraft) return;
    const text = `Subject: ${activeDraft.subject}\n\n${activeDraft.body}\n\n${activeDraft.cta}`;
    navigator.clipboard.writeText(text);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/50 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-2xl border border-[#ECE4F3] shadow-2xl max-w-5xl w-full my-6 flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#ECE4F3] flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#FAF8FC]/80 backdrop-blur-xs rounded-t-2xl shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#530093]/10 text-[#530093] flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#1C1726]">AI Outreach Workspace</h2>
              <p className="text-xs text-[#5E5870]">
                {currentPerson?.full_name || currentPerson?.name ? (
                  <>Personalized ABM drafts for <strong className="text-[#530093] font-bold">{currentPerson.full_name || currentPerson.name}</strong> ({currentPerson.current_job_title || currentPerson.current_title || currentPerson.title || 'Executive'} at {currentPerson.company_name || currentPerson.company || 'Target Account'})</>
                ) : (
                  'Generating personalized ABM drafts from verified research'
                )}
              </p>
            </div>
          </div>

          <button onClick={onClose} className="p-1.5 rounded-lg text-[#5E5870] hover:bg-white hover:border-[#ECE4F3] transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Target Solution Bar (18 Official mFilterIt Solutions) */}
        <div className="px-6 py-3 bg-[#FAF8FC] border-b border-[#ECE4F3] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-purple-100 text-[#530093] flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4" />
            </div>
            <div className="text-xs truncate">
              <span className="text-[#5E5870] font-semibold mr-2">Targeted mFilterIt Solution:</span>
              {selectedSolution ? (
                <span className="inline-flex items-center gap-1.5">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-purple-100 text-[#530093]">
                    {selectedSolution.trust_pillar}
                  </span>
                  <strong className="text-[#1C1726] font-bold">{selectedSolution.solution_title}</strong>
                </span>
              ) : (
                <span className="font-semibold text-[#530093]">Auto-Match Across All 18 Catalog Solutions</span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {selectedSolution && (
              <button
                type="button"
                onClick={() => setSelectedSolution(null)}
                className="text-[11px] font-semibold text-[#5E5870] hover:text-red-600 px-2 py-1 rounded-md transition-colors"
              >
                Reset to Auto
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsSolutionModalOpen(true)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#530093] bg-purple-50 hover:bg-purple-100 border border-purple-200 px-3 py-1.5 rounded-lg transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{selectedSolution ? 'Change Solution' : 'Browse All 18 Solutions'}</span>
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-hidden flex flex-col lg:flex-row">
          {/* Main Draft Area */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6 border-b lg:border-b-0 lg:border-r border-[#ECE4F3]">
            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-20">
                <Loader2 className="w-10 h-10 animate-spin text-[#530093] mb-4" />
                <p className="text-[#5E5870] text-sm font-medium">Loading workspace intelligence...</p>
              </div>
            ) : drafts.length === 0 && !isGenerating ? (
              <div className="flex flex-col items-center justify-center py-16 text-center max-w-md mx-auto">
                <div className="w-16 h-16 rounded-full bg-[#FAF8FC] border border-[#ECE4F3] flex items-center justify-center mb-5">
                  <ShieldCheck className="w-8 h-8 text-[#530093]" />
                </div>
                <h3 className="text-base font-bold text-[#1C1726] mb-2">No drafts generated yet</h3>
                <p className="text-xs text-[#5E5870] mb-5 leading-relaxed">
                  The AI Agent will use company signals, person role data, and mFilterIt relevance to craft genuine personalized outreach.
                </p>

                {generationError && (
                  <div className="mb-5 w-full p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium flex items-center gap-2.5 text-left">
                    <ShieldAlert className="w-4 h-4 shrink-0 text-red-600" />
                    <span className="flex-1 leading-snug">{generationError}</span>
                  </div>
                )}

                <button
                  onClick={handleGenerate}
                  className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-bold text-white bg-[#530093] hover:bg-[#3A0068] rounded-xl transition-all shadow-md active:scale-95"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Generate Personalized Drafts</span>
                </button>
              </div>
            ) : isGenerating ? (
              <div className="flex flex-col items-center justify-center py-20 text-center">
                <div className="relative mb-6">
                  <Loader2 className="w-16 h-16 animate-spin text-[#530093]" />
                  <Mail className="w-6 h-6 text-[#530093] absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
                </div>
                <h3 className="text-base font-bold text-[#1C1726] mb-1">Synthesizing Research</h3>
                <p className="text-xs text-[#5E5870]">Cross-referencing ICP, signals, and evidence...</p>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Variant Tabs */}
                <div className="flex p-1 bg-[#FAF8FC] rounded-xl border border-[#ECE4F3] w-fit">
                  {(['concise', 'consultative', 'insight_led'] as EmailVariantType[]).map((v) => (
                    <button
                      key={v}
                      onClick={() => { setSelectedVariant(v); setIsEditing(false); }}
                      className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                        selectedVariant === v
                          ? 'bg-white text-[#530093] shadow-sm border border-[#ECE4F3]'
                          : 'text-[#5E5870] hover:text-[#1C1726]'
                      }`}
                    >
                      {(v || '').replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                    </button>
                  ))}
                </div>

                {/* Draft Content */}
                {activeDraft && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                         <span className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold uppercase ${
                            activeDraft.status === 'approved' ? 'bg-emerald-100 text-emerald-800' :
                            activeDraft.status === 'rejected' ? 'bg-red-100 text-red-800' :
                            'bg-amber-100 text-amber-800'
                         }`}>
                           {String(activeDraft.status || 'draft').replace(/_/g, ' ')}
                         </span>
                         <span className="text-[10px] text-[#5E5870]">Version {activeDraft.version}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {!isEditing && activeDraft.status !== 'approved' && (
                           <button onClick={() => setIsEditing(true)} className="p-1.5 rounded-lg text-[#5E5870] hover:bg-[#FAF8FC] transition-colors">
                              <Edit3 className="w-4 h-4" />
                           </button>
                        )}
                        <button onClick={copyToClipboard} className="p-1.5 rounded-lg text-[#5E5870] hover:bg-[#FAF8FC] transition-colors">
                          <Copy className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="text-[10px] font-bold text-[#5E5870] uppercase block mb-1">Subject Line</label>
                        {isEditing ? (
                          <input
                            value={editData.subject}
                            onChange={e => setEditData(prev => ({ ...prev, subject: e.target.value }))}
                            className="w-full p-2.5 text-xs rounded-lg border border-[#ECE4F3] focus:border-[#530093] outline-none"
                          />
                        ) : (
                          <p className="text-sm font-bold text-[#1C1726]">{activeDraft.subject}</p>
                        )}
                      </div>

                      <div>
                        <label className="text-[10px] font-bold text-[#5E5870] uppercase block mb-1">Email Body</label>
                        {isEditing ? (
                          <textarea
                            value={editData.body}
                            onChange={e => setEditData(prev => ({ ...prev, body: e.target.value }))}
                            className="w-full p-2.5 text-xs rounded-lg border border-[#ECE4F3] focus:border-[#530093] outline-none h-48 resize-none"
                          />
                        ) : (
                          <div className="p-4 bg-white border border-[#ECE4F3] rounded-xl text-xs leading-relaxed text-[#1C1726] whitespace-pre-wrap">
                            {activeDraft.body}
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="text-[10px] font-bold text-[#5E5870] uppercase block mb-1">Call to Action</label>
                        {isEditing ? (
                          <input
                            value={editData.cta}
                            onChange={e => setEditData(prev => ({ ...prev, cta: e.target.value }))}
                            className="w-full p-2.5 text-xs rounded-lg border border-[#ECE4F3] focus:border-[#530093] outline-none"
                          />
                        ) : (
                          <p className="text-xs font-semibold text-[#530093] italic">{activeDraft.cta}</p>
                        )}
                      </div>
                    </div>

                    {isEditing && (
                      <div className="flex justify-end gap-2 pt-2">
                        <button onClick={() => setIsEditing(false)} className="px-4 py-1.5 text-xs font-medium text-[#5E5870] hover:bg-[#FAF8FC] rounded-lg transition-colors">
                          Cancel
                        </button>
                        <button onClick={handleSaveEdit} disabled={isSaving} className="px-4 py-1.5 text-xs font-bold text-white bg-[#530093] rounded-lg transition-colors disabled:opacity-50 flex items-center gap-2">
                          {isSaving && <Loader2 className="w-3 h-3 animate-spin" />}
                          Save Version
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Sidebar: Personalization Intelligence */}
          <div className="w-full lg:w-80 bg-[#FAF8FC]/50 p-6 overflow-y-auto space-y-6">
            <h3 className="text-xs font-bold text-[#1C1726] uppercase tracking-wider flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#530093]" />
              Draft Intelligence
            </h3>

            {activeDraft ? (
              <div className="space-y-6">
                <div>
                  <label className="text-[10px] font-bold text-[#5E5870] uppercase block mb-2">Personalization Reason</label>
                  <p className="text-xs text-[#1C1726] leading-relaxed bg-white p-3 rounded-xl border border-[#ECE4F3]">
                    {activeDraft.personalization_reason}
                  </p>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-[#5E5870] uppercase block mb-2">Matched Solution</label>
                  <div className="bg-white p-3 rounded-xl border border-[#ECE4F3] space-y-2">
                    <p className="text-xs font-bold text-[#530093]">{activeDraft.relevant_solution}</p>
                    <p className="text-[11px] text-[#5E5870] leading-relaxed">{activeDraft.solution_reason}</p>
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-[#5E5870] uppercase block mb-2">Research Grounding</label>
                  <div className="space-y-3">
                    {activeDraft.email_draft_sources?.map((src) => (
                      <div key={src.id} className="text-[11px] bg-white p-3 rounded-xl border border-[#ECE4F3] shadow-xs">
                        <p className="font-bold text-[#1C1726] mb-1.5 leading-snug">"{src.claim}"</p>
                        <div className="p-2 bg-[#FAF8FC] rounded-lg border border-[#ECE4F3] text-[10px] mb-2 italic">
                          "{src.evidence}"
                        </div>
                        <div className="flex items-center justify-between text-[9px]">
                           <span className="text-[#5E5870] truncate max-w-[120px]">{src.source_title}</span>
                           {src.source_url && (
                             <a href={src.source_url} target="_blank" rel="noreferrer" className="text-[#530093] hover:underline flex items-center gap-1 font-bold">
                                Source <ExternalLink className="w-2.5 h-2.5" />
                             </a>
                           )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-4 space-y-4">
                <div className="p-4 bg-white rounded-xl border border-[#ECE4F3] space-y-2 shadow-xs">
                  <p className="text-[10px] font-black uppercase tracking-wider text-[#530093]">Target Profile</p>
                  <p className="text-xs font-black text-[#1C1726]">{currentPerson?.full_name || currentPerson?.name || 'Verified Decision Maker'}</p>
                  <p className="text-[11px] font-semibold text-[#5E5870]">{currentPerson?.current_job_title || currentPerson?.current_title || currentPerson?.title || 'Executive Leadership'}</p>
                  <div className="pt-1">
                    <span className="text-[10px] font-bold text-amber-800 bg-amber-50 px-2.5 py-1 rounded-md border border-amber-200">
                      {currentPerson?.company_name || currentPerson?.company || 'Target Account'}
                    </span>
                  </div>
                </div>

                {currentPerson?.relevance && (
                  <div className="p-4 bg-white rounded-xl border border-[#ECE4F3] space-y-1 shadow-xs">
                    <p className="text-[10px] font-black uppercase tracking-wider text-[#530093]">Relevance Grounding</p>
                    <p className="text-[11px] text-[#5E5870] leading-relaxed font-medium">{currentPerson.relevance}</p>
                  </div>
                )}

                <div className="p-4 bg-purple-50/60 rounded-xl border border-purple-100 text-center space-y-1">
                  <Info className="w-5 h-5 text-[#530093] mx-auto mb-1 opacity-70" />
                  <p className="text-[11px] font-bold text-[#530093]">Ready to Draft</p>
                  <p className="text-[10px] text-[#5E5870] leading-normal">
                    Click "Generate Personalized Drafts" to synthesize 3 evidence-backed email variants.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-[#ECE4F3] flex flex-col sm:flex-row items-center justify-between gap-4 bg-[#FAF8FC]/50 rounded-b-2xl shrink-0">
          <div className="flex items-center gap-4">
             {activeDraft && activeDraft.status !== 'approved' && (
                <button onClick={handleReject} className="inline-flex items-center gap-2 text-xs font-bold text-red-600 hover:text-red-700 transition-colors">
                  <ThumbsDown className="w-4 h-4" />
                  Reject
                </button>
             )}
          </div>

          <div className="flex items-center gap-3">
             <button onClick={onClose} className="px-4 py-2 text-xs font-bold text-[#5E5870] hover:bg-white rounded-xl border border-transparent hover:border-[#ECE4F3] transition-colors">
                Cancel
             </button>
             
             {activeDraft && activeDraft.status === 'approved' ? (
                <div className="flex items-center gap-3">
                   <div className="flex items-center gap-2 text-[10px] text-emerald-600 font-bold bg-emerald-50 px-3 py-2 rounded-lg border border-emerald-100">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approved for Outreach
                   </div>
                   <p className="text-[10px] text-[#5E5870] font-medium max-w-[140px] leading-tight">
                     This contact is now ready for synchronization to Mailchimp.
                   </p>
                </div>
             ) : activeDraft && (
                <button onClick={handleApprove} className="inline-flex items-center gap-2 px-8 py-2 text-sm font-bold text-white bg-[#530093] hover:bg-[#3A0068] rounded-xl transition-all shadow-md">
                   <ThumbsUp className="w-4 h-4" />
                   Approve Draft
                </button>
             )}
          </div>
        </div>
      </div>

      {/* 18-Solution Selector Modal */}
      <SolutionSelectorModal
        isOpen={isSolutionModalOpen}
        onClose={() => setIsSolutionModalOpen(false)}
        selectedSolutionId={selectedSolution?.id}
        onConfirm={(sol) => setSelectedSolution(sol)}
        title="Target Solution for Personalized Outreach"
        subtitle="Choose which official mFilterIt solution to anchor research evidence and value proposition for this prospect."
      />
    </div>
  );
};
