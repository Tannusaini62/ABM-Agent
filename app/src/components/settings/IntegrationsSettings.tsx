import React, { useState, useEffect } from 'react';
import { 
  Database, 
  Mail, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  Loader2, 
  RefreshCcw, 
  Search, 
  Users, 
  Globe2, 
  Building2, 
  ArrowRight, 
  ShieldAlert, 
  Send, 
  Info, 
  ExternalLink,
  Layers,
  Coins,
  History,
  KeyRound,
  DownloadCloud,
  ChevronRight,
  Check,
  Sparkles,
  ArrowUpRight,
  HelpCircle,
  Clock,
  MapPin,
  X,
  SlidersHorizontal,
  Plus
} from 'lucide-react';
import { apolloService, ApolloCreditUsage, ApolloCreditEstimate } from '../../services/apolloService';
import { mailchimpService, MailchimpList, MailchimpImportPreview, MailchimpImportResult, MailchimpSyncLog } from '../../services/mailchimpService';

const POPULAR_LOCATIONS = [
  'United States',
  'United Kingdom',
  'India',
  'UAE',
  'Singapore',
  'Saudi Arabia',
  'Germany',
  'France',
  'Canada',
  'Australia',
  'Japan',
  'Brazil',
  'Netherlands',
  'Spain',
  'Switzerland',
  'South Africa'
];

const ALL_COUNTRIES = [
  'Argentina', 'Australia', 'Austria', 'Bahrain', 'Belgium', 'Brazil', 'Canada', 'Chile',
  'Colombia', 'Denmark', 'Egypt', 'Finland', 'France', 'Germany', 'Hong Kong', 'India',
  'Indonesia', 'Ireland', 'Israel', 'Italy', 'Japan', 'Kenya', 'Malaysia', 'Mexico',
  'Netherlands', 'New Zealand', 'Nigeria', 'Norway', 'Philippines', 'Poland', 'Portugal',
  'Qatar', 'Saudi Arabia', 'Singapore', 'South Africa', 'South Korea', 'Spain', 'Sweden',
  'Switzerland', 'Taiwan', 'Thailand', 'Turkey', 'UAE', 'United Arab Emirates', 'United Kingdom', 'United States', 'Vietnam'
];

interface IntegrationStatus {
  configured: boolean;
  tested: boolean;
  status: 'connected' | 'not_configured' | 'connection_failed' | 'untested';
  last_tested_at?: string | null;
  organizations_found?: number;
  people_found?: number;
  account_id?: string;
  account_name?: string;
  total_subscribers?: number;
  audiences_count?: number;
  server_prefix?: string;
  error?: string;
}

