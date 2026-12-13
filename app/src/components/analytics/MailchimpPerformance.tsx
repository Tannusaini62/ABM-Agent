import React, { useEffect, useMemo, useState } from 'react';
import { RefreshCw, Download, AlertCircle } from 'lucide-react';
import { apiClient } from '../../services/apiClient';

const pct = (v: any) => (typeof v === 'number' && isFinite(v) ? `${(v * 100).toFixed(1)}%` : '—');
const num = (v: any) => (typeof v === 'number' ? v.toLocaleString() : '—');

// All figures come from Mailchimp's /reports API for the connected account.
export function MailchimpPerformance() {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [audience, setAudience] = useState('');
  const [month, setMonth] = useState('');
  const [onlyApp, setOnlyApp] = useState(false);

  const load = async () => {
    setBusy(true); setErr('');
    try { setData(await apiClient('/api/mc/account-reports')); }
    catch (e: any) { setErr(e.message); }
    setBusy(false);
  };
  useEffect(() => { load(); }, []);

  const rows = useMemo(() => (data?.campaigns || []).filter((c: any) =>
    (!audience || c.audience_id === audience) && (!month || String(c.send_time || '').startsWith(month)) && (!onlyApp || c.prepared_in_app)), [data, audience, month, onlyApp]);

  const t = useMemo(() => {
    const sum = (k: string) => rows.reduce((s: number, r: any) => s + (r[k] || 0), 0);
    const sent = sum('emails_sent'), del = sum('delivered');
    return { campaigns: rows.length, sent, del, opens: sum('unique_opens'), clicks: sum('unique_clicks'), bounces: sum('bounces'), unsubs: sum('unsubscribed'),
      delivery: sent ? del / sent : null, open: del ? sum('unique_opens') / del : null, ctr: del ? sum('unique_clicks') / del : null, bounce: sent ? sum('bounces') / sent : null, unsub: del ? sum('unsubscribed') / del : null };
  }, [rows]);

  const byRole = useMemo(() => {
    const m: Record<string, any> = {};
    for (const r of rows.filter((x: any) => x.role)) {
      const g = m[r.role] ||= { role: r.role, campaigns: 0, sent: 0, delivered: 0, opens: 0, clicks: 0, unsubs: 0 };
      g.campaigns++; g.sent += r.emails_sent; g.delivered += r.delivered; g.opens += r.unique_opens; g.clicks += r.unique_clicks; g.unsubs += r.unsubscribed;
    }
    return Object.values(m);
  }, [rows]);

  const audiences = Array.from(new Map((data?.campaigns || []).map((c: any) => [c.audience_id, c.audience])).entries());

  const csv = () => {
    const head = ['campaign_id', 'title', 'subject', 'audience', 'send_time', 'emails_sent', 'delivered', 'unique_opens', 'open_rate', 'unique_clicks', 'click_rate', 'bounces', 'unsubscribed', 'role', 'solution'];
    const body = rows.map((r: any) => [r.id, r.title, r.subject, r.audience, r.send_time, r.emails_sent, r.delivered, r.unique_opens, r.open_rate, r.unique_clicks, r.click_rate, r.bounces, r.unsubscribed, r.role || '', r.solution || '']);
    const blob = new Blob([[head, ...body].map(r => r.map((x: any) => `"${String(x ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'mailchimp_reports.csv'; a.click();
  };

  const Kpi = ({ label, value, sub }: { label: string; value: string; sub?: string }) => (
    <div className="bg-[#FAF8FC] border border-[#ECE4F3] rounded-xl p-3">
      <div className="text-[11px] text-slate-500 font-semibold uppercase">{label}</div>
      <div className="text-xl font-bold text-[#1C1726] mt-1">{value}</div>
      {sub && <div className="text-[11px] text-slate-500">{sub}</div>}
    </div>);

  return (
    <div className="bg-white rounded-2xl border border-[#ECE4F3] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-[#1C1726]">Email campaign performance (Mailchimp)</h3>
          <p className="text-[11px] text-slate-500">Live from your Mailchimp account reports. Open rates are inflated by mail privacy protection (e.g. Apple MPP).</p>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <select value={audience} onChange={e => setAudience(e.target.value)} className="text-xs border rounded-lg px-2 py-1"><option value="">All audiences</option>{audiences.map(([id, n]) => <option key={String(id)} value={String(id)}>{String(n)}</option>)}</select>
          <input type="month" value={month} onChange={e => setMonth(e.target.value)} className="text-xs border rounded-lg px-2 py-1" />
          <label className="text-xs flex items-center gap-1"><input type="checkbox" checked={onlyApp} onChange={e => setOnlyApp(e.target.checked)} />ABM campaigns only</label>
          <button onClick={load} disabled={busy} className="text-xs border rounded-lg px-3 py-1 flex items-center gap-1"><RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />Refresh</button>
          <button onClick={csv} disabled={!rows.length} className="text-xs border rounded-lg px-3 py-1 flex items-center gap-1"><Download className="w-3.5 h-3.5" />CSV</button>
        </div>
      </div>

      {err && <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2 flex gap-2"><AlertCircle className="w-3.5 h-3.5 mt-0.5" />Could not load Mailchimp reports: {err}</div>}

      {data && (<>
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
          <Kpi label="Campaigns" value={num(t.campaigns)} />
          <Kpi label="Emails sent" value={num(t.sent)} />
          <Kpi label="Delivered" value={num(t.del)} sub={pct(t.delivery)} />
          <Kpi label="Unique opens" value={num(t.opens)} sub={pct(t.open)} />
          <Kpi label="Unique clicks" value={num(t.clicks)} sub={`CTR ${pct(t.ctr)}`} />
          <Kpi label="Bounces" value={num(t.bounces)} sub={pct(t.bounce)} />
          <Kpi label="Unsubscribes" value={num(t.unsubs)} sub={pct(t.unsub)} />
        </div>

        <div className="overflow-auto">
          <div className="text-[11px] font-semibold text-slate-500 mb-1">CAMPAIGN LEVEL</div>
          <table className="w-full text-xs">
            <thead className="text-slate-500 bg-slate-50"><tr><th className="text-left p-2">Campaign</th><th className="text-left p-2">Audience</th><th className="text-left p-2">Sent on</th><th className="p-2">Sent</th><th className="p-2">Delivered</th><th className="p-2">Open rate</th><th className="p-2">Click rate</th><th className="p-2">Unique clicks</th><th className="p-2">Bounces</th><th className="p-2">Unsubs</th></tr></thead>
            <tbody>
              {rows.map((r: any) => (
                <tr key={r.id} className="border-t">
                  <td className="p-2"><div className="font-medium text-[#1C1726]">{r.title || r.subject}</div><div className="text-[10px] text-slate-400">{r.subject}{r.role && ` · ${r.role}`}{r.solution && ` · ${r.solution}`}</div></td>
                  <td className="p-2">{r.audience}</td><td className="p-2">{r.send_time ? new Date(r.send_time).toLocaleDateString() : '—'}</td>
                  <td className="p-2 text-center">{num(r.emails_sent)}</td><td className="p-2 text-center">{num(r.delivered)}</td><td className="p-2 text-center">{pct(r.open_rate)}</td>
                  <td className="p-2 text-center">{pct(r.click_rate)}</td><td className="p-2 text-center">{num(r.unique_clicks)}</td><td className="p-2 text-center">{num(r.bounces)}</td><td className="p-2 text-center">{num(r.unsubscribed)}</td>
                </tr>))}
              {!rows.length && <tr><td colSpan={10} className="p-4 text-center text-slate-400">No sent campaigns match these filters.</td></tr>}
            </tbody>
          </table>
        </div>

        {byRole.length > 0 && (
          <div>
            <div className="text-[11px] font-semibold text-slate-500 mb-1">ROLE LEVEL — only ABM campaigns created in this app, where each campaign targets one role</div>
            <table className="w-full text-xs"><thead className="text-slate-500 bg-slate-50"><tr><th className="text-left p-2">Role</th><th className="p-2">Campaigns</th><th className="p-2">Sent</th><th className="p-2">Delivery</th><th className="p-2">Open rate</th><th className="p-2">CTR</th><th className="p-2">Unsubs</th></tr></thead>
              <tbody>{byRole.map((g: any) => <tr key={g.role} className="border-t"><td className="p-2">{g.role}</td><td className="p-2 text-center">{g.campaigns}</td><td className="p-2 text-center">{g.sent}</td><td className="p-2 text-center">{pct(g.sent ? g.delivered / g.sent : null)}</td><td className="p-2 text-center">{pct(g.delivered ? g.opens / g.delivered : null)}</td><td className="p-2 text-center">{pct(g.delivered ? g.clicks / g.delivered : null)}</td><td className="p-2 text-center">{g.unsubs}</td></tr>)}</tbody></table>
          </div>)}
      </>)}
    </div>
  );
}
