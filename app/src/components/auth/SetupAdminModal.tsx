import React, { useState } from 'react';
import { Shield, Loader2, AlertCircle } from 'lucide-react';
import { apiClient } from '../../services/apiClient';

// First run on this computer: no admin exists yet, so the person creates their own admin account.
// The server refuses this as soon as any admin exists.
export const SetupAdminModal: React.FC<{ isOpen: boolean; onDone: () => void }> = ({ isOpen, onDone }) => {
  const [f, setF] = useState({ name: '', email: '', password: '', confirm: '' });
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  if (!isOpen) return null;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null);
    if (f.password.length < 10) return setErr('Password must be at least 10 characters.');
    if (f.password !== f.confirm) return setErr('The two passwords do not match.');
    setBusy(true);
    try { await apiClient('/api/auth/setup', { method: 'POST', body: JSON.stringify(f) }); onDone(); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const inp = 'w-full border border-[#E4DAEE] rounded-xl px-3 py-2.5 text-sm focus:border-[#530093] focus:outline-none';
  return (
    <div className="fixed inset-0 z-[100] bg-[#1C1726]/40 backdrop-blur-sm flex items-center justify-center p-4">
      <form onSubmit={submit} className="bg-white rounded-2xl shadow-xl w-full max-w-md p-7 space-y-4">
        <div className="text-center space-y-2">
          <div className="mx-auto w-12 h-12 rounded-xl bg-[#F1E8FA] flex items-center justify-center"><Shield className="w-6 h-6 text-[#530093]" /></div>
          <h2 className="text-lg font-bold text-[#1C1726]">Create the admin account</h2>
          <p className="text-xs text-slate-500">No one can sign in on this computer yet. Choose the email and password for the first admin. It is saved in MySQL (the password only as a secure hash). After this, you add everyone else in Team &amp; Users.</p>
        </div>
        {err && <div className="flex gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2"><AlertCircle className="w-4 h-4 shrink-0" />{err}</div>}
        <div><label className="text-xs font-semibold text-slate-600">Your name</label><input className={inp} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></div>
        <div><label className="text-xs font-semibold text-slate-600">Email *</label><input type="email" required className={inp} value={f.email} onChange={e => setF({ ...f, email: e.target.value })} placeholder="name@mfilterit.com" /></div>
        <div><label className="text-xs font-semibold text-slate-600">Password * (10+ characters)</label><input type="password" autoComplete="new-password" required minLength={10} className={inp} value={f.password} onChange={e => setF({ ...f, password: e.target.value })} /></div>
        <div><label className="text-xs font-semibold text-slate-600">Confirm password *</label><input type="password" autoComplete="new-password" required className={inp} value={f.confirm} onChange={e => setF({ ...f, confirm: e.target.value })} /></div>
        <button disabled={busy} className="w-full bg-[#530093] text-white rounded-xl py-2.5 text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60">{busy && <Loader2 className="w-4 h-4 animate-spin" />}Create admin and sign in</button>
      </form>
    </div>
  );
};
