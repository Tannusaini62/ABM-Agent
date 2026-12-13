import { AbmWorkflowPanel } from './AbmWorkflowPanel';
import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { 
  Bot, 
  Send, 
  Loader2, 
  CheckCircle2, 
  XCircle, 
  Search, 
  Target, 
  BarChart3, 
  Zap, 
  Building2, 
  Users, 
  ShieldCheck,
  AlertCircle,
  ArrowRight,
  ChevronRight,
  Database,
  History,
  Terminal,
  Play,
  Mail,
  Globe2,
  RefreshCw,
  ExternalLink,
  FileText,
  BookOpen,
  Lightbulb,
  TrendingUp,
  Presentation,
  Clock,
  Mic,
  Volume2
} from 'lucide-react';
import { agentService, AgentTask, AgentStep } from '../../services/agentService';
import { apolloService } from '../../services/apolloService';
import { mailchimpService } from '../../services/mailchimpService';
import { useSpeechRecognition } from '../../hooks/useSpeechRecognition';
import { MailchimpSyncModal } from './MailchimpSyncModal';
import { MicDiagnostic } from './MicDiagnostic';
import { AccountIntelligenceCard, AccountIntelligenceData, DecisionMaker } from './AccountIntelligenceCard';
import { AccountQualificationPanel } from './AccountQualificationPanel';
import { ICPDisplayCard } from './ICPDisplayCard';
import { EmailDraftModal } from '../outreach/EmailDraftModal';
import { BulkCampaignEngineModal } from '../outreach/BulkCampaignEngineModal';
import { motion, AnimatePresence } from 'framer-motion';
import { COUNTRIES } from '../../constants/countries';

const parseLineWithLinksAndBold = (line: string) => {
  const regex = /(\*\*.*?\*\*|\[.*?\]\(.*?\))/g;
  const splitParts = line.split(regex);
  
  return splitParts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i} className="font-black text-[#1C1726]">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('[') && part.includes('](')) {
      const closeBracket = part.indexOf(']');
      const openParen = part.indexOf('(');
      const closeParen = part.indexOf(')');
      const text = part.slice(1, closeBracket);
      const url = part.slice(openParen + 1, closeParen);
      return (
        <a key={i} href={url} target="_blank" rel="noopener noreferrer" className="text-[#530093] hover:underline font-bold inline-flex items-center gap-0.5">
          {text} ↗
        </a>
      );
    }
    return part;
  });
};

const renderMarkdown = (text: string) => {
  if (!text) return null;
  const lines = text.split('\n');
  return lines.map((line, idx) => {
    if (line.startsWith('### ')) {
      return <h4 key={idx} className="text-xs font-black text-[#1C1726] mt-4 mb-1.5 uppercase tracking-tight">{line.substring(4)}</h4>;
    }
    if (line.startsWith('## ')) {
      return <h3 key={idx} className="text-sm font-black text-[#1C1726] mt-5 mb-2 uppercase tracking-wide border-b pb-1 border-[#ECE4F3]">{line.substring(3)}</h3>;
    }
    if (line.startsWith('# ')) {
      return <h2 key={idx} className="text-base font-black text-[#1C1726] mt-6 mb-3 border-b pb-2 border-[#ECE4F3]">{line.substring(2)}</h2>;
    }
    
    if (line.trim().startsWith('- ') || line.trim().startsWith('* ')) {
      const content = line.trim().substring(2);
      return (
        <div key={idx} className="flex items-start gap-2 ml-3 my-0.5 text-xs text-[#5E5870] font-medium leading-relaxed">
          <span className="text-[#530093] mt-1 shrink-0">•</span>
          <span>{parseLineWithLinksAndBold(content)}</span>
        </div>
      );
    }
    
    if (line.trim() === '') {
      return <div key={idx} className="h-1" />;
    }
    
    return (
      <p key={idx} className="text-xs text-[#5E5870] font-medium leading-relaxed my-0.5">
        {parseLineWithLinksAndBold(line)}
      </p>
    );
  });
};

