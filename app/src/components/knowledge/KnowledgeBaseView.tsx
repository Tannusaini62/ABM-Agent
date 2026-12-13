import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Upload, Search, RefreshCw, Trash2, FileText, Globe, AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react';
import { apiClient } from '../../services/apiClient';

const TABS: { key: string; label: string; match: (d: any) => boolean }[] = [
  { key: 'all', label: 'All', match: () => true },
  { key: 'ppt', label: 'Presentations', match: d => ['pptx', 'ppt'].includes(d.content_type) },
  { key: 'docs', label: 'Documents', match: d => ['pdf', 'docx', 'doc', 'txt', 'md'].includes(d.content_type) },
  { key: 'sheets', label: 'Spreadsheets', match: d => ['xlsx', 'xls', 'csv'].includes(d.content_type) },
  { key: 'blog', label: 'Blogs', match: d => d.content_type === 'blog' },
  { key: 'case', label: 'Case Studies', match: d => d.content_type === 'case-study' },
  { key: 'report', label: 'Reports', match: d => d.content_type === 'report' },
  { key: 'guide', label: 'Guides', match: d => d.content_type === 'guide' },
  { key: 'product', label: 'Products', match: d => d.content_type === 'product' },
  { key: 'page', label: 'Other Pages', match: d => d.content_type === 'page' }
];

const ACCEPT = '.pdf,.docx,.pptx,.xlsx,.xls,.csv,.txt,.md,.doc,.ppt';

const toBase64 = (f: File) => new Promise<string>((ok, bad) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(',')[1] || '');
  r.onerror = () => bad(r.error);
  r.readAsDataURL(f);
});

const statusBadge = (s: string) => {
  const map: Record<string, string> = {
    indexed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    processing: 'bg-amber-50 text-amber-700 border-amber-200',
    failed: 'bg-red-50 text-red-700 border-red-200',
    unsupported: 'bg-slate-100 text-slate-600 border-slate-200'
  };
  return `px-2 py-0.5 rounded-full border text-[10px] font-semibold uppercase ${map[s] || map.unsupported}`;
};

