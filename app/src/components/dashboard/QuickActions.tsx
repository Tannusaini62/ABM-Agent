import React from 'react';
import { Search, UserCheck, Sparkles, FolderKanban, ArrowRight } from 'lucide-react';
import { NavItemKey } from '../layout/Sidebar';

interface QuickActionsProps {
  onNavigate: (view: NavItemKey) => void;
}

export const QuickActions: React.FC<QuickActionsProps> = ({
  onNavigate,
}) => {
  const actions = [
    {
      title: 'Research Account',
      description: 'Learn what a company does, its marketing and its likely problems',
      icon: Search,
      action: () => onNavigate('company-research'),
      cta: 'Open Research',
    },
    {
      title: 'Find Decision Makers',
      description: 'Discover marketing leaders, brand directors, and digital executives',
      icon: UserCheck,
      action: () => onNavigate('people-research'),
      cta: 'Search People',
    },
    {
      title: 'Generate Outreach',
      description: 'Let AI write emails for each person',
      icon: Sparkles,
      action: () => onNavigate('email-drafts'),
      cta: 'View Drafts',
    },
    {
      title: 'View Campaigns',
      description: 'See each campaign, its companies and email progress',
      icon: FolderKanban,
      action: () => onNavigate('campaigns'),
      cta: 'View Campaigns',
    },
  ];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-[#1C1726] tracking-tight">
          Quick Actions
        </h2>
        <span className="text-[11px] text-[#5E5870]">Shortcuts</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {actions.map((act) => {
          const Icon = act.icon;
          return (
            <button
              key={act.title}
              type="button"
              onClick={act.action}
              className="p-4 rounded-xl border border-[#ECE4F3] bg-white text-left transition-all hover:border-[#530093]/40 hover:shadow-xs group flex flex-col justify-between"
            >
              <div>
                <div className="w-8 h-8 rounded-lg bg-[#FAF8FC] border border-[#ECE4F3] text-[#530093] flex items-center justify-center mb-3 group-hover:bg-[#530093] group-hover:text-white transition-colors">
                  <Icon className="w-4 h-4 stroke-[2]" />
                </div>
                <h3 className="text-xs font-semibold text-[#1C1726] mb-1">
                  {act.title}
                </h3>
                <p className="text-[11px] text-[#5E5870] leading-relaxed mb-3">
                  {act.description}
                </p>
              </div>

              <div className="flex items-center gap-1 text-[11px] font-medium text-[#530093] pt-2 border-t border-[#ECE4F3]">
                <span>{act.cta}</span>
                <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
