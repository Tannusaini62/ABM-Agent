import React, { useEffect, useState } from 'react';
import { Upload, Loader2 } from 'lucide-react';
import { apiClient } from '../../services/apiClient';

// The two lists the email writer uses, kept in the database:
//  - Product numbers (website data points): paragraph 1 of every email quotes one number for the pitched product.
//  - Live clients: for a bank / BFSI prospect, paragraph 2 names one live client (a bank first).
// Upload a new .xlsx or .csv to replace a list.
export function EmailListsView() {
  const [d, setD] = useState<any>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState('');
  const [q, setQ] = useState('');
  const load = () => apiClient<any>('/api/email-lists').then(setD).catch(e => setMsg({ ok: false, t: e.message }));
  useEffect(() => { load(); }, []);
  const upload = async (kind: 'data-points' | 'live-clients', f: File | undefined) => {
    if (!f) return; setBusy(kind); setMsg(null);
    try {
      const b64 = await new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => bad(new Error('Could not read the file')); r.readAsDataURL(f); });
      const r = await apiClient<any>(`/api/email-lists/${kind}`, { method: 'PUT', body: JSON.stringify({ file_base64: b64, filename: f.name }) });
      setMsg({ ok: true, t: `${r.count} ${kind === 'data-points' ? 'product numbers' : 'live clients'} saved from ${f.name}. New emails use them from now on.` }); await load();
    } catch (e: any) { setMsg({ ok: false, t: e.message }); }
    setBusy('');
  };
  const up = (k: string) => d?.uploads?.find((u: any) => u.id === k);
  const match = (s: string) => !q || s.toLowerCase().includes(q.toLowerCase());
  const Card = ({ kind, title, help, children }: { kind: 'data-points' | 'live-clients'; title: string; help: string; children: React.ReactNode }) => (
    <div className="bg-white rounded-2xl border border-[#ECE4F3] p-4 space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div><h3 className="text-sm font-semibold text-[#1C1726]">{title}</h3><p className="text-xs text-[#5E5870] max-w-xl">{help}</p>
          {up(kind) && <p className="text-[11px] text-[#8A7F99]">Last upload: {up(kind).filename || 'rows'} ({up(kind).count}) on {new Date(up(kind).at).toLocaleString()}{up(kind).by ? ` by ${up(kind).by}` : ''}</p>}</div>
        <label className="bg-[#530093] text-white rounded-lg px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
          {busy === kind ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}Replace with a new file
          <input type="file" accept=".xlsx,.xls,.csv" className="hidden" disabled={!!busy} onChange={e => { upload(kind, e.target.files?.[0]); e.target.value = ''; }} /></label>
      </div>
      <div className="max-h-80 overflow-auto border border-[#F0EDF5] rounded-lg">{children}</div>
    </div>);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[#5E5870]">The email writer uses these two lists. Every email quotes one number for the product it pitches. Emails to a bank or other BFSI company name one live client (company name only).</p>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search both lists" className="text-xs border rounded-lg px-2 py-1.5 w-56" />
      </div>
      {msg && <div className={`text-xs rounded-lg p-2 border ${msg.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'}`}>{msg.t}</div>}
      {!d ? <div className="text-xs text-[#5E5870] inline-flex items-center gap-1"><Loader2 className="w-3.5 h-3.5 animate-spin" />Loading…</div> : <>
        <Card kind="data-points" title={`Product numbers (${d.data_points.length})`} help='Sheet with a "Data point" column (the number and what it means) and a "Product mapping" column (which product it belongs to).'>
          <table className="w-full text-xs"><thead className="bg-[#FAF8FC] sticky top-0"><tr><th className="text-left p-2">Number</th><th className="text-left p-2">Data point</th><th className="text-left p-2">Product</th></tr></thead>
            <tbody>{d.data_points.filter((p: any) => match(p.text + ' ' + p.products)).map((p: any) => <tr key={p.id} className="border-t border-[#F0EDF5]"><td className="p-2 font-semibold whitespace-nowrap">{p.number}</td><td className="p-2">{p.text}</td><td className="p-2 text-[#5E5870]">{p.products}</td></tr>)}</tbody></table>
        </Card>
        <Card kind="live-clients" title={`Live clients (${d.live_clients.length})`} help='Sheet with a "Deal Name" column (Company_Product_Country) or "Company" and "Product" columns. Only rows whose Stage says Live are kept. Deal amounts and owner emails are not stored.'>
          <table className="w-full text-xs"><thead className="bg-[#FAF8FC] sticky top-0"><tr><th className="text-left p-2">Company</th><th className="text-left p-2">Product</th><th className="text-left p-2">Country</th><th className="text-left p-2">Type</th></tr></thead>
            <tbody>{d.live_clients.filter((c: any) => match(`${c.company} ${c.product} ${c.country}`)).map((c: any) => <tr key={c.id} className="border-t border-[#F0EDF5]"><td className="p-2 font-semibold">{c.company}{c.contact_name ? <span className="font-normal text-[#5E5870]"> · {c.contact_name}</span> : null}</td><td className="p-2">{c.product}</td><td className="p-2">{c.country}</td><td className="p-2">{c.is_bank ? 'Bank' : c.is_bfsi ? 'BFSI' : ''}</td></tr>)}</tbody></table>
        </Card></>}
    </div>
  );
}