export function KnowledgeBaseView() {
  const [docs, setDocs] = useState<any[]>([]);
  const [crawl, setCrawl] = useState<any>(null);
  const [persist, setPersist] = useState<any>(null);
  const [filter, setFilter] = useState('');
  const [tab, setTab] = useState('all');
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<any[] | null>(null);
  const [folder, setFolder] = useState('DAG');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<any>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const dirRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    try {
      const d: any = await apiClient(`/api/kb/documents${filter ? `?q=${encodeURIComponent(filter)}` : ''}`);
      setDocs(d.documents || []); setCrawl(d.crawl); setPersist(d.persistence);
    } catch (e: any) { setError(e.message); }
  };
  useEffect(() => { load(); }, [filter]);
  useEffect(() => {
    if (!crawl?.running) return;
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [crawl?.running]);

  // Sends a file straight to Google Drive (no size limit from our server), then asks the server to index it.
  // Without Drive connected, small files (< 4 MB) still go through the server as before.
  const uploadOne = async (f: File, sub: string): Promise<any[]> => {
    const mime = f.type || 'application/octet-stream';
    let session: any = null;
    try { session = await apiClient('/api/kb/upload-session', { method: 'POST', body: JSON.stringify({ file_name: f.name, size: f.size, mime, folder: sub }) }); }
    catch (e: any) { if (f.size > 3.5 * 1024 * 1024) throw new Error(`${f.name}: ${e.message}`); }
    if (session?.upload_url) {
      const put = await fetch(session.upload_url, { method: 'PUT', headers: { 'Content-Type': mime }, body: f });
      const g: any = await put.json().catch(() => ({}));
      if (!put.ok || !g.id) throw new Error(`${f.name}: Google Drive upload failed (${put.status})`);
      setBusy(`Indexing ${f.name}…`);
      const d: any = await apiClient('/api/kb/documents/from-drive', { method: 'POST', body: JSON.stringify({ drive_file_id: g.id, file_name: f.name, folder: sub }) });
      return d.documents || [];
    }
    const d: any = await apiClient('/api/kb/documents', { method: 'POST', body: JSON.stringify({ file_name: f.name, data_base64: await toBase64(f), folder: sub }) });
    return d.documents || [];
  };
  const upload = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(`Uploading ${list.length} file(s)…`); setError('');
    try {
      const results: any[] = [];
      for (const f of Array.from(list)) {   // one request per file keeps payloads small
        const rel = (f as any).webkitRelativePath as string | undefined;
        const sub = rel && rel.includes('/') ? rel.split('/').slice(0, -1).join('/') : folder;
        setBusy(`Uploading ${f.name} to Google Drive…`);
        results.push(...await uploadOne(f, sub));
      }
      const bad = results.filter(r => r.status !== 'indexed');
      if (bad.length) setError(bad.map(b => `${b.file_name}: ${b.error || b.status}`).join(' · '));
      await load();
    } catch (e: any) { setError(e.message); }
    setBusy('');
  };

  const search = async () => {
    if (!query.trim()) { setHits(null); return; }
    try { const d: any = await apiClient(`/api/kb/search?q=${encodeURIComponent(query)}&limit=10`); setHits(d.hits || []); }
    catch (e: any) { setError(e.message); }
  };

  const [driveLink, setDriveLink] = useState('');
  const [driveReport, setDriveReport] = useState<any>(null);
  // Imports everything from your Google Drive folder, in batches, until done.
  const importDrive = async () => {
    setError(''); setDriveReport(null);
    let total = 0; const failed: string[] = []; let last: any = null;
    try {
      for (let round = 0; round < 60; round++) {
        setBusy(`Importing from Google Drive… ${total} file(s) done${last ? `, ${last.remaining} left` : ''}`);
        last = await apiClient<any>('/api/kb/import-drive', { method: 'POST', body: JSON.stringify({ folder_link: driveLink.trim() }) });
        total += last.processed.length;
        failed.push(...last.processed.filter((p: any) => p.status !== 'indexed').map((p: any) => `${p.file}: ${p.error || p.status}`));
        if (last.done || !last.processed.length) break;
      }
      setDriveReport({ ...last, total, failed });
      await load();
    } catch (e: any) { setError(e.message); }
    setBusy('');
  };
  const [syncReport, setSyncReport] = useState<any>(null);
  // Syncs the whole of mfilterit.com (solutions, case studies, blogs, all pages) in batches until done.
  const sync = async () => {
    setError(''); setSyncReport(null);
    let offset = 0; let indexed = 0; let unchanged = 0; const failed: any[] = []; let total = 0;
    try {
      for (let round = 0; round < 200; round++) {
        setBusy(`Syncing mfilterit.com… ${offset}${total ? ` of ${total}` : ''} pages checked`);
        const d: any = await apiClient('/api/kb/website/sync-batch', { method: 'POST', body: JSON.stringify({ offset }) });
        total = d.total; offset = d.next_offset; indexed += d.indexed; unchanged += d.unchanged; failed.push(...d.failed);
        if (d.done) break;
      }
      setSyncReport({ total, indexed, unchanged, failed });
      await load();
    } catch (e: any) { setError(`${e.message} — ${offset} pages were done; click Sync again to continue.`); }
    setBusy('');
  };

  const remove = async (id: string) => {
    if (!confirm('Delete this document and its index?')) return;
    await apiClient(`/api/kb/documents/${id}`, { method: 'DELETE' }); load();
  };

  const open = async (id: string) => { const d: any = await apiClient(`/api/kb/documents/${id}`); setPreview(d); };

  const folders = Array.from(new Set(docs.map(d => d.folder))).sort();
  const activeTab = TABS.find(t => t.key === tab) || TABS[0];
  const shown = docs.filter(activeTab.match);

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-[#1C1726] flex items-center gap-2"><BookOpen className="w-5 h-5 text-[#530093]" /> Knowledge Base</h1>
          <p className="text-xs text-slate-500 mt-1">DAG documents and mfilterit.com content used by the agent when writing strategy and emails.</p>
        </div>
        <div className="flex gap-2">
          <input value={folder} onChange={e => setFolder(e.target.value)} className="text-xs border rounded-lg px-2 py-1.5 w-28" placeholder="Folder" title="Folder for uploaded files" />
          <button onClick={() => fileRef.current?.click()} className="text-xs font-semibold bg-[#530093] text-white rounded-lg px-3 py-1.5 flex items-center gap-1"><Upload className="w-3.5 h-3.5" /> Upload files</button>
          <button onClick={() => dirRef.current?.click()} className="text-xs font-semibold border border-[#530093] text-[#530093] rounded-lg px-3 py-1.5">Upload folder</button>
          <button onClick={sync} disabled={!!busy || crawl?.running} className="text-xs font-semibold border rounded-lg px-3 py-1.5 flex items-center gap-1 disabled:opacity-50">
            {crawl?.running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />} Sync mfilterit.com
          </button>
          <input ref={fileRef} type="file" multiple accept={ACCEPT} className="hidden" onChange={e => { upload(e.target.files); e.target.value = ''; }} />
          <input ref={dirRef} type="file" multiple className="hidden" {...({ webkitdirectory: '', directory: '' } as any)} onChange={e => { upload(e.target.files); e.target.value = ''; }} />
        </div>
      </div>

      <div className="bg-white border rounded-xl p-3 flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-[#1C1726]">Import from Google Drive</span>
        <input value={driveLink} onChange={e => setDriveLink(e.target.value)} className="flex-1 min-w-[260px] text-xs border rounded-lg px-2 py-1.5"
          placeholder="Paste a Drive folder link — or leave empty to use Application Storage › Knowledge Base" />
        <button onClick={importDrive} disabled={!!busy} className="text-xs font-semibold bg-[#530093] text-white rounded-lg px-3 py-1.5 disabled:opacity-50">Import from Drive</button>
        <span className="text-[10px] text-slate-500 w-full">Reads PPT/PPTX*, PDF, DOCX, XLSX, CSV, TXT and Google Slides/Docs/Sheets from the folder and its subfolders. Subfolder names become Knowledge Base folders. Already-imported files are skipped; edited files are re-imported. *Old .ppt files must be saved as .pptx.</span>
        {driveReport && <div className="text-xs w-full text-slate-700">
          {driveReport.message && <div className="text-amber-800 font-semibold mb-1">{driveReport.message}</div>}
          Found {driveReport.found} file(s): imported {driveReport.total} now, {driveReport.already_imported} were already imported{driveReport.unsupported_count ? `, ${driveReport.unsupported_count} skipped (unsupported type)` : ''}.
          {driveReport.failed?.length > 0 && <div className="text-red-700 mt-1">Could not read: {driveReport.failed.join(' · ')}</div>}
          {driveReport.unsupported_count > 0 && <div className="text-slate-500 mt-1">Skipped: {driveReport.unsupported.join(', ')}{driveReport.unsupported_count > driveReport.unsupported.length ? '…' : ''}</div>}
        </div>}
      </div>

      {syncReport && <div className="text-xs bg-white border rounded-xl p-3">
        mfilterit.com: {syncReport.total} pages in the sitemap — {syncReport.indexed} new or updated, {syncReport.unchanged} already up to date{syncReport.failed.length ? `, ${syncReport.failed.length} could not be read` : ''}.
        {syncReport.failed.length > 0 && <details className="mt-1 text-slate-500"><summary>Show pages that failed</summary>{syncReport.failed.slice(0, 50).map((f: any) => <div key={f.url}>{f.url}: {f.error}</div>)}</details>}
      </div>}
      {persist && !persist.ok && (
        <div className="text-xs text-red-800 bg-red-50 border-2 border-red-300 rounded-lg p-3">
          <b>Not saved permanently.</b> Your files are only in server memory and will disappear when the server restarts.
          <div className="mt-1">Reason: {persist.error}</div>
          <div className="mt-1">Fix: set <code>SUPABASE_URL</code> and <code>SUPABASE_SERVICE_ROLE_KEY</code> (service role key, not the anon key) in your hosting environment, restart, then re-upload. Check <code>/api/health/storage</code>.</div>
        </div>)}
      {busy && <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2 flex items-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin" />{busy}</div>}
      {error && <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2 flex items-start gap-2"><AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />{error}</div>}
      {crawl?.last && (
        <div className={`text-xs rounded-lg p-2 border ${crawl.last.ok ? 'bg-slate-50 border-slate-200' : 'bg-red-50 border-red-200 text-red-700'}`}>
          Last website sync: {crawl.last.ok
            ? `${crawl.last.indexed}/${crawl.last.attempted} pages indexed from ${crawl.last.sitemap_urls} sitemap URLs${crawl.last.failed?.length ? `, ${crawl.last.failed.length} failed` : ''}`
            : `failed — ${crawl.last.error}`} ({crawl.last.finished_at && new Date(crawl.last.finished_at).toLocaleString()})
        </div>
      )}

      <div className="bg-white border rounded-xl p-4">
        <div className="flex gap-2">
          <div className="flex-1 relative">
            <Search className="w-4 h-4 absolute left-2.5 top-2 text-slate-400" />
            <input value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => e.key === 'Enter' && search()} placeholder="Test retrieval: e.g. mobile ad fraud fintech" className="w-full text-sm border rounded-lg pl-8 pr-3 py-1.5" />
          </div>
          <button onClick={search} className="text-xs font-semibold bg-[#1C1726] text-white rounded-lg px-3">Search</button>
        </div>
        {hits && (
          <div className="mt-3 space-y-2">
            {hits.length === 0 && <p className="text-xs text-slate-500">No indexed content matched.</p>}
            {hits.map((h, i) => (
              <div key={i} className="border rounded-lg p-2">
                <div className="text-xs font-semibold text-[#530093]">{h.citation} <span className="text-slate-400 font-normal">· score {h.score}</span></div>
                <p className="text-xs text-slate-600 mt-1 line-clamp-3">{h.text}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-1">
        {TABS.map(t => { const n = docs.filter(t.match).length; return (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`text-xs px-3 py-1.5 rounded-lg ${tab === t.key ? 'bg-[#530093] text-white font-semibold' : 'bg-white border text-slate-600 hover:border-[#530093]'}`}>
            {t.label} <span className={tab === t.key ? 'text-white/70' : 'text-slate-400'}>({n})</span>
          </button>); })}
      </div>

      <div className="bg-white border rounded-xl">
        <div className="flex items-center justify-between p-3 border-b">
          <span className="text-xs font-semibold text-slate-600">{activeTab.label}: {shown.length} items · {folders.length} folders</span>
          <input value={filter} onChange={e => setFilter(e.target.value)} placeholder="Filter by title, folder, type, solution" className="text-xs border rounded-lg px-2 py-1 w-64" />
        </div>
        <table className="w-full text-xs">
          <thead className="bg-slate-50 text-slate-500"><tr>
            <th className="text-left p-2">Title</th><th className="text-left p-2">Folder</th><th className="text-left p-2">Type</th>
            <th className="text-left p-2">Solution</th><th className="text-left p-2">Status</th><th className="text-left p-2">Chunks</th>
            <th className="text-left p-2">Ver.</th><th className="text-left p-2">Updated</th><th></th></tr></thead>
          <tbody>
            {shown.map(d => (
              <tr key={d.id} className="border-t hover:bg-[#FAF8FC]">
                <td className="p-2"><button onClick={() => open(d.id)} className="text-left font-medium text-[#1C1726] hover:text-[#530093] flex items-center gap-1">
                  {d.source_type === 'website' ? <Globe className="w-3.5 h-3.5 text-sky-600" /> : <FileText className="w-3.5 h-3.5 text-slate-400" />}{d.title}</button>
                  {d.canonical_url && <a href={d.canonical_url} target="_blank" rel="noreferrer" className="block text-[10px] text-sky-600 truncate max-w-xs">{d.canonical_url}</a>}
                  {d.error && <span className="block text-[10px] text-red-600">{d.error}</span>}
                </td>
                <td className="p-2">{d.folder}</td><td className="p-2">{d.content_type}</td><td className="p-2">{d.solution || '—'}</td>
                <td className="p-2"><span className={statusBadge(d.status)}>{d.status}</span></td>
                <td className="p-2">{d.chunk_count}</td><td className="p-2">v{d.version}{d.drive_file_id && <a href={`/api/kb/documents/${d.id}/file`} title="Original file is stored in Google Drive — download" className="ml-1 text-[10px] text-[#4B0F87] underline">Drive ↓</a>}</td>
                <td className="p-2 text-slate-500">{new Date(d.updated_at).toLocaleDateString()}</td>
                <td className="p-2"><button onClick={() => remove(d.id)} title="Delete"><Trash2 className="w-3.5 h-3.5 text-slate-400 hover:text-red-600" /></button></td>
              </tr>
            ))}
            {shown.length === 0 && <tr><td colSpan={9} className="p-6 text-center text-slate-500">{docs.length === 0 ? 'No documents yet. Upload your DAG files or sync mfilterit.com.' : `No ${activeTab.label.toLowerCase()} yet.`}</td></tr>}
          </tbody>
        </table>
      </div>

      {preview && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-6" onClick={() => setPreview(null)}>
          <div className="bg-white rounded-xl max-w-3xl w-full max-h-[80vh] overflow-auto p-5" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-start">
              <div>
                <h2 className="font-bold text-[#1C1726]">{preview.document.title}</h2>
                <p className="text-[11px] text-slate-500">{preview.document.content_type} · {preview.document.chunk_count} chunks · v{preview.document.version}
                  {preview.document.published_at && ` · published ${preview.document.published_at}`}</p>
              </div>
              <button onClick={() => setPreview(null)}><X className="w-4 h-4" /></button>
            </div>
            <div className="mt-3 space-y-2">
              {preview.chunks.map((c: any) => (
                <div key={c.id} className="border rounded-lg p-2">
                  <div className="text-[10px] font-semibold text-[#530093] flex items-center gap-1"><CheckCircle2 className="w-3 h-3" />{c.location}</div>
                  <p className="text-xs text-slate-700 whitespace-pre-wrap">{c.text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
