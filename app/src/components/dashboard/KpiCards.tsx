import React from 'react';
import { Building2, Users, Send, MailOpen, Layers, Target } from 'lucide-react';

interface KpiCardsProps {
  metrics: { campaigns: number; companies: number; people: number; openRate: number; opened: number; emailsSent: number; peopleEmailed?: number; trackedPeople?: number; industries: number };
}

// The six dashboard numbers. Each card says in plain words how its number is counted.
export const KpiCards: React.FC<KpiCardsProps> = ({ metrics: m }) => {
  const cards = [
    { label: 'Campaigns', value: m.campaigns, icon: Target, iconBg: 'bg-blue-500/10 text-blue-700',
      how: 'All campaigns you have made (running, paused or draft).' },
    { label: 'Companies targeted', value: m.companies, icon: Building2, iconBg: 'bg-[#530093]/10 text-[#530093]',
      how: 'Companies added to your campaigns. A company in two campaigns counts once. Removed companies are not counted.' },
    { label: 'People found', value: m.people, icon: Users, iconBg: 'bg-[#A21094]/10 text-[#A21094]',
      how: 'Decision makers saved for your companies. Each person counts once, even if they are in two campaigns or were added twice (same email, LinkedIn profile, or name at the same company). People you removed are not counted.' },
    { label: 'Open rate', value: `${m.openRate}%`, icon: MailOpen, iconBg: 'bg-emerald-500/10 text-emerald-700',
      how: `People who opened ÷ people whose email reached the inbox and could be tracked × 100 (${m.opened} of ${m.trackedPeople ?? m.peopleEmailed ?? m.emailsSent} opened). Same number as the Email analytics page. Opened means the hidden image loaded or the person clicked a link. Each person counts once. Security scanners and your own team's test clicks are not counted. Bounced emails, and emails sent while the app had no public address (no open image), are left out.` },
    { label: 'Emails sent', value: m.emailsSent, icon: Send, iconBg: 'bg-blue-500/10 text-blue-700',
      how: 'Emails that were approved and actually sent to people.' },
    { label: 'Industries', value: m.industries, icon: Layers, iconBg: 'bg-amber-500/10 text-amber-700',
      how: 'Different industries among the companies you targeted. Each industry counts once.' },
  ];
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {cards.map(card => {
        const Icon = card.icon;
        return (
          <div key={card.label} className="p-5 rounded-xl border border-[#ECE4F3] bg-white">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-semibold text-[#1C1726]">{card.label}</span>
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${card.iconBg}`}><Icon className="w-4 h-4 stroke-[2]" /></div>
            </div>
            <div className="text-3xl font-bold text-[#1C1726] font-mono tabular-nums tracking-tight mb-2">{card.value}</div>
            <p className="text-[11px] text-[#5E5870] leading-normal"><span className="font-semibold">How it is counted:</span> {card.how}</p>
          </div>
        );
      })}
    </div>
  );
};
