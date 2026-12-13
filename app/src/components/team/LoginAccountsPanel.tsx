import React, { useEffect, useState } from 'react';
import { apiClient } from '../../services/apiClient';
import { ChangePasswordCard } from '../settings/ChangePasswordCard';
import { ActivityLogPanel } from './ActivityLogPanel';

const ROLE_INFO: Record<string, string> = {
  admin: 'Everything, including users and integrations',
  manager: 'Campaigns, approvals and sending',
  member: 'Research, ICP and drafts',
  viewer: 'Read-only',
};

// Real login accounts (stored in MySQL). Only admins can see and change this panel.
export const LoginAccountsPanel: React.FC = () => {
  const [me, setMe] = useState<any>(null);
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', email: '', role: 'member', password: '', confirm: '' });
  const [pwFor, setPwFor] = useState<string | null>(null); const [pw1, setPw1] = useState(''); const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [editOwn, setEditOwn] = useState(false);

  const load = () => apiClient<any>('/api/admin/users').then(d => { setData(d); setErr(null); }).catch(e => setErr(e.message));
  useEffect(() => { fetch('/api/auth/session').then(r => r.json()).then(d => { setMe(d); if (d.user && (!d.required || d.user.role === 'admin')) load(); }).catch(() => {}); }, []);

  const run = async (fn: () => Promise<any>, done: string) => {
    setBusy(true); setErr(null); setOk(null);
    try { await fn(); setOk(done); await load(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const create = (e: React.FormEvent) => {
    e.preventDefault();
    if (form.password !== form.confirm) return setErr('The two passwords do not match.');
    run(() => apiClient('/api/admin/users', { method: 'POST', body: JSON.stringify(form) }), `User ${form.email} created.`)
      .then(() => setForm({ name: '', email: '', role: 'member', password: '', confirm: '' }));
  };
  const patch = (email: string, body: any, done: string) => run(() => apiClient(`/api/admin/users/${encodeURIComponent(email)}`, { method: 'PATCH', body: JSON.stringify(body) }), done);
  const remove = (email: string) => { if (confirm(`Remove ${email}? They will be signed out and can no longer log in.`)) run(() => apiClient(`/api/admin/users/${encodeURIComponent(email)}`, { method: 'DELETE' }), `${email} removed.`); };
  const setPw = (email: string) => {
    if (pw1.length < 10) return setErr('Password must be at least 10 characters.');
    if (pw1 !== pw2) return setErr('The two passwords do not match.');
    patch(email, { password: pw1 }, `Password changed for ${email}.`).then(() => { setPwFor(null); setPw1(''); setPw2(''); });
  };

  // Not signed in: managing users needs to know which admin is doing it.
  if (me && !me.user) return (
    <div className="bg-white border border-[#ECE4F3] rounded-2xl p-5 space-y-3">
      <h3 className="font-bold text-[#1C1726]">Login accounts</h3>
      {me.needs_setup ? <>
        <p className="text-sm text-slate-600">No admin account exists on this computer yet. Create it here; after that you can add users.</p>
        <button onClick={() => window.dispatchEvent(new Event('abm-setup-admin'))} className="bg-[#530093] text-white text-sm font-semibold rounded-lg px-4 py-2">Create admin account</button>
      </> : me.login_configured ? <>
        <p className="text-sm text-slate-600">Sign in as an admin to create and manage users.</p>
        <button onClick={() => window.dispatchEvent(new Event('abm-auth-required'))} className="bg-[#530093] text-white text-sm font-semibold rounded-lg px-4 py-2">Sign in</button>
      </> : <p className="text-sm text-slate-600">The database (MySQL) is not connected, so accounts cannot be loaded. Start it with <code>sudo service mysql start</code>, then reload this page.</p>}
    </div>
  );
  if (me && me.user?.role !== 'admin') return null; // only admins manage accounts
  const inp = 'border rounded-lg px-2.5 py-2 text-xs w-full focus:border-[#530093] focus:outline-none';
  return (
    <div className="space-y-6">
    <div className="bg-white border border-[#ECE4F3] rounded-2xl p-5 space-y-4">
      <div>
        <h3 className="font-bold text-[#1C1726]">Login accounts</h3>
        <p className="text-xs text-slate-500">Create and remove the people who can sign in. Every account, the main admin included, is saved in MySQL. You choose each password; only a secure hash of it is stored, never the password itself.</p>
      </div>
      {err && <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">{err}</div>}
      {ok && <div className="text-xs text-green-800 bg-green-50 border border-green-200 rounded-lg p-2">{ok}</div>}

      <form onSubmit={create} className="grid grid-cols-1 md:grid-cols-6 gap-2 items-end bg-[#FAF8FC] rounded-xl p-3">
        <div><label className="text-[10px] font-semibold text-slate-600">Name</label><input className={inp} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></div>
        <div><label className="text-[10px] font-semibold text-slate-600">Email *</label><input type="email" required className={inp} value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></div>
        <div><label className="text-[10px] font-semibold text-slate-600">Role</label>
          <select className={inp} value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}>{Object.keys(ROLE_INFO).map(r => <option key={r} value={r}>{r[0].toUpperCase() + r.slice(1)}</option>)}</select></div>
        <div><label className="text-[10px] font-semibold text-slate-600">Password * (10+ chars)</label><input type="password" autoComplete="new-password" required minLength={10} className={inp} value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} /></div>
        <div><label className="text-[10px] font-semibold text-slate-600">Confirm password *</label><input type="password" autoComplete="new-password" required className={inp} value={form.confirm} onChange={e => setForm({ ...form, confirm: e.target.value })} /></div>
        <button disabled={busy} className="bg-[#4B0F87] text-white rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50">+ Create user</button>
      </form>
      <div className="text-[10px] text-slate-500">{Object.entries(ROLE_INFO).map(([r, d]) => <span key={r} className="mr-3"><b>{r[0].toUpperCase() + r.slice(1)}</b>: {d}</span>)}</div>

      <table className="w-full text-xs">
        <thead><tr className="text-left text-slate-500 border-b"><th className="py-2">Name</th><th>Email</th><th>Role</th><th>Status</th><th className="text-right">Actions</th></tr></thead>
        <tbody>
          {data?.main_admin && <>
            <tr className="border-b"><td className="py-2 font-semibold">{data.main_admin_row?.name || 'Main admin'} <span className="text-[10px] font-normal text-slate-500">(main admin{data.main_admin_row?.saved ? ', saved in MySQL' : ', saved in MySQL after next sign-in'}{data.main_admin_row?.last_login_at ? ` · last sign-in ${new Date(data.main_admin_row.last_login_at).toLocaleString()}` : ''})</span></td><td>{data.main_admin}</td><td>Admin</td><td className="text-green-700">Active</td>
              <td className="text-right">{me?.user?.email?.toLowerCase() === data.main_admin && <button className="text-[#4B0F87] font-semibold" onClick={() => setEditOwn(!editOwn)}>Edit password</button>}</td></tr>
            {editOwn && <tr className="border-b bg-[#FAF8FC]"><td colSpan={5} className="py-2"><ChangePasswordCard /></td></tr>}
          </>}
          {(data?.users || []).map((u: any) => (
            <React.Fragment key={u.email}>
              <tr className="border-b">
                <td className="py-2 font-semibold">{u.name}</td><td>{u.email}</td>
                <td><select className="border rounded px-1 py-0.5" value={u.role} disabled={busy} onChange={e => patch(u.email, { role: e.target.value }, `${u.email} is now ${e.target.value}.`)}>{Object.keys(ROLE_INFO).map(r => <option key={r} value={r}>{r}</option>)}</select></td>
                <td className={u.disabled ? 'text-amber-700' : 'text-green-700'}>{u.disabled ? 'Disabled' : 'Active'}</td>
                <td className="text-right space-x-2 whitespace-nowrap">
                  <button className="text-[#4B0F87] font-semibold" onClick={() => { setPwFor(pwFor === u.email ? null : u.email); setPw1(''); setPw2(''); }}>Set password</button>
                  <button className="text-amber-700 font-semibold" disabled={busy} onClick={() => patch(u.email, { disabled: !u.disabled }, `${u.email} ${u.disabled ? 'enabled' : 'disabled'}.`)}>{u.disabled ? 'Enable' : 'Disable'}</button>
                  <button className="text-red-600 font-semibold" disabled={busy} onClick={() => remove(u.email)}>Remove</button>
                </td>
              </tr>
              {pwFor === u.email && <tr className="border-b bg-[#FAF8FC]"><td colSpan={5} className="py-2">
                <div className="flex gap-2 items-center flex-wrap">
                  <span className="text-[11px]">New password for {u.email}:</span>
                  <input type="password" autoComplete="new-password" placeholder="New password (10+ chars)" className="border rounded px-2 py-1 text-xs" value={pw1} onChange={e => setPw1(e.target.value)} />
                  <input type="password" autoComplete="new-password" placeholder="Confirm" className="border rounded px-2 py-1 text-xs" value={pw2} onChange={e => setPw2(e.target.value)} />
                  <button disabled={busy} onClick={() => setPw(u.email)} className="bg-[#4B0F87] text-white rounded px-3 py-1 text-xs font-semibold">Save</button>
                </div></td></tr>}
            </React.Fragment>
          ))}
          {data && !data.users?.length && <tr><td colSpan={5} className="py-3 text-slate-500">No other users yet. Create one above.</td></tr>}
        </tbody>
      </table>
    </div>
    <ActivityLogPanel users={[data?.main_admin, ...(data?.users || []).map((u: any) => u.email)].filter(Boolean)} />
    </div>
  );
};
