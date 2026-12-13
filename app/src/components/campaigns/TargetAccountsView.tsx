import React, { useState, useEffect } from 'react';
import {
  Building2,
  Search,
  Plus,
  Upload,
  Trash2,
  ExternalLink,
  Globe2,
  Sparkles,
  Loader2,
  FileText,
  History,
  RotateCcw,
  X,
  Users,
  UserCheck,
} from 'lucide-react';
import { TargetAccount, Campaign } from '../../types/campaign';
import { ResearchReport, ResearchHistoryItem } from '../../types/research';
import { Person } from '../../types/people';
import { researchService } from '../../services/researchService';
import { peopleService } from '../../services/peopleService';
import { apiClient } from '../../services/apiClient';
import { EmptyState } from '../common/EmptyState';
import { AddAccountModal } from './AddAccountModal';
import { CsvImportModal } from './CsvImportModal';
import { ConfirmationModal } from '../common/ConfirmationModal';
import { ResearchReportModal } from '../research/ResearchReportModal';
import { PersonIntelligenceModal } from '../research/PersonIntelligenceModal';

interface TargetAccountsViewProps {
  accounts: TargetAccount[];
  campaigns: Campaign[];
  initialStatusFilter?: string;
  onAddAccount: (campaignId: string, data: {
    company_name: string;
    website: string;
    country: string;
    industry: string;
    company_size: string;
  }) => Promise<void>;
  onImportCsv: (campaignId: string, items: Array<{
    company_name: string;
    website: string;
    country: string;
    industry: string;
    company_size: string;
  }>) => Promise<void>;
  onDeleteAccount: (id: string) => Promise<void>;
  onCreateCampaign: () => void;
  onRunResearch?: () => void;
  onAccountUpdated?: () => void;
  onShowSuccess?: (title: string, message?: string) => void;
  onShowError?: (title: string, message?: string) => void;
}

