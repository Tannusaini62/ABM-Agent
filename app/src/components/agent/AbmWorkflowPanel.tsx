import React, { useEffect, useState } from 'react';
import { CheckCircle2, Circle, Loader2, XCircle, ShieldAlert, RotateCcw, Play, ExternalLink, ChevronDown, ChevronRight } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { AudienceSubsetPicker } from '../mailchimp/MailchimpWorkspace';

const ICON: Record<string, React.ReactNode> = {
  pending: <Circle className="w-4 h-4 text-slate-300" />,
  in_progress: <Loader2 className="w-4 h-4 text-[#530093] animate-spin" />,
  completed: <CheckCircle2 className="w-4 h-4 text-emerald-600" />,
  failed: <XCircle className="w-4 h-4 text-red-600" />,
  requires_approval: <ShieldAlert className="w-4 h-4 text-amber-600" />
};
const LABEL: Record<string, string> = { pending: 'Pending', in_progress: 'In progress', completed: 'Completed', failed: 'Failed', requires_approval: 'Requires approval' };
const Link = ({ href, children }: { href?: string | null; children: React.ReactNode }) => href ? <a href={href} target="_blank" rel="noreferrer" className="text-sky-700 hover:underline inline-flex items-center gap-0.5">{children}<ExternalLink className="w-3 h-3" /></a> : <>{children}</>;
const DECISION: Record<string, string> = { 'TARGET': 'bg-emerald-100 text-emerald-800', 'REVIEW': 'bg-amber-100 text-amber-800', 'DO NOT TARGET': 'bg-red-100 text-red-700' };
const Decision = ({ d }: { d?: string }) => d ? <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${DECISION[d] || 'bg-slate-100'}`}>{d}</span> : null;
const Btn = (p: React.ButtonHTMLAttributes<HTMLButtonElement>) => <button {...p} className={`text-xs font-semibold rounded-lg px-3 py-1.5 disabled:opacity-40 ${p.className || 'bg-[#530093] text-white'}`} />;

export function AbmWorkflowPanel({ initialId, hideStart }: { initialId?: string; hideStart?: boolean } = {}) {
  const [list, setList] = useState<any[]>([]);
  const [wf, setWf] = useState<any>(null);
  const [stages, setStages] = useState<any[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [goal, setGoal] = useState('');
  const [geo, setGeo] = useState('India');
  const [approver, setApprover] = useState(() => { try { return localStorage.getItem('abm_approver') || ''; } catch { return ''; } });
  const [sel, setSel] = useState<Record<string, string[]>>({});
  const [icpEdit, setIcpEdit] = useState('');
  const [mc, setMc] = useState<any>({ list_id: '', from_name: 'mFilterIt', reply_to: '', subset: null });
  const [lists, setLists] = useState<any[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [editing, setEditing] = useState<Record<string, any[]>>({});

  const refreshList = () => apiClient('/api/workflows').then((d: any) => setList(d.workflows || [])).catch(() => {});
  const loadWf = async (id: string) => { const d: any = await apiClient(`/api/workflows/${id}`); setWf(d.workflow); setStages(d.stages); return d.workflow; };
  useEffect(() => { if (initialId) loadWf(initialId).catch(() => {}); }, [initialId]);
  useEffect(() => { refreshList(); apiClient('/api/mailchimp/audiences').then((d: any) => setLists(d.lists || [])).catch(() => {}); }, []);
  useEffect(() => {
    if (!wf) return;
    // Embedded in the AI ABM Manager, stages run as queued background jobs: keep refreshing until cancelled.
    const busy = wf.running || wf.stages.some((s: any) => s.status === 'in_progress') || (!!hideStart && !wf.cancelled);
    if (!busy) return;
    const t = setInterval(() => loadWf(wf.id), 3000); return () => clearInterval(t);
  }, [wf]);
  useEffect(() => { const icp = wf?.stages.find((s: any) => s.key === 'icp'); if (icp?.output) setIcpEdit(JSON.stringify(icp.output, null, 2)); }, [wf?.stages?.[1]?.status]);

  const act = async (fn: () => Promise<any>, ok: string) => {
    setMsg(null);
    try { if (approver) { try { localStorage.setItem('abm_approver', approver); } catch {} } await fn(); setMsg({ ok: true, text: ok }); setTimeout(() => wf && loadWf(wf.id), 800); }
    catch (e: any) { setMsg({ ok: false, text: e.message }); }
  };
  const start = () => act(async () => { const d: any = await apiClient('/api/workflows', { method: 'POST', body: JSON.stringify({ goal, geography: geo }) }); await loadWf(d.workflow.id); setOpen('research'); setGoal(''); refreshList(); }, 'Started.');
  const approve = (key: string, body: any = {}) => act(() => apiClient(`/api/workflows/${wf.id}/stages/${key}/approve`, { method: 'POST', body: JSON.stringify({ approver, ...body }) }), 'Approved. Continuing to the next stage…');
  const retry = (key: string) => act(() => apiClient(`/api/workflows/${wf.id}/stages/${key}/retry`, { method: 'POST', body: JSON.stringify({ mailchimp: key === 'campaign' ? mc : undefined }) }), `Retrying ${key}…`);
  const toggle = (k: string, id: string) => setSel(s => ({ ...s, [k]: (s[k] || []).includes(id) ? s[k].filter(x => x !== id) : [...(s[k] || []), id] }));

  const stage = (k: string) => wf?.stages.find((s: any) => s.key === k);
  const Gate = ({ k, children }: { k: string; children?: React.ReactNode }) => stage(k)?.status === 'requires_approval' || (k === 'campaign' && stage(k)?.status === 'pending' && stage('emails')?.status === 'completed') ? (
    <div className="mt-3 border-t pt-3 flex flex-wrap gap-2 items-center">
      <input value={approver} onChange={e => setApprover(e.target.value)} placeholder="Your name (approver)" className="text-xs border rounded-lg px-2 py-1.5 w-44" />
      {children}
    </div>) : null;

  const body = (s: any) => {
    const o = s.output;
    if (s.status === 'failed') return <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded p-2">{s.error}{s.notes?.length ? <ul className="mt-1 list-disc ml-4">{s.notes.map((n: string, i: number) => <li key={i}>{n}</li>)}</ul> : null}</div>;
    if (!o) return <p className="text-xs text-slate-400">No output yet.</p>;
    switch (s.key) {
      case 'research': return (<div className="space-y-2 text-xs">
        {o.analysis && (<div className="bg-[#FAF8FC] border border-[#ECE4F3] rounded-lg p-3 space-y-1">
          <div><b>What is happening:</b> {o.analysis.whats_happening}</div>
          <div><b>Opportunity for mFilterIt:</b> {o.analysis.opportunity_for_mfilterit}</div>
          <div><b>Why target this market:</b> {o.analysis.why_target_this_market}</div>
          <div><b>Benefits of pitching:</b> {(o.analysis.benefits_of_pitching || []).join(' · ')}</div>
          <div><b>Risks:</b> {(o.analysis.risks || []).join(' · ')}</div>
          <div><b>Pitch angle:</b> {o.analysis.pitch_angle}</div>
          {o.analysis.solution_demand?.length > 0 && <div><b>Solution demand:</b> {o.analysis.solution_demand.map((x: any, i: number) => <span key={i} className="block">• {x.solution} — {x.reason} {x.sources?.[0] && <Link href={x.sources[0]}>src</Link>}</span>)}</div>}
          {o.analysis.companies_with_buying_opportunity?.length > 0 && <div><b>Companies with buying opportunity:</b> {o.analysis.companies_with_buying_opportunity.map((x: any, i: number) => <span key={i} className="block">• {x.company} — {x.reason} {x.sources?.[0] && <Link href={x.sources[0]}>src</Link>}</span>)}</div>}
        </div>)}
        {['market', 'competitors', 'campaigns', 'news'].map(t => (<div key={t}><div className="font-semibold capitalize text-[#530093]">{t}</div>
          {o.findings.filter((f: any) => f.topic === t).map((f: any, i: number) => <div key={i} className="border-l-2 pl-2 my-1"><b>{f.title}</b> — {f.summary}{f.implication && <span className="block text-[#530093]">→ {f.implication}</span>} <span className="text-slate-400">({f.published_at || 'date n/a'})</span> <Link href={f.source_url}>source</Link></div>)}
          {!o.findings.some((f: any) => f.topic === t) && <p className="text-slate-400">No sourced findings.</p>}</div>))}
        {o.ad_library_links?.length > 0 && <div><div className="font-semibold text-[#530093]">Public ad libraries (manual review)</div>{o.ad_library_links.map((a: any) => <div key={a.entity}>{a.entity}: <Link href={a.meta_ad_library}>Meta Ad Library</Link> · <Link href={a.google_ads_transparency}>Google Ads Transparency</Link></div>)}</div>}
        {o.notes?.map((n: string, i: number) => <p key={i} className="text-amber-700">{n}</p>)}
      </div>);
      case 'icp': return (<div className="text-xs space-y-2">
        {(o.segments || []).map((g: any, i: number) => (<div key={i} className="border rounded-lg p-2">
          <div className="flex items-center gap-2"><b>{g.name}</b><Decision d={g.decision} /><span className="text-slate-400">{g.industry} · {g.geography}</span></div>
          <div>{g.ideal_company_profile}</div>
          <div><b>Buying opportunity:</b> {g.buying_opportunity}</div><div><b>Benefit:</b> {g.expected_benefit}</div><div><b>Risk:</b> {g.risk}</div><div><b>Reason:</b> {g.reason}</div>
          {(g.evidence_urls || []).map((u: string) => <Link key={u} href={u}>evidence </Link>)}
        </div>))}
        <div className="text-slate-500">Edit the search filters below (they drive company discovery):</div>
        <textarea value={icpEdit} onChange={e => setIcpEdit(e.target.value)} rows={14} className="w-full font-mono text-[11px] border rounded p-2" />
        <Gate k="icp"><Btn onClick={() => { try { approve('icp', { icp: JSON.parse(icpEdit) }); } catch { setMsg({ ok: false, text: 'ICP is not valid JSON' }); } }}>Approve ICP & find companies</Btn></Gate>
      </div>);
      case 'companies': return (<div className="text-xs">
        <p className="text-slate-500 mb-1">{o.companies.length} shown of {o.apollo_total} Apollo matches. Select companies to research.</p>
        <table className="w-full"><tbody>{o.companies.map((c: any) => { const id = c.apollo_id || c.domain || c.name; return (
          <tr key={id} className="border-t align-top"><td className="p-1"><input type="checkbox" checked={(sel.companies || o.selected || []).includes(id)} onChange={() => toggle('companies', id)} /></td>
            <td className="p-1"><b>{c.name}</b> <Link href={c.website}>{c.domain}</Link><div className="text-slate-500">{c.description}</div></td>
            <td className="p-1">{c.industry}</td><td className="p-1">{c.location}</td><td className="p-1">{c.employees ?? '—'} emp.</td><td className="p-1"><Link href={c.linkedin_url}>{c.linkedin_url ? 'LinkedIn' : ''}</Link></td></tr>); })}</tbody></table>
        <Gate k="companies"><Btn disabled={!(sel.companies || []).length} onClick={() => approve('companies', { selected: sel.companies })}>Research {(sel.companies || []).length} selected</Btn></Gate>
      </div>);
      case 'intelligence': return (<div className="text-xs space-y-3">{o.records.map((r: any) => (<div key={r.company} className="border rounded p-2">
        <div className="flex items-center gap-2"><b>{r.company}</b> · {r.sector} <Decision d={r.decision} /><span className="font-bold text-[#530093]">{r.account_score}/100</span></div><p>{r.description}</p>
        {r.decision_reason && <div><b>Why:</b> {r.decision_reason}</div>}
        {(r.score_breakdown || []).map((f: any, i: number) => <div key={i} className="text-slate-600">+{f.points} {f.factor} <Link href={f.evidence_url}>src</Link></div>)}
        {(r.buying_signals || []).map((x: any, i: number) => <div key={'b' + i}>📈 {x.signal} <Link href={x.source_url}>src</Link></div>)}
        <div><b>Products:</b> {(r.products_services || []).join(', ')}</div><div><b>Model:</b> {r.business_model}</div><div><b>Competitors:</b> {(r.competitors || []).join(', ')}</div>
        {(r.public_campaigns_and_ads || []).map((x: any, i: number) => <div key={i}>📣 {x.item} <Link href={x.source_url}>src</Link></div>)}
        {(r.latest_news || []).map((x: any, i: number) => <div key={i}>📰 {x.headline} ({x.date || 'n/a'}) <Link href={x.source_url}>src</Link></div>)}
        {(r.possible_challenges || []).map((x: any, i: number) => <div key={i}>⚠ {x.challenge} <span className="text-slate-400">[{x.basis}]</span> {x.source_url && <Link href={x.source_url}>src</Link>}</div>)}
      </div>))}{o.failures?.map((f: any) => <p key={f.company} className="text-red-600">{f.company}: {f.error}</p>)}</div>);
      case 'people': return (<div className="text-xs">
        <table className="w-full"><tbody>{o.people.map((p: any) => (
          <tr key={p.id} className="border-t"><td className="p-1"><input type="checkbox" checked={(sel.people || o.selected || []).includes(p.id)} onChange={() => toggle('people', p.id)} /></td>
            <td className="p-1"><b>{p.full_name}</b>{p.name_obfuscated && <span className="text-slate-400"> (surname hidden until enrichment)</span>}</td><td className="p-1">{p.title}</td>
            <td className="p-1"><span className="px-1.5 py-0.5 rounded bg-[#530093]/10 text-[#530093]">{p.role_group}</span></td><td className="p-1">{p.company}</td>
            <td className="p-1">{p.linkedin_url ? <Link href={p.linkedin_url}>LinkedIn</Link> : <span className="text-slate-400">not returned</span>}</td>
            <td className="p-1">{p.email || <span className="text-slate-400">not revealed</span>} <span className="text-slate-400">{p.email_status}</span></td></tr>))}</tbody></table>
        {o.enrichment && <p className="mt-1 text-emerald-700">Enrichment ran {new Date(o.enrichment.ran_at).toLocaleString()}: {o.enrichment.results.filter((r: any) => r.email).length}/{o.enrichment.results.length} emails revealed.</p>}
        <Gate k="people">
          <Btn className="border border-amber-500 text-amber-700 bg-white" disabled={!(sel.people || []).length} onClick={() => act(() => apiClient(`/api/workflows/${wf.id}/enrichment/request`, { method: 'POST', body: JSON.stringify({ person_ids: sel.people, requested_by: approver }) }), 'Enrichment approval requested — approve it in the Approval Center, then click "Run approved enrichment".')}>Request Apollo enrichment (uses credits)</Btn>
          <Btn className="border bg-white text-slate-700" disabled={!(sel.people || []).length} onClick={() => { const id = prompt('Approval ID from the Approval Center'); if (id) act(() => apiClient(`/api/workflows/${wf.id}/enrichment/run`, { method: 'POST', body: JSON.stringify({ approval_id: id, person_ids: sel.people }) }), 'Enrichment finished.'); }}>Run approved enrichment</Btn>
          <Btn disabled={!(sel.people || []).length} onClick={() => approve('people', { selected: sel.people })}>Use {(sel.people || []).length} selected → fitment</Btn>
        </Gate>
      </div>);
      case 'fitment': return (<div className="text-xs space-y-2">{o.companies.map((c: any) => (<div key={c.company} className="border rounded p-2">
        <b>{c.company}</b> <Decision d={c.account_decision} /> <span className="text-slate-400">— compared against {c.solutions_considered} solutions{c.dropped_without_evidence ? `; ${c.dropped_without_evidence} dropped for lack of evidence` : ''}</span>
        {c.recommendations.map((r: any) => (<div key={r.solution} className="mt-1 pl-2 border-l-2 border-[#530093]">
          <span className={`text-[10px] font-bold mr-1 ${r === c.best_fit || c.recommendations[0] === r ? 'text-emerald-700' : 'text-slate-400'}`}>{c.recommendations[0] === r ? 'BEST FIT' : 'ALTERNATIVE'}</span>
          <b className="text-[#530093]"><Link href={r.solution_url}>{r.solution}</Link></b> <span className="text-slate-400">({r.confidence})</span>
          {r.why_suitable_prospect && <div><b>Why this prospect:</b> {r.why_suitable_prospect}</div>}
          {r.strongest_benefit && <div><b>Strongest benefit:</b> {r.strongest_benefit}</div>}
          {r.pitch_angle && <div><b>Pitch angle:</b> {r.pitch_angle}</div>}
          <div><b>Why:</b> {r.why}</div><div><b>Challenge:</b> {r.challenge_addressed}</div><div><b>Send to:</b> {(r.target_roles || []).join(', ')}</div>
          {r.evidence.map((e: any, i: number) => <div key={i} className="text-slate-600">• {e.item} <Link href={e.source_url}>src</Link></div>)}</div>))}
        {c.note && <p className="text-amber-700">{c.note}</p>}</div>))}</div>);
      case 'assets': return (<div className="text-xs space-y-2">{o.matches.map((m: any, i: number) => (<div key={i} className="border rounded p-2">
        <b>{m.company}</b> · {m.solution} · <span className="text-[#530093]">{m.role_group}</span>
        {m.product_page && <div>🔗 <Link href={m.product_page.url}>{m.product_page.title}</Link> — {m.product_page.why}</div>}
        {m.content.map((c: any) => <div key={c.doc_id + c.location}>📄 <Link href={c.url}>{c.title}</Link> ({c.type}, {c.location}) — {c.why}</div>)}
        {!m.content.length && <div className="text-slate-400">No Knowledge Base content matched.</div>}</div>))}{o.note && <p className="text-amber-700">{o.note}</p>}</div>);
      case 'emails': return (<div className="text-xs space-y-3">{o.sequences.map((q: any) => { const ed = editing[q.person_id]; return (<div key={q.person_id} className="border rounded p-2">
        <div className="flex justify-between items-center"><div><input type="checkbox" checked={(sel.emails || []).includes(q.person_id)} onChange={() => toggle('emails', q.person_id)} /> <b>{q.person}</b> — {q.title}, {q.company} <span className="px-1.5 rounded bg-[#530093]/10 text-[#530093]">{q.role_group}</span> · {q.solution} · <i>{q.status}</i></div>
          <div className="flex gap-2">
            {!ed && <button className="text-[#530093]" onClick={() => setEditing(e => ({ ...e, [q.person_id]: JSON.parse(JSON.stringify(q.emails)) }))}>Edit</button>}
            {ed && <button className="text-emerald-700 font-semibold" onClick={() => act(async () => { await apiClient(`/api/workflows/${wf.id}/sequences/${q.person_id}`, { method: 'PATCH', body: JSON.stringify({ emails: ed }) }); setEditing(e => { const c = { ...e }; delete c[q.person_id]; return c; }); }, 'Saved this person\'s sequence only.')}>Save</button>}
            <button className="text-slate-600" onClick={() => act(() => apiClient(`/api/workflows/${wf.id}/sequences/${q.person_id}`, { method: 'PATCH', body: JSON.stringify({ regenerate: true }) }), 'Regenerated this sequence.')}>Regenerate</button></div></div>
        {q.deck ? <div className="mt-1 rounded bg-[#F3ECFA] p-1.5">📎 Deck from your Google Drive: <Link href={q.deck.url}>{q.deck.title}</Link> <span className="text-slate-500">({q.deck.matched_by}; link added to emails 1 and 3)</span>
            {!q.deck.anyone_with_link && <div className="text-amber-800 mt-0.5">⚠ Prospects can't open this link yet: in Google Drive, right-click the file → Share → General access → "Anyone with the link" (Viewer).</div>}</div>
          : <div className="mt-1 text-slate-400">No deck found in your Drive for {q.solution}. Put the product name in the PPT's file or folder name.</div>}
        {(ed || q.emails).map((e: any, i: number) => (<div key={i} className="mt-2 pl-2 border-l-2">
          <div className="text-slate-500">Email {e.step} · {e.type} · day {e.delay_days}</div>
          {ed ? (<><input value={e.subject} onChange={v => { const c = [...ed]; c[i] = { ...c[i], subject: v.target.value }; setEditing(x => ({ ...x, [q.person_id]: c })); }} className="w-full border rounded px-1 py-0.5 font-semibold" />
            <textarea value={e.body} rows={5} onChange={v => { const c = [...ed]; c[i] = { ...c[i], body: v.target.value }; setEditing(x => ({ ...x, [q.person_id]: c })); }} className="w-full border rounded px-1 py-0.5 mt-1" /></>)
            : (<><div className="font-semibold">{e.subject}</div><div className="whitespace-pre-wrap">{e.body}</div></>)}
          <div className="text-[#530093]">CTA: {e.cta}</div></div>))}</div>); })}
        {o.failures?.map((f: any) => <p key={f.person} className="text-red-600">{f.person}: {f.error}</p>)}
        <Gate k="emails"><Btn disabled={!(sel.emails || []).length} onClick={() => approve('emails', { approve_person_ids: sel.emails })}>Approve {(sel.emails || []).length} sequences</Btn></Gate>
      </div>);
      case 'campaign': return (<div className="text-xs space-y-1">
        {o.drafts?.map((d: any) => <div key={d.mailchimp_campaign_id}>✉ {d.person} &lt;{d.email}&gt; → Mailchimp draft <code>{d.mailchimp_campaign_id}</code> ({d.status})</div>)}
        {o.skipped?.map((d: any) => <div key={d.person} className="text-amber-700">Skipped {d.person}: {d.reason}</div>)}
        {o.note && <p className="text-slate-500">{o.note}</p>}
        <p className="text-slate-500">Open <b>Approval Center</b> to request approval and send. Use <b>Email Designer</b> to restyle any draft.</p>
      </div>);
      case 'tracking': return (<div className="text-xs space-y-1">{o.reports.map((r: any) => <div key={r.mailchimp_campaign_id}>{r.person}: {r.report ? `sent ${r.report.emails_sent}, delivered ${r.report.delivered}, unique opens ${r.report.opens?.unique_opens}, unique clicks ${r.report.clicks?.unique_subscriber_clicks}, bounces ${(r.report.bounces?.hard_bounces || 0) + (r.report.bounces?.soft_bounces || 0)}, unsubscribed ${r.report.unsubscribed}` : <span className="text-amber-700">{r.error}</span>}</div>)}
        <p className="text-slate-400">Mailchimp data refreshed {new Date(o.refreshed_at).toLocaleString()}. Opens are affected by mail privacy protection.</p></div>);
    }
    return null;
  };

  const nextAction = () => {
    if (!wf) return null;
    const s = wf.stages.find((x: any) => ['failed', 'requires_approval', 'in_progress'].includes(x.status)) || (stage('emails')?.status === 'completed' && stage('campaign')?.status === 'pending' ? stage('campaign') : null);
    if (!s) return wf.stages.every((x: any) => x.status === 'completed' || x.key === 'tracking') ? 'All stages done. Send from the Approval Center, then refresh tracking.' : null;
    const label = stages.find((d: any) => d.key === s.key)?.label;
    if (s.status === 'in_progress') return `Working on: ${label}…`;
    if (s.status === 'failed') return `${label} failed: ${String(s.error || "").replace(/\.+$/, "")}. Fix the cause and press retry — earlier results are kept.`;
    return `${label} is ready for your review. Open it below to approve or edit.`;
  };

  return (
    <div className="flex flex-col gap-4">
      {list.length > 0 && !hideStart && (
        <select value={wf?.id || ''} onChange={e => e.target.value ? loadWf(e.target.value) : setWf(null)} className="text-xs border rounded-lg px-2 py-1.5 w-full bg-white">
          <option value="">+ New conversation</option>{list.map(w => <option key={w.id} value={w.id}>{w.goal.slice(0, 90)} · {new Date(w.created_at).toLocaleString()}</option>)}</select>)}

      <div className="bg-white rounded-2xl border-2 border-[#ECE4F3] p-5 space-y-4 min-h-[300px]">
        {!wf && (
          <div className="text-center text-sm text-slate-500 py-10">
            <div className="text-lg font-bold text-[#1C1726] mb-1">mf-engageAI</div>
            Tell me what to research. I will plan it, research the market, build an ICP, find companies and decision-makers,
            match mFilterIt solutions and draft personalised emails — pausing for your approval at each key decision.
          </div>)}
        {wf && (<>
          <div className="flex justify-end"><div className="max-w-[80%] bg-[#530093] text-white text-sm rounded-2xl rounded-br-sm px-4 py-2">{wf.goal}<div className="text-[10px] text-white/70 mt-1">{wf.geography} · {new Date(wf.created_at).toLocaleString()}</div></div></div>
          <div className="flex gap-2">
            <div className="w-8 h-8 shrink-0 rounded-full bg-[#530093]/10 text-[#530093] text-xs font-bold flex items-center justify-center">mF</div>
            <div className="flex-1 space-y-2">
              <div className="bg-[#FAF8FC] border border-[#ECE4F3] text-sm rounded-2xl rounded-tl-sm px-4 py-2">
                I'll run this as a {stages.length}-stage ABM plan: {stages.map((d: any) => d.label).join(' → ')}.
                {nextAction() && <div className="mt-1 font-semibold text-[#530093]">{nextAction()}</div>}
              </div>
              <div className="border rounded-2xl divide-y bg-white">
                {stages.map((def: any, i: number) => { const s = stage(def.key); const isOpen = open === def.key; return (
                  <div key={def.key}>
                    <button onClick={() => setOpen(isOpen ? null : def.key)} className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-[#FAF8FC]">
                      {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}{ICON[s.status]}
                      <span className="text-sm font-semibold flex-1">{i + 1}. {def.label}</span>
                      <span className="text-[11px] text-slate-500">{LABEL[s.status]}{s.approved_by && ` · approved by ${s.approved_by}`}{s.finished_at && ` · ${new Date(s.finished_at).toLocaleTimeString()}`}</span>
                      {(s.status === 'failed' || ['completed', 'requires_approval'].includes(s.status)) && !wf.running && def.key !== 'campaign' &&
                        <span onClick={e => { e.stopPropagation(); retry(def.key); }} title="Re-run this stage (earlier results are kept)" className="text-slate-400 hover:text-[#530093]"><RotateCcw className="w-3.5 h-3.5" /></span>}
                    </button>
                    {isOpen && <div className="px-6 pb-4">
                      {def.key === 'campaign' && (stage('emails')?.status === 'completed') && (
                        <div className="text-xs flex flex-wrap gap-2 mb-2">
                          <select value={mc.list_id} onChange={e => setMc({ ...mc, list_id: e.target.value })} className="border rounded-lg px-2 py-1.5"><option value="">Mailchimp audience…</option>{lists.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
                          <AudienceSubsetPicker listId={mc.list_id} value={mc.subset} onChange={s => setMc((m: any) => ({ ...m, subset: s }))} allLabel="Any contact in audience" />
                          <input value={mc.from_name} onChange={e => setMc({ ...mc, from_name: e.target.value })} placeholder="From name" className="border rounded-lg px-2 py-1.5" />
                          <input value={mc.reply_to} onChange={e => setMc({ ...mc, reply_to: e.target.value })} placeholder="Reply-to" className="border rounded-lg px-2 py-1.5" />
                        </div>)}
                      {def.key === 'campaign' && <Gate k="campaign"><Btn disabled={!mc.list_id || !mc.reply_to} onClick={() => approve('campaign', { mailchimp: mc })}>Create Mailchimp drafts</Btn></Gate>}
                      {def.key === 'tracking' && stage('campaign')?.status === 'completed' && <Btn className="border bg-white text-slate-700 mb-2" onClick={() => retry('tracking')}>Refresh Mailchimp reports</Btn>}
                      {body(s)}
                    </div>}
                  </div>); })}
              </div>
            </div>
          </div>
        </>)}
      </div>

      {msg && <div className={`text-xs rounded-lg p-2 border ${msg.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'}`}>{msg.text}</div>}

      {!hideStart && <div className="bg-white rounded-2xl border-2 border-[#ECE4F3] p-3 flex gap-2 items-end sticky bottom-2">
        <textarea value={goal} onChange={e => setGoal(e.target.value)} rows={2}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && goal.trim()) { e.preventDefault(); start(); } }}
          placeholder="Ask the ABM Agent… e.g. Research the Indian ecommerce market and identify companies mFilterIt should target (English / Hindi / Hinglish)"
          className="flex-1 text-sm border-0 focus:ring-0 resize-none p-2" />
        <input value={geo} onChange={e => setGeo(e.target.value)} title="Geography" className="text-xs border rounded-lg px-2 py-1.5 w-28" />
        <Btn disabled={!goal.trim()} onClick={start}><span className="inline-flex items-center gap-1"><Play className="w-3.5 h-3.5" />Run</span></Btn>
      </div>}
    </div>
  );
}