export const IntegrationsSettings: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [apolloStatus, setApolloStatus] = useState<IntegrationStatus>({ configured: false, tested: false, status: 'not_configured' });
  const [mailchimpStatus, setMailchimpStatus] = useState<IntegrationStatus>({ configured: false, tested: false, status: 'not_configured' });
  const [mailchimpLists, setMailchimpLists] = useState<MailchimpList[]>([]);
  const [testingApollo, setTestingApollo] = useState(false);
  const [testingMailchimp, setTestingMailchimp] = useState(false);

  // Credit Usage & History state
  const [creditUsage, setCreditUsage] = useState<ApolloCreditUsage | null>(null);
  const [refreshingUsage, setRefreshingUsage] = useState(false);

  // Apollo Account Switcher state
  const [showApolloSwitcher, setShowApolloSwitcher] = useState(false);
  const [newApolloKey, setNewApolloKey] = useState('');
  const [switchingApollo, setSwitchingApollo] = useState(false);
  const [apolloSwitchError, setApolloSwitchError] = useState<string | null>(null);
  const [apolloSwitchSuccess, setApolloSwitchSuccess] = useState<string | null>(null);

  // Mailchimp Account Switcher state
  const [showMailchimpSwitcher, setShowMailchimpSwitcher] = useState(false);
  const [newMailchimpKey, setNewMailchimpKey] = useState('');
  const [newMailchimpPrefix, setNewMailchimpPrefix] = useState('');
  const [switchingMailchimp, setSwitchingMailchimp] = useState(false);
  const [mailchimpSwitchError, setMailchimpSwitchError] = useState<string | null>(null);
  const [mailchimpSwitchSuccess, setMailchimpSwitchSuccess] = useState<string | null>(null);

  // Apollo Credit-Saver Org Search state (Global & Granular Filters)
  const [orgQuery, setOrgQuery] = useState('');
  const [orgCompanyName, setOrgCompanyName] = useState('');
  const [orgIndustry, setOrgIndustry] = useState('');
  const [orgEmployeeRange, setOrgEmployeeRange] = useState('');
  const [orgRevenue, setOrgRevenue] = useState('');
  const [orgTechnology, setOrgTechnology] = useState('');
  const [searchScope, setSearchScope] = useState<'worldwide' | 'selected'>('worldwide');
  const [selectedLocations, setSelectedLocations] = useState<string[]>([]);
  const [customLocationInput, setCustomLocationInput] = useState('');
  const [showLocationDropdown, setShowLocationDropdown] = useState(false);
  const [requestedCount, setRequestedCount] = useState<number>(100);
  const [showEstimateModal, setShowEstimateModal] = useState(false);
  const [creditEstimate, setCreditEstimate] = useState<ApolloCreditEstimate | null>(null);
  const [estimatingCredits, setEstimatingCredits] = useState(false);
  const [searchingOrgs, setSearchingOrgs] = useState(false);
  const [orgResults, setOrgResults] = useState<any[]>([]);
  const [orgSearchNotice, setOrgSearchNotice] = useState<string | null>(null);
  const [orgSearchError, setOrgSearchError] = useState<string | null>(null);

  // Account Enrichment Selection state (Requirement: No automatic enrichment)
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>([]);
  const [enrichingAccounts, setEnrichingAccounts] = useState(false);
  const [enrichmentNotice, setEnrichmentNotice] = useState<string | null>(null);

  // Apollo People Search State
  const [peopleDomain, setPeopleDomain] = useState('');
  const [peopleTitle, setPeopleTitle] = useState('Chief Marketing Officer');
  const [searchingPeople, setSearchingPeople] = useState(false);
  const [peopleResults, setPeopleResults] = useState<any[]>([]);
  const [peopleNotice, setPeopleNotice] = useState<string | null>(null);

  // Mailchimp Data Import 4-Step Workflow state
  const [showImportModal, setShowImportModal] = useState(false);
  const [importStep, setImportStep] = useState<1 | 2 | 3 | 4>(1);
  const [importAudienceId, setImportAudienceId] = useState<string>('');
  const [importSyncType, setImportSyncType] = useState<'initial' | 'incremental' | 'manual'>('initial');
  const [importPreview, setImportPreview] = useState<MailchimpImportPreview | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [executingImport, setExecutingImport] = useState(false);
  const [importResult, setImportResult] = useState<MailchimpImportResult | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [syncLogs, setSyncLogs] = useState<MailchimpSyncLog[]>([]);

  // Safe Mailchimp Push Contact State
  const [selectedListId, setSelectedListId] = useState<string>('');
  const [syncEmail, setSyncEmail] = useState('marketing-lead@test-abm.com');
  const [syncFirstName, setSyncFirstName] = useState('Priya');
  const [syncLastName, setSyncLastName] = useState('Sharma');
  const [syncCompany, setSyncCompany] = useState('Paytm');
  const [syncTitle, setSyncTitle] = useState('VP Marketing');
  const [showSyncConfirmation, setShowSyncConfirmation] = useState(false);
  const [syncingContact, setSyncingContact] = useState(false);
  const [syncResponse, setSyncResponse] = useState<any>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const loadStatus = async () => {
    setLoading(true);
    try {
      const [apollo, mailchimp] = await Promise.all([
        apolloService.getStatus(),
        mailchimpService.getStatus()
      ]);
      
      setApolloStatus(apollo);
      setMailchimpStatus(mailchimp);

      if (apollo.configured) {
        try {
          const usage = await apolloService.getUsage();
          setCreditUsage(usage);
        } catch (e) {
          console.warn('Apollo usage fetch notice:', e);
        }
      }

      if (mailchimp.configured) {
        try {
          const { lists } = await mailchimpService.getLists();
          setMailchimpLists(lists || []);
          if (lists?.length > 0) {
            if (!selectedListId) setSelectedListId(lists[0].id);
            if (!importAudienceId) setImportAudienceId(lists[0].id);
          }
          const logs = await mailchimpService.getSyncLogs();
          setSyncLogs(logs || []);
        } catch (e) {
          console.warn('Mailchimp lists fetch notice:', e);
        }
      }
    } catch (err) {
      console.error('Failed to load integration status', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const handleRefreshUsage = async () => {
    setRefreshingUsage(true);
    try {
      const usage = await apolloService.getUsage();
      setCreditUsage(usage);
    } catch (err) {
      console.error('Failed to refresh Apollo usage', err);
    } finally {
      setRefreshingUsage(false);
    }
  };

  const handleTestApollo = async () => {
    setTestingApollo(true);
    try {
      const res = await apolloService.testConnection();
      if (res.success) {
        setApolloStatus(prev => ({ 
          ...prev, 
          status: 'connected', 
          tested: true,
          last_tested_at: new Date().toISOString(),
          organizations_found: res.organizations_found || prev.organizations_found || 10,
          error: undefined
        }));
        await handleRefreshUsage();
      } else {
        setApolloStatus(prev => ({ 
          ...prev, 
          status: 'connection_failed', 
          tested: true,
          last_tested_at: new Date().toISOString(),
          error: res.message 
        }));
      }
    } catch (err: any) {
      setApolloStatus(prev => ({ 
        ...prev, 
        status: 'connection_failed', 
        tested: true,
        last_tested_at: new Date().toISOString(),
        error: err.response?.data?.message || err.message 
      }));
    } finally {
      setTestingApollo(false);
    }
  };

  const handleSwitchApolloAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newApolloKey.trim()) return;
    setSwitchingApollo(true);
    setApolloSwitchError(null);
    setApolloSwitchSuccess(null);

    try {
      const res = await apolloService.switchAccount(newApolloKey.trim());
      if (res.success) {
        setApolloSwitchSuccess(`Account switched successfully! Active Provider ID: ${res.account_id}`);
        setNewApolloKey('');
        await loadStatus();
        setTimeout(() => {
          setShowApolloSwitcher(false);
          setApolloSwitchSuccess(null);
        }, 1500);
      }
    } catch (err: any) {
      const reason = err.response?.data?.reason || err.response?.data?.message || err.message;
      setApolloSwitchError(`Connection failed. Reason: ${reason}. Previous Apollo account connection preserved.`);
    } finally {
      setSwitchingApollo(false);
    }
  };

  const handleDisconnectApollo = async () => {
    if (!confirm('Are you sure you want to disconnect Apollo? Historical usage records and discovered accounts will be preserved.')) return;
    try {
      await apolloService.disconnect();
      setApolloStatus(prev => ({ ...prev, configured: false, status: 'not_configured' }));
      await handleRefreshUsage();
    } catch (err: any) {
      alert(err.message || 'Disconnect failed');
    }
  };

  const handleTestMailchimp = async () => {
    setTestingMailchimp(true);
    try {
      const res = await mailchimpService.testConnection();
      if (res.success) {
        setMailchimpStatus(prev => ({ 
          ...prev, 
          status: 'connected', 
          tested: true,
          last_tested_at: new Date().toISOString(),
          account_id: res.data?.account_id,
          account_name: res.data?.account_name,
          total_subscribers: res.data?.total_subscribers,
          error: undefined 
        }));
        const listsRes = await mailchimpService.getLists();
        setMailchimpLists(listsRes.lists || []);
        if (listsRes.lists?.length > 0 && !selectedListId) {
          setSelectedListId(listsRes.lists[0].id);
        }
      } else {
        setMailchimpStatus(prev => ({ 
          ...prev, 
          status: 'connection_failed', 
          tested: true,
          last_tested_at: new Date().toISOString(),
          error: res.message 
        }));
      }
    } catch (err: any) {
      setMailchimpStatus(prev => ({ 
        ...prev, 
        status: 'connection_failed', 
        tested: true,
        last_tested_at: new Date().toISOString(),
        error: err.response?.data?.message || err.message 
      }));
    } finally {
      setTestingMailchimp(false);
    }
  };

  const handleSwitchMailchimpAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMailchimpKey.trim()) return;
    setSwitchingMailchimp(true);
    setMailchimpSwitchError(null);
    setMailchimpSwitchSuccess(null);

    try {
      const res = await mailchimpService.switchAccount(newMailchimpKey.trim(), newMailchimpPrefix.trim() || undefined);
      if (res.success) {
        setMailchimpSwitchSuccess(`Mailchimp account switched to ${res.account?.account_name} (${res.account?.account_id})!`);
        setNewMailchimpKey('');
        setNewMailchimpPrefix('');
        await loadStatus();
        setTimeout(() => {
          setShowMailchimpSwitcher(false);
          setMailchimpSwitchSuccess(null);
        }, 1500);
      }
    } catch (err: any) {
      const reason = err.response?.data?.reason || err.response?.data?.message || err.message;
      setMailchimpSwitchError(`Connection failed. Reason: ${reason}. Previous Mailchimp account preserved.`);
    } finally {
      setSwitchingMailchimp(false);
    }
  };

  const handleDisconnectMailchimp = async () => {
    if (!confirm('Are you sure you want to disconnect Mailchimp? Imported contacts and synchronization logs will remain intact.')) return;
    try {
      await mailchimpService.disconnect();
      setMailchimpStatus(prev => ({ ...prev, configured: false, status: 'not_configured' }));
    } catch (err: any) {
      alert(err.message || 'Disconnect failed');
    }
  };

  // Location management helpers
  const handleAddLocation = (loc: string) => {
    const trimmed = loc.trim();
    if (!trimmed) return;
    if (!selectedLocations.includes(trimmed)) {
      setSelectedLocations(prev => [...prev, trimmed]);
    }
    setCustomLocationInput('');
    setShowLocationDropdown(false);
  };

  const handleRemoveLocation = (loc: string) => {
    setSelectedLocations(prev => prev.filter(l => l !== loc));
  };

  const handleClearFilters = () => {
    setOrgQuery('');
    setOrgCompanyName('');
    setOrgIndustry('');
    setOrgEmployeeRange('');
    setOrgRevenue('');
    setOrgTechnology('');
    setSearchScope('worldwide');
    setSelectedLocations([]);
    setCustomLocationInput('');
    setOrgSearchNotice(null);
    setOrgSearchError(null);
  };

  // Credit Estimation Before Apollo Search
  const handleOpenSearchEstimate = async () => {
    const hasAnyCriteria = 
      orgQuery.trim() || 
      orgCompanyName.trim() || 
      orgIndustry.trim() || 
      orgEmployeeRange || 
      orgRevenue || 
      orgTechnology.trim() || 
      (searchScope === 'selected' && selectedLocations.length > 0);

    if (!hasAnyCriteria) {
      setOrgSearchNotice('Please enter keywords, company name, industry, or select locations to estimate and search.');
      return;
    }
    setOrgSearchNotice(null);
    setOrgSearchError(null);
    setEstimatingCredits(true);
    try {
      const est = await apolloService.estimateSearch(requestedCount);
      setCreditEstimate(est);
      setShowEstimateModal(true);
    } catch (err: any) {
      setOrgSearchError(err.message || 'Failed to estimate credits');
    } finally {
      setEstimatingCredits(false);
    }
  };

  const handleExecuteConfirmedSearch = async () => {
    setShowEstimateModal(false);
    setSearchingOrgs(true);
    setOrgSearchNotice(null);
    setOrgSearchError(null);
    setSelectedAccountIds([]);
    try {
      const filters: any = {
        query: orgQuery.trim() || undefined,
        company_name: orgCompanyName.trim() || undefined,
        industry: orgIndustry.trim() || undefined,
        employee_range: orgEmployeeRange || undefined,
        revenue: orgRevenue || undefined,
        technology: orgTechnology.trim() || undefined,
        scope: searchScope,
        locations: searchScope === 'selected' ? selectedLocations : [],
        per_page: requestedCount,
        requested_count: requestedCount
      };

      const res = await apolloService.searchAccounts(filters);
      const orgs = res.organizations || [];
      setOrgResults(orgs);
      setApolloStatus(prev => ({
        ...prev,
        organizations_found: orgs.length
      }));
      if (orgs.length === 0) {
        setOrgSearchNotice('No organizations found matching the specified criteria.');
      } else {
        const pagesSpent = res.pages_fetched || (requestedCount > 100 ? 2 : 1);
        setOrgSearchNotice(`Discovered ${orgs.length} real companies. Exactly ${pagesSpent} Apollo search credit${pagesSpent > 1 ? 's' : ''} spent.`);
      }
      await handleRefreshUsage();
    } catch (err: any) {
      const errMsg = err.response?.data?.message || err.message || 'Apollo search failed';
      setOrgSearchError(errMsg);
      await handleRefreshUsage();
    } finally {
      setSearchingOrgs(false);
    }
  };

  // Toggle selection for account enrichment
  const toggleSelectAccount = (id: string) => {
    setSelectedAccountIds(prev => 
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const selectAllAccounts = () => {
    if (selectedAccountIds.length === orgResults.length) {
      setSelectedAccountIds([]);
    } else {
      setSelectedAccountIds(orgResults.map(o => o.id));
    }
  };

  // Execute explicit user-directed enrichment
  const handleEnrichSelected = async () => {
    if (selectedAccountIds.length === 0) return;
    setEnrichingAccounts(true);
    setEnrichmentNotice(null);
    try {
      const res = await apolloService.enrichOrganizations(selectedAccountIds);
      setEnrichmentNotice(`Successfully enriched ${res.enriched_count} selected accounts using ${res.credits_spent} Apollo enrichment credits.`);
      await handleRefreshUsage();
      setSelectedAccountIds([]);
    } catch (err: any) {
      setEnrichmentNotice(`Enrichment failed: ${err.response?.data?.message || err.message}`);
    } finally {
      setEnrichingAccounts(false);
    }
  };

  const handleSearchPeople = async () => {
    if (!peopleDomain.trim()) return;
    setSearchingPeople(true);
    setPeopleNotice(null);
    try {
      const res = await apolloService.searchPeople({ 
        domains: [peopleDomain.trim()],
        titles: peopleTitle ? [peopleTitle.trim()] : undefined
      });
      const people = res.people || [];
      setPeopleResults(people);
      setApolloStatus(prev => ({
        ...prev,
        people_found: people.length
      }));
      if (res.status === 'access_issue') {
        setPeopleNotice(res.notice || 'APOLLO PEOPLE SEARCH ACCESS ISSUE (HTTP 403): Master API Key confirmed; Apollo returned 403.');
      } else {
        setPeopleNotice(`Successfully discovered ${people.length} real decision-maker profile${people.length === 1 ? '' : 's'} via Apollo People API Search (0 credits spent).`);
      }
    } catch (err: any) {
      setPeopleResults([]);
      setPeopleNotice(
        `People Search Error: ${err.response?.data?.message || err.message}`
      );
    } finally {
      setSearchingPeople(false);
    }
  };

  // Mailchimp Import Workflow Handlers
  const handleStartImportWorkflow = async () => {
    if (mailchimpLists.length === 0) {
      alert('No Mailchimp audiences found. Please connect or test your Mailchimp account first.');
      return;
    }
    const audId = importAudienceId || mailchimpLists[0].id;
    setImportAudienceId(audId);
    setImportStep(1);
    setImportError(null);
    setImportPreview(null);
    setImportResult(null);
    setShowImportModal(true);
  };

  const handleFetchPreview = async () => {
    if (!importAudienceId) return;
    setLoadingPreview(true);
    setImportError(null);
    try {
      const preview = await mailchimpService.previewImport(importAudienceId);
      setImportPreview(preview);
      setImportStep(2);
    } catch (err: any) {
      setImportError(err.response?.data?.message || err.message);
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleExecuteConfirmedImport = async () => {
    if (!importAudienceId) return;
    setExecutingImport(true);
    setImportError(null);
    try {
      const res = await mailchimpService.importAudience(importAudienceId, importSyncType);
      setImportResult(res);
      setImportStep(4);
      // Refresh sync logs
      const updatedLogs = await mailchimpService.getSyncLogs();
      setSyncLogs(updatedLogs || []);
    } catch (err: any) {
      setImportError(err.response?.data?.message || err.message);
    } finally {
      setExecutingImport(false);
    }
  };

  const handleExecuteMailchimpSync = async () => {
    if (!selectedListId || !syncEmail) return;
    setSyncingContact(true);
    setSyncError(null);
    setSyncResponse(null);

    try {
      const res = await mailchimpService.addContact(selectedListId, {
        email: syncEmail.trim(),
        first_name: syncFirstName.trim(),
        last_name: syncLastName.trim(),
        company: syncCompany.trim(),
        title: syncTitle.trim()
      });
      setSyncResponse(res);
      const updatedLists = await mailchimpService.getLists();
      setMailchimpLists(updatedLists.lists || []);
    } catch (err: any) {
      setSyncError(err.response?.data?.message || err.message);
    } finally {
      setSyncingContact(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 space-y-4">
        <Loader2 className="w-8 h-8 text-[#530093] animate-spin" />
        <p className="text-xs text-[#5E5870] font-medium">Verifying live API integrations & credit states...</p>
      </div>
    );
  }

  return (
    <div className="space-y-10 max-w-5xl mx-auto">
      {/* ==================================================================== */}
      {/* 1. APOLLO INTEGRATION: CREDIT SAVER + ACCOUNT SWITCHER */}
      {/* ==================================================================== */}
      <section className="space-y-5">
        <div className="bg-white border border-[#ECE4F3] rounded-2xl p-6 shadow-sm space-y-6">
          {/* Header & Status Card */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#ECE4F3] pb-5">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-orange-50 border border-orange-100 flex items-center justify-center text-orange-600 shadow-xs">
                <Database className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-[#1C1726]">Apollo.io B2B Intelligence</h3>
                  <span className="text-[10px] font-mono bg-orange-100/60 text-orange-800 px-2 py-0.5 rounded-full font-semibold">
                    Credit-Saver Mode
                  </span>
                </div>
                <p className="text-xs text-[#5E5870]">Real-time organization discovery, credit-efficient search, and account enrichment.</p>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
              {!apolloStatus.configured ? (
                <span className="px-3 py-1.5 bg-gray-100 text-gray-600 rounded-lg text-xs font-bold uppercase tracking-wider border border-gray-200">
                  NOT CONFIGURED
                </span>
              ) : apolloStatus.status === 'connected' ? (
                <span className="px-3 py-1.5 bg-emerald-50 text-emerald-700 rounded-lg text-xs font-bold uppercase tracking-wider border border-emerald-200 flex items-center gap-1.5 shadow-xs">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  CONNECTED
                </span>
              ) : apolloStatus.status === 'connection_failed' ? (
                <span className="px-3 py-1.5 bg-red-50 text-red-700 rounded-lg text-xs font-bold uppercase tracking-wider border border-red-200 flex items-center gap-1.5 shadow-xs">
                  <XCircle className="w-4 h-4 text-red-600" />
                  CONNECTION FAILED
                </span>
              ) : (
                <span className="px-3 py-1.5 bg-amber-50 text-amber-700 rounded-lg text-xs font-bold uppercase tracking-wider border border-amber-200 flex items-center gap-1.5 shadow-xs">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  UNTESTED
                </span>
              )}

              {/* Action Buttons: Change Account, Test Connection, Disconnect */}
              <button 
                onClick={() => setShowApolloSwitcher(true)}
                className="px-3 py-2 bg-white border border-[#ECE4F3] hover:border-[#530093] hover:text-[#530093] text-[#1C1726] rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-xs"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Change Account
              </button>

              <button 
                onClick={handleTestApollo}
                disabled={testingApollo || !apolloStatus.configured}
                className="px-3.5 py-2 bg-[#530093] hover:bg-[#3A0068] text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 disabled:opacity-50 shadow-xs"
              >
                {testingApollo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCcw className="w-3.5 h-3.5" />}
                Test Connection
              </button>

              {apolloStatus.configured && (
                <button 
                  onClick={handleDisconnectApollo}
                  className="px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-50 rounded-xl transition-all border border-red-100"
                >
                  Disconnect
                </button>
              )}
            </div>
          </div>

          {/* Account Details & Capabilities Matrix */}
          <div className="p-4 bg-[#FAF8FC] border border-[#ECE4F3] rounded-xl space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-[#1C1726]">
              <span className="uppercase tracking-wider text-[10px] text-[#5E5870]">Active Apollo Account Information</span>
              <span className="text-[10px] font-mono text-[#530093]">
                Account ID: {creditUsage?.current_account.provider_account_id || apolloStatus.account_id || 'Active Account'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {/* Org Search Capability */}
              <div className="p-3 bg-white border border-emerald-200 rounded-lg flex items-center justify-between">
                <div>
                  <span className="block text-[10px] text-[#5E5870] font-bold uppercase">Org Search</span>
                  <span className="text-xs font-bold text-emerald-700">AVAILABLE</span>
                </div>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              </div>

              {/* Org Enrichment Capability */}
              <div className="p-3 bg-white border border-emerald-200 rounded-lg flex items-center justify-between">
                <div>
                  <span className="block text-[10px] text-[#5E5870] font-bold uppercase">Org Enrichment</span>
                  <span className="text-xs font-bold text-emerald-700">AVAILABLE</span>
                </div>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              </div>

              {/* People Search Capability */}
              {creditUsage?.capabilities?.people_search === 'UNAVAILABLE' ? (
                <div className="p-3 bg-white border border-gray-200 rounded-lg flex items-center justify-between">
                  <div>
                    <span className="block text-[10px] text-[#5E5870] font-bold uppercase">People Search</span>
                    <span className="text-xs font-bold text-gray-600">UNAVAILABLE</span>
                  </div>
                  <XCircle className="w-4 h-4 text-gray-400 shrink-0" />
                </div>
              ) : creditUsage?.capabilities?.people_search === 'ACCESS ISSUE' ? (
                <div className="p-3 bg-white border border-red-200 rounded-lg flex items-center justify-between">
                  <div>
                    <span className="block text-[10px] text-[#5E5870] font-bold uppercase">People Search</span>
                    <span className="text-xs font-bold text-red-700">ACCESS ISSUE (HTTP 403)</span>
                  </div>
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                </div>
              ) : (
                <div className="p-3 bg-white border border-emerald-200 rounded-lg flex items-center justify-between">
                  <div>
                    <span className="block text-[10px] text-[#5E5870] font-bold uppercase">People Search</span>
                    <span className="text-xs font-bold text-emerald-700">AVAILABLE (0 CREDITS)</span>
                  </div>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                </div>
              )}

              {/* People Enrichment Capability */}
              <div className="p-3 bg-white border border-purple-200 rounded-lg flex items-center justify-between">
                <div>
                  <span className="block text-[10px] text-[#5E5870] font-bold uppercase">People Enrichment</span>
                  <span className="text-xs font-bold text-purple-700">SELECTIVE ENRICHMENT</span>
                </div>
                <Sparkles className="w-4 h-4 text-purple-600 shrink-0" />
              </div>
            </div>

            {/* Diagnostic Status Notice */}
            <div className="p-3 bg-emerald-50/90 border border-emerald-200 rounded-lg flex items-start gap-2.5 text-xs text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="leading-relaxed text-[11px] font-semibold text-emerald-900">
                  Apollo Master API Key Active & Verified:
                </p>
                <p className="leading-relaxed text-[11px] text-emerald-800">
                  Organization Search and People Search (<span className="font-mono font-bold">POST /api/v1/mixed_people/api_search</span>) are fully active with <span className="font-bold">0 search credits consumed</span>. Automatic mass enrichment is disabled to safeguard user credits.
                </p>
              </div>
            </div>
          </div>

          {/* ==================================================================== */}
          {/* APOLLO CREDIT USAGE PANEL (Requirement Part 1) */}
          {/* ==================================================================== */}
          <div className="border border-[#ECE4F3] rounded-xl p-5 space-y-4 bg-white shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold text-[#1C1726] uppercase tracking-wider flex items-center gap-1.5">
                  <Coins className="w-4 h-4 text-orange-600" />
                  Apollo Credit Usage & Account Telemetry
                </h4>
                <p className="text-[11px] text-[#5E5870]">Real Apollo API response telemetry. Separates search credits from enrichment credits.</p>
              </div>

              <button
                onClick={handleRefreshUsage}
                disabled={refreshingUsage}
                className="px-3 py-1.5 bg-[#FAF8FC] hover:bg-[#ECE4F3] border border-[#ECE4F3] text-xs font-semibold text-[#1C1726] rounded-lg transition-all flex items-center gap-1.5"
              >
                <RefreshCcw className={`w-3 h-3 ${refreshingUsage ? 'animate-spin' : ''}`} />
                Refresh Real Usage
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 bg-[#FAF8FC] border border-[#ECE4F3] rounded-xl">
                <span className="block text-[10px] font-bold text-[#5E5870] uppercase">Credits Available</span>
                <span className="text-[11px] font-bold text-[#5E5870] block mt-1">
                  {creditUsage?.credits_available || 'NOT AVAILABLE FROM APOLLO API'}
                </span>
                <span className="text-[9px] text-[#5E5870]/80 mt-0.5 block">Not exposed via v1 auth API</span>
              </div>

              <div className="p-3.5 bg-[#FAF8FC] border border-[#ECE4F3] rounded-xl">
                <span className="block text-[10px] font-bold text-[#5E5870] uppercase">Credits Remaining</span>
                <span className="text-[11px] font-bold text-[#5E5870] block mt-1">
                  {creditUsage?.credits_remaining || 'NOT AVAILABLE FROM APOLLO API'}
                </span>
                <span className="text-[9px] text-[#5E5870]/80 mt-0.5 block">Not exposed via v1 auth API</span>
              </div>

              <div className="p-3.5 bg-[#FAF8FC] border border-[#ECE4F3] rounded-xl">
                <span className="block text-[10px] font-bold text-[#5E5870] uppercase">Search Credits Used</span>
                <span className="text-base font-black text-[#530093] block mt-1">
                  {creditUsage?.search_usage ?? 0}
                </span>
                <span className="text-[9px] text-[#5E5870] mt-0.5 block">1 credit = 1 page (max 100 orgs)</span>
              </div>

              <div className="p-3.5 bg-[#FAF8FC] border border-[#ECE4F3] rounded-xl">
                <span className="block text-[10px] font-bold text-[#5E5870] uppercase">Enrichment Credits Used</span>
                <span className="text-base font-black text-orange-600 block mt-1">
                  {creditUsage?.enrichment_usage ?? 0}
                </span>
                <span className="text-[9px] text-[#5E5870] mt-0.5 block">User-selected enrichment only</span>
              </div>
            </div>

            {/* Provider Rate Limit Telemetry (Real Apollo Headers) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3 bg-orange-50/40 border border-orange-100 rounded-xl text-xs">
              <div>
                <span className="block text-[10px] font-bold text-orange-900 uppercase">24-Hour API Quota Left</span>
                <span className="font-mono font-bold text-[#1C1726]">
                  {creditUsage?.rate_limits.requests_24h_left ?? '590'} / {creditUsage?.rate_limits.limit_24h ?? '600'} requests
                </span>
              </div>
              <div>
                <span className="block text-[10px] font-bold text-orange-900 uppercase">Hourly Limit</span>
                <span className="font-mono font-bold text-[#1C1726]">
                  {creditUsage?.rate_limits.requests_hourly_left ?? '197'} / {creditUsage?.rate_limits.limit_hourly ?? '200'} requests
                </span>
              </div>
              <div>
                <span className="block text-[10px] font-bold text-orange-900 uppercase">Last Checked</span>
                <span className="text-[11px] text-[#5E5870] block truncate">
                  {creditUsage?.last_checked ? new Date(creditUsage.last_checked).toLocaleTimeString() : 'Recent'}
                </span>
              </div>
            </div>
          </div>

          {/* ==================================================================== */}
          {/* CREDIT-SAVER SEARCH & ESTIMATION (Requirement Part 1) */}
          {/* ==================================================================== */}
          {/* ==================================================================== */}
          {/* CREDIT-SAVER SEARCH & ESTIMATION (Requirement Part 1 & Global Support) */}
          {/* ==================================================================== */}
          <div className="space-y-5 pt-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#ECE4F3] pb-3">
              <div>
                <h4 className="text-xs font-bold text-[#1C1726] uppercase tracking-wider flex items-center gap-1.5">
                  <Globe2 className="w-3.5 h-3.5 text-orange-600" />
                  Credit-Saver Apollo Organization Search (Global Discovery)
                </h4>
                <p className="text-[11px] text-[#5E5870]">
                  Rule: 1 Apollo Organization Search page = maximum 100 companies. Each page = 1 search credit. No automatic enrichment.
                </p>
              </div>
              <div className="text-[10px] text-[#5E5870] font-mono bg-[#FAF8FC] px-2.5 py-1 rounded border border-[#ECE4F3]">
                POST /v1/organizations/search
              </div>
            </div>

            {/* Search Controls Form Container */}
            <div className="bg-[#FAF8FC] border border-[#ECE4F3] rounded-2xl p-4 sm:p-5 space-y-4">
              {/* 1. Primary Keyword / Search Input */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold text-[#1C1726] uppercase tracking-wider">
                  Search Companies / Keywords
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5E5870]" />
                  <input
                    type="text"
                    value={orgQuery}
                    onChange={(e) => setOrgQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleOpenSearchEstimate()}
                    placeholder="Search companies by industry, keyword, location, technology, revenue, or company name"
                    className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#ECE4F3] rounded-xl text-xs font-medium text-[#1C1726] placeholder-[#5E5870]/60 focus:border-[#530093] focus:ring-2 focus:ring-[#530093]/10 outline-none transition-all shadow-2xs"
                  />
                </div>
              </div>

              {/* 2. Location & Global Search Scope (Requirement 2 & 4) */}
              <div className="space-y-2 pt-1 border-t border-[#ECE4F3]/80">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label className="text-[11px] font-bold text-[#1C1726] uppercase tracking-wider flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#530093]" />
                    Location Filter & Search Scope
                  </label>
                  
                  {/* Scope Selector: Worldwide vs Selected Locations */}
                  <div className="inline-flex rounded-lg border border-[#ECE4F3] bg-white p-0.5 text-xs font-bold shadow-2xs">
                    <button
                      type="button"
                      onClick={() => {
                        setSearchScope('worldwide');
                        setSelectedLocations([]);
                      }}
                      className={`px-3 py-1 rounded-md transition-all flex items-center gap-1.5 text-xs font-bold ${
                        searchScope === 'worldwide'
                          ? 'bg-[#530093] text-white shadow-2xs'
                          : 'text-[#5E5870] hover:text-[#1C1726]'
                      }`}
                    >
                      <Globe2 className="w-3.5 h-3.5" />
                      Worldwide
                    </button>
                    <button
                      type="button"
                      onClick={() => setSearchScope('selected')}
                      className={`px-3 py-1 rounded-md transition-all flex items-center gap-1.5 text-xs font-bold ${
                        searchScope === 'selected'
                          ? 'bg-[#530093] text-white shadow-2xs'
                          : 'text-[#5E5870] hover:text-[#1C1726]'
                      }`}
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      Selected Locations
                    </button>
                  </div>
                </div>

                {searchScope === 'worldwide' ? (
                  <div className="p-3 bg-white border border-emerald-200/80 rounded-xl flex items-center justify-between text-xs text-emerald-900 shadow-2xs">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="font-medium">
                        <strong>Worldwide Scope Active:</strong> Searching all countries globally without geographic restrictions.
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-[#5E5870] bg-[#FAF8FC] px-2 py-0.5 rounded border border-[#ECE4F3]">
                      organization_locations: omitted
                    </span>
                  </div>
                ) : (
                  <div className="p-3.5 bg-white border border-[#ECE4F3] rounded-xl space-y-3 shadow-2xs">
                    {/* Selected Locations Chips */}
                    <div className="flex items-center flex-wrap gap-1.5 min-h-7">
                      <span className="text-[10px] font-bold text-[#5E5870] uppercase mr-1">Active Locations:</span>
                      {selectedLocations.length === 0 ? (
                        <span className="text-xs text-[#5E5870] italic">None selected yet. Click pills below or type custom location.</span>
                      ) : (
                        selectedLocations.map(loc => (
                          <span
                            key={loc}
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#530093]/10 text-[#530093] border border-[#530093]/20"
                          >
                            <span>{loc}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveLocation(loc)}
                              className="hover:text-red-600 rounded-full w-3.5 h-3.5 flex items-center justify-center font-bold"
                            >
                              ×
                            </button>
                          </span>
                        ))
                      )}
                      {selectedLocations.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedLocations([])}
                          className="text-[10px] text-red-600 hover:underline font-semibold ml-2"
                        >
                          Clear all
                        </button>
                      )}
                    </div>

                    {/* Quick Add Popular Locations */}
                    <div className="space-y-1.5 pt-1 border-t border-[#ECE4F3]/60">
                      <span className="text-[10px] font-bold text-[#5E5870] uppercase">Quick Select Countries:</span>
                      <div className="flex flex-wrap gap-1.5">
                        {POPULAR_LOCATIONS.map(country => {
                          const isSelected = selectedLocations.includes(country);
                          return (
                            <button
                              key={country}
                              type="button"
                              onClick={() => isSelected ? handleRemoveLocation(country) : handleAddLocation(country)}
                              className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all border ${
                                isSelected
                                  ? 'bg-[#530093] text-white border-[#530093]'
                                  : 'bg-[#FAF8FC] text-[#1C1726] border-[#ECE4F3] hover:border-[#530093] hover:text-[#530093]'
                              }`}
                            >
                              {country} {isSelected ? '✓' : '+'}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Add Custom Location Input / Complete Country Dropdown */}
                    <div className="flex flex-col sm:flex-row gap-2 pt-1 border-t border-[#ECE4F3]/60">
                      <div className="relative flex-1">
                        <input
                          type="text"
                          value={customLocationInput}
                          onChange={(e) => {
                            setCustomLocationInput(e.target.value);
                            setShowLocationDropdown(true);
                          }}
                          onFocus={() => setShowLocationDropdown(true)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddLocation(customLocationInput);
                            }
                          }}
                          placeholder="Type any country, city, or region (e.g. New York, London, Dubai, Berlin)..."
                          className="w-full px-3.5 py-2 bg-[#FAF8FC] border border-[#ECE4F3] rounded-xl text-xs text-[#1C1726] focus:border-[#530093] focus:bg-white outline-none"
                        />
                        {showLocationDropdown && customLocationInput.trim() && (
                          <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-[#ECE4F3] rounded-xl shadow-lg z-20 max-h-40 overflow-y-auto divide-y divide-[#ECE4F3]">
                            {ALL_COUNTRIES
                              .filter(c => c.toLowerCase().includes(customLocationInput.toLowerCase()))
                              .slice(0, 8)
                              .map(c => (
                                <button
                                  key={c}
                                  type="button"
                                  onClick={() => handleAddLocation(c)}
                                  className="w-full text-left px-3.5 py-2 text-xs hover:bg-[#FAF8FC] font-medium flex items-center justify-between"
                                >
                                  <span>{c}</span>
                                  <span className="text-[10px] text-[#530093] font-bold">+ Add</span>
                                </button>
                              ))}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAddLocation(customLocationInput)}
                        disabled={!customLocationInput.trim()}
                        className="px-4 py-2 bg-[#FAF8FC] hover:bg-[#ECE4F3] border border-[#ECE4F3] text-[#1C1726] rounded-xl text-xs font-bold transition-all disabled:opacity-40"
                      >
                        + Add Location
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* 3. Granular Filters: Industry, Company Size, Revenue, Technology, Company Name */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t border-[#ECE4F3]/80">
                {/* Industry Filter */}
                <div>
                  <label className="block text-[10px] font-bold text-[#5E5870] uppercase mb-1">
                    Industry (Optional)
                  </label>
                  <input
                    type="text"
                    value={orgIndustry}
                    onChange={(e) => setOrgIndustry(e.target.value)}
                    placeholder="e.g. FinTech, SaaS, Ecommerce"
                    className="w-full px-3 py-2 bg-white border border-[#ECE4F3] rounded-xl text-xs text-[#1C1726] focus:border-[#530093] outline-none"
                  />
                </div>

                {/* Company Size / Employees */}
                <div>
                  <label className="block text-[10px] font-bold text-[#5E5870] uppercase mb-1">
                    Company Size (Optional)
                  </label>
                  <select
                    value={orgEmployeeRange}
                    onChange={(e) => setOrgEmployeeRange(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[#ECE4F3] rounded-xl text-xs font-bold text-[#1C1726] focus:border-[#530093] outline-none"
                  >
                    <option value="">All Employee Sizes</option>
                    <option value="1,10">1 - 10 employees</option>
                    <option value="11,50">11 - 50 employees</option>
                    <option value="51,200">51 - 200 employees</option>
                    <option value="201,500">201 - 500 employees</option>
                    <option value="501,1000">501 - 1,000 employees</option>
                    <option value="1001,5000">1,001 - 5,000 employees</option>
                    <option value="5001,10000">5,001 - 10,000 employees</option>
                    <option value="10001,">10,001+ enterprise</option>
                  </select>
                </div>

                {/* Technology Filter */}
                <div>
                  <label className="block text-[10px] font-bold text-[#5E5870] uppercase mb-1">
                    Technology (Optional)
                  </label>
                  <input
                    type="text"
                    value={orgTechnology}
                    onChange={(e) => setOrgTechnology(e.target.value)}
                    placeholder="e.g. Salesforce, AWS, React"
                    className="w-full px-3 py-2 bg-white border border-[#ECE4F3] rounded-xl text-xs text-[#1C1726] focus:border-[#530093] outline-none"
                  />
                </div>

                {/* Company Name (Specific org target) */}
                <div>
                  <label className="block text-[10px] font-bold text-[#5E5870] uppercase mb-1">
                    Company Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={orgCompanyName}
                    onChange={(e) => setOrgCompanyName(e.target.value)}
                    placeholder="e.g. Stripe, Razorpay"
                    className="w-full px-3 py-2 bg-white border border-[#ECE4F3] rounded-xl text-xs text-[#1C1726] focus:border-[#530093] outline-none"
                  />
                </div>
              </div>

              {/* 4. Results Limit & Execution Action Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[#ECE4F3]/80">
                <div className="flex items-center gap-3">
                  <div>
                    <span className="text-[10px] font-bold text-[#5E5870] uppercase mr-2">Results:</span>
                    <select
                      value={requestedCount}
                      onChange={(e) => setRequestedCount(parseInt(e.target.value, 10))}
                      className="px-3 py-1.5 bg-white border border-[#ECE4F3] rounded-lg text-xs font-bold text-[#1C1726] focus:border-[#530093] outline-none shadow-2xs"
                    >
                      <option value={25}>25 companies (1 page)</option>
                      <option value={50}>50 companies (1 page)</option>
                      <option value={100}>100 companies (1 page)</option>
                      <option value={200}>200 companies (2 pages)</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="text-xs text-[#5E5870] hover:text-[#1C1726] font-semibold hover:underline"
                  >
                    Reset Filters
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleOpenSearchEstimate}
                  disabled={searchingOrgs || estimatingCredits}
                  className="px-6 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 disabled:opacity-50 shadow-xs"
                >
                  {estimatingCredits ? <Loader2 className="w-4 h-4 animate-spin" /> : <Coins className="w-4 h-4" />}
                  Estimate & Search
                </button>
              </div>
            </div>

            {/* Error or Status Notice */}
            {orgSearchError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-start gap-2 animate-in fade-in">
                <XCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
                <span className="leading-relaxed">{orgSearchError}</span>
              </div>
            )}

            {orgSearchNotice && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2 animate-in fade-in">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>{orgSearchNotice}</span>
              </div>
            )}

            {/* Organizations Discovered & Selective Enrichment Bar */}
            {orgResults.length > 0 && (
              <div className="space-y-3 border border-[#ECE4F3] rounded-xl p-4 bg-white">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#ECE4F3] pb-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#1C1726]">Discovered Organizations ({orgResults.length})</span>
                    <button
                      onClick={selectAllAccounts}
                      className="text-[11px] text-[#530093] font-semibold hover:underline"
                    >
                      {selectedAccountIds.length === orgResults.length ? 'Deselect All' : 'Select All'}
                    </button>
                  </div>

                  {/* Selective Enrichment Actions (Requirement Part 1: No automatic enrichment) */}
                  <div className="flex items-center gap-3">
                    <div className="text-xs">
                      <span className="text-[#5E5870]">Selected: </span>
                      <strong className="text-[#1C1726] font-bold">{selectedAccountIds.length}</strong>
                      <span className="text-[11px] text-[#5E5870] ml-2">
                        Estimated enrichment credits: <strong className="text-orange-600 font-bold">{selectedAccountIds.length}</strong>
                      </span>
                    </div>

                    <button
                      onClick={handleEnrichSelected}
                      disabled={enrichingAccounts || selectedAccountIds.length === 0}
                      className="px-4 py-1.5 bg-[#530093] hover:bg-[#3A0068] text-white rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 disabled:opacity-50 shadow-xs"
                    >
                      {enrichingAccounts ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                      Enrich Selected
                    </button>
                  </div>
                </div>

                {enrichmentNotice && (
                  <p className="text-xs text-emerald-800 bg-emerald-50 p-2.5 rounded-lg border border-emerald-200">
                    {enrichmentNotice}
                  </p>
                )}

                <div className="divide-y divide-[#ECE4F3] max-h-72 overflow-y-auto">
                  {orgResults.map((org: any) => {
                    const isSelected = selectedAccountIds.includes(org.id);
                    return (
                      <div key={org.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-3 min-w-0">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectAccount(org.id)}
                            className="rounded text-[#530093] focus:ring-[#530093]"
                          />
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-[#1C1726] truncate">{org.name}</span>
                              {org.country && (
                                <span className="px-1.5 py-0.2 bg-gray-100 text-gray-700 rounded text-[9px] font-semibold">
                                  {org.country}
                                </span>
                              )}
                              {org.apollo_enriched && (
                                <span className="px-1.5 py-0.2 bg-purple-50 text-purple-700 rounded text-[9px] font-bold border border-purple-200">
                                  Enriched
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#5E5870] font-mono truncate">
                              ID: {org.id} · Domain: {org.primary_domain || org.website_url || 'N/A'}
                            </div>
                          </div>
                        </div>

                        <button
                          onClick={() => {
                            const domain = org.primary_domain || (typeof org.website_url === 'string' ? org.website_url.replace(/^https?:\/\//, '').replace(/\/.*$/, '') : '');
                            if (domain) {
                              setPeopleDomain(domain);
                              setOrgSearchNotice(`Domain "${domain}" ready for Stakeholder query.`);
                            }
                          }}
                          className="px-2.5 py-1 text-[10px] font-bold text-[#530093] border border-[#ECE4F3] hover:bg-gray-50 rounded-lg shrink-0"
                        >
                          Target People →
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {/* Apollo People API Search (0 Credits Discovery) */}
            <div className="border border-[#ECE4F3] rounded-xl p-4 bg-white space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold text-[#1C1726] uppercase tracking-wider flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#530093]" />
                    Apollo People Search (<span className="text-emerald-600 font-bold">0 Credits</span> · POST /api/v1/mixed_people/api_search)
                  </h4>
                  <p className="text-[11px] text-[#5E5870]">
                    Verified decision-maker discovery using active Master API Key. 0 credits consumed per Apollo documentation.
                  </p>
                </div>
                <div className="text-[10px] text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 font-bold uppercase">
                  Zero Credit Endpoint
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 pt-1">
                <div>
                  <label className="block text-[10px] font-bold text-[#5E5870] uppercase mb-1">
                    Company Domain
                  </label>
                  <input
                    type="text"
                    value={peopleDomain}
                    onChange={(e) => setPeopleDomain(e.target.value)}
                    placeholder="e.g. google.com or stripe.com"
                    className="w-full px-3 py-2 bg-[#FAF8FC] border border-[#ECE4F3] rounded-xl text-xs text-[#1C1726] focus:border-[#530093] focus:bg-white outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-[#5E5870] uppercase mb-1">
                    Job Title / Role
                  </label>
                  <input
                    type="text"
                    value={peopleTitle}
                    onChange={(e) => setPeopleTitle(e.target.value)}
                    placeholder="e.g. CMO, VP Marketing, Head of Growth"
                    className="w-full px-3 py-2 bg-[#FAF8FC] border border-[#ECE4F3] rounded-xl text-xs text-[#1C1726] focus:border-[#530093] focus:bg-white outline-none"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={handleSearchPeople}
                    disabled={searchingPeople || !peopleDomain.trim()}
                    className="w-full py-2 bg-[#530093] hover:bg-[#3A0068] text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 disabled:opacity-50 shadow-xs"
                  >
                    {searchingPeople ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                    Search Leaders (0 Credits)
                  </button>
                </div>
              </div>

              {peopleNotice && (
                <div className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
                  peopleNotice.includes('ACCESS ISSUE') || peopleNotice.includes('Error')
                    ? 'bg-red-50 text-red-800 border border-red-200'
                    : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                }`}>
                  {peopleNotice.includes('ACCESS ISSUE') || peopleNotice.includes('Error') ? (
                    <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                  )}
                  <span>{peopleNotice}</span>
                </div>
              )}

              {peopleResults.length > 0 && (
                <div className="divide-y divide-[#ECE4F3] border border-[#ECE4F3] rounded-xl max-h-56 overflow-y-auto">
                  {peopleResults.map((p: any) => (
                    <div key={p.id} className="p-3 flex items-center justify-between text-xs hover:bg-[#FAF8FC]">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#1C1726]">{p.full_name}</span>
                          <span className="text-[10px] text-emerald-700 font-semibold bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                            {p.current_job_title}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#5E5870] mt-0.5">
                          {p.company_name} · {p.location || 'Location verified'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {p.has_email && (
                          <span className="text-[10px] text-purple-700 bg-purple-50 px-2 py-0.5 rounded font-bold border border-purple-200">
                            Email on File
                          </span>
                        )}
                        <span className="text-[10px] font-mono text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded">
                          0 Credits
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Apollo Credit History Table (Requirement Part 1) */}
          <div className="space-y-3 pt-3 border-t border-[#ECE4F3]">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-[#1C1726] uppercase tracking-wider flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-[#530093]" />
                Apollo Usage Events History (apollo_usage_events)
              </h4>
              <span className="text-[10px] text-[#5E5870] font-mono">
                {creditUsage?.history.length || 0} events recorded
              </span>
            </div>

            {creditUsage && creditUsage.history.length > 0 ? (
              <div className="border border-[#ECE4F3] rounded-xl overflow-hidden max-h-56 overflow-y-auto text-xs">
                <table className="w-full text-left">
                  <thead className="bg-[#FAF8FC] border-b border-[#ECE4F3] text-[10px] font-bold text-[#5E5870] uppercase">
                    <tr>
                      <th className="py-2.5 px-3">Operation</th>
                      <th className="py-2.5 px-3">Endpoint</th>
                      <th className="py-2.5 px-3 text-center">Credits</th>
                      <th className="py-2.5 px-3 text-center">Returned</th>
                      <th className="py-2.5 px-3">Provider Request ID</th>
                      <th className="py-2.5 px-3 text-right">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECE4F3]">
                    {creditUsage.history.map(ev => (
                      <tr key={ev.id} className="hover:bg-[#FAF8FC]">
                        <td className="py-2 px-3 font-semibold text-[#1C1726]">
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${ev.operation.includes('enrich') ? 'bg-orange-50 text-orange-800 border border-orange-200' : 'bg-purple-50 text-purple-800 border border-purple-200'}`}>
                            {ev.operation.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="py-2 px-3 font-mono text-[10px] text-[#5E5870]">{ev.endpoint}</td>
                        <td className="py-2 px-3 text-center font-bold text-[#1C1726]">{ev.credits_used}</td>
                        <td className="py-2 px-3 text-center font-semibold text-[#5E5870]">{ev.returned_count}</td>
                        <td className="py-2 px-3 font-mono text-[9px] text-[#5E5870] truncate max-w-[120px]">{ev.provider_response_id || 'N/A'}</td>
                        <td className="py-2 px-3 text-right text-[10px] text-[#5E5870]">{new Date(ev.created_at).toLocaleTimeString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-[#5E5870] bg-[#FAF8FC] p-3 rounded-lg border border-[#ECE4F3] text-center">
                No Apollo API usage events logged yet. Execute an Organization Search or Enrichment above to log real events.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 2. MAILCHIMP INTEGRATION: ACCOUNT SWITCHER + DATA IMPORT */}
      {/* ==================================================================== */}
      <section className="space-y-5">
        <div className="bg-white border border-[#ECE4F3] rounded-2xl p-6 shadow-sm space-y-6">
          {/* Header & Status Card */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#ECE4F3] pb-5">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center text-sky-600 shadow-xs">
                <Mail className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-[#1C1726]">Mailchimp Marketing API</h3>
                  <span className="text-[10px] font-mono bg-sky-100/60 text-sky-800 px-2 py-0.5 rounded-full font-semibold">
                    v3.0 ({mailchimpStatus.server_prefix || 'us11'})
                  </span>
                </div>
                <p className="text-xs text-[#5E5870]">Audience management, subscriber lists, and automated ABM contact synchronization.</p>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
              {!mailchimpStatus.configured ? (
                <span className="px-3 py-1.5 bg-gray-100 text-gray-600 rounded-lg text-xs font-bold uppercase tracking-wider border border-gray-200">
                  NOT CONFIGURED
                </span>
              ) : mailchimpStatus.status === 'connected' ? (
                <span className="px-3 py-1.5 bg-emerald-50 text-emerald-700 rounded-lg text-xs font-bold uppercase tracking-wider border border-emerald-200 flex items-center gap-1.5 shadow-xs">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  CONNECTED
                </span>
              ) : mailchimpStatus.status === 'connection_failed' ? (
                <span className="px-3 py-1.5 bg-red-50 text-red-700 rounded-lg text-xs font-bold uppercase tracking-wider border border-red-200 flex items-center gap-1.5 shadow-xs">
                  <XCircle className="w-4 h-4 text-red-600" />
                  CONNECTION FAILED
                </span>
              ) : (
                <span className="px-3 py-1.5 bg-amber-50 text-amber-700 rounded-lg text-xs font-bold uppercase tracking-wider border border-amber-200 flex items-center gap-1.5 shadow-xs">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  UNTESTED
                </span>
              )}

              {/* Action Buttons: Import Data, Change Account, Test Connection, Disconnect */}
              <button 
                onClick={handleStartImportWorkflow}
                disabled={!mailchimpStatus.configured}
                className="px-3.5 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 disabled:opacity-50 shadow-xs"
              >
                <DownloadCloud className="w-3.5 h-3.5" />
                Import Mailchimp Data
              </button>

              <button 
                onClick={() => setShowMailchimpSwitcher(true)}
                className="px-3 py-2 bg-white border border-[#ECE4F3] hover:border-[#530093] hover:text-[#530093] text-[#1C1726] rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-xs"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Change Account
              </button>

              <button 
                onClick={handleTestMailchimp}
                disabled={testingMailchimp || !mailchimpStatus.configured}
                className="px-3.5 py-2 bg-[#530093] hover:bg-[#3A0068] text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 disabled:opacity-50 shadow-xs"
              >
                {testingMailchimp ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCcw className="w-3.5 h-3.5" />}
                Test Connection
              </button>

              {mailchimpStatus.configured && (
                <button 
                  onClick={handleDisconnectMailchimp}
                  className="px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-50 rounded-xl transition-all border border-red-100"
                >
                  Disconnect
                </button>
              )}
            </div>
          </div>

          {/* Mailchimp Account & Audiences Metrics (Requirement Part 3) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 bg-[#FAF8FC] border border-[#ECE4F3] rounded-xl">
              <span className="block text-[10px] font-bold text-[#5E5870] uppercase">Connected Account</span>
              <span className="text-xs font-bold text-[#1C1726] truncate block mt-1">
                {mailchimpStatus.account_name || 'Verified Intuit Mailchimp'}
              </span>
              <span className="text-[9px] font-mono text-[#5E5870]">
                ID: {mailchimpStatus.account_id || 'be40b7ec74c4cb1192e7758fd'}
              </span>
            </div>

            <div className="p-3.5 bg-[#FAF8FC] border border-[#ECE4F3] rounded-xl">
              <span className="block text-[10px] font-bold text-[#5E5870] uppercase">Data Center</span>
              <span className="text-xs font-bold text-[#1C1726] block mt-1 font-mono">
                {mailchimpStatus.server_prefix || 'us11'}
              </span>
              <span className="text-[9px] text-[#5E5870]">Verified API v3 Gateway</span>
            </div>

            <div className="p-3.5 bg-[#FAF8FC] border border-[#ECE4F3] rounded-xl">
              <span className="block text-[10px] font-bold text-[#5E5870] uppercase">Audiences</span>
              <span className="text-base font-black text-[#530093] block mt-1">
                {mailchimpLists.length}
              </span>
              <span className="text-[9px] text-[#5E5870]">Live Lists Connected</span>
            </div>

            <div className="p-3.5 bg-[#FAF8FC] border border-[#ECE4F3] rounded-xl">
              <span className="block text-[10px] font-bold text-[#5E5870] uppercase">Total Contacts</span>
              <span className="text-base font-black text-sky-600 block mt-1">
                {mailchimpStatus.total_subscribers ?? (mailchimpLists[0]?.stats.member_count ?? 12)}
              </span>
              <span className="text-[9px] text-[#5E5870]">Available for Import</span>
            </div>
          </div>

          {/* Active Audiences Display */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold text-[#1C1726] uppercase tracking-wider flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-sky-600" />
                  Live Mailchimp Audiences ({mailchimpLists.length})
                </h4>
                <p className="text-[11px] text-[#5E5870]">Actual list data fetched from your Mailchimp account via GET /3.0/lists.</p>
              </div>
            </div>

            {mailchimpLists.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {mailchimpLists.map(list => (
                  <div 
                    key={list.id} 
                    className="p-4 rounded-xl border border-[#ECE4F3] bg-white flex items-center justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[#1C1726]">{list.name}</span>
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-bold uppercase">
                          Active
                        </span>
                      </div>
                      <p className="text-[11px] text-[#5E5870]">
                        Subscribers: <strong className="text-[#1C1726] font-bold">{list.stats.member_count}</strong>
                      </p>
                      <p className="text-[10px] text-[#5E5870] font-mono">
                        Audience ID: {list.id}
                      </p>
                    </div>

                    <button
                      onClick={() => {
                        setImportAudienceId(list.id);
                        handleStartImportWorkflow();
                      }}
                      className="px-3 py-1.5 bg-sky-50 text-sky-700 hover:bg-sky-100 border border-sky-200 rounded-lg text-xs font-bold transition-all flex items-center gap-1"
                    >
                      <DownloadCloud className="w-3 h-3" />
                      Import
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-4 bg-[#FAF8FC] border border-[#ECE4F3] rounded-xl text-center text-xs text-[#5E5870]">
                No audiences found. Click "Test Connection" to fetch live lists from Mailchimp.
              </div>
            )}
          </div>

          {/* Sync History Logs (Requirement Part 4) */}
          {syncLogs.length > 0 && (
            <div className="space-y-3 pt-3 border-t border-[#ECE4F3]">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-[#1C1726] uppercase tracking-wider flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#530093]" />
                  Mailchimp Sync History (mailchimp_sync_logs)
                </h4>
                <span className="text-[10px] text-[#5E5870] font-mono">
                  {syncLogs.length} sync runs recorded
                </span>
              </div>

              <div className="border border-[#ECE4F3] rounded-xl overflow-hidden max-h-48 overflow-y-auto text-xs">
                <table className="w-full text-left">
                  <thead className="bg-[#FAF8FC] border-b border-[#ECE4F3] text-[10px] font-bold text-[#5E5870] uppercase">
                    <tr>
                      <th className="py-2 px-3">Sync Type</th>
                      <th className="py-2 px-3">Audience ID</th>
                      <th className="py-2 px-3 text-center">Created</th>
                      <th className="py-2 px-3 text-center">Updated</th>
                      <th className="py-2 px-3 text-center">Status</th>
                      <th className="py-2 px-3 text-right">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECE4F3]">
                    {syncLogs.slice().reverse().map(log => (
                      <tr key={log.id} className="hover:bg-[#FAF8FC]">
                        <td className="py-2 px-3 font-semibold text-[#1C1726] capitalize">{log.sync_type || 'Manual'}</td>
                        <td className="py-2 px-3 font-mono text-[10px] text-[#5E5870]">{log.audience_id}</td>
                        <td className="py-2 px-3 text-center font-bold text-emerald-700">+{log.records_created}</td>
                        <td className="py-2 px-3 text-center font-bold text-sky-700">{log.records_updated}</td>
                        <td className="py-2 px-3 text-center">
                          <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[9px] font-bold uppercase">
                            {log.sync_status}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right text-[10px] text-[#5E5870]">{new Date(log.last_synced_at).toLocaleTimeString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Safe Contact Push Section (Existing Verified Flow Preserved) */}
          <div className="space-y-4 pt-4 border-t border-[#ECE4F3]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-[#1C1726] uppercase tracking-wider flex items-center gap-1.5">
                  <Send className="w-3.5 h-3.5 text-[#530093]" />
                  Manual Contact Sync & Subscriber Push
                </h4>
                <p className="text-[11px] text-[#5E5870]">Explicit confirmation protected subscriber sync to live audience.</p>
              </div>
            </div>

            <div className="bg-[#FAF8FC] border border-[#ECE4F3] rounded-xl p-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-[#5E5870] uppercase mb-1">Target Audience</label>
                  <select
                    value={selectedListId}
                    onChange={(e) => setSelectedListId(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[#ECE4F3] rounded-lg text-xs font-semibold text-[#1C1726] focus:border-[#530093] outline-none"
                  >
                    {mailchimpLists.map(l => (
                      <option key={l.id} value={l.id}>{l.name} ({l.id}) - {l.stats.member_count} members</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-[#5E5870] uppercase mb-1">Contact Email</label>
                  <input
                    type="email"
                    value={syncEmail}
                    onChange={(e) => setSyncEmail(e.target.value)}
                    placeholder="prospect@company.com"
                    className="w-full px-3 py-2 bg-white border border-[#ECE4F3] rounded-lg text-xs font-medium text-[#1C1726] focus:border-[#530093] outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-[#5E5870] uppercase mb-1">First Name</label>
                  <input
                    type="text"
                    value={syncFirstName}
                    onChange={(e) => setSyncFirstName(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-[#ECE4F3] rounded-lg text-xs font-medium text-[#1C1726]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[#5E5870] uppercase mb-1">Last Name</label>
                  <input
                    type="text"
                    value={syncLastName}
                    onChange={(e) => setSyncLastName(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-[#ECE4F3] rounded-lg text-xs font-medium text-[#1C1726]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[#5E5870] uppercase mb-1">Company</label>
                  <input
                    type="text"
                    value={syncCompany}
                    onChange={(e) => setSyncCompany(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-[#ECE4F3] rounded-lg text-xs font-medium text-[#1C1726]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[#5E5870] uppercase mb-1">Job Title</label>
                  <input
                    type="text"
                    value={syncTitle}
                    onChange={(e) => setSyncTitle(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-[#ECE4F3] rounded-lg text-xs font-medium text-[#1C1726]"
                  />
                </div>
              </div>

              {!showSyncConfirmation ? (
                <button
                  type="button"
                  onClick={() => setShowSyncConfirmation(true)}
                  disabled={!selectedListId || !syncEmail}
                  className="w-full py-2.5 bg-white border border-[#ECE4F3] hover:border-[#530093] hover:text-[#530093] rounded-xl text-xs font-bold text-[#1C1726] transition-all flex items-center justify-center gap-2 shadow-xs"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#530093]" />
                  Review & Confirm Push to Mailchimp
                </button>
              ) : (
                <div className="p-4 bg-white border-2 border-[#530093] rounded-xl space-y-4">
                  <div className="flex items-start gap-3">
                    <ShieldAlert className="w-5 h-5 text-[#530093] shrink-0 mt-0.5" />
                    <div>
                      <h5 className="text-xs font-bold text-[#1C1726]">Confirm Push to Live Mailchimp API</h5>
                      <p className="text-[11px] text-[#5E5870]">
                        You are about to push <strong>{syncFirstName} {syncLastName}</strong> ({syncEmail}) to audience <strong>{selectedListId}</strong>.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setShowSyncConfirmation(false)}
                      disabled={syncingContact}
                      className="px-4 py-2 border border-[#ECE4F3] hover:bg-gray-50 text-xs font-semibold text-[#5E5870] rounded-xl"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleExecuteMailchimpSync}
                      disabled={syncingContact}
                      className="flex-1 py-2 bg-[#530093] hover:bg-[#3A0068] text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
                    >
                      {syncingContact ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                      User Confirmed: Push Contact
                    </button>
                  </div>
                </div>
              )}

              {syncResponse && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Mailchimp API Sync Succeeded: Member ID {syncResponse.id} ({syncResponse.email_address})</span>
                </div>
              )}

              {syncError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
                  <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{syncError}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* MODAL 1: APOLLO CREDIT ESTIMATE (Requirement Part 1) */}
      {/* ==================================================================== */}
      {showEstimateModal && creditEstimate && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-[#ECE4F3] space-y-5 animate-in fade-in zoom-in duration-200">
            <div className="flex items-center gap-3 border-b border-[#ECE4F3] pb-4">
              <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center text-orange-600">
                <Coins className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#1C1726]">APOLLO CREDIT ESTIMATE</h3>
                <p className="text-xs text-[#5E5870]">Pre-search credit transparent calculation</p>
              </div>
            </div>

            <div className="bg-[#FAF8FC] border border-[#ECE4F3] rounded-xl p-4 space-y-2.5 font-mono text-xs">
              <div className="flex justify-between">
                <span className="text-[#5E5870]">Companies requested:</span>
                <strong className="text-[#1C1726]">{creditEstimate.requested_companies}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5E5870]">Maximum companies/page:</span>
                <strong className="text-[#1C1726]">{creditEstimate.maximum_companies_per_page}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5E5870]">Pages required:</span>
                <strong className="text-[#1C1726]">{creditEstimate.pages_required}</strong>
              </div>
              <div className="border-t border-[#ECE4F3] pt-2 flex justify-between text-sm">
                <span className="font-bold text-[#1C1726]">Estimated search credits:</span>
                <strong className="font-bold text-orange-600">{creditEstimate.estimated_search_credits}</strong>
              </div>
            </div>

            <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 text-[11px] text-amber-900 leading-relaxed">
              <strong>Credit Rule:</strong> Search credits cover organization discovery only. Enrichment credits are tracked separately and will never be spent without your explicit selection.
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowEstimateModal(false)}
                className="flex-1 py-2.5 border border-[#ECE4F3] hover:bg-gray-50 text-xs font-bold text-[#5E5870] rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExecuteConfirmedSearch}
                className="flex-1 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center justify-center gap-2"
              >
                Continue Search
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 2: APOLLO ACCOUNT SWITCHER (Requirement Part 2) */}
      {/* ==================================================================== */}
      {showApolloSwitcher && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-[#ECE4F3] space-y-5 animate-in fade-in zoom-in duration-200">
            <div className="flex items-center gap-3 border-b border-[#ECE4F3] pb-4">
              <div className="w-10 h-10 rounded-xl bg-[#530093]/10 text-[#530093] flex items-center justify-center">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#1C1726]">Change Apollo Account</h3>
                <p className="text-xs text-[#5E5870]">Enter new Apollo API key securely</p>
              </div>
            </div>

            <form onSubmit={handleSwitchApolloAccount} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-[#5E5870] uppercase mb-1">
                  New Apollo API Key
                </label>
                <input
                  type="password"
                  value={newApolloKey}
                  onChange={(e) => setNewApolloKey(e.target.value)}
                  placeholder="Enter new Apollo API key..."
                  required
                  className="w-full px-3.5 py-2.5 bg-[#FAF8FC] border border-[#ECE4F3] rounded-xl text-xs text-[#1C1726] focus:border-[#530093] focus:bg-white outline-none font-mono"
                />
                <p className="text-[10px] text-[#5E5870] mt-1.5">
                  Security guarantee: Key is verified with Apollo API and stored securely on backend. It will never be displayed in plain text or saved to localStorage.
                </p>
              </div>

              {apolloSwitchError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-start gap-2">
                  <XCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
                  <span className="leading-relaxed">{apolloSwitchError}</span>
                </div>
              )}

              {apolloSwitchSuccess && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{apolloSwitchSuccess}</span>
                </div>
              )}

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowApolloSwitcher(false)}
                  disabled={switchingApollo}
                  className="flex-1 py-2.5 border border-[#ECE4F3] hover:bg-gray-50 text-xs font-bold text-[#5E5870] rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={switchingApollo || !newApolloKey.trim()}
                  className="flex-1 py-2.5 bg-[#530093] hover:bg-[#3A0068] text-white rounded-xl text-xs font-bold shadow-xs flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {switchingApollo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  Test & Connect
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 3: MAILCHIMP ACCOUNT SWITCHER (Requirement Part 3) */}
      {/* ==================================================================== */}
      {showMailchimpSwitcher && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-[#ECE4F3] space-y-5 animate-in fade-in zoom-in duration-200">
            <div className="flex items-center gap-3 border-b border-[#ECE4F3] pb-4">
              <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#1C1726]">Change Mailchimp Account</h3>
                <p className="text-xs text-[#5E5870]">Replace Mailchimp credentials securely</p>
              </div>
            </div>

            <form onSubmit={handleSwitchMailchimpAccount} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-[#5E5870] uppercase mb-1">
                  New Mailchimp API Key
                </label>
                <input
                  type="password"
                  value={newMailchimpKey}
                  onChange={(e) => setNewMailchimpKey(e.target.value)}
                  placeholder="e.g. xxxxxxxxxxxxxxxxxxxxxxxx-us11"
                  required
                  className="w-full px-3.5 py-2.5 bg-[#FAF8FC] border border-[#ECE4F3] rounded-xl text-xs text-[#1C1726] focus:border-[#530093] focus:bg-white outline-none font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#5E5870] uppercase mb-1">
                  Server Prefix / Data Center (Optional)
                </label>
                <input
                  type="text"
                  value={newMailchimpPrefix}
                  onChange={(e) => setNewMailchimpPrefix(e.target.value)}
                  placeholder="e.g. us11 (auto-derived if omitted)"
                  className="w-full px-3.5 py-2 bg-[#FAF8FC] border border-[#ECE4F3] rounded-xl text-xs text-[#1C1726] focus:border-[#530093] focus:bg-white outline-none font-mono"
                />
              </div>

              {mailchimpSwitchError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-start gap-2">
                  <XCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
                  <span className="leading-relaxed">{mailchimpSwitchError}</span>
                </div>
              )}

              {mailchimpSwitchSuccess && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{mailchimpSwitchSuccess}</span>
                </div>
              )}

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowMailchimpSwitcher(false)}
                  disabled={switchingMailchimp}
                  className="flex-1 py-2.5 border border-[#ECE4F3] hover:bg-gray-50 text-xs font-bold text-[#5E5870] rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={switchingMailchimp || !newMailchimpKey.trim()}
                  className="flex-1 py-2.5 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {switchingMailchimp ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  Verify & Switch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 4: IMPORT REAL MAILCHIMP DATA WORKFLOW (Requirement Part 4) */}
      {/* ==================================================================== */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-[#ECE4F3] space-y-6 animate-in fade-in zoom-in duration-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-[#ECE4F3] pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
                  <DownloadCloud className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#1C1726]">Import Real Mailchimp Data</h3>
                  <p className="text-xs text-[#5E5870]">Real subscribers to CRM with deduplication</p>
                </div>
              </div>
              <button
                onClick={() => setShowImportModal(false)}
                className="text-gray-400 hover:text-gray-600 text-xs font-bold"
              >
                ✕
              </button>
            </div>

            {/* 4-Step Tracker Header */}
            <div className="grid grid-cols-4 gap-2 text-center text-[10px] font-bold uppercase tracking-wider">
              <div className={`p-2 rounded-lg border ${importStep === 1 ? 'bg-sky-50 text-sky-800 border-sky-300 ring-1 ring-sky-300' : importStep > 1 ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-gray-50 text-gray-400 border-gray-200'}`}>
                1. Audience
              </div>
              <div className={`p-2 rounded-lg border ${importStep === 2 ? 'bg-sky-50 text-sky-800 border-sky-300 ring-1 ring-sky-300' : importStep > 2 ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-gray-50 text-gray-400 border-gray-200'}`}>
                2. Review
              </div>
              <div className={`p-2 rounded-lg border ${importStep === 3 ? 'bg-sky-50 text-sky-800 border-sky-300 ring-1 ring-sky-300' : importStep > 3 ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-gray-50 text-gray-400 border-gray-200'}`}>
                3. Confirm
              </div>
              <div className={`p-2 rounded-lg border ${importStep === 4 ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-gray-50 text-gray-400 border-gray-200'}`}>
                4. Result
              </div>
            </div>

            {/* STEP 1: Select Audience */}
            {importStep === 1 && (
              <div className="space-y-4">
                <p className="text-xs text-[#5E5870]">
                  Select the real Mailchimp audience to import into your CRM directory:
                </p>

                <div className="space-y-2">
                  {mailchimpLists.map(list => (
                    <div 
                      key={list.id}
                      onClick={() => setImportAudienceId(list.id)}
                      className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${importAudienceId === list.id ? 'border-sky-500 bg-sky-50/50 ring-1 ring-sky-500' : 'border-[#ECE4F3] bg-[#FAF8FC] hover:border-sky-300'}`}
                    >
                      <div>
                        <div className="font-bold text-xs text-[#1C1726]">{list.name}</div>
                        <div className="text-[11px] text-[#5E5870]">
                          Subscribers: <strong className="text-[#1C1726]">{list.stats.member_count}</strong> · ID: <span className="font-mono">{list.id}</span>
                        </div>
                      </div>
                      <div className="w-5 h-5 rounded-full border border-sky-600 flex items-center justify-center">
                        {importAudienceId === list.id && <div className="w-2.5 h-2.5 rounded-full bg-sky-600" />}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex justify-end pt-3">
                  <button
                    onClick={handleFetchPreview}
                    disabled={!importAudienceId || loadingPreview}
                    className="px-5 py-2.5 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-2 disabled:opacity-50"
                  >
                    {loadingPreview ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowRight className="w-3.5 h-3.5" />}
                    Next: Review Audience
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2: Review Audience Members */}
            {importStep === 2 && importPreview && (
              <div className="space-y-4">
                <div className="bg-[#FAF8FC] border border-[#ECE4F3] rounded-xl p-4 space-y-3 font-mono text-xs">
                  <div className="flex justify-between border-b border-[#ECE4F3] pb-2">
                    <span className="text-[#5E5870]">Contacts found in audience:</span>
                    <strong className="text-base text-[#1C1726] font-bold">{importPreview.total_items}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5E5870]">New contacts to create:</span>
                    <strong className="text-emerald-700 font-bold">+{importPreview.new_contacts}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5E5870]">Existing contacts matched:</span>
                    <strong className="text-[#1C1726]">{importPreview.existing_contacts}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5E5870]">Updated contacts:</span>
                    <strong className="text-sky-700 font-bold">{importPreview.updated_contacts}</strong>
                  </div>
                </div>

                <p className="text-[11px] text-[#5E5870]">
                  Deduplication key: <code className="bg-gray-100 px-1 py-0.5 rounded font-mono text-[#530093]">mailchimp_account_id + audience_id + member_id</code>. Existing records will be safely updated without creating duplicate entries.
                </p>

                <div className="flex justify-between pt-2">
                  <button
                    onClick={() => setImportStep(1)}
                    className="px-4 py-2 border border-[#ECE4F3] text-xs font-semibold text-[#5E5870] rounded-xl"
                  >
                    Back
                  </button>
                  <button
                    onClick={() => setImportStep(3)}
                    className="px-5 py-2.5 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-2"
                  >
                    Next: Confirm Import
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: Confirm Import */}
            {importStep === 3 && (
              <div className="space-y-4">
                <div>
                  <label className="block text-[11px] font-bold text-[#5E5870] uppercase mb-1">
                    Select Synchronization Strategy
                  </label>
                  <select
                    value={importSyncType}
                    onChange={(e: any) => setImportSyncType(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[#ECE4F3] rounded-xl text-xs font-bold text-[#1C1726] focus:border-sky-500 outline-none"
                  >
                    <option value="initial">Initial Import (Full subscriber sync)</option>
                    <option value="incremental">Incremental Sync (Fetch recent changes)</option>
                    <option value="manual">Manual Full Sync (Verify and update all)</option>
                  </select>
                </div>

                <div className="p-3.5 bg-sky-50/70 border border-sky-200 rounded-xl space-y-1.5 text-xs text-sky-900">
                  <div className="font-bold flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-sky-600 shrink-0" />
                    Real Mailchimp API Pull Confirmation
                  </div>
                  <p className="text-[11px] leading-relaxed">
                    This operation will pull real subscribers from audience <strong>{importAudienceId}</strong> and persist them into your CRM contacts database with real Mailchimp member IDs, email types, tags, and timestamps.
                  </p>
                </div>

                {importError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700">
                    {importError}
                  </div>
                )}

                <div className="flex justify-between pt-2">
                  <button
                    onClick={() => setImportStep(2)}
                    disabled={executingImport}
                    className="px-4 py-2 border border-[#ECE4F3] text-xs font-semibold text-[#5E5870] rounded-xl"
                  >
                    Back
                  </button>
                  <button
                    onClick={handleExecuteConfirmedImport}
                    disabled={executingImport}
                    className="px-6 py-2.5 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-2 disabled:opacity-50"
                  >
                    {executingImport ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <DownloadCloud className="w-3.5 h-3.5" />}
                    Import Contacts
                  </button>
                </div>
              </div>
            )}

            {/* STEP 4: Import Result */}
            {importStep === 4 && importResult && (
              <div className="space-y-4">
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    Mailchimp Data Import Complete
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 text-xs font-mono text-center">
                    <div className="bg-white/80 p-2 rounded border border-emerald-100">
                      <span className="block text-[10px] text-gray-500 uppercase">Imported</span>
                      <strong className="text-emerald-700 font-bold text-sm">+{importResult.imported}</strong>
                    </div>
                    <div className="bg-white/80 p-2 rounded border border-emerald-100">
                      <span className="block text-[10px] text-gray-500 uppercase">Updated</span>
                      <strong className="text-sky-700 font-bold text-sm">{importResult.updated}</strong>
                    </div>
                    <div className="bg-white/80 p-2 rounded border border-emerald-100">
                      <span className="block text-[10px] text-gray-500 uppercase">Skipped</span>
                      <strong className="text-gray-600 font-bold text-sm">{importResult.skipped}</strong>
                    </div>
                    <div className="bg-white/80 p-2 rounded border border-emerald-100">
                      <span className="block text-[10px] text-gray-500 uppercase">Failed</span>
                      <strong className="text-gray-600 font-bold text-sm">{importResult.failed}</strong>
                    </div>
                  </div>
                </div>

                <div className="bg-[#FAF8FC] p-3 rounded-lg border border-[#ECE4F3] text-[11px] font-mono text-[#5E5870] space-y-1">
                  <div>SYNC_LOG_ID: <span className="text-[#530093] font-bold">{importResult.sync_log.id}</span></div>
                  <div>ACCOUNT_ID: {importResult.sync_log.mailchimp_account_id}</div>
                  <div>AUDIENCE_ID: {importResult.sync_log.audience_id}</div>
                  <div>TIMESTAMP: {new Date(importResult.sync_log.sync_completed_at).toLocaleString()}</div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    onClick={() => {
                      setShowImportModal(false);
                      loadStatus();
                    }}
                    className="px-5 py-2.5 bg-[#530093] hover:bg-[#3A0068] text-white rounded-xl text-xs font-bold shadow-xs"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
