import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Circle, Loader2, ExternalLink, XCircle, ShieldCheck, Upload, ChevronDown, ChevronRight } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { DraftEditor } from '../linkedin/LinkedInEmailsView';
import { EmailPreviews } from './EmailPreviews';
import { EmailBrief } from './EmailBrief';

// The steps after launch, in order: companies (Claude or Apollo, approved) → ICP (approved job titles only) → people →
// LinkedIn details + work email (one Apollo lookup, credits once) → emails (logo + banner) → review and approve → rule check → send.
// Every step uses the same campaign records as the ICP Builder, People Research, Company Research and Send Emails pages.

type Msg = { ok: boolean; text: string } | null;
const Step = ({ n, title, done, children }: { n: number; title: string; done?: boolean; children: React.ReactNode }) => (
  <section className="bg-white rounded-2xl border border-[#ECE4F3] p-4 space-y-2">
    <h4 className="text-sm font-semibold text-[#1C1726] flex items-center gap-2">{done ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <Circle className="w-4 h-4 text-slate-300" />}{n}. {title}</h4>
    <div className="text-xs text-[#3D3850] space-y-2">{children}</div>
  </section>
);
const Btn = ({ busy, className, children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean }) => (
  <button {...rest} disabled={rest.disabled || busy} className={`text-xs font-semibold rounded-lg px-3 py-1.5 inline-flex items-center gap-1 disabled:opacity-40 ${className || 'bg-[#530093] text-white'}`}>{busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}{children}</button>
);
const Go = ({ to, label, cid, onNavigate }: { to: string; label: string; cid: string; onNavigate?: (v: string) => void }) => onNavigate ? (
  <button onClick={() => { try { localStorage.setItem('abm_active_campaign', cid); localStorage.setItem('abm_campaign', cid); } catch {} onNavigate(to); }} className="text-[#530093] font-semibold inline-flex items-center gap-0.5">{label}<ExternalLink className="w-3 h-3" /></button>
) : null;

