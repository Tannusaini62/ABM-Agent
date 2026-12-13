import React, { useState } from 'react';

// "How to use this dashboard": the order of pages to use, what to fill in first on each,
// and a small "Step N of 10" bar on each step's page with Back / Next.
export const GUIDE_STEPS: { view: string; title: string; what: string; first: string }[] = [
  { view: 'settings-integrations', title: 'Connect your tools (once)', what: 'Settings → Integrations', first: 'Check Apollo, Mailchimp and Google Drive show “Connected”. Click “Connect Google Drive” if not.' },
  { view: 'knowledge-base', title: 'Fill the Knowledge Base', what: 'Knowledge Base', first: 'Click “Sync mfilterit.com”, then paste your Drive folder link and click “Import from Drive” to add your PPTs.' },
  { view: 'campaigns', title: 'Create a campaign', what: 'Campaigns', first: 'Click “Create Campaign”: choose countries, industries, company size and the job titles you want to reach.' },
  { view: 'icp', title: 'Build the Ideal Customer Profile', what: 'ICP Builder', first: 'Pick your campaign, check the ICP, use “Find people” (or your Apollo lists), click “Add to ICP”, then approve.' },
  { view: 'target-accounts', title: 'Choose target companies', what: 'Target Accounts', first: 'Select the campaign, then “Add Account” or discover accounts that match the ICP.' },
  { view: 'company-research', title: 'Research the companies', what: 'Company Research', first: 'Run research on each account: business, challenges and which mFilterIt solution fits.' },
  { view: 'people-research', title: 'Research the people', what: 'People Research', first: 'Review the decision makers per account and their role. Reveal profiles only when needed (uses Apollo credits).' },
  { view: 'email-drafts', title: 'Write the emails', what: 'Email Drafts (design in Email Designer)', first: 'Generate the 4-email sequence per person. Content comes from the Knowledge Base; the product deck link from your Drive is added.' },
  { view: 'approval-center', title: 'Review and approve', what: 'Approval Center', first: 'Read each email, edit if needed, and approve. Nothing is sent without approval.' },
  { view: 'mailchimp-audiences', title: 'Send and follow up', what: 'Mailchimp Audiences → Sent → Follow-ups → Analytics', first: 'Choose the audience/segment/tag, send the approved campaign, then track replies and results.' },
];

export const HowToUseGuide: React.FC<{ onNavigate: (view: string) => void; current?: string }> = ({ onNavigate }) => {
  const [open, setOpen] = useState(() => { try { return localStorage.getItem('abm_guide_closed') !== '1'; } catch { return true; } });
  const toggle = () => { setOpen(o => { try { localStorage.setItem('abm_guide_closed', o ? '1' : '0'); } catch {} return !o; }); };
  return (
    <div className="bg-white border border-[#ECE4F3] rounded-2xl p-5 mb-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-bold text-[#1C1726]">How to use this dashboard</h2>
          <p className="text-xs text-slate-500">Follow the steps in order. Click a step to open that page. Tip: the <b>ABM Agent</b> can run these steps for you from chat.</p>
        </div>
        <button onClick={toggle} className="text-xs font-semibold text-[#530093]">{open ? 'Hide steps' : 'Show steps'}</button>
      </div>
      {open && <ol className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-2">
        {GUIDE_STEPS.map((s, i) => (
          <li key={s.view}>
            <button onClick={() => onNavigate(s.view)} className="w-full text-left flex gap-3 p-3 rounded-xl border border-[#ECE4F3] hover:border-[#530093] hover:bg-[#FAF8FC]">
              <span className="shrink-0 w-7 h-7 rounded-full bg-[#530093] text-white text-xs font-bold flex items-center justify-center">{i + 1}</span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-[#1C1726]">{s.title} <span className="text-[11px] font-normal text-[#530093]">→ {s.what}</span></span>
                <span className="block text-xs text-slate-600 mt-0.5">{s.first}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>}
    </div>
  );
};

/** Slim bar on each step's page: where you are, what to do here, Back / Next. */
export const StepBar: React.FC<{ view: string; onNavigate: (view: string) => void }> = ({ view, onNavigate }) => {
  const i = GUIDE_STEPS.findIndex(s => s.view === view);
  if (i === -1) return null;
  const s = GUIDE_STEPS[i];
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-[#E6D9F2] bg-[#FAF8FC] px-4 py-2.5 text-xs">
      <span className="shrink-0 rounded-full bg-[#530093] text-white font-bold px-2.5 py-1">Step {i + 1} of {GUIDE_STEPS.length}</span>
      <span className="flex-1 min-w-[200px] text-slate-700"><b className="text-[#1C1726]">{s.title}.</b> {s.first}</span>
      <span className="flex gap-2 shrink-0">
        {i > 0 && <button onClick={() => onNavigate(GUIDE_STEPS[i - 1].view)} className="border rounded-lg px-2.5 py-1 font-semibold bg-white">← {GUIDE_STEPS[i - 1].title}</button>}
        {i < GUIDE_STEPS.length - 1 && <button onClick={() => onNavigate(GUIDE_STEPS[i + 1].view)} className="rounded-lg px-2.5 py-1 font-semibold bg-[#530093] text-white">Next: {GUIDE_STEPS[i + 1].title} →</button>}
        <button onClick={() => onNavigate('dashboard')} className="text-[#530093] font-semibold">All steps</button>
      </span>
    </div>
  );
};
