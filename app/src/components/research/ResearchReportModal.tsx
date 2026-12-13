import React, { useState } from 'react';
import {
  X,
  Building2,
  Globe2,
  MapPin,
  Briefcase,
  Sparkles,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Clock,
  Layers,
  FileText,
  TrendingUp,
  Tag,
  Radio,
} from 'lucide-react';
import { ResearchReport } from '../../types/research';
import { AccountQualificationPanel } from '../agent/AccountQualificationPanel';

interface ResearchReportModalProps {
  isOpen: boolean;
  report: ResearchReport | null;
  onClose: () => void;
  onRerun?: (reportId: string) => Promise<void>;
}

export const ResearchReportModal: React.FC<ResearchReportModalProps> = ({
  isOpen,
  report,
  onClose,
  onRerun,
}) => {
  const [isRerunning, setIsRerunning] = useState(false);

  if (!isOpen || !report) return null;

  const handleRerunClick = async () => {
    if (!onRerun) return;
    setIsRerunning(true);
    try {
      await onRerun(report.id);
    } finally {
      setIsRerunning(false);
    }
  };

  const findings = report.findings || [];
  const sources = report.sources || [];
  const profile = report.company_profile || {};
  const digital = report.digital_presence || {};
  const marketing = report.marketing_signals || {};
  const context = report.industry_context || {};
  const opportunities = report.abm_opportunities || {};
  const relevance = report.mfilterit_relevance || {};
  const signals = report.recent_signals || [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/50 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
    >
      <div className="bg-white rounded-2xl border border-[#ECE4F3] shadow-2xl max-w-5xl w-full my-6 flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-150">
        {/* Sticky Header */}
        <div className="px-6 py-4 border-b border-[#ECE4F3] flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#FAF8FC]/80 backdrop-blur-xs rounded-t-2xl shrink-0">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[11px] font-mono text-[#530093] bg-[#530093]/10 px-2 py-0.5 rounded-sm">
                Verified Dossier
              </span>
              <span className="text-xs text-[#5E5870] font-mono">
                {report.research_completed_at
                  ? new Date(report.research_completed_at).toLocaleString()
                  : new Date(report.created_at).toLocaleString()}
              </span>
            </div>
            <h2 id="report-modal-title" className="text-lg sm:text-xl font-bold text-[#1C1726]">
              {report.company_name} — Account Intelligence Report
            </h2>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-auto">
            {onRerun && (
              <button
                type="button"
                onClick={handleRerunClick}
                disabled={isRerunning}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1C1726] bg-white hover:bg-[#FAF8FC] border border-[#ECE4F3] rounded-lg transition-colors whitespace-nowrap shadow-xs disabled:opacity-50"
              >
                <RotateCcw className={`w-3.5 h-3.5 text-[#530093] ${isRerunning ? 'animate-spin' : ''}`} />
                <span>{isRerunning ? 'Running Research...' : 'Research Again'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[#5E5870] hover:text-[#1C1726] hover:bg-white border border-transparent hover:border-[#ECE4F3] transition-colors"
              aria-label="Close dialog"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content Body */}
        <div className="p-6 overflow-y-auto space-y-6 text-xs text-[#1C1726]">
          {/* Section 0: ICP Qualification Panel */}
          {report.qualification && (
            <AccountQualificationPanel 
              qualification={report.qualification} 
              companyName={report.company_name} 
            />
          )}

          {/* Executive Summary Card */}
          <div className="p-4 rounded-xl bg-[#530093]/5 border border-[#530093]/15 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#530093]">
              <Sparkles className="w-4 h-4 text-[#A21094]" />
              <span>Research Summary & Strategic Posture</span>
            </div>
            <p className="text-xs text-[#1C1726] leading-relaxed">
              {report.summary || 'Summary compiled from retrieved web evidence.'}
            </p>
          </div>

          {/* Section 1: Company Overview & Digital Presence */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Company Overview */}
            <div className="p-5 rounded-xl border border-[#ECE4F3] bg-white space-y-3">
              <div className="flex items-center gap-2 pb-2 border-b border-[#ECE4F3]">
                <Building2 className="w-4 h-4 text-[#530093]" />
                <h3 className="text-xs font-semibold text-[#1C1726] uppercase tracking-wider">
                  Company Overview
                </h3>
              </div>
              <div className="space-y-2 text-[11px]">
                <div>
                  <span className="text-[#5E5870] block">Official Name:</span>
                  <span className="font-semibold text-[#1C1726]">{profile.official_name || report.company_name}</span>
                </div>
                <div>
                  <span className="text-[#5E5870] block">Website:</span>
                  <span className="font-mono text-[#530093]">{profile.website || 'Information not found'}</span>
                </div>
                <div>
                  <span className="text-[#5E5870] block">Headquarters:</span>
                  <span className="text-[#1C1726]">{profile.headquarters || 'Information not found'}</span>
                </div>
                <div>
                  <span className="text-[#5E5870] block">Industry Sector:</span>
                  <span className="text-[#1C1726]">{profile.industry || 'Information not found'}</span>
                </div>
                <div>
                  <span className="text-[#5E5870] block">Business Model:</span>
                  <span className="text-[#1C1726] leading-relaxed">{profile.business_description || 'Information not found'}</span>
                </div>
              </div>
            </div>

            {/* Digital Presence */}
            <div className="p-5 rounded-xl border border-[#ECE4F3] bg-white space-y-3">
              <div className="flex items-center gap-2 pb-2 border-b border-[#ECE4F3]">
                <Globe2 className="w-4 h-4 text-[#530093]" />
                <h3 className="text-xs font-semibold text-[#1C1726] uppercase tracking-wider">
                  Digital Presence & Footprint
                </h3>
              </div>
              <div className="space-y-2 text-[11px]">
                <div>
                  <span className="text-[#5E5870] block">Digital Channels:</span>
                  <div className="flex flex-wrap gap-1 mt-0.5">
                    {digital.digital_channels && digital.digital_channels.length > 0 ? (
                      digital.digital_channels.map((ch, idx) => (
                        <span key={idx} className="px-2 py-0.5 bg-[#FAF8FC] border border-[#ECE4F3] rounded text-[#1C1726]">
                          {ch}
                        </span>
                      ))
                    ) : (
                      <span className="text-[#5E5870]">Information not found</span>
                    )}
                  </div>
                </div>
                <div>
                  <span className="text-[#5E5870] block">App Presence:</span>
                  <span className="text-[#1C1726]">{digital.mobile_app_presence || 'Information not found'}</span>
                </div>
                <div>
                  <span className="text-[#5E5870] block">Customer Acquisition Signals:</span>
                  <div className="flex flex-wrap gap-1 mt-0.5">
                    {digital.customer_acquisition_signals && digital.customer_acquisition_signals.length > 0 ? (
                      digital.customer_acquisition_signals.map((sig, idx) => (
                        <span key={idx} className="px-2 py-0.5 bg-[#FAF8FC] border border-[#ECE4F3] rounded text-[#1C1726]">
                          {sig}
                        </span>
                      ))
                    ) : (
                      <span className="text-[#5E5870]">Information not found</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Section 2: Marketing & Advertising Signals */}
          <div className="p-5 rounded-xl border border-[#ECE4F3] bg-white space-y-3">
            <div className="flex items-center gap-2 pb-2 border-b border-[#ECE4F3]">
              <TrendingUp className="w-4 h-4 text-[#530093]" />
              <h3 className="text-xs font-semibold text-[#1C1726] uppercase tracking-wider">
                Marketing & Advertising Signals
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[11px]">
              <div>
                <span className="text-[#5E5870] font-medium block mb-1">Observed Advertising Footprint:</span>
                <ul className="list-disc list-inside space-y-1 text-[#1C1726]">
                  {marketing.digital_advertising_signals && marketing.digital_advertising_signals.length > 0 ? (
                    marketing.digital_advertising_signals.map((ad, idx) => <li key={idx}>{ad}</li>)
                  ) : (
                    <li className="text-[#5E5870]">Information not found</li>
                  )}
                </ul>
              </div>
              <div>
                <span className="text-[#5E5870] font-medium block mb-1">Performance Acquisition & MarTech:</span>
                <ul className="list-disc list-inside space-y-1 text-[#1C1726]">
                  {marketing.performance_marketing && marketing.performance_marketing.length > 0 ? (
                    marketing.performance_marketing.map((pm, idx) => <li key={idx}>{pm}</li>)
                  ) : (
                    <li className="text-[#5E5870]">Information not found</li>
                  )}
                </ul>
              </div>
            </div>
          </div>

          {/* Section 3: Recent Signals */}
          {signals.length > 0 && (
            <div className="p-5 rounded-xl border border-[#ECE4F3] bg-white space-y-3">
              <div className="flex items-center gap-2 pb-2 border-b border-[#ECE4F3]">
                <Radio className="w-4 h-4 text-[#530093]" />
                <h3 className="text-xs font-semibold text-[#1C1726] uppercase tracking-wider">
                  Recent Verified Signals
                </h3>
              </div>
              <div className="space-y-2.5">
                {signals.map((sig, idx) => (
                  <div key={idx} className="p-3 rounded-lg bg-[#FAF8FC] border border-[#ECE4F3] text-[11px] space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#1C1726]">{sig.title}</span>
                      {sig.date && <span className="font-mono text-[#5E5870]">{sig.date}</span>}
                    </div>
                    <p className="text-[#5E5870] leading-relaxed">{sig.summary}</p>
                    <div className="flex items-center gap-2 text-[10px] text-[#5E5870] pt-1">
                      <span>Source: {sig.source}</span>
                      {sig.source_url && (
                        <a
                          href={sig.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#530093] hover:underline inline-flex items-center gap-0.5"
                        >
                          <span>Open Link</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Section 4: Potential mFilterIt Solution Relevance */}
          <div className="p-5 rounded-xl border border-[#530093]/20 bg-gradient-to-br from-white to-[#FAF8FC] space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-[#ECE4F3]">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#530093]" />
                <h3 className="text-xs font-semibold text-[#530093] uppercase tracking-wider">
                  mFilterIt Solution Relevance (Analysis)
                </h3>
              </div>
              <span className="text-[10px] font-mono text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                Requires Validation
              </span>
            </div>
            <p className="text-xs text-[#1C1726] leading-relaxed">
              {relevance.relevance_summary || 'Potential solution mapping grounded in public marketing presence.'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div className="p-3 rounded-lg bg-white border border-[#ECE4F3]">
                <span className="text-[10px] font-semibold text-[#5E5870] uppercase tracking-wider block mb-1">
                  Potential Solution Areas:
                </span>
                <div className="flex flex-wrap gap-1">
                  {relevance.potential_solution_areas && relevance.potential_solution_areas.length > 0 ? (
                    relevance.potential_solution_areas.map((sol, idx) => (
                      <span key={idx} className="px-2 py-0.5 bg-[#530093]/10 text-[#530093] rounded font-medium text-[11px]">
                        {sol}
                      </span>
                    ))
                  ) : (
                    <span className="text-[#5E5870]">Ad Traffic Validation, Brand Protection</span>
                  )}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-amber-50/50 border border-amber-200">
                <span className="text-[10px] font-semibold text-amber-900 uppercase tracking-wider block mb-1">
                  Fact Discipline Note:
                </span>
                <p className="text-[11px] text-amber-950 leading-relaxed">
                  {relevance.cautions || 'No confirmed ad-fraud problem is alleged; signals represent potential opportunity areas.'}
                </p>
              </div>
            </div>
          </div>

          {/* Section 5: Key Findings Table (FACT vs INTERPRETATION) */}
          <div className="p-5 rounded-xl border border-[#ECE4F3] bg-white space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-[#ECE4F3]">
              <div className="flex items-center gap-2">
                <Tag className="w-4 h-4 text-[#530093]" />
                <h3 className="text-xs font-semibold text-[#1C1726] uppercase tracking-wider">
                  Structured Findings (Fact vs Interpretation)
                </h3>
              </div>
              <span className="text-[10px] text-[#5E5870] font-mono">
                {findings.length} findings categorized
              </span>
            </div>

            <div className="space-y-2">
              {findings.map((item, idx) => (
                <div key={idx} className="p-3 rounded-lg bg-[#FAF8FC] border border-[#ECE4F3] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]">
                  <div className="space-y-0.5 min-w-0">
                    <p className="font-medium text-[#1C1726]">{item.finding}</p>
                    <div className="flex items-center gap-2 text-[10px] text-[#5E5870]">
                      <span>Source: {item.source_title || item.source_domain || 'Web Search'}</span>
                      {item.source_url && (
                        <a href={item.source_url} target="_blank" rel="noreferrer" className="text-[#530093] hover:underline inline-flex items-center gap-0.5">
                          <span>Source URL</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-[10px] uppercase font-mono px-2 py-0.5 rounded font-semibold ${
                        item.finding_type === 'fact'
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : item.finding_type === 'signal'
                          ? 'bg-blue-50 text-blue-800 border border-blue-200'
                          : 'bg-purple-50 text-purple-800 border border-purple-200'
                      }`}
                    >
                      {item.finding_type}
                    </span>
                    <span className="text-[10px] text-[#5E5870] bg-white border border-[#ECE4F3] px-1.5 py-0.5 rounded capitalize">
                      {item.confidence} confidence
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Section 6: Public Sources Table */}
          <div className="p-5 rounded-xl border border-[#ECE4F3] bg-white space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-[#ECE4F3]">
              <div className="flex items-center gap-2">
                <Globe2 className="w-4 h-4 text-[#530093]" />
                <h3 className="text-xs font-semibold text-[#1C1726] uppercase tracking-wider">
                  Verified Research Sources ({sources.length})
                </h3>
              </div>
              <span className="text-[10px] text-[#5E5870] font-mono">
                Real Public Citations
              </span>
            </div>

            {sources.length === 0 ? (
              <div className="p-4 rounded-lg bg-[#FAF8FC] text-center text-[#5E5870]">
                No external web source citations recorded.
              </div>
            ) : (
              <div className="space-y-2">
                {sources.map((src, idx) => (
                  <div key={idx} className="p-3 rounded-lg bg-[#FAF8FC] border border-[#ECE4F3] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[11px]">
                    <div className="min-w-0">
                      <span className="font-semibold text-[#1C1726] block truncate">
                        {src.source_title}
                      </span>
                      <span className="text-[#5E5870] font-mono text-[10px] block truncate">
                        Domain: {src.source_domain || 'Public Web'}
                      </span>
                      <p className="text-[10px] text-[#5E5870] mt-0.5">{typeof src.relevance === 'string' ? src.relevance : (src.relevance as any)?.reason || JSON.stringify(src.relevance)}</p>
                    </div>

                    <a
                      href={src.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#530093] hover:bg-[#3A0068] rounded-lg transition-colors whitespace-nowrap shadow-xs self-start sm:self-center"
                    >
                      <span>Open Source</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-3 border-t border-[#ECE4F3] flex items-center justify-between bg-[#FAF8FC]/50 rounded-b-2xl shrink-0">
          <span className="text-[11px] text-[#5E5870]">
            Report ID: <code className="font-mono text-[#1C1726]">{report.id}</code>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-[#1C1726] bg-white hover:bg-[#FAF8FC] border border-[#ECE4F3] rounded-lg transition-colors shadow-xs"
          >
            Close Report
          </button>
        </div>
      </div>
    </div>
  );
};
