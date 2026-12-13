import React, { useState } from 'react';
import {
  LayoutDashboard,
  Target,
  Search,
  Send,
  Users,
  BarChart3,
  Bot,
  Settings,
  LogOut,
  ChevronDown,
  Building2,
  FileText,
  UserSearch,
  Radio,
  Clock,
  CheckCircle,
  Inbox,
  Sparkles,
  Zap,
  Globe2,
  Mail,
  BookOpen,
  LayoutTemplate,
  ShieldCheck, Image as ImageIcon, Link2 } from 'lucide-react';

declare const __APP_VERSION__: string;

export type NavItemKey =
  | 'ai-abm-manager'
  | 'agent-workspace'
  | 'market-intelligence'
  | 'dashboard'
  | 'campaigns'
  | 'target-accounts'
  | 'icp'
  | 'company-research'
  | 'people-research'
  | 'news-signals'
  | 'email-drafts'
  | 'li-emails'
  | 'li-drafts'
  | 'send-emails'
  | 'email-analytics'
  | 'approval-queue'
  | 'sent-emails'
  | 'follow-ups'
  | 'contacts'
  | 'automation'
  | 'analytics'
  | 'agent-activity'
  | 'team-users'
  | 'mailchimp-audiences'
  | 'knowledge-base'
  | 'email-designer'
  | 'image-library'
  | 'mail-chain'
  | 'approval-center'
  | 'settings'
  | 'settings-integrations';

