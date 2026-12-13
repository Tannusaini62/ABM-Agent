import React, { useState, useEffect } from 'react';
import { 
  X, 
  Zap, 
  Settings, 
  Clock, 
  Mail, 
  CheckCircle2, 
  Plus, 
  Trash2,
  Loader2,
  ChevronDown,
  Globe,
  Briefcase
} from 'lucide-react';
import { campaignService } from '../../services/campaignService';
import { automationService } from '../../services/automationService';
import { Campaign } from '../../types/campaign';

interface AutomationCreationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const AutomationCreationModal: React.FC<AutomationCreationModalProps> = ({ isOpen, onClose, onSuccess }) => {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [formData, setFormData] = useState({
    name: '',
    campaign_id: '',
    approval_mode: 'approval_required',
    timezone: 'Asia/Kolkata',
    send_window_start: '09:00',
    send_window_end: '17:00',
    business_days_only: true,
  });

  const [steps, setSteps] = useState<any[]>([
    { step_type: 'initial_email', delay_value: 0, delay_unit: 'days', condition_type: 'none', auto_generate: false, requires_approval: true },
    { step_type: 'follow_up', delay_value: 3, delay_unit: 'days', condition_type: 'no_reply', auto_generate: true, requires_approval: true },
  ]);

  useEffect(() => {
    if (isOpen) {
      campaignService.getCampaigns().then(setCampaigns);
    }
  }, [isOpen]);

  const handleAddStep = () => {
    setSteps([...steps, { 
      step_type: 'follow_up', 
      delay_value: 5, 
      delay_unit: 'days', 
      condition_type: 'no_reply', 
      auto_generate: true, 
      requires_approval: true 
    }]);
  };

  const handleRemoveStep = (idx: number) => {
    setSteps(steps.filter((_, i) => i !== idx));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.campaign_id) return;

