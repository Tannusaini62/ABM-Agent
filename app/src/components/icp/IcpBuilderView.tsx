import React from 'react';
import { IcpPanel } from '../campaigns/CampaignFlowPanels';

// ICP Builder: real ICP records per campaign (icp_<campaignId>), AI recommendation from sourced
// research, save → approve → Apollo discovery in Target Accounts. The previous preconfigured
// "118 enterprise accounts" list (made-up contacts) has been removed.
interface IcpBuilderViewProps {
  campaignId?: string;
  onShowSuccess?: (title: string, msg: string) => void;
  onAccountsAdded?: () => void;
  onNavigate?: (view: any) => void;
  onCreateCampaign?: () => void;
}

export const IcpBuilderView: React.FC<IcpBuilderViewProps> = ({ onNavigate }) => (
  <div className="max-w-6xl mx-auto space-y-4 pb-12">
    <div>
      <h1 className="text-xl font-bold text-[#1C1726]">ICP Builder</h1>
      <p className="text-xs text-slate-500">Define, save and approve the Ideal Customer Profile for a campaign. Approved ICPs drive Apollo company discovery in Target Accounts.</p>
    </div>
    <IcpPanel onNavigate={onNavigate} />
  </div>
);
