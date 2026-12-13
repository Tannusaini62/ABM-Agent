import React, { useEffect, useState } from 'react';
import { apiClient } from '../../services/apiClient';

// [key, simple name, short help, how it is counted (shown when you click the card)]
const CARDS: [string, string, string, string][] = [
  ['sent', 'Emails sent', 'People we emailed', 'People whose personal email was handed to Mailchimp or Outlook and accepted. Each person counts once, even if they got two emails.'],
  ['delivered', 'Reached the inbox', 'Sent and did not bounce', 'Emails sent minus emails that bounced back (wrong address, full mailbox, blocked). For Mailchimp this comes from Mailchimp\'s report.'],
  ['delivery_rate', 'Delivery rate', '% of sent that reached the inbox', 'Reached the inbox ÷ Emails sent × 100. Example: 6 reached out of 6 sent = 100%.'],
  ['opened', 'Opened', 'People who opened the email', 'A tiny invisible image in the email loads when the person opens it, and a click on a link also counts as opened. Each person is counted once even if they open many times. Only works while the app has a public address. Approximate: some mail apps load it automatically (counts too many), others block it (counts too few).'],
  ['open_rate', 'Open rate', '% of people who opened', 'Opened ÷ Reached the inbox × 100. Example: 4 opened out of 6 = 66.7%.'],
  ['clicked', 'Clicked prospects', 'People who clicked a link', 'Each link in the email is a tracked link. When the person clicks it we count it, then send them to the page. Each person is counted once here; see "Clicked prospects" below for every click. Not counted: email security scanners (clicks seconds after sending, several links at once, scanner software) and clicks by people signed in to this app (your own tests). Only works while the app has a public address.'],
  ['click_rate', 'Click rate (CTR)', '% of people who clicked', 'Clicked prospects ÷ Reached the inbox × 100. Example: 1 clicked out of 6 = 16.7%.'],
  ['replies', 'Replies', 'People who wrote back', 'Counted from the Outlook inbox (a reply from the same address or in the same email thread). Mailchimp does not count replies: they arrive in your reply-to inbox.'],
  ['bounce_rate', 'Bounce rate', '% that bounced back', 'Bounced ÷ Emails sent × 100. Keep this under 2%; higher means the email list has bad addresses.'],
  ['failed', 'Not sent', 'Could not be sent', 'Emails our system could not hand over, e.g. person not in the Mailchimp audience, not subscribed, or no email address.'],
  ['unsubscribed', 'Unsubscribed', 'Asked not to get emails', 'People who clicked "unsubscribe". They are never emailed again by this tool.'],
];
const isPct = (k: string) => k.endsWith('_rate');

