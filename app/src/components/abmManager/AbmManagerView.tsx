import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, Send, Play, Pause, XCircle, Loader2, CheckCircle2, Clock, AlertTriangle, ChevronLeft, ChevronDown, RotateCcw, Pencil, Trash2 } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { AbmWorkflowPanel } from '../agent/AbmWorkflowPanel';
import { CampaignFlowSteps } from './CampaignFlowSteps';
import { EmailAnalyticsView } from '../linkedin/EmailAnalyticsView';

// AI ABM Manager: describe a campaign in one prompt -> review the plan the AI read from it ->
// launch -> every stage runs as a background job; review steps wait for you.
// Everything for one campaign shows on this page, under the campaign list: plan, plan review, research,
// companies, people, solution matching, emails and approval, sending, and the campaign's own analytics.
// The same steps still work on their own pages (ABM Workflow in the sidebar); this page only puts them together.

const EXAMPLE = 'Launch an ABM campaign targeting 50 fintech and eCommerce companies in the UAE. Find their likely business challenges, pick the right mFilterIt products, find decision-makers and write personalised emails. Three emails over 15 days.';
const STAGE_LABELS: Record<string, string> = {
  research: 'Market research', icp: 'ICP and target roles', companies: 'Find companies', people: 'Decision-makers',
  intelligence: 'Account research and scoring', fitment: 'Match mFilterIt solutions', assets: 'Pick resources', emails: 'Write emails',
  campaign: 'Prepare sending', tracking: 'Track results',
};
const FIELD_LABELS: [string, string, 'text' | 'list' | 'number' | 'mode'][] = [
  ['campaign_name', 'Campaign name', 'text'], ['objective', 'Goal', 'text'], ['geographies', 'Countries / regions', 'list'],
  ['industries', 'Industries', 'list'], ['business_models', 'Business models', 'list'], ['company_size', 'Company size (100+ employees or more)', 'text'],
  ['company_count', 'Number of companies (50 to 2000)', 'number'], ['company_criteria', 'Other company filters (from your request)', 'list'], ['contacts_per_company', 'Contacts per company', 'number'],
  ['preferred_products', 'Products to pitch', 'list'], ['duration_days', 'Campaign length (days)', 'number'],
  ['follow_ups', 'Follow-up emails', 'number'], ['sending_mailbox', 'Sending mailbox', 'text'], ['channel', 'Send through', 'text'],
  ['execution_mode', 'How to run', 'mode'], ['named_companies', 'Companies you named', 'list'], ['job_titles', 'Job titles to target', 'list'],
];

