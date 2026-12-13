import React, { useState } from 'react';
import { apiClient } from '../../services/apiClient';

export const ChangePasswordCard: React.FC = () => {
  const [cur, setCur] = useState(''); const [nw, setNw] = useState(''); const [again, setAgain] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null); const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg(null);
    if (nw !== again) return setMsg({ ok: false, t: 'The new passwords do not match.' });
    setBusy(true);
    try { await apiClient('/api/auth/change-password', { method: 'POST', body: JSON.stringify({ current_password: cur, new_password: nw }) }); setMsg({ ok: true, t: 'Password changed.' }); setCur(''); setNw(''); setAgain(''); }
    catch (err: any) { setMsg({ ok: false, t: err.message }); } finally { setBusy(false); }
  };
  const inp = 'w-full px-3 py-2 text-xs rounded-lg border border-[#ECE4F3] focus:border-[#530093] focus:outline-none';
  return (
    <form onSubmit={submit} className="bg-white border border-[#ECE4F3] rounded-2xl p-5 mb-4 space-y-3 max-w-md">
      <div className="font-semibold text-[#1C1726]">Edit password</div>
      <input type="password" autoComplete="current-password" placeholder="Current password" value={cur} onChange={e => setCur(e.target.value)} required className={inp} />
      <input type="password" autoComplete="new-password" placeholder="New password (at least 10 characters)" minLength={10} value={nw} onChange={e => setNw(e.target.value)} required className={inp} />
      <input type="password" autoComplete="new-password" placeholder="Repeat new password" value={again} onChange={e => setAgain(e.target.value)} required className={inp} />
      {msg && <div className={`text-xs ${msg.ok ? 'text-green-700' : 'text-red-600'}`}>{msg.t}</div>}
      <button disabled={busy} className="bg-[#4B0F87] text-white rounded-lg px-4 py-2 text-xs font-semibold disabled:opacity-50">{busy ? 'Saving…' : 'Save new password'}</button>
    </form>
  );
};
