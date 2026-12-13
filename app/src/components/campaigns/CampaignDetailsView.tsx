import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Target,
  FileText,
  Building2,
  Search,
  Send,
  Mail,
  Bot,
  Calendar,
  Globe2,
  Briefcase,
  Users,
  Award,
  Trash2,
  Plus,
  Upload,
  ExternalLink,
  Sparkles,
  Loader2,
  ShieldCheck,
  RotateCcw,
} from 'lucide-react';
import { Campaign, TargetAccount } from '../../types/campaign';
import { ResearchReport } from '../../types/research';
import { Person } from '../../types/people';
import { campaignService } from '../../services/campaignService';
import { researchService } from '../../services/researchService';
import { peopleService } from '../../services/peopleService';
import { senderService, SenderAccount } from '../../services/senderService';
import { activityService } from '../../services/activityService';
import { ActivityLog } from '../activity/ActivityLog';
import { AgentActivityLog } from '../../types/activity';
import { IcpBuilderView } from '../icp/IcpBuilderView';
import { AddAccountModal } from './AddAccountModal';
import { CsvImportModal } from './CsvImportModal';
import { ResearchReportModal } from '../research/ResearchReportModal';
import { PersonIntelligenceModal } from '../research/PersonIntelligenceModal';
import { OutreachWorkspace } from '../outreach/OutreachWorkspace';
import { EmailDraftModal } from '../outreach/EmailDraftModal';
import { EmptyState } from '../common/EmptyState';
import { LoadingState } from '../common/LoadingState';
import { ConfirmationModal } from '../common/ConfirmationModal';
import { MapPin, ShieldCheck as ShieldCheckIcon, CheckCircle2, Layers, Image as ImageIcon } from 'lucide-react';
import { BulkCampaignEngineModal } from '../outreach/BulkCampaignEngineModal';
import { CampaignImageGeneratorModal } from '../outreach/CampaignImageGeneratorModal';
import { SolutionSelectorModal } from '../solutions/SolutionSelector';
import { MFilterItSolution } from '../../types/solution';

interface CampaignDetailsViewProps {
  campaign: Campaign;
  onBack: () => void;
  onUpdateCampaign: () => void;
  onDeleteCampaign: (id: string) => void;
  onShowSuccess: (title: string, message?: string) => void;
  onShowError: (title: string, message?: string) => void;
}

export type CampaignTabKey = 'overview' | 'icp' | 'accounts' | 'research' | 'people' | 'outreach' | 'activity';

