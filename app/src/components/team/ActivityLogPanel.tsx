import React, { useEffect, useState } from 'react';
import { apiClient } from '../../services/apiClient';

type Row = { id: number; at: string; user_email: string | null; role: string | null; action: string; path: string | null; status: number | null; ok: boolean; ip: string | null; details: any };

// Activity log (admins only): every sign-in and every change, by whom and when. Saved in MySQL.
export const ActivityLogPanel: React.FC<{ users?: string[] }> = ({ users = [] }) => {
  const [rows, setRows] = useState<Row[]>([]); const [who, setWho] = useState('');
  const [err, setErr] = useState<string | null>(null); const [more, setMore] = useState(false); const [busy, setBusy] = useState(false);
  const load = async (before?: number) => {
    setBusy(true);
    try {
      const q = new URLSearchParams({ limit: '100' }); if (before) q.set('before', String(before)); if (who) q.set('email', who);
      const d = await apiClient<any>(`/api/admin/activity?${q}`);
      setRows(r => before ? [...r, ...d.rows] : d.rows); setMore(d.rows.length === 100); setErr(null);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  useEffect(() => { load(); }, [who]);
  const detail = (r: Row) => { const d = r.details || {}; return [d.user && `user: ${d.user}`, d.role && `role: ${d.role}`, d.items && `${d.items} item(s)`].filter(Boolean).join(' · '); };
  return (
    <div className="bg-white border border-[#ECE4F3] rounded-2xl p-5 space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div><h3 className="font-bold text-[#1C1726]">Activity log</h3>
          <p className="text-xs text-slate-500">Every sign-in and every change made in the app, by whom and when. Saved in MySQL.</p></div>
        <div className="flex gap-2 items-center">
          <select value={who} onChange={e => setWho(e.target.value)} className="border rounded-lg px-2.5 py-1.5 text-xs">
            <option value="">All users</option>{users.map(u => <option key={u} value={u}>{u}</option>)}
          </select>
          <button onClick={() => load()} className="text-xs border rounded-lg px-3 py-1.5">Refresh</button>
        </div>
      </div>
      {err && <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">{err}</div>}
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead><tr className="text-left text-slate-500 border-b"><th className="py-2 pr-3">When</th><th className="pr-3">Who</th><th className="pr-3">What</th><th className="pr-3">Details</th><th>Result</th></tr></thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.id} className="border-b last:border-0">
                <td className="py-2 pr-3 whitespace-nowrap text-slate-500">{new Date(r.at).toLocaleString()}</td>
                <td className="pr-3">{r.user_email || 'Not signed in'}{r.role && <span className="text-slate-400"> ({r.role})</span>}</td>
                <td className="pr-3 text-[#1C1726]">{r.action}</td>
                <td className="pr-3 text-slate-500">{detail(r)}</td>
                <td>{r.ok ? <span className="text-green-700">Done</span> : <span className="text-red-700">Failed{r.status ? ` (${r.status})` : ''}</span>}</td>
              </tr>
            ))}
            {!rows.length && !busy && <tr><td colSpan={5} className="py-6 text-center text-slate-400">Nothing recorded yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {more && <button disabled={busy} onClick={() => load(rows[rows.length - 1]?.id)} className="text-xs border rounded-lg px-3 py-1.5">Show older</button>}
    </div>
  );
};