export const TargetAccountsView: React.FC<TargetAccountsViewProps> = ({
  accounts,
  campaigns,
  initialStatusFilter,
  onAddAccount,
  onImportCsv,
  onDeleteAccount,
  onCreateCampaign,
  onAccountUpdated,
  onShowSuccess,
  onShowError,
}) => {
  const [search, setSearch] = useState('');
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>(campaigns[0]?.id || '');
  const [isAddAccountOpen, setIsAddAccountOpen] = useState(false);
  const [isCsvImportOpen, setIsCsvImportOpen] = useState(false);
  const [accountToDelete, setAccountToDelete] = useState<TargetAccount | null>(null);

  const [statusFilter, setStatusFilter] = useState<string>(initialStatusFilter || 'all');

  // Company Research states
  const [researchingAccountId, setResearchingAccountId] = useState<string | null>(null);
  const [activeReport, setActiveReport] = useState<ResearchReport | null>(null);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);

  // People Research states
  const [researchingPeopleAccountId, setResearchingPeopleAccountId] = useState<string | null>(null);
  const isResearchingPeople = !!researchingPeopleAccountId;
  const [accountPeopleMap, setAccountPeopleMap] = useState<Record<string, Person[]>>({});
  const [activePeopleAccount, setActivePeopleAccount] = useState<TargetAccount | null>(null);
  const [activePeopleList, setActivePeopleList] = useState<Person[]>([]);
  const [loadingActivePeople, setLoadingActivePeople] = useState(false);
  const [selectedPerson, setSelectedPerson] = useState<Person | null>(null);

  // History state
  const [historyModalAccount, setHistoryModalAccount] = useState<TargetAccount | null>(null);
  const [accountHistory, setAccountHistory] = useState<ResearchHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Load decision makers count for accounts
  const loadPeopleForAccounts = async () => {
    try {
      const allPeople = await peopleService.getAllPeople();
      const map: Record<string, Person[]> = {};
      for (const p of allPeople) {
        if (!map[p.target_account_id]) map[p.target_account_id] = [];
        map[p.target_account_id].push(p);
      }
      setAccountPeopleMap(map);
    } catch {
      // Ignore initial load error
    }
  };

  useEffect(() => {
    loadPeopleForAccounts();
  }, [accounts]);

  const filtered = accounts.filter((a) => {
    const name = a.company_name || a.companyName || '';
    const ind = a.industry || '';
    const country = a.country || '';
    const status = a.status || '';
    const qualStatus = a.qualification_status || '';
    const q = search.toLowerCase();
    
    const matchesSearch = name.toLowerCase().includes(q) || ind.toLowerCase().includes(q) || country.toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'all' || status === statusFilter || qualStatus === statusFilter;
    
    return matchesSearch && matchesStatus;
  });

  const activeCampaignId = selectedCampaignId || campaigns[0]?.id || '';

  const handleConfirmDelete = async () => {
    if (!accountToDelete) return;
    await onDeleteAccount(accountToDelete.id);
    setAccountToDelete(null);
  };

  // Bulk actions states & handlers
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>([]);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number; actionName: string } | null>(null);

  const isAllSelected = filtered.length > 0 && filtered.every((a) => selectedAccountIds.includes(a.id));
  const isSomeSelected = selectedAccountIds.length > 0 && !isAllSelected;

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedAccountIds(filtered.map((a) => a.id));
    } else {
      setSelectedAccountIds([]);
    }
  };

  const handleToggleSelect = (id: string) => {
    setSelectedAccountIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleBatchResearch = async () => {
    if (selectedAccountIds.length === 0 || isBatchRunning) return;
    setIsBatchRunning(true);
    let successCount = 0;
    for (let i = 0; i < selectedAccountIds.length; i++) {
      const id = selectedAccountIds[i];
      const acc = accounts.find((a) => a.id === id);
      const name = acc?.company_name || acc?.companyName || 'Account';
      setBatchProgress({ current: i + 1, total: selectedAccountIds.length, actionName: `Researching ${name}` });
      try {
        await researchService.startAccountResearch(id);
        successCount++;
      } catch (err) {
        // Continue batch
      }
    }
    setIsBatchRunning(false);
    setBatchProgress(null);
    setSelectedAccountIds([]);
    if (onAccountUpdated) onAccountUpdated();
    if (onShowSuccess) {
      onShowSuccess('Batch Research Complete', `Successfully researched ${successCount} of ${selectedAccountIds.length} accounts.`);
    }
  };

  const handleBatchMoveToOutreach = async () => {
    if (selectedAccountIds.length === 0 || isBatchRunning) return;
    setIsBatchRunning(true);
    let successCount = 0;
    for (let i = 0; i < selectedAccountIds.length; i++) {
      const id = selectedAccountIds[i];
      const acc = accounts.find((a) => a.id === id);
      const name = acc?.company_name || acc?.companyName || 'Account';
      setBatchProgress({ current: i + 1, total: selectedAccountIds.length, actionName: `Moving ${name} to Outreach` });
      try {
        await apiClient(`/api/accounts/${id}`, {
          method: 'PUT',
          body: JSON.stringify({ status: 'OUTREACH_READY' }),
        });
        successCount++;
      } catch (err) {
        // Continue batch
      }
    }
    setIsBatchRunning(false);
    setBatchProgress(null);
    setSelectedAccountIds([]);
    if (onAccountUpdated) onAccountUpdated();
    if (onShowSuccess) {
      onShowSuccess('Batch Outreach Ready', `Moved ${successCount} of ${selectedAccountIds.length} accounts to Outreach Queue.`);
    }
  };

  const handleBatchDelete = async () => {
    if (selectedAccountIds.length === 0 || isBatchRunning) return;
    setIsBatchRunning(true);
    let successCount = 0;
    for (let i = 0; i < selectedAccountIds.length; i++) {
      const id = selectedAccountIds[i];
      const acc = accounts.find((a) => a.id === id);
      const name = acc?.company_name || acc?.companyName || 'Account';
      setBatchProgress({ current: i + 1, total: selectedAccountIds.length, actionName: `Deleting ${name}` });
      try {
        await onDeleteAccount(id);
        successCount++;
      } catch (err) {
        // Continue batch
      }
    }
    setIsBatchRunning(false);
    setBatchProgress(null);
    setSelectedAccountIds([]);
    if (onAccountUpdated) onAccountUpdated();
    if (onShowSuccess) {
      onShowSuccess('Batch Deletion Complete', `Deleted ${successCount} of ${selectedAccountIds.length} accounts.`);
    }
  };

  // Company Research
  const handleResearchAccount = async (account: TargetAccount) => {
    const companyName = account.company_name || account.companyName;
    setResearchingAccountId(account.id);
    try {
      const report = await researchService.startAccountResearch(account.id);
      setActiveReport(report);
      setIsReportModalOpen(true);
      if (onAccountUpdated) onAccountUpdated();
      if (onShowSuccess) {
        onShowSuccess('Company Research Complete', `Intelligence dossier compiled for ${companyName}.`);
      }
    } catch (err: any) {
      if (onShowError) {
        onShowError('Company Research Failed', err.message || `Unable to research ${companyName}.`);
      }
    } finally {
      setResearchingAccountId(null);
    }
  };

  const handleViewReport = async (account: TargetAccount) => {
    try {
      const history = await researchService.getAccountResearchHistory(account.id);
      if (history && history.length > 0) {
        const fullReport = await researchService.getResearchReport(history[0].id);
        setActiveReport(fullReport);
        setIsReportModalOpen(true);
      } else {
        await handleResearchAccount(account);
      }
    } catch (err: any) {
      if (onShowError) {
        onShowError('Could Not Load Dossier', err.message);
      }
    }
  };

  // People Research
  const handleFindDecisionMakers = async (account: TargetAccount) => {
    const companyName = account.company_name || account.companyName;
    setResearchingPeopleAccountId(account.id);
    try {
      const res = await peopleService.startPeopleResearch(account.id, {
        campaign_id: account.campaign_id || account.campaignId,
      });
      await loadPeopleForAccounts();
      if (onAccountUpdated) onAccountUpdated();

      if (res.people && res.people.length > 0) {
        setActivePeopleAccount(account);
        setActivePeopleList(res.people);
      }

      if (onShowSuccess) {
        onShowSuccess(
          'Decision Makers Discovered',
          `Found ${res.people?.length || 0} verified leaders for ${companyName}.`
        );
      }
    } catch (err: any) {
      if (onShowError) {
        onShowError('People Research Failed', err.message || `Unable to research contacts for ${companyName}.`);
      }
    } finally {
      setResearchingPeopleAccountId(null);
    }
  };

  const handleViewPeople = async (account: TargetAccount) => {
    setActivePeopleAccount(account);
    setLoadingActivePeople(true);
    try {
      const list = await peopleService.getAccountPeople(account.id);
      setActivePeopleList(list);
    } catch {
      setActivePeopleList([]);
    } finally {
      setLoadingActivePeople(false);
    }
  };

  const handleOpenHistory = async (account: TargetAccount) => {
    setHistoryModalAccount(account);
    setLoadingHistory(true);
    try {
      const list = await researchService.getAccountResearchHistory(account.id);
      setAccountHistory(list);
    } catch {
      setAccountHistory([]);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleSelectHistoryReport = async (reportId: string) => {
    try {
      const rep = await researchService.getResearchReport(reportId);
      setHistoryModalAccount(null);
      setActiveReport(rep);
      setIsReportModalOpen(true);
    } catch (err: any) {
      if (onShowError) onShowError('Report Load Error', err.message);
    }
  };

  const handleRerunFromModal = async (reportId: string) => {
    try {
      const updated = await researchService.rerunResearch(reportId);
      setActiveReport(updated);
      if (onAccountUpdated) onAccountUpdated();
      if (onShowSuccess) {
        onShowSuccess('Research Updated', `Latest signals retrieved for ${updated.company_name}.`);
      }
    } catch (err: any) {
      if (onShowError) onShowError('Rerun Error', err.message);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h2 className="text-xl font-bold text-[#1C1726] tracking-tight">
              Target Accounts
            </h2>
            <span className="text-[10px] font-mono text-[#530093] bg-[#530093]/10 px-2 py-0.5 rounded-sm">
              Phase 4 Decision Maker Agent Active
            </span>
          </div>
          <p className="text-xs text-[#5E5870]">
            Track enterprise accounts, run autonomous company research, and discover verified decision makers with real sources.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {campaigns.length > 0 && (
            <>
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
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#530093] hover:bg-[#3A0068] rounded-lg transition-colors shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Account</span>
              </button>
            </>
          )}

          {campaigns.length === 0 && (
            <button
              type="button"
              onClick={onCreateCampaign}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#530093] hover:bg-[#3A0068] rounded-lg transition-colors whitespace-nowrap shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Create Campaign First</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter & Search Bar */}
      {accounts.length > 0 && (
        <div className="flex items-center gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#5E5870] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search target accounts by name, industry..."
              className="w-full pl-9 pr-3.5 py-2 text-xs rounded-lg border border-[#ECE4F3] bg-white text-[#1C1726] placeholder-[#5E5870]/60 focus:border-[#530093] focus:outline-none transition-colors"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-[#ECE4F3] bg-white text-[#1C1726] focus:border-[#530093] focus:outline-none transition-colors"
          >
            <option value="all">All Statuses</option>
            <option value="DISCOVERED">Discovered</option>
            <option value="RESEARCHING">Researching</option>
            <option value="QUALIFIED">Qualified</option>
            <option value="REVIEW">Review</option>
            <option value="NOT QUALIFIED">Not Qualified</option>
            <option value="OUTREACH_READY">Outreach Ready</option>
            <option value="CONTACTED">Contacted</option>
            <option value="ENGAGED">Engaged</option>
          </select>

          <span className="text-xs text-[#5E5870] font-mono tabular-nums">
            {filtered.length} {filtered.length === 1 ? 'account' : 'accounts'}
          </span>
        </div>
      )}

      {/* Account Table or Empty State */}
      {accounts.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No target accounts added yet."
          description="Target accounts are saved in the database. Add an account manually or import via CSV to run company & decision maker research."
          actionText={campaigns.length > 0 ? "Add Target Account" : "Create ABM Campaign"}
          onAction={campaigns.length > 0 ? () => setIsAddAccountOpen(true) : onCreateCampaign}
          secondaryActionText={campaigns.length > 0 ? "Import CSV" : undefined}
          onSecondaryAction={campaigns.length > 0 ? () => setIsCsvImportOpen(true) : undefined}
        />
      ) : (
        <div className="rounded-xl border border-[#ECE4F3] bg-white overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF8FC] border-b border-[#ECE4F3] text-[#5E5870] font-medium">
                <tr>
                  <th className="py-3 px-3 w-10">
                    <input
                      type="checkbox"
                      checked={isAllSelected}
                      ref={(input) => {
                        if (input) input.indeterminate = isSomeSelected;
                      }}
                      onChange={handleSelectAll}
                      className="rounded border-[#ECE4F3] text-[#530093] focus:ring-[#530093]"
                      aria-label="Select all accounts"
                    />
                  </th>
                  <th className="py-3 px-4">Company Name</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">ICP Qualification</th>
                  <th className="py-3 px-4">Website</th>
                  <th className="py-3 px-4">Country</th>
                  <th className="py-3 px-4">Industry</th>
                  <th className="py-3 px-4">Company Intelligence</th>
                  <th className="py-3 px-4">Decision Makers</th>
                  <th className="py-3 px-4 text-right">Delete</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE4F3]">
                {filtered.map((account) => {
                  const companyName = account.company_name || account.companyName || '—';
                  const website = account.website || '';
                  const isResearchingCompany = researchingAccountId === account.id;
                  const compStatus = account.research_status || 'not_started';
                  const peopleList = accountPeopleMap[account.id] || [];

                  const statusColors: Record<string, string> = {
                    DISCOVERED: 'bg-gray-100 text-gray-700',
                    RESEARCHING: 'bg-blue-100 text-blue-700',
                    QUALIFIED: 'bg-emerald-100 text-emerald-700',
                    REVIEW: 'bg-amber-100 text-amber-700',
                    'NOT QUALIFIED': 'bg-red-100 text-red-700',
                    'OUTREACH READY': 'bg-purple-100 text-purple-700',
                    OUTREACH_READY: 'bg-purple-100 text-purple-700',
                    CONTACTED: 'bg-indigo-100 text-indigo-700',
                    ENGAGED: 'bg-emerald-500 text-white',
                    CONVERTED: 'bg-[#530093] text-white',
                    DISQUALIFIED: 'bg-gray-800 text-white'
                  };

                  return (
                    <tr key={account.id} className="hover:bg-[#FAF8FC]/60 transition-colors">
                      {/* Checkbox */}
                      <td className="py-3 px-3">
                        <input
                          type="checkbox"
                          checked={selectedAccountIds.includes(account.id)}
                          onChange={() => handleToggleSelect(account.id)}
                          className="rounded border-[#ECE4F3] text-[#530093] focus:ring-[#530093]"
                          aria-label={`Select ${companyName}`}
                        />
                      </td>
                      {/* Company Name */}
                      <td className="py-3 px-4 font-semibold text-[#1C1726]">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg bg-[#530093]/10 text-[#530093] flex items-center justify-center font-bold text-xs shrink-0">
                            {companyName.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <span className="block font-bold">{companyName}</span>
                            <span className="text-[10px] text-[#5E5870] font-normal">
                              {account.company_size || 'Size unspecified'}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-tighter ${statusColors[account.status] || 'bg-gray-100 text-gray-700'}`}>
                          {String(account.status || 'DISCOVERED').replace(/_/g, ' ')}
                        </span>
                      </td>

                      {/* ICP Qualification */}
                      <td className="py-3 px-4">
                        {account.qualification_status ? (
                          <div className="flex flex-col gap-0.5">
                            <span className={`text-[10px] font-bold ${account.qualification_status === 'QUALIFIED' ? 'text-emerald-600' : account.qualification_status === 'NOT QUALIFIED' ? 'text-red-600' : 'text-amber-600'}`}>
                              {account.qualification_status === 'QUALIFIED' ? '✓ Qualified' : account.qualification_status === 'NOT QUALIFIED' ? '✕ Not Fit' : '? Review'}
                            </span>
                            {account.qualification_reason && (
                              <span className="text-[9px] text-[#5E5870] line-clamp-1 italic" title={account.qualification_reason}>
                                {account.qualification_reason}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[10px] text-[#A098AE] italic">Not evaluated</span>
                        )}
                      </td>

                      {/* Website */}
                      <td className="py-3 px-4 text-[#5E5870]">
                        {website ? (
                          <a
                            href={website.startsWith('http') ? website : `https://${website}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-[11px] text-[#530093] hover:underline"
                          >
                            <Globe2 className="w-3 h-3 text-[#5E5870]" />
                            <span className="truncate max-w-[130px]">{website}</span>
                          </a>
                        ) : (
                          '—'
                        )}
                      </td>

                      {/* Country & Industry */}
                      <td className="py-3 px-4 text-[#5E5870]">{account.country || '—'}</td>
                      <td className="py-3 px-4 text-[#5E5870]">{account.industry || '—'}</td>

                      {/* Company Intelligence Actions */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          {isResearchingCompany ? (
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#530093] bg-[#530093]/10 px-2 py-0.5 rounded-md border border-[#530093]/20">
                              <Loader2 className="w-3 h-3 animate-spin" />
                              <span>Researching...</span>
                            </span>
                          ) : compStatus === 'completed' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleViewReport(account)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#530093] hover:bg-[#3A0068] rounded-md transition-colors shadow-xs"
                              >
                                <FileText className="w-3 h-3" />
                                <span>View Dossier</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleOpenHistory(account)}
                                className="p-1 rounded-md text-[#5E5870] hover:text-[#1C1726] hover:bg-[#FAF8FC] border border-[#ECE4F3] transition-colors"
                                title="Research History"
                              >
                                <History className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleResearchAccount(account)}
                              disabled={isResearchingCompany}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-[#530093] hover:bg-[#530093]/10 border border-[#530093]/30 rounded-md transition-colors shadow-xs disabled:opacity-50"
                            >
                              <Sparkles className="w-3 h-3 text-[#A21094]" />
                              <span>Research Company</span>
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Decision Makers (Phase 4) Actions */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          {isResearchingPeople ? (
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#530093] bg-[#530093]/10 px-2 py-0.5 rounded-md border border-[#530093]/20">
                              <Loader2 className="w-3 h-3 animate-spin" />
                              <span>Searching Leaders...</span>
                            </span>
                          ) : peopleList.length > 0 ? (
                            <button
                              type="button"
                              onClick={() => handleViewPeople(account)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors shadow-xs"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>View People ({peopleList.length})</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleFindDecisionMakers(account)}
                              disabled={isResearchingPeople}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-white bg-[#530093] hover:bg-[#3A0068] rounded-md transition-colors shadow-xs disabled:opacity-50"
                            >
                              <Users className="w-3 h-3 text-[#FFCC29]" />
                              <span>Find Decision Makers</span>
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Delete */}
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setAccountToDelete(account)}
                          className="p-1.5 rounded-md text-[#5E5870] hover:text-red-600 hover:bg-red-50 transition-colors"
                          title="Delete account"
                          aria-label="Delete account"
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

      {/* Add Account Modal */}
      {activeCampaignId && (
        <AddAccountModal
          isOpen={isAddAccountOpen}
          campaignId={activeCampaignId}
          onClose={() => setIsAddAccountOpen(false)}
          onSave={async (data) => {
            await onAddAccount(activeCampaignId, data);
          }}
        />
      )}

      {/* CSV Import Modal */}
      {activeCampaignId && (
        <CsvImportModal
          isOpen={isCsvImportOpen}
          campaignId={activeCampaignId}
          onClose={() => setIsCsvImportOpen(false)}
          onImport={async (items) => {
            await onImportCsv(activeCampaignId, items);
          }}
        />
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={accountToDelete !== null}
        title="Remove Target Account?"
        message={`Are you sure you want to delete "${accountToDelete?.company_name || accountToDelete?.companyName}"?`}
        confirmText="Remove Account"
        cancelText="Cancel"
        isDestructive={true}
        onConfirm={handleConfirmDelete}
        onCancel={() => setAccountToDelete(null)}
      />

      {/* Research Dossier Modal */}
      <ResearchReportModal
        isOpen={isReportModalOpen}
        report={activeReport}
        onClose={() => setIsReportModalOpen(false)}
        onRerun={handleRerunFromModal}
      />

      {/* Decision Makers List Modal */}
      {activePeopleAccount && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl border border-[#ECE4F3] shadow-2xl max-w-2xl w-full p-6 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-[#ECE4F3] shrink-0">
              <div>
                <h3 className="text-sm font-bold text-[#1C1726]">
                  Decision Makers: {activePeopleAccount.company_name || activePeopleAccount.companyName}
                </h3>
                <p className="text-xs text-[#5E5870]">
                  Verified corporate leadership and marketing leads matching campaign ICP
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActivePeopleAccount(null)}
                className="p-1 rounded text-[#5E5870] hover:text-[#1C1726]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {loadingActivePeople ? (
              <div className="py-8 text-center text-xs text-[#5E5870]">
                <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#530093]" />
                <span>Loading decision makers...</span>
              </div>
            ) : activePeopleList.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#5E5870]">
                No decision makers recorded yet. Click "Find Decision Makers" to search.
              </div>
            ) : (
              <div className="space-y-2.5 overflow-y-auto flex-1 pr-1">
                {activePeopleList.map((person) => (
                  <div
                    key={person.id}
                    className="p-3.5 rounded-xl border border-[#ECE4F3] bg-[#FAF8FC] hover:bg-white flex items-center justify-between gap-3 text-xs transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-[#530093]/10 text-[#530093] flex items-center justify-center font-bold text-xs shrink-0">
                        {person.full_name?.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#1C1726]">{person.full_name}</span>
                          <span
                            className={`text-[9px] uppercase font-mono px-1.5 py-0.5 rounded font-semibold ${
                              person.verification_status === 'verified'
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}
                          >
                            {String(person.verification_status || 'unverified').replace(/_/g, ' ')}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#5E5870]">{person.current_job_title} • {person.department}</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedPerson(person)}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-[#530093] hover:bg-[#3A0068] rounded-md transition-colors shrink-0"
                    >
                      View Dossier
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-3 border-t border-[#ECE4F3] flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => {
                  setActivePeopleAccount(null);
                  handleFindDecisionMakers(activePeopleAccount);
                }}
                disabled={researchingPeopleAccountId !== null}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#530093] hover:underline"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Rerun Decision Maker Search</span>
              </button>

              <button
                type="button"
                onClick={() => setActivePeopleAccount(null)}
                className="px-4 py-1.5 text-xs font-medium text-[#1C1726] bg-white border border-[#ECE4F3] rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Person Intelligence Modal */}
      <PersonIntelligenceModal
        isOpen={selectedPerson !== null}
        person={selectedPerson}
        onClose={() => setSelectedPerson(null)}
        onRerun={async () => {
          if (activePeopleAccount) {
            await handleFindDecisionMakers(activePeopleAccount);
          }
        }}
      />

      {/* Research History Modal */}
      {historyModalAccount && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl border border-[#ECE4F3] shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#ECE4F3]">
              <div>
                <h3 className="text-sm font-bold text-[#1C1726]">
                  Research History: {historyModalAccount.company_name || historyModalAccount.companyName}
                </h3>
                <p className="text-xs text-[#5E5870]">Past research runs</p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryModalAccount(null)}
                className="p-1 rounded text-[#5E5870] hover:text-[#1C1726]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {loadingHistory ? (
              <div className="py-8 text-center text-xs text-[#5E5870]">
                <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#530093]" />
                <span>Loading report history...</span>
              </div>
            ) : accountHistory.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#5E5870]">
                No historical reports found for this account.
              </div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {accountHistory.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-lg border border-[#ECE4F3] bg-[#FAF8FC] hover:bg-white flex items-center justify-between gap-3 text-xs transition-colors"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#1C1726]">
                          Run on {new Date(item.created_at).toLocaleDateString()}
                        </span>
                        <span className="text-[10px] font-mono text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 uppercase">
                          {item.research_status}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#5E5870] mt-0.5">
                        {item.source_count} sources • {item.finding_count} findings
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSelectHistoryReport(item.id)}
                      className="px-2.5 py-1 text-xs font-semibold text-[#530093] hover:text-white hover:bg-[#530093] border border-[#530093] rounded-md transition-colors"
                    >
                      View Report
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-3 border-t border-[#ECE4F3] flex justify-end">
              <button
                type="button"
                onClick={() => setHistoryModalAccount(null)}
                className="px-4 py-1.5 text-xs font-medium text-[#1C1726] bg-white border border-[#ECE4F3] rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Actions Toolbar & Progress Bar */}
      {(selectedAccountIds.length > 0 || isBatchRunning) && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-[#1C1726] text-white px-6 py-3.5 rounded-2xl shadow-2xl flex flex-col gap-2.5 min-w-[360px] max-w-xl w-full border border-white/10 animate-fade-in">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#FFCC29] animate-pulse"></span>
              <span className="text-xs font-bold tracking-tight">
                {selectedAccountIds.length} {selectedAccountIds.length === 1 ? 'account' : 'accounts'} selected
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedAccountIds([])}
              disabled={isBatchRunning}
              className="text-[11px] text-white/70 hover:text-white transition-colors"
            >
              Clear selection
            </button>
          </div>

          {isBatchRunning && batchProgress && (
            <div className="space-y-1.5 pt-1 border-t border-white/10">
              <div className="flex justify-between text-[11px] font-mono text-white/80">
                <span>{batchProgress.actionName}</span>
                <span>{Math.round((batchProgress.current / batchProgress.total) * 100)}% ({batchProgress.current}/{batchProgress.total})</span>
              </div>
              <div className="w-full bg-white/10 h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-[#FFCC29] h-full transition-all duration-300"
                  style={{ width: `${(batchProgress.current / batchProgress.total) * 100}%` }}
                ></div>
              </div>
            </div>
          )}

          {!isBatchRunning && (
            <div className="flex items-center gap-2 pt-1 border-t border-white/10">
              <button
                type="button"
                onClick={handleBatchResearch}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#1C1726] bg-[#FFCC29] hover:bg-[#ffc200] rounded-lg transition-colors shadow-xs"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#530093]" />
                <span>Trigger Research</span>
              </button>

              <button
                type="button"
                onClick={handleBatchMoveToOutreach}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#530093] hover:bg-[#3A0068] rounded-lg transition-colors shadow-xs border border-white/20"
              >
                <span>Move to Outreach</span>
              </button>

              <button
                type="button"
                onClick={handleBatchDelete}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-red-600/80 hover:bg-red-700 rounded-lg transition-colors shadow-xs"
                title="Delete selected accounts"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