    setIsSaving(true);
    try {
      await automationService.createAutomation({ ...formData, steps });
      onSuccess();
      onClose();
    } catch (err) {
      console.error('Failed to create automation', err);
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/50 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-3xl border border-[#ECE4F3] shadow-2xl max-w-4xl w-full my-6 flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-8 py-5 border-b border-[#ECE4F3] flex items-center justify-between bg-[#FAF8FC]/80 backdrop-blur-xs rounded-t-3xl shrink-0">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#530093]/10 text-[#530093] flex items-center justify-center">
              <Zap className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-900">Configure New Automation</h2>
              <p className="text-xs text-gray-500">Define your ABM outreach sequence and rules.</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl text-gray-400 hover:bg-white hover:border-[#ECE4F3] border border-transparent transition-all">
            <X className="w-6 h-6" />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-8 space-y-8">
          {/* General Settings */}
          <section className="space-y-6">
            <div className="flex items-center gap-2 pb-2 border-b border-[#ECE4F3]">
              <Settings className="w-4 h-4 text-[#530093]" />
              <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider">Sequence Configuration</h3>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-xs font-bold text-gray-500 uppercase">Automation Name</label>
                <input 
                  required
                  value={formData.name}
                  onChange={e => setFormData({...formData, name: e.target.value})}
                  placeholder="e.g., Q4 Enterprise Growth Sequence"
                  className="w-full p-3 rounded-xl border border-[#ECE4F3] focus:ring-2 focus:ring-[#530093]/20 focus:border-[#530093] outline-none text-sm transition-all"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-gray-500 uppercase">Linked Campaign</label>
                <select
                  required
                  value={formData.campaign_id}
                  onChange={e => setFormData({...formData, campaign_id: e.target.value})}
                  className="w-full p-3 rounded-xl border border-[#ECE4F3] focus:ring-2 focus:ring-[#530093]/20 focus:border-[#530093] outline-none text-sm transition-all bg-white"
                >
                  <option value="">Select a campaign...</option>
                  {campaigns.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="space-y-2">
                <label className="text-xs font-bold text-gray-500 uppercase">Execution Timezone</label>
                <div className="relative">
                  <Globe className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <select
                    value={formData.timezone}
                    onChange={e => setFormData({...formData, timezone: e.target.value})}
                    className="w-full pl-10 pr-3 py-3 rounded-xl border border-[#ECE4F3] focus:ring-2 focus:ring-[#530093]/20 focus:border-[#530093] outline-none text-sm transition-all bg-white appearance-none"
                  >
                    <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                    <option value="America/New_York">America/New_York (EST)</option>
                    <option value="Europe/London">Europe/London (GMT)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-gray-500 uppercase">Approval Mode</label>
                <select
                  value={formData.approval_mode}
                  onChange={e => setFormData({...formData, approval_mode: e.target.value})}
                  className="w-full p-3 rounded-xl border border-[#ECE4F3] focus:ring-2 focus:ring-[#530093]/20 focus:border-[#530093] outline-none text-sm transition-all bg-white"
                >
                  <option value="approval_required">Human Approval Required</option>
                  <option value="fully_automated">Fully Automated (AI Send)</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-gray-500 uppercase">Business Days Only</label>
                <div className="flex items-center gap-3 p-3 bg-[#FAF8FC] rounded-xl border border-[#ECE4F3]">
                  <input 
                    type="checkbox"
                    checked={formData.business_days_only}
                    onChange={e => setFormData({...formData, business_days_only: e.target.checked})}
                    className="w-4 h-4 rounded text-[#530093] focus:ring-[#530093]"
                  />
                  <span className="text-sm font-medium text-gray-700">Mon - Fri only</span>
                </div>
              </div>
            </div>
          </section>

          {/* Sequence Steps */}
          <section className="space-y-6">
            <div className="flex items-center justify-between pb-2 border-b border-[#ECE4F3]">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#530093]" />
                <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider">Outreach Sequence</h3>
              </div>
              <button 
                type="button"
                onClick={handleAddStep}
                className="text-xs font-bold text-[#530093] hover:underline flex items-center gap-1"
              >
                <Plus className="w-3 h-3" /> Add Step
              </button>
            </div>

            <div className="space-y-4">
              {steps.map((step, idx) => (
                <div key={idx} className="relative p-6 rounded-2xl border border-[#ECE4F3] bg-white group hover:border-[#530093]/30 transition-all shadow-sm">
                  <div className="absolute -left-3 top-6 w-6 h-6 rounded-full bg-[#530093] text-white text-[10px] font-bold flex items-center justify-center shadow-lg border-2 border-white">
                    {idx + 1}
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold text-gray-400 uppercase">Step Type</label>
                      <select 
                        value={step.step_type}
                        onChange={e => {
                          const newSteps = [...steps];
                          newSteps[idx].step_type = e.target.value;
                          setSteps(newSteps);
                        }}
                        className="w-full p-2.5 rounded-lg border border-[#ECE4F3] text-xs font-bold text-gray-900 outline-none"
                      >
                        <option value="initial_email">Initial Outreach</option>
                        <option value="follow_up">Follow-up Email</option>
                        <option value="thank_you">Thank You Email</option>
                        <option value="final_follow_up">Final Break-up</option>
                      </select>
                    </div>

                    <div className="space-y-2">
                      <label className="text-[10px] font-bold text-gray-400 uppercase">Wait Delay</label>
                      <div className="flex gap-2">
                        <input 
                          type="number"
                          min="0"
                          value={step.delay_value}
                          onChange={e => {
                            const newSteps = [...steps];
                            newSteps[idx].delay_value = parseInt(e.target.value);
                            setSteps(newSteps);
                          }}
                          className="w-16 p-2.5 rounded-lg border border-[#ECE4F3] text-xs font-bold text-gray-900 outline-none"
                        />
                        <select 
                          value={step.delay_unit}
                          onChange={e => {
                            const newSteps = [...steps];
                            newSteps[idx].delay_unit = e.target.value;
                            setSteps(newSteps);
                          }}
                          className="flex-1 p-2.5 rounded-lg border border-[#ECE4F3] text-xs font-bold text-gray-900 outline-none"
                        >
                          <option value="days">Days</option>
                          <option value="hours">Hours</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-[10px] font-bold text-gray-400 uppercase">Condition</label>
                      <select 
                        value={step.condition_type}
                        onChange={e => {
                          const newSteps = [...steps];
                          newSteps[idx].condition_type = e.target.value;
                          setSteps(newSteps);
                        }}
                        className="w-full p-2.5 rounded-lg border border-[#ECE4F3] text-xs font-bold text-gray-900 outline-none"
                      >
                        <option value="none">Immediate</option>
                        <option value="no_reply">If No Reply</option>
                        <option value="positive_reply">On Positive Reply</option>
                      </select>
                    </div>

                    <div className="flex items-end justify-between gap-4">
                      <div className="space-y-2 flex-1">
                        <label className="text-[10px] font-bold text-gray-400 uppercase">AI Control</label>
                        <div className="flex items-center gap-2 p-2 rounded-lg bg-[#FAF8FC] border border-[#ECE4F3]">
                          <input 
                            type="checkbox"
                            checked={step.auto_generate}
                            onChange={e => {
                              const newSteps = [...steps];
                              newSteps[idx].auto_generate = e.target.checked;
                              setSteps(newSteps);
                            }}
                            className="w-3.5 h-3.5"
                          />
                          <span className="text-[10px] font-bold text-gray-700">AI Auto-Gen</span>
                        </div>
                      </div>
                      
                      {idx > 0 && (
                        <button 
                          type="button"
                          onClick={() => handleRemoveStep(idx)}
                          className="p-2.5 rounded-lg text-red-500 hover:bg-red-50 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </form>

        {/* Footer */}
        <div className="px-8 py-6 border-t border-[#ECE4F3] flex items-center justify-between bg-[#FAF8FC]/50 rounded-b-3xl shrink-0">
          <button onClick={onClose} className="px-6 py-2.5 text-sm font-bold text-gray-500 hover:bg-gray-100 rounded-xl transition-colors">
            Cancel
          </button>
          <button 
            onClick={handleSave}
            disabled={isSaving || !formData.name || !formData.campaign_id}
            className="px-10 py-2.5 bg-[#530093] text-white text-sm font-bold rounded-xl hover:bg-[#3A0068] transition-all shadow-lg shadow-[#530093]/20 disabled:opacity-50 flex items-center gap-2"
          >
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            Launch Automation
          </button>
        </div>
      </div>
    </div>
  );
};
