import React, { useState } from 'react';
import { X, Target, Plus, AlertCircle, HelpCircle, Shield, Sparkles, Check, ExternalLink, ChevronDown, CheckCircle2 } from 'lucide-react';
import { Campaign, CampaignObjective, CampaignCreateInput } from '../../types/campaign';
import { SolutionSelectorModal } from '../solutions/SolutionSelector';
import { MFilterItSolution } from '../../types/solution';

interface CampaignCreationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (campaign: CampaignCreateInput) => Promise<void>;
}

const OBJECTIVE_OPTIONS: CampaignObjective[] = [
  'Account Research',
  'Demand Generation',
  'Outbound Outreach',
  'Product Awareness',
  'Lead Generation',
  'Account Expansion',
];

import { COUNTRIES } from '../../constants/countries';

const GEOGRAPHY_SUGGESTIONS = COUNTRIES;
const INDUSTRY_SUGGESTIONS = ['E-commerce / Retail', 'BFSI / FinTech', 'Gaming', 'EdTech', 'Travel & Hospitality', 'OTT / Media', 'Telecom'];

const COMPANY_SIZE_OPTIONS = ['1-50 employees', '51-200 employees', '201-500 employees', '501-1,000 employees', '1,000-5,000 employees', '5,000+ employees'];