// embedded + campaignId: shows one campaign's numbers inside another page (AI ABM Manager), without the
// campaign picker and the "All campaigns" overview.
export const EmailAnalyticsView: React.FC<{ campaignId?: string; embedded?: boolean }> = ({ campaignId, embedded } = {}) => {
  const [campaigns, setCampaigns] = useState<any[]>([]); const [cid, setCid] = useState(campaignId || '');
  const [all, setAll] = useState<any>(null); const [open, setOpen] = useState(!!embedded);
  const [m, setM] = useState<any>(null); const [cp, setCp] = useState<any[] | null>(null); const [help, setHelp] = useState<any>(null); const [openRow, setOpenRow] = useState(''); const [lk, setLk] = useState<any>(null); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  const load = () => apiClient<any>(`/api/li-emails/metrics${cid ? `?campaign_id=${encodeURIComponent(cid)}` : ''}`).then(setM).catch(e => setMsg(e.message));
  const loadAll = () => apiClient<any>('/api/li-emails/metrics').then(setAll).catch(() => {});
  useEffect(() => { apiClient<any[]>('/api/campaigns').then(setCampaigns).catch(() => {}); loadAll(); }, []);
  const loadLinks = () => apiClient<any>(`/api/short-links/stats${cid ? `?campaign_id=${encodeURIComponent(cid)}` : ''}`).then(setLk).catch(() => {});
  const loadClicks = () => apiClient<any[]>(`/api/li-emails/clicked-prospects${cid ? `?campaign_id=${encodeURIComponent(cid)}` : ''}`).then(setCp).catch(() => setCp([]));
  useEffect(() => { load(); loadLinks(); loadClicks(); }, [cid]);
  const check = async () => {
    setBusy(true); setMsg(''); const parts: string[] = [];
    try { const r: any = await apiClient('/api/li-emails/mailchimp-refresh', { method: 'POST' }); parts.push(`Mailchimp reports updated for ${r.refreshed} email(s)`); } catch (e: any) { parts.push(`Mailchimp: ${e.message}`); }
    try { const r: any = await apiClient('/api/li-emails/check-inbox', { method: 'POST' }); parts.push(`Outlook inbox: ${r.replies} repl${r.replies === 1 ? 'y' : 'ies'}, ${r.bounces} bounce(s)`); } catch { /* Outlook not connected */ }
    setMsg(parts.join(' · ')); await load(); await loadLinks(); await loadClicks(); await loadAll(); setBusy(false);
  };
  // Embedded: show the saved numbers straight away; "Update numbers" fetches the latest from Outlook / Mailchimp.
  useEffect(() => { if (!embedded) check(); }, []);
  const name = (id: string) => campaigns.find(c => c.id === id)?.name || (id === 'none' ? 'No campaign' : id);
  const t = m?.totals || {};
  const T = all?.totals || {};
  const camps: any[] = all?.campaigns || [];
  const Bar = ({ v, c }: { v: number; c: string }) => <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden"><div className={`h-full ${c}`} style={{ width: `${Math.min(100, Number(v) || 0)}%` }} /></div>;
  const overview = (
    <div className="space-y-5 max-w-7xl mx-auto pb-12">
      <div className="rounded-2xl p-6 bg-gradient-to-r from-[#530093] to-[#7B2CBF] text-white flex flex-wrap gap-6 items-center justify-between">
        <div><h2 className="text-xl font-bold">Email Analytics</h2><p className="text-xs text-white/80">How your personal emails are doing, campaign by campaign.</p></div>
        <div className="flex flex-wrap gap-6">{[['Emails sent', T.sent], ['Open rate', `${T.open_rate ?? 0}%`], ['Click rate', `${T.click_rate ?? 0}%`], ['Replies', T.replies]].map(([l, v]) =>
          <div key={String(l)}><div className="text-3xl font-bold font-mono">{v ?? 0}</div><div className="text-[11px] text-white/80">{l}</div></div>)}</div>
        <button onClick={check} disabled={busy} className="bg-white text-[#530093] rounded-lg px-4 py-2 text-xs font-bold disabled:opacity-60">{busy ? 'Updating…' : '↻ Update numbers'}</button>
      </div>
      {msg && <div className="text-xs bg-white border rounded-lg p-2">{msg}</div>}
      <h3 className="font-bold text-[#1C1726]">Campaigns</h3>
      {camps.length === 0 && <div className="bg-white border rounded-2xl p-6 text-sm text-slate-500">No emails sent yet. Send some from “Send Emails” and they’ll show here.</div>}
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {camps.map((c: any) => <div key={c.campaign_id} className="bg-white border border-[#ECE4F3] rounded-2xl p-5 space-y-4 hover:shadow-md transition-shadow">
          <div className="flex justify-between items-start gap-2"><div><div className="font-bold text-[#1C1726]">{name(c.campaign_id)}</div><div className="text-[11px] text-slate-500">{c.sent} emails sent · {c.delivered} reached the inbox</div></div>
            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${c.sent ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{c.sent ? 'Running' : 'Not started'}</span></div>
          <div className="grid grid-cols-3 gap-3 text-center">{[['Opened', `${c.open_rate}%`], ['Clicked', `${c.click_rate}%`], ['Replied', c.replies]].map(([l, v]) =>
            <div key={String(l)} className="bg-[#FAF8FC] rounded-xl py-2"><div className="text-lg font-bold font-mono text-[#530093]">{v}</div><div className="text-[10px] text-slate-500">{l}</div></div>)}</div>
          <div className="space-y-2 text-[11px] text-slate-500">
            <div><div className="flex justify-between"><span>Open rate</span><span>{c.open_rate}%</span></div><Bar v={c.open_rate} c="bg-[#530093]" /></div>
            <div><div className="flex justify-between"><span>Click rate</span><span>{c.click_rate}%</span></div><Bar v={c.click_rate} c="bg-emerald-500" /></div>
            <div><div className="flex justify-between"><span>Bounce rate</span><span>{c.bounce_rate}%</span></div><Bar v={c.bounce_rate} c="bg-red-400" /></div>
          </div>
          <button onClick={() => { setCid(c.campaign_id === 'none' ? '' : c.campaign_id); setOpen(true); window.scrollTo({ top: 0 }); }} className="w-full bg-[#530093] text-white rounded-lg py-2 text-xs font-bold">See analytics →</button>
        </div>)}
      </div>
    </div>
  );
  if (!open) return overview;
  return (
    <div className={embedded ? '' : 'max-w-7xl mx-auto'}>
    <div className={embedded ? 'space-y-4' : 'space-y-4 pb-12'}>
      {embedded ? <div className="flex flex-wrap gap-2 items-center justify-between">
        <p className="text-xs text-slate-500">Emails sent, delivered, opened, clicked and replied for this campaign only.</p>
        <button onClick={check} disabled={busy} className="bg-[#530093] text-white rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50">{busy ? 'Updating…' : 'Update numbers'}</button>
      </div> : <div className="flex flex-wrap gap-2 items-center justify-between">
        <div><button onClick={() => setOpen(false)} className="mb-2 inline-flex items-center gap-1 border border-[#ECE4F3] bg-white rounded-lg px-3 py-1.5 text-xs text-[#530093] font-semibold hover:border-[#530093]">← All campaigns</button><h2 className="font-bold text-[#1C1726] text-lg">{cid ? name(cid) : 'All campaigns'}: analytics</h2><p className="text-xs text-slate-500">Personal emails sent from “Send Emails” (through Mailchimp or Outlook).</p></div>

        <div className="flex gap-2 items-center">
          <select value={cid} onChange={e => setCid(e.target.value)} className="border rounded-lg px-2 py-1.5 text-xs"><option value="">All campaigns</option>{campaigns.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <button onClick={check} disabled={busy} className="bg-[#530093] text-white rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50">{busy ? 'Updating…' : 'Update numbers'}</button>
        </div>
      </div>}
      {msg && <div className="text-xs bg-white border rounded-lg p-2">{msg}</div>}
      {(m?.tracking && !m.tracking.public || t.untracked > 0) && <div className="text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-lg p-3 space-y-1">
        {t.untracked > 0 && <div><b>{t.untracked} of {t.sent} people</b> were emailed while the app address was private, so their opens and clicks cannot be counted (the links still go to mfilterit.com). Replies, bounces and unsubscribes are still counted from the Outlook inbox.</div>}
        {m?.tracking && !m.tracking.public && <div>{m.tracking.note}</div>}
      </div>}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
        {CARDS.map(([k, label, d, how]) => <button key={k} onClick={() => setHelp({ label, how, value: `${t[k] ?? 0}${isPct(k) ? '%' : ''}` })} title="Click to see how this is counted" className="text-left bg-white border border-[#ECE4F3] rounded-xl p-4 hover:border-[#530093]"><div className="text-[11px] text-slate-500 flex justify-between">{label}<span className="text-[#530093]">ⓘ</span></div><div className="text-2xl font-bold font-mono">{t[k] ?? 0}{isPct(k) ? '%' : ''}</div><div className="text-[10px] text-slate-400">{d}</div></button>)}
        {(() => { const sent = (m?.people || m?.recipients || []).filter((r: any) => r.delivered && r.tracked !== false); const notOpened = sent.filter((r: any) => !r.opened).length; const openedNoClick = sent.filter((r: any) => r.opened && !r.clicked).length;
          return <>{[['Not opened yet', notOpened, 'Reached the inbox but not opened', 'People whose email reached the inbox but has not been opened (as far as tracking can tell). Good people to follow up with.'],
            ['Opened, no click', openedNoClick, 'Read it but did not click', 'People who opened the email but did not click any link. Interested but not convinced: a short follow-up often works.']].map(([l, v, d, how]) =>
            <button key={String(l)} onClick={() => setHelp({ label: l, how, value: v })} className="text-left bg-white border border-[#ECE4F3] rounded-xl p-4 hover:border-[#530093]"><div className="text-[11px] text-slate-500 flex justify-between">{l}<span className="text-[#530093]">ⓘ</span></div><div className="text-2xl font-bold font-mono">{v}</div><div className="text-[10px] text-slate-400">{d}</div></button>)}</>; })()}
      </div>
      {help && <div className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center p-4" onClick={() => setHelp(null)}>
        <div className="bg-white rounded-2xl p-5 max-w-md space-y-2" onClick={e => e.stopPropagation()}>
          <div className="flex justify-between items-start"><h3 className="font-bold">{help.label}: <span className="font-mono text-[#530093]">{help.value}</span></h3><button onClick={() => setHelp(null)} className="text-xl text-slate-400">×</button></div>
          <div className="text-xs font-semibold text-slate-500">How we count this</div><p className="text-sm text-slate-700">{help.how}</p>
        </div></div>}
      <p className="text-[10px] text-slate-400">Click any card to see how it is counted. *Opens are approximate in every email tool (some mail apps open emails automatically, others block tracking). For emails sent through Mailchimp, opens, clicks, bounces and unsubscribes come from Mailchimp's own report; replies go to the reply-to inbox and are not counted by Mailchimp.</p>
      <div className="bg-white border border-[#ECE4F3] rounded-2xl overflow-x-auto">
        <div className="p-3 flex flex-wrap gap-3 items-baseline"><span className="font-semibold text-sm">Clicked prospects</span>
          <span className="text-xs text-slate-500">Who clicked, which link, when, and how many times. Click a row to see every link.</span></div>
        <table className="w-full text-xs"><thead><tr className="text-left text-slate-500 border-b bg-[#FAF8FC]"><th className="p-2">Prospect</th><th>Links clicked</th><th>Total clicks</th><th>First click</th><th>Last click</th><th>Most-clicked link</th></tr></thead>
          <tbody>{cp === null && <tr><td colSpan={6} className="p-3 text-slate-500">Loading…</td></tr>}
            {cp?.length === 0 && <tr><td colSpan={6} className="p-3 text-slate-500">No clicks yet. Click "Update numbers" to fetch the latest from Mailchimp.</td></tr>}
            {cp?.map(r => <React.Fragment key={r.id}>
              <tr onClick={() => setOpenRow(openRow === r.id ? '' : r.id)} className="border-b cursor-pointer hover:bg-[#FAF8FC]">
                <td className="p-2"><b>{openRow === r.id ? '▾' : '▸'} {r.name}</b><div className="text-slate-500">{r.title ? `${r.title} · ` : ''}{r.company || r.email}</div></td>
                <td>{r.links.length}</td><td className="font-bold">{r.total_clicks}</td>
                <td>{r.first_click ? new Date(r.first_click).toLocaleString() : '—'}</td><td>{r.last_click ? new Date(r.last_click).toLocaleString() : '—'}</td>
                <td className="max-w-[240px] truncate">{r.links[0]?.title}</td></tr>
              {openRow === r.id && <tr className="border-b bg-[#FAF8FC]"><td colSpan={6} className="p-2">
                <table className="w-full"><thead><tr className="text-left text-slate-500"><th className="p-1">Link</th><th>Type</th><th>Times clicked</th><th>First click</th><th>Last click</th></tr></thead>
                  <tbody>{r.links.map((l: any) => <tr key={l.url}><td className="p-1 max-w-[320px] truncate"><a href={l.url} target="_blank" rel="noreferrer" className="text-[#530093] underline">{l.title}</a></td><td>{String(l.type).replace('_', ' ')}</td><td className="font-bold">{l.clicks}</td>
                    <td>{l.first_at ? new Date(l.first_at).toLocaleString() : '—'}</td><td>{l.last_at ? new Date(l.last_at).toLocaleString() : '—'}</td></tr>)}</tbody></table></td></tr>}
            </React.Fragment>)}</tbody></table>
      </div>
      {m?.campaigns?.length > 0 && <div className="bg-white border border-[#ECE4F3] rounded-2xl overflow-x-auto"><div className="p-3 font-semibold text-sm">By campaign</div>
        <table className="w-full text-xs"><thead><tr className="text-left text-slate-500 border-b bg-[#FAF8FC]"><th className="p-2">Campaign</th><th>Sent</th><th>Delivered</th><th>Open rate</th><th>Click rate</th><th>Replies</th><th>Bounce rate</th><th>Failed</th><th>Unsubscribed</th></tr></thead>
          <tbody>{m.campaigns.map((c: any) => <tr key={c.campaign_id} className="border-b"><td className="p-2 font-semibold">{name(c.campaign_id)}</td><td>{c.sent}</td><td>{c.delivered} ({c.delivery_rate}%)</td><td>{c.open_rate}%</td><td>{c.click_rate}%</td><td>{c.replies}</td><td>{c.bounce_rate}%</td><td>{c.failed}</td><td>{c.unsubscribed}</td></tr>)}</tbody></table></div>}
      <div className="bg-white border border-[#ECE4F3] rounded-2xl overflow-x-auto"><div className="p-3 font-semibold text-sm">By person</div>
        <table className="w-full text-xs"><thead><tr className="text-left text-slate-500 border-b bg-[#FAF8FC]"><th className="p-2">Person</th><th>Status</th><th>Delivered</th><th>Opened</th><th>First opened</th><th>Clicked</th><th>Which links</th><th>Replied</th><th>Bounced</th><th>Unsubscribed</th><th>Sent at</th></tr></thead>
          <tbody>{(m?.people || m?.recipients || []).length === 0 && <tr><td colSpan={11} className="p-3 text-slate-500">Nothing sent yet.</td></tr>}
            {(m?.people || m?.recipients || []).map((r: any) => { const y = (v: any) => v ? '✓' : '—'; return <tr key={r.id} className="border-b"><td className="p-2"><b>{r.name}</b><div className="text-slate-500">{r.email} · {r.company}</div></td><td>{r.status}{r.error && <div className="text-red-600">{r.error}</div>}</td><td>{y(r.delivered)}</td><td>{r.opened ? `✓ (${r.opens})` : '—'}</td><td className="text-slate-500">{r.first_opened_at ? new Date(r.first_opened_at).toLocaleString() : '—'}</td><td>{r.clicked ? `✓ (${r.clicks})` : '—'}</td>
              <td className="max-w-[260px]">{(r.links || []).length ? (r.links as any[]).map(l => <div key={l.url} title={`Last click ${new Date(l.last_at).toLocaleString()}`}>{l.label} <b>×{l.clicks}</b></div>) : '—'}</td><td>{y(r.replied)}</td><td>{y(r.bounced)}</td><td>{y(r.unsubscribed)}</td><td className="text-slate-500">{r.sent_at ? new Date(r.sent_at).toLocaleString() : '—'}</td></tr>; })}</tbody></table></div>
      <div className="bg-white border border-[#ECE4F3] rounded-2xl overflow-x-auto">
        <div className="p-3 flex flex-wrap gap-4 items-baseline"><span className="font-semibold text-sm">Link clicks (short links)</span>
          <span className="text-xs text-slate-500">Counted by our own short links — works for Mailchimp and Outlook. Security scanners are ignored.</span>
          <span className="text-xs"><b>{lk?.total_clicks ?? 0}</b> clicks · <b>{lk?.people_clicked ?? 0}</b> people clicked</span></div>
        <table className="w-full text-xs"><thead><tr className="text-left text-slate-500 border-b bg-[#FAF8FC]"><th className="p-2">Person</th><th>Link</th><th>Type</th><th>Clicks</th><th>Last click</th><th>Short link</th></tr></thead>
          <tbody>{(lk?.links || []).length === 0 && <tr><td colSpan={6} className="p-3 text-slate-500">No sent emails with short links yet.</td></tr>}
            {(lk?.links || []).map((r: any) => <tr key={r.code} className="border-b"><td className="p-2"><b>{r.to_name}</b><div className="text-slate-500">{r.company}</div></td>
              <td className="max-w-[260px] truncate"><a href={r.url} target="_blank" rel="noreferrer" className="text-[#530093] underline">{r.title || r.url}</a></td><td>{r.link_type}</td>
              <td className="font-bold">{r.clicks}</td><td>{r.last_click_at ? new Date(r.last_click_at).toLocaleString() : '—'}</td><td className="font-mono text-slate-500">/s/{r.code}</td></tr>)}</tbody></table>
      </div>
    </div>
    </div>
  );
};
