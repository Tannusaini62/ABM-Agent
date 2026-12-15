import { SendEmailsView } from './components/linkedin/SendEmailsView';
import { EmailAnalyticsView } from './components/linkedin/EmailAnalyticsView';
import { LinkedInEmailsView, AllDraftsView } from './components/linkedin/LinkedInEmailsView';
import { HowToUseGuide } from './components/guide/HowToUseGuide';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Sidebar, NavItemKey } from './components/layout/Sidebar';
import { NewVersionBanner } from './components/layout/NewVersionBanner';
import { SetupAdminModal } from './components/auth/SetupAdminModal';
import { AccountsPanel, CompanyResearchPanel, PeopleResearchPanel } from './components/campaigns/CampaignFlowPanels';
import { KnowledgeBaseView } from './components/knowledge/KnowledgeBaseView';
import { ImageLibraryView } from './components/images/ImageLibraryView';
import { MailChainView } from './components/mailChain/MailChainView';
import { EmailDesignerView } from './components/designer/EmailDesignerView';
import { ApprovalCenterView } from './components/approvals/ApprovalCenterView';
import { Header } from './components/layout/Header';
import { DashboardView } from './components/dashboard/DashboardView';
import { CampaignDetailsView } from './components/campaigns/CampaignDetailsView';
import { TargetAccountsView } from './components/campaigns/TargetAccountsView';
import { CampaignCreationModal } from './components/campaigns/CampaignCreationModal';
import { IcpBuilderView } from './components/icp/IcpBuilderView';

import { AgentWorkspace } from './components/agent/AgentWorkspace';
import { NewsSignalsView } from './components/research/NewsSignalsView';
import { OutreachView } from './components/outreach/OutreachView';
import { ContactsView } from './components/contacts/ContactsView';
import { MailchimpAudiencesView } from './components/mailchimp/MailchimpAudiencesView';
import { AnalyticsView } from './components/analytics/AnalyticsView';
import { AutomationWorkspace } from './components/automation/AutomationWorkspace';
import { AgentActivityView } from './components/activity/AgentActivityView';
import { SettingsView } from './components/settings/SettingsView';
import { SuccessToast, ToastMessage } from './components/common/SuccessToast';
import { LoadingState } from './components/common/LoadingState';
import { ErrorState } from './components/common/ErrorState';
import { campaignService } from './services/campaignService';
import { Campaign, TargetAccount, CampaignCreateInput } from './types/campaign';
import { User, ActivityLogEntry } from './types/user';
import { LoginModal } from './components/auth/LoginModal';
import { TeamUsersView } from './components/team/TeamUsersView';
import { CampaignsHub } from './components/campaigns/CampaignsHub';
import { AbmManagerView } from './components/abmManager/AbmManagerView';
import { KnowledgeHub } from './components/knowledge/KnowledgeHub';