export const CampaignCreationModal: React.FC<CampaignCreationModalProps> = ({
  isOpen,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [objective, setObjective] = useState<CampaignObjective>('Demand Generation');
  const [geographies, setGeographies] = useState<string[]>(['Worldwide']);
  const [industries, setIndustries] = useState<string[]>(['E-commerce / Retail', 'BFSI / FinTech']);
  const [companySizes, setCompanySizes] = useState<string[]>(['201-500 employees', '501-1,000 employees']);
  const [targetJobTitles, setTargetJobTitles] = useState<string>('VP Marketing, Head of Performance Marketing, CMO, Director of Growth');
  const [targetAccountsText, setTargetAccountsText] = useState<string>('');
  const [selectedSolution, setSelectedSolution] = useState<MFilterItSolution | null>(null);
  const [isSolutionModalOpen, setIsSolutionModalOpen] = useState(false);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (!name.trim()) {
      newErrors.name = 'Campaign name is required';
    }
    if (!description.trim()) {
      newErrors.description = 'Campaign description is required';
    }
    if (geographies.length === 0) {
      newErrors.geography = 'Select at least one target geography';
    }
    if (industries.length === 0) {
      newErrors.industries = 'Select at least one target industry';
    }
    if (!targetJobTitles.trim()) {
      newErrors.jobTitles = 'Target job titles are required';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    if (!validate()) return;

    try {
      setIsSubmitting(true);
      const accountList = targetAccountsText
        .split('\n')
        .map((s) => s.trim())
        .filter((s) => s.length > 0);

      const jobTitlesList = targetJobTitles
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.length > 0);

      await onSave({
        name: name.trim(),
        description: description.trim(),
        objective,
        target_geography: geographies,
        target_industries: industries,
        company_sizes: companySizes,
        target_job_titles: jobTitlesList,
        account_list: accountList,
        target_solution: selectedSolution?.product_id,
        solution_id: selectedSolution?.product_id,
        solution_title: selectedSolution?.solution_title,
        target_pillar: selectedSolution?.trust_pillar,
        solution_url: selectedSolution?.url,
      });

      // Reset form
      setName('');
      setDescription('');
      setTargetAccountsText('');
      setSelectedSolution(null);
      onClose();
    } catch (err: any) {
      setServerError(err.message || 'Could not save the campaign.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleItem = (list: string[], setList: (val: string[]) => void, item: string) => {
    if (list.includes(item)) {
      setList(list.filter((x) => x !== item));
    } else {
      setList([...list, item]);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="campaign-modal-title"
    >
      <div className="bg-white rounded-2xl border border-[#ECE4F3] shadow-xl max-w-2xl w-full p-6 sm:p-7 my-8 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#ECE4F3] mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#530093]/10 text-[#530093] flex items-center justify-center">
              <Target className="w-5 h-5 stroke-[2]" />
            </div>
            <div>
              <h2 id="campaign-modal-title" className="text-base sm:text-lg font-semibold text-[#1C1726]">
                Create ABM Campaign
              </h2>
              <p className="text-xs text-[#5E5870]">
                Configure target accounts, ideal job titles, and engagement goals
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#5E5870] hover:text-[#1C1726] hover:bg-[#FAF8FC] transition-colors"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {serverError && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{serverError}</span>
            </div>
          )}

          {/* Campaign Name & Objective */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="camp-name" className="block text-xs font-semibold text-[#1C1726] mb-1.5">
                Campaign Name <span className="text-red-500">*</span>
              </label>
              <input
                id="camp-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. APAC FinTech Fraud Defense Q4"
                className={`w-full px-3.5 py-2 text-xs rounded-lg border ${
                  errors.name ? 'border-red-500 focus:ring-red-400' : 'border-[#ECE4F3] focus:border-[#530093]'
                } bg-white text-[#1C1726] placeholder-[#5E5870]/60 focus:outline-none transition-colors`}
              />
              {errors.name && (
                <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  {errors.name}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="camp-objective" className="block text-xs font-semibold text-[#1C1726] mb-1.5">
                Campaign Objective <span className="text-red-500">*</span>
              </label>
              <select
                id="camp-objective"
                value={objective}
                onChange={(e) => setObjective(e.target.value as CampaignObjective)}
                className="w-full px-3.5 py-2 text-xs rounded-lg border border-[#ECE4F3] bg-white text-[#1C1726] focus:border-[#530093] focus:outline-none transition-colors"
              >
                {OBJECTIVE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Campaign Description */}
          <div>
            <label htmlFor="camp-desc" className="block text-xs font-semibold text-[#1C1726] mb-1.5">
              Campaign Description <span className="text-red-500">*</span>
            </label>
            <textarea
              id="camp-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Outline the core value proposition and primary account goals for this campaign..."
              className={`w-full px-3.5 py-2 text-xs rounded-lg border ${
                errors.description ? 'border-red-500' : 'border-[#ECE4F3]'
              } bg-white text-[#1C1726] placeholder-[#5E5870]/60 focus:border-[#530093] focus:outline-none transition-colors resize-none`}
            />
            {errors.description && (
              <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                {errors.description}
              </p>
            )}
          </div>

          {/* Target mFilterIt Solution (All 18 Catalog Solutions) */}
          <div className="p-3.5 rounded-xl border border-purple-100 bg-[#FAF8FC]/70 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#1C1726] flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-[#530093]" />
                <span>Target mFilterIt Solution (18 Official Solutions)</span>
              </label>
              <button
                type="button"
                onClick={() => setIsSolutionModalOpen(true)}
                className="text-xs font-semibold text-[#530093] hover:text-[#3A0068] hover:underline flex items-center gap-1"
              >
                <span>{selectedSolution ? 'Change Solution' : 'Browse All 18 Solutions'}</span>
              </button>
            </div>

            {selectedSolution ? (
              <div className="p-3 bg-white rounded-lg border border-purple-200 shadow-xs flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-mono font-bold text-[#530093] bg-purple-100 px-1.5 py-0.5 rounded-sm">
                      #{selectedSolution.id}
                    </span>
                    <span className="text-[10px] font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                      {selectedSolution.trust_pillar}
                    </span>
                    <span className="text-xs font-bold text-[#1C1726]">
                      {selectedSolution.solution_title}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#5E5870] line-clamp-2">
                    {selectedSolution.description}
                  </p>
                  <div className="flex items-center gap-3 text-[10px] text-[#5E5870] pt-1">
                    <span>Capabilities: {selectedSolution.capabilities.slice(0, 2).join(', ')}</span>
                    <a
                      href={selectedSolution.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#530093] hover:underline inline-flex items-center gap-0.5 font-medium"
                    >
                      <span>Official Page</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSolution(null)}
                  className="text-[11px] text-[#5E5870] hover:text-red-600 font-medium shrink-0 px-2 py-1 rounded-md hover:bg-red-50"
                >
                  Clear
                </button>
              </div>
            ) : (
              <div 
                onClick={() => setIsSolutionModalOpen(true)}
                className="p-3 bg-white rounded-lg border border-dashed border-[#ECE4F3] hover:border-[#530093]/40 cursor-pointer flex items-center justify-between"
              >
                <div className="flex items-center gap-2.5">
                  <Sparkles className="w-4 h-4 text-[#A21094]" />
                  <div>
                    <span className="text-xs font-medium text-[#1C1726]">Auto-Match Across All 18 Solutions</span>
                    <p className="text-[11px] text-[#5E5870]">The agent dynamically assigns the best solution based on account signals, or click to lock a specific solution.</p>
                  </div>
                </div>
                <span className="text-xs text-[#530093] font-semibold">Select Specific Solution</span>
              </div>
            )}
          </div>

          {/* Target Geography */}
          <div>
            <label className="block text-xs font-semibold text-[#1C1726] mb-1.5">
              Target Geography <span className="text-red-500">*</span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              {GEOGRAPHY_SUGGESTIONS.map((geo) => {
                const active = geographies.includes(geo);
                return (
                  <button
                    key={geo}
                    type="button"
                    onClick={() => toggleItem(geographies, setGeographies, geo)}
                    className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
                      active
                        ? 'bg-[#530093] text-white'
                        : 'bg-[#FAF8FC] border border-[#ECE4F3] text-[#5E5870] hover:text-[#1C1726]'
                    }`}
                  >
                    {geo}
                  </button>
                );
              })}
            </div>
            {errors.geography && (
              <p className="text-[11px] text-red-600 mt-1">{errors.geography}</p>
            )}
          </div>

          {/* Target Industries */}
          <div>
            <label className="block text-xs font-semibold text-[#1C1726] mb-1.5">
              Target Industries <span className="text-red-500">*</span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              {INDUSTRY_SUGGESTIONS.map((ind) => {
                const active = industries.includes(ind);
                return (
                  <button
                    key={ind}
                    type="button"
                    onClick={() => toggleItem(industries, setIndustries, ind)}
                    className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
                      active
                        ? 'bg-[#530093] text-white'
                        : 'bg-[#FAF8FC] border border-[#ECE4F3] text-[#5E5870] hover:text-[#1C1726]'
                    }`}
                  >
                    {ind}
                  </button>
                );
              })}
            </div>
            {errors.industries && (
              <p className="text-[11px] text-red-600 mt-1">{errors.industries}</p>
            )}
          </div>

          {/* Company Size */}
          <div>
            <label className="block text-xs font-semibold text-[#1C1726] mb-1.5">
              Company Size
            </label>
            <div className="flex flex-wrap gap-1.5">
              {COMPANY_SIZE_OPTIONS.map((size) => {
                const active = companySizes.includes(size);
                return (
                  <button
                    key={size}
                    type="button"
                    onClick={() => toggleItem(companySizes, setCompanySizes, size)}
                    className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
                      active
                        ? 'bg-[#530093] text-white'
                        : 'bg-[#FAF8FC] border border-[#ECE4F3] text-[#5E5870] hover:text-[#1C1726]'
                    }`}
                  >
                    {size}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Target Job Titles */}
          <div>
            <label htmlFor="camp-titles" className="block text-xs font-semibold text-[#1C1726] mb-1.5">
              Target Job Titles (comma separated) <span className="text-red-500">*</span>
            </label>
            <input
              id="camp-titles"
              type="text"
              value={targetJobTitles}
              onChange={(e) => setTargetJobTitles(e.target.value)}
              placeholder="e.g. CMO, VP Performance Marketing, Head of Digital Marketing"
              className={`w-full px-3.5 py-2 text-xs rounded-lg border ${
                errors.jobTitles ? 'border-red-500' : 'border-[#ECE4F3]'
              } bg-white text-[#1C1726] placeholder-[#5E5870]/60 focus:border-[#530093] focus:outline-none transition-colors`}
            />
            {errors.jobTitles && (
              <p className="text-[11px] text-red-600 mt-1">{errors.jobTitles}</p>
            )}
          </div>

          {/* Target Account List */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="camp-accounts" className="text-xs font-semibold text-[#1C1726]">
                Target Account List (one company per line)
              </label>
              <span className="text-[10px] text-[#5E5870]">Optional initial account list</span>
            </div>
            <textarea
              id="camp-accounts"
              rows={3}
              value={targetAccountsText}
              onChange={(e) => setTargetAccountsText(e.target.value)}
              placeholder="Flipkart&#10;Swiggy&#10;Nykaa&#10;PhonePe"
              className="w-full px-3.5 py-2 text-xs font-mono rounded-lg border border-[#ECE4F3] bg-white text-[#1C1726] placeholder-[#5E5870]/60 focus:border-[#530093] focus:outline-none transition-colors resize-none"
            />
          </div>

          {/* Modal Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#ECE4F3]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs sm:text-sm font-medium text-[#1C1726] bg-[#FAF8FC] hover:bg-[#ECE4F3] border border-[#ECE4F3] rounded-lg transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#530093] hover:bg-[#3A0068] rounded-lg transition-colors whitespace-nowrap shadow-xs disabled:opacity-50"
            >
              {isSubmitting ? 'Saving Campaign...' : 'Save Campaign'}
            </button>
          </div>
        </form>
      </div>

      {/* 18-Solution Selector Modal */}
      <SolutionSelectorModal
        isOpen={isSolutionModalOpen}
        onClose={() => setIsSolutionModalOpen(false)}
        selectedSolutionId={selectedSolution?.id}
        onConfirm={(sol) => setSelectedSolution(sol)}
        title="Select Campaign mFilterIt Solution"
        subtitle="Choose from all 18 official solutions across Media Trust, Brand Trust, and Financial Trust."
      />
    </div>
  );
};
