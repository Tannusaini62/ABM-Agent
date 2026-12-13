import React, { useState, useMemo } from 'react';
import { 
  Search, Shield, Check, ExternalLink, Sparkles, Filter, 
  Layers, ChevronRight, X, AlertCircle, Info, CheckCircle2 
} from 'lucide-react';
import { MFilterItSolution, TrustPillar } from '../../types/solution';
import { solutionService } from '../../services/solutionService';

interface SolutionSelectorProps {
  selectedSolutionId?: string | number | null;
  selectedSolutionTitle?: string | null;
  onSelectSolution: (solution: MFilterItSolution | null) => void;
  allowAutoMatch?: boolean;
  inline?: boolean;
}

export const SolutionSelector: React.FC<SolutionSelectorProps> = ({
  selectedSolutionId,
  selectedSolutionTitle,
  onSelectSolution,
  allowAutoMatch = true,
  inline = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activePillar, setActivePillar] = useState<'All' | TrustPillar>('All');
  const allSolutions = useMemo(() => solutionService.getAllSolutions(), []);

  // Determine current active selection
  const currentSelected = useMemo(() => {
    if (selectedSolutionId) {
      return solutionService.getSolutionById(selectedSolutionId);
    }
    if (selectedSolutionTitle) {
      return solutionService.getSolutionByNameOrTitle(selectedSolutionTitle);
    }
    return null;
  }, [selectedSolutionId, selectedSolutionTitle, allSolutions]);

  const filteredSolutions = useMemo(() => {
    return allSolutions.filter((sol) => {
      const matchesPillar = activePillar === 'All' || sol.trust_pillar === activePillar;
      if (!matchesPillar) return false;

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        sol.solution_title.toLowerCase().includes(q) ||
        sol.product_name.toLowerCase().includes(q) ||
        sol.description.toLowerCase().includes(q) ||
        sol.capabilities.some((c) => c.toLowerCase().includes(q)) ||
        sol.target_industries.some((i) => i.toLowerCase().includes(q)) ||
        sol.pain_points.some((p) => p.toLowerCase().includes(q))
      );
    });
  }, [allSolutions, activePillar, searchQuery]);

  const pillarCounts = useMemo(() => {
    return {
      All: allSolutions.length,
      'Media Trust': allSolutions.filter((s) => s.trust_pillar === 'Media Trust').length,
      'Brand Trust': allSolutions.filter((s) => s.trust_pillar === 'Brand Trust').length,
      'Financial Trust': allSolutions.filter((s) => s.trust_pillar === 'Financial Trust').length,
    };
  }, [allSolutions]);

  const getPillarBadgeClasses = (pillar: TrustPillar) => {
    switch (pillar) {
      case 'Media Trust':
        return 'bg-purple-50 text-[#530093] border-purple-200';
      case 'Brand Trust':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'Financial Trust':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      default:
        return 'bg-gray-50 text-gray-700 border-gray-200';
    }
  };

  return (
    <div className={`space-y-4 ${inline ? '' : 'p-4 bg-white rounded-2xl border border-[#ECE4F3]'}`}>
      {/* Search & Pillar Filter Row */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#5E5870] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search all 18 mFilterIt solutions by keyword, capability, industry..."
            className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-[#ECE4F3] bg-[#FAF8FC] text-[#1C1726] placeholder-[#5E5870]/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#530093]/20 focus:border-[#530093]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5E5870] hover:text-[#1C1726]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Pillar Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {(['All', 'Media Trust', 'Brand Trust', 'Financial Trust'] as const).map((pillar) => {
            const count = pillarCounts[pillar];
            const isActive = activePillar === pillar;
            return (
              <button
                key={pillar}
                type="button"
                onClick={() => setActivePillar(pillar)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-[#530093] text-white shadow-xs'
                    : 'bg-[#FAF8FC] text-[#5E5870] hover:text-[#1C1726] border border-[#ECE4F3]'
                }`}
              >
                <span>{pillar}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-semibold ${
                    isActive ? 'bg-white/20 text-white' : 'bg-[#ECE4F3] text-[#5E5870]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Auto-Match Option if enabled */}
      {allowAutoMatch && (
        <div
          onClick={() => onSelectSolution(null)}
          className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
            !currentSelected
              ? 'border-[#530093] bg-[#530093]/5 ring-1 ring-[#530093]'
              : 'border-[#ECE4F3] hover:border-[#530093]/40 bg-[#FAF8FC]/50'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                !currentSelected ? 'bg-[#530093] text-white' : 'bg-purple-100 text-[#530093]'
              }`}
            >
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#1C1726]">
                  Auto-Match Across All 18 mFilterIt Solutions
                </span>
                <span className="text-[10px] bg-purple-100 text-[#530093] font-semibold px-2 py-0.5 rounded-full">
                  AI Dynamic Routing
                </span>
              </div>
              <p className="text-[11px] text-[#5E5870]">
                Let the ABM Agent evaluate each target account&apos;s digital signals and map the ideal solution from all 18 catalog products.
              </p>
            </div>
          </div>
          <div className="shrink-0 ml-3">
            {!currentSelected ? (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#530093]">
                <Check className="w-4 h-4" /> Selected
              </span>
            ) : (
              <span className="text-xs text-[#5E5870] font-medium hover:text-[#530093]">Select</span>
            )}
          </div>
        </div>
      )}

      {/* Solutions Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[380px] overflow-y-auto pr-1">
        {filteredSolutions.map((sol) => {
          const isSelected =
            currentSelected?.id === sol.id ||
            currentSelected?.product_id === sol.product_id ||
            selectedSolutionTitle === sol.solution_title ||
            selectedSolutionTitle === sol.product_name;

          return (
            <div
              key={sol.id}
              onClick={() => onSelectSolution(sol)}
              className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                isSelected
                  ? 'border-[#530093] bg-[#530093]/5 ring-2 ring-[#530093] shadow-sm'
                  : 'border-[#ECE4F3] bg-white hover:border-[#530093]/50 hover:bg-[#FAF8FC]'
              }`}
            >
              <div>
                {/* Header: Title + Pillar Badge */}
                <div className="flex items-start justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-mono font-bold text-[#530093] bg-purple-100/60 px-1.5 py-0.5 rounded-sm">
                      #{sol.id}
                    </span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${getPillarBadgeClasses(
                        sol.trust_pillar
                      )}`}
                    >
                      {sol.trust_pillar}
                    </span>
                  </div>
                  {isSelected ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#530093] bg-white px-2 py-0.5 rounded-md shadow-xs border border-purple-200">
                      <Check className="w-3.5 h-3.5 text-[#530093]" /> Selected
                    </span>
                  ) : (
                    <span className="text-[11px] text-[#5E5870] font-medium opacity-0 group-hover:opacity-100">
                      Select
                    </span>
                  )}
                </div>

                <h4 className="text-xs font-bold text-[#1C1726] line-clamp-1 mb-1">
                  {sol.solution_title}
                </h4>

                <p className="text-[11px] text-[#5E5870] line-clamp-2 mb-2 leading-relaxed">
                  {sol.description}
                </p>

                {/* Capabilities Chips */}
                <div className="flex flex-wrap gap-1 mb-2">
                  {sol.capabilities.slice(0, 3).map((cap, i) => (
                    <span
                      key={i}
                      className="text-[10px] bg-[#FAF8FC] text-[#5E5870] px-2 py-0.5 rounded-md border border-[#ECE4F3] line-clamp-1"
                    >
                      {cap}
                    </span>
                  ))}
                  {sol.capabilities.length > 3 && (
                    <span className="text-[10px] text-[#530093] font-medium px-1 py-0.5">
                      +{sol.capabilities.length - 3} more
                    </span>
                  )}
                </div>
              </div>

              {/* Footer: Official Link & Industries */}
              <div className="pt-2 border-t border-[#ECE4F3] flex items-center justify-between text-[10px] text-[#5E5870]">
                <span className="truncate max-w-[170px]">
                  Industries: {sol.target_industries.slice(0, 3).join(', ')}
                </span>
                <a
                  href={sol.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1 text-[#530093] hover:text-[#3A0068] font-semibold transition-colors"
                >
                  <span>Official Page</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          );
        })}
      </div>

      {filteredSolutions.length === 0 && (
        <div className="text-center py-8 text-[#5E5870] space-y-1">
          <p className="text-xs font-medium">No solutions found matching &quot;{searchQuery}&quot;</p>
          <p className="text-[11px]">Try adjusting your search query or switching trust pillars.</p>
        </div>
      )}

      {/* Active Selection Summary Bar */}
      {currentSelected && (
        <div className="p-3 bg-purple-50/70 border border-purple-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#530093] shrink-0" />
            <div className="text-xs">
              <span className="font-medium text-[#5E5870]">Selected Solution: </span>
              <strong className="font-bold text-[#1C1726]">{currentSelected.solution_title}</strong>
              <span className="text-[#5E5870] ml-1">({currentSelected.trust_pillar})</span>
            </div>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-auto">
            <a
              href={currentSelected.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] text-[#530093] hover:underline inline-flex items-center gap-1 font-semibold"
            >
              <span>Verify on mfilterit.com</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <button
              type="button"
              onClick={() => onSelectSolution(null)}
              className="text-[11px] text-[#5E5870] hover:text-red-600 font-medium px-2 py-0.5 rounded-md hover:bg-white"
            >
              Clear
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

interface SolutionModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedSolutionId?: string | number | null;
  selectedSolutionTitle?: string | null;
  onConfirm: (solution: MFilterItSolution | null) => void;
  title?: string;
  subtitle?: string;
}

export const SolutionSelectorModal: React.FC<SolutionModalProps> = ({
  isOpen,
  onClose,
  selectedSolutionId,
  selectedSolutionTitle,
  onConfirm,
  title = 'Select mFilterIt Solution (All 18 Catalog Solutions)',
  subtitle = 'Choose which verified mFilterIt solution to target for this campaign or outreach flow.',
}) => {
  const [tentativeSolution, setTentativeSolution] = useState<MFilterItSolution | null>(() => {
    if (selectedSolutionId) {
      return solutionService.getSolutionById(selectedSolutionId) || null;
    }
    if (selectedSolutionTitle) {
      return solutionService.getSolutionByNameOrTitle(selectedSolutionTitle) || null;
    }
    return null;
  });

  if (!isOpen) return null;

  const handleApply = () => {
    onConfirm(tentativeSolution);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/50 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-2xl border border-[#ECE4F3] shadow-2xl max-w-4xl w-full my-6 flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#ECE4F3] flex items-center justify-between bg-[#FAF8FC] rounded-t-2xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#530093]/10 text-[#530093] flex items-center justify-center shrink-0">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#1C1726]">{title}</h3>
              <p className="text-xs text-[#5E5870]">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[#5E5870] hover:text-[#1C1726] rounded-lg hover:bg-white border border-transparent hover:border-[#ECE4F3]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1">
          <SolutionSelector
            selectedSolutionId={tentativeSolution?.id}
            selectedSolutionTitle={tentativeSolution?.solution_title}
            onSelectSolution={(sol) => setTentativeSolution(sol)}
            inline={true}
          />
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#ECE4F3] bg-[#FAF8FC] rounded-b-2xl flex items-center justify-between">
          <div className="text-xs text-[#5E5870]">
            {tentativeSolution ? (
              <span>
                Targeting: <strong className="text-[#530093]">{tentativeSolution.solution_title}</strong>
              </span>
            ) : (
              <span>Auto-matching across all 18 solutions based on signals</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-[#5E5870] hover:text-[#1C1726] bg-white border border-[#ECE4F3] rounded-xl hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="px-5 py-2 text-xs font-bold text-white bg-[#530093] hover:bg-[#3A0068] rounded-xl shadow-md transition-all"
            >
              Apply Solution Selection
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
