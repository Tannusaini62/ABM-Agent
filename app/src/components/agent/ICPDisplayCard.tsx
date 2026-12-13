import React from 'react';
import { Target, Globe2, Building2, Zap, Users, ShieldAlert, FileText } from 'lucide-react';
import { ICPDefinition } from '../../types/icp';

interface ICPDisplayCardProps {
  icp: ICPDefinition;
}

export const ICPDisplayCard: React.FC<ICPDisplayCardProps> = ({ icp }) => {
  const Section = ({ title, icon: Icon, items, content }: { title: string, icon: any, items?: string[], content?: string }) => (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-[10px] font-black text-[#5E5870] uppercase tracking-widest">
        <Icon className="w-3 h-3 text-[#530093]" />
        {title}
      </div>
      {items && items.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {items.map((item, idx) => (
            <span key={idx} className="px-2 py-0.5 bg-[#530093]/5 border border-[#530093]/10 text-[#1C1726] text-[10px] font-bold rounded-md">
              {item}
            </span>
          ))}
        </div>
      ) : content ? (
        <p className="text-[11px] text-[#1C1726] font-medium leading-relaxed italic border-l-2 border-[#530093]/20 pl-3">
          {content}
        </p>
      ) : (
        <span className="text-[10px] text-[#A098AE] italic">None specified</span>
      )}
    </div>
  );

  return (
    <div className="bg-white rounded-3xl border-2 border-[#530093]/20 overflow-hidden shadow-xl shadow-[#530093]/5">
      <div className="px-6 py-4 border-b border-[#ECE4F3] bg-[#FAF8FC] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Target className="w-4 h-4 text-[#530093]" />
          <h3 className="text-sm font-bold text-[#1C1726]">Ideal Customer Profile (ICP) Strategy</h3>
        </div>
        <span className="text-[10px] font-black text-[#530093] bg-[#530093]/10 px-2.5 py-1 rounded-full uppercase tracking-wider">
          Campaign Strategy
        </span>
      </div>

      <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="space-y-6">
          <Section title="Industries" icon={Building2} items={icp.industries} />
          <Section title="Geographies" icon={Globe2} items={icp.geographies} />
          <Section title="Company Types" icon={Building2} items={icp.company_types} />
          <Section title="Business Models" icon={Target} items={icp.business_models} />
        </div>

        <div className="space-y-6">
          <Section title="Target Roles" icon={Users} items={icp.job_titles || icp.target_roles} />
          <Section title="mFilterIt Solutions" icon={ShieldAlert} items={icp.solution_relevance} />
          <Section title="Qualification Criteria" icon={FileText} content={icp.qualification_criteria} />
          <Section title="Exclusion Criteria" icon={Zap} content={icp.exclusion_criteria} />
        </div>
      </div>
      
      {icp.explanation && (
        <div className="mx-6 mb-6 p-4 rounded-2xl bg-[#530093]/5 border border-[#530093]/10">
          <h4 className="text-[10px] font-black text-[#530093] uppercase tracking-widest mb-2">Strategic Rationale</h4>
          <p className="text-[11px] text-[#1C1726] font-medium leading-relaxed italic">
            "{icp.explanation}"
          </p>
        </div>
      )}
    </div>
  );
};
