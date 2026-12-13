import React from 'react';
import { Menu, Sparkles, ShieldCheck } from 'lucide-react';
import { NavItemKey } from './Sidebar';

interface HeaderProps {
  currentView: NavItemKey;
  onOpenMobile: () => void;
}

const VIEW_TITLES: Record<NavItemKey, { title: string; breadcrumb: string }> = {
  'ai-abm-manager': { title: 'AI ABM Manager', breadcrumb: 'Run a whole campaign from one prompt' },
  'agent-workspace': { title: 'mf-engageAI Agent', breadcrumb: 'Autonomous ABM Agent' },
  'market-intelligence': { title: 'Market Intelligence', breadcrumb: 'Research / Market & Industry Intelligence' },
  dashboard: { title: 'Dashboard', breadcrumb: 'Overview' },
  campaigns: { title: 'Campaigns', breadcrumb: 'ABM Campaigns / Campaigns' },
  'target-accounts': { title: 'Target Accounts', breadcrumb: 'ABM Campaigns / Target Accounts' },
  icp: { title: 'ICP Builder', breadcrumb: 'ABM Campaigns / Ideal Customer Profile' },
  'company-research': { title: 'Company Research', breadcrumb: 'Research / Company Research' },
  'people-research': { title: 'People Research', breadcrumb: 'Research / People Research' },
  'news-signals': { title: 'News & Signals', breadcrumb: 'Research / News & Market Signals' },
  'email-drafts': { title: 'Email Drafts', breadcrumb: 'Outreach / Email Drafts' },
  'li-emails': { title: 'LinkedIn & Emails', breadcrumb: 'Outreach / LinkedIn & Emails' },
  'send-emails': { title: 'Send Emails', breadcrumb: 'Outreach / Send Emails' },
  'email-analytics': { title: 'Email Analytics', breadcrumb: 'Outreach / Email Analytics' },
  'li-drafts': { title: 'All Draft Emails', breadcrumb: 'Outreach / LinkedIn & Emails / All drafts' },
  'approval-queue': { title: 'Approval Queue', breadcrumb: 'Outreach / Approval Queue' },
  'sent-emails': { title: 'Sent Emails', breadcrumb: 'Outreach / Sent' },
  'follow-ups': { title: 'Follow-ups', breadcrumb: 'Outreach / Follow-ups' },
  contacts: { title: 'Contacts Directory', breadcrumb: 'Contacts' },
  automation: { title: 'Automation Workspace', breadcrumb: 'Automation' },
  analytics: { title: 'Analytics', breadcrumb: 'Performance Analytics' },
  'agent-activity': { title: 'Agent Activity', breadcrumb: 'Execution Logs & Audit' },
  'team-users': { title: 'Team & Users', breadcrumb: 'Settings / Team & User Profiles' },
  'mailchimp-audiences': { title: 'Mailchimp Audiences', breadcrumb: 'Integrations / Mailchimp Audiences' },
  'knowledge-base': { title: 'Knowledge Base', breadcrumb: 'Knowledge / Documents' },
  'email-designer': { title: 'Email Designer', breadcrumb: 'Outreach / Designer' },
  'image-library': { title: 'Image Library', breadcrumb: 'Brand / Image Library' },
  'mail-chain': { title: 'Mail Chain', breadcrumb: 'ABM Workflow / Mail Chain' },
  'approval-center': { title: 'Approval Center', breadcrumb: 'Governance / Approvals' },
  settings: { title: 'Settings', breadcrumb: 'System & Agent Settings' },
  'settings-integrations': { title: 'Integrations', breadcrumb: 'Settings / Integrations' },
};

export const Header: React.FC<HeaderProps> = ({
  currentView,
  onOpenMobile,
}) => {
  const current = VIEW_TITLES[currentView] || { title: 'Dashboard', breadcrumb: 'Overview' };

  return (
    <header className="h-16 px-4 sm:px-6 brand-header flex items-center justify-between sticky top-0 z-30">
      {/* Left Zone: Mobile toggle + Breadcrumb & Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobile}
          className="p-2 -ml-2 rounded-lg text-[#5E5870] hover:text-[#1C1726] hover:bg-[#FAF8FC] lg:hidden"
          aria-label="Open sidebar navigation"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] text-[#5E5870] truncate">
            <span>mFilterIt ABM</span>
            <span aria-hidden="true">/</span>
            <span className="text-[#6513B2] font-medium">{current.breadcrumb}</span>
          </div>
          <h1 className="text-base font-semibold tracking-tight leading-tight truncate brand-title">
            {current.title}
          </h1>
        </div>
      </div>

      {/* Right Zone: System Phase Indicator & Actions */}
      <div className="flex items-center gap-3 shrink-0">
        <div className="flex items-center gap-2 pl-2">
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#6B45A3] to-[#9161B3] flex items-center justify-center text-white shadow-sm" title="Security verified">
            <ShieldCheck className="w-4 h-4 text-[#F2C94C]" />
          </div>
        </div>
      </div>
    </header>
  );
};
