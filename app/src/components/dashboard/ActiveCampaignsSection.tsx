import React from 'react';
import { Target, ArrowUpRight, Calendar, Globe2, Send } from 'lucide-react';
import { Campaign, TargetAccount } from '../../types/campaign';
import { EmptyState } from '../common/EmptyState';

interface ActiveCampaignsSectionProps {
  campaigns: Campaign[];
  targetAccounts?: TargetAccount[];
  onCreateCampaign: () => void;
  onViewAll: () => void;
}

export const ActiveCampaignsSection: React.FC<ActiveCampaignsSectionProps> = ({
  campaigns,
  targetAccounts,
  onCreateCampaign,
  onViewAll,
}) => {
  // Only show campaigns that have actually been run/launched
  const runningCampaigns = campaigns.filter((c) => {
    const emailsSent = c.emails_sent || 0;
    return Boolean(c.is_running || c.launched_at || emailsSent > 0);
  });

  return (
    <div className="rounded-xl border border-[#ECE4F3] bg-white p-5">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-sm font-semibold text-[#1C1726] tracking-tight">
            Your active campaigns
          </h2>
          <p className="text-[11px] text-[#5E5870]">
            Campaigns you are working on now, with their companies and emails
          </p>
        </div>
        {campaigns.length > 0 && (
          <button
            type="button"
            onClick={onViewAll}
            className="text-xs font-medium text-[#530093] hover:text-[#3A0068] inline-flex items-center gap-1 transition-colors"
          >
            <span>View all ({campaigns.length})</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {runningCampaigns.length === 0 ? (
        <EmptyState
          icon={Target}
          title="No active campaigns running yet."
          description={
            campaigns.length > 0
              ? `You have ${campaigns.length} saved draft campaign${campaigns.length > 1 ? 's' : ''}, but none have been run or populated with target accounts yet.`
              : 'Create a campaign and add target accounts from the ICP Builder or run outreach to track active execution here.'
          }
          actionText={campaigns.length > 0 ? 'View Draft Campaigns' : 'Create your first ABM campaign'}
          onAction={campaigns.length > 0 ? onViewAll : onCreateCampaign}
          className="py-10 border-0 bg-transparent"
        />
      ) : (
        <div className="divide-y divide-[#ECE4F3]">
          {runningCampaigns.slice(0, 5).map((campaign) => {
            const geos = campaign.target_geography || campaign.targetGeography || [];
            const accountsList = campaign.account_list || campaign.targetAccountList || [];
            const dateStr = campaign.created_at || campaign.createdAt || '';
            const linkedAccountsCount = targetAccounts
              ? targetAccounts.filter((a) => (a.campaign_id || a.campaignId) === campaign.id).length
              : campaign.accounts_count || 0;
            const totalAccountsCount = linkedAccountsCount > 0 ? linkedAccountsCount : accountsList.length;
            const emailsSent = campaign.emails_sent || 0;

            return (
              <div
                key={campaign.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="text-xs font-semibold text-[#1C1726] truncate">
                      {campaign.name}
                    </h3>
                    <span className="text-[10px] font-mono text-[#530093] bg-[#530093]/10 px-1.5 py-0.5 rounded-sm capitalize">
                      {String(campaign.objective || 'demand_generation').replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#5E5870]">
                    <span className="flex items-center gap-1">
                      <Globe2 className="w-3 h-3 text-[#5E5870]" />
                      {geos.join(', ') || 'Global'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-[#1C1726]">{totalAccountsCount} Accounts</span>
                    {emailsSent > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="flex items-center gap-1 text-emerald-700 font-medium">
                          <Send className="w-3 h-3" />
                          {emailsSent} Sent
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-[#5E5870]" />
                      {dateStr ? new Date(dateStr).toLocaleDateString() : '—'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-100">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    {emailsSent > 0 ? 'Running' : 'Active'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
