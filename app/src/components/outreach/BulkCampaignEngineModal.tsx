import React, { useState, useEffect } from 'react';
import { 
  Building2, Users, Sparkles, CheckCircle2, Send, AlertTriangle, 
  Layers, ArrowRight, Eye, Image as ImageIcon, Zap, RefreshCw, X, Shield, Filter, Loader2, Check, Lock, ChevronRight, ExternalLink
} from 'lucide-react';
import { CampaignImageGeneratorModal } from './CampaignImageGeneratorModal';
import { SolutionSelectorModal } from '../solutions/SolutionSelector';
import { MFilterItSolution } from '../../types/solution';
import { solutionService } from '../../services/solutionService';

interface BulkCampaignEngineModalProps {
  campaignId: string;
  campaignName: string;
  isOpen: boolean;
  onClose: () => void;
  onShowSuccess?: (title: string, msg: string) => void;
  onShowError?: (title: string, msg: string) => void;
}

export const BulkCampaignEngineModal: React.FC<BulkCampaignEngineModalProps> = ({
  campaignId,
  campaignName,
  isOpen,
  onClose,
  onShowSuccess,
  onShowError
}) => {
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [approving, setApproving] = useState(false);
  const [launching, setLaunching] = useState(false);

  const [activeTab, setActiveTab] = useState<string>('All');
  const [selectedRecipientIds, setSelectedRecipientIds] = useState<string[]>([]);
  const [previewEmail, setPreviewEmail] = useState<any | null>(null);

  const [segmentData, setSegmentData] = useState<any | null>(null);
  const [sendQueueStatus, setSendQueueStatus] = useState<any | null>(null);

  // Solution State
  const [selectedSolution, setSelectedSolution] = useState<MFilterItSolution | null>(null);
  const [isSolutionModalOpen, setIsSolutionModalOpen] = useState(false);

  // Image Generation Modal State
  const [isImageModalOpen, setIsImageModalOpen] = useState(false);
  const [selectedIndustryForImage, setSelectedIndustryForImage] = useState<string>('BFSI');
  const [segmentImages, setSegmentImages] = useState<Record<string, string>>({});

  const loadData = async () => {
    if (!campaignId) return;
    setLoading(true);
    try {
      // 1. Load Segments & Dynamic Breakdown
      const res = await fetch(`/api/campaigns/${campaignId}/segments`);
      const data = await res.json();
      setSegmentData(data);

      // 2. Load Campaign to retrieve targeted solution
      try {
        const cRes = await fetch(`/api/campaigns/${campaignId}`);
        if (cRes.ok) {
          const cData = await cRes.json();
          if (cData?.target_solution || cData?.solution_id) {
            const sol = solutionService.getSolutionById(cData.target_solution || cData.solution_id);
            if (sol) setSelectedSolution(sol);
          } else if (cData?.solution_title) {
            const sol = solutionService.getSolutionByNameOrTitle(cData.solution_title);
            if (sol) setSelectedSolution(sol);
          }
        }
      } catch (cErr) {
        // Ignore
      }

      // 3. Load Images
      const imgRes = await fetch(`/api/campaigns/${campaignId}/images`);
      const imgData = await imgRes.json();
      if (Array.isArray(imgData)) {
        const map: Record<string, string> = {};
        imgData.forEach((img: any) => {
          map[img.industry || 'BFSI'] = img.image_url;
        });
        setSegmentImages(map);
      }

      // 4. Load Queue
      const qRes = await fetch(`/api/campaigns/${campaignId}/send-queue`);
      const qData = await qRes.json();
      setSendQueueStatus(qData);
    } catch (err: any) {
      console.error('Failed to load campaign segments:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && campaignId) {
      loadData();
    }
  }, [isOpen, campaignId]);

  if (!isOpen) return null;

  const summary = segmentData?.summary || {
    total_prospects: 0,
    ready_to_send: 0,
    missing_email: 0,
    unverified_email: 0,
    blocked_excluded: 0
  };

  const breakdowns = segmentData?.industry_breakdown || [];

  const filteredBreakdowns = activeTab === 'All' 
    ? breakdowns 
    : breakdowns.filter((b: any) => b.industry === activeTab);

  const handleGenerateBulk = async (mode: 'all' | 'industry' = 'all', targetIndustry?: string) => {
    setGenerating(true);
    try {
      const selectedInd = targetIndustry || (activeTab !== 'All' ? activeTab : undefined);
      const res = await fetch(`/api/campaigns/${campaignId}/generate-bulk-emails`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          mode, 
          industry: selectedInd,
          solution_id: selectedSolution?.product_id,
          solution_title: selectedSolution?.solution_title,
          solution: selectedSolution?.solution_title
        })
      });
      const data = await res.json();
      if (data.success) {
        onShowSuccess?.('10-Dimension Emails Generated', `Personalized outreach created for ${data.generated_count} prospects.`);
        await loadData();
      } else {
        throw new Error(data.message);
      }
    } catch (err: any) {
      onShowError?.('Generation Error', err.message || 'Failed to generate emails');
    } finally {
      setGenerating(false);
    }
  };

  const handleApproveAndLaunch = async (mode: 'all' | 'selected' = 'all') => {
    setApproving(true);
    try {
      // Step 1: Approve
      const appRes = await fetch(`/api/campaigns/${campaignId}/approve-bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, selected_ids: selectedRecipientIds, industry: activeTab !== 'All' ? activeTab : undefined })
      });
      const appData = await appRes.json();
      if (!appData.success) throw new Error(appData.message);

      setApproving(false);
      setLaunching(true);

      // Step 2: Launch Queue
      const launchRes = await fetch(`/api/campaigns/${campaignId}/launch-queue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ batch_size: 20 })
      });
      const launchData = await launchRes.json();
      if (launchData.success) {
        onShowSuccess?.('Campaign Launched', `Batch of ${launchData.batch_processed} approved emails dispatched to controlled send queue.`);
        await loadData();
      } else {
        throw new Error(launchData.message);
      }
    } catch (err: any) {
      onShowError?.('Launch Failed', err.message);
    } finally {
      setApproving(false);
      setLaunching(false);
    }
  };

  const toggleSelectRecipient = (id: string) => {
    setSelectedRecipientIds(prev => 
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-md z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-6xl w-full shadow-2xl border-2 border-[#ECE4F3] flex flex-col max-h-[92vh] overflow-hidden">
        
        {/* Modal Header */}
        <div className="p-6 border-b border-[#ECE4F3] bg-gradient-to-r from-[#530093] via-[#3A0068] to-[#530093] text-white flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <div className="p-3 bg-white/10 rounded-2xl border border-white/20 shadow-inner">
              <Layers className="w-6 h-6 text-[#FFCC29]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase font-mono tracking-widest bg-white/20 px-2 py-0.5 rounded text-white font-bold">
                  Enterprise Bulk Campaign Engine
                </span>
                <span className="text-xs text-white/70">· Multi-Industry & Multi-Company</span>
              </div>
              <h2 className="text-lg font-black tracking-tight mt-0.5">{campaignName}</h2>
            </div>
          </div>

          <button onClick={onClose} className="p-2 text-white/80 hover:text-white rounded-xl hover:bg-white/10 transition-colors">
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-[#FAF8FC]">
          
          {/* Summary KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
            <div className="bg-white p-4 rounded-2xl border border-[#ECE4F3] shadow-xs">
              <span className="text-[10px] font-black text-[#5E5870] uppercase tracking-wider block">Total Prospects</span>
              <span className="text-2xl font-black text-[#1C1726] mt-1 block">{summary.total_prospects}</span>
              <span className="text-[10px] text-[#A098AE] mt-0.5 block">Dynamic Segmented</span>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-[#ECE4F3] shadow-xs">
              <span className="text-[10px] font-black text-emerald-700 uppercase tracking-wider block">Ready / Approved</span>
              <span className="text-2xl font-black text-emerald-700 mt-1 block">{summary.ready_to_send}</span>
              <span className="text-[10px] text-emerald-600/70 mt-0.5 block">Verified & Drafted</span>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-[#ECE4F3] shadow-xs">
              <span className="text-[10px] font-black text-amber-700 uppercase tracking-wider block">Missing Email</span>
              <span className="text-2xl font-black text-amber-700 mt-1 block">{summary.missing_email}</span>
              <span className="text-[10px] text-amber-600/70 mt-0.5 block">Requires Apollo/Web</span>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-[#ECE4F3] shadow-xs">
              <span className="text-[10px] font-black text-purple-700 uppercase tracking-wider block">Unverified / Review</span>
              <span className="text-2xl font-black text-purple-700 mt-1 block">{summary.unverified_email}</span>
              <span className="text-[10px] text-purple-600/70 mt-0.5 block">Pending Review</span>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-[#ECE4F3] shadow-xs col-span-2 sm:col-span-1">
              <span className="text-[10px] font-black text-[#5E5870] uppercase tracking-wider block">Send Queue Status</span>
              <span className="text-xl font-black text-[#530093] mt-1 block">
                {sendQueueStatus?.sent_count || 0} / {sendQueueStatus?.queued_count || 0} Sent
              </span>
              <span className="text-[10px] text-emerald-600 font-bold mt-0.5 block">Controlled Batching</span>
            </div>
          </div>

          {/* Targeted mFilterIt Solution Bar */}
          <div className="bg-white p-3.5 rounded-2xl border border-purple-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-purple-100 text-[#530093] flex items-center justify-center shrink-0">
                <Shield className="w-4 h-4" />
              </div>
              <div className="text-xs">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-[#5E5870]">Targeted Solution:</span>
                  {selectedSolution ? (
                    <>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-purple-100 text-[#530093]">
                        {selectedSolution.trust_pillar}
                      </span>
                      <strong className="font-bold text-[#1C1726]">{selectedSolution.solution_title}</strong>
                    </>
                  ) : (
                    <span className="font-bold text-[#530093]">Auto-Match Across All 18 Catalog Solutions</span>
                  )}
                </div>
                <p className="text-[11px] text-[#5E5870] mt-0.5">
                  {selectedSolution
                    ? `Pitches will emphasize ${selectedSolution.capabilities.slice(0, 2).join(' & ')}.`
                    : 'Pitches will dynamically adapt to each target account based on industry and business signals.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
              {selectedSolution?.url && (
                <a
                  href={selectedSolution.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] text-[#530093] hover:underline inline-flex items-center gap-1 font-semibold"
                >
                  <span>mfilterit.com</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              <button
                type="button"
                onClick={() => setIsSolutionModalOpen(true)}
                className="px-3 py-1.5 text-xs font-bold text-[#530093] bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-xl transition-colors shadow-xs"
              >
                Change Solution (18 Solutions)
              </button>
            </div>
          </div>

          {/* Action Bar */}
          <div className="bg-white p-4 rounded-2xl border border-[#ECE4F3] shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleGenerateBulk('all')}
                disabled={generating}
                className="px-4 py-2.5 bg-[#530093] hover:bg-[#3A0068] text-white text-xs font-black rounded-xl shadow-md flex items-center gap-2 transition-all disabled:opacity-50"
              >
                {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-[#FFCC29]" />}
                <span>Generate 10-Dimension Emails</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedIndustryForImage(activeTab !== 'All' ? activeTab : 'BFSI');
                  setIsImageModalOpen(true);
                }}
                className="px-4 py-2.5 bg-purple-50 hover:bg-purple-100 text-[#530093] border border-purple-200 text-xs font-black rounded-xl flex items-center gap-2 transition-all"
              >
                <ImageIcon className="w-4 h-4 text-[#A21094]" />
                <span>AI Generate Visual</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              {selectedRecipientIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleApproveAndLaunch('selected')}
                  disabled={approving || launching}
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black rounded-xl shadow-md flex items-center gap-2 transition-all"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Approve Selected ({selectedRecipientIds.length})</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => handleApproveAndLaunch('all')}
                disabled={approving || launching}
                className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black rounded-xl shadow-lg flex items-center gap-2 transition-all disabled:opacity-50"
              >
                {approving || launching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 text-emerald-300" />}
                <span>Approve All & Launch Campaign</span>
              </button>
            </div>
          </div>

          {/* Dynamic Industry Filter Tabs */}
          <div className="flex items-center gap-2 border-b border-[#ECE4F3] pb-2 overflow-x-auto">
            <button
              onClick={() => setActiveTab('All')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                activeTab === 'All' 
                  ? 'bg-[#530093] text-white shadow-md' 
                  : 'bg-white text-[#5E5870] border border-[#ECE4F3] hover:bg-purple-50'
              }`}
            >
              All Industries ({summary.total_prospects})
            </button>

            {breakdowns.map((b: any) => (
              <button
                key={b.industry}
                onClick={() => setActiveTab(b.industry)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-2 ${
                  activeTab === b.industry 
                    ? 'bg-[#530093] text-white shadow-md' 
                    : 'bg-white text-[#5E5870] border border-[#ECE4F3] hover:bg-purple-50'
                }`}
              >
                <span>{b.industry}</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                  activeTab === b.industry ? 'bg-white/20 text-white' : 'bg-purple-100 text-[#530093]'
                }`}>
                  {b.total_prospects}
                </span>
              </button>
            ))}
          </div>

          {/* Segment Visual Banner Preview */}
          {segmentImages[activeTab !== 'All' ? activeTab : 'BFSI'] && (
            <div className="relative rounded-2xl overflow-hidden border-2 border-[#ECE4F3] shadow-sm max-h-36">
              <img 
                src={segmentImages[activeTab !== 'All' ? activeTab : 'BFSI']} 
                alt={`${activeTab} Segment Visual`} 
                className="w-full h-36 object-cover"
                referrerPolicy="no-referrer"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/40 to-transparent p-4 flex flex-col justify-end text-white">
                <span className="text-[10px] uppercase font-mono tracking-widest text-[#FFCC29] font-bold">
                  AI Generated Segment Creative ({activeTab})
                </span>
                <h4 className="text-sm font-black">mFilterIt Enterprise {activeTab} Brand Shield Banner</h4>
              </div>
            </div>
          )}

          {/* Hierarchy Breakdown: Industry -> Company -> Contact */}
          {loading ? (
            <div className="p-12 text-center text-[#5E5870] font-medium flex flex-col items-center gap-2">
              <Loader2 className="w-8 h-8 animate-spin text-[#530093]" />
              <p className="text-xs">Loading campaign records...</p>
            </div>
          ) : (
            <div className="space-y-6">
              {filteredBreakdowns.map((indData: any) => (
                <div key={indData.industry} className="bg-white rounded-2xl border border-[#ECE4F3] shadow-xs overflow-hidden">
                  
                  {/* Industry Section Header */}
                  <div className="p-4 bg-[#FAF8FC] border-b border-[#ECE4F3] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 bg-purple-100 text-[#530093] rounded-xl font-black text-xs">
                        {indData.industry}
                      </div>
                      <div>
                        <h3 className="text-xs font-black text-[#1C1726] uppercase tracking-wider">
                          {indData.industry} Industry Segment
                        </h3>
                        <p className="text-[11px] text-[#5E5870]">
                          {indData.companies?.length || 0} Companies · {indData.total_prospects} Prospects · {indData.ready_to_send} Ready
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleGenerateBulk('industry', indData.industry)}
                      disabled={generating}
                      className="px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-[#530093] text-xs font-bold rounded-lg border border-purple-200 transition-all flex items-center gap-1.5 self-start sm:self-auto"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#A21094]" />
                      <span>Generate {indData.industry} Emails</span>
                    </button>
                  </div>

                  {/* Company Hierarchy */}
                  <div className="p-4 space-y-4">
                    {indData.companies?.map((comp: any) => (
                      <div key={comp.company_name} className="p-4 rounded-xl border border-[#ECE4F3] bg-[#FAF8FC]/50 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#ECE4F3] pb-2.5">
                          <div className="flex items-center gap-2">
                            <Building2 className="w-4 h-4 text-[#530093]" />
                            <h4 className="text-xs font-black text-[#1C1726]">{comp.company_name}</h4>
                            <span className="text-[10px] text-[#5E5870] font-mono bg-white px-2 py-0.5 rounded border border-[#ECE4F3]">
                              {comp.country} · {comp.company_size}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-[10px]">
                            <span className="font-semibold text-[#5E5870]">Matched Solution:</span>
                            <span className="font-bold text-[#530093] bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                              {comp.matched_solution}
                            </span>
                          </div>
                        </div>

                        {/* Contacts List */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {comp.contacts?.map((contact: any) => (
                            <div key={contact.id} className="p-3 bg-white rounded-xl border border-[#ECE4F3] flex items-center justify-between gap-3 shadow-2xs">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={selectedRecipientIds.includes(contact.id)}
                                  onChange={() => toggleSelectRecipient(contact.id)}
                                  className="w-4 h-4 text-[#530093] rounded border-gray-300 focus:ring-[#530093]"
                                />
                                <div className="min-w-0">
                                  <h5 className="text-xs font-bold text-[#1C1726] truncate">{contact.full_name}</h5>
                                  <p className="text-[11px] text-[#5E5870] truncate">{contact.current_job_title}</p>
                                  <p className="text-[10px] text-[#A098AE] font-mono truncate">{contact.email}</p>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider ${
                                  contact.email_status === 'sent'
                                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                    : contact.email_status === 'approved' || contact.email_status === 'ready_for_send'
                                    ? 'bg-purple-100 text-[#530093] border border-purple-300'
                                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                                }`}>
                                  {contact.email_status}
                                </span>

                                {contact.draft_subject && (
                                  <button
                                    type="button"
                                    onClick={() => setPreviewEmail(contact)}
                                    className="p-1.5 bg-[#FAF8FC] hover:bg-purple-50 text-[#530093] rounded-lg border border-[#ECE4F3] transition-colors"
                                    title="Preview Email"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>

                </div>
              ))}
            </div>
          )}

        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-[#ECE4F3] bg-white flex items-center justify-between">
          <span className="text-xs text-[#5E5870] font-medium">
            Saved · Send queue active
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-gray-100 hover:bg-gray-200 text-[#1C1726] text-xs font-bold rounded-xl transition-all"
          >
            Close Workspace
          </button>
        </div>

      </div>

      {/* Slide-Over Email Preview Modal */}
      {previewEmail && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-end p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full h-full max-h-[85vh] p-6 border-2 border-[#ECE4F3] shadow-2xl flex flex-col space-y-4">
            <div className="flex items-center justify-between border-b border-[#ECE4F3] pb-3">
              <div>
                <span className="text-[10px] uppercase font-mono tracking-widest text-[#530093] font-bold">
                  10-Dimension Personalized Email Preview
                </span>
                <h3 className="text-sm font-black text-[#1C1726]">{previewEmail.full_name} ({previewEmail.current_job_title})</h3>
              </div>
              <button onClick={() => setPreviewEmail(null)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 bg-[#FAF8FC] p-4 rounded-2xl border border-[#ECE4F3] text-xs">
              <div>
                <span className="font-semibold text-[#5E5870] block text-[10px] uppercase">Subject</span>
                <h4 className="font-bold text-[#1C1726] mt-0.5">{previewEmail.draft_subject}</h4>
              </div>
              <div className="border-t border-[#ECE4F3] pt-3">
                <span className="font-semibold text-[#5E5870] block text-[10px] uppercase mb-1">Body Text</span>
                <p className="whitespace-pre-wrap leading-relaxed text-[#1C1726]">{previewEmail.draft_body}</p>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                onClick={() => setPreviewEmail(null)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-[#1C1726] text-xs font-bold rounded-xl"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Image Generator Sub-Modal */}
      <CampaignImageGeneratorModal
        campaignId={campaignId}
        industry={selectedIndustryForImage}
        isOpen={isImageModalOpen}
        onClose={() => setIsImageModalOpen(false)}
        onImageApproved={async (imgUrl) => {
          setSegmentImages(prev => ({ ...prev, [selectedIndustryForImage]: imgUrl }));
          onShowSuccess?.('Visual Approved', `Assigned AI visual for ${selectedIndustryForImage} segment.`);
        }}
      />

      {/* 18-Solution Selector Modal */}
      <SolutionSelectorModal
        isOpen={isSolutionModalOpen}
        onClose={() => setIsSolutionModalOpen(false)}
        selectedSolutionId={selectedSolution?.id}
        onConfirm={(sol) => setSelectedSolution(sol)}
        title="Target Solution for Bulk Email Engine"
        subtitle="Select from all 18 official solutions to focus 10-dimension personalization for this campaign run."
      />
    </div>
  );
};
