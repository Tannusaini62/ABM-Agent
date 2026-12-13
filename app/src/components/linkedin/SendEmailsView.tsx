import React, { useEffect, useMemo, useState } from 'react';
import { apiClient } from '../../services/apiClient';
import { useSharedCampaign, WriteOptions, defaultOpts, optsBody, type WriteOpts } from './writeOptions';
import { DraftEditor } from './LinkedInEmailsView';

const STATUS: Record<string, string> = { sent: 'bg-green-100 text-green-800', failed: 'bg-red-100 text-red-700', pending: 'bg-amber-100 text-amber-800', sending: 'bg-blue-100 text-blue-800', skipped: 'bg-slate-100 text-slate-600' };

// All drafts in one place: select, approve, send through Outlook, see Pending / Sent / Failed.
export const SendEmailsView: React.FC<{ mode?: 'send' | 'approve' }> = ({ mode = 'send' }) => {
  const [list, setList] = useState<any[] | null>(null); const [sel, setSel] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(''); const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [outlook, setOutlook] = useState<any>(null); const [open, setOpen] = useState<any>(null); const [filter, setFilter] = useState('all');
  // Sending channel: Outlook when it is connected as the default sender, otherwise Mailchimp.
  const [channel, setChannel] = useState<'mailchimp' | 'outlook'>('mailchimp');
  const [lists, setLists] = useState<any[]>([]);
  const [mcCfg, setMcCfg] = useState(() => { try { return JSON.parse(localStorage.getItem('li_mc_cfg') || '{}'); } catch { return {}; } });
  const setCfg = (p: any) => setMcCfg((c: any) => { const n = { ...c, ...p }; try { localStorage.setItem('li_mc_cfg', JSON.stringify(n)); } catch {} return n; });
  useEffect(() => { if (mode === 'send') apiClient<any>('/api/mc/lists').then(d => setLists(d.lists || [])).catch(() => {}); }, [mode]);
  // Write drafts here: pick campaign (+ job title), write for everyone in its ICP who has no email yet.
  const [camps, wCid, setWCid] = useSharedCampaign(); const [wopts, setWopts] = useState<WriteOpts>(defaultOpts); const [people, setPeople] = useState<any[]>([]); const [title, setTitle] = useState('');
  useEffect(() => { if (wCid) apiClient<any[]>(`/api/li-emails?campaign_id=${encodeURIComponent(wCid)}`).then(setPeople).catch(() => setPeople([])); }, [wCid, list]);
  const titles = useMemo(() => Array.from(new Set(people.map(p => p.title).filter(Boolean))).sort(), [people]);
  const toWrite = people.filter(p => !p.draft && (!title || p.title === title));
  const writeAll = async () => {
    setBusy('write'); let ok = 0; const bad: string[] = [];
    for (const p of toWrite) {
      setMsg({ ok: true, t: `Writing emails… ${ok} of ${toWrite.length} done (now: ${p.full_name})` });
      try { await apiClient(`/api/li-emails/${encodeURIComponent(p.id)}/write`, { method: 'POST', body: JSON.stringify(optsBody(wopts)) }); ok++; } catch (e: any) { bad.push(`${p.full_name}: ${e.message}`); }
    }
    await load(); setBusy('');
    setMsg({ ok: !bad.length, t: `${ok} email(s) written${bad.length ? `. Could not write: ${bad.join('; ')}` : ''}. Review them below, then approve in Approval Center.` });
  };
  const load = () => apiClient<any[]>(`/api/li-emails/drafts${wCid ? `?campaign_id=${encodeURIComponent(wCid)}` : ''}`).then(setList).catch(e => setMsg({ ok: false, t: e.message }));
  // When Outlook is connected as the default sender, campaigns send through it unless someone picks Mailchimp.
  useEffect(() => { apiClient<any>('/api/integrations/outlook/status').then(o => { setOutlook(o); if (o?.connected && o.default_sender) setChannel('outlook'); }).catch(() => {}); }, []);
  useEffect(() => { setList(null); setSel({}); load(); }, [wCid]);
  const shown = useMemo(() => (list || []).filter(d => filter === 'all' || (filter === 'approved' ? d.status === 'approved' && d.send_status !== 'sent' : filter === 'not_approved' ? d.status !== 'approved' : (d.send_status || 'not sent') === filter)), [list, filter]);
  const ids = Object.keys(sel).filter(k => sel[k]);
  const allOn = shown.length > 0 && shown.every(d => sel[d.id]);
  const approve = async (on = true) => { setBusy('approve'); try { await apiClient(`/api/li-emails/${on ? 'approve' : 'unapprove'}`, { method: 'POST', body: JSON.stringify({ ids }) }); await load(); setMsg({ ok: true, t: on ? `${ids.length} email(s) approved.` : 'Approval removed.' }); } catch (e: any) { setMsg({ ok: false, t: e.message }); } setBusy(''); };
  const send = async (which: string[]) => {
    if (channel === 'outlook' && !outlook?.connected) return setMsg({ ok: false, t: 'Connect Outlook first: Settings → Integrations → Connect Outlook.' });
    if (channel === 'mailchimp' && (!mcCfg.list_id || !mcCfg.from_name || !mcCfg.reply_to)) return setMsg({ ok: false, t: 'Choose the Mailchimp audience and fill in sender name and reply-to email.' });
    const todo = (list || []).filter(d => which.includes(d.id) && d.status === 'approved' && d.send_status !== 'sent');
    if (!todo.length) return setMsg({ ok: false, t: 'Nothing to send: only APPROVED emails that are not sent yet can be sent.' });
    if (!confirm(`Send ${todo.length} personal email(s) through ${channel === 'mailchimp' ? 'Mailchimp' : outlook.mailbox}? Each person gets only their own email.`)) return;
    setBusy('send'); let sent = 0, failed = 0;
    try {
      for (let round = 0; round < 100; round++) {
        setMsg({ ok: true, t: `Sending… ${sent} sent${failed ? `, ${failed} failed` : ''}` });
        const r: any = channel === 'mailchimp'
          ? await apiClient('/api/li-emails/mailchimp-send', { method: 'POST', body: JSON.stringify({ ids: todo.map(d => d.id), list_id: mcCfg.list_id, from_name: mcCfg.from_name, reply_to: mcCfg.reply_to }) })
          : await apiClient('/api/li-emails/send', { method: 'POST', body: JSON.stringify({ ids: todo.map(d => d.id) }) });
        const skipped = r.results.filter((x: any) => x.status === 'skipped').length; if (skipped) failed += 0;
        sent += r.results.filter((x: any) => x.status === 'sent').length; failed += r.results.filter((x: any) => x.status === 'failed').length;
        await load(); if (r.done || !r.results.length) break;
      }
      setMsg({ ok: !failed, t: `Done: ${sent} sent${failed ? `, ${failed} failed (see the Status column)` : ''}.` });
    } catch (e: any) { setMsg({ ok: false, t: e.message }); }
    setBusy('');
  };
  const approvedUnsent = (list || []).filter(d => d.status === 'approved' && d.send_status !== 'sent').map(d => d.id);
  return (
    <div className="space-y-4 max-w-7xl mx-auto pb-12">
      <div className="bg-white border border-[#ECE4F3] rounded-2xl p-5 space-y-2">
        <h2 className="font-bold text-[#1C1726]">{mode === 'approve' ? 'LinkedIn emails waiting for approval' : 'Send Emails'}</h2>
        <p className="text-xs text-slate-500">{mode === 'approve' ? 'Read each personal email (Review), then tick and approve. Approved emails can then be sent from “Send Emails”.' : 'Only approved emails are sent. Each person receives only their own email. People who unsubscribed are skipped automatically.'}</p>
        {mode === 'approve' && <label className="text-xs font-semibold flex items-center gap-2">Campaign<select value={wCid} onChange={e => setWCid(e.target.value)} className="border rounded px-2 py-1 text-xs font-normal">{camps.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
        {mode === 'send' && <div className="flex flex-wrap gap-2 items-end border border-[#E6D9F2] rounded-xl p-3">
          <div className="basis-full text-xs font-semibold text-[#1C1726]">Step 1 — Write the emails <span className="font-normal text-slate-500">(one personal email per person in the campaign's ICP)</span></div>
          <label className="text-[11px] font-semibold">Campaign<select value={wCid} onChange={e => { setWCid(e.target.value); setTitle(''); }} className="block mt-1 border rounded px-2 py-1 text-xs font-normal">{camps.length === 0 && <option value="">No campaigns yet</option>}{camps.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label className="text-[11px] font-semibold">Job title<select value={title} onChange={e => setTitle(e.target.value)} className="block mt-1 border rounded px-2 py-1 text-xs font-normal"><option value="">All job titles ({people.length} people)</option>{titles.map(t => <option key={t} value={t}>{t} ({people.filter(p => p.title === t).length})</option>)}</select></label>
          <div className="basis-full"><WriteOptions value={wopts} onChange={setWopts} compact /></div>
          <button onClick={writeAll} disabled={!!busy || !toWrite.length} className="bg-[#530093] text-white rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-40">{busy === 'write' ? 'Writing…' : `Write ${toWrite.length} email(s)`}</button>
          <span className="text-[10px] text-slate-500 basis-full">{people.length === 0 ? 'No people in this campaign yet — add them in ICP Builder → Find people → Add to ICP.' : `${people.filter(p => p.draft).length} already have an email · ${people.filter(p => !p.email).length} have no email address yet (reveal their profile in ICP Builder before sending).`}</span>
        </div>}
        {mode === 'send' && <div className="flex flex-wrap gap-2 items-end bg-[#FAF8FC] border rounded-xl p-3">
          <div className="basis-full text-xs font-semibold text-[#1C1726]">Step 3 — Send <span className="font-normal text-slate-500">(after approving in Approval Center — Step 2)</span></div>
          <label className="text-[11px] font-semibold">Send through<select value={channel} onChange={e => setChannel(e.target.value as any)} className="block mt-1 border rounded px-2 py-1 text-xs font-normal"><option value="mailchimp">Mailchimp</option><option value="outlook" disabled={!outlook?.connected}>Outlook{outlook?.connected ? '' : ' (not connected yet)'}</option></select></label>
          {channel === 'mailchimp' && <>
            <label className="text-[11px] font-semibold">Mailchimp audience<select value={mcCfg.list_id || ''} onChange={e => setCfg({ list_id: e.target.value })} className="block mt-1 border rounded px-2 py-1 text-xs font-normal"><option value="">Choose…</option>{lists.map(l => <option key={l.id} value={l.id}>{l.name} ({l.stats?.member_count ?? '?'})</option>)}</select></label>
            <label className="text-[11px] font-semibold">Sender name<input value={mcCfg.from_name || ''} onChange={e => setCfg({ from_name: e.target.value })} placeholder="e.g. Tannu from mFilterIt" className="block mt-1 border rounded px-2 py-1 text-xs font-normal" /></label>
            <label className="text-[11px] font-semibold">Reply-to email<input value={mcCfg.reply_to || ''} onChange={e => setCfg({ reply_to: e.target.value })} placeholder="you@mfilterit.com" className="block mt-1 border rounded px-2 py-1 text-xs font-normal" /></label>
            <span className="text-[10px] text-slate-500 basis-full">Mailchimp can only send to people who are <b>subscribed members</b> of this audience. Others are marked “Not in your Mailchimp audience” and skipped.</span></>}
        </div>}
        <div className="flex flex-wrap gap-2 items-center">
          <select value={filter} onChange={e => setFilter(e.target.value)} className="border rounded-lg px-2 py-1.5 text-xs">
            <option value="all">All drafts</option><option value="not_approved">Waiting for approval</option><option value="approved">Approved, not sent</option><option value="sent">Sent</option><option value="failed">Failed</option><option value="pending">Pending</option></select>
          <button disabled={!ids.length || !!busy} onClick={() => approve(true)} className="border border-green-700 text-green-800 rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-40">Approve selected ({ids.length})</button>
          <button disabled={!ids.length || !!busy} onClick={() => approve(false)} className="border rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-40">Remove approval</button>
          {mode === 'send' && <><button disabled={!ids.length || !!busy} onClick={() => send(ids)} className="bg-[#530093] text-white rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-40">Send selected</button>
          <button disabled={!approvedUnsent.length || !!busy} onClick={() => send(approvedUnsent)} className="bg-[#1C1726] text-white rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-40">Send all approved ({approvedUnsent.length})</button></>}
        </div>
        {msg && <div className={`text-xs rounded-lg p-2 border ${msg.ok ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-700'}`}>{msg.t}</div>}
      </div>
      <div className="bg-white border border-[#ECE4F3] rounded-2xl overflow-x-auto">
        <table className="w-full text-xs">
          <thead><tr className="text-left text-slate-500 border-b bg-[#FAF8FC]"><th className="p-3"><input type="checkbox" checked={allOn} onChange={e => setSel(s => { const n = { ...s }; shown.forEach(d => n[d.id] = e.target.checked); return n; })} /></th><th>To</th><th>Subject</th><th>Approval</th><th>Status</th><th>Sent</th><th></th></tr></thead>
          <tbody>
            {list?.length === 0 && <tr><td colSpan={7} className="p-4 text-slate-500">No drafts yet. Write them in LinkedIn &amp; Emails.</td></tr>}
            {shown.map(d => (
              <tr key={d.id} className="border-b">
                <td className="p-3"><input type="checkbox" checked={!!sel[d.id]} onChange={e => setSel(s => ({ ...s, [d.id]: e.target.checked }))} /></td>
                <td className="py-2"><div className="font-semibold">{d.to_name}</div><div className="text-slate-500">{d.to_email || <span className="text-red-600">no email</span>} · {d.company}</div></td>
                <td className="py-2 max-w-[280px]">{d.subject}</td>
                <td>{d.status === 'approved' ? <span className="text-green-700 font-semibold">Approved</span> : <span className="text-slate-500">Waiting</span>}</td>
                <td>{d.send_status ? <span className={`rounded px-1.5 py-0.5 font-semibold ${STATUS[d.send_status] || ''}`} title={d.send_error || ''}>{d.send_status === 'sending' ? 'Sending' : d.send_status[0].toUpperCase() + d.send_status.slice(1)}</span> : <span className="text-slate-400">Not sent</span>}
                  {d.send_error && <div className="text-red-600 max-w-[200px]">{d.send_error}</div>}</td>
                <td className="text-slate-500">{d.sent_at ? new Date(d.sent_at).toLocaleString() : '—'}</td>
                <td className="text-right pr-3"><button onClick={() => setOpen(d)} className="border rounded px-2 py-1 font-semibold">Review</button></td>
              </tr>))}
          </tbody>
        </table>
      </div>
      {open && <DraftEditor draft={open} onClose={() => { setOpen(null); load(); }} />}
    </div>
  );
};