export function CampaignFlowSteps({ planId, onNavigate }: { planId: string; onNavigate?: (v: string) => void }) {
  const [f, setF] = useState<any>(null); const [busy, setBusy] = useState(''); const [msg, setMsg] = useState<Msg>(null);
  const stopSearch = useRef(false);
  const [approver, setApproverState] = useState(() => { try { return localStorage.getItem('abm_approver') || ''; } catch { return ''; } });
  const setApprover = (v: string) => { setApproverState(v); try { localStorage.setItem('abm_approver', v); } catch {} };
  const [sel, setSel] = useState<Record<string, boolean>>({});
  const [products, setProducts] = useState<any[]>([]);
  const [pitch, setPitch] = useState<'same' | 'auto' | 'some'>('same'); const [prod, setProd] = useState<string[]>([]);
  const [outlook, setOutlook] = useState<any>(null); const [draft, setDraft] = useState<any>(null);
  const [check, setCheck] = useState<any>(null); const [esel, setEsel] = useState<Record<string, boolean>>({});
  const [each, setEach] = useState(false); const [lastKey, setLastKey] = useState('');

  const load = () => apiClient<any>(`/api/abm-manager/plans/${planId}/flow`).then(setF).catch(e => setMsg({ ok: false, text: e.message }));
  useEffect(() => { load(); apiClient<any[]>('/api/email-products').then(setProducts).catch(() => {}); apiClient('/api/integrations/outlook/status').then(setOutlook).catch(() => {}); }, [planId]);
  // The campaign runs by itself in the background, so keep the steps up to date (not while a button is working).
  useEffect(() => { if (busy) return; const t = setInterval(load, 8000); return () => clearInterval(t); }, [planId, busy]);
  // Default product = the plan's product, when it is in the email product list.
  useEffect(() => {
    if (!f || !products.length || prod.length) return;
    const n = (x: string) => String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const hit = products.find(p => (f.products || []).some((q: string) => n(p.product).includes(n(q)) || n(q).includes(n(p.product))));
    if (hit) setProd([hit.id]);
  }, [f, products]);

  const run = async (key: string, fn: () => Promise<string | void>) => {
    setBusy(key); setMsg(null); setLastKey(key);
    try { const t = await fn(); if (t) setMsg({ ok: true, text: t }); } catch (e: any) { setMsg({ ok: false, text: e.message }); }
    await load(); setBusy('');
  };
  const needApprover = () => { if (!approver.trim()) throw new Error('Enter your name as approver first (top of this section).'); };
  const rows: any[] = f?.rows || [];
  const picked = rows.filter(r => sel[r.id]); const pickedIds = picked.map(r => r.id);
  const approved = rows.filter(r => r.status === 'SELECTED');
  const toWrite = (picked.length ? picked : approved).filter(r => r.status === 'SELECTED' && !(r.draft && ['approved'].includes(r.draft.status)) && r.draft?.send_status !== 'sent');
  const allOn = rows.length > 0 && rows.every(r => sel[r.id]);

  // Apollo steps: show the credit cost first, ask, then run in batches.
  const apollo = (what: 'profiles' | 'emails') => run(what, async () => {
    const body = { what, ids: pickedIds };
    const pre: any = await apiClient(`/api/abm-manager/plans/${planId}/flow/apollo`, { method: 'POST', body: JSON.stringify(body) });
    if (!pre.count && !pre.from_database) return what === 'emails' ? `Nothing to find. ${pre.apollo_has_no_email ? `Apollo has no email for ${pre.apollo_has_no_email} person(s).` : 'Everyone already has an email.'}` : 'Everyone has already been looked up. No credits needed.';
    needApprover();
    const left = pre.credits_left == null ? 'no budget set' : `${pre.credits_left} left in this campaign's budget`;
    const dbLine = pre.from_database ? `\n${pre.from_database} person(s) were already bought before and come from the database (no credits).` : '';
    if (pre.count && !window.confirm(`${what === 'emails' ? 'Find work emails' : 'Get LinkedIn headline, company About and work email'} for ${pre.count} person(s)?\n\nThis uses about ${pre.credits} Apollo credit(s) (${left}).${dbLine}`)) return 'Cancelled. No credits used.';
    let found = 0, done = 0, credits = 0, fromDb = 0; const missing: string[] = [];
    for (let i = 0; i < 20; i++) {
      setMsg({ ok: true, text: `Working… ${done} of ${pre.count} done` });
      const r: any = await apiClient(`/api/abm-manager/plans/${planId}/flow/apollo`, { method: 'POST', body: JSON.stringify({ ...body, approver, confirm: true }) });
      found += r.emails_found || 0; done += r.enriched || 0; credits += r.credits_used || 0; fromDb += r.from_database || 0; missing.push(...(r.not_found || []));
      if (r.done) break;
    }
    return `${done} updated, ${found} email(s) found, ${credits} credit(s) used${fromDb ? `, ${fromDb} reused from the database for free` : ''}.${missing.length ? ` Apollo had nothing for: ${missing.slice(0, 8).join(', ')}${missing.length > 8 ? '…' : ''}.` : ''}`;
  });

  const write = () => run('write', async () => {
    const product = pitch === 'auto' ? '' : prod.join(',');
    if (pitch === 'same' && prod.length !== 1) throw new Error('Choose the one product to pitch to everyone.');
    if (pitch === 'some' && prod.length < 2) throw new Error('Tick two or more products, or use "Same product for everyone".');
    if (!toWrite.length) throw new Error('Nobody to write for. Approve people in step 4 first.');
    let ok = 0; const bad: string[] = [];
    for (const p of toWrite) {
      setMsg({ ok: true, text: `Writing emails… ${ok} of ${toWrite.length} (now: ${p.full_name})` });
      try { await apiClient(`/api/li-emails/${encodeURIComponent(p.id)}/write`, { method: 'POST', body: JSON.stringify({ product, case_study: 'none', links: 'one' }) }); ok++; }
      catch (e: any) { bad.push(`${p.full_name}: ${e.message}`); }
    }
    return `${ok} email(s) written.${bad.length ? ` Not written: ${bad.join('; ')}` : ''} Review and approve them in step 7.`;
  });

  // Step 8: scan the complete flow first. Sending is allowed only when the rule check finds no errors.
  const runCheck = () => run('check', async () => {
    const r: any = await apiClient(`/api/campaign-hub/${f.campaign_id}/check`, { method: 'POST' }); setCheck(r.check);
    return r.check.summary.errors ? '' : `Rule check OK${r.check.summary.warnings ? ` (${r.check.summary.warnings} thing(s) to look at, nothing blocking)` : ''}. You can send now.`;
  });
  const sendLoop = async (ids: string[]) => {
    let sent = 0, failed = 0, skipped = 0;
    for (let round = 0; round < 100; round++) {
      setMsg({ ok: true, text: `Sending… ${sent} sent` });
      let r: any;
      try { r = await apiClient('/api/li-emails/send', { method: 'POST', body: JSON.stringify({ ids }) }); }
      catch (e: any) { apiClient<any>(`/api/campaign-hub/${f.campaign_id}/check`).then(x => setCheck(x.check)).catch(() => {}); throw e; }
      sent += r.results.filter((x: any) => x.status === 'sent').length; failed += r.results.filter((x: any) => x.status === 'failed').length; skipped += r.results.filter((x: any) => x.status === 'skipped').length;
      if (r.done || !r.results.length) break;
    }
    return `Done: ${sent} sent${failed ? `, ${failed} failed` : ''}${skipped ? `, ${skipped} skipped` : ''}. Opens and clicks show in Email Analytics.`;
  };
  const sendAll = () => run('send', async () => {
    needApprover();
    const ready = rows.filter(r => r.draft && r.draft.status === 'approved' && r.email && !r.unsubscribed && r.draft.send_status !== 'sent');
    if (!ready.length) throw new Error('No approved emails with an address to send. Approve emails in step 7.');
    if (!window.confirm(`Send ${ready.length} approved email(s) from ${outlook?.mailbox || 'your Outlook'}?\n\nYou (${approver}) confirm you reviewed them. Each person gets only their own email. Unsubscribed people are skipped.`)) return 'Cancelled. Nothing sent.';
    return sendLoop(ready.map(x => x.id));
  });
  // Step 7 "OK": approve every unsent email that has an address, run the rule check (security scan of the whole
  // campaign), and send from Outlook only when the check has no errors. If it finds errors nothing is sent.
  const okAndSend = () => run('ok', async () => {
    needApprover();
    const todo = rows.filter(r => r.draft && r.draft.send_status !== 'sent' && r.email && !r.unsubscribed);
    if (!todo.length) throw new Error('No unsent emails with an address.');
    const waitingIds = todo.filter(r => r.draft.status !== 'approved').map(r => r.id);
    if (waitingIds.length) { setMsg({ ok: true, text: `Approving ${waitingIds.length} email(s)…` }); await apiClient('/api/li-emails/approve', { method: 'POST', body: JSON.stringify({ ids: waitingIds }) }); }
    setMsg({ ok: true, text: 'Running the rule check…' });
    const c: any = await apiClient(`/api/campaign-hub/${f.campaign_id}/check`, { method: 'POST' }); setCheck(c.check);
    if (c.check.summary.errors) throw new Error(`Approved, but not sent: the rule check found ${c.check.summary.errors} error(s). They are listed in step 8. Fix them and press OK again.`);
    if (!outlook?.connected) return `Approved and the rule check is OK, but Outlook is not connected. Connect Outlook in step 8 and the ${todo.length} email(s) go out automatically.`;
    const done = await sendLoop(todo.map(r => r.id));
    return `Rule check OK${c.check.summary.warnings ? ` (${c.check.summary.warnings} thing(s) to look at, nothing blocking)` : ''}. ${done}`;
  });
  const approveEmails = (ids: string[]) => run('eok', async () => {
    needApprover(); if (!ids.length) throw new Error('Tick the emails to approve.');
    const r: any = await apiClient('/api/li-emails/approve', { method: 'POST', body: JSON.stringify({ ids }) }); setEsel({}); setCheck(null);
    return `${r.approved} email(s) approved. Press OK in step 7 to run the rule check and send.`;
  });

  const openDraft = async (id: string) => { try { setDraft(await apiClient(`/api/li-emails/${encodeURIComponent(id)}`)); } catch (e: any) { setMsg({ ok: false, text: e.message }); } };
  const cid = f?.campaign_id || '';
  const nav = { cid, onNavigate };
  const pr = f?.people || {}; const dr = f?.drafts || {};
  const creditLine = useMemo(() => !f ? '' : f.credits.budget == null ? `${f.credits.used} Apollo credits used (no budget set)` : `${f.credits.used} of ${f.credits.budget} Apollo credits used`, [f]);
  if (!f) return <div className="text-xs text-slate-500">{msg ? msg.text : 'Loading campaign steps…'}</div>;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3 justify-between">
        <div><h3 className="text-sm font-semibold text-[#1C1726]">Campaign steps</h3><p className="text-[11px] text-[#5E5870]">{creditLine}{!f.apollo && ' · Apollo is not connected'}</p></div>
        <label className="text-[11px] font-semibold">Approver name<input value={approver} onChange={e => setApprover(e.target.value)} placeholder="Your name" className="block mt-1 border rounded px-2 py-1 font-normal text-xs" /></label>
      </div>
      {msg && <div className={`text-xs rounded-lg p-2 border ${msg.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'}`}>{msg.text}</div>}
      {f.named_companies > 0 && <div className="text-xs rounded-lg p-2 border border-[#530093]/30 bg-[#FAF8FC] text-[#3D3850]">
        <b>This campaign runs only on the {f.named_companies} compan{f.named_companies === 1 ? 'y' : 'ies'} you named.</b> No company search or market research runs. People {f.titles_from_prompt ? 'with the job titles you wrote in the prompt' : 'with the approved ICP job titles'} are found inside these companies with Apollo, then their LinkedIn details and work emails are looked up and their emails are written.
      </div>}
      {f.named_people > 0 && <div className="text-xs rounded-lg p-2 border border-[#530093]/30 bg-[#FAF8FC] text-[#3D3850] space-y-1">
        <div><b>This campaign runs only on the {f.named_people} people you named.</b> Steps 1 to 3 (companies, ICP, people search) are skipped. Their LinkedIn headline and company About are looked up ({f.apollo ? 'Apollo first, then a web search' : 'web search with Claude'}), then their emails are written.</div>
        <div>{rows.filter((r: any) => r.user_provided && r.headline).length} of {rows.filter((r: any) => r.user_provided).length} have a LinkedIn headline so far.
          {f.web_linkedin && <button className="ml-2 underline text-[#530093] font-semibold" onClick={() => run('liweb', async () => { let found = 0, checked = 0; for (let i = 0; i < 25; i++) { const r: any = await apiClient(`/api/abm-manager/plans/${planId}/flow/linkedin-web`, { method: 'POST', body: '{}' }); found += r.found; checked += r.checked; if (r.done || !r.checked) break; } return `LinkedIn searched for ${checked} person(s); found ${found}.`; })}>Search LinkedIn now</button>}</div>
      </div>}

      <Step n={1} title="Find companies for your product and industry" done={(f.company_list || []).some((c: any) => c.selected) && !(f.company_list || []).some((c: any) => c.needs_approval)}>
        <p><b>Find with {f.company_ai || 'AI'}</b> searches the web for <b>{f.company_target || 50}</b> real companies (50 to 2000, set in the plan) in the plan region and industries{f.company_criteria?.length ? <> that also match: <b>{f.company_criteria.join('; ')}</b></> : null}, each with <b>{f.min_employees || 100}+ employees</b>. Every company comes with the page it was found on and a page that shows its employee count; anything without them is left out. No Apollo and no credits. Approve the list, and only approved companies go to the ICP and the people search.</p>
        <div className="flex flex-wrap gap-2 items-center">
          <Btn busy={busy === 'coai'} disabled={!f.claude} title={f.claude ? '' : 'Add an OpenAI key in Settings → Integrations → All tools'} onClick={() => run('coai', async () => {
            // Each call searches for about 1 minute; keep calling until the target is reached, nothing new is found, or Stop.
            const target = f.company_target || 50; stopSearch.current = false;
            setMsg({ ok: true, text: `${f.company_ai || 'AI'} is searching the web for ${target} companies with ${f.min_employees || 100}+ employees. About 1 minute per 100 companies…` });
            let r: any = null, added = 0, searches = 0, left = 0;
            for (let i = 0; i < 60; i++) {
              r = await apiClient(`/api/abm-manager/plans/${planId}/flow/companies-ai`, { method: 'POST', body: '{}' });
              added += r.added || 0; searches += r.searches || 0; left += r.dropped?.length || 0; load();
              if (!r.more || stopSearch.current) break;
              setMsg({ ok: true, text: `Found ${r.total} of ${r.target} companies so far. Searching more… (press Stop to keep what is found)` });
            }
            return `${added} companies added, ${r.total} of ${r.target} in the list (${searches} web searches).${left ? ` ${left} left out (no source, no employee count, or under ${r.min_employees} employees).` : ''} ${stopSearch.current ? 'Stopped.' : r.total >= r.target ? 'Check them and press "Approve list".' : r.note || ''}`;
          })}>{f.claude ? `Find with ${f.company_ai || 'AI'}` : 'Find with AI (not connected)'}</Btn>
          {busy === 'coai' && <button className="text-xs underline text-red-700" onClick={() => { stopSearch.current = true; }}>Stop</button>}
          {(f.company_list || []).some((c: any) => c.needs_approval) && <Btn busy={busy === 'coapp'} onClick={() => run('coapp', async () => { needApprover(); const r: any = await apiClient(`/api/abm-manager/plans/${planId}/flow/companies/approve`, { method: 'POST', body: JSON.stringify({ approver }) }); return `${r.approved} companies approved. Next: build the ICP.`; })} className="border border-emerald-700 text-emerald-800 bg-white">Approve list ({(f.company_list || []).filter((c: any) => c.needs_approval).length})</Btn>}
          {(f.company_list || []).some((c: any) => sel['co:' + c.id]) && <>
            <Btn busy={busy === 'cokeep'} onClick={() => run('cokeep', async () => { await apiClient(`/api/abm-manager/plans/${planId}/flow/companies/select`, { method: 'POST', body: JSON.stringify({ ids: f.company_list.filter((c: any) => sel['co:' + c.id]).map((c: any) => c.id), keep: true }) }); return 'Kept.'; })} className="border border-emerald-700 text-emerald-800 bg-white">Keep ticked</Btn>
            <Btn busy={busy === 'codrop'} onClick={() => run('codrop', async () => { await apiClient(`/api/abm-manager/plans/${planId}/flow/companies/select`, { method: 'POST', body: JSON.stringify({ ids: f.company_list.filter((c: any) => sel['co:' + c.id]).map((c: any) => c.id), keep: false }) }); return 'Removed from the list.'; })} className="border border-red-200 text-red-700 bg-white">Remove ticked</Btn></>}
          <span>{(f.company_list || []).filter((c: any) => c.selected).length} approved{(f.company_list || []).some((c: any) => c.needs_approval) ? ` · ${(f.company_list || []).filter((c: any) => c.needs_approval).length} waiting` : ''}{f.search_tags?.length ? ` · searched for: ${f.search_tags.join(', ')}` : ''}</span>
          <Go to="target-accounts" label="Target Accounts" {...nav} />
        </div>
        {(f.company_list || []).length > 0 && <div className="overflow-x-auto border rounded-lg max-h-72"><table className="w-full text-[11px]">
          <thead className="bg-[#FAF8FC] text-slate-500 text-left sticky top-0"><tr><th className="p-2"></th><th>Company</th><th>Industry</th><th>Location</th><th>Employees</th><th>Found by</th><th>Why it fits</th><th>People found</th><th>Status</th></tr></thead>
          <tbody>{f.company_list.map((c: any) => <tr key={c.id} className={`border-t ${c.selected || c.needs_approval ? '' : 'opacity-50'}`}>
            <td className="p-2"><input type="checkbox" checked={!!sel['co:' + c.id]} onChange={e => setSel(x => ({ ...x, ['co:' + c.id]: e.target.checked }))} /></td>
            <td className="py-1.5"><b>{c.name}</b> {c.domain && <span className="text-slate-500">{c.domain}</span>}</td><td>{c.industry || '—'}</td><td>{c.location || '—'}</td>
            <td>{c.employees != null ? (c.employee_source_url ? <a href={c.employee_source_url} target="_blank" rel="noreferrer" className="text-[#530093] underline">{Number(c.employees).toLocaleString()} ↗</a> : Number(c.employees).toLocaleString()) : '—'}</td>
            <td>{c.source_url ? <a href={c.source_url} target="_blank" rel="noreferrer" className="text-[#530093] underline">{c.source} ↗</a> : c.source}</td><td className="max-w-[220px]">{c.reason || '—'}</td><td>{c.people}</td>
            <td>{c.selected ? <span className="text-emerald-700 font-semibold">Approved</span> : c.needs_approval ? <span className="text-amber-700">Needs approval</span> : <span className="text-slate-400">Removed</span>}</td>
          </tr>)}</tbody></table></div>}
      </Step>

      <Step n={2} title="ICP: approved job titles only" done={f.icp?.status === 'approved' && (f.icp?.locked || f.titles_in_use?.source === 'approved_icp')}>
        <p>{f.titles_from_prompt ? 'Only the job titles you wrote in the prompt are used:' : <>Only these job titles from Knowledge Base → Product-wise ICPs are used{f.products?.length ? ` (for ${f.products.join(', ')})` : ''}:</>}</p>
        {f.approved_titles.length ? <div className="flex flex-wrap gap-1">{f.approved_titles.map((t: string) => <span key={t} className="px-2 py-0.5 rounded-full bg-[#F1E8F8] text-[#530093]">{t}</span>)}</div>
          : f.titles_in_use?.source === 'approved_icp'
            ? <div className="space-y-1"><p>None for this product yet, so the job titles of the ICP approved in ICP Builder are used:</p>
                <div className="flex flex-wrap gap-1">{f.titles_in_use.titles.map((t: string) => <span key={t} className="px-2 py-0.5 rounded-full bg-[#F1E8F8] text-[#530093]">{t}</span>)}</div></div>
            : <p className="text-amber-700">No approved job titles for this product yet. Approve them in Knowledge Base → Product-wise ICPs, or approve the ICP with job titles in ICP Builder.{f.icp_products_available?.length ? ` Approved titles exist for: ${f.icp_products_available.join(', ')}.` : ''}</p>}
        <div className="flex flex-wrap gap-2 items-center">
          <Btn busy={busy === 'icp'} disabled={!f.approved_titles.length} onClick={() => run('icp', async () => { const r: any = await apiClient(`/api/abm-manager/plans/${planId}/flow/icp`, { method: 'POST', body: '{}' }); return `ICP saved with ${r.titles.length} job title(s). Approve it to continue.`; })}>{f.icp?.locked ? 'Rebuild ICP' : 'Build ICP'}</Btn>
          {f.icp?.locked && f.icp.status !== 'approved' && <Btn busy={busy === 'icpok'} onClick={() => run('icpok', async () => { needApprover(); await apiClient(`/api/campaigns/${cid}/icp/approve`, { method: 'POST', body: JSON.stringify({ approver }) }); return 'ICP approved.'; })} className="border border-emerald-700 text-emerald-800 bg-white">Approve ICP</Btn>}
          {f.icp && <span>ICP is <b>{f.icp.status}</b>{f.icp.approved_by ? ` by ${f.icp.approved_by}` : ''}.</span>}
          <Go to="icp" label="Open in ICP Builder" {...nav} />
        </div>
      </Step>

      <Step n={3} title="Find people with these job titles" done={pr.total > 0}>
        <p>Searches Apollo for people whose job title matches one of the approved titles{(f.company_list || []).some((c: any) => c.selected) ? ', only inside the companies from step 1' : ", in the plan's region"}. Searching uses no Apollo credits.</p>
        <div className="flex flex-wrap gap-2 items-center">
          <Btn busy={busy === 'find'} disabled={f.icp?.status !== 'approved' || !f.apollo} onClick={() => run('find', async () => { const r: any = await apiClient(`/api/abm-manager/plans/${planId}/flow/find-people`, { method: 'POST', body: '{}' }); return r.note || `${r.added} people added from ${r.companies} companies. ${r.title_mismatch} result(s) skipped because the job title was not on your list.`; })}>Find people</Btn>
          <span>{pr.total || 0} people in this campaign · {f.accounts} companies</span>
        </div>
      </Step>

      <Step n={4} title="Review people (they go to People Research, companies to Company Research)" done={pr.selected > 0}>
        <div className="flex flex-wrap gap-2 items-center">
          <Btn busy={busy === 'ok'} disabled={!pr.pending && !pickedIds.length} onClick={() => run('ok', async () => { needApprover(); const r: any = await apiClient(`/api/abm-manager/plans/${planId}/flow/approve-people`, { method: 'POST', body: JSON.stringify({ approver, ids: pickedIds.length ? pickedIds : undefined }) }); return `${r.updated} approved.`; })} className="border border-emerald-700 text-emerald-800 bg-white">{pickedIds.length ? `Approve selected (${pickedIds.length})` : `Approve all waiting (${pr.pending || 0})`}</Btn>
          <Btn busy={busy === 'no'} disabled={!pickedIds.length} onClick={() => run('no', async () => { needApprover(); const r: any = await apiClient(`/api/abm-manager/plans/${planId}/flow/approve-people`, { method: 'POST', body: JSON.stringify({ approver, ids: pickedIds, decision: 'reject' }) }); setSel({}); return `${r.updated} removed.`; })} className="border border-red-200 text-red-700 bg-white">Remove selected</Btn>
          <Go to="people-research" label="People Research" {...nav} /><Go to="company-research" label="Company Research" {...nav} />
        </div>
        {rows.length > 0 && <div className="overflow-x-auto border rounded-lg"><table className="w-full text-[11px]">
          <thead className="bg-[#FAF8FC] text-slate-500 text-left"><tr><th className="p-2"><input type="checkbox" checked={allOn} onChange={e => setSel(x => ({ ...x, ...Object.fromEntries(rows.map(r => [r.id, e.target.checked])) }))} /></th><th>First name</th><th>Last name</th><th>Job title</th><th>LinkedIn headline</th><th>Company</th><th>Company About</th><th>Email</th><th>Status</th><th>Email draft</th></tr></thead>
          <tbody>{rows.map(r => <tr key={r.id} className="border-t align-top">
            <td className="p-2"><input type="checkbox" checked={!!sel[r.id]} onChange={e => setSel(s => ({ ...s, [r.id]: e.target.checked }))} /></td>
            <td className="py-2 font-semibold">{r.first_name || '—'}</td>
            <td className="py-2">{r.last_name || <span className="text-slate-400" title="Apollo hides the surname until step 5">hidden</span>}</td>
            <td className="py-2">{r.title}{r.linkedin_url && <a href={r.linkedin_url} target="_blank" rel="noreferrer" className="block text-[#0A66C2]">LinkedIn ↗</a>}</td>
            <td className="py-2 max-w-[200px]">{r.headline || <span className="text-slate-400">{r.revealed ? 'not on Apollo' : 'step 5'}</span>}</td>
            <td className="py-2">{r.company}</td>
            <td className="py-2 max-w-[240px]"><span className="line-clamp-3" title={r.company_about || ''}>{r.company_about || <span className="text-slate-400">{r.revealed ? 'not on Apollo' : 'step 5'}</span>}</span></td>
            <td className="py-2">{r.email ? <>{r.email}{r.unsubscribed && <div className="text-red-600">unsubscribed</div>}</> : <span className="text-slate-400">{r.apollo_no_email ? 'Apollo has none' : 'step 5'}</span>}</td>
            <td className="py-2">{r.status === 'SELECTED' ? <span className="text-emerald-700 font-semibold">Approved</span> : <span className="text-amber-700">Waiting</span>}</td>
            <td className="py-2 pr-2">{r.draft ? <button onClick={() => openDraft(r.id)} className="text-[#530093] font-semibold">Review{r.draft.send_status === 'sent' ? ' (sent)' : r.draft.status === 'approved' ? ' (approved)' : ''}</button> : <span className="text-slate-400">—</span>}</td>
          </tr>)}</tbody></table></div>}
      </Step>

      <Step n={5} title="Get LinkedIn details and work email (credits used once)" done={pr.selected > 0 && pr.revealed >= pr.selected}>
        <p>One Apollo lookup per approved person{pickedIds.length ? ' you ticked' : ''} gets the LinkedIn headline, the company About and the work email together. About 1 credit per person, and only once: anyone already bought from Apollo before (in any campaign) is taken from the database for free. You see the cost and confirm first.</p>
        <div className="flex flex-wrap gap-2 items-center"><Btn busy={busy === 'profiles'} disabled={!pr.selected || !f.apollo} onClick={() => apollo('profiles')}>Get LinkedIn details + email</Btn>
          <span>{pr.revealed || 0} of {pr.selected || 0} approved people looked up · {pr.with_email || 0} have an email{pr.unsubscribed ? ` · ${pr.unsubscribed} unsubscribed (never emailed)` : ''}</span></div>
      </Step>

      <Step n={6} title="Write emails" done={dr.written > 0}>
        <p>Each email is written for the person's job title and LinkedIn headline. It has exactly two links, shortened with TinyURL: the product page and one related blog from mfilterit.com.</p>
        <div className="flex flex-wrap gap-3">
          {([['same', 'Same product for everyone'], ['auto', 'Best product for each person'], ['some', 'Choose a few products']] as const).map(([k, l]) =>
            <label key={k} className="flex items-center gap-1"><input type="radio" checked={pitch === k} onChange={() => { setPitch(k); if (k === 'same') setProd(p => p.slice(0, 1)); }} />{l}</label>)}
        </div>
        {pitch !== 'auto' && <div className="flex flex-wrap gap-1 max-h-40 overflow-auto border rounded-lg p-2">{products.map(p =>
          <label key={p.id} className={`px-2 py-0.5 rounded-full border cursor-pointer ${prod.includes(p.id) ? 'bg-[#530093] text-white border-[#530093]' : 'bg-white'}`}>
            <input type={pitch === 'same' ? 'radio' : 'checkbox'} className="hidden" checked={prod.includes(p.id)} onChange={() => setProd(cur => pitch === 'same' ? [p.id] : cur.includes(p.id) ? cur.filter(x => x !== p.id) : [...cur, p.id])} />{p.product}</label>)}</div>}
        <div className="flex flex-wrap gap-2 items-center">
          <Btn busy={busy === 'write'} disabled={!toWrite.length} onClick={write}>Write {toWrite.length} email(s){picked.length ? ' for selected people' : ''}</Btn>
          <span>{dr.written || 0} written · tick people in step 4 to write for only them</span>
        </div>
        <EmailImages cid={cid} onSaved={t => setMsg({ ok: true, text: t })} />
      </Step>

      <div id="abm-email-review" className="scroll-mt-4" />
      <Step n={7} title="Read the brief, then OK to check and send" done={dr.written > 0 && dr.approved >= dr.written}>
        {(() => { const ws = rows.filter(r => r.draft); const waiting = ws.filter(r => r.draft.status !== 'approved' && r.draft.send_status !== 'sent');
          const toSend = ws.filter(r => r.draft.send_status !== 'sent' && r.email && !r.unsubscribed).length;
          return <>
            <p>Here is a short brief of what was written. Press OK and the emails are approved, the rule check (security scan) runs, and if everything is OK they are sent from Outlook. If the check finds a problem, nothing is sent and the problem shows in step 8.</p>
            {ws.length > 0 && <EmailBrief cid={cid} refreshKey={`${ws.length}-${dr.approved}-${dr.sent}`} />}
            <div className="flex flex-wrap gap-2 items-center">
              <Btn busy={busy === 'ok'} disabled={!toSend || !!busy} onClick={okAndSend}><ShieldCheck className="w-3.5 h-3.5" />OK, run the rule check and send ({toSend})</Btn>
              <span>{dr.approved || 0} approved · {dr.sent || 0} sent{dr.no_email ? ` · ${dr.no_email} without an email` : ''}</span>
            </div>
            {lastKey === 'ok' && msg && <div className={`rounded-lg p-2 border ${msg.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'}`}>{msg.text}
              {!msg.ok && check?.summary.errors > 0 && check.steps.flatMap((st: any) => st.issues.filter((i: any) => i.level === 'error').map((i: any, k: number) => <div key={st.key + k} className="flex gap-1 pt-1"><XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" /><span><b>{st.label}:</b> {i.message}</span></div>))}</div>}
            {ws.length > 0 && <button onClick={() => setEach(x => !x)} className="text-[#530093] font-semibold inline-flex items-center gap-1">{each ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}See each email ({ws.length}) to edit or approve one by one</button>}
            {each && ws.length > 0 && <>
            <div className="flex flex-wrap gap-2 items-center">
              <Btn busy={busy === 'eok'} disabled={!Object.values(esel).some(Boolean)} onClick={() => approveEmails(Object.keys(esel).filter(k => esel[k]))} className="border border-emerald-700 text-emerald-800 bg-white">Approve ticked</Btn>
              <Btn busy={busy === 'eok'} disabled={!waiting.filter(r => r.email && !r.unsubscribed).length} onClick={() => approveEmails(waiting.filter(r => r.email && !r.unsubscribed).map(r => r.id))} className="border border-emerald-700 text-emerald-800 bg-white">Approve all with an address ({waiting.filter(r => r.email && !r.unsubscribed).length})</Btn>
            </div>
            {ws.length > 0 && <div className="overflow-x-auto border rounded-lg max-h-80"><table className="w-full text-[11px]">
              <thead className="bg-[#FAF8FC] text-slate-500 text-left sticky top-0"><tr><th className="p-2"></th><th>To</th><th>Email address</th><th>Subject</th><th>Product</th><th>Links</th><th>Status</th><th></th></tr></thead>
              <tbody>{ws.map(r => <tr key={r.id} className="border-t">
                <td className="p-2"><input type="checkbox" disabled={r.draft.status === 'approved' || r.draft.send_status === 'sent'} checked={!!esel[r.id]} onChange={e => setEsel(x => ({ ...x, [r.id]: e.target.checked }))} /></td>
                <td className="py-1.5 font-semibold">{r.full_name}<div className="font-normal text-slate-500">{r.company}</div></td>
                <td>{r.email ? <>{r.email}{r.unsubscribed && <div className="text-red-600">unsubscribed</div>}</> : <span className="text-amber-700">no email yet</span>}</td>
                <td className="max-w-[240px] truncate">{r.draft.subject}</td><td>{r.draft.solution || '—'}</td><td>{r.draft.links}</td>
                <td>{r.draft.send_status === 'sent' ? <span className="text-slate-500">Sent</span> : r.draft.status === 'approved' ? <span className="text-emerald-700 font-semibold">Approved</span> : <span className="text-amber-700">Needs review</span>}</td>
                <td className="pr-2"><button onClick={() => openDraft(r.id)} className="text-[#530093] font-semibold">Review</button></td>
              </tr>)}</tbody></table></div>}
            {ws.length > 0 && <div className="pt-2 space-y-2">
              <div className="font-semibold text-[#1C1726]">How each email will look when it is sent</div>
              <EmailPreviews key={`${cid}-${ws.length}-${dr.approved}`} cid={cid} onReview={openDraft} />
            </div>}
            </>}
          </>; })()}
      </Step>

      <Step n={8} title="Rule check result and Outlook" done={dr.sent > 0}>
        <p>The OK in step 7 runs this rule check by itself. It scans the whole campaign: companies, ICP, people, emails, links, UTM tags, unsubscribes and credits. If anything breaks a rule it shows here and nothing is sent. You can also run it again or send by hand here. Opens and clicks are tracked for every person.</p>
        <div className="flex flex-wrap gap-2 items-center">
          <Btn busy={busy === 'check'} onClick={runCheck} className="border border-[#530093] text-[#530093] bg-white"><ShieldCheck className="w-3.5 h-3.5" />Run rule check</Btn>
          <Btn busy={busy === 'send'} disabled={!check || check.summary.errors > 0 || !outlook?.connected || !rows.some(r => r.draft?.status === 'approved' && r.draft.send_status !== 'sent')} onClick={sendAll}>Send all approved ({rows.filter(r => r.draft?.status === 'approved' && r.draft.send_status !== 'sent' && r.email && !r.unsubscribed).length})</Btn>
          <span>{dr.sent || 0} sent{dr.failed ? ` · ${dr.failed} failed` : ''}</span>
          <Go to="email-analytics" label="Email Analytics" {...nav} />
        </div>
        {!outlook?.connected && <p className="text-amber-700">{outlook?.app_configured ? <>Outlook is not connected yet. <a href="/api/integrations/outlook/connect" className="underline font-semibold">Connect Outlook</a> and sign in with the mailbox that sends.</> : <>Outlook is not set up. Add OUTLOOK_CLIENT_ID, OUTLOOK_CLIENT_SECRET and OUTLOOK_TENANT_ID in Vercel, then connect Outlook here.</>}</p>}
        {check && (check.summary.errors > 0
          ? <div className="border border-red-200 bg-red-50 rounded-lg p-2 space-y-1"><div className="font-semibold text-red-700">{check.summary.errors} rule error(s). Fix these before sending:</div>
              {check.steps.flatMap((st: any) => st.issues.filter((i: any) => i.level === 'error').map((i: any, k: number) => <div key={st.key + k} className="flex gap-1 text-red-700"><XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" /><span><b>{st.label}:</b> {i.message}</span></div>))}</div>
          : <div className="border border-emerald-200 bg-emerald-50 rounded-lg p-2 text-emerald-800 font-semibold flex items-center gap-1"><CheckCircle2 className="w-4 h-4" />Rule check OK{check.summary.warnings ? ` · ${check.summary.warnings} thing(s) to look at in Campaigns → Rule check` : ''}. Ready to send.</div>)}
      </Step>
      {draft && <DraftEditor draft={draft} onClose={() => { setDraft(null); load(); }} />}
    </div>
  );
}

/** Logo and banner for this campaign's emails, from the image library (also used by Email Designer). */
function EmailImages({ cid, onSaved }: { cid: string; onSaved: (t: string) => void }) {
  const [assets, setAssets] = useState<any[]>([]); const [cur, setCur] = useState<{ logo_id: string | null; banner_id: string | null }>({ logo_id: null, banner_id: null });
  const [busy, setBusy] = useState(''); const [err, setErr] = useState('');
  const load = () => { apiClient<any>('/api/email-assets').then(d => setAssets(d.assets || [])).catch(() => {}); if (cid) apiClient<any>(`/api/campaigns/${cid}/email-images`).then(setCur).catch(() => {}); };
  useEffect(load, [cid]);
  const save = async (patch: any) => {
    setBusy('save'); setErr('');
    try { const r: any = await apiClient(`/api/campaigns/${cid}/email-images`, { method: 'PUT', body: JSON.stringify(patch) }); setCur(r); onSaved(`Saved. ${r.emails_updated} unsent email(s) now use these images.`); }
    catch (e: any) { setErr(e.message); } setBusy('');
  };
  const upload = (kind: 'logo' | 'banner') => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/png,image/jpeg,image/gif,image/webp';
    inp.onchange = async () => {
      const file = inp.files?.[0]; if (!file) return; setBusy(kind); setErr('');
      try {
        const b64 = await new Promise<string>((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1] || ''); fr.onerror = no; fr.readAsDataURL(file); });
        const r: any = await apiClient('/api/email-assets', { method: 'POST', body: JSON.stringify({ file_name: file.name, data_base64: b64, folder: kind === 'logo' ? 'Logos' : 'Banners' }) });
        load(); await save(kind === 'logo' ? { logo_id: r.asset.id } : { banner_id: r.asset.id });
      } catch (e: any) { setErr(e.message); } setBusy('');
    };
    inp.click();
  };
  const Pick = ({ kind, label, hint }: { kind: 'logo' | 'banner'; label: string; hint: string }) => {
    const chosen = kind === 'logo' ? cur.logo_id : cur.banner_id;
    return <div className="space-y-1"><div className="font-semibold">{label} <span className="font-normal text-slate-500">{hint}</span></div>
      <div className="flex flex-wrap gap-2">
        <button onClick={() => save(kind === 'logo' ? { logo_id: null } : { banner_id: null })} className={`h-14 px-3 rounded-lg border text-[11px] ${!chosen ? 'border-[#530093] ring-2 ring-[#530093]/30' : ''}`}>{kind === 'logo' ? 'mFilterIt logo' : 'Default banner'}</button>
        {assets.map(a => <button key={a.id} title={`${a.name} · ${a.folder}`} onClick={() => save(kind === 'logo' ? { logo_id: a.id } : { banner_id: a.id })}
          className={`h-14 w-24 rounded-lg border bg-[#F6F6F4] flex items-center justify-center overflow-hidden ${chosen === a.id ? 'border-[#530093] ring-2 ring-[#530093]/30' : ''}`}><img src={a.url} alt={a.name} className="max-h-full max-w-full object-contain" /></button>)}
        <button disabled={!!busy} onClick={() => upload(kind)} className="h-14 px-3 rounded-lg border border-dashed border-[#530093] text-[#530093] text-[11px] inline-flex items-center gap-1">{busy === kind ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}Upload</button>
      </div></div>;
  };
  return <div className="border rounded-lg p-3 space-y-3 bg-[#FAF8FC]">
    <div className="font-semibold text-[#1C1726]">Email images for this campaign</div>
    <Pick kind="logo" label="Logo" hint="(top of every email)" />
    <Pick kind="banner" label="Banner" hint="(wide image under the greeting, 1200×400 works well)" />
    <p className="text-slate-500">All images are kept in one image library (also in Email Designer). Changing a choice updates every unsent email of this campaign.</p>
    {err && <div className="text-red-700">{err}</div>}
  </div>;
}
