import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Mail, MailOpen, MailX, Play, Save, Link2, FileText, Presentation, CheckCircle2, AlertTriangle } from 'lucide-react';
import { apiClient } from '../../services/apiClient';

// ABM Workflow → Mail Chain. Up to 3 emails per person in AI ABM Manager campaigns, 3 days apart.
// Opened the last email → a deeper email (how the product works, a case study, the deck link).
// Did not open → the same product pitched again from a new angle with a new number.
const fmt = (s?: string | null) => s ? new Date(s).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '';
const branchLabel = (b: string | null) => b === 'opened' ? 'Deeper: case study + deck' : b === 'not_opened' ? 'New angle + new number' : 'First email';

export function MailChainView({ onNavigate }: { onNavigate?: (view: string) => void } = {}) {
  const [d, setD] = useState<any>(null);
  const [mat, setMat] = useState<any>(null);
  const [form, setForm] = useState<any>(null);
  const [cid, setCid] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const load = async () => {
    try { const r = await apiClient<any>('/api/mail-chain/overview'); setD(r); setForm((f: any) => f || r.settings); }
    catch (e: any) { setMsg({ ok: false, t: e.message }); }
  };
  useEffect(() => { load(); apiClient<any>('/api/mail-chain/materials').then(setMat).catch(e => setMat({ error: e.message })); }, []);

  const save = async () => {
    setBusy('save'); setMsg(null);
    try { const r = await apiClient<any>('/api/mail-chain/settings', { method: 'PUT', body: JSON.stringify(form) }); setForm(r); setMsg({ ok: true, t: 'Saved. The next follow-ups use these settings.' }); await load(); }
    catch (e: any) { setMsg({ ok: false, t: e.message }); }
    setBusy('');
  };
  const run = async () => {
    setBusy('run'); setMsg(null);
    try {
      const r = await apiClient<any>('/api/mail-chain/run', { method: 'POST', body: '{}' });
      let sent = 0; const failed: string[] = [];
      if (r.to_send?.length) for (let i = 0; i < 100; i++) {
        const s = await apiClient<any>('/api/li-emails/send', { method: 'POST', body: JSON.stringify({ ids: r.to_send }) });
        sent += (s.results || []).filter((x: any) => x.status === 'sent').length; failed.push(...(s.results || []).filter((x: any) => x.status === 'failed').map((x: any) => x.error));
        if (s.done || !s.results?.length) break;
      }
      setMsg({ ok: !r.errors?.length && !failed.length, t: `${r.written?.length || 0} follow-up(s) written, ${sent} sent.${r.errors?.length ? ` Not written: ${r.errors.map((e: any) => `${e.person} (${e.error})`).join('; ')}.` : ''}${failed.length ? ` Not sent: ${failed.slice(0, 3).join('; ')}.` : ''}${!r.auto_send && r.written?.length ? ' They wait for approval in Approval Center.' : ''}` });
      await load();
    } catch (e: any) { setMsg({ ok: false, t: e.message }); }
    setBusy('');
  };

  const people = useMemo(() => (d?.people || []).filter((p: any) => !cid || p.campaign_id === cid), [d, cid]);
  const counts = useMemo(() => {
    const steps = people.flatMap((p: any) => p.steps);
    return { people: people.length, sent: steps.filter((s: any) => s.send_status === 'sent').length, opened: steps.filter((s: any) => s.opened).length,
      deeper: steps.filter((s: any) => s.branch === 'opened').length, again: steps.filter((s: any) => s.branch === 'not_opened').length,
      due: people.filter((p: any) => p.next?.action === 'write').length };
  }, [people]);

  const Step = ({ s }: { s: any }) => !s ? <span className="text-slate-300">—</span> : (
    <div className="space-y-0.5">
      <div className="flex items-center gap-1 font-semibold text-[#1C1726]">
        {s.send_status === 'sent' ? (s.opened ? <MailOpen className="w-3.5 h-3.5 text-emerald-600" /> : <Mail className="w-3.5 h-3.5 text-slate-500" />) : s.send_status === 'failed' ? <MailX className="w-3.5 h-3.5 text-red-600" /> : <Mail className="w-3.5 h-3.5 text-amber-500" />}
        {s.send_status === 'sent' ? `Sent ${fmt(s.sent_at)}` : s.send_status === 'failed' ? 'Failed' : s.status === 'approved' ? 'Approved' : 'Written'}
      </div>
      {s.send_status === 'sent' && <div className={s.opened ? 'text-emerald-700' : 'text-slate-500'}>{s.replied ? 'Replied' : s.clicked ? 'Opened + clicked' : s.opened ? 'Opened' : 'Not opened'}</div>}
      {s.step > 1 && <div className="text-[#530093]">{branchLabel(s.branch)}{s.has_case_study ? ' · case study' : ''}{s.has_deck ? ' · deck' : ''}</div>}
      <div className="text-slate-500 truncate max-w-[180px]" title={s.subject}>{s.subject}</div>
    </div>);

  return (
    <div className="space-y-4 text-xs">
      <div className="bg-white rounded-2xl border border-[#ECE4F3] p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#1C1726]">How the mail chain works</h2>
            <p className="text-[#5E5870] max-w-3xl">AI ABM Manager campaigns follow this chain by themselves. Each email is written for the person's job title, in the same style as the first email, with its own 600 × 200 brand banner and the mFilterIt logo. The chain stops when the person replies, bounces or unsubscribes. Opens by email security scanners are not counted.</p>
          </div>
          <button onClick={run} disabled={!!busy} className="bg-[#530093] text-white rounded-lg px-3 py-1.5 font-semibold inline-flex items-center gap-1.5 disabled:opacity-60">
            {busy === 'run' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}Write and send due follow-ups now</button>
        </div>
        <div className="grid md:grid-cols-3 gap-2">
          <div className="rounded-xl border border-[#ECE4F3] bg-[#FAF8FC] p-3"><div className="font-semibold text-[#1C1726]">Email 1 (day 0)</div><div className="text-[#5E5870]">The first email, written for the job title. You give one OK on the email brief, then it is sent.</div></div>
          <div className="rounded-xl border border-[#ECE4F3] bg-[#FAF8FC] p-3"><div className="font-semibold text-[#1C1726]">Email 2 (+{form?.gap_days ?? 3} days)</div>
            <div className="text-emerald-700">Opened email 1: goes deeper. How the product works (from the deck), a case study and the presentation link.</div>
            <div className="text-amber-700">Not opened: pitches the product again in a new way, with a new problem and a new number.</div></div>
          <div className="rounded-xl border border-[#ECE4F3] bg-[#FAF8FC] p-3"><div className="font-semibold text-[#1C1726]">Email 3 (+{form?.gap_days ?? 3} more days)</div><div className="text-[#5E5870]">Same rule, based on whether email 2 was opened.</div></div>
        </div>
      </div>

      {msg && <div className={`rounded-lg p-2 border ${msg.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'}`}>{msg.t}</div>}

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-[#ECE4F3] p-4 space-y-2">
          <h3 className="text-sm font-semibold text-[#1C1726]">Settings</h3>
          {!form ? <Loader2 className="w-4 h-4 animate-spin" /> : <>
            <label className="flex items-center gap-2"><input type="checkbox" checked={!!form.enabled} onChange={e => setForm({ ...form, enabled: e.target.checked })} />Mail chain on for AI ABM Manager campaigns</label>
            <label className="flex items-center gap-2">Emails per person
              <select value={form.emails} onChange={e => setForm({ ...form, emails: Number(e.target.value) })} className="border rounded px-1.5 py-1">{[1, 2, 3].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
            <label className="flex items-center gap-2">Days between emails
              <input type="number" min={1} max={30} value={form.gap_days} onChange={e => setForm({ ...form, gap_days: Number(e.target.value) })} className="border rounded px-1.5 py-1 w-16" /></label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={!!form.auto_send} onChange={e => setForm({ ...form, auto_send: e.target.checked })} />Send follow-ups by themselves (the OK on email 1's brief covers them)</label>
            <p className="text-[#8A7F99]">A campaign whose plan asks for fewer follow-ups sends fewer emails. Follow-ups are checked every 10 minutes.</p>
            <button onClick={save} disabled={!!busy} className="border border-[#530093] text-[#530093] rounded-lg px-3 py-1.5 font-semibold inline-flex items-center gap-1.5">{busy === 'save' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}Save</button>
          </>}
        </div>
        <div className="bg-white rounded-2xl border border-[#ECE4F3] p-4 space-y-2">
          <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold text-[#1C1726]">Case studies and decks</h3>
            {onNavigate && <button onClick={() => onNavigate('knowledge-base')} className="text-[#530093] font-semibold inline-flex items-center gap-1"><Link2 className="w-3.5 h-3.5" />Open Knowledge Base</button>}</div>
          <p className="text-[#5E5870]">The deeper email (for people who opened) uses the case studies and product presentations in Knowledge Base. To pull them from Google Drive: Knowledge Base → paste your Drive folder link → Import. Or upload the PPT/PDF files there. Put "case study" in a case study's file name so it is found.</p>
          {!mat ? <Loader2 className="w-4 h-4 animate-spin" /> : mat.error ? <div className="text-red-700">{mat.error}</div> : <>
            <div className="flex flex-wrap gap-3">
              <span className={`inline-flex items-center gap-1 ${mat.drive_connected ? 'text-emerald-700' : 'text-amber-700'}`}>{mat.drive_connected ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}Google Drive {mat.drive_connected ? 'connected' : 'not connected (Settings → Integrations)'}</span>
              <span className="inline-flex items-center gap-1"><Presentation className="w-3.5 h-3.5" />{mat.decks} deck(s)</span>
              <span className="inline-flex items-center gap-1"><FileText className="w-3.5 h-3.5" />{mat.case_studies} case stud{mat.case_studies === 1 ? 'y' : 'ies'}</span>
            </div>
            {(mat.products || []).length > 0 && <table className="w-full"><thead className="text-left text-slate-500"><tr><th className="py-1">Product in your campaigns</th><th>Deck</th><th>Case study</th></tr></thead>
              <tbody>{mat.products.map((p: any) => <tr key={p.product} className="border-t align-top">
                <td className="py-1 font-semibold">{p.product}</td>
                <td>{p.deck ? <a href={p.deck.url} target="_blank" rel="noreferrer" className="text-[#530093] underline">{p.deck.title}</a> : <span className="text-amber-700">None found</span>}{p.deck && !p.deck.anyone_with_link && <div className="text-amber-700">Only people in your company can open it. Share it as "Anyone with the link" so prospects can.</div>}</td>
                <td>{p.case_study ? (p.case_study.url ? <a href={p.case_study.url} target="_blank" rel="noreferrer" className="text-[#530093] underline">{p.case_study.title}</a> : <span>{p.case_study.title} <span className="text-slate-500">(used as text, no link)</span></span>) : <span className="text-amber-700">None found</span>}</td>
              </tr>)}</tbody></table>}
          </>}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-[#ECE4F3] p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#1C1726]">People in the chain</h3>
          <select value={cid} onChange={e => setCid(e.target.value)} className="border rounded-lg px-2 py-1.5">
            <option value="">All AI ABM Manager campaigns</option>
            {(d?.campaigns || []).map((c: any) => <option key={c.campaign_id} value={c.campaign_id}>{c.name} ({c.emails} email{c.emails === 1 ? '' : 's'}{c.paused ? ', paused' : ''})</option>)}
          </select>
        </div>
        {d && <div className="flex flex-wrap gap-4 text-[#5E5870]"><span><b>{counts.people}</b> people</span><span><b>{counts.sent}</b> emails sent</span><span><b>{counts.opened}</b> opened</span><span><b>{counts.deeper}</b> deeper follow-ups</span><span><b>{counts.again}</b> new-angle follow-ups</span><span><b>{counts.due}</b> due now</span></div>}
        {!d ? <div className="inline-flex items-center gap-1 text-[#5E5870]"><Loader2 className="w-3.5 h-3.5 animate-spin" />Loading…</div>
          : !people.length ? <div className="text-[#5E5870]">Nobody in a mail chain yet. People join when their first email in an AI ABM Manager campaign is written.</div>
          : <div className="overflow-x-auto"><table className="w-full">
            <thead className="text-left text-slate-500 bg-[#FAF8FC]"><tr><th className="p-2">Person</th><th className="p-2">Email 1</th><th className="p-2">Email 2</th><th className="p-2">Email 3</th><th className="p-2">Next</th></tr></thead>
            <tbody>{people.map((p: any) => <tr key={p.person_id} className="border-t align-top">
              <td className="p-2"><div className="font-semibold text-[#1C1726]">{p.name}</div><div className="text-slate-500">{p.title}{p.company ? `, ${p.company}` : ''}</div><div className="text-slate-400">{p.product}</div></td>
              {[1, 2, 3].map(n => <td key={n} className="p-2">{n > p.emails ? <span className="text-slate-300">Off</span> : <Step s={p.steps.find((s: any) => s.step === n)} />}</td>)}
              <td className="p-2 text-[#5E5870] max-w-[220px]">{p.next?.action === 'write' ? <span className="text-[#530093] font-semibold">Email {p.next.step} due now ({branchLabel(p.next.branch)})</span>
                : p.next?.action === 'wait' ? <>Email {p.next.step} on {fmt(p.next.due_at)}<div className="text-slate-400">{p.next.branch === 'opened' ? 'Will go deeper (email was opened)' : 'Will use a new angle unless they open it first'}</div></>
                : p.next?.action === 'send' ? `Email ${p.next.step} is written and waiting to be sent` : p.next?.reason}</td>
            </tr>)}</tbody></table></div>}
      </div>
    </div>
  );
}
