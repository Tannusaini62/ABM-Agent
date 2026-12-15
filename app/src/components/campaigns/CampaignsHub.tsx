import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Search, Building2, Users, Mail, Send, Sparkles, ChevronLeft, ExternalLink, Trash2, Loader2, CheckCircle2, Circle, MapPin, Target, ShieldCheck, AlertTriangle, XCircle, RefreshCw } from 'lucide-react';
import { apiClient } from '../../services/apiClient';

// Campaigns: every campaign with everything stored for it (plan, ICP, companies, people, emails), from the database.

const geo = (g: any) => Array.isArray(g) ? g.join(', ') : (g || '');
const date = (d: any) => d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const Chip = ({ children, tone = 'purple' }: { children: React.ReactNode; tone?: 'purple' | 'green' | 'grey' | 'amber' }) => {
  const c = { purple: 'bg-[#F1E8F8] text-[#530093]', green: 'bg-emerald-50 text-emerald-700', grey: 'bg-slate-100 text-slate-600', amber: 'bg-amber-50 text-amber-700' }[tone];
  return <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${c}`}>{children}</span>;
};
const Num = ({ icon: I, n, label }: { icon: any; n: number; label: string }) => (
  <div className="flex items-center gap-2"><div className="w-7 h-7 rounded-lg bg-[#FAF8FC] flex items-center justify-center"><I className="w-3.5 h-3.5 text-[#530093]" /></div>
    <div><div className="text-sm font-semibold text-[#1C1726] leading-none">{n}</div><div className="text-[10px] text-[#8A7F99]">{label}</div></div></div>);

export function CampaignsHub({ onCreateCampaign, onDeleteCampaign, onNavigate, reloadKey }: { onCreateCampaign: () => void; onDeleteCampaign: (id: string) => Promise<void> | void; onNavigate: (v: string) => void; reloadKey?: any }) {
  const [rows, setRows] = useState<any[] | null>(null); const [err, setErr] = useState('');
  const [q, setQ] = useState(''); const [src, setSrc] = useState('all'); const [openId, setOpenId] = useState<string | null>(null);
  const load = () => apiClient<any>('/api/campaign-hub').then(d => setRows(d.campaigns || [])).catch(e => { setErr(e.message); setRows([]); });
  useEffect(() => { load(); }, [reloadKey]);
  const shown = useMemo(() => (rows || []).filter(r => (src === 'all' || (src === 'ai' ? r.source === 'AI ABM Manager' : r.source === 'Manual'))
    && (!q || `${r.name} ${geo(r.geography)} ${(r.industries || []).join(' ')} ${(r.products || []).join(' ')}`.toLowerCase().includes(q.toLowerCase()))), [rows, q, src]);
  const tot = useMemo(() => (rows || []).reduce((t, r) => ({ c: t.c + r.counts.companies, p: t.p + r.counts.people, s: t.s + r.counts.emails_sent }), { c: 0, p: 0, s: 0 }), [rows]);
  const remove = async (r: any) => {
    if (!window.confirm(`Delete the campaign "${r.name}"?\n\nThis removes the campaign and its linked records from the database. This cannot be undone.`)) return;
    await onDeleteCampaign(r.id); setOpenId(null); load();
  };

  if (openId) return <CampaignDetail id={openId} onBack={() => { setOpenId(null); load(); }} onNavigate={onNavigate} onDelete={remove} />;

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-16">
      <div className="rounded-2xl bg-gradient-to-r from-[#530093] to-[#A21094] text-white p-6 flex flex-wrap items-end gap-6">
        <div className="flex-1 min-w-[240px]"><div className="text-xs uppercase tracking-wider text-white/70 font-semibold">Campaigns</div>
          <h1 className="text-2xl font-semibold mt-1">All your campaigns in one place</h1>
          <p className="text-sm text-white/80 mt-1">Every campaign with its plan, ICP, companies, people and emails.</p></div>
        <div className="flex gap-6 text-center">{[[rows?.length || 0, 'Campaigns'], [tot.c, 'Companies'], [tot.p, 'People'], [tot.s, 'Emails sent']].map(([n, l]) =>
          <div key={String(l)}><div className="text-2xl font-semibold">{n}</div><div className="text-[11px] text-white/75">{l}</div></div>)}</div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative"><Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search campaigns" className="text-xs border border-[#ECE4F3] rounded-lg pl-8 pr-3 py-2 w-64 bg-white" /></div>
        {[['all', 'All'], ['ai', 'AI ABM Manager'], ['manual', 'Manual']].map(([k, l]) => <button key={k} onClick={() => setSrc(k)} className={`text-xs px-3 py-1.5 rounded-full border ${src === k ? 'bg-[#530093] text-white border-[#530093]' : 'bg-white border-[#ECE4F3] text-[#1C1726]'}`}>{l}</button>)}
        <div className="flex-1" />
        <button onClick={() => onNavigate('ai-abm-manager')} className="text-xs font-semibold border border-[#530093]/40 text-[#530093] rounded-lg px-3 py-2 inline-flex items-center gap-1 bg-white"><Sparkles className="w-3.5 h-3.5" />New with AI ABM Manager</button>
        <button onClick={onCreateCampaign} className="text-xs font-semibold bg-[#530093] text-white rounded-lg px-3 py-2 inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" />New campaign</button>
      </div>
      {err && <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">{err}</div>}
      {rows === null && <div className="text-xs text-[#5E5870] inline-flex items-center gap-1"><Loader2 className="w-3.5 h-3.5 animate-spin" />Loading campaigns…</div>}
      {rows && !shown.length && <div className="text-xs bg-white border border-dashed border-[#ECE4F3] rounded-2xl p-10 text-center text-[#5E5870]">{rows.length ? 'No campaigns match.' : 'No campaigns yet. Start one with AI ABM Manager.'}</div>}

      <div className="grid md:grid-cols-2 gap-4">
        {shown.map(r => (
          <div key={r.id} onClick={() => setOpenId(r.id)} className="bg-white border border-[#ECE4F3] rounded-2xl p-5 space-y-4 cursor-pointer hover:border-[#530093]/40 hover:shadow-md transition-all">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#530093] to-[#A21094] text-white flex items-center justify-center font-bold text-lg shrink-0">{String(r.name || '?')[0].toUpperCase()}</div>
              <div className="flex-1 min-w-0"><div className="font-semibold text-[#1C1726] truncate">{r.name}</div>
                <div className="text-[11px] text-[#5E5870] truncate flex items-center gap-1">{geo(r.geography) && <><MapPin className="w-3 h-3" />{geo(r.geography)}</>}{(r.industries || []).length > 0 && <span> · {(r.industries || []).join(', ')}</span>}</div></div>
              <div className="flex flex-col items-end gap-1"><Chip tone={r.source === 'AI ABM Manager' ? 'purple' : 'grey'}>{r.source}</Chip><CheckBadge c={r.check} />{r.created_at && <span className="text-[10px] text-[#8A7F99]">{date(r.created_at)}</span>}</div>
            </div>
            {(r.products || []).length > 0 && <div className="flex flex-wrap gap-1">{r.products.map((p: string) => <Chip key={p}>{p}</Chip>)}</div>}
            <div className="grid grid-cols-4 gap-2"><Num icon={Building2} n={r.counts.companies} label="Companies" /><Num icon={Users} n={r.counts.people} label="People" /><Num icon={Mail} n={r.counts.emails_written} label="Emails" /><Num icon={Send} n={r.counts.emails_sent} label="Sent" /></div>
            <div><div className="flex justify-between text-[11px] text-[#5E5870] mb-1"><span>{r.stage}</span><span>{r.progress}%</span></div>
              <div className="h-1.5 bg-[#F3EEF8] rounded-full overflow-hidden"><div className="h-full bg-gradient-to-r from-[#530093] to-[#A21094]" style={{ width: `${r.progress}%` }} /></div></div>
          </div>))}
      </div>
    </div>
  );
}

function CampaignDetail({ id, onBack, onNavigate, onDelete }: { id: string; onBack: () => void; onNavigate: (v: string) => void; onDelete: (r: any) => void }) {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [tab, setTab] = useState<'overview' | 'companies' | 'people' | 'emails' | 'checks'>('overview');
  useEffect(() => { apiClient<any>(`/api/campaign-hub/${id}`).then(setD).catch(e => setErr(e.message)); }, [id]);
  const go = (v: string) => { try { localStorage.setItem('abm_active_campaign', id); localStorage.setItem('abm_campaign', id); } catch {} onNavigate(v); };
  if (err) return <div className="max-w-6xl mx-auto"><button onClick={onBack} className="text-xs text-[#530093] mb-3 inline-flex items-center gap-1"><ChevronLeft className="w-4 h-4" />All campaigns</button><div className="text-xs text-red-700">{err}</div></div>;
  if (!d) return <div className="text-xs text-[#5E5870] inline-flex items-center gap-1"><Loader2 className="w-3.5 h-3.5 animate-spin" />Loading…</div>;
  const c = d.campaign, p = d.plan, n = d.counts;
  const Field = ({ k, v }: { k: string; v: any }) => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length) ? null :
    <div className="py-1.5 border-b border-[#F3EEF8] flex gap-3 text-xs"><span className="w-40 shrink-0 text-[#8A7F99]">{k}</span><span className="text-[#1C1726]">{Array.isArray(v) ? v.join(', ') : String(v)}</span></div>;
  const tabs: [typeof tab, string, number | null][] = [['overview', 'Overview', null], ['companies', 'Companies', d.companies.length], ['people', 'People', d.people.length], ['emails', 'Emails', d.emails.length], ['checks', 'Rule check', null]];
  return (
    <div className="max-w-6xl mx-auto space-y-4 pb-16">
      <button onClick={onBack} className="text-xs text-[#530093] inline-flex items-center gap-1"><ChevronLeft className="w-4 h-4" />All campaigns</button>
      <div className="rounded-2xl bg-gradient-to-r from-[#530093] to-[#A21094] text-white p-6 space-y-4">
        <div className="flex flex-wrap items-start gap-3">
          <div className="flex-1 min-w-[240px]"><div className="text-xs uppercase tracking-wider text-white/70 font-semibold">{p ? 'AI ABM Manager campaign' : 'Campaign'}</div>
            <h1 className="text-2xl font-semibold mt-1">{c.name}</h1>
            <p className="text-sm text-white/80 mt-1">{[geo(c.target_geography || p?.geographies), (c.target_industries || p?.industries || []).join?.(', ')].filter(Boolean).join(' · ')}</p></div>
          <div className="flex gap-2">
            {p && <button onClick={() => go('ai-abm-manager')} className="text-xs font-semibold bg-white text-[#530093] rounded-lg px-3 py-2 inline-flex items-center gap-1"><Sparkles className="w-3.5 h-3.5" />Continue in AI ABM Manager</button>}
            <button onClick={() => onDelete({ id: c.id, name: c.name })} className="text-xs font-semibold border border-white/40 text-white rounded-lg px-3 py-2 inline-flex items-center gap-1"><Trash2 className="w-3.5 h-3.5" />Delete</button>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">{[[n.companies, 'Companies'], [n.people, 'People'], [n.people_approved, 'Approved'], [n.with_email, 'With email'], [n.emails_written, 'Emails written'], [n.emails_sent, 'Sent']].map(([v, l]) =>
          <div key={String(l)} className="bg-white/10 rounded-xl p-3"><div className="text-xl font-semibold">{v}</div><div className="text-[11px] text-white/75">{l}</div></div>)}</div>
        <div className="flex flex-wrap gap-2">{d.steps.map((s: any) => <span key={s.label} className={`text-[11px] px-2.5 py-1 rounded-full inline-flex items-center gap-1 ${s.done ? 'bg-white text-[#530093] font-semibold' : 'bg-white/10 text-white/80'}`}>{s.done ? <CheckCircle2 className="w-3 h-3" /> : <Circle className="w-3 h-3" />}{s.label}</span>)}</div>
      </div>

      <div className="flex gap-1 border-b border-[#ECE4F3]">{tabs.map(([k, l, cnt]) =>
        <button key={k} onClick={() => setTab(k)} className={`text-xs font-semibold px-4 py-2 -mb-px border-b-2 ${tab === k ? 'border-[#530093] text-[#530093]' : 'border-transparent text-[#5E5870]'}`}>{l}{cnt !== null && <span className="ml-1 text-[10px] text-[#8A7F99]">{cnt}</span>}</button>)}</div>

      {tab === 'overview' && <div className="grid md:grid-cols-2 gap-4">
        <div className="bg-white border border-[#ECE4F3] rounded-2xl p-5"><h3 className="text-sm font-semibold text-[#1C1726] mb-2 flex items-center gap-1"><Target className="w-4 h-4 text-[#530093]" />Plan</h3>
          <Field k="Goal" v={p?.objective || c.description} /><Field k="Original request" v={p?.prompt} /><Field k="Products" v={p?.preferred_products} />
          <Field k="Regions" v={p?.geographies || c.target_geography} /><Field k="Industries" v={p?.industries || c.target_industries} /><Field k="Business models" v={p?.business_models} />
          <Field k="Companies wanted" v={p?.company_count} /><Field k="Other company filters" v={p?.company_criteria} /><Field k="Contacts per company" v={p?.contacts_per_company} /><Field k="Duration (days)" v={p?.duration_days} /><Field k="Follow-ups" v={p?.follow_ups} />
          <Field k="Apollo credits" v={p ? `${p.apollo_credits_used || 0} used of ${p.apollo_credit_budget ?? 'no budget'}` : null} />
          <Field k="Launched by" v={p?.launched_by} /><Field k="Created" v={date(c.created_at)} /><Field k="Status" v={c.status} />
          {!p && <p className="text-xs text-[#8A7F99] mt-2">This campaign was created by hand, so it has no AI plan.</p>}
        </div>
        <div className="bg-white border border-[#ECE4F3] rounded-2xl p-5"><h3 className="text-sm font-semibold text-[#1C1726] mb-2">ICP</h3>
          {d.icp ? <><div className="mb-2"><Chip tone={d.icp.status === 'approved' ? 'green' : 'amber'}>{d.icp.status === 'approved' ? `Approved${d.icp.approved_by ? ` by ${d.icp.approved_by}` : ''}` : 'Not approved yet'}</Chip></div>
            <div className="text-xs text-[#8A7F99] mb-1">Job titles</div><div className="flex flex-wrap gap-1 mb-3">{d.icp.job_titles.map((t: string) => <Chip key={t}>{t}</Chip>)}</div>
            <Field k="Regions" v={d.icp.geographies} /><Field k="Industries" v={d.icp.industries} /></>
            : <p className="text-xs text-[#8A7F99]">No ICP yet.</p>}
          <button onClick={() => go('icp')} className="mt-3 text-xs text-[#530093] font-semibold inline-flex items-center gap-1">Open in ICP Builder<ExternalLink className="w-3 h-3" /></button>
        </div>
      </div>}

      {tab === 'companies' && <Table empty="No companies yet." head={['Company', 'Industry', 'Location', 'Employees', 'People', 'In list']} rows={d.companies.map((a: any) => [
        <div><b>{a.name}</b> {a.website ? <a href={a.website} target="_blank" rel="noreferrer" className="text-sky-700">{a.domain}</a> : a.domain}{a.about && <div className="text-[11px] text-[#5E5870] line-clamp-2 max-w-md">{a.about}</div>}</div>,
        a.industry || '—', a.location || '—', a.employees ?? '—', a.people, a.selected ? <Chip tone="green">Yes</Chip> : <Chip tone="grey">Removed</Chip>])}
        footer={<button onClick={() => go('company-research')} className="text-xs text-[#530093] font-semibold inline-flex items-center gap-1">Open in Company Research<ExternalLink className="w-3 h-3" /></button>} />}

      {tab === 'people' && <Table empty="No people yet." head={['First name', 'Last name', 'Job title', 'LinkedIn headline', 'Company', 'Email', 'Approved']} rows={d.people.map((x: any) => [
        <b>{x.first_name || String(x.full_name || '').split(' ')[0]}</b>, x.last_name || '—',
        <span>{x.title}{x.linkedin_url && <a href={x.linkedin_url} target="_blank" rel="noreferrer" className="block text-[#0A66C2]">LinkedIn ↗</a>}</span>,
        x.headline || '—', x.company || '—', x.email || '—', x.approved ? <Chip tone="green">Yes</Chip> : <Chip tone="amber">Waiting</Chip>])}
        footer={<button onClick={() => go('people-research')} className="text-xs text-[#530093] font-semibold inline-flex items-center gap-1">Open in People Research<ExternalLink className="w-3 h-3" /></button>} />}

      {tab === 'checks' && <RuleCheck id={id} />}
      {tab === 'emails' && <Table empty="No emails written yet." head={['To', 'Subject', 'Product', 'Approval', 'Sent']} rows={d.emails.map((e: any) => [
        <div><b>{e.to_name}</b><div className="text-[11px] text-[#5E5870]">{e.to_email || 'no email yet'} · {e.company}</div></div>, e.subject, e.solution || '—',
        e.status === 'approved' ? <Chip tone="green">Approved</Chip> : <Chip tone="amber">Waiting</Chip>,
        e.send_status === 'sent' ? <Chip tone="green">{date(e.sent_at) || 'Sent'}</Chip> : e.send_status === 'failed' ? <Chip tone="amber">Failed</Chip> : <Chip tone="grey">Not sent</Chip>])}
        footer={<button onClick={() => go('send-emails')} className="text-xs text-[#530093] font-semibold inline-flex items-center gap-1">Open in Send Emails<ExternalLink className="w-3 h-3" /></button>} />}
    </div>
  );
}

const CheckBadge = ({ c }: { c: any }) => !c ? null : c.errors ? <Chip tone="amber"><span className="text-red-700">{c.errors} rule {c.errors === 1 ? 'error' : 'errors'}</span></Chip>
  : c.warnings ? <Chip tone="amber">{c.warnings} to check</Chip> : <Chip tone="green">Rules OK</Chip>;

const STATUS: Record<string, { label: string; cls: string; icon: any }> = {
  ok: { label: 'All good', cls: 'text-emerald-700 bg-emerald-50', icon: CheckCircle2 },
  warning: { label: 'Check this', cls: 'text-amber-700 bg-amber-50', icon: AlertTriangle },
  error: { label: 'Rule broken', cls: 'text-red-700 bg-red-50', icon: XCircle },
  not_started: { label: 'Not started', cls: 'text-slate-500 bg-slate-100', icon: Circle },
};

/** Rule check: scans the whole campaign flow and lists anything missed, wrong or extra. */
function RuleCheck({ id }: { id: string }) {
  const [c, setC] = useState<any>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const run = () => { setBusy(true); setErr(''); apiClient<any>(`/api/campaign-hub/${id}/check`, { method: 'POST' }).then(r => setC(r.check)).catch(e => setErr(e.message)).finally(() => setBusy(false)); };
  useEffect(() => { run(); }, [id]);
  const s = c?.summary;
  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#ECE4F3] rounded-2xl p-5 flex flex-wrap items-center gap-4">
        <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${!s ? 'bg-[#FAF8FC]' : s.errors ? 'bg-red-50' : s.warnings ? 'bg-amber-50' : 'bg-emerald-50'}`}>
          <ShieldCheck className={`w-6 h-6 ${!s ? 'text-[#530093]' : s.errors ? 'text-red-600' : s.warnings ? 'text-amber-600' : 'text-emerald-600'}`} /></div>
        <div className="flex-1 min-w-[220px]">
          <div className="font-semibold text-[#1C1726]">{!s ? 'Checking the campaign…' : s.errors ? `${s.errors} rule ${s.errors === 1 ? 'is' : 'are'} broken` : s.warnings ? 'No broken rules, some things to check' : 'Every rule is followed'}</div>
          <div className="text-xs text-[#5E5870]">Checks every step against your rules: approved job titles only, 2 mFilterIt links per email, "Hi first name," and "Team mFilterIt", no unsubscribed people, approval before sending, credit budget.</div>
          {c && <div className="text-[11px] text-[#8A7F99] mt-1">Last checked {new Date(c.checked_at).toLocaleString()} · it also runs by itself after each step</div>}
        </div>
        {s && <div className="flex gap-4 text-center">{[[s.errors, 'Errors', 'text-red-600'], [s.warnings, 'To check', 'text-amber-600'], [`${s.steps_ok}/${s.steps}`, 'Steps OK', 'text-emerald-600']].map(([v, l, cl]) =>
          <div key={String(l)}><div className={`text-xl font-semibold ${cl}`}>{v}</div><div className="text-[10px] text-[#8A7F99]">{l}</div></div>)}</div>}
        <button onClick={run} disabled={busy} className="text-xs font-semibold bg-[#530093] text-white rounded-lg px-3 py-2 inline-flex items-center gap-1 disabled:opacity-60">{busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}Run check now</button>
      </div>
      {err && <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">{err}</div>}
      {c?.steps.map((st: any) => { const S = STATUS[st.status]; const I = S.icon; return (
        <div key={st.key} className="bg-white border border-[#ECE4F3] rounded-2xl overflow-hidden">
          <div className="px-5 py-3 flex items-center gap-3 border-b border-[#F3EEF8]">
            <span className="font-semibold text-sm text-[#1C1726] flex-1">{st.label}</span>
            {st.status !== 'not_started' && <span className="text-[11px] text-[#8A7F99]">{st.checked} checked</span>}
            <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${S.cls}`}><I className="w-3 h-3" />{S.label}</span>
          </div>
          {st.issues.length > 0 ? <ul className="divide-y divide-[#F3EEF8]">{st.issues.map((i: any, k: number) =>
            <li key={k} className="px-5 py-2 flex gap-2 text-xs">{i.level === 'error' ? <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" /> : <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />}
              <div><span className="text-[#1C1726]">{i.message}</span> <span className="text-[10px] text-[#8A7F99]">Rule: {i.rule}</span></div></li>)}</ul>
            : <div className="px-5 py-2 text-xs text-[#8A7F99]">{st.status === 'not_started' ? 'Nothing to check yet.' : 'No problems found.'}</div>}
        </div>); })}
    </div>);
}

const Table = ({ head, rows, empty, footer }: { head: string[]; rows: React.ReactNode[][]; empty: string; footer?: React.ReactNode }) => (
  <div className="bg-white border border-[#ECE4F3] rounded-2xl overflow-hidden">
    {rows.length ? <div className="overflow-x-auto"><table className="w-full text-xs"><thead className="bg-[#FAF8FC] text-[#8A7F99] text-left"><tr>{head.map(h => <th key={h} className="px-4 py-2 font-medium">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-[#F3EEF8] align-top">{r.map((c, j) => <td key={j} className="px-4 py-2">{c}</td>)}</tr>)}</tbody></table></div>
      : <div className="p-8 text-center text-xs text-[#8A7F99]">{empty}</div>}
    {footer && <div className="px-4 py-3 border-t border-[#F3EEF8]">{footer}</div>}
  </div>);
