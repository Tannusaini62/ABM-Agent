import React from 'react';
import { CheckCircle2, XCircle, HelpCircle, FileText, ExternalLink } from 'lucide-react';

export interface QualificationCriterion {
  status: 'PASS' | 'FAIL' | 'UNKNOWN';
  evidence: string;
}

export interface AccountQualification {
  status: string;
  reason: string;
  criteria: {
    industry_fit: QualificationCriterion;
    geography_fit: QualificationCriterion;
    business_model_fit: QualificationCriterion;
    company_criteria: QualificationCriterion;
    relevant_signal: QualificationCriterion;
    decision_maker_availability: QualificationCriterion;
    solution_relevance: QualificationCriterion;
    evidence_quality: QualificationCriterion;
  };
}

interface AccountQualificationPanelProps {
  qualification: AccountQualification;
  companyName: string;
}

export const AccountQualificationPanel: React.FC<AccountQualificationPanelProps> = ({
  qualification,
  companyName
}) => {
  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'PASS':
        return <CheckCircle2 className="w-4 h-4 text-emerald-500" />;
      case 'FAIL':
        return <XCircle className="w-4 h-4 text-red-500" />;
      default:
        return <HelpCircle className="w-4 h-4 text-amber-500" />;
    }
  };

  const getStatusBg = (status: string) => {
    switch (status) {
      case 'PASS':
        return 'bg-emerald-50 border-emerald-100';
      case 'FAIL':
        return 'bg-red-50 border-red-100';
      default:
        return 'bg-amber-50 border-amber-100';
    }
  };

  const labels: Record<string, string> = {
    industry_fit: 'Industry Fit',
    geography_fit: 'Geography Fit',
    business_model_fit: 'Business Model Fit',
    company_criteria: 'Company Criteria',
    relevant_signal: 'Relevant Business Signal',
    decision_maker_availability: 'Decision Maker Availability',
    solution_relevance: 'mFilterIt Solution Relevance',
    evidence_quality: 'Evidence Quality'
  };

  return (
    <div className="bg-white rounded-xl border border-[#ECE4F3] overflow-hidden shadow-sm">
      <div className="px-5 py-4 border-b border-[#ECE4F3] bg-[#FAF8FC] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-[#530093]" />
          <h3 className="text-sm font-bold text-[#1C1726]">ICP Qualification: {companyName}</h3>
        </div>
        <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${
          qualification.status === 'QUALIFIED' ? 'bg-emerald-500 text-white border-emerald-600' :
          qualification.status === 'NOT QUALIFIED' ? 'bg-red-500 text-white border-red-600' :
          'bg-amber-500 text-white border-amber-600'
        }`}>
          {qualification.status}
        </span>
      </div>

      <div className="p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Object.entries(qualification.criteria).map(([key, value]) => (
            <div 
              key={key} 
              className={`p-3 rounded-lg border flex items-start gap-3 transition-colors ${getStatusBg(value.status)}`}
            >
              <div className="mt-0.5">{getStatusIcon(value.status)}</div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-[#1C1726]">{labels[key] || String(key || '').replace(/_/g, ' ')}</p>
                <p className="text-[11px] text-[#5E5870] leading-relaxed mt-0.5 line-clamp-2" title={value.evidence}>
                  {value.evidence}
                </p>
              </div>
              <div className="text-[10px] font-black text-[#5E5870] uppercase">{value.status}</div>
            </div>
          ))}
        </div>

        <div className="mt-4 p-4 rounded-xl bg-[#530093]/5 border border-[#530093]/10">
          <h4 className="text-xs font-black text-[#530093] uppercase tracking-widest mb-2">Qualification Rationale</h4>
          <p className="text-xs text-[#1C1726] font-medium leading-relaxed italic">
            "{qualification.reason}"
          </p>
        </div>
      </div>
    </div>
  );
};