export const CampaignDetailsView: React.FC<CampaignDetailsViewProps> = ({
  campaign,
  onBack,
  onUpdateCampaign,
  onDeleteCampaign,
  onShowSuccess,
  onShowError,
}) => {
  const [activeTab, setActiveTab] = useState<CampaignTabKey>('overview');

  // Accounts state for this campaign
  const [accounts, setAccounts] = useState<TargetAccount[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [isAddAccountOpen, setIsAddAccountOpen] = useState(false);
  const [isCsvImportOpen, setIsCsvImportOpen] = useState(false);

  // Research state for this campaign
  const [reports, setReports] = useState<ResearchReport[]>([]);
  const [loadingReports, setLoadingReports] = useState(false);
  const [researchingAccountId, setResearchingAccountId] = useState<string | null>(null);
  const [activeModalReport, setActiveModalReport] = useState<ResearchReport | null>(null);

  // People state for this campaign
  const [people, setPeople] = useState<Person[]>([]);
  const [loadingPeople, setLoadingPeople] = useState(false);
  const [selectedPerson, setSelectedPerson] = useState<Person | null>(null);

  // Outreach state
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [activePersonForEmail, setActivePersonForEmail] = useState<string | null>(null);

  // Sender Accounts state
  const [senderAccounts, setSenderAccounts] = useState<SenderAccount[]>([]);
  const [isUpdatingSender, setIsUpdatingSender] = useState(false);

  // Deletion modals
  const [deleteCampaignModal, setDeleteCampaignModal] = useState(false);
  const [accountToDelete, setAccountToDelete] = useState<TargetAccount | null>(null);

  // Bulk Engine & AI Image Generator state
  const [isBulkEngineOpen, setIsBulkEngineOpen] = useState(false);
  const [isImageModalOpen, setIsImageModalOpen] = useState(false);
  const [isChangeSolutionOpen, setIsChangeSolutionOpen] = useState(false);

  // Activity state
  const [activityLogs, setActivityLogs] = useState<AgentActivityLog[]>([]);
  const [loadingActivity, setLoadingActivity] = useState(false);

  const loadSenderAccounts = async () => {
    try {
      const data = await senderService.getSenderAccounts();
      setSenderAccounts(data);
    } catch {
      // Ignore
    }
  };

  const loadAccounts = async () => {
    try {
      setLoadingAccounts(true);
      const data = await campaignService.getTargetAccounts(campaign.id);
      setAccounts(data);
    } catch (err: any) {
      onShowError('Failed to load accounts', err.message);
    } finally {
      setLoadingAccounts(false);
    }
  };

  const loadCampaignReports = async () => {
    try {
      setLoadingReports(true);
      const data = await researchService.getCampaignResearchReports(campaign.id);
      setReports(data);
    } catch {
      // Ignore if offline
    } finally {
      setLoadingReports(false);
    }
  };

  const loadCampaignPeople = async () => {
    try {
      setLoadingPeople(true);
      const data = await peopleService.getCampaignPeople(campaign.id);
      setPeople(data);
    } catch {
      // Ignore if offline
    } finally {
      setLoadingPeople(false);
    }
  };

  const loadCampaignActivity = async () => {
    try {
      setLoadingActivity(true);
      const data = await activityService.getLogs({ campaign_id: campaign.id });
      setActivityLogs(data);
    } catch {
      // Ignore
    } finally {
      setLoadingActivity(false);
    }
  };

  useEffect(() => {
    loadAccounts();
    loadCampaignReports();
    loadCampaignPeople();
    loadSenderAccounts();
    loadCampaignActivity();
  }, [campaign.id]);

  const handleUpdateSenderAccount = async (senderAccountId: string) => {
    try {
      setIsUpdatingSender(true);
      await campaignService.updateCampaign(campaign.id, { sender_account_id: senderAccountId || undefined });
      onUpdateCampaign();
      onShowSuccess('Campaign Updated', 'Assigned sender account has been updated.');
    } catch (err: any) {
      onShowError('Update Failed', err.message);
    } finally {
      setIsUpdatingSender(false);
    }
  };

  const handleUpdateSolution = async (solution: MFilterItSolution | null) => {
    try {
      await campaignService.updateCampaign(campaign.id, {
        target_solution: solution?.product_id || '',
        solution_id: solution?.product_id || '',
        solution_title: solution?.solution_title || '',
        target_pillar: solution?.trust_pillar || '',
        solution_url: solution?.url || '',
      });
      onUpdateCampaign();
      onShowSuccess('Solution Updated', solution ? `Target solution set to "${solution.solution_title}".` : 'Switched to Auto-Match across all 18 solutions.');
    } catch (err: any) {
      onShowError('Update Failed', err.message);
    }
  };

  const handleAddAccount = async (data: {
    company_name: string;
    website: string;
    country: string;
    industry: string;
    company_size: string;
  }) => {
    await campaignService.createTargetAccount(campaign.id, data);
    await loadAccounts();
    onShowSuccess('Target Account Added', `"${data.company_name}" has been registered.`);
  };

  const handleImportCsv = async (
    items: Array<{
      company_name: string;
      website: string;
      country: string;
      industry: string;
      company_size: string;
    }>
  ) => {
    let imported = 0;
    for (const item of items) {
      try {
        await campaignService.createTargetAccount(campaign.id, item);
        imported++;
      } catch (e) {
        // Continue on duplicates
      }
    }
    await loadAccounts();
    onShowSuccess('CSV Import Complete', `Imported ${imported} target accounts to this campaign.`);
  };

  const confirmDeleteAccount = async () => {
    if (!accountToDelete) return;
    try {
      await campaignService.deleteTargetAccount(accountToDelete.id);
      setAccountToDelete(null);
      await loadAccounts();
      await loadCampaignReports();
      onShowSuccess('Account Removed', 'Target account deleted.');
    } catch (err: any) {
      onShowError('Delete Failed', err.message);
    }
  };

  const handleResearchAccount = async (acc: TargetAccount) => {
    const companyName = acc.company_name || acc.companyName;
    setResearchingAccountId(acc.id);
    try {
      const rep = await researchService.startAccountResearch(acc.id);
      await loadAccounts();
      await loadCampaignReports();
      setActiveModalReport(rep);
      onShowSuccess('Research Complete', `Intelligence dossier compiled for ${companyName}.`);
    } catch (err: any) {
      onShowError('Research Failed', err.message || `Unable to research ${companyName}`);
    } finally {
      setResearchingAccountId(null);
    }
  };

  const handleViewReport = async (acc: TargetAccount) => {
    try {
      const history = await researchService.getAccountResearchHistory(acc.id);
      if (history && history.length > 0) {
        const full = await researchService.getResearchReport(history[0].id);
        setActiveModalReport(full);
      } else {
        await handleResearchAccount(acc);
      }
    } catch (err: any) {
      onShowError('Report Load Error', err.message);
    }
  };

  const handleRerunModalReport = async (reportId: string) => {
    try {
      const updated = await researchService.rerunResearch(reportId);
      setActiveModalReport(updated);
      await loadAccounts();
      await loadCampaignReports();
      onShowSuccess('Research Refreshed', `Dossier updated for ${updated.company_name}.`);
    } catch (err: any) {
      onShowError('Rerun Failed', err.message);
    }
  };

  const handleResearchAllPending = async () => {
    const pending = accounts.filter((a) => (a.research_status || 'not_started') !== 'completed');
    if (pending.length === 0) {
      onShowSuccess('All Researched', 'All accounts in this campaign have already been researched.');
      return;
    }
    for (const acc of pending) {
      await handleResearchAccount(acc);
    }
  };

  const handleResearchPeople = async (accountId?: string) => {
    // If no specific account, research for all accounts that have been researched but have no people
    const targetAccounts = accountId 
      ? accounts.filter(a => a.id === accountId)
      : accounts.filter(a => a.research_status === 'completed');

    if (targetAccounts.length === 0) {
      onShowError('Research Required', 'Please research target accounts first to identify company context.');
      return;
    }

    setLoadingPeople(true);
    try {
      let totalFound = 0;
      for (const acc of targetAccounts) {
        const { people: found } = await peopleService.startPeopleResearch(acc.id);
        totalFound += found.length;
      }
      await loadCampaignPeople();
      onShowSuccess('People Research Complete', `Discovered ${totalFound} new leadership contacts across target accounts.`);
      setActiveTab('people');
    } catch (err: any) {
      onShowError('People Research Failed', err.message);
    } finally {
      setLoadingPeople(false);
    }
  };

  const arr = (v: any): string[] => Array.isArray(v) ? v.map(String) : v ? String(v).split(',').map(x => x.trim()).filter(Boolean) : [];
  const geographies = arr(campaign.target_geography || campaign.targetGeography);
  const industries = arr(campaign.target_industries || campaign.targetIndustries);
  const sizes = arr(campaign.company_sizes || campaign.companySize);
  const roles = arr(campaign.target_job_titles || campaign.targetJobTitles);
  const createdAt = campaign.created_at || campaign.createdAt || '';
  const updatedAt = campaign.updated_at || campaign.updatedAt || '';

  const researchedAccountsCount = accounts.filter((a) => a.research_status === 'completed').length;

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Back Button & Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#ECE4F3]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="p-2 rounded-lg text-[#5E5870] hover:text-[#1C1726] hover:bg-white border border-[#ECE4F3] transition-colors"
            aria-label="Back to campaigns"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold text-[#1C1726] tracking-tight">
                {campaign.name}
              </h2>
              <span className="text-[11px] font-mono text-[#530093] bg-[#530093]/10 px-2 py-0.5 rounded-sm capitalize">
                {campaign.status}
              </span>
            </div>
            <p className="text-xs text-[#5E5870] mt-0.5 max-w-2xl line-clamp-1">
              {campaign.description}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setIsBulkEngineOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-[#530093] to-[#A21094] hover:opacity-95 shadow-sm rounded-lg transition-all whitespace-nowrap"
          >
            <Layers className="w-3.5 h-3.5 text-[#FFCC29]" />
            <span>Bulk Campaign Engine</span>
          </button>
          <button
            type="button"
            onClick={() => setIsImageModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#530093] bg-[#FAF8FC] hover:bg-[#ECE4F3] border border-[#ECE4F3] rounded-lg transition-colors whitespace-nowrap"
          >
            <ImageIcon className="w-3.5 h-3.5 text-[#A21094]" />
            <span>AI Images</span>
          </button>
          <button
            type="button"
            onClick={() => setDeleteCampaignModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete Campaign</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-[#ECE4F3] pb-px overflow-x-auto">
        {[
          { key: 'overview', label: 'Overview', icon: Target },
          { key: 'icp', label: 'ICP Profile', icon: FileText },
          { key: 'accounts', label: `Target Accounts (${accounts.length})`, icon: Building2 },
          { key: 'research', label: `Research (${reports.length})`, icon: Search },
          { key: 'people', label: `Decision Makers (${people.length})`, icon: Users },
          { key: 'outreach', label: 'Outreach', icon: Send },
          { key: 'activity', label: 'Activity', icon: Bot },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key as CampaignTabKey)}
              className={`flex items-center gap-2 px-4 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                active
                  ? 'border-[#530093] text-[#530093] font-semibold'
                  : 'border-transparent text-[#5E5870] hover:text-[#1C1726]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Metadata Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-xl border border-[#ECE4F3] bg-white space-y-1.5">
              <span className="text-[11px] font-semibold text-[#5E5870] uppercase tracking-wider block">
                Objective
              </span>
              <p className="text-sm font-semibold text-[#1C1726] capitalize">
                {String(campaign.objective || 'demand_generation').replace(/_/g, ' ')}
              </p>
            </div>

            <div className="p-5 rounded-xl border border-[#ECE4F3] bg-white space-y-1.5">
              <span className="text-[11px] font-semibold text-[#5E5870] uppercase tracking-wider block">
                Target Accounts
              </span>
              <p className="text-sm font-bold font-mono text-[#530093]">
                {accounts.length} registered
              </p>
            </div>

            <div className="p-5 rounded-xl border border-[#ECE4F3] bg-white space-y-1.5">
              <span className="text-[11px] font-semibold text-[#5E5870] uppercase tracking-wider block">
                Researched Accounts
              </span>
              <p className="text-sm font-bold font-mono text-emerald-700">
                {researchedAccountsCount} / {accounts.length}
              </p>
            </div>

            <div className="p-5 rounded-xl border border-[#ECE4F3] bg-white space-y-1.5">
              <span className="text-[11px] font-semibold text-[#5E5870] uppercase tracking-wider block">
                Timestamps
              </span>
              <div className="text-[11px] text-[#5E5870] space-y-0.5">
                <div>Created: <span className="font-mono text-[#1C1726]">{createdAt ? new Date(createdAt).toLocaleDateString() : '—'}</span></div>
                <div>Updated: <span className="font-mono text-[#1C1726]">{updatedAt ? new Date(updatedAt).toLocaleDateString() : '—'}</span></div>
              </div>
            </div>

            <div className="p-5 rounded-xl border border-[#ECE4F3] bg-white space-y-1.5 md:col-span-2 lg:col-span-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[#5E5870] uppercase tracking-wider block">
                  Campaign Sender Account
                </span>
                <span className="text-[10px] text-blue-600 font-medium bg-blue-50 px-2 py-0.5 rounded border border-blue-100">
                  Phase 7 Outlook Integration
                </span>
              </div>
              <div className="flex items-center gap-3 pt-1">
                <div className="relative flex-1 max-w-md">
                  <select
                    value={campaign.sender_account_id || ''}
                    onChange={(e) => handleUpdateSenderAccount(e.target.value)}
                    disabled={isUpdatingSender}
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-[#ECE4F3] bg-white text-[#1C1726] focus:border-[#530093] focus:outline-none appearance-none disabled:opacity-50"
                  >
                    <option value="">No sender account assigned</option>
                    {senderAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.display_name} ({acc.email_address})
                      </option>
                    ))}
                  </select>
                  <Mail className="w-3.5 h-3.5 text-[#5E5870] absolute left-3 top-1/2 -translate-y-1/2" />
                </div>
                {isUpdatingSender && <Loader2 className="w-4 h-4 text-[#530093] animate-spin" />}
                {!campaign.sender_account_id && (
                  <p className="text-[11px] text-amber-600 font-medium">
                    Please assign a sender account to enable outreach sending.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Target mFilterIt Solution (18 Catalog Solutions) */}
          <div className="p-5 rounded-xl border border-purple-200 bg-purple-50/40 space-y-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1726]">
                <ShieldCheckIcon className="w-4 h-4 text-[#530093]" />
                Target mFilterIt Solution (18 Official Solutions)
              </span>
              <button
                type="button"
                onClick={() => setIsChangeSolutionOpen(true)}
                className="px-3.5 py-1.5 text-xs font-bold text-[#530093] bg-white hover:bg-purple-100 border border-purple-200 rounded-lg transition-colors shadow-xs"
              >
                Change Solution
              </button>
            </div>

            {campaign.target_solution || campaign.solution_title ? (
              <div className="bg-white p-4 rounded-xl border border-purple-100 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-purple-100 text-[#530093] border border-purple-200">
                      {campaign.target_pillar || 'Media Trust'}
                    </span>
                    <strong className="text-sm font-bold text-[#1C1726]">
                      {campaign.solution_title || campaign.target_solution}
                    </strong>
                  </div>
                  {campaign.solution_url && (
                    <a
                      href={campaign.solution_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] text-[#530093] hover:underline inline-flex items-center gap-1 font-semibold"
                    >
                      <span>Verify Official Documentation on mfilterit.com</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <div className="text-xs text-[#5E5870] bg-[#FAF8FC] px-3 py-1.5 rounded-lg border border-[#ECE4F3] shrink-0">
                  Targeted for AI qualification & personalized email pitches
                </div>
              </div>
            ) : (
              <div className="bg-white p-4 rounded-xl border border-dashed border-[#ECE4F3] flex items-center justify-between">
                <div className="flex items-center gap-2.5 text-xs text-[#5E5870]">
                  <Sparkles className="w-4 h-4 text-[#A21094]" />
                  <span>Auto-Matching across all 18 solutions based on account signals. Click to lock a specific product.</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsChangeSolutionOpen(true)}
                  className="text-xs font-semibold text-[#530093] hover:underline whitespace-nowrap"
                >
                  Select Specific Solution
                </button>
              </div>
            )}
          </div>

          {/* Details Specification Box */}
          <div className="p-6 rounded-xl border border-[#ECE4F3] bg-white space-y-5">
            <div>
              <h3 className="text-xs font-semibold text-[#5E5870] uppercase tracking-wider mb-1.5">
                Campaign Description
              </h3>
              <p className="text-sm text-[#1C1726] leading-relaxed">
                {campaign.description}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-[#ECE4F3]">
              <div>
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1726] mb-2">
                  <Globe2 className="w-3.5 h-3.5 text-[#530093]" />
                  Target Geography
                </span>
                <div className="flex flex-wrap gap-1">
                  {geographies.length > 0 ? (
                    geographies.map((g) => (
                      <span key={g} className="text-[11px] px-2 py-0.5 bg-[#FAF8FC] border border-[#ECE4F3] rounded text-[#1C1726]">
                        {g}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-[#5E5870]">Unspecified</span>
                  )}
                </div>
              </div>

              <div>
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1726] mb-2">
                  <Briefcase className="w-3.5 h-3.5 text-[#530093]" />
                  Target Industries
                </span>
                <div className="flex flex-wrap gap-1">
                  {industries.length > 0 ? (
                    industries.map((i) => (
                      <span key={i} className="text-[11px] px-2 py-0.5 bg-[#FAF8FC] border border-[#ECE4F3] rounded text-[#1C1726]">
                        {i}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-[#5E5870]">Unspecified</span>
                  )}
                </div>
              </div>

              <div>
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1726] mb-2">
                  <Users className="w-3.5 h-3.5 text-[#530093]" />
                  Company Sizes
                </span>
                <div className="flex flex-wrap gap-1">
                  {sizes.length > 0 ? (
                    sizes.map((s) => (
                      <span key={s} className="text-[11px] px-2 py-0.5 bg-[#FAF8FC] border border-[#ECE4F3] rounded text-[#1C1726]">
                        {s}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-[#5E5870]">Unspecified</span>
                  )}
                </div>
              </div>

              <div>
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1726] mb-2">
                  <Award className="w-3.5 h-3.5 text-[#530093]" />
                  Target Roles
                </span>
                <div className="flex flex-wrap gap-1">
                  {roles.length > 0 ? (
                    roles.map((r) => (
                      <span key={r} className="text-[11px] px-2 py-0.5 bg-[#FAF8FC] border border-[#ECE4F3] rounded text-[#1C1726]">
                        {r}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-[#5E5870]">Unspecified</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

          {/* TAB 2: ICP PROFILE (Connected to this campaign) */}
      {activeTab === 'icp' && (
        <IcpBuilderView
          campaignId={campaign.id}
          onShowSuccess={onShowSuccess}
        />
      )}

      {/* TAB 3: TARGET ACCOUNTS (Connected to this campaign) */}
      {activeTab === 'accounts' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-[#1C1726]">
                Target Accounts for {campaign.name}
              </h3>
              <p className="text-xs text-[#5E5870]">
                Companies in this campaign. Saved in the database.
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setIsCsvImportOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1C1726] bg-white hover:bg-[#FAF8FC] border border-[#ECE4F3] rounded-lg transition-colors shadow-xs"
              >
                <Upload className="w-3.5 h-3.5 text-[#530093]" />
                <span>Import Accounts (CSV)</span>
              </button>

              <button
                type="button"
                onClick={() => setIsAddAccountOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#530093] hover:bg-[#3A0068] rounded-lg transition-colors shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Account</span>
              </button>
            </div>
          </div>

          {loadingAccounts ? (
            <LoadingState message="Loading target accounts..." />
          ) : accounts.length === 0 ? (
            <EmptyState
              icon={Building2}
              title="No target accounts added yet."
              description="Add target accounts manually or import a CSV list to start tracking accounts for this campaign."
              actionText="Add Target Account"
              onAction={() => setIsAddAccountOpen(true)}
              secondaryActionText="Import Accounts"
              onSecondaryAction={() => setIsCsvImportOpen(true)}
            />
          ) : (
            <div className="rounded-xl border border-[#ECE4F3] bg-white overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF8FC] border-b border-[#ECE4F3] text-[#5E5870] font-medium">
                    <tr>
                      <th className="py-3 px-4">Company Name</th>
                      <th className="py-3 px-4">Website</th>
                      <th className="py-3 px-4">Country</th>
                      <th className="py-3 px-4">Industry</th>
                      <th className="py-3 px-4">Research Status</th>
                      <th className="py-3 px-4">Intelligence Actions</th>
                      <th className="py-3 px-4 text-right">Delete</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECE4F3]">
                    {accounts.map((acc) => {
                      const companyName = acc.company_name || acc.companyName;
                      const isResearchingThis = researchingAccountId === acc.id;
                      const resStatus = acc.research_status || 'not_started';

                      return (
                        <tr key={acc.id} className="hover:bg-[#FAF8FC]/60 transition-colors">
                          <td className="py-3 px-4 font-semibold text-[#1C1726]">
                            <div className="flex items-center gap-2">
                              <div className="w-6 h-6 rounded bg-[#530093]/10 text-[#530093] flex items-center justify-center font-bold text-[10px]">
                                {companyName?.charAt(0).toUpperCase()}
                              </div>
                              <span>{companyName}</span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-[#5E5870] font-mono text-[11px]">
                            {acc.website ? (
                              <a
                                href={acc.website.startsWith('http') ? acc.website : `https://${acc.website}`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[#530093] hover:underline inline-flex items-center gap-1"
                              >
                                <span className="truncate max-w-[140px]">{acc.website}</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="py-3 px-4 text-[#5E5870]">{acc.country || '—'}</td>
                          <td className="py-3 px-4 text-[#5E5870]">{acc.industry || '—'}</td>
                          <td className="py-3 px-4">
                            {isResearchingThis ? (
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#530093] bg-[#530093]/10 px-2 py-0.5 rounded-md border border-[#530093]/20">
                                <Loader2 className="w-3 h-3 animate-spin" />
                                <span>Researching...</span>
                              </span>
                            ) : resStatus === 'completed' ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                                <span>Researched</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5E5870] bg-[#FAF8FC] px-2 py-0.5 rounded-md border border-[#ECE4F3]">
                                <span>Not Researched</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {resStatus === 'completed' ? (
                              <button
                                type="button"
                                onClick={() => handleViewReport(acc)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#530093] hover:bg-[#3A0068] rounded-md transition-colors shadow-xs"
                              >
                                <FileText className="w-3 h-3" />
                                <span>View Dossier</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleResearchAccount(acc)}
                                disabled={isResearchingThis}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#530093] hover:bg-[#3A0068] rounded-md transition-colors shadow-xs disabled:opacity-50"
                              >
                                {isResearchingThis ? (
                                  <>
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                    <span>Researching...</span>
                                  </>
                                ) : (
                                  <>
                                    <Sparkles className="w-3 h-3 text-[#FFCC29]" />
                                    <span>Research</span>
                                  </>
                                )}
                              </button>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => setAccountToDelete(acc)}
                              className="p-1 rounded-md text-[#5E5870] hover:text-red-600 hover:bg-red-50 transition-colors"
                              title="Delete account"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: RESEARCH (Campaign Intelligence & Research Hub) */}
      {activeTab === 'research' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <h3 className="text-base font-bold text-[#1C1726]">
                  Campaign Intelligence & Account Dossiers
                </h3>
                <span className="text-[10px] font-mono text-[#530093] bg-[#530093]/10 px-2 py-0.5 rounded-sm">
                  {reports.length} Verified Dossiers
                </span>
              </div>
              <p className="text-xs text-[#5E5870]">
                Autonomous intelligence generated for target accounts in this campaign.
              </p>
            </div>

            {accounts.length > 0 && researchedAccountsCount < accounts.length && (
              <button
                type="button"
                onClick={handleResearchAllPending}
                disabled={researchingAccountId !== null}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#530093] hover:bg-[#3A0068] rounded-lg transition-colors shadow-xs disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#FFCC29]" />
                <span>Research All Pending Accounts</span>
              </button>
            )}
          </div>

          {loadingReports ? (
            <LoadingState message="Loading campaign intelligence reports..." />
          ) : reports.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No company research compiled for this campaign yet."
              description="Trigger autonomous research on your target accounts to discover verified brand signals, digital ad spend indicators, and mFilterIt solution relevance."
              actionText={accounts.length > 0 ? "Research First Account" : "Add Accounts First"}
              onAction={accounts.length > 0 ? () => handleResearchAccount(accounts[0]) : () => setIsAddAccountOpen(true)}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {reports.map((rep) => (
                <div
                  key={rep.id}
                  className="p-5 rounded-xl border border-[#ECE4F3] bg-white space-y-3 shadow-xs hover:border-[#530093]/40 transition-colors flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-[#530093]" />
                        <h4 className="text-sm font-bold text-[#1C1726]">
                          {rep.company_name}
                        </h4>
                      </div>
                      <span className="text-[10px] font-mono text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 uppercase font-semibold">
                        Verified
                      </span>
                    </div>

                    <p className="text-xs text-[#5E5870] line-clamp-3 leading-relaxed">
                      {rep.summary || 'Verified account research dossier.'}
                    </p>

                    {Array.isArray(rep.mfilterit_relevance?.potential_solution_areas) && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {rep.mfilterit_relevance.potential_solution_areas.map((sol, idx) => (
                          <span key={idx} className="text-[10px] px-2 py-0.5 bg-[#530093]/10 text-[#530093] rounded font-medium">
                            {sol}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-[#ECE4F3] flex items-center justify-between text-xs">
                    <span className="text-[11px] text-[#5E5870]">
                      {rep.sources?.length || 0} citations • {rep.findings?.length || 0} findings
                    </span>

                    <button
                      type="button"
                      onClick={() => setActiveModalReport(rep)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#530093] hover:bg-[#3A0068] rounded-lg transition-colors shadow-xs"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>View Full Dossier</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: PEOPLE (Decision Makers discovered for this campaign) */}
      {activeTab === 'people' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <h3 className="text-base font-bold text-[#1C1726]">
                  Discovered Decision Makers
                </h3>
                <span className="text-[10px] font-mono text-[#530093] bg-[#530093]/10 px-2 py-0.5 rounded-sm">
                  {people.length} Leadership Contacts
                </span>
              </div>
              <p className="text-xs text-[#5E5870]">
                Verified professionals matching campaign ICP criteria across all target accounts.
              </p>
            </div>
          </div>

          {loadingPeople ? (
            <LoadingState message="Autonomous People Research Agent is active..." />
          ) : people.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No decision makers discovered for this campaign yet."
              description="Use the Decision Maker Research Agent or trigger research from the Accounts tab to identify budget holders and influencers."
              actionText="Research Decision Makers"
              onAction={() => handleResearchPeople()}
            />
          ) : (
            <div className="rounded-xl border border-[#ECE4F3] bg-white overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF8FC] border-b border-[#ECE4F3] text-[#5E5870] font-medium">
                    <tr>
                      <th className="py-3 px-4">Name & Title</th>
                      <th className="py-3 px-4">Company</th>
                      <th className="py-3 px-4">Department</th>
                      <th className="py-3 px-4">ICP Match</th>
                      <th className="py-3 px-4">Verification</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECE4F3]">
                    {people.map((p) => (
                      <tr key={p.id} className="hover:bg-[#FAF8FC]/60 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-lg bg-[#530093]/10 text-[#530093] flex items-center justify-center font-bold text-xs shrink-0">
                              {p.full_name?.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <span className="font-bold text-[#1C1726] block">
                                {p.full_name}
                              </span>
                              <span className="text-[11px] text-[#5E5870]">
                                {p.current_job_title}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-[#1C1726] font-medium">
                          {p.company_name || 'Target Account'}
                        </td>
                        <td className="py-3 px-4 text-[#5E5870]">
                          {p.department || 'Marketing'}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1 text-[10px]">
                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 font-medium">
                              Match: ✓
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] uppercase font-mono px-2 py-0.5 rounded font-semibold ${
                              p.verification_status === 'verified'
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}
                          >
                            {String(p.verification_status || 'unverified').replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setActivePersonForEmail(p.id);
                                setIsEmailModalOpen(true);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#530093] bg-white hover:bg-[#FAF8FC] border border-[#ECE4F3] rounded-md transition-colors"
                            >
                              <Mail className="w-3 h-3" />
                              <span>Draft</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedPerson(p)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#530093] hover:bg-[#530093]/5 rounded-md transition-colors"
                            >
                              <FileText className="w-3 h-3" />
                              <span>Dossier</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: OUTREACH (Phase 6 AI Drafts) */}
      {activeTab === 'outreach' && (
        <OutreachWorkspace campaignId={campaign.id} />
      )}
      {/* TAB 6: ACTIVITY (Real Campaign Activity Log) */}
      {activeTab === 'activity' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[#1C1726]">Campaign Execution Events</h3>
            <button 
              onClick={loadCampaignActivity}
              className="p-1.5 hover:bg-[#FAF8FC] rounded-md text-[#5E5870] transition-colors"
            >
              <RotateCcw className={`w-4 h-4 ${loadingActivity ? 'animate-spin' : ''}`} />
            </button>
          </div>
          {loadingActivity && activityLogs.length === 0 ? (
            <div className="py-20 flex justify-center">
              <Loader2 className="w-8 h-8 animate-spin text-[#530093]" />
            </div>
          ) : activityLogs.length === 0 ? (
            <EmptyState
              icon={Bot}
              title="No execution events for this campaign yet."
              description="Autonomous agent runs, tool calls, and data enrichment traces for this campaign will log here as they execute."
            />
          ) : (
            <ActivityLog logs={activityLogs} />
          )}
        </div>
      )}

      {/* Modals */}
      <AddAccountModal
        isOpen={isAddAccountOpen}
        campaignId={campaign.id}
        onClose={() => setIsAddAccountOpen(false)}
        onSave={handleAddAccount}
      />

      <CsvImportModal
        isOpen={isCsvImportOpen}
        campaignId={campaign.id}
        onClose={() => setIsCsvImportOpen(false)}
        onImport={handleImportCsv}
      />

      {/* Campaign Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={deleteCampaignModal}
        title="Delete ABM Campaign?"
        message={`Are you sure you want to delete "${campaign.name}"? All associated ICP profiles and target accounts linked to this campaign will be permanently removed.`}
        confirmText="Yes, Delete Campaign"
        cancelText="Cancel"
        isDestructive={true}
        onConfirm={() => {
          setDeleteCampaignModal(false);
          onDeleteCampaign(campaign.id);
        }}
        onCancel={() => setDeleteCampaignModal(false)}
      />

      {/* Account Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={accountToDelete !== null}
        title="Remove Target Account?"
        message={`Remove "${accountToDelete?.company_name || accountToDelete?.companyName}" from this campaign?`}
        confirmText="Remove Account"
        cancelText="Cancel"
        isDestructive={true}
        onConfirm={confirmDeleteAccount}
        onCancel={() => setAccountToDelete(null)}
      />

      {/* Research Report Modal */}
      <ResearchReportModal
        isOpen={activeModalReport !== null}
        report={activeModalReport}
        onClose={() => setActiveModalReport(null)}
        onRerun={handleRerunModalReport}
      />

      {/* Person Intelligence Modal */}
      <PersonIntelligenceModal
        isOpen={selectedPerson !== null}
        person={selectedPerson}
        onClose={() => setSelectedPerson(null)}
        onUpdateStatus={async (id, status) => {
          await peopleService.updatePerson(id, { verification_status: status });
          await loadCampaignPeople();
        }}
      />

      {/* Email Draft Modal */}
      <EmailDraftModal
        isOpen={isEmailModalOpen}
        personId={activePersonForEmail}
        onClose={() => {
          setIsEmailModalOpen(false);
          setActivePersonForEmail(null);
        }}
        onStatusChange={() => {
          loadCampaignPeople();
        }}
      />

      {/* Bulk Campaign Engine Modal */}
      <BulkCampaignEngineModal
        campaignId={campaign.id}
        campaignName={campaign.name}
        isOpen={isBulkEngineOpen}
        onClose={() => setIsBulkEngineOpen(false)}
        onShowSuccess={onShowSuccess}
        onShowError={onShowError}
      />

      {/* Campaign AI Image Generator Modal */}
      <CampaignImageGeneratorModal
        campaignId={campaign.id}
        industry={industries[0] || 'BFSI'}
        isOpen={isImageModalOpen}
        onClose={() => setIsImageModalOpen(false)}
        onImageApproved={(imgUrl) => {
          onShowSuccess('AI Visual Approved', 'Branded campaign creative attached to email outreach templates.');
          setIsImageModalOpen(false);
        }}
      />

      {/* 18-Solution Selector Modal */}
      <SolutionSelectorModal
        isOpen={isChangeSolutionOpen}
        onClose={() => setIsChangeSolutionOpen(false)}
        selectedSolutionId={campaign.target_solution || campaign.solution_id}
        selectedSolutionTitle={campaign.solution_title}
        onConfirm={handleUpdateSolution}
        title="Update Campaign Target mFilterIt Solution"
        subtitle="Choose from all 18 official mFilterIt catalog solutions across Media Trust, Brand Trust, and Financial Trust."
      />
    </div>
  );
};
