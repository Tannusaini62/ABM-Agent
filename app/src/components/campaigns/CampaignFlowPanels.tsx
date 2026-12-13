// Connected campaign panels used inside the EXISTING pages (ICP Builder, Target Accounts,
// Company Research, People Research). Every action reads/writes the same records keyed by
// campaign_id → icp_<campaign> → acc_<apollo id> → rr_<account> → person → email drafts.
import React, { useEffect, useState } from 'react';
import { Loader2, AlertCircle, CheckCircle2, ExternalLink, Search, Sparkles, Users, Mail, ShieldCheck } from 'lucide-react';
import { apiClient } from '../../services/apiClient';

const KEY = 'abm_active_campaign';
export function useActiveCampaign() {
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [id, setIdState] = useState<string>(() => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } });
  const setId = (v: string) => { setIdState(v); try { localStorage.setItem(KEY, v); } catch {} };
  const reload = () => apiClient<any[]>('/api/campaigns').then(c => { setCampaigns(Array.isArray(c) ? c : []); if (!id && c?.[0]) setId(c[0].id); }).catch(() => {});
  useEffect(() => { reload(); }, []);
  return { campaigns, id, setId, campaign: campaigns.find(c => c.id === id), reload };
}

// Campaign header: the chosen campaign's name up front, with a small switcher. Everything below is that campaign's list.
const geo = (c: any) => Array.isArray(c?.target_geography) ? c.target_geography.join(', ') : (c?.target_geography || '');
export const CampaignPicker = ({ ac, hint }: { ac: ReturnType<typeof useActiveCampaign>; hint?: string }) => {
  const c = ac.campaign;
  return (
    <div className="rounded-2xl bg-gradient-to-r from-[#530093] to-[#8A1BB0] text-white p-4 space-y-3 shadow-sm">
      <label className="flex flex-wrap items-center gap-2 text-xs font-semibold">Select campaign
        <select value={ac.id} onChange={e => ac.setId(e.target.value)} className="text-sm text-[#1C1726] bg-white rounded-lg px-3 py-2 min-w-[280px] max-w-full font-normal">
          {!ac.id && <option value="">{ac.campaigns.length ? 'Choose a campaign…' : 'No campaigns yet'}</option>}
          {ac.campaigns.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select></label>
      {c && <div>
        <div className="text-lg font-semibold leading-tight truncate">{c.name}</div>
        <div className="text-[11px] text-white/80 truncate">{[geo(c), Array.isArray(c.target_industries) ? c.target_industries.join(', ') : '', hint].filter(Boolean).join(' · ')}</div>
      </div>}
    </div>);
};
const Stat = ({ n, label }: { n: any; label: string }) => (
  <div className="bg-white border border-[#ECE4F3] rounded-xl px-4 py-3 min-w-[120px]"><div className="text-xl font-semibold text-[#1C1726]">{n}</div><div className="text-[11px] text-[#5E5870]">{label}</div></div>);
const Avatar = ({ name, color = 'bg-[#F1E8F8] text-[#530093]' }: { name?: string; color?: string }) => (
  <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-sm font-bold shrink-0 ${color}`}>{String(name || '?').trim().slice(0, 1).toUpperCase()}</div>);
const Empty = ({ children }: { children: React.ReactNode }) => <div className="text-xs bg-white border border-dashed border-[#ECE4F3] rounded-2xl p-8 text-center text-[#5E5870]">{children}</div>;

export const Msg = ({ m }: { m: { ok: boolean; text: string } | null }) => m ? (
  <div className={`text-xs rounded-lg p-2 border flex gap-2 ${m.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'}`}>
    {m.ok ? <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" /> : <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />}{m.text}</div>) : null;
const Btn = (p: React.ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean }) => { const { busy, className, children, ...rest } = p; return (
  <button {...rest} disabled={rest.disabled || busy} className={`text-xs font-semibold rounded-lg px-3 py-1.5 inline-flex items-center gap-1 disabled:opacity-40 ${className || 'bg-[#530093] text-white'}`}>{busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}{children}</button>); };
const L = ({ href, children }: any) => href ? <a href={href} target="_blank" rel="noreferrer" className="text-sky-700 hover:underline inline-flex items-center gap-0.5">{children}<ExternalLink className="w-3 h-3" /></a> : <>{children}</>;
const DEC: Record<string, string> = { SELECTED: 'bg-emerald-100 text-emerald-800', TARGET: 'bg-emerald-100 text-emerald-800', REVIEW: 'bg-amber-100 text-amber-800', 'DO NOT TARGET': 'bg-red-100 text-red-700', REJECTED: 'bg-red-100 text-red-700', UNREVIEWED: 'bg-slate-100 text-slate-600', 'NOT SELECTED': 'bg-slate-100 text-slate-500' };
const Badge = ({ v }: { v?: string }) => v ? <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${DEC[v] || 'bg-slate-100'}`}>{v}</span> : null;
const isChosen = (a: any) => ['SELECTED', 'TARGET', 'REVIEW'].includes(a.selection_status);
function useRunner() {
  const [busy, setBusy] = useState(''); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = async (key: string, fn: () => Promise<any>, ok?: string) => { setBusy(key); setMsg(null); try { const r = await fn(); if (ok) setMsg({ ok: true, text: ok }); return r; } catch (e: any) { setMsg({ ok: false, text: e.message }); } finally { setBusy(''); } };
  return { busy, msg, setMsg, run };
}
const csv = (v: any) => Array.isArray(v) ? v.join(', ') : (v || '');
const arr = (v: string) => v.split(',').map(x => x.trim()).filter(Boolean);

// ------------------------------------------------------------------ ICP BUILDER
export function IcpPanel({ onNavigate }: { onNavigate?: (v: any) => void }) {
  const ac = useActiveCampaign(); const { busy, msg, setMsg, run } = useRunner();
  const [icp, setIcp] = useState<any>(null); const [form, setForm] = useState<Record<string, string>>({});
  const [segments, setSegments] = useState<any[]>([]); const [research, setResearch] = useState<any>(null);
  const [approver, setApprover] = useState(() => { try { return localStorage.getItem('abm_approver') || ''; } catch { return ''; } });
  const [newCamp, setNewCamp] = useState({ name: '', description: '', target_geography: 'India', industry: '', status: 'ACTIVE' });
  const FIELDS: [string, string][] = [['industries', 'Industries'], ['geographies', 'Geographies'], ['headcount_ranges', 'Company size (employee ranges, e.g. 201,5000)'], ['revenue_ranges', 'Revenue range (if known)'], ['business_models', 'Business models'], ['products_services', 'Products & services'], ['technology_signals', 'Technologies'], ['job_titles', 'Target job titles'], ['seniority_levels', 'Seniority (c_suite, vp, head, director)'], ['departments', 'Departments'], ['business_challenges', 'Business challenges'], ['keywords', 'Apollo keywords']];
  const load = async () => {
    if (!ac.id) { setIcp(null); return; }
    try { const d: any = await apiClient(`/api/campaigns/${ac.id}/icp`); setIcp(d); setSegments(d?.segments || []);
      setForm(Object.fromEntries(FIELDS.map(([k]) => [k, csv(Array.isArray(d?.[k]) ? d[k].map((x: any) => typeof x === 'object' ? x.challenge || JSON.stringify(x) : x) : d?.[k])]))); }
    catch { setIcp(null); setForm({}); setSegments([]); }
  };
  useEffect(() => { load(); }, [ac.id]);

  const createCampaign = () => run('camp', async () => {
    if (!newCamp.name.trim()) throw new Error('Campaign name is required');
    const c: any = await apiClient('/api/campaigns', { method: 'POST', body: JSON.stringify({ name: newCamp.name, description: newCamp.description || newCamp.name, objective: 'abm', target_geography: newCamp.target_geography, target_industries: newCamp.industry ? [newCamp.industry] : [], status: newCamp.status }) });
    await ac.reload(); ac.setId(c.id || c.campaign?.id); setNewCamp({ ...newCamp, name: '', description: '' });
  }, 'Campaign created.');
  const recommend = () => run('rec', async () => {
    const d: any = await apiClient(`/api/campaigns/${ac.id}/icp/recommend`, { method: 'POST', body: JSON.stringify({}) });
    const i = d.icp; setResearch(d.research); setSegments(i.segments || []);
    setForm({ industries: csv(i.industries), geographies: csv(i.geographies), headcount_ranges: csv(i.employee_ranges), revenue_ranges: csv(i.revenue_range ? [i.revenue_range] : []), business_models: csv(i.business_models), products_services: csv(i.products_services), technology_signals: csv(i.technology), job_titles: csv(i.job_titles), seniority_levels: csv(i.seniorities), departments: csv(i.departments), business_challenges: csv((i.business_challenges || []).map((c: any) => c.challenge || c)), keywords: csv(i.keywords) });
  }, 'AI recommendation ready from sourced research — review, edit and save.');
  const save = () => run('save', async () => {
    const body: any = Object.fromEntries(FIELDS.map(([k]) => [k, arr(form[k] || '')])); body.segments = segments; body.source = research ? 'ai_research' : 'manual';
    await apiClient(`/api/campaigns/${ac.id}/icp`, { method: 'POST', body: JSON.stringify(body) });
    await load();
  }, 'ICP saved (draft). Approve it to discover companies.');
  const approve = () => run('approve', async () => {
    if (!approver.trim()) throw new Error('Enter your name as approver'); try { localStorage.setItem('abm_approver', approver); } catch {}
    await apiClient(`/api/campaigns/${ac.id}/icp/approve`, { method: 'POST', body: JSON.stringify({ approver }) }); await load();
  }, 'ICP approved. Go to Target Accounts to discover companies.');

  return (
    <div className="space-y-4">
      <div className="bg-white border-2 border-[#ECE4F3] rounded-2xl p-4 space-y-2">
        <div className="text-sm font-bold text-[#1C1726]">1. Campaign</div>
        <CampaignPicker ac={ac} />
        <details className="text-xs"><summary className="cursor-pointer text-[#530093] font-semibold">+ Create a new campaign</summary>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-2">
            {([
              ['Campaign name', 'name', 'e.g. Mpulse – India e-commerce', ''],
              ['What is the goal?', 'description', 'e.g. Book meetings with marketing heads about ad fraud', 'md:col-span-2'],
              ['Which country / region?', 'target_geography', 'e.g. India', ''],
              ['Which industry?', 'industry', 'e.g. E-commerce, BFSI', ''],
            ] as const).map(([label, key, ph, span]) => (
              <label key={key} className={`block ${span}`}><span className="block text-[11px] font-semibold text-slate-700 mb-1">{label}</span>
                <input value={(newCamp as any)[key]} onChange={e => setNewCamp({ ...newCamp, [key]: e.target.value })} placeholder={ph} className="w-full border rounded-lg px-2 py-1.5" /></label>))}
            <label className="block"><span className="block text-[11px] font-semibold text-slate-700 mb-1">Status</span>
              <select value={newCamp.status} onChange={e => setNewCamp({ ...newCamp, status: e.target.value })} className="w-full border rounded-lg px-2 py-1.5">
                <option value="ACTIVE">Active – working on it now</option><option value="DRAFT">Draft – still planning</option><option value="PAUSED">Paused – on hold</option></select></label>
            <div className="flex items-end"><Btn busy={busy === 'camp'} onClick={createCampaign}>Create campaign</Btn></div>
          </div></details>
      </div>
      <Msg m={msg} />
      <ApolloPeopleFinder campaignId={ac.id} defaults={form} hasIcp={!!icp} onNavigate={onNavigate} />
      {ac.id && (
        <div className="bg-white border-2 border-[#ECE4F3] rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-sm font-bold text-[#1C1726]">2. Ideal Customer Profile {icp && <span className="ml-2"><Badge v={icp.status === 'approved' ? 'TARGET' : 'UNREVIEWED'} /> <span className="text-[11px] text-slate-500">{icp.status === 'approved' ? `approved by ${icp.approved_by}` : 'draft'}</span></span>}</div>
            <Btn busy={busy === 'rec'} onClick={recommend} className="border border-[#530093] text-[#530093] bg-white"><Sparkles className="w-3.5 h-3.5" />AI recommend from live research</Btn>
          </div>
          {research?.analysis && <div className="text-xs bg-[#FAF8FC] border rounded-lg p-2 space-y-1"><div><b>Market:</b> {research.analysis.whats_happening}</div><div><b>Opportunity:</b> {research.analysis.opportunity_for_mfilterit}</div><div><b>Pitch angle:</b> {research.analysis.pitch_angle}</div><div className="text-slate-500">{research.findings?.length} sourced findings</div></div>}
          {segments.length > 0 && <div className="grid md:grid-cols-2 gap-2">{segments.map((g, i) => (
            <div key={i} className="border rounded-lg p-2 text-xs"><div className="flex gap-2 items-center"><b>{g.name}</b><Badge v={g.decision} /></div><div>{g.ideal_company_profile}</div><div><b>Opportunity:</b> {g.buying_opportunity}</div><div><b>Risk:</b> {g.risk}</div><div><b>Why:</b> {g.reason}</div></div>))}</div>}
          <div className="grid md:grid-cols-2 gap-2">
            {FIELDS.map(([k, label]) => <label key={k} className="text-[11px] text-slate-600">{label}<input value={form[k] || ''} onChange={e => setForm({ ...form, [k]: e.target.value })} placeholder="comma separated" className="w-full text-xs border rounded-lg px-2 py-1.5 mt-0.5" /></label>)}
          </div>
          <div className="flex flex-wrap gap-2 items-center border-t pt-3">
            <Btn busy={busy === 'save'} onClick={save}>Save ICP</Btn>
            <input value={approver} onChange={e => setApprover(e.target.value)} placeholder="Approver name" className="text-xs border rounded-lg px-2 py-1.5 w-40" />
            <Btn busy={busy === 'approve'} disabled={!icp} onClick={approve} className="bg-emerald-600 text-white"><ShieldCheck className="w-3.5 h-3.5" />Approve ICP</Btn>
            {icp?.status === 'approved' && <Btn onClick={() => onNavigate?.('target-accounts')} className="border bg-white text-slate-700">Next: discover companies →</Btn>}
          </div>
        </div>)}
      {!ac.id && <p className="text-xs text-slate-500">Select or create a campaign to build its ICP.</p>}
    </div>);
}

// ------------------------------------------------------------------ TARGET ACCOUNTS
export function AccountsPanel({ onNavigate }: { onNavigate?: (v: any) => void }) {
  const ac = useActiveCampaign(); const { busy, msg, run } = useRunner();
  const [accounts, setAccounts] = useState<any[]>([]); const [icp, setIcp] = useState<any>(null);
  const load = async () => { if (!ac.id) return setAccounts([]); setAccounts(await apiClient<any[]>(`/api/campaigns/${ac.id}/accounts`).catch(() => [])); setIcp(await apiClient(`/api/campaigns/${ac.id}/icp`).catch(() => null)); };
  useEffect(() => { load(); }, [ac.id]);
  const discover = () => run('disc', async () => { const d: any = await apiClient(`/api/campaigns/${ac.id}/discover-accounts`, { method: 'POST', body: JSON.stringify({ limit: 25 }) }); await load(); return d; }, 'Apollo companies saved to this campaign.');
  const decide = (a: any, v: string) => run('d' + a.id, async () => { await apiClient(`/api/accounts/${a.id}`, { method: 'PUT', body: JSON.stringify({ selection_status: v }) }); await load(); });
  const chosen = accounts.filter(isChosen).length;
  return (
    <div className="space-y-3">
      <CampaignPicker ac={ac} hint={icp ? `ICP: ${icp.status === 'approved' ? 'approved' : 'not approved'}` : 'no ICP yet'} />
      <Msg m={msg} />
      {ac.id && <div className="bg-white border-2 border-[#ECE4F3] rounded-2xl p-4 space-y-2">
        <div className="flex items-center justify-between">
          <div className="text-sm font-bold">3. Target accounts <span className="text-[11px] font-normal text-slate-500">{accounts.length} discovered · {chosen} selected</span></div>
          <div className="flex gap-2">
            <Btn busy={busy === 'disc'} disabled={icp?.status !== 'approved'} onClick={discover}><Search className="w-3.5 h-3.5" />Discover with Apollo (approved ICP)</Btn>
            {chosen > 0 && <Btn onClick={() => onNavigate?.('company-research')} className="border bg-white text-slate-700">Next: research {chosen} →</Btn>}
          </div>
        </div>
        {icp?.status !== 'approved' && <p className="text-xs text-amber-700">Approve this campaign's ICP in ICP Builder before discovering companies.</p>}
        {accounts.length > 0 && <table className="w-full text-xs"><thead className="text-slate-500 bg-slate-50"><tr><th className="text-left p-2">Company</th><th className="text-left p-2">Industry</th><th className="text-left p-2">Location</th><th className="p-2">Employees</th><th className="p-2">Revenue</th><th className="p-2">ICP match</th><th className="text-left p-2">Decision</th></tr></thead>
          <tbody>{accounts.map(a => (<tr key={a.id} className="border-t align-top">
            <td className="p-2"><b>{a.company_name}</b> <L href={a.website}>{a.official_domain}</L>{a.description && <div className="text-slate-500 line-clamp-2">{a.description}</div>}</td>
            <td className="p-2">{a.industry || '—'}</td><td className="p-2">{a.location || a.country || '—'}</td><td className="p-2 text-center">{a.employee_count ?? '—'}</td><td className="p-2 text-center">{a.revenue || '—'}</td>
            <td className="p-2"><b className="text-[#530093]">{a.icp_match_score ?? '—'}</b>{(a.icp_match_reasons || []).map((r: string) => <div key={r} className="text-[10px] text-slate-500">{r}</div>)}{a.account_score != null && <div className="text-[10px]">Research score {a.account_score} <Badge v={a.account_decision} /></div>}</td>
            <td className="p-2"><Badge v={a.selection_status || 'UNREVIEWED'} /><select value="" onChange={e => e.target.value && decide(a, e.target.value)} className="block mt-1 border rounded px-1 py-0.5 text-[11px]"><option value="">Set…</option><option value="SELECTED">Select</option><option value="TARGET">Target</option><option value="REVIEW">Review</option><option value="DO NOT TARGET">Do not target</option><option value="REJECTED">Reject</option></select></td>
          </tr>))}</tbody></table>}
      </div>}
    </div>);
}

// ------------------------------------------------------------------ COMPANY RESEARCH
// The list comes from the campaign (company list / ICP / Target Accounts). No typing needed.
export function CompanyResearchPanel({ onNavigate }: { onNavigate?: (v: any) => void }) {
  const ac = useActiveCampaign(); const { busy, msg, setMsg, run } = useRunner();
  const [accounts, setAccounts] = useState<any[]>([]); const [reports, setReports] = useState<Record<string, any>>({}); const [open, setOpen] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const load = async () => {
    if (!ac.id) return setAccounts([]);
    const a = (await apiClient<any[]>(`/api/campaigns/${ac.id}/accounts`).catch(() => [])).filter(isChosen); setAccounts(a);
    const all = await apiClient<any[]>('/api/research').catch(() => []); setReports(Object.fromEntries((Array.isArray(all) ? all : []).filter((r: any) => String(r.id).startsWith('rr_')).map((r: any) => [r.target_account_id, r])));
  };
  useEffect(() => { load(); }, [ac.id]);
  const research = (a: any) => run('r' + a.id, async () => { await apiClient(`/api/accounts/${a.id}/intelligence`, { method: 'POST' }); await load(); setOpen(a.id); }, `${a.company_name} researched.`);
  const fit = (a: any) => run('f' + a.id, async () => { await apiClient(`/api/accounts/${a.id}/fitment`, { method: 'POST' }); await load(); setOpen(a.id); }, `Solution fitment saved for ${a.company_name}.`);
  const todo = accounts.filter(a => !reports[a.id]?.intelligence);
  const researchAll = () => run('all', async () => {
    let ok = 0; const bad: string[] = [];
    for (const a of todo) { setMsg({ ok: true, text: `Researching ${a.company_name}… (${ok + 1} of ${todo.length})` }); try { await apiClient(`/api/accounts/${a.id}/intelligence`, { method: 'POST' }); ok++; } catch (e: any) { bad.push(`${a.company_name}: ${e.message}`); } }
    await load(); if (bad.length) throw new Error(`${ok} researched. Could not research: ${bad.join('; ')}`);
  }, 'All companies researched.');
  const shown = accounts.filter(a => !q || `${a.company_name} ${a.official_domain} ${a.industry}`.toLowerCase().includes(q.toLowerCase()));
  const researched = accounts.filter(a => reports[a.id]?.intelligence).length, fitted = accounts.filter(a => reports[a.id]?.solution_fitment).length;
  return (
    <div className="space-y-4 mb-6">
      <CampaignPicker ac={ac} hint="companies from the campaign list" />
      {ac.id && accounts.length > 0 && <div className="flex flex-wrap items-center gap-3">
        <Stat n={accounts.length} label="Companies" /><Stat n={researched} label="Researched" /><Stat n={fitted} label="Solution matched" />
        <div className="flex-1" />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search companies" className="text-xs border border-[#ECE4F3] rounded-lg px-3 py-2 w-48" />
        <Btn busy={busy === 'all'} disabled={!todo.length} onClick={researchAll}><Sparkles className="w-3.5 h-3.5" />Research all ({todo.length})</Btn>
      </div>}
      <Msg m={msg} />
      {ac.id && accounts.length === 0 && <Empty>No companies in this campaign yet. Find them in <button className="text-[#530093] font-semibold" onClick={() => onNavigate?.('ai-abm-manager')}>AI ABM Manager → Find companies</button> or <button className="text-[#530093] font-semibold" onClick={() => onNavigate?.('target-accounts')}>Target Accounts</button>.</Empty>}
      <div className="space-y-2">
      {shown.map(a => { const r = reports[a.id]; const i = r?.intelligence; const f = r?.solution_fitment; return (
        <div key={a.id} className="bg-white border border-[#ECE4F3] rounded-2xl p-4 text-xs space-y-2 hover:border-[#530093]/30 transition-colors">
          <div className="flex flex-wrap items-start gap-3">
            <Avatar name={a.company_name} />
            <div className="flex-1 min-w-[200px]">
              <div className="flex flex-wrap items-center gap-2"><b className="text-sm text-[#1C1726]">{a.company_name}</b><L href={a.website}>{a.official_domain}</L>
                {i ? <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold">Researched · score {i.account_score}</span> : <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-semibold">Not researched</span>}
                {f && <span className="px-2 py-0.5 rounded-full bg-[#F1E8F8] text-[#530093] text-[10px] font-semibold">Best fit: {f.recommendations?.[0]?.solution}</span>}</div>
              <div className="text-[#5E5870] mt-0.5">{[a.industry, a.location, a.employee_count && `${Number(a.employee_count).toLocaleString()} employees`].filter(Boolean).join(' · ')}</div>
              {(a.about || a.description) && <p className="text-[#3D3850] mt-1 line-clamp-2">{a.about || a.description}</p>}
            </div>
            <div className="flex gap-2">
              <Btn busy={busy === 'r' + a.id} onClick={() => research(a)}>{i ? 'Re-research' : 'Research'}</Btn>
              <Btn busy={busy === 'f' + a.id} disabled={!i} onClick={() => fit(a)} className="border border-[#530093]/40 text-[#530093] bg-white">Match solution</Btn>
              {i && <button onClick={() => setOpen(open === a.id ? null : a.id)} className="text-[#530093] font-semibold px-2">{open === a.id ? 'Hide' : 'Details'}</button>}
            </div>
          </div>
          {i && open === a.id && (<div className="grid md:grid-cols-2 gap-3">
            <div className="space-y-1"><div><b>Overview:</b> {i.description}</div><div><b>Industry:</b> {i.sector}</div><div><b>Products:</b> {csv(i.products_services)}</div><div><b>Business model:</b> {i.business_model}</div><div><b>Competitors:</b> {csv(i.competitors)}</div>
              {(i.marketing_activity || []).map((x: any, k: number) => <div key={'m' + k}>📣 {x.item} <L href={x.source_url}>src</L></div>)}
              {(i.public_campaigns_and_ads || []).map((x: any, k: number) => <div key={'c' + k}>🎯 {x.item} <L href={x.source_url}>src</L></div>)}
              {(i.latest_news || []).map((x: any, k: number) => <div key={'n' + k}>📰 {x.headline} <L href={x.source_url}>src</L></div>)}
              {(i.possible_challenges || []).map((x: any, k: number) => <div key={'p' + k}>⚠ {x.challenge} <span className="text-slate-400">[{x.basis}]</span> {x.source_url && <L href={x.source_url}>src</L>}</div>)}
              {(i.score_breakdown || []).map((x: any, k: number) => <div key={'s' + k} className="text-slate-500">+{x.points} {x.factor}</div>)}
              {i.decision_reason && <div><b>Recommendation:</b> {i.decision_reason}</div>}</div>
            <div className="space-y-1">{f ? (<>
              <div className="font-bold text-[#530093]">mFilterIt fitment ({f.solutions_considered} solutions compared)</div>
              {f.recommendations.map((x: any, k: number) => <div key={k} className="border-l-2 border-[#530093] pl-2"><b>{k === 0 ? 'BEST FIT: ' : 'Alternative: '}<L href={x.solution_url}>{x.solution}</L></b><div>{x.why}</div><div><b>Challenge:</b> {x.challenge_addressed}</div><div><b>Pitch:</b> {x.pitch_angle}</div><div><b>Send to:</b> {csv(x.target_roles)}</div>{x.evidence.map((e: any, j: number) => <div key={j} className="text-slate-500">• {e.item} <L href={e.source_url}>src</L></div>)}</div>)}
              {f.note && <div className="text-amber-700">{f.note}</div>}
              {(r.knowledge_sources || []).map((m: any, k: number) => <div key={'k' + k}><b>{m.role_group}</b> · {m.solution}: {m.content.length ? m.content.map((c: any) => <span key={c.doc_id + c.location} className="block">📄 <L href={c.url}>{c.title}</L> ({c.type}, {c.location}) — {c.why}</span>) : <span className="text-slate-400">no Knowledge Base match</span>}</div>)}
            </>) : <div className="text-slate-400">Run solution fitment after research. Select contacts in People Research first for role-specific content.</div>}</div>
          </div>)}
        </div>); })}
      </div>
    </div>);
}

// ------------------------------------------------------------------ PEOPLE RESEARCH
// People come from the campaign (ICP people / AI ABM Manager), grouped by company.
export function PeopleResearchPanel({ onNavigate }: { onNavigate?: (v: any) => void }) {
  const ac = useActiveCampaign(); const { busy, msg, run } = useRunner();
  const [accounts, setAccounts] = useState<any[]>([]); const [people, setPeople] = useState<any[]>([]);
  const [q, setQ] = useState(''); const [only, setOnly] = useState<'all' | 'approved' | 'waiting'>('all');
  const load = async () => {
    if (!ac.id) { setAccounts([]); setPeople([]); return; }
    setAccounts((await apiClient<any[]>(`/api/campaigns/${ac.id}/accounts`).catch(() => [])).filter(isChosen));
    setPeople((await apiClient<any[]>('/api/people').catch(() => [])).filter((p: any) => p.campaign_id === ac.id && p.status !== 'REJECTED'));
  };
  useEffect(() => { load(); }, [ac.id]);
  const find = (a: any) => run('p' + a.id, async () => { await apiClient(`/api/accounts/${a.id}/discover-people`, { method: 'POST', body: JSON.stringify({}) }); await load(); }, `Decision-makers found for ${a.company_name}.`);
  const toggle = (p: any) => run('s' + p.id, async () => { await apiClient(`/api/people/${p.id}/select`, { method: 'POST', body: JSON.stringify({ status: p.status === 'SELECTED' ? 'NOT SELECTED' : 'SELECTED' }) }); await load(); });
  const first = (p: any) => p.first_name || String(p.full_name || '').split(' ')[0];
  const last = (p: any) => p.last_name || (p.first_name ? '' : String(p.full_name || '').split(' ').slice(1).join(' '));
  const match = (p: any) => (!q || `${p.full_name} ${p.current_job_title} ${p.company_name}`.toLowerCase().includes(q.toLowerCase()))
    && (only === 'all' || (only === 'approved' ? p.status === 'SELECTED' : p.status !== 'SELECTED'));
  const groups = [...accounts.map(a => ({ a, ppl: people.filter(p => p.target_account_id === a.id && match(p)) })),
    { a: { id: '_none', company_name: 'Other companies' }, ppl: people.filter(p => !accounts.some(a => a.id === p.target_account_id) && match(p)) }].filter(g => g.ppl.length || (g.a.id !== '_none' && !q && only === 'all'));
  return (
    <div className="space-y-4 mb-6">
      <CampaignPicker ac={ac} hint="people from the campaign's ICP" />
      {ac.id && (people.length > 0 || accounts.length > 0) && <div className="flex flex-wrap items-center gap-3">
        <Stat n={people.length} label="People" /><Stat n={people.filter(p => p.status === 'SELECTED').length} label="Approved" />
        <Stat n={people.filter(p => p.linkedin_headline).length} label="With LinkedIn headline" /><Stat n={people.filter(p => p.email).length} label="With email" />
        <div className="flex-1" />
        <select value={only} onChange={e => setOnly(e.target.value as any)} className="text-xs border border-[#ECE4F3] rounded-lg px-2 py-2"><option value="all">Everyone</option><option value="approved">Approved</option><option value="waiting">Waiting for review</option></select>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search people" className="text-xs border border-[#ECE4F3] rounded-lg px-3 py-2 w-48" />
      </div>}
      <Msg m={msg} />
      {ac.id && people.length === 0 && accounts.length === 0 && <Empty>No people in this campaign yet. Find them in <button className="text-[#530093] font-semibold" onClick={() => onNavigate?.('ai-abm-manager')}>AI ABM Manager → Find people</button> or <button className="text-[#530093] font-semibold" onClick={() => onNavigate?.('icp')}>ICP Builder</button>.</Empty>}
      {groups.map(({ a, ppl }) => (
        <div key={a.id} className="bg-white border border-[#ECE4F3] rounded-2xl overflow-hidden">
          <div className="flex items-center gap-3 px-4 py-3 bg-[#FAF8FC] border-b border-[#ECE4F3]"><Avatar name={a.company_name} />
            <div className="flex-1 min-w-0"><b className="text-sm text-[#1C1726]">{a.company_name}</b> <span className="text-xs text-[#5E5870]">{a.official_domain}</span>
              {(a.about || a.description) && <div className="text-[11px] text-[#5E5870] truncate">{a.about || a.description}</div>}</div>
            <span className="text-[11px] text-[#5E5870]">{ppl.length} {ppl.length === 1 ? 'person' : 'people'}</span>
            {a.id !== '_none' && <Btn busy={busy === 'p' + a.id} onClick={() => find(a)} className="border border-[#530093]/40 text-[#530093] bg-white"><Users className="w-3.5 h-3.5" />Find more</Btn>}</div>
          {ppl.length === 0 ? <div className="px-4 py-3 text-xs text-[#8A7F99]">No people yet for this company.</div> : <table className="w-full text-xs"><thead className="text-[#8A7F99] text-left"><tr><th className="px-4 py-2 font-medium">First name</th><th className="font-medium">Last name</th><th className="font-medium">Job title</th><th className="font-medium">LinkedIn headline</th><th className="font-medium">LinkedIn</th><th className="font-medium">Email</th><th className="font-medium pr-4 text-right">Approved</th></tr></thead>
            <tbody>{ppl.map(p => <tr key={p.id} className="border-t border-[#F3EEF8] align-top">
              <td className="px-4 py-2 font-semibold text-[#1C1726]">{first(p)}</td><td className="py-2">{last(p) || <span className="text-slate-400">hidden</span>}</td>
              <td className="py-2">{p.current_job_title}</td><td className="py-2 max-w-[260px] text-[#3D3850]">{p.linkedin_headline || <span className="text-slate-400">—</span>}</td>
              <td className="py-2">{p.professional_profile_url ? <L href={p.professional_profile_url}>profile</L> : <span className="text-slate-400">—</span>}</td>
              <td className="py-2">{p.email || <span className="text-slate-400">not found yet</span>}</td>
              <td className="py-2 pr-4 text-right"><label className="inline-flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={p.status === 'SELECTED'} disabled={busy === 's' + p.id} onChange={() => toggle(p)} />{p.status === 'SELECTED' ? <span className="text-emerald-700 font-semibold">Yes</span> : <span className="text-amber-700">Waiting</span>}</label></td>
            </tr>)}</tbody></table>}
        </div>))}
      {people.some(p => p.status === 'SELECTED') && <div className="flex gap-2"><Btn onClick={() => onNavigate?.('ai-abm-manager')}><Mail className="w-3.5 h-3.5" />Write emails in AI ABM Manager</Btn><Btn onClick={() => onNavigate?.('send-emails')} className="border border-[#ECE4F3] bg-white text-[#1C1726]">Send Emails</Btn></div>}
    </div>);
}

const firstName = (n = '') => String(n).replace(/\s+\S*\*.*$/, '').trim() || String(n).split(' ')[0];
const liPersonSearch = (p: any) => `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent([firstName(p.full_name), p.company_name, p.current_job_title].filter(Boolean).join(' '))}`;
const liCompanySearch = (name = '') => `https://www.linkedin.com/search/results/companies/?keywords=${encodeURIComponent(name)}`;
// ------------------------------------------------------------------ PERSON / COMPANY PROFILE PANEL
function ProfileDrawer({ p, onClose, onAdd, canAdd, approver, setApprover }: { p: any; onClose: () => void; onAdd: () => void; canAdd: boolean; approver: string; setApprover: (v: string) => void }) {
  const [profile, setProfile] = useState<any>(null); const [co, setCo] = useState<any>(null);
  const [busy, setBusy] = useState(''); const [err, setErr] = useState('');
  useEffect(() => {
    setProfile(null); setCo(null); setErr('');
    if (p.apollo_person_id) apiClient<any>(`/api/apollo/profile/${p.apollo_person_id}`).then(d => setProfile(d.profile)).catch(() => {});
  }, [p.id]);
  const reveal = async () => {
    if (!approver.trim()) { setErr('Enter your name as approver first.'); return; }
    if (!confirm(`Reveal ${p.full_name}'s full profile and company overview from Apollo? This uses about 1 Apollo credit (only once — the result is saved).`)) return;
    setBusy('reveal'); setErr('');
    try { try { localStorage.setItem('abm_approver', approver); } catch {} const d: any = await apiClient('/api/apollo/profile/reveal', { method: 'POST', body: JSON.stringify({ person: p, approver, confirm: true }) }); setProfile(d.profile); }
    catch (e: any) { setErr(e.message); }
    setBusy('');
  };
  const webOverview = async () => {
    setBusy('co'); setErr('');
    const org = profile?.organization;
    try { const d: any = await apiClient('/api/company-overview', { method: 'POST', body: JSON.stringify({ name: org?.name || p.company_name, domain: org?.domain || p.company_domain }) }); setCo(d.overview); }
    catch (e: any) { setErr(e.message); }
    setBusy('');
  };
  const per = profile?.person; const org = profile?.organization;
  const linkedin = per?.linkedin_url || p.professional_profile_url;
  const Row = ({ k, v }: any) => v ? <div className="flex gap-2 text-xs py-0.5"><span className="w-24 shrink-0 text-slate-500">{k}</span><span className="text-[#1C1726]">{v}</span></div> : null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/20" onClick={onClose}>
      <div className="w-[460px] max-w-full h-full bg-white shadow-2xl overflow-auto" onClick={e => e.stopPropagation()}>
        <div className="p-5 border-b flex gap-3 items-start">
          {per?.photo_url ? <img src={per.photo_url} alt="" className="w-14 h-14 rounded-full object-cover" /> : <div className="w-14 h-14 rounded-full bg-[#530093]/10 text-[#530093] flex items-center justify-center text-lg font-bold">{String(p.full_name || '?')[0]}</div>}
          <div className="flex-1 min-w-0">
            <div className="text-lg font-bold text-[#1C1726]">{per?.name || p.full_name}</div>
            <div className="text-sm text-slate-600">{per?.title || p.current_job_title}</div>
            <div className="text-sm text-slate-500">{org?.name || p.company_name}</div>
            {linkedin ? <a href={linkedin} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 mt-2 text-xs font-semibold text-white bg-[#0A66C2] rounded px-2 py-1">in LinkedIn profile ↗</a>
              : <div className="mt-2 flex flex-wrap gap-2 items-center">
                  <a href={liPersonSearch(p)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-[#0A66C2] border border-[#0A66C2] rounded px-2 py-1">Search on LinkedIn ↗</a>
                  <span className="text-[10px] text-slate-500">Search link only — reveal the profile for the exact URL.</span></div>}
          </div>
          <button onClick={onClose} className="text-slate-400 text-lg">✕</button>
        </div>
        {err && <div className="m-4 text-xs text-red-700 bg-red-50 border border-red-200 rounded p-2">{err}</div>}

        {!per && p.apollo_person_id && (
          <div className="m-4 border border-amber-200 bg-amber-50 rounded-xl p-3 text-xs space-y-2">
            <div className="font-semibold text-amber-900">Full profile not revealed yet</div>
            <div className="text-amber-900">Apollo's free search only gives name, title and company. Reveal to get the exact LinkedIn URL, full name, location, work history and the company overview. Uses ~1 Apollo credit, once.</div>
            <div className="flex gap-2"><input value={approver} onChange={e => setApprover(e.target.value)} placeholder="Your name (approver)" className="border rounded px-2 py-1 flex-1 bg-white" />
              <button disabled={busy === 'reveal'} onClick={reveal} className="bg-[#530093] text-white rounded px-3 py-1 font-semibold">{busy === 'reveal' ? 'Revealing…' : 'Reveal full profile'}</button></div>
          </div>)}

        <div className="p-5 border-b">
          <div className="text-[11px] font-bold text-slate-500 mb-2">PERSON</div>
          <Row k="Full name" v={per?.name || p.full_name + (p.name_obfuscated ? ' (surname hidden)' : '')} />
          <Row k="Title" v={per?.title || p.current_job_title} />
          <Row k="Headline" v={per?.headline} />
          <Row k="Seniority" v={per?.seniority || p.seniority} />
          <Row k="Department" v={(per?.departments || []).join(', ') || p.department} />
          <Row k="Location" v={per?.location || p.location} />
          <Row k="Email" v={per?.email ? `${per.email} (${per.email_status || 'unknown'})` : p.email || (per ? `Apollo has no email for this person${per.email_status ? ` (status: ${per.email_status})` : ''} — check LinkedIn or the company site` : 'Reveal the profile to get the email')} />
          <Row k="LinkedIn" v={linkedin && <a href={linkedin} target="_blank" rel="noreferrer" className="text-[#0A66C2] break-all">{linkedin}</a>} />
          {per?.employment_history?.length > 0 && <div className="mt-3"><div className="text-[11px] font-bold text-slate-500 mb-1">EXPERIENCE</div>
            {per.employment_history.map((e: any, i: number) => <div key={i} className="text-xs py-1 border-l-2 pl-2 mb-1 border-slate-200"><b>{e.title}</b> · {e.organization_name}<div className="text-slate-400">{e.start_date || '?'} – {e.current ? 'Present' : (e.end_date || '?')}</div></div>)}</div>}
          {!per && <div className="text-[11px] text-slate-400 mt-2">Source: {p.source || 'Apollo search'}.</div>}
        </div>

        <div className="p-5 border-b">
          <div className="flex items-center justify-between mb-2"><div className="text-[11px] font-bold text-slate-500">COMPANY OVERVIEW</div>
            <button disabled={busy === 'co'} onClick={webOverview} className="text-[11px] text-[#530093] font-semibold">{busy === 'co' ? 'Researching…' : co ? 'Refresh web overview' : 'AI web overview (free)'}</button></div>
          {org ? (<>
            <div className="flex items-center gap-2 mb-2">{org.logo_url && <img src={org.logo_url} alt="" className="w-8 h-8 rounded" />}<b>{org.name}</b>
              {org.website_url && <a href={org.website_url} target="_blank" rel="noreferrer" className="text-xs text-sky-700">{org.domain || 'website'} ↗</a>}
              {org.linkedin_url && <a href={org.linkedin_url} target="_blank" rel="noreferrer" className="text-xs text-[#0A66C2]">LinkedIn ↗</a>}</div>
            {org.description && <p className="text-xs text-slate-700 mb-2">{org.description}</p>}
            <Row k="Industry" v={org.industry} /><Row k="Employees" v={org.employees?.toLocaleString?.()} /><Row k="Founded" v={org.founded_year} />
            <Row k="Revenue" v={org.revenue} /><Row k="HQ" v={org.hq} /><Row k="Phone" v={org.phone} />
            {org.keywords?.length > 0 && <div className="flex flex-wrap gap-1 mt-2">{org.keywords.map((k: string) => <span key={k} className="text-[10px] bg-slate-100 rounded px-1.5 py-0.5">{k}</span>)}</div>}
            <div className="text-[10px] text-slate-400 mt-2">Source: Apollo enrichment · {profile?.revealed_at && new Date(profile.revealed_at).toLocaleDateString()}</div>
          </>) : !co && <div className="text-xs text-slate-500 space-y-2"><div>{p.company_name}{p.company_domain ? ` · ${p.company_domain}` : ''}. Reveal the profile for Apollo's company data, or get a free AI web overview.</div>
            {p.company_name && <a href={liCompanySearch(p.company_name)} target="_blank" rel="noreferrer" className="inline-block text-[#0A66C2] font-semibold">Search company on LinkedIn ↗</a>}</div>}
          {co && (<div className="mt-3 pt-3 border-t text-xs space-y-1">
            <div className="text-[11px] font-bold text-slate-500">FROM THE WEB (with sources)</div>
            <p>{co.description}</p>
            <Row k="Sector" v={co.sector} /><Row k="Model" v={co.business_model} /><Row k="Products" v={(co.products_services || []).join(', ')} /><Row k="Competitors" v={(co.competitors || []).join(', ')} />
            {(co.latest_news || []).map((n: any, i: number) => <div key={i}>📰 {n.headline} <a href={n.source_url} target="_blank" rel="noreferrer" className="text-sky-700">src</a></div>)}
            {(co.public_campaigns_and_ads || []).map((n: any, i: number) => <div key={'c' + i}>📣 {n.item} <a href={n.source_url} target="_blank" rel="noreferrer" className="text-sky-700">src</a></div>)}
          </div>)}
        </div>

        <div className="p-5 flex gap-2">
          <Btn disabled={!canAdd} onClick={onAdd}><Users className="w-3.5 h-3.5" />Select for ICP</Btn>
          <button onClick={onClose} className="text-xs border rounded-lg px-3 py-1.5">Close</button>
        </div>
      </div>
    </div>);
}

// ------------------------------------------------------------------ APOLLO PEOPLE FINDER (inside ICP Builder)
const toB64 = (f: File) => new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => bad(r.error); r.readAsDataURL(f); });
const EMPTY_F = { titles: '', seniorities: '', departments: '', email_status: '', person_locations: '', organization_locations: '', domains: '', industries: '', employee_ranges: '', keywords: '' };

function FilterSection({ title, icon, count, open, onToggle, children }: any) {
  return (
    <div className="border-b border-[#ECE4F3]">
      <button onClick={onToggle} className="w-full flex items-center gap-2 px-4 py-3 text-sm text-[#1C1726] hover:bg-[#FAF8FC]">
        {count ? <span className="w-1.5 h-1.5 rounded-full bg-[#530093]" /> : <span className="w-1.5" />}
        <span className="text-slate-500">{icon}</span><span className="flex-1 text-left">{title}</span>
        {count ? <span className="text-[11px] bg-slate-100 rounded-full px-2">{count}</span> : null}
        <span className={`text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}>▾</span>
      </button>
      {open && <div className="px-4 pb-3 space-y-2">{children}</div>}
    </div>);
}
const FInput = ({ label, value, onChange, ph, onEnter }: any) => (
  <label className="block text-[11px] font-semibold text-slate-500">{label}
    <input value={value} onChange={e => onChange(e.target.value)} onKeyDown={e => e.key === 'Enter' && onEnter?.()} placeholder={ph} className="w-full text-xs border rounded-lg px-2 py-1.5 mt-0.5 font-normal text-[#1C1726]" /></label>);

export function ApolloPeopleFinder({ campaignId, defaults, hasIcp = true, onNavigate }: { campaignId: string; defaults: Record<string, string>; hasIcp?: boolean; onNavigate?: (v: any) => void }) {
  const { busy, msg, setMsg, run } = useRunner();
  const [view, setView] = useState<'total' | 'net_new' | 'saved'>('total');
  const [listTab, setListTab] = useState<'people' | 'companies'>('people');
  const [apolloLists, setApolloLists] = useState<{ people: any[]; companies: any[] }>({ people: [], companies: [] });
  const [appLists, setAppLists] = useState<any[]>([]); const [listErr, setListErr] = useState('');
  const [listSel, setListSel] = useState<{ kind: '' | 'apollo_people' | 'apollo_companies' | 'app'; id: string; name: string; url?: string; count?: number | null }>({ kind: '', id: '', name: '' });
  const [f, setF] = useState<Record<string, string>>(EMPTY_F);
  const [open, setOpen] = useState<Record<string, boolean>>({ lists: true, persona: true });
  const [res, setRes] = useState<any>(null); const [page, setPage] = useState(1); const [counts, setCounts] = useState<Record<string, number | null>>({ total: null, net_new: null, saved: null });
  const [picked, setPicked] = useState<Record<string, any>>({}); const [revealed, setRevealed] = useState<Record<string, any>>({}); const [pendingReveal, setPendingReveal] = useState<Record<string, string>>({});
  const [showFilters, setShowFilters] = useState(true); const [manage, setManage] = useState(false); const [newList, setNewList] = useState('');
  const [icpPeople, setIcpPeople] = useState<any[]>([]); const [tab, setTab] = useState<'PENDING_APPROVAL' | 'SELECTED' | 'REJECTED'>('PENDING_APPROVAL');
  const [chk, setChk] = useState<string[]>([]);
  const [approver, setApprover] = useState(() => { try { return localStorage.getItem('abm_approver') || ''; } catch { return ''; } });
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [profileFor, setProfileFor] = useState<any>(null);

  const loadLists = () => {
    apiClient<any>('/api/apollo/lists?type=people').then(d => setApolloLists(x => ({ ...x, people: d.lists || [] }))).catch(e => setListErr(e.message));
    apiClient<any>('/api/apollo/lists?type=companies').then(d => setApolloLists(x => ({ ...x, companies: d.lists || [] }))).catch(() => {});
    apiClient<any>('/api/prospect-lists').then(d => setAppLists(d.lists || [])).catch(() => {});
  };
  useEffect(() => { loadLists(); }, []);
  useEffect(() => { setF(x => ({ ...x, titles: x.titles || defaults.job_titles || '', seniorities: x.seniorities || defaults.seniority_levels || '', organization_locations: x.organization_locations || defaults.geographies || '', employee_ranges: x.employee_ranges || defaults.headcount_ranges || '', departments: x.departments || defaults.departments || '' })); }, [defaults.job_titles, defaults.geographies]);
  const loadIcpPeople = () => campaignId ? apiClient<any[]>(`/api/campaigns/${campaignId}/icp/people`).then(setIcpPeople).catch(() => {}) : Promise.resolve(setIcpPeople([]));
  useEffect(() => { loadIcpPeople(); }, [campaignId]);

  const body = (p: number, v = view) => {
    const b: any = { ...f, page: p, per_page: 25, view: v };
    if (f.employee_ranges) b.employee_ranges = f.employee_ranges.split(/[;|]/).map(x => x.replace(/\s/g, '')).filter(Boolean);
    if (listSel.kind === 'apollo_people') b.list_id = listSel.id;
    if (listSel.kind === 'apollo_companies') b.company_list_id = listSel.id;
    if (listSel.kind === 'app') b.app_list_id = listSel.id;
    return b;
  };
  const searchAll = () => run('search', async () => {
    const keep = { ...EMPTY_F, keywords: f.keywords };
    setF(keep); setListSel({ kind: '', id: '', name: '' }); setPage(1);
    const d: any = await apiClient('/api/apollo/people-finder', { method: 'POST', body: JSON.stringify({ ...keep, page: 1, per_page: 25, view }) });
    setRes(d);
  });
  const search = (p = 1, v = view) => run('search', async () => {
    const d: any = await apiClient('/api/apollo/people-finder', { method: 'POST', body: JSON.stringify(body(p, v)) });
    const notes: string[] = [...(d.notes || [])];
    if (v === 'net_new' && counts.total != null && d.total === counts.total && d.total > 0) notes.push('Apollo returned the same number as Total, so the Net New filter may not have been applied by the API — treat these as Total results.');
    setRes({ ...d, notes }); setPage(p); setCounts(c => ({ ...c, [v]: d.total ?? null }));
  });
  const switchView = (v: typeof view) => { setView(v); search(1, v); };
  const toggle = (p: any) => setPicked(x => { const c = { ...x }; if (c[p.id]) delete c[p.id]; else c[p.id] = p; return c; });
  const allOnPage = res?.people?.length && res.people.every((p: any) => picked[p.id]);
  const togglePage = () => setPicked(x => { const c = { ...x }; res.people.forEach((p: any) => { if (allOnPage) delete c[p.id]; else c[p.id] = p; }); return c; });
  const nPicked = Object.keys(picked).length;
  const bulkReveal = (only?: any[]) => run('bulk', async () => {
    // Apollo rows by ID; imported rows are matched by name + company / LinkedIn / email.
    const list = (Array.isArray(only) ? only : Object.values(picked)).filter((p: any) => (p.apollo_person_id || p.company_name || p.company_domain || p.professional_profile_url || p.email) && !(p.professional_profile_url && p.email && p.current_job_title));
    if (!list.length) throw new Error('The selected people already have email, LinkedIn and title — or their rows have only a name (add a Company column to the sheet so Apollo can find them).');
    let who = approver.trim();
    if (!who) { who = (prompt('Your name (approver for these Apollo credits):') || '').trim(); if (!who) return; setApprover(who); try { localStorage.setItem('abm_approver', who); } catch {} }
    if (!confirm(`Reveal full profiles (exact LinkedIn URL, location, company overview) for ${list.length} people? Uses about ${list.length} Apollo credit(s). Already-revealed people are free.`)) return;
    let ok = 0; const fails: string[] = [];
    for (const p of list as any[]) {
      try { const d: any = await apiClient('/api/apollo/profile/reveal', { method: 'POST', body: JSON.stringify({ person: p, approver: who, confirm: true }) });
        ok++; setRevealed(x => ({ ...x, [p.id]: { linkedin_url: d.profile?.person?.linkedin_url, full_name: d.profile?.person?.name, email: d.profile?.person?.email, email_status: d.profile?.person?.email_status } })); }
      catch (e: any) { fails.push(`${p.full_name}: ${e.message}`); }
    }
    setMsg({ ok: !fails.length, text: `Revealed ${ok} profile(s).${fails.length ? ' Failed: ' + fails.join('; ') : ''}` });
  });

  const addToIcp = () => run('add', async () => {
    await apiClient(`/api/campaigns/${campaignId}/icp/people`, { method: 'POST', body: JSON.stringify({ people: Object.values(picked) }) });
    setPicked({}); await loadIcpPeople(); setTab('PENDING_APPROVAL'); if (res) search(page);
  }, `${nPicked} people added to this ICP — approve them below.`);
  const saveToList = (listId: string) => run('save', async () => {
    const d: any = await apiClient(`/api/prospect-lists/${listId}/people`, { method: 'POST', body: JSON.stringify({ people: Object.values(picked) }) });
    loadLists(); return d;
  }, 'Saved to list.');
  const createList = () => run('create', async () => {
    const l: any = await apiClient('/api/prospect-lists', { method: 'POST', body: JSON.stringify({ name: newList }) });
    setNewList(''); loadLists(); if (nPicked) await apiClient(`/api/prospect-lists/${l.id}/people`, { method: 'POST', body: JSON.stringify({ people: Object.values(picked) }) });
  }, nPicked ? `List created with ${nPicked} people.` : 'List created.');
  const importFile = (file: File | undefined) => file && run('import', async () => {
    const d: any = await apiClient('/api/prospect-lists/import', { method: 'POST', body: JSON.stringify({ file_name: file.name, data_base64: await toB64(file), list_name: file.name.replace(/\.[^.]+$/, '') }) });
    loadLists(); setListSel({ kind: 'app', id: d.list_id, name: d.list_name }); setMsg({ ok: true, text: `Imported ${d.imported} people into "${d.list_name}"${d.duplicates ? `, ${d.duplicates} duplicates skipped` : ''}${d.skipped_without_name ? `, ${d.skipped_without_name} rows without a name skipped` : ''}.` });
    const r: any = await apiClient('/api/apollo/people-finder', { method: 'POST', body: JSON.stringify({ app_list_id: d.list_id, page: 1, per_page: 25 }) }); setRes(r); setPage(1);
    // Imported people go straight into this campaign, so LinkedIn & Emails can write for them.
    if (campaignId) {
      const people: any[] = [];
      for (let pg = 1; pg <= 50; pg++) {
        const x: any = await apiClient('/api/apollo/people-finder', { method: 'POST', body: JSON.stringify({ app_list_id: d.list_id, page: pg, per_page: 100 }) });
        people.push(...(x.people || []).filter((p: any) => p?.full_name)); if ((x.people || []).length < 100) break;
      }
      if (people.length) {
        const a: any = await apiClient(`/api/campaigns/${campaignId}/icp/people`, { method: 'POST', body: JSON.stringify({ people }) });
        await loadIcpPeople(); setTab('PENDING_APPROVAL');
        setMsg({ ok: true, text: `Imported ${d.imported} people and added ${a.added} to this campaign. Next: click "Next: LinkedIn & write emails →".` });
      }
    } else setMsg({ ok: false, text: `Imported ${d.imported} people. Pick a campaign at the top, tick them and click "Add to ICP" so emails can be written.` });
  });
  const accessEmail = (p: any) => run('rv' + p.id, async () => {
    if (pendingReveal[p.id]) {
      const d: any = await apiClient('/api/apollo/access-email', { method: 'POST', body: JSON.stringify({ person: p, approval_id: pendingReveal[p.id] }) });
      setRevealed(x => ({ ...x, [p.id]: d.revealed })); setPendingReveal(x => { const c = { ...x }; delete c[p.id]; return c; });
      setMsg({ ok: true, text: d.revealed.email ? `Email revealed for ${p.full_name}.` : `Apollo has no email for ${p.full_name}.` }); return;
    }
    const d: any = await apiClient('/api/apollo/access-email', { method: 'POST', body: JSON.stringify({ person: p, requested_by: approver }) });
    if (d.approval?.status === 'approved') { setPendingReveal(x => ({ ...x, [p.id]: d.approval.id })); setMsg({ ok: true, text: 'Approved — click "Reveal now" to use the credit.' }); }
    else { setPendingReveal(x => ({ ...x, [p.id]: d.approval.id })); setMsg({ ok: true, text: `Uses Apollo credits, so approval is required. Approve "${d.approval.title}" in Approval Center, then click "Reveal now".` }); }
  });
  const decide = (decision: 'approve' | 'reject', ids: string[]) => run('dec', async () => {
    if (!approver.trim()) throw new Error('Enter your name as approver'); try { localStorage.setItem('abm_approver', approver); } catch {}
    await apiClient(`/api/campaigns/${campaignId}/icp/people/decide`, { method: 'POST', body: JSON.stringify({ person_ids: ids, decision, approver }) });
    setChk([]); await loadIcpPeople();
  }, decision === 'approve' ? 'Approved — these people are now selected contacts for People Research and Email Drafts.' : 'Rejected.');

  const set = (k: string) => (v: string) => setF(x => ({ ...x, [k]: v }));
  const nFilters = Object.values(f).filter(Boolean).length + (listSel.id ? 1 : 0);
  const shown = icpPeople.filter(p => p.status === tab);
  const ic = { PENDING_APPROVAL: icpPeople.filter(p => p.status === 'PENDING_APPROVAL').length, SELECTED: icpPeople.filter(p => p.status === 'SELECTED').length, REJECTED: icpPeople.filter(p => p.status === 'REJECTED').length };
  const listOptions = listTab === 'people' ? [...appLists.map(l => ({ kind: 'app' as const, ...l, label: `${l.name} (${l.count}) · ${l.source === 'import' ? 'imported' : 'my list'}` })), ...apolloLists.people.map(l => ({ kind: 'apollo_people' as const, ...l, label: `${l.name}${l.count != null ? ` (${l.count})` : ''} · Apollo` }))]
    : apolloLists.companies.map(l => ({ kind: 'apollo_companies' as const, ...l, label: `${l.name}${l.count != null ? ` (${l.count})` : ''} · Apollo` }));
  const fmt = (n: number | null) => n == null ? '—' : n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(n);

  return (
    <div className="bg-white border border-[#ECE4F3] rounded-2xl overflow-hidden">
      {/* Header like Apollo */}
      <div className="flex items-center gap-3 px-4 py-3 border-b">
        <div className="text-lg font-semibold text-[#1C1726]">Find people</div>
        <span className="text-[11px] text-slate-400">Apollo · searching is free</span>
        <div className="ml-auto flex items-center gap-2">
          <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={e => { importFile(e.target.files?.[0]); e.target.value = ''; }} />
          <Btn busy={busy === 'import'} onClick={() => fileRef.current?.click()} className="border bg-white text-[#1C1726]">Import CSV / Excel</Btn>
        </div>
      </div>
      <div className="flex items-center gap-2 px-4 py-2 border-b text-sm">
        <button onClick={() => setShowFilters(!showFilters)} className="border rounded-lg px-3 py-1.5 text-xs">☰ {showFilters ? 'Hide' : 'Show'} Filters {nFilters ? <span className="bg-slate-100 rounded-full px-1.5 ml-1">{nFilters}</span> : null}</button>
        <div className="relative flex-1 max-w-sm"><Search className="w-4 h-4 absolute left-2 top-2 text-slate-400" />
          <input value={f.keywords} onChange={e => set('keywords')(e.target.value)} onKeyDown={e => e.key === 'Enter' && search(1)} placeholder="Search people" className="w-full text-xs border rounded-lg pl-8 pr-2 py-1.5" /></div>
        <Btn busy={busy === 'search'} onClick={() => search(1)}>Search</Btn>
        <div className="ml-auto flex items-center gap-2">
          {(!campaignId || !hasIcp) && <span className="text-[11px] text-amber-700">{!campaignId ? '⚠ Pick a campaign at the top of this page first — then tick people and click "Add to ICP"' : 'Save the ICP (button above) to add people'}</span>}
          {nPicked > 0 && <Btn busy={busy === 'bulk'} onClick={() => bulkReveal()} className="border border-[#0A66C2] text-[#0A66C2] bg-white">Find email &amp; LinkedIn for {nPicked}</Btn>}
          {nPicked > 0 && <select defaultValue="" onChange={e => { if (e.target.value) saveToList(e.target.value); e.target.value = ''; }} className="text-xs border rounded-lg px-2 py-1.5"><option value="">Save {nPicked} to list…</option>{appLists.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select>}
          <Btn disabled={!nPicked || !campaignId} busy={busy === 'add'} onClick={addToIcp}><Users className="w-3.5 h-3.5" />Add {nPicked || ''} to ICP</Btn>
        </div>
      </div>
      <div className="px-4 pt-2"><Msg m={msg} /></div>

      <div className="flex">
        {showFilters && (
          <div className="w-80 shrink-0 border-r">
            <div className="grid grid-cols-3 m-3 border rounded-xl overflow-hidden text-center text-xs">
              {([['total', 'Total'], ['net_new', 'Net New'], ['saved', 'Saved']] as const).map(([k, l]) => (
                <button key={k} onClick={() => switchView(k)} className={`py-2 ${view === k ? 'bg-sky-50 text-sky-700 font-semibold' : 'text-[#1C1726]'}`}>{l}<div className="text-[11px] text-slate-500 font-mono">{fmt(counts[k])}</div></button>))}
            </div>
            <FilterSection title="Lists" icon="☰" count={listSel.id ? 1 : 0} open={open.lists} onToggle={() => setOpen(o => ({ ...o, lists: !o.lists }))}>
              <div className="grid grid-cols-2 text-xs border-b">
                {(['people', 'companies'] as const).map(t => <button key={t} onClick={() => setListTab(t)} className={`py-1.5 capitalize ${listTab === t ? 'border-b-2 border-[#1C1726] font-semibold' : 'text-slate-500'}`}>{t === 'people' ? '👤 People' : '🏢 Companies'}</button>)}
              </div>
              <div className="text-[11px] text-slate-500 flex justify-between pt-1"><span>Include</span><span>Most recent</span></div>
              {listSel.id ? (
                <>
                <div className="flex items-center gap-1 border rounded-lg px-2 py-1.5"><span className="text-xs bg-slate-100 rounded px-2 py-0.5 flex-1 truncate">{listSel.name}</span><button onClick={() => setListSel({ kind: '', id: '', name: '' })} className="text-slate-400">✕</button></div>
                <div className="text-[10px] text-slate-500 flex justify-between">
                  <span>{listSel.kind === 'apollo_companies' ? `${listSel.count ?? '?'} companies in this list${res?.company_list_size != null ? ` · ${res.company_list_size} read` : ''}` : listSel.kind === 'apollo_people' ? `${listSel.count ?? '?'} people in this list` : 'Your imported/saved list'}</span>
                  {listSel.url && <a href={listSel.url} target="_blank" rel="noreferrer" className="text-sky-700">Open in Apollo ↗</a>}
                </div>
                </>
              ) : (
                <select value="" onChange={e => { const o = listOptions.find(x => `${x.kind}:${x.id}` === e.target.value); if (o) setListSel({ kind: o.kind, id: o.id, name: o.name, url: (o as any).app_url, count: (o as any).count }); }} className="w-full text-xs border rounded-lg px-2 py-1.5">
                  <option value="">Select {listTab === 'people' ? 'a people' : 'a company'} list…</option>
                  {listOptions.map(o => <option key={`${o.kind}:${o.id}`} value={`${o.kind}:${o.id}`}>{o.label}</option>)}
                </select>)}
              {listErr && listTab === 'people' && <div className="text-[10px] text-red-600">Apollo lists unavailable: {listErr}</div>}
              {listSel.kind === 'apollo_companies' && <p className="text-[10px] text-slate-500">Finds people who work at the companies in this Apollo list. Combine with Persona filters.</p>}
              <button onClick={() => setManage(!manage)} className="w-full text-xs text-[#1C1726] py-1">⚙ Manage lists</button>
              {manage && (<div className="border rounded-lg p-2 space-y-2 bg-[#FAF8FC]">
                <div className="flex gap-1"><input value={newList} onChange={e => setNewList(e.target.value)} placeholder="New list name" className="flex-1 text-xs border rounded px-2 py-1" /><Btn busy={busy === 'create'} disabled={!newList.trim()} onClick={createList}>Create</Btn></div>
                <button onClick={() => fileRef.current?.click()} className="text-xs text-[#530093] font-semibold">⬆ Upload CSV / Excel as a new list</button>
                <p className="text-[10px] text-slate-500">Columns are detected automatically: Name (or First/Last Name), Title, Company, Website/Domain, Email, LinkedIn, Location.</p>
                {appLists.map(l => <div key={l.id} className="flex items-center text-xs"><span className="flex-1">{l.name} <span className="text-slate-400">({l.count})</span></span><button onClick={() => run('del', async () => { await apiClient(`/api/prospect-lists/${l.id}`, { method: 'DELETE' }); loadLists(); })} className="text-red-500 text-[11px]">delete</button></div>)}
              </div>)}
            </FilterSection>
            <FilterSection title="Persona" icon="👤" count={[f.titles, f.seniorities].filter(Boolean).length} open={open.persona} onToggle={() => setOpen(o => ({ ...o, persona: !o.persona }))}>
              <FInput label="Job titles" value={f.titles} onChange={set('titles')} ph="CEO, CMO, Head of Marketing" onEnter={() => search(1)} />
              <FInput label="Seniority" value={f.seniorities} onChange={set('seniorities')} ph="c_suite, vp, head, director" onEnter={() => search(1)} />
            </FilterSection>
            <FilterSection title="Email Status" icon="✉" count={f.email_status ? 1 : 0} open={open.email} onToggle={() => setOpen(o => ({ ...o, email: !o.email }))}>
              <div className="flex flex-wrap gap-1">{['verified', 'unverified', 'likely to engage', 'unavailable'].map(st => { const on = f.email_status.split(',').map(x => x.trim()).includes(st); return (
                <button key={st} onClick={() => set('email_status')(on ? f.email_status.split(',').map(x => x.trim()).filter(x => x && x !== st).join(', ') : [f.email_status, st].filter(Boolean).join(', '))} className={`text-[11px] border rounded-full px-2 py-0.5 ${on ? 'bg-[#530093] text-white' : ''}`}>{st}</button>); })}</div>
            </FilterSection>
            <FilterSection title="Company" icon="🏢" count={[f.domains, f.industries, f.employee_ranges].filter(Boolean).length} open={open.company} onToggle={() => setOpen(o => ({ ...o, company: !o.company }))}>
              <FInput label="Company domains" value={f.domains} onChange={set('domains')} ph="flipkart.com, nykaa.com" onEnter={() => search(1)} />
              <FInput label="Industry keywords" value={f.industries} onChange={set('industries')} ph="ecommerce, fintech" onEnter={() => search(1)} />
              <FInput label="# Employees (ranges; separate with ;)" value={f.employee_ranges} onChange={set('employee_ranges')} ph="201,1000; 1001,5000" onEnter={() => search(1)} />
            </FilterSection>
            <FilterSection title="Location" icon="📍" count={[f.person_locations, f.organization_locations].filter(Boolean).length} open={open.location} onToggle={() => setOpen(o => ({ ...o, location: !o.location }))}>
              <FInput label="Person location" value={f.person_locations} onChange={set('person_locations')} ph="India, United Arab Emirates" onEnter={() => search(1)} />
              <FInput label="Company HQ location" value={f.organization_locations} onChange={set('organization_locations')} ph="India" onEnter={() => search(1)} />
            </FilterSection>
            <div className="flex items-center justify-center gap-3 p-3 text-xs">
              <button onClick={() => { setF(EMPTY_F); setListSel({ kind: '', id: '', name: '' }); }} className="text-[#1C1726]">Clear all {nFilters ? <span className="bg-slate-100 rounded-full px-1.5">{nFilters}</span> : null}</button>
              <Btn busy={busy === 'search'} onClick={() => search(1)} className="border bg-white text-[#1C1726]">Apply filters</Btn>
            </div>
          </div>)}

        <div className="flex-1 min-w-0">
          {res?.notes?.length > 0 && <div className="m-3 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">{res.notes.map((n: string) => <div key={n}>⚠ {n}</div>)}</div>}
          {res && res.people?.some((x: any) => x.name_obfuscated) && <div className="mx-3 mt-2 text-[11px] text-slate-500">Apollo's free search hides surnames, location and LinkedIn. Click a name to see details or reveal the full profile.</div>}
          <table className="w-full text-sm">
            <thead><tr className="text-[11px] tracking-wider text-slate-500 border-b">
              <th className="p-3 w-10"><input type="checkbox" disabled={!res?.people?.length} checked={!!allOnPage} onChange={togglePage} /></th>
              <th className="text-left p-3 font-medium">NAME</th><th className="text-left p-3 font-medium">JOB TITLE</th><th className="text-left p-3 font-medium">COMPANY</th><th className="text-left p-3 font-medium">LOCATION</th><th className="text-left p-3 font-medium">EMAILS</th></tr></thead>
            <tbody>
              {!res && <tr><td colSpan={6} className="p-12 text-center text-xs text-slate-500">Pick a list or set filters (pre-filled from this ICP), then Search.</td></tr>}
              {res?.people?.map((p: any) => { const rv = revealed[p.id]; const email = rv?.email || p.email; const pend = pendingReveal[p.id]; return (
                <tr key={p.id} className={`border-b hover:bg-[#FAF8FC] ${picked[p.id] ? 'bg-sky-50/60' : ''}`}>
                  <td className="p-3"><input type="checkbox" checked={!!picked[p.id]} onChange={() => toggle(p)} /></td>
                  <td className="p-3"><button onClick={() => setProfileFor(p)} className="text-left underline decoration-slate-300 underline-offset-4 text-[#1C1726] hover:text-[#530093] font-medium">{rv?.full_name || p.full_name}</button>
                    {(rv?.linkedin_url || p.professional_profile_url) ? <a href={rv?.linkedin_url || p.professional_profile_url} target="_blank" rel="noreferrer" title="LinkedIn profile" className="ml-1 text-[10px] font-bold text-white bg-[#0A66C2] rounded px-1">in</a>
                      : <a href={liPersonSearch(p)} target="_blank" rel="noreferrer" title="Search this person on LinkedIn (exact URL needs Reveal)" className="ml-1 text-[10px] font-bold text-[#0A66C2] border border-[#0A66C2] rounded px-1">in?</a>}
                    {p.already_in_campaign && <div className="text-[10px] text-emerald-700">{p.already_in_campaign === campaignId ? `in this ICP · ${String(p.status || '').toLowerCase().replace('_', ' ')}` : 'in another campaign'}</div>}</td>
                  <td className="p-3 text-[#1C1726]">{p.current_job_title || '—'}</td>
                  <td className="p-3"><div className="flex items-center gap-2">{p.company_domain && <img src={`https://www.google.com/s2/favicons?domain=${p.company_domain}&sz=32`} alt="" className="w-5 h-5 rounded" onError={e => ((e.target as HTMLImageElement).style.display = 'none')} />}<button onClick={() => setProfileFor(p)} className="text-left hover:text-[#530093]">{p.company_name || '—'}</button></div></td>
                  <td className="p-3 text-xs text-slate-600">{p.location || '—'}</td>
                  <td className="p-3">{email ? <span className="text-xs">{email} <span className="text-slate-400">{rv?.email_status || p.verification_status}</span></span>
                    : p.apollo_person_id ? <button disabled={busy === 'rv' + p.id} onClick={() => accessEmail(p)} className="text-xs border rounded-lg px-3 py-1.5 inline-flex items-center gap-1 hover:border-[#530093]">✉ {pend ? 'Reveal now' : 'Access email'}</button>
                    : (p.company_name || p.company_domain || p.professional_profile_url)
                      ? <button disabled={busy === 'bulk'} onClick={() => bulkReveal([p])} title="Find this person in Apollo by name + company (uses 1 Apollo credit)" className="text-xs border rounded-lg px-3 py-1.5 inline-flex items-center gap-1 hover:border-[#530093]">🔎 Find email &amp; LinkedIn</button>
                      : <span className="text-[11px] text-slate-400" title="Add a Company or LinkedIn column to your sheet so Apollo can find this person">no email — add company to sheet</span>}</td>
                </tr>); })}
              {res && !res.people?.length && <tr><td colSpan={6} className="p-10 text-center text-xs text-slate-400">{res.note || 'No people match these filters.'}
                {nFilters > 0 && <div className="mt-3"><button onClick={searchAll} className="bg-[#4B0F87] text-white rounded-lg px-3 py-1.5 text-xs font-semibold">Search all of Apollo (remove {nFilters} filter{nFilters > 1 ? 's' : ''})</button>
                  <div className="mt-1 text-[10px]">The campaign's ICP job titles are applied automatically — a name search only finds people who also match them.</div></div>}</td></tr>}
            </tbody>
          </table>
          {res && (
            <div className="flex items-center gap-3 px-4 py-3 text-sm">
              <button disabled={page <= 1 || busy === 'search'} onClick={() => search(page - 1)} className="px-2 disabled:opacity-30">‹</button>
              <select value={page} onChange={e => search(Number(e.target.value))} className="border rounded-lg px-2 py-1 text-xs">{Array.from({ length: Math.min(Math.max(1, res.total_pages || 1), 500) }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select>
              <button disabled={page >= (res.total_pages || 1) || busy === 'search'} onClick={() => search(page + 1)} className="px-2 disabled:opacity-30">›</button>
              <span className="text-xs">{(page - 1) * 25 + 1} - {(page - 1) * 25 + res.people.length} of {Number(res.total || 0).toLocaleString()}</span>
              {nPicked > 0 && <span className="ml-auto text-xs text-sky-700 font-semibold">{nPicked} selected</span>}
            </div>)}
        </div>
      </div>

      {profileFor && <ProfileDrawer p={profileFor} onClose={() => setProfileFor(null)} approver={approver} setApprover={setApprover}
        canAdd={!!campaignId && hasIcp} onAdd={() => { setPicked(x => ({ ...x, [profileFor.id]: profileFor })); setProfileFor(null); setMsg({ ok: true, text: `${profileFor.full_name} selected — click "Add to ICP".` }); }} />}
      <div className="border-t p-4 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2"><div className="text-sm font-bold">People in this ICP</div>
            <button onClick={() => onNavigate?.('li-emails')} className="text-xs bg-[#530093] text-white rounded-lg px-3 py-1.5 font-semibold">Next: LinkedIn &amp; write emails →</button>
            <button onClick={() => onNavigate?.('send-emails')} className="text-xs border rounded-lg px-3 py-1.5 font-semibold text-[#530093]">Send Emails →</button></div>
          <div className="flex gap-1">
            {(['PENDING_APPROVAL', 'SELECTED', 'REJECTED'] as const).map(t => <button key={t} onClick={() => { setTab(t); setChk([]); }} className={`text-[11px] px-3 py-1 rounded-lg ${tab === t ? 'bg-[#530093] text-white font-semibold' : 'border text-slate-600'}`}>{t === 'PENDING_APPROVAL' ? 'Pending approval' : t === 'SELECTED' ? 'Approved' : 'Rejected'} ({ic[t]})</button>)}
          </div>
        </div>
        {tab === 'PENDING_APPROVAL' && shown.length > 0 && (
          <div className="flex flex-wrap gap-2 items-center">
            <input value={approver} onChange={e => setApprover(e.target.value)} placeholder="Approver name" className="text-xs border rounded-lg px-2 py-1.5 w-40" />
            <Btn busy={busy === 'dec'} disabled={!chk.length} onClick={() => decide('approve', chk)} className="bg-emerald-600 text-white"><ShieldCheck className="w-3.5 h-3.5" />Approve {chk.length || ''}</Btn>
            <Btn busy={busy === 'dec'} disabled={!chk.length} onClick={() => decide('reject', chk)} className="border border-red-300 text-red-700 bg-white">Reject {chk.length || ''}</Btn>
            <Btn busy={busy === 'dec'} onClick={() => decide('approve', shown.map(p => p.id))} className="border bg-white text-slate-700">Approve all {shown.length}</Btn>
            {shown.some(p => !p.current_job_title || !p.professional_profile_url) && <Btn busy={busy === 'enrich'} onClick={() => run('enrich', async () => {
              const list = shown.filter(p => !p.current_job_title || !p.professional_profile_url);
              if (!approver.trim()) throw new Error('Type your name in "Approver name" first.');
              if (!confirm(`Fill job title, LinkedIn and company for ${list.length} people from Apollo? Uses about ${list.length} Apollo credit(s).`)) return;
              const r: any = await apiClient(`/api/campaigns/${campaignId}/icp/people/enrich`, { method: 'POST', body: JSON.stringify({ ids: list.map(p => p.id), approver, confirm: true }) });
              await loadIcpPeople();
              setMsg({ ok: !r.not_found.length, text: `Filled details for ${r.enriched} people.${r.not_found.length ? ` Apollo couldn't find: ${r.not_found.join(', ')}.` : ''}` });
            })} className="bg-[#530093] text-white">🔎 Fill job title, LinkedIn &amp; company (Apollo)</Btn>}
          </div>)}
        {shown.length === 0 ? <p className="text-xs text-slate-400">No people here yet.</p> : (
          <table className="w-full text-xs"><thead className="text-slate-500"><tr><th className="w-8 p-1"><input type="checkbox" checked={chk.length === shown.length} onChange={() => setChk(chk.length === shown.length ? [] : shown.map(p => p.id))} /></th><th className="text-left p-1">Name</th><th className="text-left p-1">Job title</th><th className="text-left p-1">Role</th><th className="text-left p-1">Company</th><th className="text-left p-1">LinkedIn</th><th className="text-left p-1">Email</th><th className="text-left p-1">Source</th>{tab !== 'PENDING_APPROVAL' && <th className="text-left p-1">Decided</th>}</tr></thead>
            <tbody>{shown.map(p => <tr key={p.id} className="border-t">
              <td className="p-1"><input type="checkbox" checked={chk.includes(p.id)} onChange={() => setChk(c => c.includes(p.id) ? c.filter(x => x !== p.id) : [...c, p.id])} /></td>
              <td className="p-1 font-semibold">{p.full_name}</td><td className="p-1">{p.current_job_title}</td><td className="p-1">{p.role_group}</td><td className="p-1">{p.company_name}</td>
              <td className="p-1">{p.professional_profile_url ? <L href={p.professional_profile_url}>profile</L> : '—'}</td><td className="p-1">{p.email || <span className="text-slate-400">not revealed</span>}</td><td className="p-1 text-slate-500">{p.source}</td>
              {tab !== 'PENDING_APPROVAL' && <td className="p-1 text-slate-500">{p.approved_by} {p.approved_at && new Date(p.approved_at).toLocaleDateString()}</td>}
            </tr>)}</tbody></table>)}
      </div>
    </div>);
}