export default function App() {
  const [currentView, setCurrentView] = useState<NavItemKey>('dashboard');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Campaign state (saved in MySQL)
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [targetAccounts, setTargetAccounts] = useState<TargetAccount[]>([]);
  const [selectedCampaign, setSelectedCampaign] = useState<Campaign | null>(null);
  const [isCampaignModalOpen, setIsCampaignModalOpen] = useState(false);

  // Loading & Global Error States
  const [initialLoading, setInitialLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // User & Activity State
  const [users, setUsers] = useState<User[]>([
    // Placeholder until the login session loads; real accounts live in MySQL (Team & Users → Login accounts).
    { id: 'u_me', name: 'You', email: '', role: 'Admin', status: 'Active', created_at: new Date().toISOString() },
  ]);
  const [currentUser, setCurrentUser] = useState<User>(users[0]);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  // Bumped after sign-in so the open page loads its data again (calls made before sign-in got "Please log in").
  const [sessionKey, setSessionKey] = useState(0);
  const [setupOpen, setSetupOpen] = useState(false); // first run: create the admin account
  // Settings are for admins only (server checks too). null = not known yet.
  const [sessionRole, setSessionRole] = useState<string | null>(null);
  const [authOn, setAuthOn] = useState(true);
  // Server-side login session: on Vercel every API call needs it, so the app asks to log in first.
  useEffect(() => {
    fetch('/api/auth/session', { credentials: 'same-origin' }).then(r => r.json()).then(d => {
      setAuthOn(d?.required !== false); setSessionRole(d?.user?.role || null);
      if (d?.user) {
        const known = users.find(u => u.email.toLowerCase() === String(d.user.email).toLowerCase());
        setCurrentUser(known || { id: `user_${d.user.email}`, name: d.user.name, email: d.user.email, role: 'Admin', status: 'Active', created_at: new Date().toISOString() });
      } else if (d?.needs_setup) setSetupOpen(true);
      else if (d?.required) setIsLoginModalOpen(true);
    }).catch(() => {});
    // Back from the Google Drive sign-in: open Integrations and show the result.
    try {
      const q = new URLSearchParams(window.location.search); const d = q.get('drive');
      const o = q.get('outlook');
      if (o) { setCurrentView('settings-integrations' as any); showToast(o === 'connected' ? 'Outlook connected' : 'Outlook not connected', q.get('outlook_msg') || undefined, o === 'connected' ? 'success' : 'error'); window.history.replaceState({}, '', window.location.pathname); }
      if (d) {
        setCurrentView('settings-integrations' as any);
        showToast(d === 'connected' ? 'Google Drive connected' : 'Google Drive not connected', q.get('drive_msg') || undefined, d === 'connected' ? 'success' : 'error');
        window.history.replaceState({}, '', window.location.pathname);
      }
    } catch {}
    const onAuth = () => setIsLoginModalOpen(true);
    const onSetup = () => setSetupOpen(true);
    window.addEventListener('abm-auth-required', onAuth);
    window.addEventListener('abm-setup-admin', onSetup);
    return () => { window.removeEventListener('abm-auth-required', onAuth); window.removeEventListener('abm-setup-admin', onSetup); };
  }, []);
  const [activityLogs, setActivityLogs] = useState<ActivityLogEntry[]>([
    {
      id: 'log_1',
      userId: users[0].id,
      userName: users[0].name,
      userEmail: users[0].email,
      role: users[0].role,
      action: 'Session Login via Email OTP',
      details: 'Successfully authenticated session with verified OTP code.',
      timestamp: new Date().toISOString(),
    },
  ]);

  const logActivity = (action: string, details: string) => {
    const newLog: ActivityLogEntry = {
      id: `log_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      userId: currentUser.id,
      userName: currentUser.name,
      userEmail: currentUser.email,
      role: currentUser.role,
      action,
      details,
      timestamp: new Date().toISOString(),
    };
    setActivityLogs((prev) => [newLog, ...prev]);
  };

  const handleAddUser = (userData: { name: string; email: string; role: User['role'] }) => {
    const newUser: User = {
      id: `user_${Date.now()}`,
      name: userData.name,
      email: userData.email,
      role: userData.role,
      status: 'Active',
      created_at: new Date().toISOString(),
    };
    setUsers((prev) => [...prev, newUser]);
    logActivity('Added New Team User', `Invited ${newUser.name} (${newUser.email}) with role ${newUser.role}.`);
  };

  const handleDeleteUser = (id: string) => {
    const target = users.find((u) => u.id === id);
    setUsers((prev) => prev.filter((u) => u.id !== id));
    if (target) {
      logActivity('Removed Team User', `Deleted user profile for ${target.name} (${target.email}).`);
    }
  };

  const handleSwitchUser = (user: User) => {
    setCurrentUser(user);
    logActivity('Switched User Profile', `Active session profile switched to ${user.name} (${user.role}).`);
  };

  const handleLoginSuccess = (user: User, otpCode: string) => {
    if (!users.some((u) => u.id === user.id)) {
      setUsers((prev) => [...prev, user]);
    }
    setCurrentUser(user);
    setIsLoginModalOpen(false);
    void loadData();
    setSessionKey((k) => k + 1);
    fetch('/api/auth/session', { credentials: 'same-origin' }).then(r => r.json()).then(d => setSessionRole(d?.user?.role || null)).catch(() => {});
    showToast('Login Successful', `Signed in as ${user.name}.`);
    logActivity('Password Login', `Signed in as ${user.email}.`);
  };

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = (title: string, message?: string, type: ToastMessage['type'] = 'success') => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    setToasts((prev) => [...prev, { id, title, message, type }]);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const loadData = async () => {
    try {
      setLoadError(null);
      const [c, a] = await Promise.all([
        campaignService.getCampaigns().catch((err) => {
          console.warn('Campaigns fetch notice:', err);
          return [];
        }),
        campaignService.getTargetAccounts().catch((err) => {
          console.warn('Target accounts fetch notice:', err);
          return [];
        }),
      ]);
      setCampaigns(c || []);
      setTargetAccounts(a || []);

      // Keep selectedCampaign synchronized with fresh database record if active
      if (selectedCampaign && c && c.length > 0) {
        const found = c.find((item) => item.id === selectedCampaign.id);
        if (found) {
          setSelectedCampaign(found);
        }
      }
    } catch (err: any) {
      console.warn('Workspace data initialization notice:', err);
      setCampaigns([]);
      setTargetAccounts([]);
    } finally {
      setInitialLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSaveCampaign = async (campaignData: CampaignCreateInput) => {
    const saved = await campaignService.createCampaign(campaignData);
    await loadData();
    showToast('Campaign saved', `"${saved.name}" has been registered in the database.`);
  };

  const handleDeleteCampaign = async (id: string) => {
    try {
      await campaignService.deleteCampaign(id);
      if (selectedCampaign?.id === id) {
        setSelectedCampaign(null);
      }
      await loadData();
      showToast('Campaign Removed', 'Campaign and linked records deleted from database.', 'info');
    } catch (err: any) {
      showToast('Delete Failed', err.message, 'error');
    }
  };

  const handleAddTargetAccount = async (
    campaignId: string,
    data: {
      company_name: string;
      website: string;
      country: string;
      industry: string;
      company_size: string;
    }
  ) => {
    await campaignService.createTargetAccount(campaignId, data);
    await loadData();
    showToast('Target Account Saved', `"${data.company_name}" persisted to public.target_accounts.`);
  };

  const handleImportCsvAccounts = async (
    campaignId: string,
    items: Array<{
      company_name: string;
      website: string;
      country: string;
      industry: string;
      company_size: string;
    }>
  ) => {
    let successCount = 0;
    for (const item of items) {
      try {
        await campaignService.createTargetAccount(campaignId, item);
        successCount++;
      } catch {
        // Continue on conflicts/duplicates
      }
    }
    await loadData();
    showToast('Accounts Imported', `Persisted ${successCount} accounts to database.`);
  };

  const handleDeleteAccount = async (id: string) => {
    try {
      await campaignService.deleteTargetAccount(id);
      await loadData();
      showToast('Account Deleted', 'Target account removed.', 'info');
    } catch (err: any) {
      showToast('Delete Failed', err.message, 'error');
    }
  };

  return (
    <div className="min-h-screen brand-app text-[#1C1726] flex">
      {/* Sidebar Navigation */}
      <Sidebar
        currentView={currentView}
        onNavigate={(view) => {
          // If navigating directly to campaigns, clear selectedCampaign to show catalog
          if (view === 'campaigns') {
            setSelectedCampaign(null);
          }
          // Campaigns may have been deleted on another page (e.g. AI ABM Manager): load the list again.
          if (view === 'dashboard' || view === 'campaigns') void loadData();
          setCurrentView(view);
        }}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        currentUser={currentUser}
        onLogout={() => { fetch('/api/auth/logout', { method: 'POST' }).finally(() => setIsLoginModalOpen(true)); }}
      />

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0 min-h-screen">
        <NewVersionBanner />
        <Header
          currentView={currentView}
          onOpenMobile={() => setMobileSidebarOpen(true)}
        />

        <main key={sessionKey} className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto">
          {initialLoading ? (
            <LoadingState message="Loading ABM workspace..." />
          ) : loadError ? (
            <ErrorState
              title="Database Connection Notice"
              message={loadError}
              onRetry={loadData}
            />
          ) : (
            <>
              {currentView === 'ai-abm-manager' && <AbmManagerView onNavigate={(v) => setCurrentView(v as any)} />}
              {currentView === 'agent-workspace' && <HowToUseGuide onNavigate={(v) => setCurrentView(v as any)} />}
              {currentView === 'agent-workspace' && (
                <AgentWorkspace />
              )}



              {currentView === 'dashboard' && (
                <DashboardView
                  userName={currentUser.email ? currentUser.name : undefined}
                  campaigns={campaigns}
                  targetAccounts={targetAccounts}
                  targetAccountsCount={targetAccounts.length}
                  onCreateCampaign={() => setIsCampaignModalOpen(true)}
                  onRunResearch={() => setCurrentView('company-research')}
                  onNavigate={(view) => {
                    setSelectedCampaign(null);
                    setCurrentView(view);
                  }}
                />
              )}

              {currentView === 'campaigns' && !selectedCampaign && (
                <CampaignsHub
                  reloadKey={campaigns}
                  onCreateCampaign={() => setIsCampaignModalOpen(true)}
                  onDeleteCampaign={handleDeleteCampaign}
                  onNavigate={(v) => setCurrentView(v as any)}
                />
              )}

              {currentView === 'campaigns' && selectedCampaign && (
                <CampaignDetailsView
                  campaign={selectedCampaign}
                  onBack={() => setSelectedCampaign(null)}
                  onUpdateCampaign={loadData}
                  onDeleteCampaign={handleDeleteCampaign}
                  onShowSuccess={showToast}
                  onShowError={(t, m) => showToast(t, m, 'error')}
                />
              )}

              {currentView === 'target-accounts' && (
                <div className="space-y-6"><AccountsPanel onNavigate={setCurrentView} /><TargetAccountsView
                  accounts={targetAccounts}
                  campaigns={campaigns}
                  onAddAccount={handleAddTargetAccount}
                  onImportCsv={handleImportCsvAccounts}
                  onDeleteAccount={handleDeleteAccount}
                  onCreateCampaign={() => setIsCampaignModalOpen(true)}
                  onAccountUpdated={loadData}
                  onShowSuccess={showToast}
                  onShowError={(t, m) => showToast(t, m, 'error')}
                /></div>
              )}

              {currentView === 'icp' && (
                <IcpBuilderView
                  campaignId={selectedCampaign?.id}
                  onShowSuccess={showToast}
                  onAccountsAdded={loadData}
                  onNavigate={(view) => setCurrentView(view)}
                  onCreateCampaign={() => setIsCampaignModalOpen(true)}
                />
              )}

              {currentView === 'company-research' && (
                <div className="space-y-6 max-w-6xl mx-auto"><CompanyResearchPanel onNavigate={setCurrentView} /></div>
              )}

              {currentView === 'people-research' && (
                <div className="space-y-6 max-w-6xl mx-auto"><PeopleResearchPanel onNavigate={setCurrentView} /></div>
              )}

              {currentView === 'news-signals' && (
                <NewsSignalsView />
              )}

              {currentView === 'li-emails' && <LinkedInEmailsView onSeeAll={() => setCurrentView('li-drafts' as any)} />}
              {currentView === 'send-emails' && <SendEmailsView />}
              {currentView === 'email-analytics' && <EmailAnalyticsView />}
              {currentView === 'li-drafts' && <AllDraftsView onBack={() => setCurrentView('li-emails' as any)} />}
              {currentView === 'email-drafts' && (
                <OutreachView
                  initialTab="drafts"
                  onNavigate={setCurrentView}
                />
              )}

              {currentView === 'approval-queue' && (
                <OutreachView
                  initialTab="approval-queue"
                  onNavigate={setCurrentView}
                />
              )}

              {currentView === 'sent-emails' && (
                <OutreachView
                  initialTab="sent"
                  onNavigate={setCurrentView}
                />
              )}

              {currentView === 'follow-ups' && (
                <OutreachView
                  initialTab="follow-ups"
                  onNavigate={setCurrentView}
                />
              )}

              {currentView === 'contacts' && (
                <ContactsView />
              )}

              {currentView === 'knowledge-base' && <KnowledgeHub />}
              {currentView === 'email-designer' && <EmailDesignerView />}
              {currentView === 'image-library' && <ImageLibraryView />}
              {currentView === 'mail-chain' && <MailChainView onNavigate={(v) => setCurrentView(v as any)} />}
              {currentView === 'approval-center' && <><SendEmailsView mode="approve" /><div className="h-6" /><ApprovalCenterView /></>}

              {currentView === 'mailchimp-audiences' && (
                <MailchimpAudiencesView
                  onNavigateToContacts={() => setCurrentView('contacts')}
                />
              )}

              {currentView === 'automation' && (
                <AutomationWorkspace />
              )}

              {currentView === 'analytics' && (
                <AnalyticsView />
              )}

              {currentView === 'agent-activity' && (
                <AgentActivityView onShowSuccess={showToast} />
              )}

              {currentView === 'team-users' && (
                <TeamUsersView
                  users={users}
                  activityLogs={activityLogs}
                  currentUser={currentUser}
                  onAddUser={handleAddUser}
                  onDeleteUser={handleDeleteUser}
                  onSwitchUser={handleSwitchUser}
                  onShowSuccess={showToast}
                />
              )}

              {(currentView === 'settings' || currentView === 'settings-integrations') && authOn && sessionRole !== 'admin' && (
                <div className="max-w-xl mx-auto mt-16 bg-white border border-[#ECE4F3] rounded-xl p-6 text-center">
                  <h2 className="text-base font-semibold text-[#1C1726]">Settings are for admins only</h2>
                  <p className="text-sm text-[#5E5870] mt-1">Ask an admin to change integrations, API keys or other settings.</p>
                </div>
              )}

              {currentView === 'settings' && (!authOn || sessionRole === 'admin') && (
                <SettingsView
                  onShowSuccess={showToast}
                />
              )}

              {currentView === 'settings-integrations' && (!authOn || sessionRole === 'admin') && (
                <SettingsView
                  onShowSuccess={showToast}
                  initialTab="integrations"
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Global Campaign Creation Modal */}
      <CampaignCreationModal
        isOpen={isCampaignModalOpen}
        onClose={() => setIsCampaignModalOpen(false)}
        onSave={handleSaveCampaign}
      />

      <SetupAdminModal isOpen={setupOpen} onDone={() => window.location.reload()} />

      {/* Email OTP Login Modal */}
      <LoginModal
        isOpen={isLoginModalOpen}
        users={users}
        onLoginSuccess={handleLoginSuccess}
      />

      {/* Toast Feedback */}
      <SuccessToast toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