interface SidebarProps {
  currentView: NavItemKey;
  onNavigate: (view: NavItemKey) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  currentUser?: { name: string; email: string; role: string };
  onLogout?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentView,
  onNavigate,
  mobileOpen,
  onCloseMobile,
  currentUser,
  onLogout,
}) => {
  const [workflowOpen, setWorkflowOpen] = useState(true);
  const [campaignsOpen, setCampaignsOpen] = useState(true);
  const [researchOpen, setResearchOpen] = useState(true);
  const [outreachOpen, setOutreachOpen] = useState(true);

  const handleNav = (key: NavItemKey) => {
    onNavigate(key);
    onCloseMobile();
  };

  const isNavActive = (key: NavItemKey) => currentView === key;

  return (
    <>
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-xs lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 w-64 brand-sidebar text-white flex flex-col shadow-xl transition-transform duration-200 ease-in-out lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 px-5 border-b border-white/15 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div>
              <img src="/brand/mfilterit-logo-white.png" alt="mFilterIt" className="h-5 w-auto block" />
              <span className="text-[11px] font-semibold text-[#F2C94C] tracking-wide block mt-1">
                mf-engageAI
              </span>
              <span className="text-[10px] text-white/60 font-medium block -mt-0.5">
                Version {typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "dev"}
              </span>
            </div>
          </div>
        </div>

        {/* Scrollable Navigation Area */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {/* AI ABM Manager: central entry point for automated campaigns */}
          <button
            type="button"
            onClick={() => handleNav('ai-abm-manager')}
            className={`w-full flex items-center gap-3 px-3 py-2.5 text-xs font-semibold rounded-lg transition-colors text-left ${
              isNavActive('ai-abm-manager')
                ? 'bg-[#F2C94C] text-[#3E2766] shadow-md'
                : 'bg-gradient-to-r from-[#8A57AE] to-[#9C67B8] text-white shadow-sm hover:brightness-105'
            }`}
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span className="truncate">AI ABM Manager</span>
          </button>

          {/* Main Dashboard */}
          <button
            type="button"
            onClick={() => handleNav('dashboard')}
            className={`w-full flex items-center gap-3 px-3 py-2 text-xs font-medium rounded-lg transition-colors text-left ${
              isNavActive('dashboard')
                ? 'bg-white/12 text-white font-semibold shadow-[inset_3px_0_0_#F2C94C]'
                : 'text-white/90 hover:bg-white/10 hover:text-white'
            }`}
          >
            <LayoutDashboard className="w-4 h-4 shrink-0" />
            <span className="truncate">Dashboard</span>
          </button>

          {/* Main Section: ABM Workflow (all workflow groups, same order as before) */}
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setWorkflowOpen(!workflowOpen)}
              className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold tracking-wide text-white uppercase rounded-lg hover:bg-white/10"
            >
              <span className="flex items-center gap-2">
                <Radio className="w-4 h-4" />
                ABM Workflow
              </span>
              <ChevronDown
                className={`w-4 h-4 transition-transform duration-200 ${
                  workflowOpen ? 'rotate-0' : '-rotate-90'
                }`}
              />
            </button>
            {workflowOpen && (
              <div className="mt-1 pl-1 border-l border-white/20 ml-2">
                {/* Group: ABM Campaigns */}
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setCampaignsOpen(!campaignsOpen)}
                    className="w-full flex items-center justify-between px-3 py-1.5 text-[11px] font-semibold tracking-wider text-white/60 uppercase hover:text-white"
                  >
                    <span className="flex items-center gap-2">
                      <Target className="w-3.5 h-3.5" />
                      ABM Campaigns
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        campaignsOpen ? 'rotate-0' : '-rotate-90'
                      }`}
                    />
                  </button>
                  {campaignsOpen && (
                    <div className="mt-1 space-y-0.5 pl-3 border-l border-white/15 ml-3">
                      <button
                        type="button"
                        onClick={() => handleNav('campaigns')}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs rounded-md text-left transition-colors ${
                          isNavActive('campaigns')
                            ? 'bg-white/12 text-white font-semibold shadow-[inset_3px_0_0_#F2C94C]'
                            : 'text-white/60 hover:text-white hover:bg-white/10'
                        }`}
                      >
                        <Target className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Campaigns</span>
                      </button>
                
                      <button
                        type="button"
                        onClick={() => handleNav('icp')}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs rounded-md text-left transition-colors ${
                          isNavActive('icp')
                            ? 'bg-white/12 text-white font-semibold shadow-[inset_3px_0_0_#F2C94C]'
                            : 'text-white/60 hover:text-white hover:bg-white/10'
                        }`}
                      >
                        <FileText className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">ICP Builder</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Group: Research */}
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setResearchOpen(!researchOpen)}
                    className="w-full flex items-center justify-between px-3 py-1.5 text-[11px] font-semibold tracking-wider text-white/60 uppercase hover:text-white"
                  >
                    <span className="flex items-center gap-2">
                      <Search className="w-3.5 h-3.5" />
                      Research
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        researchOpen ? 'rotate-0' : '-rotate-90'
                      }`}
                    />
                  </button>
                  {researchOpen && (
                    <div className="mt-1 space-y-0.5 pl-3 border-l border-white/15 ml-3">
                      <button
                        type="button"
                        onClick={() => handleNav('company-research')}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs rounded-md text-left transition-colors ${
                          isNavActive('company-research')
                            ? 'bg-white/12 text-white font-semibold shadow-[inset_3px_0_0_#F2C94C]'
                            : 'text-white/60 hover:text-white hover:bg-white/10'
                        }`}
                      >
                        <Building2 className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Company Research</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleNav('people-research')}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs rounded-md text-left transition-colors ${
                          isNavActive('people-research')
                            ? 'bg-white/12 text-white font-semibold shadow-[inset_3px_0_0_#F2C94C]'
                            : 'text-white/60 hover:text-white hover:bg-white/10'
                        }`}
                      >
                        <UserSearch className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">People Research</span>
                      </button>
                
                    </div>
                  )}
                </div>

                {/* Group: Outreach */}
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setOutreachOpen(!outreachOpen)}
                    className="w-full flex items-center justify-between px-3 py-1.5 text-[11px] font-semibold tracking-wider text-white/60 uppercase hover:text-white"
                  >
                    <span className="flex items-center gap-2">
                      <Send className="w-3.5 h-3.5" />
                      Outreach
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        outreachOpen ? 'rotate-0' : '-rotate-90'
                      }`}
                    />
                  </button>
                  {outreachOpen && (
                    <div className="mt-1 space-y-0.5 pl-3 border-l border-white/15 ml-3">
                      <button
                        type="button"
                        onClick={() => handleNav('li-emails')}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs rounded-md text-left transition-colors ${
                          isNavActive('li-emails') || isNavActive('li-drafts')
                            ? 'bg-white/12 text-white font-semibold shadow-[inset_3px_0_0_#F2C94C]'
                            : 'text-white/60 hover:text-white hover:bg-white/10'
                        }`}
                      >
                        <Inbox className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">LinkedIn &amp; Emails</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleNav('send-emails')}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs rounded-md text-left transition-colors ${
                          isNavActive('send-emails')
                            ? 'bg-white/12 text-white font-semibold shadow-[inset_3px_0_0_#F2C94C]'
                            : 'text-white/60 hover:text-white hover:bg-white/10'
                        }`}
                      >
                        <Inbox className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Send Emails</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleNav('email-analytics')}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs rounded-md text-left transition-colors ${
                          isNavActive('email-analytics')
                            ? 'bg-white/12 text-white font-semibold shadow-[inset_3px_0_0_#F2C94C]'
                            : 'text-white/60 hover:text-white hover:bg-white/10'
                        }`}
                      >
                        <Inbox className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Email Analytics</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleNav('email-drafts')}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs rounded-md text-left transition-colors ${
                          isNavActive('email-drafts')
                            ? 'bg-white/12 text-white font-semibold shadow-[inset_3px_0_0_#F2C94C]'
                            : 'text-white/60 hover:text-white hover:bg-white/10'
                        }`}
                      >
                        <Inbox className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Email Drafts</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleNav('approval-queue')}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs rounded-md text-left transition-colors ${
                          isNavActive('approval-queue')
                            ? 'bg-white/12 text-white font-semibold shadow-[inset_3px_0_0_#F2C94C]'
                            : 'text-white/60 hover:text-white hover:bg-white/10'
                        }`}
                      >
                        <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Approval Queue</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleNav('sent-emails')}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs rounded-md text-left transition-colors ${
                          isNavActive('sent-emails')
                            ? 'bg-white/12 text-white font-semibold shadow-[inset_3px_0_0_#F2C94C]'
                            : 'text-white/60 hover:text-white hover:bg-white/10'
                        }`}
                      >
                        <Send className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Sent</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleNav('follow-ups')}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs rounded-md text-left transition-colors ${
                          isNavActive('follow-ups')
                            ? 'bg-white/12 text-white font-semibold shadow-[inset_3px_0_0_#F2C94C]'
                            : 'text-white/60 hover:text-white hover:bg-white/10'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Follow-ups</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Group: Tools */}
                <div className="pt-2 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => handleNav('mailchimp-audiences')}
                    className={`w-full flex items-center gap-3 px-3 py-2 text-xs font-medium rounded-lg transition-colors text-left ${
                      isNavActive('mailchimp-audiences')
                        ? 'bg-white/12 text-white font-semibold shadow-[inset_3px_0_0_#F2C94C]'
                        : 'text-white/90 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Mail className="w-4 h-4 shrink-0 text-[#F2C94C]" />
                    <span className="truncate">Mailchimp Audiences</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNav('knowledge-base')}
                    className={`w-full flex items-center gap-3 px-3 py-2 text-xs font-medium rounded-lg transition-colors text-left ${
                      isNavActive('knowledge-base')
                        ? 'bg-white/12 text-white font-semibold shadow-[inset_3px_0_0_#F2C94C]'
                        : 'text-white/90 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <BookOpen className="w-4 h-4 shrink-0" />
                    <span className="truncate">Knowledge Base</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNav('email-designer')}
                    className={`w-full flex items-center gap-3 px-3 py-2 text-xs font-medium rounded-lg transition-colors text-left ${
                      isNavActive('email-designer')
                        ? 'bg-white/12 text-white font-semibold shadow-[inset_3px_0_0_#F2C94C]'
                        : 'text-white/90 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <LayoutTemplate className="w-4 h-4 shrink-0" />
                    <span className="truncate">Email Designer</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNav('image-library')}
                    className={`w-full flex items-center gap-3 px-3 py-2 text-xs font-medium rounded-lg transition-colors text-left ${
                      isNavActive('image-library')
                        ? 'bg-white/12 text-white font-semibold shadow-[inset_3px_0_0_#F2C94C]'
                        : 'text-white/90 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <ImageIcon className="w-4 h-4 shrink-0" />
                    <span className="truncate">Image Library</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNav('mail-chain')}
                    className={`w-full flex items-center gap-3 px-3 py-2 text-xs font-medium rounded-lg transition-colors text-left ${
                      isNavActive('mail-chain')
                        ? 'bg-white/12 text-white font-semibold shadow-[inset_3px_0_0_#F2C94C]'
                        : 'text-white/90 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Link2 className="w-4 h-4 shrink-0" />
                    <span className="truncate">Mail Chain</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNav('approval-center')}
                    className={`w-full flex items-center gap-3 px-3 py-2 text-xs font-medium rounded-lg transition-colors text-left ${
                      isNavActive('approval-center')
                        ? 'bg-white/12 text-white font-semibold shadow-[inset_3px_0_0_#F2C94C]'
                        : 'text-white/90 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span className="truncate">Approval Center</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Group: Direct Items */}
          <div className="pt-2 space-y-0.5">


            <button
              type="button"
              onClick={() => handleNav('analytics')}
              className={`w-full flex items-center gap-3 px-3 py-2 text-xs font-medium rounded-lg transition-colors text-left ${
                isNavActive('analytics')
                  ? 'bg-white/12 text-white font-semibold shadow-[inset_3px_0_0_#F2C94C]'
                  : 'text-white/90 hover:bg-white/10 hover:text-white'
              }`}
            >
              <BarChart3 className="w-4 h-4 shrink-0" />
              <span className="truncate">Analytics</span>
            </button>

            

            


            <button
              type="button"
              onClick={() => handleNav('team-users')}
              className={`w-full flex items-center gap-3 px-3 py-2 text-xs font-medium rounded-lg transition-colors text-left ${
                isNavActive('team-users')
                  ? 'bg-white/12 text-white font-semibold shadow-[inset_3px_0_0_#F2C94C]'
                  : 'text-white/90 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span className="truncate">Team & Users</span>
            </button>

            <button
              type="button"
              onClick={() => handleNav('settings')}
              className={`w-full flex items-center gap-3 px-3 py-2 text-xs font-medium rounded-lg transition-colors text-left ${
                isNavActive('settings')
                  ? 'bg-white/12 text-white font-semibold shadow-[inset_3px_0_0_#F2C94C]'
                  : 'text-white/90 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Settings className="w-4 h-4 shrink-0" />
              <span className="truncate">Settings</span>
            </button>
            <div className="pl-9 space-y-1">
              <button
                type="button"
                onClick={() => handleNav('settings-integrations')}
                className="w-full flex items-center gap-2 px-2 py-1 text-[10px] font-medium text-white/60 hover:text-white rounded transition-colors"
              >
                <Zap className="w-3 h-3" />
                <span>Integrations</span>
              </button>
            </div>
          </div>
        </div>

        {/* User Profile Footer */}
        <div className="p-3 border-t border-white/15 bg-black/10 shrink-0">
          <div className="flex items-center gap-3 p-2 rounded-xl bg-white/10 border border-white/15">
            <div className="w-8 h-8 rounded-full bg-[#F2C94C] text-[#3E2766] flex items-center justify-center font-semibold text-xs shrink-0">
              {currentUser?.name?.charAt(0).toUpperCase() || 'T'}
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-xs font-semibold text-white/90 block truncate">
                {currentUser?.name || 'Tannu Saini'}
              </span>
              <span className="text-[10px] text-white/60 block truncate">
                {currentUser?.email || ''}
              </span>
            </div>
          </div>
          <div className="mt-2 flex items-center justify-between px-1">
            <button
              type="button"
              onClick={() => handleNav('team-users')}
              className="text-[11px] text-white/60 hover:text-white font-medium flex items-center gap-1.5 transition-colors"
            >
              <Users className="w-3.5 h-3.5" />
              Team
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="text-[11px] text-white/60 hover:text-red-600 font-medium flex items-center gap-1.5 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