// Campaigns on named people: the numbers come from the people, so the "at least 50" and size rules do not apply.
const NAMED_LABELS: Record<string, string> = { company_count: 'Number of companies (from the people you named)', contacts_per_company: 'Contacts per company (people you named)', company_size: 'Company size' };
const NAMED_CO_LABELS: Record<string, string> = { company_count: 'Number of companies (the companies you named)', company_size: 'Company size' };
const labelOf = (k: string, label: string, p: any) => p?.named_people?.length && NAMED_LABELS[k] ? NAMED_LABELS[k] : p?.named_companies?.length && NAMED_CO_LABELS[k] ? NAMED_CO_LABELS[k] : label;
const Pill = ({ tone, children }: { tone: 'ok' | 'warn' | 'bad' | 'info' | 'muted'; children: React.ReactNode }) => {
  const c = { ok: 'bg-emerald-50 text-emerald-700', warn: 'bg-amber-50 text-amber-700', bad: 'bg-red-50 text-red-700', info: 'bg-[#530093]/10 text-[#530093]', muted: 'bg-slate-100 text-slate-600' }[tone];
  return <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${c}`}>{children}</span>;
};

type Phase = { key: string; label: string; target: string; state: 'done' | 'now' | 'wait' | 'todo' };
/** The whole process in order, with where each step stands, for the step bar at the top of the campaign window. */
function processPhases(p: any, editing: boolean): Phase[] {
  const w = p.workflow; const st = (k: string) => w?.stages?.find((s: any) => s.key === k)?.status;
  const state = (keys: string[]): Phase['state'] => {
    const ss = keys.map(st);
    if (ss.length && ss.every(x => x === 'completed')) return 'done';
    if (ss.some(x => x === 'requires_approval' || x === 'failed')) return 'wait';
    if (ss.some(x => x === 'in_progress' || x === 'completed')) return 'now';
    return 'todo';
  };
  const launched = p.status === 'launched';
  return [
    { key: 'plan', label: 'Plan', target: 'plan', state: 'done' },
    { key: 'review', label: 'Plan review', target: 'plan', state: launched ? 'done' : editing ? 'now' : 'wait' },
    { key: 'research', label: 'Research', target: 'stages', state: state(['research', 'icp', 'intelligence']) },
    { key: 'companies', label: 'Companies', target: p.campaign_id ? 'steps' : 'stages', state: state(['companies']) },
    { key: 'people', label: 'People', target: p.campaign_id ? 'steps' : 'stages', state: state(['people']) },
    { key: 'fitment', label: 'Solution matching', target: 'stages', state: state(['fitment', 'assets']) },
    { key: 'emails', label: 'Emails and approval (you)', target: p.campaign_id ? 'steps' : 'stages', state: p.autopilot?.status === 'waiting_review' ? 'wait' : p.autopilot?.status === 'sent' ? 'done' : state(['emails']) },
    { key: 'send', label: 'Sending', target: p.campaign_id ? 'steps' : 'stages', state: p.autopilot?.status === 'sent' ? 'done' : state(['campaign']) },
    { key: 'analytics', label: 'Analytics', target: 'analytics', state: state(['tracking']) },
  ];
}

function stageState(s: any, queue: any[]) {
  const q = queue.find((j: any) => j.stage === s.key && (j.status === 'queued' || j.status === 'running'));
  if (s.status === 'in_progress' || q?.status === 'running') return { tone: 'info' as const, text: 'Running', icon: <Loader2 className="w-4 h-4 animate-spin text-[#530093]" /> };
  if (q?.status === 'queued') return { tone: 'muted' as const, text: q.attempts > 0 ? 'Retrying soon' : 'Queued', icon: <Clock className="w-4 h-4 text-slate-400" /> };
  if (s.status === 'completed') return { tone: 'ok' as const, text: 'Done', icon: <CheckCircle2 className="w-4 h-4 text-emerald-600" /> };
  if (s.status === 'requires_approval') return { tone: 'warn' as const, text: 'Needs your review', icon: <AlertTriangle className="w-4 h-4 text-amber-600" /> };
  if (s.status === 'failed') return { tone: 'bad' as const, text: 'Failed', icon: <XCircle className="w-4 h-4 text-red-600" /> };
  return { tone: 'muted' as const, text: 'Not started', icon: <span className="w-4 h-4 rounded-full border-2 border-slate-200 inline-block" /> };
}

// People named in the prompt: the campaign runs only on them (to add or remove people, use "Change this campaign with a prompt").
const NamedPeople = ({ people }: { people: any[] }) => (
  <div className="bg-white rounded-2xl border border-[#ECE4F3] p-3 text-xs space-y-1">
    <div className="font-semibold text-[#1C1726]">People you named ({people.length}). The campaign runs only on them; no company or people search.</div>
    <div className="overflow-x-auto max-h-60"><table className="w-full"><thead className="text-left text-slate-500"><tr><th className="py-1">Name</th><th>Email</th><th>Job title</th><th>Company</th><th>LinkedIn</th></tr></thead>
      <tbody>{people.map((p: any, i: number) => <tr key={i} className="border-t"><td className="py-1 font-semibold">{p.full_name}</td><td>{p.email || '—'}</td><td>{p.job_title || '—'}</td><td>{p.company || '—'}</td>
        <td>{p.linkedin_url ? <a href={p.linkedin_url} target="_blank" rel="noreferrer" className="text-[#530093] underline">profile</a> : 'looked up after launch'}</td></tr>)}</tbody></table></div>
  </div>);

export function AbmManagerView({ onNavigate }: { onNavigate?: (view: string) => void } = {}) {
  const [plans, setPlans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [prompt, setPrompt] = useState('');
  const [thinking, setThinking] = useState(false);
  const [plan, setPlan] = useState<any>(null);          // draft being reviewed
  const [edit, setEdit] = useState<Record<string, any>>({});
  const [openId, setOpenId] = useState<string | null>(null);
  const [approver, setApprover] = useState(() => { try { return localStorage.getItem('abm_approver') || ''; } catch { return ''; } });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  // Change with a prompt
  const [change, setChange] = useState(''); const [changing, setChanging] = useState(false); const [changed, setChanged] = useState<any>(null); const [rewrite, setRewrite] = useState('');

  const refresh = () => apiClient<any>('/api/abm-manager/plans').then(d => setPlans(d.plans || [])).catch(e => setMsg({ ok: false, text: e.message })).finally(() => setLoading(false));
  useEffect(() => { refresh(); }, []);
  // Which AI reads the prompt (picked in Settings → Integrations → All tools → AI model choice).
  const [ai, setAi] = useState<{ using: string | null; model: string | null } | null>(null);
  useEffect(() => { apiClient<any>('/api/abm-manager/ai').then(setAi).catch(() => {}); }, []);
  const visible = useMemo(() => plans.filter(p => p.status !== 'cancelled'), [plans]);
  const open = useMemo(() => visible.find(p => p.id === openId) || null, [visible, openId]);
  const processRef = useRef<HTMLDivElement>(null);
  // The campaign window can be closed (just its title row stays); remembered in this browser.
  const [collapsed, setCollapsedState] = useState(() => { try { return localStorage.getItem('abm_process_collapsed') === '1'; } catch { return false; } });
  const setCollapsed = (v: boolean) => { setCollapsedState(v); try { localStorage.setItem('abm_process_collapsed', v ? '1' : '0'); } catch {} };
  const showProcess = () => { try { if (localStorage.getItem('abm_process_collapsed') === '1') { localStorage.setItem('abm_process_collapsed', '0'); setCollapsedState(false); } } catch {} setTimeout(() => processRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); };
  // Show the newest campaign's process by default, so the page always has something under the list.
  useEffect(() => { if (!openId && visible.length) setOpenId(visible[0].id); }, [visible, openId]);
  useEffect(() => {
    if (!open?.workflow || open.workflow.cancelled) return;
    const t = setInterval(refresh, 4000); return () => clearInterval(t);
  }, [open?.id, open?.workflow?.cancelled]);

  const ask = async () => {
    if (!prompt.trim()) return;
    setThinking(true); setMsg(null); setPlan(null);
    try {
      const d = await apiClient<any>('/api/abm-manager/plan', { method: 'POST', body: JSON.stringify({ prompt }) });
      setOpenId(d.plan.id); setEdit({}); setPrompt('');
      // Fully automatic: the plan is launched straight away and runs by itself up to the email review.
      // The plan stays editable below; steps that have not run yet use the new values.
      try { await apiClient<any>(`/api/abm-manager/plans/${d.plan.id}/launch`, { method: 'POST', body: JSON.stringify({ approver: approver.trim() || 'AI ABM Manager' }) }); setPlan(null);
        setMsg({ ok: true, text: 'Plan made and campaign started. It runs by itself; you only review the emails when they are written.' }); }
      catch (e: any) { setPlan(d.plan); setMsg({ ok: false, text: `Plan made, but it could not start: ${e.message}. Fix the plan below and press Launch.` }); }
      await refresh(); showProcess();
    }
    catch (e: any) { setMsg({ ok: false, text: e.message }); }
    setThinking(false);
  };
  const valueOf = (k: string) => (k in edit ? edit[k] : plan?.[k]);
  const saveEdits = async () => {
    if (!Object.keys(edit).length) return plan;
    const body: any = {};
    for (const [k, v] of Object.entries(edit)) body[k] = FIELD_LABELS.find(f => f[0] === k)?.[2] === 'list' ? String(v).split(',').map(x => x.trim()).filter(Boolean) : v;
    const d = await apiClient<any>(`/api/abm-manager/plans/${plan.id}`, { method: 'PATCH', body: JSON.stringify(body) });
    setPlan(d.plan); setEdit({}); return d.plan;
  };
  const launch = async () => {
    setBusy(true); setMsg(null);
    try {
      try { localStorage.setItem('abm_approver', approver); } catch {}
      const p = await saveEdits();
      await apiClient<any>(`/api/abm-manager/plans/${p.id}/launch`, { method: 'POST', body: JSON.stringify({ approver }) });
      setPlan(null); await refresh(); setOpenId(p.id);
      setMsg({ ok: true, text: 'Launched. Each step runs in the background; review steps wait for you.' });
    } catch (e: any) { setMsg({ ok: false, text: e.message }); }
    setBusy(false);
  };
  const editPlan = (p: any) => { setChanged(null); setOpenId(p.id); setPlan(p); setEdit({}); setMsg(null); showProcess(); };
  // Clicking a campaign shows its whole process below the list (a draft opens straight into plan review).
  const select = (p: any) => { if (openId !== p.id) setChanged(null); if (p.status === 'draft') return editPlan(p); if (plan?.id !== p.id) setPlan(null); setOpenId(p.id); setMsg(null); showProcess(); };
  const removePlan = async (p: any) => {
    const launched = p.status === 'launched';
    if (!window.confirm(launched
      ? `Delete the campaign "${p.campaign_name}"?\n\nIt stops now and leaves this list. Companies, people, emails and anything already sent stay saved in the database.`
      : `Delete the draft plan "${p.campaign_name}"?`)) return;
    try { await apiClient(`/api/abm-manager/plans/${p.id}${launched ? '?confirm=true' : ''}`, { method: 'DELETE' }); if (plan?.id === p.id) setPlan(null); if (openId === p.id) setOpenId(null); await refresh(); setMsg({ ok: true, text: `"${p.campaign_name}" deleted.` }); }
    catch (e: any) { setMsg({ ok: false, text: e.message }); }
  };
  const saveOnly = async () => {
    setBusy(true); setMsg(null);
    try { await saveEdits(); await refresh(); setPlan(null); setMsg({ ok: true, text: 'Plan saved. Steps that have not run yet will use the new values.' }); } catch (e: any) { setMsg({ ok: false, text: e.message }); }
    setBusy(false);
  };
  const control = async (action: 'pause' | 'resume' | 'cancel') => {
    if (!open?.workflow) return;
    setBusy(true); setMsg(null);
    try { await apiClient<any>(`/api/workflows/${open.workflow.id}/${action}`, { method: 'POST' }); await refresh(); setMsg({ ok: true, text: action === 'pause' ? 'Paused. The step that is running now will finish; nothing new starts.' : action === 'resume' ? 'Resumed.' : 'Campaign cancelled. Its history is kept.' }); }
    catch (e: any) { setMsg({ ok: false, text: e.message }); }
    setBusy(false);
  };
  const applyChange = async () => {
    if (!open || !change.trim()) return;
    setChanging(true); setChanged(null); setMsg(null);
    try { const r = await apiClient<any>(`/api/abm-manager/plans/${open.id}/change`, { method: 'POST', body: JSON.stringify({ instruction: change }) }); setChanged(r); setChange(''); await refresh(); }
    catch (e: any) { setMsg({ ok: false, text: e.message }); }
    setChanging(false);
  };
  const rewriteUnsent = async () => {
    const ids: string[] = changed?.unsent_ids || []; if (!ids.length) return;
    const prods: string[] = changed?.plan?.preferred_products || [];
    const productChanged = (changed?.applied || []).some((a: string) => a.startsWith('preferred products'));
    let ok = 0; const bad: string[] = [];
    for (const id of ids) {
      setRewrite(`Rewriting ${ok + bad.length + 1} of ${ids.length}…`);
      try { await apiClient(`/api/li-emails/${encodeURIComponent(id)}/write`, { method: 'POST', body: JSON.stringify({ keep_options: true, ...(productChanged && prods.length ? { product: prods.join(',') } : {}) }) }); ok++; }
      catch (e: any) { bad.push(e.message); }
    }
    setRewrite(''); setChanged({ ...changed, rewrite_suggested: false });
    setMsg({ ok: !bad.length, text: `${ok} email(s) rewritten with the change.${bad.length ? ` ${bad.length} failed: ${bad[0]}` : ''} Read the brief in step 7.` });
  };
  const retry = async (stage: string) => {
    if (!open?.workflow) return;
    try { await apiClient<any>(`/api/workflows/${open.workflow.id}/stages/${stage}/retry`, { method: 'POST', body: '{}' }); await refresh(); } catch (e: any) { setMsg({ ok: false, text: e.message }); }
  };

  const status = (p: any) => {
    if (p.status === 'draft') return <Pill tone="muted">Draft plan</Pill>;
    if (p.status === 'cancelled') return <Pill tone="muted">Discarded</Pill>;
    const w = p.workflow; if (!w) return <Pill tone="muted">Launched</Pill>;
    if (w.cancelled) return <Pill tone="muted">Cancelled</Pill>;
    if (w.paused) return <Pill tone="warn">Paused</Pill>;
    if (w.stages.some((s: any) => s.status === 'failed')) return <Pill tone="bad">Needs attention</Pill>;
    if (w.stages.some((s: any) => s.status === 'requires_approval')) return <Pill tone="warn">Waiting for your review</Pill>;
    return <Pill tone="info">Running</Pill>;
  };

  // ------------------------------------------------------------- home: prompt + plans
  return (
    <div className="max-w-5xl mx-auto space-y-5 pb-16">
      <div className="bg-gradient-to-br from-[#530093] to-[#A21094] rounded-2xl p-6 text-white">
        <div className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="w-4 h-4" />AI ABM Manager
          {ai && <span className="text-[10px] font-normal opacity-80 border border-current/30 rounded px-1.5 py-0.5" title="Change it in Settings → Integrations → All tools → AI model choice">
            {ai.using ? `AI: ${ai.using}${ai.model ? ` · ${ai.model}` : ''}` : 'No AI connected: add a key in Settings → Integrations'}</span>}
        </div>
        <p className="text-sm text-white/85 mt-1">Describe the campaign in your own words. I make the plan and run everything by myself: research, companies, people, solution matching and writing the emails. Your only job is to review the emails and press Approve; then I run the rule check, send them from your Outlook and track opens, clicks and replies here.</p>
      </div>

      <div className="bg-white rounded-2xl border border-[#ECE4F3] p-3 space-y-2">
        <textarea value={prompt} onChange={e => setPrompt(e.target.value)} rows={3} disabled={thinking}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && prompt.trim()) { e.preventDefault(); ask(); } }}
          placeholder="e.g. Target 30 payment gateways in India and the UAE for merchant onboarding risk. 3 contacts per company, two follow-ups over 2 weeks."
          className="w-full text-sm border-0 focus:ring-0 resize-none p-2" />
        <div className="flex items-center justify-between gap-2">
          <button onClick={() => setPrompt(EXAMPLE)} className="text-[11px] text-[#530093] underline">Use an example</button>
          <button onClick={ask} disabled={!prompt.trim() || thinking} className="bg-[#530093] text-white rounded-lg px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50">
            {thinking ? <><Loader2 className="w-3.5 h-3.5 animate-spin" />Reading your request…</> : <><Send className="w-3.5 h-3.5" />Make a plan</>}
          </button>
        </div>
      </div>

      {msg && !open && <div className={`text-xs rounded-lg p-2 border ${msg.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'}`}>{msg.text}</div>}

      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-[#1C1726]">AI campaigns</h3>
        {loading && <div className="text-xs text-[#5E5870] inline-flex items-center gap-1"><Loader2 className="w-3.5 h-3.5 animate-spin" />Loading…</div>}
        {!loading && !visible.length && <div className="text-xs text-[#5E5870] bg-white border border-dashed border-[#ECE4F3] rounded-xl p-6 text-center">No AI campaigns yet. Describe one above to start.</div>}
        {visible.map(p => {
          const done = p.workflow?.stages?.filter((s: any) => s.status === 'completed').length || 0; const total = p.workflow?.stages?.length || 10;
          const on = open?.id === p.id;
          return (
            <div key={p.id} role="button" tabIndex={0} onClick={() => select(p)} onKeyDown={e => { if (e.key === 'Enter') select(p); }} className={`w-full text-left bg-white border rounded-xl p-4 transition-colors cursor-pointer ${on ? 'border-[#530093] ring-2 ring-[#530093]/20' : 'border-[#ECE4F3] hover:border-[#530093]/40'}`}>
              <div className="flex items-center justify-between gap-3"><span className="text-sm font-semibold text-[#1C1726] truncate">{p.campaign_name}</span>
                <div className="flex items-center gap-2 shrink-0">{on && <Pill tone="info">Shown below</Pill>}{status(p)}
                  <button onClick={e => { e.stopPropagation(); editPlan(p); }} className="text-xs font-semibold border border-[#ECE4F3] rounded-lg px-2.5 py-1 inline-flex items-center gap-1 text-[#530093] hover:bg-[#FAF8FC]"><Pencil className="w-3.5 h-3.5" />Edit</button>
                  <button onClick={e => { e.stopPropagation(); removePlan(p); }} className="text-xs font-semibold border border-red-200 rounded-lg px-2.5 py-1 inline-flex items-center gap-1 text-red-700 hover:bg-red-50"><Trash2 className="w-3.5 h-3.5" />Delete</button>
                </div></div>
              <div className="text-xs text-[#5E5870] mt-1 truncate">{[p.geographies?.join(', '), p.industries?.join(', '), p.company_count && `${p.company_count} companies`].filter(Boolean).join(' · ')}</div>
              {p.workflow && <div className="mt-2 h-1.5 bg-[#FAF8FC] rounded-full overflow-hidden"><div className="h-full bg-[#530093] transition-all" style={{ width: `${Math.round((done / total) * 100)}%` }} /></div>}
            </div>);
        })}
      </div>

      {open && (() => {
        const w = open.workflow;
        const phases = processPhases(open, plan?.id === open.id);
        return (
          <div ref={processRef} className="scroll-mt-4 bg-[#FBF9FD] rounded-2xl border-2 border-[#530093]/20 p-4 space-y-4">
            <div className="flex flex-wrap items-center gap-3 justify-between">
              <div className="flex items-start gap-2"><button onClick={() => setCollapsed(!collapsed)} title={collapsed ? 'Open the campaign window' : 'Close the campaign window'} aria-expanded={!collapsed}
                className="mt-1 shrink-0 w-7 h-7 rounded-lg border border-[#530093]/30 bg-white text-[#530093] inline-flex items-center justify-center hover:bg-[#F1E8F8]">
                <ChevronDown className={`w-4 h-4 transition-transform ${collapsed ? '-rotate-90' : ''}`} /></button>
              <div><div className="text-[11px] font-semibold text-[#530093] uppercase tracking-wide">Whole campaign in one window{collapsed && <span className="normal-case font-normal text-[#5E5870]"> · closed, press the arrow to open</span>}</div>
                <h2 className="text-lg font-semibold text-[#1C1726]">{open.campaign_name}</h2>
                <p className="text-xs text-[#5E5870]">{open.status === 'launched' ? <>Launched by {open.launched_by} · {open.launched_at && new Date(open.launched_at).toLocaleString()}</> : 'Draft plan. Check it below and launch when it looks right.'}</p></div></div>
              <div className="flex flex-wrap items-center gap-2">{status(open)}
                {plan?.id !== open.id && <button onClick={() => editPlan(open)} className="text-xs font-semibold border rounded-lg px-3 py-1.5 inline-flex items-center gap-1 text-[#530093] border-[#530093]/30 bg-white"><Pencil className="w-3.5 h-3.5" />Edit plan</button>}
                <button onClick={() => removePlan(open)} className="text-xs font-semibold border rounded-lg px-3 py-1.5 inline-flex items-center gap-1 text-red-700 border-red-200 bg-white"><Trash2 className="w-3.5 h-3.5" />Delete</button>
                {w && !w.cancelled && (w.paused
                  ? <button disabled={busy} onClick={() => control('resume')} className="text-xs font-semibold border rounded-lg px-3 py-1.5 inline-flex items-center gap-1 text-[#530093] border-[#530093]/30 bg-white"><Play className="w-3.5 h-3.5" />Resume</button>
                  : <button disabled={busy} onClick={() => control('pause')} className="text-xs font-semibold border rounded-lg px-3 py-1.5 inline-flex items-center gap-1 bg-white"><Pause className="w-3.5 h-3.5" />Pause</button>)}
                {w && !w.cancelled && <button disabled={busy} onClick={() => { if (window.confirm('Cancel this campaign? Nothing more will run. Its history stays.')) control('cancel'); }} className="text-xs font-semibold border rounded-lg px-3 py-1.5 inline-flex items-center gap-1 text-red-700 border-red-200 bg-white"><XCircle className="w-3.5 h-3.5" />Cancel</button>}
              </div>
            </div>

            {!collapsed && <>
            {/* The whole process at a glance. Each step jumps to its part of this window. */}
            <ol className="flex flex-wrap gap-1.5">{phases.map((ph, i) => (
              <li key={ph.key}><button onClick={() => document.getElementById(`abm-ph-${ph.target}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                className={`text-[11px] font-semibold rounded-full px-2.5 py-1 inline-flex items-center gap-1 border ${ph.state === 'done' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : ph.state === 'now' ? 'bg-[#530093] text-white border-[#530093]' : ph.state === 'wait' ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-white text-slate-500 border-[#ECE4F3]'}`}>
                {ph.state === 'done' ? <CheckCircle2 className="w-3 h-3" /> : <span>{i + 1}.</span>}{ph.label}</button></li>))}</ol>

            {open.status === 'launched' && (() => { const a = open.autopilot || {}; const paused = w?.paused || w?.cancelled;
              const tone = paused ? 'border-slate-200 bg-white text-slate-700' : a.status === 'waiting_review' ? 'border-amber-300 bg-amber-50 text-amber-900' : a.status === 'needs_attention' ? 'border-red-200 bg-red-50 text-red-800' : a.status === 'sent' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-[#530093]/20 bg-white text-[#3D3850]';
              return <div className={`rounded-xl border p-3 text-xs flex flex-wrap items-center gap-2 justify-between ${tone}`}>
                <div className="flex items-center gap-2">{!paused && (!a.status || a.status === 'running') && <Loader2 className="w-4 h-4 animate-spin text-[#530093]" />}
                  <span><b>{paused ? (w?.cancelled ? 'Cancelled.' : 'Paused.') : a.status === 'waiting_review' ? 'Your turn: read the email brief.' : a.status === 'needs_attention' ? 'Stopped:' : a.status === 'sent' ? 'Done.' : 'Running by itself:'}</b>{' '}
                    {paused ? 'Nothing runs until you press Resume.' : a.status === 'needs_attention' ? (a.error || a.step) : a.step || 'Starting…'}
                    {a.status === 'running' && a.error && <span className="block text-amber-700">{a.error}</span>}
                    {a.status === 'waiting_review' && <span className="block">Step 7 has a short brief of the emails. Press OK there and the rule check runs; if everything is OK the emails are sent from Outlook.</span>}</span></div>
                {a.status === 'waiting_review' && <button onClick={() => document.getElementById('abm-email-review')?.scrollIntoView({ behavior: 'smooth', block: 'start' })} className="bg-amber-600 text-white rounded-lg px-3 py-1.5 font-semibold">Read the brief</button>}
                {a.status === 'needs_attention' && <button onClick={async () => { try { await apiClient(`/api/abm-manager/plans/${open.id}/autopilot/retry`, { method: 'POST', body: '{}' }); await refresh(); } catch (e: any) { setMsg({ ok: false, text: e.message }); } }} className="bg-[#530093] text-white rounded-lg px-3 py-1.5 font-semibold inline-flex items-center gap-1"><RotateCcw className="w-3.5 h-3.5" />Try again</button>}
              </div>; })()}

            {msg && <div className={`text-xs rounded-lg p-2 border ${msg.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'}`}>{msg.text}</div>}

            {/* Change anything in this campaign by typing it. Only what you ask for changes. */}
            <div className="bg-white rounded-2xl border border-[#ECE4F3] p-3 space-y-2">
              <div className="text-xs font-semibold text-[#1C1726] flex items-center gap-1.5"><Sparkles className="w-3.5 h-3.5 text-[#530093]" />Change this campaign with a prompt</div>
              <div className="flex gap-2">
                <input value={change} onChange={e => setChange(e.target.value)} disabled={changing} onKeyDown={e => { if (e.key === 'Enter' && change.trim()) applyChange(); }}
                  placeholder='e.g. "Change the button to Book a free audit" · "Make the emails more formal and mention RBI rules" · "Add Saudi Arabia" · "Pitch Mule Account Detection"'
                  className="flex-1 text-xs border border-[#ECE4F3] rounded-lg px-2 py-1.5" />
                <button onClick={applyChange} disabled={changing || !change.trim()} className="bg-[#530093] text-white rounded-lg px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50">
                  {changing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}Apply</button>
              </div>
              {changed && <div className="text-xs rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-900 p-2 space-y-1">
                <div><b>{changed.applied?.length ? 'Changed:' : 'Nothing was changed.'}</b> {changed.summary}</div>
                {changed.applied?.length > 0 && <ul className="list-disc ml-4">{changed.applied.map((a: string, i: number) => <li key={i}>{a}</li>)}</ul>}
                {changed.emails_updated > 0 && <div>{changed.emails_updated} unsent email(s) already have the new button.</div>}
                {changed.not_done?.length > 0 && <div className="text-amber-800">Not changed: {changed.not_done.join(' ')}</div>}
                {changed.rewrite_suggested && <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span>{changed.unsent_emails} email(s) not sent yet were written before this change.</span>
                  <button onClick={rewriteUnsent} disabled={!!rewrite} className="bg-[#530093] text-white rounded-lg px-3 py-1 font-semibold inline-flex items-center gap-1 disabled:opacity-50">{rewrite ? <><Loader2 className="w-3.5 h-3.5 animate-spin" />{rewrite}</> : 'Rewrite them now'}</button></div>}
              </div>}
              {open.changes?.length > 0 && <details className="text-[11px] text-[#5E5870]"><summary className="cursor-pointer">Earlier changes ({open.changes.length})</summary>
                <ul className="mt-1 space-y-1">{[...open.changes].reverse().map((c: any, i: number) => <li key={i}><b>{new Date(c.at).toLocaleString()}</b>{c.by ? ` · ${c.by}` : ''}: "{c.instruction}" → {c.applied?.join('; ') || 'nothing changed'}</li>)}</ul></details>}
            </div>

            <div id="abm-ph-plan" className="scroll-mt-4 space-y-2">
              <h3 className="text-sm font-semibold text-[#1C1726]">Plan and plan review</h3>
      {plan && plan.id === open.id && (
        <div className="bg-white rounded-2xl border-2 border-[#530093]/30 p-5 space-y-4">
          <div><h3 className="text-sm font-semibold text-[#1C1726]">{plan.status === 'launched' ? `Edit "${plan.campaign_name}"` : "Here's the plan I read from your request"}</h3>
            <p className="text-xs text-[#5E5870]">Check it and change anything that's wrong. Fields marked <Pill tone="muted">default</Pill> were not in your request.</p></div>
          <div className="grid sm:grid-cols-2 gap-3">
            {FIELD_LABELS.map(([k, label, type]) => {
              const v = valueOf(k); const isDefault = plan.defaulted?.includes(k) && !(k in edit);
              return (
                <label key={k} className="text-xs space-y-1 block">
                  <span className="font-semibold text-[#1C1726] flex items-center gap-2">{labelOf(k, label, plan)}{isDefault && <Pill tone="muted">default</Pill>}</span>
                  {type === 'mode'
                    ? <select value={v || 'review'} onChange={e => setEdit({ ...edit, [k]: e.target.value })} className="w-full border border-[#ECE4F3] rounded-lg px-2 py-1.5">
                        <option value="review">Review and approve before sending</option><option value="autonomous">Autonomous within approved rules (not switched on yet)</option></select>
                    : <input type={type === 'number' ? 'number' : 'text'} min={k === 'company_count' && !plan.named_people?.length && !plan.named_companies?.length ? 50 : 0} max={k === 'company_count' && !plan.named_people?.length && !plan.named_companies?.length ? 2000 : undefined}
                        value={type === 'list' ? (Array.isArray(v) ? v.join(', ') : v ?? '') : v ?? ''}
                        placeholder={type === 'list' ? 'Comma separated' : 'Not stated'}
                        onChange={e => setEdit({ ...edit, [k]: type === 'number' ? (e.target.value === '' ? null : Number(e.target.value)) : e.target.value })}
                        className="w-full border border-[#ECE4F3] rounded-lg px-2 py-1.5" />}
                </label>);
            })}
          </div>
          {plan.named_people?.length > 0 && <NamedPeople people={plan.named_people} />}
          {plan.notes?.length > 0 && <ul className="text-xs text-amber-700 list-disc ml-4">{plan.notes.map((n: string, i: number) => <li key={i}>{n}</li>)}</ul>}
          {plan.status === 'launched' ? <div className="flex flex-wrap items-center gap-2 border-t pt-3">
            <button onClick={saveOnly} disabled={busy || !Object.keys(edit).length} className="bg-[#530093] text-white rounded-lg px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50">{busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}Save changes</button>
            <button onClick={() => { setPlan(null); setEdit({}); }} className="text-xs text-[#5E5870] underline">Close</button>
            <span className="text-[11px] text-[#5E5870]">Steps already done are not re-run.</span>
          </div> : <div className="flex flex-wrap items-center gap-2 border-t pt-3">
            <button onClick={saveOnly} disabled={busy || !Object.keys(edit).length} className="border border-[#530093]/40 text-[#530093] rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-40">Save draft</button>
            <input value={approver} onChange={e => setApprover(e.target.value)} placeholder="Your name (approver)" className="text-xs border rounded-lg px-2 py-1.5 w-48" />
            <button onClick={launch} disabled={busy || !approver.trim()} className="bg-[#530093] text-white rounded-lg px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50">{busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}Launch campaign</button>
            <button onClick={() => removePlan(plan)} className="text-xs text-red-700 underline">Delete plan</button>
          </div>}
        </div>
      )}

              {plan?.id !== open.id && <div className="bg-white rounded-2xl border border-[#ECE4F3] p-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-2">
                {FIELD_LABELS.map(([k, label, type]) => { const v = open[k]; const shown = type === 'mode' ? (v === 'autonomous' ? 'Autonomous' : 'Review before sending') : Array.isArray(v) ? v.join(', ') : v;
                  return <div key={k} className="text-xs"><div className="text-[11px] text-[#5E5870]">{labelOf(k, label, open)}</div><div className="font-semibold text-[#1C1726] truncate" title={String(shown ?? '')}>{shown === '' || shown == null ? '—' : String(shown)}</div></div>; })}
                {open.notes?.length > 0 && <ul className="sm:col-span-2 lg:col-span-3 text-xs text-amber-700 list-disc ml-4">{open.notes.map((n: string, i: number) => <li key={i}>{n}</li>)}</ul>}
              </div>}
              {open.named_people?.length > 0 && <NamedPeople people={open.named_people} />}
            </div>

            {w && !open.named_people?.length && !open.named_companies?.length && <div id="abm-ph-stages" className="scroll-mt-4 space-y-2">
              <h3 className="text-sm font-semibold text-[#1C1726]">Research, companies, people, solution matching and emails (running in the background)</h3>
              <ol className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2">{w.stages.map((s: any, i: number) => { const st = stageState(s, w.queue || []); return (
                <li key={s.key} className="rounded-xl border border-[#ECE4F3] p-3 bg-white space-y-1">
                  <div className="flex items-center gap-2">{st.icon}<span className="text-xs font-semibold text-[#1C1726]">{i + 1}. {STAGE_LABELS[s.key] || s.key}</span></div>
                  <div className="flex items-center gap-2"><Pill tone={st.tone}>{st.text}</Pill>{s.status === 'failed' && !w.cancelled && <button onClick={() => retry(s.key)} className="text-[11px] text-[#530093] inline-flex items-center gap-0.5"><RotateCcw className="w-3 h-3" />Try again</button>}</div>
                  {s.error && <p className="text-[11px] text-red-700 line-clamp-3">{s.error}</p>}
                  {!s.error && s.notes?.[0] && s.status === 'pending' && <p className="text-[11px] text-amber-700 line-clamp-3">{s.notes[0]}</p>}
                </li>); })}</ol>
            </div>}

            {open.campaign_id && <div id="abm-ph-steps" className="scroll-mt-4"><CampaignFlowSteps key={open.id} planId={open.id} onNavigate={onNavigate} /></div>}

            {w && !open.named_people?.length && !open.named_companies?.length && <div id="abm-ph-review" className="scroll-mt-4"><h3 className="text-sm font-semibold text-[#1C1726] mb-2">Research details and review steps</h3><AbmWorkflowPanel key={w.id} initialId={w.id} hideStart /></div>}

            <div id="abm-ph-analytics" className="scroll-mt-4 space-y-2">
              <h3 className="text-sm font-semibold text-[#1C1726]">Analytics for this campaign</h3>
              {open.campaign_id ? <EmailAnalyticsView key={open.campaign_id} campaignId={open.campaign_id} embedded />
                : <div className="text-xs text-[#5E5870] bg-white border border-dashed border-[#ECE4F3] rounded-xl p-6 text-center">Emails sent, opens, clicks and replies show here once the campaign is launched and emails go out.</div>}
            </div>
            </>}
          </div>);
      })()}
    </div>
  );
}
