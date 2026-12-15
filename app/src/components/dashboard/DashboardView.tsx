import React, { useState, useEffect } from 'react';
import { Plus, Search, Sparkles, Loader2 } from 'lucide-react';
import { Campaign, TargetAccount } from '../../types/campaign';
import { KpiCards } from './KpiCards';
import { QuickActions } from './QuickActions';
import { ActiveCampaignsSection } from './ActiveCampaignsSection';
import { AgentActivitySection } from './AgentActivitySection';
import { NavItemKey } from '../layout/Sidebar';
import { metricsService, GlobalMetrics } from '../../services/metricsService';

interface DashboardViewProps {
  campaigns: Campaign[];
  targetAccounts?: TargetAccount[];
  targetAccountsCount: number;
  onCreateCampaign: () => void;
  onRunResearch: () => void;
  onNavigate: (view: NavItemKey) => void;
  /** Signed-in person's name, for the greeting. */
  userName?: string;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  userName,
  campaigns,
  targetAccounts,
  targetAccountsCount,
  onCreateCampaign,
  onRunResearch,
  onNavigate,
}) => {
  const [metrics, setMetrics] = useState<GlobalMetrics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadMetrics = async () => {
      try {
        const data = await metricsService.getGlobalMetrics();
        setMetrics(data);
      } catch (err) {
        console.error('Failed to load dashboard metrics:', err);
      } finally {
        setLoading(false);
      }
    };
    loadMetrics();
  }, []);

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {metrics?.db_error && <div className="rounded-xl border border-amber-300 bg-amber-50 text-amber-800 text-sm p-3">⚠ {metrics.db_error}</div>}
      {/* Welcome Banner */}
      <div className="p-6 sm:p-8 rounded-2xl bg-gradient-to-r from-white via-white to-[#FAF8FC] border border-[#ECE4F3] shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="max-w-2xl">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#530093]">
              mFilterIt ABM Platform
            </span>
            <span aria-hidden="true" className="text-[#5E5870]">·</span>
            <span className="text-xs text-[#5E5870] font-mono">Home</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#1C1726] tracking-tight mb-2">
            {(() => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; })()}{userName ? `, ${userName}` : ''}
          </h1>
          <p className="text-sm text-[#5E5870] leading-relaxed">
            Find the right companies and people, write emails with AI, and track replies — all in one place.</p>
        </div>

        {/* Action CTAs */}
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onRunResearch}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-medium text-[#1C1726] bg-[#FAF8FC] hover:bg-[#ECE4F3] border border-[#ECE4F3] rounded-lg transition-colors whitespace-nowrap shadow-xs"
          >
            <Search className="w-4 h-4 text-[#530093]" />
            <span>Research a company</span>
          </button>

          <button
            type="button"
            onClick={onCreateCampaign}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-medium text-white bg-[#530093] hover:bg-[#3A0068] active:bg-[#252424] rounded-lg transition-colors whitespace-nowrap shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Create a campaign</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse">
           {[1,2,3,4,5,6].map(i => <div key={i} className="h-32 bg-white border border-[#ECE4F3] rounded-xl"></div>)}
        </div>
      ) : (
        <KpiCards
          metrics={{
            campaigns: metrics?.campaigns || 0,
            companies: metrics?.companies ?? metrics?.target_accounts ?? 0,
            people: metrics?.contacts || 0,
            openRate: metrics?.open_rate || 0,
            opened: metrics?.opened_emails || 0,
            trackedPeople: metrics?.tracked_people,
            emailsSent: metrics?.emails_sent || 0,
            peopleEmailed: metrics?.people_emailed ?? metrics?.emails_sent ?? 0,
            industries: metrics?.industries || 0,
          }}
        />
      )}

      {/* Quick Actions */}
      <QuickActions
        onNavigate={onNavigate}
      />

      {/* Grid: Active Campaigns & Agent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ActiveCampaignsSection
          campaigns={campaigns}
          targetAccounts={targetAccounts}
          onCreateCampaign={onCreateCampaign}
          onViewAll={() => onNavigate('campaigns')}
        />
        <AgentActivitySection
          onViewActivityLogs={() => onNavigate('agent-activity')}
        />
      </div>
    </div>
  );
};
