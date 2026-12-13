import React, { useEffect, useState } from 'react';
import { apiClient } from '../../services/apiClient';

// Google Drive connection: one-time Google sign-in; files are then stored in "Application Storage".
export const GoogleDriveCard: React.FC = () => {
  const [st, setSt] = useState<any>(null);
  const [check, setCheck] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const load = () => apiClient<any>('/api/integrations/google-drive/status').then(setSt).catch(e => setSt({ error: e.message }));
  useEffect(() => { load(); }, []);
  const test = async () => { setBusy(true); try { setCheck(await apiClient('/api/storage/drive-check')); } catch (e: any) { setCheck({ ok: false, error: e.message }); } finally { setBusy(false); load(); } };
  return (
    <div className="bg-white border border-[#ECE4F3] rounded-2xl p-5 mb-4">
      <div className="flex items-start gap-3 flex-wrap">
        <div className="flex-1 min-w-[240px]">
          <div className="font-semibold text-[#1C1726]">Google Drive — file storage</div>
          <div className="text-xs text-slate-500 mt-0.5">Uploaded PPTs, PDFs and email images are saved in your Drive under “Application Storage”.</div>
          <div className="mt-2 text-xs">
            {!st ? 'Checking…' : st.error ? <span className="text-red-600">{st.error}</span>
              : st.connected ? <span className="text-green-700 font-semibold">● Connected{st.account ? ` as ${st.account}` : ''}{st.source === 'env' ? ' (server setting)' : ''}</span>
              : !st.client_configured ? <span className="text-red-600">GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are missing on the server.</span>
              : <span className="text-amber-700 font-semibold">● Not connected</span>}
          </div>
          {st && !st.connected && st.client_configured && <div className="mt-2 text-[11px] text-slate-500">
            Before connecting, this exact address must be listed under <b>Authorized redirect URIs</b> of your OAuth client in Google Cloud Console → APIs &amp; Services → Credentials:
            <div className="mt-1 font-mono bg-slate-50 border rounded px-2 py-1 break-all select-all">{st.redirect_uri}</div></div>}
          {st?.connected && st.can_read_your_files === false && <div className="mt-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded p-2">To import files you put in Drive yourself, click <b>Reconnect</b> and allow "See and download all your Google Drive files".</div>}
          {check && <div className={`mt-2 text-xs ${check.ok ? 'text-green-700' : 'text-red-600'}`}>{check.ok ? 'Drive test passed: folders ready, upload and download work.' : `Drive test failed: ${check.error}`}</div>}
        </div>
        <div className="flex gap-2">
          {st?.client_configured && <a href="/api/integrations/google-drive/connect" className="bg-[#4B0F87] text-white rounded-lg px-4 py-2 text-xs font-semibold">{st?.connected ? 'Reconnect' : 'Connect Google Drive'}</a>}
          {st?.connected && <button onClick={test} disabled={busy} className="border rounded-lg px-4 py-2 text-xs font-semibold disabled:opacity-50">{busy ? 'Testing…' : 'Test Drive'}</button>}
        </div>
      </div>
    </div>
  );
};
