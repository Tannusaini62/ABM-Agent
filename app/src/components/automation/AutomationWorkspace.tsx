import React, { useState, useEffect } from 'react';
import { 
  Zap, 
  LayoutDashboard, 
  List, 
  History, 
  Plus, 
  Settings,
  ChevronRight,
  TrendingUp,
  MessageSquare,
  Mail,
  Calendar,
  ShieldCheck,
  Loader2
} from 'lucide-react';
import { AutomationDashboard } from './AutomationDashboard';
import { AutomationList } from './AutomationList';
import { AutomationActivityLog } from './AutomationActivityLog';
import { AutomationReplies } from './AutomationReplies';
import { AutomationAnalytics } from './AutomationAnalytics';
import { AutomationCreationModal } from './AutomationCreationModal';
import { AutomationDetails } from './AutomationDetails';
import { automationService, AutomationStats } from '../../services/automationService';

type AutomationTab = 'overview' | 'sequences' | 'activity' | 'replies' | 'analytics' | 'details';

export const AutomationWorkspace: React.FC = () => {
  const [activeTab, setActiveTab] = useState<AutomationTab>('overview');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [selectedAutomationId, setSelectedAutomationId] = useState<string | null>(null);
  const [stats, setStats] = useState<AutomationStats | null>(null);

  const loadStats = async () => {
    try {
      const data = await automationService.getStats();
      setStats(data);
    } catch (err) {
      console.error('Failed to load automation stats', err);
    }
  };

  useEffect(() => {
    loadStats();
  }, []);

  const sidebarItems = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'sequences', label: 'Sequences', icon: List },
    { id: 'replies', label: 'Replies', icon: MessageSquare },
    { id: 'analytics', label: 'Analytics', icon: TrendingUp },
    { id: 'activity', label: 'Activity Log', icon: History },
  ];

  const renderContent = () => {
    switch (activeTab) {
      case 'overview': return <AutomationDashboard />;
      case 'sequences': return (
        <AutomationList 
          onSelect={(id) => { 
            setSelectedAutomationId(id); 
            setActiveTab('details'); 
          }} 
          onCreate={() => setIsCreateModalOpen(true)} 
        />
      );
      case 'details': return (
        selectedAutomationId ? (
          <AutomationDetails id={selectedAutomationId} onBack={() => setActiveTab('sequences')} />
        ) : <AutomationList onSelect={(id) => { setSelectedAutomationId(id); setActiveTab('details'); }} onCreate={() => setIsCreateModalOpen(true)} />
      );
      case 'replies': return <AutomationReplies />;
      case 'analytics': return <AutomationAnalytics />;
      case 'activity': return <AutomationActivityLog />;
      default: return <AutomationDashboard />;
    }
  };

  return (
    <div className="flex h-full bg-[#FAF8FC]">
      {/* Internal Automation Sidebar */}
      <div className="w-64 border-r border-[#ECE4F3] bg-white hidden lg:flex flex-col">
        <div className="p-6 border-b border-[#ECE4F3]">
          <div className="flex items-center gap-3 text-[#530093]">
            <div className="w-8 h-8 rounded-lg bg-[#530093]/10 flex items-center justify-center">
              <Zap className="w-5 h-5 fill-current" />
            </div>
            <span className="font-bold tracking-tight text-gray-900">Automation</span>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {sidebarItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id as AutomationTab)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all ${
                activeTab === item.id
                  ? 'bg-[#530093] text-white shadow-lg shadow-[#530093]/20'
                  : 'text-gray-500 hover:bg-[#FAF8FC] hover:text-gray-900'
              }`}
            >
              <item.icon className="w-4 h-4" />
              {item.label}
            </button>
          ))}
        </nav>

        <div className="p-4 mt-auto border-t border-[#ECE4F3]">
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-100 space-y-3">
            <div className="flex items-center gap-2 text-emerald-700">
              <ShieldCheck className="w-4 h-4" />
              <span className="text-[10px] font-bold uppercase tracking-wider">Agent Guard</span>
            </div>
            <p className="text-[10px] text-emerald-800 leading-relaxed font-medium">
              Reply detection and stop conditions are active for {stats?.active_sequences || 0} sequence enrollments.
            </p>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <div className="flex-1 overflow-y-auto p-8 lg:p-12">
          <div className="max-w-7xl mx-auto">
            {renderContent()}
          </div>
        </div>
      </div>

      <AutomationCreationModal 
        isOpen={isCreateModalOpen} 
        onClose={() => setIsCreateModalOpen(false)} 
        onSuccess={() => setActiveTab('sequences')}
      />
    </div>
  );
};
