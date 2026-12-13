import React, { useEffect, useState } from 'react';
import { apiClient } from '../../services/apiClient';

// Live status of where the app keeps its data: MySQL, plus Google Drive for files.
export const DataStorageStatus: React.FC = () => {
  const [s, setS] = useState<any>(null); const [msg, setMsg] = useState('');
  const load = () => apiClient<any>('/api/data/status').then(setS).catch(e => setMsg(e.message));
  useEffect(() => { load(); }, []);
  const Pill = ({ ok, text }: { ok: boolean | null; text: string }) => <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${ok === null ? 'bg-slate-100 text-slate-600' : ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>{text}</span>;
  const Card = ({ title, children, badge }: any) => <div className="p-4 rounded-xl bg-[#FAF8FC] border border-[#ECE4F3] space-y-2"><div className="flex justify-between items-center"><span className="text-sm font-semibold text-[#1C1726]">{title}</span>{badge}</div><div className="text-xs text-[#5E5870] space-y-1">{children}</div></div>;
  if (!s) return <div className="text-xs text-[#5E5870]">{msg || 'Checking storage…'}</div>;
  return (
    <div className="space-y-4">
      <div><h3 className="text-sm font-semibold text-[#1C1726]">Data storage</h3><p className="text-xs text-[#5E5870]">Where this tool keeps your data. Live status.</p></div>
      <Card title="MySQL (main database)" badge={<Pill ok={s.mysql.ok} text={s.mysql.ok ? 'Working' : 'Not reachable'} />}>
        <div>Server: <span className="font-mono text-[#1C1726]">{s.mysql.host}:{s.mysql.port}</span> · database <span className="font-mono text-[#1C1726]">{s.mysql.database}</span></div>
        <div>Stores: logins, campaigns, ICP, target accounts, people, email drafts, settings, clicks and events.</div>
        {s.mysql.ok && <div>Saved records: {Number(s.mysql.records || 0).toLocaleString()} in {(s.mysql.tables || []).length} tables</div>}
        {s.mysql.ok && (s.mysql.tables || []).length > 0 && (
          <details className="mt-1"><summary className="cursor-pointer text-[#530093]">Show tables</summary>
            <div className="mt-1 grid grid-cols-2 gap-x-4 font-mono text-[11px]">{s.mysql.tables.map((t: any) => <React.Fragment key={t.table}><span>{t.table}</span><span className="text-right">{t.rows.toLocaleString()}</span></React.Fragment>)}</div>
          </details>
        )}
        {!s.mysql.ok && <div className="text-red-700">{s.mysql.error}</div>}
        <div>Backups: make them on your MySQL server (for example with mysqldump). No cloud copy is made.</div>
      </Card>
      <Card title="Google Drive (files only)" badge={<Pill ok={s.drive.connected} text={s.drive.connected ? 'Connected' : 'Not connected'} />}>
        {s.drive.expired && <div className="text-red-700">The Google Drive sign-in has expired. Go to Settings → Integrations → Google Drive and click Connect again.</div>}
        {s.drive.error && !s.drive.expired && <div className="text-red-700">{s.drive.error}</div>}
        <div>Used only for files: PPTs and their view links, Knowledge Base uploads, images and email copies. All other data stays in MySQL.</div>
      </Card>
      {msg && <div className="text-xs text-[#530093]">{msg}</div>}
    </div>
  );
};
