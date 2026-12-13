import React, { useEffect, useMemo, useState } from 'react';
import { Search, Mail, MailOpen, MousePointerClick, Loader2 } from 'lucide-react';
import { apiClient } from '../../services/apiClient';

// The email each person got: the exact design saved with their draft (the same HTML that is sent,
// before the open image and click tracking are added), with its campaign, status, opens and clicks.
export function SentEmailsTab() {
  const [drafts, setDrafts] = useState<any[]>([]);
  const [metrics, setMetrics] = useState<Record<string, any>>({});
  const [campaigns, setCampaigns] = useState<Record<string, string>>({});
  const [camp, setCamp] = useState(''); const [show, setShow] = useState<'sent' | 'all'>('sent'); const [q, setQ] = useState('');
  const [sel, setSel] = useState<string | null>(null); const [loading, setLoading] = useState(true); const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiClient<any[]>('/api/li-emails/drafts').then(d => setDrafts(Array.isArray(d) ? d : [])),
      apiClient<any>('/api/li-emails/metrics').then(m => setMetrics(Object.fromEntries((m.recipients || []).map((r: any) => [r.id, r])))).catch(() => {}),
      apiClient<any>('/api/campaigns').then((c: any) => { const list = Array.isArray(c) ? c : c.campaigns || []; setCampaigns(Object.fromEntries(list.map((x: any) => [x.id, x.name || x.id]))); }).catch(() => {}),
    ]).catch(e => setErr(e.message)).finally(() => setLoading(false));
  }, []);

  const isSent = (d: any) => d.send_status === 'sent' || !!d.sent_at;
  const rows = useMemo(() => drafts
    .filter(d => (show === 'all' || isSent(d)) && (!camp || d.campaign_id === camp))
    .filter(d => !q || `${d.to_name} ${d.to_email} ${d.company} ${d.subject}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => String(b.sent_at || b.updated_at || '').localeCompare(String(a.sent_at || a.updated_at || ''))), [drafts, show, camp, q]);
  const cur = rows.find(d => d.id === sel) || rows[0];
  const campIds = Array.from(new Set(drafts.map(d => d.campaign_id).filter(Boolean)));
  const status = (d: any) => isSent(d) ? 'Sent' : d.send_status === 'failed' ? 'Failed' : d.status === 'approved' ? 'Approved' : 'Draft';
  const badge: Record<string, string> = { Sent: 'bg-emerald-50 text-emerald-700', Failed: 'bg-red-50 text-red-700', Approved: 'bg-blue-50 text-blue-700', Draft: 'bg-slate-100 text-slate-600' };

  if (loading) return <div className="bg-white border border-[#ECE4F3] rounded-2xl p-10 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-[#530093]" /></div>;
  return (
    <div className="grid grid-cols-12 gap-5">
      <div className="col-span-12 lg:col-span-4 bg-white border border-[#ECE4F3] rounded-2xl p-4 space-y-3 h-fit">
        <div className="grid grid-cols-2 gap-2">
          <select value={camp} onChange={e => setCamp(e.target.value)} className="col-span-2 h-9 border border-[#E4DAEE] rounded-lg px-2 text-xs">
            <option value="">All campaigns</option>{campIds.map(id => <option key={id} value={id}>{campaigns[id] || id}</option>)}
          </select>
          <div className="col-span-2 relative"><Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search name, company or subject" className="w-full h-9 border border-[#E4DAEE] rounded-lg pl-8 pr-2 text-xs" /></div>
          {(['sent', 'all'] as const).map(v => <button key={v} onClick={() => setShow(v)} className={`h-8 rounded-lg text-xs font-semibold ${show === v ? 'bg-[#530093] text-white' : 'border border-[#E4DAEE] text-slate-600'}`}>{v === 'sent' ? 'Sent only' : 'All designed'}</button>)}
        </div>
        {err && <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">{err}</div>}
        <div className="text-[11px] text-slate-500">{rows.length} email{rows.length === 1 ? '' : 's'}</div>
        <div className="max-h-[560px] overflow-auto space-y-1.5 pr-1">
          {rows.map(d => { const m = metrics[d.id] || {}; const s = status(d); return (
            <button key={d.id} onClick={() => setSel(d.id)} className={`w-full text-left rounded-xl border p-3 transition ${cur?.id === d.id ? 'border-[#530093] bg-[#FAF6FD]' : 'border-[#ECE4F3] hover:border-[#C9B3E0]'}`}>
              <div className="flex items-center justify-between gap-2"><span className="text-sm font-semibold text-[#1C1726] truncate">{d.to_name || d.to_email || 'Unknown'}</span><span className={`text-[10px] font-semibold rounded-full px-2 py-0.5 ${badge[s]}`}>{s}</span></div>
              <div className="text-[11px] text-slate-500 truncate">{d.company || '—'} · {campaigns[d.campaign_id] || 'No campaign'}</div>
              <div className="text-xs text-slate-700 truncate mt-1">{d.subject || '(no subject)'}</div>
              {isSent(d) && <div className="flex gap-3 mt-1.5 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1"><MailOpen className="w-3 h-3" />{m.opens || 0} open{m.opens === 1 ? '' : 's'}</span>
                <span className="inline-flex items-center gap-1"><MousePointerClick className="w-3 h-3" />{m.clicks || 0} click{m.clicks === 1 ? '' : 's'}</span></div>}
            </button>); })}
          {!rows.length && <div className="text-xs text-slate-400 text-center py-10">{show === 'sent' ? 'No emails sent yet. Sent emails appear here for each person.' : 'No emails designed yet.'}</div>}
        </div>
      </div>
      <div className="col-span-12 lg:col-span-8 bg-white border border-[#ECE4F3] rounded-2xl p-4 space-y-3">
        {cur ? <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0"><div className="text-xs text-slate-500">To: <b className="text-[#1C1726]">{cur.to_name}</b> {cur.to_email && `<${cur.to_email}>`}</div>
              <div className="text-base font-bold text-[#1C1726] truncate">{cur.subject}</div>
              <div className="text-[11px] text-slate-500">{cur.sent_at ? `Sent ${new Date(cur.sent_at).toLocaleString()}` : `Last changed ${cur.updated_at ? new Date(cur.updated_at).toLocaleString() : '—'}`}{cur.approved_by ? ` · approved by ${cur.approved_by}` : ''}</div></div>
            {isSent(cur) && (() => { const m = metrics[cur.id] || {}; return <div className="flex gap-2 text-[11px]">
              <span className="rounded-lg bg-[#FAF6FD] border border-[#ECE4F3] px-2 py-1"><Mail className="w-3 h-3 inline mr-1" />{m.delivered === false ? 'Bounced' : 'Delivered'}</span>
              <span className="rounded-lg bg-[#FAF6FD] border border-[#ECE4F3] px-2 py-1">{m.opened ? `Opened${m.first_opened_at ? ' ' + new Date(m.first_opened_at).toLocaleDateString() : ''}` : 'Not opened'}</span>
              <span className="rounded-lg bg-[#FAF6FD] border border-[#ECE4F3] px-2 py-1">{m.clicked ? `${m.clicks} click(s)` : 'No clicks'}</span>
              {m.replied && <span className="rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 px-2 py-1">Replied</span>}</div>; })()}
          </div>
          <div className="bg-[#F2EFF5] rounded-xl p-3 flex justify-center">
            {cur.html ? <iframe title="email" srcDoc={cur.html} sandbox="" className="bg-white rounded-lg border border-[#ECE4F3] w-full max-w-[680px]" style={{ height: 620 }} />
              : <div className="text-xs text-slate-500 py-20">This email has no design saved yet.</div>}
          </div>
        </> : <div className="text-sm text-slate-500 text-center py-24">Pick an email on the left to see its design.</div>}
      </div>
    </div>
  );
}