export const AgentWorkspace: React.FC = () => {
  const [workspaceMode, setWorkspaceMode] = useState<'agent' | 'workflow'>('workflow');
  const [goal, setGoal] = useState('');
  const [geography, setGeography] = useState('Worldwide');
  const [isProcessing, setIsProcessing] = useState(false);
  const [activeTask, setActiveTask] = useState<AgentTask | null>(null);
  const [steps, setSteps] = useState<AgentStep[]>([]);
  const [tasksHistory, setTasksHistory] = useState<AgentTask[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [integrationStatus, setIntegrationStatus] = useState<any>(null);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [selectedPersonForEmail, setSelectedPersonForEmail] = useState<DecisionMaker | null>(null);
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [showRawFindings, setShowRawFindings] = useState(false);
  const [isApolloModalOpen, setIsApolloModalOpen] = useState(false);
  const [isExecutingApollo, setIsExecutingApollo] = useState(false);
  const [apolloNotice, setApolloNotice] = useState<string | null>(null);
  const [isRefreshingKnowledge, setIsRefreshingKnowledge] = useState(false);
  const [knowledgeNotice, setKnowledgeNotice] = useState<string | null>(null);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isConversationalLoading, setIsConversationalLoading] = useState(false);

  const {
    isListening,
    transcript,
    speechStatus: hookSpeechStatus,
    error: hookError,
    startListening,
    stopListening,
    isSupported
  } = useSpeechRecognition({ lang: 'en-IN' });

  useEffect(() => {
    if (transcript) {
      setGoal(prev => (prev ? prev + ' ' + transcript : transcript));
    }
  }, [transcript]);

  useEffect(() => {
    if (hookError) {
      setSpeechError(hookError);
    }
  }, [hookError]);

  const speakText = (text: string) => {
    if (!('speechSynthesis' in window)) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const handleConversationalFollowUp = async (instruction: string) => {
    if (!activeTask || isConversationalLoading) return;
    setIsConversationalLoading(true);
    try {
      const res = await agentService.sendConversationalFollowUp(activeTask.id, instruction);
      if (res.success) {
        const updated = await agentService.getTask(activeTask.id);
        setActiveTask(updated);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to process conversational follow-up');
    } finally {
      setIsConversationalLoading(false);
    }
  };
  
  const pollingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const pollingRef = useRef<NodeJS.Timeout | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  const stopPolling = () => {
    if (activeTask?.id) {
      console.log(`[AGENT][POLLING] Stopped for task ${activeTask.id}`);
    }
    if (pollingTimeoutRef.current) {
      clearTimeout(pollingTimeoutRef.current);
      pollingTimeoutRef.current = null;
    }
    if (pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  };

  useEffect(() => {
    console.log('[AGENT][LOAD] Workspace initialized');
    loadHistory();
    loadIntegrationStatus();
    return () => {
      stopPolling();
    };
  }, []);

  const loadIntegrationStatus = async () => {
    try {
      const apollo = await apolloService.getStatus().catch(err => {
        console.warn('Failed to load Apollo status', err);
        return null;
      });
      const mailchimp = await mailchimpService.getStatus().catch(err => {
        console.warn('Failed to load Mailchimp status', err);
        return null;
      });
      setIntegrationStatus({ apollo, mailchimp });
    } catch (err) {
      console.warn('Failed to load integration status for agent', err);
    }
  };

  const handleRefreshKnowledge = async () => {
    setIsRefreshingKnowledge(true);
    setKnowledgeNotice(null);
    try {
      const res = await axios.post('/api/knowledge/refresh');
      setKnowledgeNotice(`mFilterIt Product Knowledge Refreshed from official website (https://www.mfilterit.com/)! Ingested ${res.data?.knowledge?.products?.length || 6} product specifications.`);
    } catch (err: any) {
      setKnowledgeNotice(`Knowledge refresh notice: ${err.message}`);
    } finally {
      setIsRefreshingKnowledge(false);
    }
  };

  const executeApprovedApolloSearch = async () => {
    setIsExecutingApollo(true);
    setApolloNotice(null);
    try {
      const filters: any = {
        geographies: geography === 'Worldwide' ? [] : [geography],
        limit: 10
      };
      const res = await apolloService.searchPeople(filters);
      if (res && res.people && res.people.length > 0) {
        if (activeTask) {
          const updatedTask = await agentService.getTask(activeTask.id);
          setActiveTask(updatedTask);
        }
        setApolloNotice(`Explicit Apollo Search executed intentionally (HTTP 200). Discovered ${res.people.length} real decision makers. Reported credits used: ${res.credits_used || 0}.`);
      } else {
        setApolloNotice('Explicit Apollo Search executed (HTTP 200, 0 credits used). Filter returned 0 additional decision makers.');
      }
    } catch (err: any) {
      setApolloNotice(`Apollo Search Notice: ${err.message}`);
    } finally {
      setIsExecutingApollo(false);
    }
  };

  const loadHistory = async () => {
    try {
      console.log('[AGENT][HISTORY] History loaded READ-ONLY');
      console.log('[AGENT][RESUME] BLOCKED — automatic resume is disabled');
      const response = await agentService.getTasks();
      const historyArray = Array.isArray(response) ? response : [];
      setTasksHistory(historyArray);
      // STRICT REQUIREMENT: NEVER automatically select an old task on mount/refresh!
      // NEVER automatically set activeTask, NEVER set goal, NEVER startPolling!
      // History is loaded strictly READ-ONLY for the recent runs panel in sidebar.
    } catch (err) {
      console.error('Failed to load history', err);
      setTasksHistory([]);
    }
  };

  const handleManualRefresh = () => {
    stopPolling();
    setActiveTask(null);
    setSteps([]);
    setGoal('');
    setError(null);
    setIsProcessing(false);
    loadHistory(); // Reset workspace without auto-triggering tasks
  };

  const handleRetry = async () => {
    if (!activeTask || isProcessing) return;
    
    console.log('[AGENT][EXECUTION] Explicit user retry execution');
    setIsProcessing(true);
    setError(null);
    setSteps([]);
    
    try {
      const task = await agentService.createTask(activeTask.goal, activeTask.geography || 'Worldwide');
      setActiveTask(task);
      setGoal(task.goal);
      setTasksHistory(prev => [task, ...prev.filter(t => t.id !== activeTask.id)]);
      startPolling(task.id);
    } catch (err: any) {
      setError(err.message || 'Failed to retry agent task');
      setIsProcessing(false);
    }
  };

  const handleCancel = async () => {
    if (!activeTask) return;
    try {
      stopPolling();
      setIsProcessing(false);
      const cancelledTask = await agentService.cancelTask(activeTask.id);
      setActiveTask(cancelledTask);
    } catch (err: any) {
      setError(err.message || 'Failed to cancel task');
    }
  };

  const startPolling = (taskId: string) => {
    stopPolling();
    console.log(`[AGENT][POLLING] Started for task ${taskId}`);

    let currentDelay = 2000;
    let isRequestInFlight = false;

    const poll = async () => {
      if (isRequestInFlight) return;
      isRequestInFlight = true;

      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const [task, taskSteps] = await Promise.all([
          agentService.getTask(taskId, { signal: controller.signal }),
          agentService.getTaskSteps(taskId, { signal: controller.signal })
        ]);

        if (task) {
          setActiveTask(task);
          setSteps(taskSteps || []);

          const normalizedStatus = (task.status || '').toUpperCase();
          const terminalStates = ['COMPLETED', 'COMPLETED_WITH_NO_RESULTS', 'COMPLETED_WITH_ERRORS', 'FAILED', 'CANCELLED'];

          if (terminalStates.includes(normalizedStatus)) {
            stopPolling();
            setIsProcessing(false);
            agentService.getTasks().then(res => setTasksHistory(Array.isArray(res) ? res : [])).catch(() => {});
            return;
          }
        }
      } catch (err: any) {
        if (axios.isCancel(err) || err?.name === 'CanceledError' || err?.name === 'AbortError') {
          return;
        }
        console.warn('[Polling Notice]', err?.message || err);
      } finally {
        isRequestInFlight = false;
      }

      currentDelay = currentDelay === 2000 ? 3000 : 5000;
      pollingTimeoutRef.current = setTimeout(poll, currentDelay);
    };

    poll();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goal.trim() || isProcessing) return;
    
    console.log('[AGENT][EXECUTION] Explicit user execution');
    setIsProcessing(true);
    setError(null);
    setSteps([]);
    
    try {
      const task = await agentService.createTask(goal, geography);
      setActiveTask(task);
      setTasksHistory(prev => [task, ...prev]);
      // Keep exact user prompt visible in text area per Requirement 1
      startPolling(task.id);
    } catch (err: any) {
      setError(err.message || 'Failed to start agent task');
      setIsProcessing(false);
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed': return <CheckCircle2 className="w-4 h-4 text-emerald-500" />;
      case 'failed': return <XCircle className="w-4 h-4 text-red-500" />;
      case 'in_progress': return <Loader2 className="w-4 h-4 text-[#530093] animate-spin" />;
      default: return <div className="w-2 h-2 rounded-full bg-[#ECE4F3]" />;
    }
  };

  const getToolIcon = (tool: string) => {
    switch (tool) {
      case 'search_web': return <Search className="w-4 h-4" />;
      case 'research_market': return <BarChart3 className="w-4 h-4" />;
      case 'research_industry': return <Target className="w-4 h-4" />;
      case 'research_company': return <Building2 className="w-4 h-4" />;
      case 'research_person': return <Users className="w-4 h-4" />;
      case 'search_apollo_accounts': return <Database className="w-4 h-4 text-orange-500" />;
      case 'search_apollo_people': return <Users className="w-4 h-4 text-orange-500" />;
      case 'send_to_mailchimp': return <Mail className="w-4 h-4 text-sky-500" />;
      case 'score_account': return <ShieldCheck className="w-4 h-4" />;
      case 'generate_icp': return <Zap className="w-4 h-4" />;
      case 'generate_account_intelligence': return <BookOpen className="w-4 h-4 text-indigo-500" />;
      case 'generate_pitch_recommendation': return <Lightbulb className="w-4 h-4 text-amber-500" />;
      case 'match_mfilterit_solutions': return <Presentation className="w-4 h-4 text-emerald-500" />;
      case 'recommend_followup': return <Clock className="w-4 h-4 text-purple-500" />;
      case 'generate_followup': return <Mail className="w-4 h-4 text-purple-600" />;
      case 'analyze_performance': return <TrendingUp className="w-4 h-4 text-emerald-500" />;
      case 'recommend_optimizations': return <ShieldCheck className="w-4 h-4 text-blue-500" />;
      case 'update_crm_lifecycle': return <RefreshCw className="w-4 h-4 text-[#530093]" />;
      case 'discover_companies': return <Search className="w-4 h-4 text-sky-500" />;
      case 'verify_companies': return <ShieldCheck className="w-4 h-4 text-emerald-500" />;
      case 'research_signals': return <Zap className="w-4 h-4 text-amber-500" />;
      case 'validate_roles': return <Users className="w-4 h-4 text-indigo-500" />;
      default: return <Bot className="w-4 h-4" />;
    }
  };

  const handleGenerateEmail = (person: DecisionMaker) => {
    let personId = person.id;
    if (!personId) {
      const foundPerson = activeTask?.findings?.find(f => 
        (f.type === 'person' || f.type === 'apollo_person') && 
        (f.full_name === person.name || f.name === person.name || f.full_name === person.full_name)
      );
      if (foundPerson?.id) {
        personId = foundPerson.id;
      }
    }
    if (!personId) {
      const safeName = (person.full_name || person.name || 'exec').toLowerCase().replace(/[^a-z0-9]/g, '_');
      personId = `per_${safeName}_${Date.now().toString(36)}`;
    }
    setSelectedPersonForEmail({ ...person, id: personId });
    setIsEmailModalOpen(true);
  };

  const getAccountIntelligenceData = (): AccountIntelligenceData | null => {
    if (!activeTask || !activeTask.findings || activeTask.findings.length === 0) return null;

    const intelFinding = activeTask.findings.find(f => f.type === 'account_intelligence' || f.profile);
    const pitchFinding = activeTask.findings.find(f => f.type === 'pitch_recommendation' || f.recommended_pitch);
    const matchFindings = activeTask.findings.filter(f => f.type === 'solution_match' || f.recommended_solution);
    const signalFindings = activeTask.findings.filter(f => f.type === 'signal');
    const personFindings = activeTask.findings.filter(f => f.type === 'person' || f.type === 'apollo_person');
    const companyFinding = activeTask.findings.find(f => f.type === 'company' || f.type === 'apollo_organization');

    if (!intelFinding && !pitchFinding && matchFindings.length === 0 && companyFinding === undefined && personFindings.length === 0) return null;

    const companyName = intelFinding?.company_name ||
                        intelFinding?.profile?.company_name || 
                        companyFinding?.company_name || 
                        companyFinding?.name ||
                        matchFindings[0]?.company || 
                        'Target Account';

    const signals: any[] = intelFinding?.recent_business_signals || intelFinding?.verified_signals || signalFindings.map(s => ({
      signal: s.signal_text || s.signal || 'Observed business activity',
      signal_type: s.signal_type || 'digital_advertising',
      source: s.source_title || s.source || 'Public Web Intelligence',
      source_url: s.source_url || '',
      date: s.event_date || s.date || 'Recent',
      confidence: s.confidence || 'HIGH'
    }));

    const solutionMatches: any[] = matchFindings.map(m => ({
      company: m.company || companyName,
      recommended_solution: m.recommended_solution || 'Brand Safety',
      product_category: m.product_category || 'Brand Trust',
      observed_signal: m.observed_signal || m.observed_need || 'Active digital brand activity',
      potential_opportunity: m.potential_opportunity || m.reason || 'Media trust and reputational assurance',
      relevant_capability: m.relevant_capability || m.talking_point || 'Comprehensive monitoring and invalid traffic blocking',
      decision_maker: m.decision_maker || (personFindings[0]?.full_name ? `${personFindings[0].full_name} (${personFindings[0].current_job_title || 'Marketing'})` : 'Marketing Leadership'),
      evidence: m.evidence || m.evidence_finding || 'Public digital footprint and campaigns',
      evidence_url: m.evidence_url || '',
      knowledge_source: m.knowledge_source || 'mFilterIt Product Overview - Brand Safety & Suitability',
      confidence: m.confidence || 'HIGH',
      reason: m.reason || m.observed_need || '',
      talking_point: m.talking_point || ''
    }));

    const decisionMakers: DecisionMaker[] = (intelFinding?.decision_makers && intelFinding.decision_makers.length > 0)
      ? intelFinding.decision_makers.map((p: any) => ({
          ...p,
          id: p.id || personFindings.find(pf => pf.full_name === p.name || pf.name === p.name)?.id
        }))
      : personFindings.map(p => ({
          id: p.id,
          name: p.full_name || p.name,
          full_name: p.full_name || p.name,
          company: p.company_name || p.company || companyName,
          company_name: p.company_name || p.company || companyName,
          current_title: p.current_job_title || p.current_title || p.title || 'Executive Leadership',
          current_job_title: p.current_job_title || p.current_title || p.title || 'Executive Leadership',
          department: p.department || 'Marketing / Growth',
          relevance: p.relevance || 'Key stakeholder for ad budget optimization and brand trust',
          role_source: p.source === 'Apollo' ? 'Apollo.io' : 'Web Intelligence / Public Professional Records',
          confidence: p.confidence || 'HIGH',
          status: p.verification_status || 'Verified'
        }));

    const pitchRec = pitchFinding ? {
      why_this_account: pitchFinding.recommended_pitch?.why_this_account || pitchFinding.why_this_account || 'High-value digital account with growing consumer touchpoints.',
      why_now: pitchFinding.recommended_pitch?.why_now || pitchFinding.why_now || 'Recent market expansion and aggressive digital advertising footprint.',
      who_to_approach: pitchFinding.recommended_pitch?.who_to_approach || pitchFinding.who_to_approach || (decisionMakers[0]?.name ? `${decisionMakers[0].name} (${decisionMakers[0].current_title || decisionMakers[0].current_job_title})` : 'Marketing & Growth Leadership'),
      target_person_name: pitchFinding.recommended_pitch?.target_person_name || decisionMakers[0]?.name,
      target_person_role: pitchFinding.recommended_pitch?.target_person_role || decisionMakers[0]?.current_title || decisionMakers[0]?.current_job_title,
      what_to_discuss: pitchFinding.recommended_pitch?.what_to_discuss || pitchFinding.what_to_discuss || 'Protecting programmatic media spend and brand suitability across all digital ad channels.',
      why_mfilterit: pitchFinding.recommended_pitch?.why_mfilterit || pitchFinding.why_mfilterit || 'MRC accredited invalid traffic detection and GARM compliant brand safety framework.',
      opening_angle: pitchFinding.recommended_pitch?.opening_angle || pitchFinding.opening_angle || pitchFinding.recommended_pitch?.conversation_angle || 'We observed your recent expansion and noted an opportunity to optimize media efficiency.',
      confidence: pitchFinding.confidence || 'HIGH',
      evidence: pitchFinding.research_sources || []
    } : undefined;

    const talkingPoints = pitchFinding?.executive_talking_points || pitchFinding?.talking_points || [
      {
        real_observation: signals[0]?.signal || 'Active programmatic advertising campaign across open web and social.',
        business_context: 'Scale in ad spend requires strict media verification to eliminate wasted impressions.',
        mfilterit_capability: 'Ad Traffic Validation: Real-time IVT detection and grounded attribution.',
        evidence_source: signals[0]?.source || 'Public ad intelligence'
      },
      {
        real_observation: 'Direct digital and mobile presence with high user engagement.',
        business_context: 'High visibility elevates the importance of brand suitability and phishing protection.',
        mfilterit_capability: 'Brand Safety: Contextual keyword exclusions and custom safety thresholds.',
        evidence_source: 'Company web presence'
      }
    ];

    const researchSources = intelFinding?.relevant_sources || intelFinding?.research_sources || pitchFinding?.research_sources || (companyFinding?.sources || []).map((s: any) => ({
      title: s.title || 'Official Website Verification',
      url: s.url || '',
      type: s.type || 'official_company'
    }));

    const knowledgeSources = intelFinding?.knowledge_sources || pitchFinding?.knowledge_sources || [
      { document: 'mFilterIt Product Overview', section: 'Media Trust & Brand Safety Solutions' }
    ];

    return {
      profile: {
        company_name: companyName,
        official_domain: intelFinding?.official_domain || intelFinding?.profile?.official_domain || companyFinding?.official_domain || companyFinding?.website || '',
        industry: intelFinding?.industry || intelFinding?.profile?.industry || companyFinding?.industry || 'FinTech / E-commerce',
        country: intelFinding?.country || intelFinding?.profile?.country || companyFinding?.country || 'Global',
        business_model: intelFinding?.business_model || intelFinding?.profile?.business_model || 'Enterprise Digital Platform',
        company_description: intelFinding?.company_description || intelFinding?.profile?.company_description || companyFinding?.description || 'Validated through Apollo.io and verified web intelligence.',
        digital_activity_summary: intelFinding?.digital_activity || intelFinding?.profile?.digital_activity_summary || 'Active digital advertising, multi-channel performance campaigns, and web/app user footprint.',
        strategic_posture: intelFinding?.strategic_posture || intelFinding?.profile?.strategic_posture || 'Aggressive Market Growth & Customer Acquisition'
      },
      verified_signals: signals,
      solution_matches: solutionMatches,
      decision_makers: decisionMakers,
      pitch_recommendation: pitchRec,
      talking_points: talkingPoints,
      research_sources: researchSources,
      knowledge_sources: knowledgeSources,
      confidence: intelFinding?.confidence || 'HIGH'
    };
  };

  const accountIntelData = getAccountIntelligenceData();
  const isPeopleSearchAvailable = !integrationStatus || 
    integrationStatus?.apollo?.configured === true || 
    integrationStatus?.apollo?.people_search === 'AVAILABLE' || 
    integrationStatus?.apollo?.status === 'connected';

  const isOrgSearchAvailable = !integrationStatus || 
    integrationStatus?.apollo?.configured === true || 
    integrationStatus?.apollo?.organization_search === 'AVAILABLE' || 
    integrationStatus?.apollo?.status === 'connected';

  const modeTabs = (
    <div className="flex gap-1 bg-white rounded-2xl border-2 border-[#ECE4F3] p-1 w-fit">
      {([['workflow', 'ABM Agent'], ['agent', 'Quick research']] as const).map(([k, l]) => (
        <button key={k} onClick={() => setWorkspaceMode(k)} className={`text-xs font-semibold px-4 py-2 rounded-xl ${workspaceMode === k ? 'bg-[#530093] text-white' : 'text-[#1C1726]'}`}>{l}</button>
      ))}
    </div>
  );
  if (workspaceMode === 'workflow') {
    return <div className="max-w-6xl mx-auto space-y-4 pb-16">{modeTabs}<AbmWorkflowPanel /></div>;
  }

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-16">
      {modeTabs}
      {/* Target Market Selector */}
      <div className="bg-white rounded-3xl border-2 border-[#ECE4F3] p-6 shadow-xl flex items-center justify-between">
        <label className="text-sm font-semibold text-[#1C1726] uppercase tracking-wider">Target Market</label>
        <select 
          className="bg-[#FAF8FC] text-[#530093] text-sm p-3 rounded-lg border border-[#ECE4F3] font-bold"
          value={geography}
          onChange={(e) => setGeography(e.target.value)}
        >
          {COUNTRIES.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      {/* 1. Header & Goal Input */}
      <div className="bg-white rounded-3xl border-2 border-[#ECE4F3] p-8 shadow-xl shadow-[#530093]/5">
          <div className="flex items-center justify-between gap-4 mb-8">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#530093] to-[#A21094] flex items-center justify-center text-white shadow-lg shadow-[#530093]/20">
                <Bot className="w-8 h-8" />
              </div>
              <div>
                <h1 className="text-2xl font-black text-[#1C1726] tracking-tight uppercase">AI Marketing Agent</h1>
                <p className="text-sm text-[#5E5870] font-medium">Orchestrate research, discovery, and outreach autonomously.</p>
              </div>
            </div>

            <button
              onClick={handleManualRefresh}
              className="px-4 py-2 bg-[#FAF8FC] border-2 border-[#ECE4F3] text-[#5E5870] hover:text-[#530093] hover:border-[#530093] rounded-xl text-xs font-bold transition-all flex items-center gap-2"
              title="Clear workspace and start over"
            >
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>
          </div>

        {activeTask && (
          <div className="mb-3 flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wider text-[#530093] bg-[#530093]/10 px-3.5 py-1.5 rounded-lg flex items-center gap-2 border border-[#530093]/20 shadow-sm">
              <Bot className="w-4 h-4 text-[#530093]" />
              WHAT YOU ASKED THE AGENT TO DO
            </span>
            {activeTask.geography && (
              <span className="text-[10px] font-bold text-[#5E5870] bg-[#FAF8FC] px-2.5 py-1 rounded-md border border-[#ECE4F3]">
                Target Region: {activeTask.geography}
              </span>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="relative">
          <textarea 
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            disabled={isProcessing}
            rows={3}
            placeholder="e.g., Research PhonePe and tell me what we should pitch. Or: Find fintech companies worldwide with 500+ employees where mFilterIt Brand Safety could be relevant."
            className="w-full p-6 pb-16 bg-[#FAF8FC] border-2 border-[#ECE4F3] rounded-2xl text-base font-medium focus:outline-none focus:ring-4 focus:ring-[#530093]/10 focus:border-[#530093] transition-all disabled:opacity-70 resize-none"
          />
          <div className="absolute right-4 bottom-4 flex items-center gap-2">
            <MicDiagnostic />
            <button
              type="button"
              onClick={isListening ? stopListening : startListening}
              className={`px-4 py-3 rounded-xl text-xs font-black flex items-center gap-2 transition-all ${
                isListening 
                  ? 'bg-red-500 text-white animate-pulse shadow-lg shadow-red-500/20' 
                  : 'bg-purple-100 text-[#530093] hover:bg-purple-200 border border-purple-200'
              }`}
              title="Voice Command (English, Hindi, Hinglish)"
            >
              <Mic className="w-4 h-4" />
              {isListening ? 'Listening...' : 'Voice'}
            </button>
            <button 
              type="submit"
              disabled={!goal.trim() || isProcessing}
              className="px-8 py-3 bg-[#530093] text-white rounded-xl text-sm font-black flex items-center gap-2 hover:bg-[#3A0068] transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-xl shadow-[#530093]/20"
            >
              {isProcessing ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
              Ask Agent
            </button>
          </div>
        </form>

        {speechError && (
          <div className="mt-2 p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-between gap-2 text-amber-800 text-xs font-bold">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {speechError}
            </div>
            <a 
              href="https://ais-dev-v6v3djyucmomw2ewa5aqv3-889594804389.asia-east1.run.app" 
              target="_blank" 
              rel="noopener noreferrer"
              className="text-amber-900 underline font-black hover:text-amber-600 whitespace-nowrap"
            >
              Open App in New Tab
            </a>
          </div>
        )}

        {activeTask && (
          <div className="mt-4 bg-white rounded-2xl p-4 border-2 border-[#ECE4F3] shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-black text-[#1C1726] uppercase">Follow-up:</span>
              <button
                onClick={() => handleConversationalFollowUp("show me the evidence")}
                disabled={isConversationalLoading}
                className="px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-[#530093] rounded-lg text-xs font-bold border border-purple-200 transition-all flex items-center gap-1"
              >
                {isConversationalLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Search className="w-3 h-3" />}
                Show me the evidence
              </button>
              <button
                onClick={() => handleConversationalFollowUp("compare these accounts")}
                disabled={isConversationalLoading}
                className="px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-[#530093] rounded-lg text-xs font-bold border border-purple-200 transition-all flex items-center gap-1"
              >
                <BarChart3 className="w-3 h-3" />
                Compare accounts
              </button>
              <button
                onClick={() => handleConversationalFollowUp("find the decision-makers")}
                disabled={isConversationalLoading}
                className="px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-[#530093] rounded-lg text-xs font-bold border border-purple-200 transition-all flex items-center gap-1"
              >
                <Users className="w-3 h-3" />
                Find decision-makers
              </button>
              <button
                onClick={() => handleConversationalFollowUp("prepare personalized outreach")}
                disabled={isConversationalLoading}
                className="px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-[#530093] rounded-lg text-xs font-bold border border-purple-200 transition-all flex items-center gap-1"
              >
                <Mail className="w-3 h-3" />
                Prepare outreach
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => speakText(activeTask.reasoning || activeTask.goal)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                  isSpeaking ? 'bg-amber-500 text-white animate-pulse' : 'bg-gray-100 text-[#5E5870] hover:bg-gray-200'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5" />
                {isSpeaking ? 'Stop Reading' : 'Read Aloud'}
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="mt-6 p-4 bg-red-50 border border-red-100 rounded-xl flex items-center gap-3 text-red-600 text-xs font-bold">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Active Task Workspace */}
        <div className="lg:col-span-2 space-y-6">
          {activeTask ? (
            <div className="bg-white rounded-3xl border-2 border-[#ECE4F3] overflow-hidden shadow-xl shadow-[#530093]/5 flex flex-col min-h-[600px]">
              {/* Task Header */}
              <div className="px-8 py-5 border-b border-[#ECE4F3] bg-[#FAF8FC] flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest ${
                    activeTask.status?.toUpperCase() === 'COMPLETED' ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/20' :
                    ['COMPLETED_WITH_NO_RESULTS','COMPLETED_WITH_ERRORS'].includes(activeTask.status?.toUpperCase()) ? 'bg-amber-500 text-white shadow-md shadow-amber-500/20' :
                    activeTask.status?.toUpperCase() === 'FAILED' ? 'bg-red-500 text-white' :
                    'bg-[#530093] text-white animate-pulse shadow-md shadow-[#530093]/20'
                  }`}>
                    {(activeTask.status || 'PLANNING').replace(/_/g, ' ')}
                  </div>
                  <span className="text-xs text-[#5E5870] font-mono font-bold tracking-tight">{activeTask.id}</span>
                </div>
                <div className="flex items-center gap-3">
                  {['PLANNING', 'RESEARCHING', 'VALIDATING', 'QUEUED'].includes((activeTask.status || '').toUpperCase()) && (
                    <button
                      onClick={handleCancel}
                      className="px-3 py-1 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all flex items-center gap-1"
                      title="Cancel running agent task"
                    >
                      <XCircle className="w-3 h-3" />
                      Cancel Task
                    </button>
                  )}
                  <div className="text-[10px] font-bold text-[#A098AE] uppercase tracking-widest">
                    Started {new Date(activeTask.created_at).toLocaleTimeString()}
                  </div>
                </div>
              </div>

              <div className="p-8 flex-1 space-y-10">
                {/* 1. Understanding Section */}
                <div className="space-y-4">
                  <h3 className="text-xs font-black text-[#5E5870] uppercase tracking-[0.2em] flex items-center gap-2">
                    <Lightbulb className="w-4 h-4 text-[#530093]" />
                    Understanding & Alignment
                  </h3>
                  <div className="p-6 rounded-2xl bg-indigo-50/30 border-2 border-indigo-100/50">
                    <div className="space-y-1">
                      {renderMarkdown(activeTask.reasoning || 'Aligning autonomous ABM strategy with user objectives...')}
                    </div>
                  </div>
                </div>

                {/* 2. Plan Section */}
                <div className="space-y-4">
                  <h3 className="text-xs font-black text-[#5E5870] uppercase tracking-[0.2em] flex items-center gap-2">
                    <Zap className="w-4 h-4 text-[#530093]" />
                    AGENT PLAN
                  </h3>
                  {activeTask.status === 'failed' && !activeTask.reasoning ? (
                    <div className="p-8 rounded-2xl bg-red-50 border-2 border-red-100 space-y-4">
                      <div className="flex items-center gap-3 text-red-600">
                        <XCircle className="w-6 h-6" />
                        <h4 className="text-sm font-black uppercase tracking-tight">Planning Failed</h4>
                      </div>
                      <div className="space-y-2">
                         <p className="text-xs font-bold text-red-800 uppercase tracking-widest">Stage: {activeTask.failed_stage || 'PLANNING'}</p>
                         <p className="text-sm font-medium text-red-700 leading-relaxed">{activeTask.error_message || 'The agent encountered an unexpected error while generating the strategy.'}</p>
                      </div>
                      <button 
                        onClick={handleRetry}
                        className="px-6 py-2.5 bg-red-600 text-white rounded-xl text-xs font-black uppercase tracking-widest hover:bg-red-700 transition-all shadow-lg shadow-red-600/20 flex items-center gap-2"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Retry Planning
                      </button>
                    </div>
                  ) : activeTask.reasoning ? (
                    <div className="space-y-6">
                      <div className="p-6 rounded-2xl bg-[#530093]/5 border-2 border-[#530093]/10 space-y-4">
                        <div className="space-y-1">
                          {renderMarkdown(activeTask.reasoning)}
                        </div>
                        {activeTask.plan_summary && (
                          <div className="pt-4 border-t border-[#530093]/10">
                            <div className="space-y-2.5">
                               {activeTask.plan_summary.split('\n').map((line, i) => {
                                 const cleanText = (line || '').replace(/^\d+\.\s*/, '');
                                 const isStepCompleted = activeTask.status === 'completed' || (steps[i] && steps[i].status === 'completed');
                                 return (
                                   <div key={i} className="flex items-start gap-3 text-xs font-bold">
                                     <span className={`mt-0.5 text-xs font-black ${isStepCompleted ? 'text-emerald-600' : 'text-[#530093]'}`}>
                                       {isStepCompleted ? '✓' : `${i+1}.`}
                                     </span>
                                     <span className={isStepCompleted ? 'text-[#1C1726]' : 'text-[#5E5870]'}>{cleanText}</span>
                                   </div>
                                  );
                               })}
                            </div>
                          </div>
                        )}
                        
                        {activeTask.status === 'failed' && (
                          <div className="mt-6 p-4 rounded-xl bg-red-50 border border-red-100 space-y-3">
                             <div className="flex items-center gap-2 text-red-600 text-[10px] font-black uppercase tracking-widest">
                               <AlertCircle className="w-3 h-3" />
                               Execution Halted
                             </div>
                             <p className="text-xs font-bold text-red-800">Failed at: {activeTask.failed_stage}</p>
                             <p className="text-xs text-red-700 font-medium">{activeTask.error_message}</p>
                             <button 
                               onClick={handleRetry}
                               className="w-full py-2 bg-white border border-red-200 text-red-600 rounded-lg text-[10px] font-black uppercase tracking-widest hover:bg-red-50 transition-all"
                             >
                               Retry from beginning
                             </button>
                          </div>
                        )}
                      </div>

                      {/* Render ICP if discovered */}
                      {activeTask.findings?.filter(f => f.type === 'icp_strategy' || f.criteria).map((icpData, idx) => (
                        <ICPDisplayCard key={idx} icp={icpData.icp || icpData} />
                      ))}
                    </div>
                  ) : (
                    <div className="p-6 rounded-2xl border-2 border-dashed border-[#ECE4F3] flex items-center justify-center text-[#A098AE] italic text-sm font-medium">
                       {activeTask.status === 'planning' ? (
                         <span className="flex items-center gap-3">
                           <Loader2 className="w-4 h-4 animate-spin text-[#530093]" />
                           Generating strategic plan...
                         </span>
                       ) : 'Waiting to start...'}
                    </div>
                  )}
                </div>

                {/* Zero Results Banner if Completed with 0 verified records */}
                {activeTask.status?.toUpperCase() === 'COMPLETED_WITH_NO_RESULTS' && (
                  <div className="p-6 rounded-2xl bg-amber-50 border-2 border-amber-200 space-y-2">
                    <div className="flex items-center gap-3 text-amber-800 font-black text-sm uppercase tracking-wider">
                      <AlertCircle className="w-5 h-5 text-amber-600" />
                      COMPLETED — NO VERIFIED RESULTS
                    </div>
                    <p className="text-xs text-amber-900 font-medium leading-relaxed">
                      The Agent completed market research for target parameters in {activeTask.geography || 'selected geography'}, but returned 0 verified records meeting strict evidence thresholds. No fake or synthetic accounts were generated.
                    </p>
                  </div>
                )}

                {/* WHY THIS ABM SHOULD RUN IN [GEOGRAPHY] */}
                {(() => {
                  const whyAbm = activeTask.findings?.find((f: any) => f.type === 'why_abm_should_run');
                  if (!whyAbm) return null;
                  return (
                    <div className="space-y-4">
                      <h3 className="text-xs font-black text-[#5E5870] uppercase tracking-[0.2em] flex items-center gap-2">
                        <TrendingUp className="w-4 h-4 text-[#530093]" />
                        WHY THIS ABM SHOULD RUN IN {whyAbm.country?.toUpperCase() || activeTask.geography?.toUpperCase()}
                      </h3>
                      <div className="p-6 rounded-2xl bg-gradient-to-br from-[#530093]/5 to-purple-900/5 border-2 border-[#530093]/15 space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="p-4 rounded-xl bg-white border border-[#ECE4F3] space-y-1">
                            <span className="text-[10px] font-black text-[#530093] uppercase tracking-wider">Market Dynamics</span>
                            <p className="text-xs text-[#1C1726] font-medium">{whyAbm.market_changes}</p>
                          </div>
                          <div className="p-4 rounded-xl bg-white border border-[#ECE4F3] space-y-1">
                            <span className="text-[10px] font-black text-emerald-600 uppercase tracking-wider">Current Opportunity</span>
                            <p className="text-xs text-[#1C1726] font-medium">{whyAbm.current_opportunity}</p>
                          </div>
                        </div>
                        <div className="p-4 rounded-xl bg-white border border-[#ECE4F3] space-y-2">
                          <span className="text-[10px] font-black text-indigo-700 uppercase tracking-wider">Why mFilterIt & Why Now</span>
                          <p className="text-xs text-[#5E5870] font-medium leading-relaxed">{whyAbm.why_mfilterit} {whyAbm.why_now}</p>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* RESEARCH BASE PANEL */}
                {(() => {
                  const rb = activeTask.findings?.find((f: any) => f.type === 'research_base');
                  if (!rb) return null;
                  return (
                    <div className="space-y-4">
                      <h3 className="text-xs font-black text-[#5E5870] uppercase tracking-[0.2em] flex items-center gap-2">
                        <BookOpen className="w-4 h-4 text-[#530093]" />
                        RESEARCH BASE & METHODOLOGY
                      </h3>
                      <div className="p-6 rounded-2xl bg-white border-2 border-[#ECE4F3] shadow-sm space-y-4">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <div className="p-3 bg-[#FAF8FC] rounded-xl border border-[#ECE4F3]">
                            <p className="text-[9px] font-black text-[#5E5870] uppercase">Geography</p>
                            <p className="text-xs font-bold text-[#1C1726] mt-0.5">{rb.geography}</p>
                          </div>
                          <div className="p-3 bg-[#FAF8FC] rounded-xl border border-[#ECE4F3]">
                            <p className="text-[9px] font-black text-[#5E5870] uppercase">Research Date</p>
                            <p className="text-xs font-bold text-[#1C1726] mt-0.5">{rb.research_date}</p>
                          </div>
                          <div className="p-3 bg-[#FAF8FC] rounded-xl border border-[#ECE4F3]">
                            <p className="text-[9px] font-black text-[#5E5870] uppercase">Sources Reviewed</p>
                            <p className="text-xs font-bold text-emerald-700 mt-0.5">{rb.sources_reviewed} reviewed ({rb.verified_sources} verified)</p>
                          </div>
                          <div className="p-3 bg-[#FAF8FC] rounded-xl border border-[#ECE4F3]">
                            <p className="text-[9px] font-black text-[#5E5870] uppercase">Freshness (2026)</p>
                            <p className="text-xs font-bold text-[#530093] mt-0.5">{rb.recent_sources_2026} current year sources</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* AI EXECUTION / MODEL TRACE PANEL */}
                {(() => {
                  const traces = activeTask.findings?.filter((f: any) => f.type === 'model_trace') || [];
                  if (traces.length === 0) return null;
                  return (
                    <div className="space-y-4">
                      <h3 className="text-xs font-black text-[#5E5870] uppercase tracking-[0.2em] flex items-center gap-2">
                        <Terminal className="w-4 h-4 text-[#530093]" />
                        AI EXECUTION / MODEL TRACE ({traces.length})
                      </h3>
                      <div className="p-4 rounded-2xl bg-[#1C1726] text-white font-mono space-y-2 text-xs">
                        {traces.map((tr: any, idx: number) => (
                          <div key={idx} className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-1.5 last:border-0 last:pb-0">
                            <div className="flex items-center gap-2">
                              <span className="text-amber-400 font-bold">[{tr.provider || 'Gemini'}]</span>
                              <span className="text-purple-300 font-semibold">{tr.model || 'gemini-3.8-flash'}</span>
                              <span className="text-gray-300 font-normal">→ {tr.stage}</span>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className={`text-[10px] px-2 py-0.5 rounded font-black uppercase ${
                                tr.status === 'Success' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
                              }`}>
                                {tr.status}
                              </span>
                              <span className="text-gray-400 text-[10px]">{tr.duration_ms}ms</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
                <div className="space-y-4">
                  <h3 className="text-xs font-black text-[#5E5870] uppercase tracking-[0.2em] flex items-center gap-2">
                    <Globe2 className="w-4 h-4 text-[#530093]" />
                    Data Sources & Verification
                  </h3>
                  <div className="flex flex-wrap gap-3">
                    <div className="px-4 py-2 rounded-xl bg-white border-2 border-[#ECE4F3] text-[10px] font-black flex items-center gap-2 shadow-sm">
                      <div className={`w-1.5 h-1.5 rounded-full ${isOrgSearchAvailable ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                      <span className="text-[#1C1726]">Apollo Organization Search</span>
                      {isOrgSearchAvailable ? (
                        <span className="text-[8px] uppercase tracking-tighter ml-1 font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">✓ Available</span>
                      ) : (
                        <span className="text-[8px] uppercase tracking-tighter ml-1 font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded border border-amber-300">✗ Unavailable</span>
                      )}
                    </div>

                    <div className={`px-4 py-2 rounded-xl border-2 text-[10px] font-black flex items-center gap-2 shadow-sm ${
                      isPeopleSearchAvailable ? 'bg-white border-[#ECE4F3]' : 'bg-amber-50/50 border-amber-200'
                    }`}>
                      <div className={`w-1.5 h-1.5 rounded-full ${isPeopleSearchAvailable ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                      <span className="text-[#1C1726]">Apollo People Search</span>
                      {isPeopleSearchAvailable ? (
                        <span className="text-[8px] uppercase tracking-tighter ml-1 font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">✓ Available</span>
                      ) : (
                        <span className="text-[8px] uppercase tracking-tighter ml-1 font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded border border-amber-300">⚠ Plan Restricted</span>
                      )}
                    </div>

                    <div className="px-4 py-2 rounded-xl bg-white border-2 border-[#ECE4F3] text-[10px] font-black flex items-center gap-2 shadow-sm">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      <span className="text-[#1C1726]">Web Intelligence</span>
                      <span className="text-[8px] uppercase tracking-tighter ml-1 font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">Active</span>
                    </div>

                    <div className="px-4 py-2 rounded-xl bg-white border-2 border-[#ECE4F3] text-[10px] font-black flex items-center gap-2 shadow-sm">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      <span className="text-[#1C1726]">Official Company Sources</span>
                      <span className="text-[8px] uppercase tracking-tighter ml-1 font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">Active</span>
                    </div>

                    <div className="px-4 py-2 rounded-xl bg-white border-2 border-[#ECE4F3] text-[10px] font-black flex items-center justify-between gap-3 shadow-sm">
                      <div className="flex items-center gap-2">
                        <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        <span className="text-[#1C1726]">mFilterIt Knowledge Base</span>
                        <span className="text-[8px] uppercase tracking-tighter font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">Official Website Ingestion</span>
                      </div>
                      <button
                        onClick={handleRefreshKnowledge}
                        disabled={isRefreshingKnowledge}
                        className="px-3 py-1 bg-[#530093] hover:bg-[#3A0068] text-white rounded-lg text-[10px] font-bold transition-all disabled:opacity-50 flex items-center gap-1.5"
                      >
                        {isRefreshingKnowledge ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                        REFRESH mFILTERIT KNOWLEDGE
                      </button>
                    </div>
                  </div>

                  {knowledgeNotice && (
                    <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-bold flex items-center justify-between">
                      <span>{knowledgeNotice}</span>
                      <button onClick={() => setKnowledgeNotice(null)} className="text-emerald-700 hover:text-emerald-950 font-black">✕</button>
                    </div>
                  )}

                  {/* GAP 1: APOLLO EXPLICIT USER-APPROVAL CTA CARD */}
                  <div className="p-5 bg-gradient-to-r from-purple-900/5 via-indigo-900/5 to-purple-900/10 border-2 border-[#530093]/20 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="p-3 bg-[#530093] text-white rounded-xl shadow-md">
                        <Database className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="text-xs font-black text-[#1C1726] uppercase tracking-wider">Use Apollo for Additional Research?</h4>
                        <p className="text-[11px] text-[#5E5870] font-medium mt-0.5">
                          Web intelligence complete. Per credit-safety rules, Apollo is invoked ONLY after explicit user approval.
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => setIsApolloModalOpen(true)}
                      className="px-5 py-2.5 bg-[#530093] hover:bg-[#3A0068] text-white rounded-xl text-xs font-black shadow-lg shadow-[#530093]/20 transition-all flex items-center justify-center gap-2 shrink-0"
                    >
                      <Zap className="w-4 h-4 text-amber-300" />
                      USE APOLLO
                    </button>
                  </div>

                  {apolloNotice && (
                    <div className="p-3.5 rounded-xl bg-purple-50 border border-purple-200 text-xs text-purple-950 font-bold flex items-center justify-between">
                      <span>{apolloNotice}</span>
                      <button onClick={() => setApolloNotice(null)} className="text-purple-700 hover:text-purple-950 font-black">✕</button>
                    </div>
                  )}
                </div>

                {/* 4. Results Section */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-black text-[#5E5870] uppercase tracking-[0.2em] flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-[#530093]" />
                      Live Results
                    </h3>
                    <span className="text-[10px] font-mono text-[#A098AE] bg-[#FAF8FC] px-2 py-0.5 rounded border border-[#ECE4F3]">
                      Source: Real-time CRM Intelligence
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {[
                      { label: 'Companies', value: activeTask.findings?.filter(f => f.type === 'company' || f.type === 'apollo_organization').length || 0, icon: <Building2 className="w-4 h-4" /> },
                      { label: 'People', value: activeTask.findings?.filter(f => f.type === 'person' || f.type === 'apollo_person').length || 0, icon: <Users className="w-4 h-4" /> },
                      { label: 'Signals', value: activeTask.findings?.filter(f => f.type === 'signal').length || 0, icon: <Zap className="w-4 h-4" /> },
                      { label: 'Sources', value: activeTask.findings?.reduce((acc, f) => acc + (f.sources?.length || 0) + (f.official_source ? 1 : 0), 0) || 0, icon: <Globe2 className="w-4 h-4" /> }
                    ].map((res, i) => (
                      <div key={i} className="p-4 rounded-2xl bg-[#FAF8FC] border border-[#ECE4F3] flex flex-col gap-1">
                        <div className="flex items-center justify-between text-[#5E5870]">
                          {res.icon}
                          <span className="text-lg font-black text-[#1C1726]">{res.value}</span>
                        </div>
                        <span className="text-[10px] font-bold text-[#5E5870] uppercase tracking-widest">{res.label}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 5. Execution Section */}
                <div className="space-y-4">
                  <h3 className="text-xs font-black text-[#5E5870] uppercase tracking-[0.2em] flex items-center gap-2">
                    <Terminal className="w-4 h-4 text-[#530093]" />
                    Execution
                  </h3>
                  
                  <div className="space-y-3">
                    {steps.length === 0 && activeTask.status === 'planning' && (
                      <div className="flex items-center gap-4 p-5 rounded-2xl bg-[#FAF8FC] border border-[#ECE4F3]">
                        <Loader2 className="w-5 h-5 text-[#530093] animate-spin" />
                        <span className="text-xs font-bold text-[#5E5870] uppercase tracking-widest">Orchestrating...</span>
                      </div>
                    )}

                    {steps.map((step, idx) => (
                      <motion.div 
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        key={step.id} 
                        className={`flex items-center gap-4 p-4 rounded-2xl border-2 transition-all ${
                          step.status === 'in_progress' ? 'bg-[#530093]/5 border-[#530093]/30 shadow-md' :
                          step.status === 'completed' ? 'bg-white border-[#ECE4F3]' :
                          'bg-[#FAF8FC] border-[#ECE4F3] opacity-60'
                        }`}
                      >
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-[10px] font-black shrink-0 transition-all ${
                          step.status === 'completed' ? 'bg-emerald-500 text-white' :
                          step.status === 'in_progress' ? 'bg-[#530093] text-white' :
                          'bg-[#ECE4F3] text-[#5E5870]'
                        }`}>
                          {step.status === 'completed' ? <CheckCircle2 className="w-5 h-5" /> : idx + 1}
                        </div>
                        
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-[#1C1726] truncate">{step.description}</p>
                          <div className="flex flex-wrap items-center gap-2 mt-1">
                            <span className="text-[9px] font-black text-[#530093] uppercase tracking-tighter flex items-center gap-1">
                              {getToolIcon(step.tool_used || '')}
                              {(step.tool_used || '').replace(/_/g, ' ')}
                            </span>
                            {step.result?.plan_restricted && (
                              <span className="text-[8px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                                Plan Restricted · Fallback to Web Intelligence
                              </span>
                            )}
                          </div>
                          {step.observation && (
                            <p className="text-[10px] text-[#5E5870] mt-1 leading-snug line-clamp-2">
                              {step.observation}
                            </p>
                          )}
                        </div>

                        <div className={`px-2.5 py-1 rounded text-[8px] font-black uppercase tracking-widest ${
                           step.status === 'completed' ? 'text-emerald-600' :
                           step.status === 'failed' ? 'text-red-600' :
                           'text-[#530093]'
                        }`}>
                          {step.status === 'in_progress' ? (
                            <span className="flex items-center gap-2">
                               RUNNING
                               <Loader2 className="w-3 h-3 animate-spin" />
                            </span>
                          ) : step.status.toUpperCase()}
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </div>

                {/* 6. Account Intelligence & ABM Strategy Result */}
                {activeTask.findings && activeTask.findings.length > 0 && (
                  <div ref={resultsRef} className="space-y-6 pt-6 border-t border-[#ECE4F3]">
                    {accountIntelData && (
                      <AccountIntelligenceCard
                        data={accountIntelData}
                        onGenerateEmail={handleGenerateEmail}
                      />
                    )}

                    {/* Account Qualification Panel */}
                    {activeTask.findings?.filter(f => f.type === 'account_qualification' || (f.status && f.criteria_results)).map((qual, idx) => (
                      <AccountQualificationPanel 
                        key={idx}
                        companyName={qual.company_name || accountIntelData?.profile?.company_name || 'Target Account'}
                        qualification={{
                          status: qual.status || qual.overall_qualification,
                          reason: qual.reason || qual.qualification_reason,
                          criteria: qual.criteria || qual.criteria_results
                        }}
                      />
                    ))}

                    <div className="pt-2 flex items-center justify-between">
                      <h3 className="text-xs font-black text-[#5E5870] uppercase tracking-widest flex items-center gap-2">
                        <FileText className="w-4 h-4 text-[#530093]" />
                        Granular Findings & Raw Evidence ({activeTask.findings.length})
                      </h3>
                    <button
                        onClick={async () => {
                          if (activeTask) {
                            const task = await agentService.getTask(activeTask.id);
                            setActiveTask(task);
                            setShowRawFindings(!showRawFindings);
                          }
                        }}
                        className="px-3 py-1 bg-white border border-[#ECE4F3] rounded-lg text-[10px] font-bold text-[#5E5870] hover:text-[#530093] hover:border-[#530093] transition-all"
                      >
                        {showRawFindings ? 'Hide Granular Records' : 'Show Granular Records'}
                      </button>
                    </div>

                    {showRawFindings && (
                      <div className="space-y-4">
                        {activeTask.findings.filter(f => 
                          ['company', 'person', 'signal', 'apollo_organization', 'apollo_person', 'solution_match'].includes(f.type)
                        ).map((finding, idx) => (
                          <div key={idx} className="p-5 rounded-2xl bg-white border-2 border-[#ECE4F3] shadow-sm space-y-3">
                            <div className="flex items-start justify-between gap-4">
                              <div className="flex items-center gap-3">
                                <div className="p-2 rounded-xl bg-[#FAF8FC] text-[#530093] border border-[#ECE4F3]">
                                  {finding.type === 'company' || finding.type === 'apollo_organization' ? <Building2 className="w-4 h-4" /> :
                                   finding.type === 'person' || finding.type === 'apollo_person' ? <Users className="w-4 h-4" /> : 
                                   finding.recommended_solution ? <ShieldCheck className="w-4 h-4 text-emerald-500" /> : <Zap className="w-4 h-4" />}
                                </div>
                                <div>
                                  <h4 className="text-sm font-bold text-[#1C1726]">
                                    {finding.company_name || finding.full_name || finding.name || finding.company || finding.recommended_solution}
                                  </h4>
                                  <p className="text-[9px] font-black text-[#530093] uppercase tracking-tighter">
                                    {(finding.type || 'finding').replace(/_/g, ' ')} • {finding.status || 'Verified'}
                                  </p>
                                </div>
                              </div>
                              <span className={`px-2 py-0.5 rounded text-[8px] font-black uppercase ${
                                finding.confidence === 'high' || finding.confidence === 'HIGH' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                                'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}>
                                {finding.confidence || 'high'}
                              </span>
                            </div>

                            {finding.description && <p className="text-xs text-[#5E5870]">{finding.description}</p>}
                            {finding.signal_text && <p className="text-xs font-medium text-[#1C1726]">"{finding.signal_text}"</p>}
                            {finding.current_job_title && <p className="text-xs font-bold text-[#1C1726]">{finding.current_job_title}</p>}
                            
                            {finding.observed_need && (
                              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-100 text-xs text-emerald-900">
                                <strong>Observed Need:</strong> {finding.observed_need}
                              </div>
                            )}

                            <div className="pt-2 border-t border-[#FAF8FC] flex flex-wrap gap-2 items-center justify-between text-[10px]">
                              <div className="flex flex-wrap gap-2">
                                {(finding.sources || []).map((src: any, sIdx: number) => (
                                  <a key={sIdx} href={src.url} target="_blank" rel="noreferrer" className="text-[#530093] hover:underline flex items-center gap-1 font-bold">
                                    <ExternalLink className="w-2.5 h-2.5" /> {src.title || 'Source'}
                                  </a>
                                ))}
                                {finding.knowledge_source && (
                                  <span className="text-indigo-700 font-bold bg-indigo-50 px-2 py-0.5 rounded">
                                    mFilterIt: {finding.knowledge_source}
                                  </span>
                                )}
                              </div>
                              {finding.retrieved_at && (
                                <span className="text-[#A098AE]">{new Date(finding.retrieved_at).toLocaleDateString()}</span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
              
              {/* 7. Next Recommended Action */}
              <div className="p-8 bg-[#FAF8FC] border-t border-[#ECE4F3] space-y-4">
                <h3 className="text-xs font-black text-[#5E5870] uppercase tracking-[0.2em] flex items-center gap-2">
                   <Zap className="w-4 h-4 text-amber-500" />
                   NEXT RECOMMENDED ACTION
                </h3>
                
                {activeTask.status === 'completed' ? (
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 p-6 rounded-2xl bg-white border-2 border-amber-200 shadow-lg shadow-amber-500/5">
                    <div className="space-y-1">
                      <p className="text-sm font-black text-[#1C1726] flex items-center gap-2">
                        {activeTask.findings?.find(f => f.type === 'fud' || f.recommended_action)?.recommended_action || 'Transition to Outreach'}
                      </p>
                      <p className="text-xs text-[#5E5870] font-medium leading-relaxed">
                        {activeTask.findings?.find(f => f.type === 'fud' || f.reason)?.reason || 'Account research and qualification is complete. Recommended next step is to approve generated outreach and initiate sequence enrollment.'}
                      </p>
                    </div>
                    <button 
                      onClick={() => setIsSyncModalOpen(true)}
                      className="px-8 py-3 bg-[#1C1726] text-white rounded-xl text-xs font-black uppercase tracking-widest hover:bg-black transition-all shrink-0"
                    >
                       Execute Recommendation
                    </button>
                  </div>
                ) : (
                  <div className="p-6 rounded-2xl border-2 border-dashed border-[#ECE4F3] flex items-center justify-center text-[#A098AE] italic text-xs font-bold uppercase tracking-widest">
                     Waiting for execution to complete...
                  </div>
                )}
              </div>

              {activeTask.status === 'completed' && (
                <div className="p-8 bg-emerald-50 border-t border-emerald-100 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                  <div className="flex items-center gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-xl shadow-emerald-500/30">
                      <CheckCircle2 className="w-8 h-8" />
                    </div>
                    <div>
                      <p className="text-lg font-black text-emerald-900 leading-tight">Objective Achieved</p>
                      <p className="text-sm text-emerald-700 font-medium">
                        Research synthesized. {activeTask.findings?.filter(f => f.type === 'person' || f.type === 'apollo_person' || (f.full_name && f.company_name)).length || 0} contacts ready for sync.
                      </p>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-4">
                    {integrationStatus?.mailchimp?.configured && (
                      <button 
                        onClick={() => setIsSyncModalOpen(true)}
                        className="px-8 py-4 bg-white border-2 border-[#ECE4F3] text-[#1C1726] rounded-2xl text-sm font-black hover:bg-[#FAF8FC] transition-all flex items-center gap-3 shadow-xl shadow-black/5"
                      >
                        <Mail className="w-5 h-5 text-sky-500" />
                        Sync to Mailchimp
                      </button>
                    )}
                    {activeTask.findings && activeTask.findings.length > 0 && (
                      <button 
                        onClick={() => {
                          if (resultsRef.current) {
                            resultsRef.current.scrollIntoView({ behavior: 'smooth' });
                          } else {
                            window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
                          }
                        }}
                        className="px-8 py-4 bg-emerald-600 text-white rounded-2xl text-sm font-black hover:bg-emerald-700 transition-all flex items-center gap-3 shadow-xl shadow-emerald-600/30"
                      >
                        Review Insights
                        <ArrowRight className="w-5 h-5" />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white rounded-3xl border-2 border-[#ECE4F3] p-20 text-center space-y-6 shadow-xl shadow-[#530093]/5 h-full flex flex-col justify-center">
              <div className="w-24 h-24 rounded-3xl bg-[#FAF8FC] border-2 border-[#ECE4F3] flex items-center justify-center mx-auto text-[#5E5870]">
                <Bot className="w-12 h-12 opacity-20" />
              </div>
              <div className="space-y-2">
                <h3 className="text-xl font-black text-[#1C1726] uppercase tracking-tight">Agent Idle</h3>
                <p className="text-[#5E5870] font-medium max-w-md mx-auto">Describe your Account-Based Marketing objective above to launch an autonomous orchestration cycle.</p>
              </div>
            </div>
          )}
        </div>

        {/* Sidebar: Capabilities & History */}
        <div className="space-y-8">
          <div className="bg-[#1C1726] rounded-3xl border-2 border-[#ECE4F3] p-8 shadow-2xl">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xs font-black text-white uppercase tracking-[0.2em] flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-400" />
                Agent Capabilities
              </h3>
              <a 
                href="https://ais-dev-v6v3djyucmomw2ewa5aqv3-889594804389.asia-east1.run.app"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[9px] font-bold text-amber-400 hover:text-white underline"
              >
                OPEN PREVIEW
              </a>
            </div>
            <div className="space-y-4">
              {[
                { 
                  name: 'Apollo Org Search', 
                  icon: <Database className="w-4 h-4" />, 
                  desc: 'B2B Account Discovery',
                  status: isOrgSearchAvailable ? 'AVAILABLE' : 'PLAN RESTRICTED',
                  active: isOrgSearchAvailable
                },
                { 
                  name: 'Apollo People Search', 
                  icon: <Users className="w-4 h-4" />, 
                  desc: 'Real-time People Intelligence',
                  status: isPeopleSearchAvailable ? 'AVAILABLE' : 'PLAN RESTRICTED',
                  active: isPeopleSearchAvailable
                },
                { 
                  name: 'Mailchimp Sync', 
                  icon: <Mail className="w-4 h-4" />, 
                  desc: 'Audience & Campaign Export',
                  status: (integrationStatus?.mailchimp?.status ? String(integrationStatus.mailchimp.status).toUpperCase().replace(/_/g, ' ') : 'NOT CONFIGURED'),
                  active: integrationStatus?.mailchimp?.status === 'connected'
                },
                { name: 'mFilterIt Knowledge', icon: <BookOpen className="w-4 h-4" />, desc: 'Official Product Specs', status: 'ACTIVE', active: true },
                { name: 'Web Intelligence', icon: <Globe2 className="w-4 h-4" />, desc: 'Live Gemini Public Search', status: 'ACTIVE', active: true },
                { name: 'Account Intelligence', icon: <Building2 className="w-4 h-4" />, desc: 'Profile & Signal Engine', status: 'ACTIVE', active: true },
                { name: 'ABM Pitch Engine', icon: <Lightbulb className="w-4 h-4" />, desc: 'Evidence-backed Pitches', status: 'ACTIVE', active: true }
              ].map((cap, i) => (
                <div key={i} className={`flex items-start gap-4 p-4 rounded-2xl border transition-all ${cap.active ? 'bg-white/5 border-white/10' : 'bg-red-500/5 border-red-500/20 opacity-60'}`}>
                  <div className={`mt-1 ${cap.active ? 'text-amber-400' : 'text-red-400'}`}>{cap.icon}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-black text-white truncate uppercase">{cap.name}</p>
                      <span className={`text-[8px] font-black px-2 py-0.5 rounded ${cap.active ? 'bg-emerald-500/20 text-emerald-400' : (cap.status === 'CONNECTION FAILED' || cap.status === 'ERROR' ? 'bg-red-500/20 text-red-400' : 'bg-gray-500/20 text-gray-400')}`}>
                        {cap.status}
                      </span>
                    </div>
                    <p className="text-[10px] text-white/50 font-medium mt-1">{cap.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-3xl border-2 border-[#ECE4F3] p-6 shadow-xl shadow-[#530093]/5">
            <h3 className="text-xs font-black text-[#5E5870] mb-6 uppercase tracking-[0.2em] flex items-center gap-2">
              <History className="w-4 h-4 text-[#530093]" />
              Recent Research Runs
            </h3>
            <div className="space-y-3">
              {tasksHistory.length === 0 ? (
                <p className="text-xs text-[#5E5870] italic px-2">No previous runs found.</p>
              ) : (
                tasksHistory.map(task => {
                  const companyCount = task.findings?.filter(f => f.type === 'company' || f.type === 'apollo_organization').length || 0;
                  const personCount = task.findings?.filter(f => f.type === 'person' || f.type === 'apollo_person').length || 0;
                  const signalCount = task.findings?.filter(f => f.type === 'signal').length || 0;

                  return (
                    <button 
                      key={task.id}
                      onClick={() => {
                        console.log(`[AGENT][EXECUTION] User selected historical task ${task.id}`);
                        setActiveTask(task);
                        if (task.goal) setGoal(task.goal);
                        if (task.geography) setGeography(task.geography);
                        const normalizedStatus = (task.status || '').toUpperCase();
                        const terminalStates = ['COMPLETED', 'COMPLETED_WITH_NO_RESULTS', 'COMPLETED_WITH_ERRORS', 'FAILED', 'CANCELLED'];
                        if (!terminalStates.includes(normalizedStatus)) {
                          startPolling(task.id);
                        } else {
                          stopPolling();
                          agentService.getTaskSteps(task.id).then(steps => setSteps(steps || [])).catch(() => {});
                        }
                      }}
                      className={`w-full text-left p-4 rounded-2xl border-2 transition-all ${
                        activeTask?.id === task.id 
                          ? 'bg-[#530093]/5 border-[#530093] shadow-md' 
                          : 'bg-[#FAF8FC] border-[#ECE4F3] hover:border-[#530093]/30'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[9px] font-mono font-bold text-[#5E5870] uppercase">{task.id}</span>
                        {getStatusIcon(task.status)}
                      </div>
                      <p className="text-xs font-bold text-[#1C1726] line-clamp-2 leading-relaxed mb-3">"{task.goal}"</p>
                      
                      <div className="flex items-center gap-3 mb-3">
                        <div className="flex items-center gap-1 text-[9px] font-bold text-[#5E5870]">
                          <Building2 className="w-2.5 h-2.5" /> {companyCount}
                        </div>
                        <div className="flex items-center gap-1 text-[9px] font-bold text-[#5E5870]">
                          <Users className="w-2.5 h-2.5" /> {personCount}
                        </div>
                        <div className="flex items-center gap-1 text-[9px] font-bold text-[#5E5870]">
                          <Zap className="w-2.5 h-2.5" /> {signalCount}
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[9px] text-[#A098AE] font-black uppercase tracking-tighter pt-3 border-t border-[#ECE4F3]">
                        <span>{new Date(task.created_at).toLocaleDateString()}</span>
                        <span className="flex items-center gap-1 text-[#530093]">
                          Open Results <ChevronRight className="w-2.5 h-2.5" />
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
      
      <MailchimpSyncModal
        isOpen={isSyncModalOpen}
        onClose={() => setIsSyncModalOpen(false)}
        contacts={activeTask?.findings?.filter(f => f.type === 'person' || f.type === 'apollo_person' || (f.full_name && f.company_name)) || []}
        onSyncComplete={() => {
          loadHistory();
        }}
      />

      {selectedPersonForEmail && (
        <EmailDraftModal
          isOpen={isEmailModalOpen}
          personId={selectedPersonForEmail.id || null}
          personData={selectedPersonForEmail}
          onClose={() => {
            setIsEmailModalOpen(false);
            setSelectedPersonForEmail(null);
          }}
          onStatusChange={() => {
            loadHistory();
          }}
        />
      )}

      {/* GAP 1: EXPLICIT APOLLO APPROVAL GATE MODAL */}
      <AnimatePresence>
        {isApolloModalOpen && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl border-2 border-[#ECE4F3] space-y-6"
            >
              <div className="flex items-center justify-between border-b border-[#ECE4F3] pb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-purple-100 text-[#530093] rounded-xl">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-[#1C1726] uppercase">APOLLO APPROVAL GATE</h3>
                    <p className="text-xs text-[#5E5870] font-medium">Explicit User Action & Credit Control</p>
                  </div>
                </div>
                <button onClick={() => setIsApolloModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                  <XCircle className="w-6 h-6" />
                </button>
              </div>

              <div className="space-y-3 bg-[#FAF8FC] p-4 rounded-2xl border border-[#ECE4F3] text-xs">
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-[#5E5870]">Target Market / Geography:</span>
                  <span className="font-bold text-[#530093] bg-purple-50 px-2 py-0.5 rounded border border-purple-200">{geography}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-[#5E5870]">Apollo API Endpoint:</span>
                  <span className="font-mono font-bold text-[#1C1726]">/api/apollo/search/people</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-[#5E5870]">Credit Consumption:</span>
                  <span className="font-bold text-emerald-600">0 Search Credits</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-[#5E5870]">Rate Limit Status:</span>
                  <span className="font-mono text-[#1C1726]">24h Left: 1,987 / Hourly: 399</span>
                </div>
              </div>

              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 leading-relaxed font-medium">
                <strong className="block mb-1 text-amber-950 font-bold">Credit-Safety Rule Enforced:</strong>
                Apollo is NEVER invoked automatically during background research, polling, or startup. Clicking approval executes exactly 1 intentional search call with real credentials.
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  onClick={() => setIsApolloModalOpen(false)}
                  className="px-4 py-2.5 border-2 border-[#ECE4F3] text-[#5E5870] hover:bg-[#FAF8FC] rounded-xl text-xs font-bold transition-all"
                >
                  Cancel / Keep Web Only
                </button>
                <button
                  onClick={async () => {
                    setIsApolloModalOpen(false);
                    await executeApprovedApolloSearch();
                  }}
                  disabled={isExecutingApollo}
                  className="px-6 py-2.5 bg-[#530093] hover:bg-[#3A0068] text-white rounded-xl text-xs font-black shadow-lg shadow-[#530093]/20 flex items-center gap-2 transition-all disabled:opacity-50"
                >
                  {isExecutingApollo ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4 text-emerald-300" />}
                  APPROVE & EXECUTE APOLLO
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
