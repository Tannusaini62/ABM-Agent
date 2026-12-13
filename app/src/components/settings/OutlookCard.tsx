import React, { useEffect, useState } from 'react';
import { apiClient } from '../../services/apiClient';

// Outlook setup in one place: an admin pastes the Azure app details once, then one "Connect Outlook" click
// signs in the mailbox, tests it, makes it the default sender and turns on reply/bounce tracking.
export const OutlookCard: React.FC = () => {
  const [st, setSt] = useState<any>(null);
  const [form, setForm] = useState({ client_id: '', client_secret: '', tenant_id: '' });
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [testTo, setTestTo] = useState('');
  const [copied, setCopied] = useState(false);

  const load = () => apiClient<any>('/api/integrations/outlook/status').then(d => {
    setSt(d); setForm(f => ({ client_id: f.client_id || d.client_id || '', tenant_id: f.tenant_id || (d.tenant_id && d.tenant_id !== 'common' ? d.tenant_id : '') || '', client_secret: '' }));
    if (!d.app_configured) setEditing(true);
  }).catch(e => setSt({ error: e.message }));
  useEffect(() => { load(); }, []);

  const run = async (name: string, fn: () => Promise<void>) => { setBusy(name); setMsg(null); try { await fn(); } catch (e: any) { setMsg({ ok: false, t: e.message }); } setBusy(''); };
  const post = (url: string, body: any = {}) => apiClient<any>(url, { method: 'POST', body: JSON.stringify(body) });
  const saveAndConnect = () => run('save', async () => {
    await post('/api/integrations/outlook/config', form);
    setMsg({ ok: true, t: 'Details saved. Opening Microsoft sign-in…' });
    window.location.href = '/api/integrations/outlook/connect';
  });
  const test = () => run('test', async () => { const r = await post('/api/integrations/outlook/test'); await load(); setMsg({ ok: r.ok, t: r.ok ? 'Connection works.' : r.checks.filter((c: any) => !c.ok).map((c: any) => `${c.name}: ${c.message}`).join(' · ') }); });
  const testEmail = () => run('mail', async () => { const r = await post('/api/integrations/outlook/test-email', { to: testTo || st.mailbox }); setMsg({ ok: true, t: `Test email sent to ${r.to}. Check that inbox.` }); });
  const pref = (p: any) => run('pref', async () => { await post('/api/integrations/outlook/preferences', p); await load(); });
  const disconnect = () => { if (confirm('Disconnect this Outlook mailbox? Emails cannot be sent from Outlook until it is connected again.')) run('disc', async () => { await post('/api/integrations/outlook/disconnect'); await load(); setMsg({ ok: true, t: 'Outlook disconnected.' }); }); };
  const copy = () => { navigator.clipboard?.writeText(st.redirect_uri).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {}); };

  const input = 'block w-full mt-1 border border-[#E6D9F2] rounded-lg px-2.5 py-1.5 text-xs font-normal font-mono';
  const btn = 'rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-40';
  if (!st) return <div className="bg-white border border-[#ECE4F3] rounded-2xl p-5 mb-4 text-xs text-slate-500">Checking Outlook…</div>;
  if (st.error) return <div className="bg-white border border-[#ECE4F3] rounded-2xl p-5 mb-4 text-xs text-red-600">Outlook: {st.error}</div>;
  const canEdit = st.can_edit;
  const showForm = canEdit && (editing || !st.app_configured);
  const check = st.last_check;

  return (
    <div className="bg-white border border-[#ECE4F3] rounded-2xl p-5 mb-4 space-y-4">
      <div className="flex flex-wrap gap-3 items-start">
        <div className="flex-1 min-w-[240px]">
          <div className="font-semibold text-[#1C1726]">Outlook — send emails</div>
          <div className="text-xs text-slate-500 mt-0.5">Approved campaign emails are sent from this mailbox. Replies and bounces are read from its inbox.</div>
          <div className="mt-2 text-xs">
            {st.connected ? <span className="text-green-700 font-semibold">● Connected as {st.mailbox}</span>
              : st.app_configured ? <span className="text-amber-700 font-semibold">● App details saved. Click “Connect Outlook” to sign in the mailbox.</span>
              : <span className="text-amber-700 font-semibold">● Not set up yet</span>}
          </div>
        </div>
        {st.app_configured && !showForm && canEdit && <a href="/api/integrations/outlook/connect" className={`${btn} bg-[#0078D4] text-white`}>{st.connected ? 'Reconnect Outlook' : 'Connect Outlook'}</a>}
      </div>

      {st.connected && <div className="border border-[#E6D9F2] rounded-xl p-3 space-y-2">
        <div className="grid sm:grid-cols-2 gap-x-6 gap-y-1 text-xs">
          <div><span className="text-slate-500">Mailbox:</span> <b>{st.mailbox}</b>{st.name ? ` (${st.name})` : ''}</div>
          <div><span className="text-slate-500">Connected:</span> {st.connected_at ? new Date(st.connected_at).toLocaleString() : '—'}</div>
          <label className="flex items-center gap-2"><input type="checkbox" checked={st.default_sender} disabled={!canEdit || !!busy} onChange={e => pref({ default_sender: e.target.checked })} /> Default sender for campaigns</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={st.reply_tracking} disabled={!canEdit || !!busy} onChange={e => pref({ reply_tracking: e.target.checked })} /> Track replies and bounces</label>
        </div>
        {check && <div className="text-xs space-y-0.5 pt-1 border-t border-slate-100">
          <div className="text-slate-500">Last test: {new Date(check.at).toLocaleString()}</div>
          {check.checks.map((c: any) => <div key={c.name} className={c.ok ? 'text-green-700' : 'text-red-600'}>{c.ok ? '✓' : '✗'} {c.name}{c.message ? ` — ${c.message}` : ''}</div>)}
        </div>}
        <div className="flex flex-wrap gap-2 items-center pt-1">
          <button onClick={test} disabled={!!busy} className={`${btn} border border-[#0078D4] text-[#0078D4]`}>{busy === 'test' ? 'Testing…' : 'Test connection'}</button>
          <input value={testTo} onChange={e => setTestTo(e.target.value)} placeholder={st.mailbox || 'name@company.com'} className="border border-[#E6D9F2] rounded-lg px-2 py-1.5 text-xs w-56" />
          <button onClick={testEmail} disabled={!!busy} className={`${btn} border border-[#0078D4] text-[#0078D4]`}>{busy === 'mail' ? 'Sending…' : 'Send test email'}</button>
          {canEdit && <button onClick={disconnect} disabled={!!busy} className={`${btn} text-red-600 ml-auto`}>Disconnect</button>}
        </div>
      </div>}

      {showForm && <div className="border border-[#E6D9F2] rounded-xl p-3 space-y-3">
        <div className="text-xs font-semibold text-[#1C1726]">Microsoft app details <span className="font-normal text-slate-500">(from IT: Azure → App registrations → your app)</span></div>
        <div className="text-[11px] text-slate-600">
          1. Give IT this redirect URL to add under <b>Authentication → Web → Redirect URIs</b>:
          <div className="mt-1 flex gap-2 items-center"><div className="flex-1 font-mono bg-slate-50 border rounded px-2 py-1 break-all select-all">{st.redirect_uri}</div>
            <button onClick={copy} className={`${btn} border border-slate-300`}>{copied ? 'Copied' : 'Copy'}</button></div>
        </div>
        <div className="text-[11px] text-slate-600">2. Paste the three values IT gives you:</div>
        <div className="grid sm:grid-cols-3 gap-3">
          <label className="text-[11px] font-semibold">Client ID<input value={form.client_id} onChange={e => setForm({ ...form, client_id: e.target.value })} placeholder="Application (client) ID" className={input} autoComplete="off" /></label>
          <label className="text-[11px] font-semibold">Tenant ID<input value={form.tenant_id} onChange={e => setForm({ ...form, tenant_id: e.target.value })} placeholder="Directory (tenant) ID" className={input} autoComplete="off" /></label>
          <label className="text-[11px] font-semibold">Client secret<input type="password" value={form.client_secret} onChange={e => setForm({ ...form, client_secret: e.target.value })} placeholder={st.secret_saved ? 'Saved (leave empty to keep)' : 'Secret VALUE'} className={input} autoComplete="new-password" />
            {/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(form.client_secret.trim())
              ? <span className="block font-normal text-red-600 mt-1">This is the Secret ID (it has dashes like an ID). Copy the "Value" column instead.</span>
              : <span className="block font-normal text-slate-500 mt-1">Certificates &amp; secrets → the "Value" column (about 40 characters, often with a ~), not "Secret ID". Azure shows it only once; if it is hidden, click New client secret.</span>}</label>
        </div>
        <div className="text-[11px] text-slate-600">3. Click once. You sign in with the mailbox, and the app tests it, makes it the default sender and turns on reply and bounce tracking.</div>
        <div className="flex flex-wrap gap-2 items-center">
          <button onClick={saveAndConnect} disabled={!!busy || !form.client_id.trim() || !form.tenant_id.trim() || (!form.client_secret.trim() && !st.secret_saved)} className={`${btn} bg-[#0078D4] text-white`}>{busy === 'save' ? 'Checking…' : 'Save & connect Outlook'}</button>
          {st.app_configured && <button onClick={() => { setEditing(false); setMsg(null); }} className={`${btn} border border-slate-300`}>Cancel</button>}
          <span className="text-[10px] text-slate-500">The secret is stored encrypted and is never shown again.</span>
        </div>
        {!st.db_ready && <div className="text-[11px] text-red-600">MySQL is not connected, so the details cannot be saved here.</div>}
      </div>}

      {!showForm && canEdit && <div className="text-[11px] text-slate-500">
        {st.source === 'env' ? 'Using the Outlook app details from the server settings (env vars). ' : st.saved_at ? `App details saved ${new Date(st.saved_at).toLocaleString()}${st.saved_by ? ` by ${st.saved_by}` : ''}. ` : ''}
        <button onClick={() => setEditing(true)} className="text-[#0078D4] font-semibold">Change app details</button>
      </div>}
      {!canEdit && !st.connected && <div className="text-[11px] text-slate-500">Ask an admin to set up Outlook here.</div>}
      {msg && <div className={`text-xs ${msg.ok ? 'text-green-700' : 'text-red-600'}`}>{msg.t}</div>}
    </div>
  );
};
