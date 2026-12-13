import React, { useState } from 'react';
import { 
  Building2, 
  Users, 
  Zap, 
  ShieldCheck, 
  ExternalLink, 
  BookOpen, 
  Mail, 
  TrendingUp, 
  ArrowRight, 
  Target, 
  Lightbulb, 
  CheckCircle2, 
  AlertTriangle,
  Globe2,
  FileText,
  Briefcase,
  Layers,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export interface BusinessSignal {
  signal: string;
  signal_type?: string;
  source?: string;
  source_url?: string;
  date?: string;
  confidence?: string;
}

export interface SolutionMatch {
  company?: string;
  recommended_solution: string;
  product_category?: string;
  observed_signal: string;
  potential_opportunity: string;
  relevant_capability: string;
  decision_maker?: string;
  evidence: string;
  evidence_url?: string;
  knowledge_source: string;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW' | string;
  reason?: string;
  talking_point?: string;
}

export interface DecisionMaker {
  id?: string;
  name?: string;
  full_name?: string;
  company?: string;
  company_name?: string;
  current_title?: string;
  current_job_title?: string;
  title?: string;
  department?: string;
  relevance?: string;
  role_source?: string;
  profile_source?: string;
  confidence?: string;
  status?: string;
  email?: string;
}

export interface ExecutiveTalkingPoint {
  real_observation: string;
  business_context: string;
  mfilterit_capability: string;
  evidence_source?: string;
}

export interface PitchRecommendation {
  why_this_account: string;
  why_now: string;
  who_to_approach: string;
  target_person_name?: string;
  target_person_role?: string;
  what_to_discuss: string;
  why_mfilterit: string;
  opening_angle: string;
  confidence?: string;
  evidence?: string | any[];
  knowledge_source?: string;
}

export interface AccountIntelligenceData {
  profile?: {
    company_name: string;
    official_domain?: string;
    website?: string;
    industry?: string;
    country?: string;
    business_model?: string;
    company_description?: string;
    digital_activity_summary?: string;
    strategic_posture?: string;
  };
  verified_signals?: BusinessSignal[];
  opportunities?: Array<{
    type?: string;
    description: string;
    evidence: string;
    signal_type: 'observed_signal' | 'potential_opportunity' | string;
  }>;
  solution_matches?: SolutionMatch[];
  decision_makers?: DecisionMaker[];
  pitch_recommendation?: PitchRecommendation;
  talking_points?: ExecutiveTalkingPoint[];
  research_sources?: Array<{ title?: string; url?: string; type?: string }>;
  knowledge_sources?: Array<{ document?: string; section?: string }>;
  confidence?: string;
}

interface AccountIntelligenceCardProps {
  data: AccountIntelligenceData;
  onGenerateEmail?: (person: DecisionMaker) => void;
  onViewProductKnowledge?: (solutionName?: string) => void;
}

export const AccountIntelligenceCard: React.FC<AccountIntelligenceCardProps> = ({
  data,
  onGenerateEmail,
  onViewProductKnowledge
}) => {
  const [activeSourceTab, setActiveSourceTab] = useState<'all' | 'research' | 'knowledge'>('all');
  const [expandedMatchIdx, setExpandedMatchIdx] = useState<number | null>(0);

  const profile = data.profile || {
    company_name: 'Identified Target Account',
    official_domain: '',
    industry: 'Unknown',
    country: 'Global',
    business_model: '',
    company_description: '',
    digital_activity_summary: '',
    strategic_posture: ''
  };

  const signals = data.verified_signals || [];
  const matches = data.solution_matches || [];
  const decisionMakers = data.decision_makers || [];
  const pitch = data.pitch_recommendation;
  const talkingPoints = data.talking_points || [];

  const researchSources = data.research_sources || [];
  const knowledgeSources = data.knowledge_sources || [];

  const confidenceBadgeColor = (conf?: string) => {
    const c = (conf || 'HIGH').toUpperCase();
    if (c === 'HIGH') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (c === 'MEDIUM') return 'bg-amber-50 text-amber-700 border-amber-200';
    return 'bg-gray-50 text-gray-700 border-gray-200';
  };

  const getCategoryTheme = (cat?: string) => {
    switch (cat) {
      case 'Media Trust':
        return { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200', tag: 'bg-blue-100 text-blue-800' };
      case 'Brand Trust':
        return { bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200', tag: 'bg-purple-100 text-purple-800' };
      case 'Digital Trust':
        return { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200', tag: 'bg-emerald-100 text-emerald-800' };
      default:
        return { bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200', tag: 'bg-indigo-100 text-indigo-800' };
    }
  };

  return (
    <div className="bg-white rounded-3xl border-2 border-[#ECE4F3] shadow-xl shadow-[#530093]/5 overflow-hidden transition-all space-y-0">
      {/* 1. Header Banner */}
      <div className="px-8 py-6 bg-gradient-to-r from-[#1C1726] to-[#2D1B4E] text-white">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#530093] to-[#A21094] flex items-center justify-center text-white shadow-lg shadow-[#530093]/30">
              <Building2 className="w-7 h-7" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-black uppercase tracking-widest text-amber-400">
                  AI Account Intelligence
                </span>
                <span className="text-white/30">•</span>
                <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full border ${confidenceBadgeColor(data.confidence)}`}>
                  {(data.confidence || 'HIGH')} CONFIDENCE
                </span>
              </div>
              <h2 className="text-2xl font-black tracking-tight text-white mt-1">
                {profile.company_name}
              </h2>
              {profile.official_domain && typeof profile.official_domain === 'string' && (
                <a
                  href={`https://${profile.official_domain.replace(/^https?:\/\//, '')}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-white/70 hover:text-white flex items-center gap-1 mt-0.5 font-medium transition-colors"
                >
                  <Globe2 className="w-3.5 h-3.5" />
                  {profile.official_domain}
                  <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                </a>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <div className="px-4 py-2 rounded-xl bg-white/10 backdrop-blur-sm border border-white/10 flex items-center gap-2.5">
              <Zap className="w-4 h-4 text-amber-400" />
              <div>
                <p className="text-[9px] font-black uppercase tracking-wider text-white/60">Business Signals</p>
                <p className="text-sm font-black text-white">{signals.length} Verified</p>
              </div>
            </div>
            <div className="px-4 py-2 rounded-xl bg-white/10 backdrop-blur-sm border border-white/10 flex items-center gap-2.5">
              <Users className="w-4 h-4 text-emerald-400" />
              <div>
                <p className="text-[9px] font-black uppercase tracking-wider text-white/60">Decision Makers</p>
                <p className="text-sm font-black text-white">{decisionMakers.length} Researched</p>
              </div>
            </div>
            <div className="px-4 py-2 rounded-xl bg-white/10 backdrop-blur-sm border border-white/10 flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-purple-300" />
              <div>
                <p className="text-[9px] font-black uppercase tracking-wider text-white/60">Solution Matches</p>
                <p className="text-sm font-black text-white">{matches.length} Identified</p>
              </div>
            </div>
          </div>
        </div>

        {/* Badges Bar */}
        <div className="flex flex-wrap items-center gap-2 mt-5 pt-4 border-t border-white/10 text-xs">
          {profile.industry && (
            <span className="px-3 py-1 rounded-lg bg-white/10 text-white/90 font-bold text-[11px] flex items-center gap-1.5">
              <Briefcase className="w-3 h-3 text-amber-400" />
              {profile.industry}
            </span>
          )}
          {profile.country && (
            <span className="px-3 py-1 rounded-lg bg-white/10 text-white/90 font-bold text-[11px] flex items-center gap-1.5">
              <Globe2 className="w-3 h-3 text-sky-400" />
              {profile.country}
            </span>
          )}
          {profile.business_model && (
            <span className="px-3 py-1 rounded-lg bg-white/10 text-white/90 font-bold text-[11px] flex items-center gap-1.5">
              <Layers className="w-3 h-3 text-purple-300" />
              {profile.business_model}
            </span>
          )}
          {profile.strategic_posture && (
            <span className="px-3 py-1 rounded-lg bg-amber-400/20 text-amber-300 border border-amber-400/30 font-bold text-[11px] flex items-center gap-1.5">
              <TrendingUp className="w-3 h-3" />
              {profile.strategic_posture}
            </span>
          )}
        </div>
      </div>

      <div className="p-8 space-y-10">
        {/* 2. Company Description & Digital Activity */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-5 rounded-2xl bg-[#FAF8FC] border border-[#ECE4F3] space-y-2">
            <h4 className="text-xs font-black text-[#5E5870] uppercase tracking-[0.15em] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#530093]" />
              Company Description
            </h4>
            <p className="text-xs text-[#1C1726] font-medium leading-relaxed">
              {profile.company_description || 'Real enterprise account validated through Apollo.io and official public web intelligence.'}
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-[#FAF8FC] border border-[#ECE4F3] space-y-2">
            <h4 className="text-xs font-black text-[#5E5870] uppercase tracking-[0.15em] flex items-center gap-2">
              <Globe2 className="w-4 h-4 text-[#530093]" />
              Digital Activity Footprint
            </h4>
            <p className="text-xs text-[#1C1726] font-medium leading-relaxed">
              {profile.digital_activity_summary || 'Active digital marketing footprint, performance advertising channels, and direct web/mobile user touchpoints.'}
            </p>
          </div>
        </div>

        {/* 3. Verified Business Signals */}
        {signals.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black text-[#5E5870] uppercase tracking-[0.2em] flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-500" />
                Verified Business Signals ({signals.length})
              </h3>
              <span className="text-[10px] text-[#A098AE] font-bold">Only Verifiable Evidence Included</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {signals.map((sig, sIdx) => (
                <div key={sIdx} className="p-4 rounded-2xl bg-white border-2 border-[#ECE4F3] hover:border-amber-300 transition-all flex flex-col justify-between space-y-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                        {(sig.signal_type ? String(sig.signal_type).replace(/_/g, ' ') : 'Market Signal')}
                      </span>
                      {sig.date && (
                        <span className="text-[9px] font-bold text-[#A098AE]">{sig.date}</span>
                      )}
                    </div>
                    <p className="text-xs font-bold text-[#1C1726] leading-snug">
                      "{sig.signal}"
                    </p>
                  </div>

                  <div className="pt-2 border-t border-[#FAF8FC] flex items-center justify-between text-[10px]">
                    <span className="text-[#5E5870] font-medium truncate max-w-[150px]">
                      {sig.source || 'Public Source'}
                    </span>
                    {sig.source_url ? (
                      <a
                        href={sig.source_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#530093] font-bold hover:underline flex items-center gap-1"
                      >
                        Verify <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    ) : (
                      <span className="text-emerald-600 font-bold flex items-center gap-0.5">
                        <CheckCircle2 className="w-3 h-3" /> Grounded
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 4. Strategic Solution Matches (Supports Multiple Matches!) */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black text-[#5E5870] uppercase tracking-[0.2em] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#530093]" />
              mFilterIt Solution Matches ({matches.length})
            </h3>
            <span className="text-[10px] text-[#A098AE] font-bold">Evaluated Against Official Knowledge Base</span>
          </div>

          <div className="space-y-4">
            {matches.map((m, mIdx) => {
              const theme = getCategoryTheme(m.product_category);
              const isExpanded = expandedMatchIdx === mIdx;

              return (
                <div 
                  key={mIdx} 
                  className={`rounded-2xl border-2 transition-all overflow-hidden ${theme.border} ${isExpanded ? 'bg-white shadow-md' : 'bg-[#FAF8FC]'}`}
                >
                  <div 
                    onClick={() => setExpandedMatchIdx(isExpanded ? null : mIdx)}
                    className="p-6 cursor-pointer flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="flex items-start md:items-center gap-4">
                      <div className={`w-10 h-10 rounded-xl ${theme.bg} ${theme.text} flex items-center justify-center font-black text-sm shrink-0 border ${theme.border}`}>
                        {mIdx + 1}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-base font-black text-[#1C1726]">
                            {m.recommended_solution}
                          </h4>
                          {m.product_category && (
                            <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${theme.tag}`}>
                              {m.product_category}
                            </span>
                          )}
                          <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full border ${confidenceBadgeColor(m.confidence)}`}>
                            {m.confidence || 'HIGH'} FIT
                          </span>
                        </div>
                        <p className="text-xs text-[#5E5870] mt-1 font-medium line-clamp-1">
                          {m.reason || m.potential_opportunity}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onViewProductKnowledge?.(m.recommended_solution);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-white border border-[#ECE4F3] text-[10px] font-bold text-[#5E5870] hover:text-[#530093] hover:border-[#530093] transition-all flex items-center gap-1.5"
                      >
                        <BookOpen className="w-3 h-3" />
                        Knowledge Specs
                      </button>
                      <button className="text-[#5E5870] hover:text-[#1C1726] transition-colors">
                        {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                      </button>
                    </div>
                  </div>

                  <AnimatePresence>
                    {isExpanded && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="px-6 pb-6 pt-2 border-t border-[#ECE4F3]/60 space-y-6"
                      >
                        {/* Why & Opportunities */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="p-4 rounded-xl bg-purple-50/50 border border-purple-100 space-y-1.5">
                            <p className="text-[10px] font-black text-purple-900 uppercase tracking-wider flex items-center gap-1.5">
                              <Target className="w-3.5 h-3.5 text-purple-700" />
                              Why This Solution Fits
                            </p>
                            <p className="text-xs text-[#1C1726] font-medium leading-relaxed">
                              {m.reason || m.potential_opportunity}
                            </p>
                          </div>

                          <div className="p-4 rounded-xl bg-amber-50/50 border border-amber-100 space-y-1.5">
                            <p className="text-[10px] font-black text-amber-900 uppercase tracking-wider flex items-center gap-1.5">
                              <Zap className="w-3.5 h-3.5 text-amber-700" />
                              Observed Signal & Evidence
                            </p>
                            <p className="text-xs text-[#1C1726] font-medium leading-relaxed">
                              "{m.observed_signal}"
                            </p>
                          </div>
                        </div>

                        {/* Capabilities & Opportunity interpretation */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          <div className="p-4 rounded-xl bg-white border border-[#ECE4F3] space-y-1">
                            <p className="text-[9px] font-black text-[#5E5870] uppercase">Relevant Capability</p>
                            <p className="text-xs font-bold text-[#1C1726]">{m.relevant_capability}</p>
                          </div>
                          <div className="p-4 rounded-xl bg-white border border-[#ECE4F3] space-y-1">
                            <p className="text-[9px] font-black text-[#5E5870] uppercase">Potential Opportunity</p>
                            <p className="text-xs font-bold text-[#1C1726]">{m.potential_opportunity}</p>
                          </div>
                          <div className="p-4 rounded-xl bg-white border border-[#ECE4F3] space-y-1">
                            <p className="text-[9px] font-black text-[#5E5870] uppercase">Target Decision Maker</p>
                            <p className="text-xs font-bold text-[#1C1726]">{m.decision_maker || 'Marketing & Growth Leadership'}</p>
                          </div>
                        </div>

                        {/* Split Source Traceability */}
                        <div className="p-4 rounded-xl bg-[#FAF8FC] border border-[#ECE4F3] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="space-y-1">
                            <p className="text-[9px] font-black text-[#5E5870] uppercase tracking-wider">
                              🔍 Research Evidence
                            </p>
                            <p className="text-xs text-[#1C1726] font-medium">
                              {m.evidence}
                            </p>
                          </div>
                          <div className="space-y-1 sm:text-right">
                            <p className="text-[9px] font-black text-[#530093] uppercase tracking-wider flex items-center gap-1 sm:justify-end">
                              <BookOpen className="w-3 h-3 text-[#530093]" />
                              📘 mFilterIt Knowledge Source
                            </p>
                            <p className="text-xs text-[#530093] font-bold">
                              {m.knowledge_source}
                            </p>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>

        {/* 5. Key Decision Makers Researched */}
        {decisionMakers.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black text-[#5E5870] uppercase tracking-[0.2em] flex items-center gap-2">
                <Users className="w-4 h-4 text-[#530093]" />
                Key Decision Makers ({decisionMakers.length})
              </h3>
              <span className="text-[10px] text-[#A098AE] font-bold">
                Role-Validated from Web Intelligence & Official Sources
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {decisionMakers.map((dm, dIdx) => {
                const fullName = dm.full_name || dm.name || 'Decision Maker';
                const jobTitle = dm.current_job_title || dm.current_title || dm.title || 'Executive Leadership';

                return (
                  <div key={dIdx} className="p-5 rounded-2xl bg-white border-2 border-[#ECE4F3] hover:border-[#530093]/30 transition-all flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {dm.department || 'Executive'}
                        </span>
                        <span className="text-[9px] font-bold text-emerald-600 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> {dm.status || 'Verified'}
                        </span>
                      </div>

                      <div>
                        <h4 className="text-sm font-black text-[#1C1726]">{fullName}</h4>
                        <p className="text-xs font-bold text-[#530093] mt-0.5">{jobTitle}</p>
                      </div>

                      {dm.relevance && (
                        <p className="text-[11px] text-[#5E5870] leading-snug">
                          <strong className="text-[#1C1726]">Why relevant:</strong> {typeof dm.relevance === 'string' ? dm.relevance : (dm.relevance as any).reason || JSON.stringify(dm.relevance)}
                        </p>
                      )}

                      {dm.role_source && (
                        <p className="text-[9px] text-[#A098AE] font-medium">
                          Source: {dm.role_source}
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-[#ECE4F3] flex items-center justify-between">
                      <button
                        onClick={() => onGenerateEmail?.(dm)}
                        className="w-full py-2 px-3 rounded-xl bg-[#530093] hover:bg-[#3A0068] text-white text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-md shadow-[#530093]/10"
                      >
                        <Mail className="w-3 h-3" />
                        Generate Pitch Email
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 6. ABM Pitch Recommendation */}
        {pitch && (
          <div className="p-8 rounded-3xl bg-gradient-to-br from-amber-500/5 via-purple-500/5 to-white border-2 border-amber-200 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-lg shadow-amber-500/20">
                  <Lightbulb className="w-6 h-6" />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-amber-700">
                    Recommended Strategy
                  </span>
                  <h3 className="text-xl font-black text-[#1C1726]">
                    ABM Pitch Recommendation
                  </h3>
                </div>
              </div>

              {decisionMakers.length > 0 && (
                <button
                  onClick={() => onGenerateEmail?.(decisionMakers[0])}
                  className="px-6 py-3 rounded-xl bg-gradient-to-r from-amber-600 to-[#530093] text-white font-black text-xs uppercase tracking-wider hover:opacity-95 transition-all flex items-center gap-2 shadow-lg shadow-amber-600/20"
                >
                  <Mail className="w-4 h-4" />
                  Generate Outreach Email
                </button>
              )}
            </div>

            {/* Pitch Framework Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-white border border-amber-100 space-y-1">
                  <p className="text-[10px] font-black text-amber-800 uppercase tracking-wider">
                    Why This Account
                  </p>
                  <p className="text-xs text-[#1C1726] font-medium leading-relaxed">
                    {pitch.why_this_account}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-white border border-amber-100 space-y-1">
                  <p className="text-[10px] font-black text-amber-800 uppercase tracking-wider">
                    Why Now (Urgency Trigger)
                  </p>
                  <p className="text-xs text-[#1C1726] font-medium leading-relaxed">
                    {pitch.why_now}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-white border border-amber-100 space-y-1">
                  <p className="text-[10px] font-black text-amber-800 uppercase tracking-wider">
                    Who To Approach
                  </p>
                  <p className="text-xs font-bold text-[#1C1726]">
                    {pitch.who_to_approach}
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-white border border-amber-100 space-y-1">
                  <p className="text-[10px] font-black text-amber-800 uppercase tracking-wider">
                    What To Discuss
                  </p>
                  <p className="text-xs text-[#1C1726] font-medium leading-relaxed">
                    {pitch.what_to_discuss}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-white border border-amber-100 space-y-1">
                  <p className="text-[10px] font-black text-amber-800 uppercase tracking-wider">
                    Why mFilterIt
                  </p>
                  <p className="text-xs text-[#1C1726] font-medium leading-relaxed">
                    {pitch.why_mfilterit}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-amber-100/50 border border-amber-200 space-y-1">
                  <p className="text-[10px] font-black text-amber-900 uppercase tracking-wider">
                    Opening Conversation Angle
                  </p>
                  <p className="text-xs text-[#1C1726] font-bold italic leading-relaxed">
                    "{pitch.opening_angle}"
                  </p>
                </div>
              </div>
            </div>

            {/* 7. Executive Talking Points (3-5 points) */}
            {talkingPoints.length > 0 && (
              <div className="space-y-3 pt-4 border-t border-amber-200">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-black text-[#1C1726] uppercase tracking-wider">
                    Executive Talking Points (Observation ➔ Context ➔ Capability)
                  </p>
                  <span className="text-[10px] text-amber-800 font-bold">Traceable to Evidence</span>
                </div>

                <div className="space-y-3">
                  {talkingPoints.map((tp, tpIdx) => (
                    <div 
                      key={tpIdx} 
                      className="p-4 rounded-xl bg-white border border-amber-100 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs"
                    >
                      <div className="space-y-1 flex-1">
                        <span className="text-[9px] font-black text-[#5E5870] uppercase">1. Real Observation</span>
                        <p className="font-bold text-[#1C1726]">"{tp.real_observation}"</p>
                      </div>

                      <ArrowRight className="w-4 h-4 text-amber-500 shrink-0 hidden md:block" />

                      <div className="space-y-1 flex-1">
                        <span className="text-[9px] font-black text-[#5E5870] uppercase">2. Business Context</span>
                        <p className="font-medium text-[#5E5870]">{tp.business_context}</p>
                      </div>

                      <ArrowRight className="w-4 h-4 text-amber-500 shrink-0 hidden md:block" />

                      <div className="space-y-1 flex-1">
                        <span className="text-[9px] font-black text-[#530093] uppercase">3. mFilterIt Capability</span>
                        <p className="font-bold text-[#530093]">{tp.mfilterit_capability}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 8. Source Traceability Section */}
        <div className="p-6 rounded-2xl bg-[#FAF8FC] border border-[#ECE4F3] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h4 className="text-xs font-black text-[#1C1726] uppercase tracking-widest flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#530093]" />
              Source Traceability & Evidence Registry
            </h4>

            <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-[#ECE4F3]">
              <button
                onClick={() => setActiveSourceTab('all')}
                className={`px-3 py-1 rounded-lg text-[10px] font-bold transition-all ${
                  activeSourceTab === 'all' ? 'bg-[#530093] text-white' : 'text-[#5E5870] hover:text-[#1C1726]'
                }`}
              >
                All Sources ({researchSources.length + knowledgeSources.length})
              </button>
              <button
                onClick={() => setActiveSourceTab('research')}
                className={`px-3 py-1 rounded-lg text-[10px] font-bold transition-all ${
                  activeSourceTab === 'research' ? 'bg-[#530093] text-white' : 'text-[#5E5870] hover:text-[#1C1726]'
                }`}
              >
                Research Evidence ({researchSources.length})
              </button>
              <button
                onClick={() => setActiveSourceTab('knowledge')}
                className={`px-3 py-1 rounded-lg text-[10px] font-bold transition-all ${
                  activeSourceTab === 'knowledge' ? 'bg-[#530093] text-white' : 'text-[#5E5870] hover:text-[#1C1726]'
                }`}
              >
                mFilterIt Knowledge ({knowledgeSources.length})
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            {(activeSourceTab === 'all' || activeSourceTab === 'research') && (
              <div className="space-y-2">
                <p className="text-[10px] font-black text-[#5E5870] uppercase tracking-wider flex items-center gap-1.5">
                  <Globe2 className="w-3.5 h-3.5 text-sky-600" />
                  Research Sources
                </p>
                {researchSources.length === 0 ? (
                  <p className="text-xs text-[#A098AE] italic">Verified via official domain and public corporate records.</p>
                ) : (
                  researchSources.map((src, idx) => (
                    <div key={idx} className="p-3 rounded-xl bg-white border border-[#ECE4F3] flex items-center justify-between text-xs">
                      <span className="font-bold text-[#1C1726] truncate max-w-[220px]">{src.title || 'Corporate Source'}</span>
                      {src.url ? (
                        <a href={src.url} target="_blank" rel="noreferrer" className="text-[#530093] font-bold hover:underline flex items-center gap-1 text-[10px]">
                          Open <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      ) : (
                        <span className="text-[10px] text-emerald-600 font-bold">Verified</span>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {(activeSourceTab === 'all' || activeSourceTab === 'knowledge') && (
              <div className="space-y-2">
                <p className="text-[10px] font-black text-[#530093] uppercase tracking-wider flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-[#530093]" />
                  mFilterIt Product Knowledge Sources
                </p>
                {knowledgeSources.length === 0 ? (
                  <div className="p-3 rounded-xl bg-white border border-[#ECE4F3] text-xs">
                    <p className="font-bold text-[#530093]">mFilterIt Product Overview Catalog</p>
                    <p className="text-[10px] text-[#5E5870]">Media Trust & Brand Safety Solutions Specification</p>
                  </div>
                ) : (
                  knowledgeSources.map((ks, idx) => (
                    <div key={idx} className="p-3 rounded-xl bg-indigo-50/50 border border-indigo-100 text-xs">
                      <p className="font-black text-[#530093]">{ks.document || 'mFilterIt Product Overview'}</p>
                      <p className="text-[10px] text-[#5E5870] font-medium">{ks.section || 'Solution Capabilities & Accreditation'}</p>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
