import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, X, Pencil, Trash2, History, Plus, Upload, Loader2, Link2, Download, RotateCcw } from 'lucide-react';
import { apiClient } from '../../services/apiClient';

// Product knowledge: the approved facts the AI ABM Manager is allowed to use.
// Products & problem statements, product-wise ICPs (from your sheet), resources and CTAs.
// Everything starts as "Waiting for approval"; only approved entries reach the AI.

type Tab = 'products' | 'product_icp' | 'resource' | 'cta' | 'other';
const TABS: { key: Tab; label: string; cats: string[] }[] = [
  { key: 'products', label: 'Products & problems', cats: ['product', 'problem_statement'] },
  { key: 'product_icp', label: 'Product-wise ICPs', cats: ['product_icp'] },
  { key: 'resource', label: 'Resources', cats: ['resource'] },
  { key: 'cta', label: 'CTAs', cats: ['cta'] },
  { key: 'other', label: 'Other knowledge', cats: ['industry_mapping', 'business_model_mapping', 'feature', 'differentiator', 'email_sample', 'brand_guideline', 'campaign_history', 'compliance_policy'] },
];
const STATUS_LABEL: Record<string, [string, string]> = {
  pending: ['Waiting for approval', 'bg-amber-50 text-amber-700'], approved: ['Approved', 'bg-emerald-50 text-emerald-700'],
  rejected: ['Rejected', 'bg-red-50 text-red-700'], deleted: ['Deleted', 'bg-slate-100 text-slate-500'],
};
const toBase64 = (f: File) => new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = bad; r.readAsDataURL(f); });
const Status = ({ s }: { s: string }) => <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${STATUS_LABEL[s]?.[1] || ''}`}>{STATUS_LABEL[s]?.[0] || s}</span>;
const Btn = ({ children, onClick, disabled, kind = 'primary', title }: any) => (
  <button title={title} onClick={onClick} disabled={disabled} className={`text-xs font-semibold rounded-lg px-3 py-1.5 inline-flex items-center gap-1 disabled:opacity-50 ${kind === 'primary' ? 'bg-[#530093] text-white' : kind === 'danger' ? 'border border-red-200 text-red-700' : 'border border-[#ECE4F3] text-[#1C1726] bg-white'}`}>{children}</button>
);

export function ProductKnowledgeView() {
  const [meta, setMeta] = useState<any>(null);
  const [entries, setEntries] = useState<any[]>([]);
  const [counts, setCounts] = useState<Record<string, Record<string, number>>>({});
  const [tab, setTab] = useState<Tab>('products');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState('');
  const [form, setForm] = useState<any>(null);        // add / edit
  const [history, setHistory] = useState<any>(null);
  const [importer, setImporter] = useState<any>(null);

  const load = async () => {
    try { const d = await apiClient<any>(`/api/knowledge-entries?${new URLSearchParams({ ...(status ? { status } : {}), ...(q ? { q } : {}) })}`); setEntries(d.entries || []); setCounts(d.counts || {}); }
    catch (e: any) { setMsg({ ok: false, text: e.message }); }
  };
  useEffect(() => { apiClient<any>('/api/knowledge-entries/meta').then(setMeta).catch(() => {}); }, []);
  useEffect(() => { load(); }, [status, q]);
  const run = async (key: string, fn: () => Promise<any>, ok?: (r: any) => string) => {
    setBusy(key); setMsg(null);
    try { const r = await fn(); if (ok) setMsg({ ok: true, text: ok(r) }); await load(); return r; } catch (e: any) { setMsg({ ok: false, text: e.message }); } finally { setBusy(''); }
  };
  const cats = TABS.find(t => t.key === tab)!.cats;
  const shown = useMemo(() => entries.filter(e => cats.includes(e.category)), [entries, tab]);
  const pendingIn = (t: typeof TABS[number]) => t.cats.reduce((n, c) => n + (counts[c]?.pending || 0), 0);
  const review = (id: string, decision: 'approve' | 'reject') => run('r' + id, () => apiClient(`/api/knowledge-entries/${id}/review`, { method: 'POST', body: JSON.stringify({ decision }) }));
  const bulk = (decision: 'approve' | 'reject') => run('bulk', () => apiClient<any>('/api/knowledge-entries/review-bulk', { method: 'POST', body: JSON.stringify({ ids: sel, decision }) }),
    r => `${r.updated} updated.${r.blocked?.length ? ` Not approved (link did not open): ${r.blocked.join(', ')}.` : ''}`).then(() => setSel([]));
  const remove = (e: any) => { if (window.confirm(`Delete "${e.title}"? Its history is kept.`)) run('d' + e.id, () => apiClient(`/api/knowledge-entries/${e.id}`, { method: 'DELETE' })); };
  const loadBrief = () => run('brief', () => apiClient<any>('/api/knowledge-entries/load-brief-products', { method: 'POST' }), r => `Added ${r.added} entries from the brief, all waiting for approval.${r.already_there ? ` ${r.already_there} were already there.` : ''}`);
  const toggle = (id: string) => setSel(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id]);
  const products = useMemo(() => Array.from(new Set(entries.filter(e => e.category === 'product').map(e => e.title).concat((meta?.brief_products || []).map((x: any) => x.product)))).sort(), [entries, meta]);

  const Row = ({ e, children }: { e: any; children?: React.ReactNode }) => (
    <div className="flex items-start gap-2 py-2 px-3 hover:bg-[#FAF8FC]">
      {e.status !== 'deleted' && <input type="checkbox" className="mt-1" checked={sel.includes(e.id)} onChange={() => toggle(e.id)} />}
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2"><span className="text-xs font-semibold text-[#1C1726]">{e.title}</span><Status s={e.status} />
          <span className="text-[10px] text-slate-400">v{e.version} · {e.source}{e.approved_by ? ` · approved by ${e.approved_by}` : ''}</span></div>
        {children}
      </div>
      <div className="flex items-center gap-1 shrink-0">
        {e.status !== 'approved' && e.status !== 'deleted' && <button title="Approve" onClick={() => review(e.id, 'approve')} className="p-1 text-emerald-700 hover:bg-emerald-50 rounded"><Check className="w-3.5 h-3.5" /></button>}
        {e.status === 'pending' && <button title="Reject" onClick={() => review(e.id, 'reject')} className="p-1 text-red-700 hover:bg-red-50 rounded"><X className="w-3.5 h-3.5" /></button>}
        {e.status !== 'deleted' && <button title="Edit" onClick={() => setForm({ ...e, data: { ...e.data } })} className="p-1 text-slate-500 hover:bg-slate-100 rounded"><Pencil className="w-3.5 h-3.5" /></button>}
        <button title="History" onClick={async () => setHistory({ entry: e, versions: (await apiClient<any>(`/api/knowledge-entries/${e.id}/versions`)).versions })} className="p-1 text-slate-500 hover:bg-slate-100 rounded"><History className="w-3.5 h-3.5" /></button>
        {e.status !== 'deleted' && <button title="Delete" onClick={() => remove(e)} className="p-1 text-slate-400 hover:text-red-700 rounded"><Trash2 className="w-3.5 h-3.5" /></button>}
      </div>
    </div>
  );

  const byProduct = useMemo(() => {
    const m = new Map<string, any[]>(); for (const e of shown) { const k = e.product || '(no product)'; m.set(k, [...(m.get(k) || []), e]); }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [shown]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="text-base font-semibold text-[#1C1726]">Product knowledge</h2>
          <p className="text-xs text-[#5E5870]">The facts the AI ABM Manager may use. Only <b>approved</b> entries reach the AI. Every change is kept in the history.</p></div>
        <div className="flex flex-wrap gap-2">
          <Btn kind="secondary" onClick={loadBrief} disabled={!!busy}>{busy === 'brief' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}Load solutions from the brief</Btn>
          <Btn kind="secondary" onClick={() => setImporter({ step: 'file' })}><Upload className="w-3.5 h-3.5" />Import ICP sheet</Btn>
          <Btn onClick={() => setForm({ category: tab === 'products' ? 'problem_statement' : tab === 'other' ? 'feature' : tab, data: {} })}><Plus className="w-3.5 h-3.5" />Add entry</Btn>
        </div>
      </div>

      <div className="flex flex-wrap gap-1 border-b border-[#ECE4F3]">
        {TABS.map(t => <button key={t.key} onClick={() => { setTab(t.key); setSel([]); }} className={`text-xs font-semibold px-3 py-2 border-b-2 -mb-px ${tab === t.key ? 'border-[#530093] text-[#530093]' : 'border-transparent text-[#5E5870]'}`}>
          {t.label}{pendingIn(t) > 0 && <span className="ml-1.5 text-[10px] bg-amber-100 text-amber-800 rounded-full px-1.5">{pendingIn(t)}</span>}</button>)}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search" className="text-xs border border-[#ECE4F3] rounded-lg px-2 py-1.5 w-56" />
        <select value={status} onChange={e => setStatus(e.target.value)} className="text-xs border border-[#ECE4F3] rounded-lg px-2 py-1.5">
          <option value="">All (not deleted)</option><option value="pending">Waiting for approval</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="deleted">Deleted</option></select>
        {sel.length > 0 && <><span className="text-xs text-[#5E5870]">{sel.length} selected</span><Btn onClick={() => bulk('approve')} disabled={!!busy}><Check className="w-3.5 h-3.5" />Approve</Btn><Btn kind="danger" onClick={() => bulk('reject')} disabled={!!busy}><X className="w-3.5 h-3.5" />Reject</Btn>
          <button className="text-xs underline text-[#5E5870]" onClick={() => setSel([])}>Clear</button></>}
        {shown.length > 0 && sel.length === 0 && <button className="text-xs underline text-[#530093]" onClick={() => setSel(shown.filter(e => e.status === 'pending').map(e => e.id))}>Select all waiting</button>}
      </div>

      {msg && <div className={`text-xs rounded-lg p-2 border ${msg.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'}`}>{msg.text}</div>}

      {!shown.length && <div className="text-xs text-[#5E5870] bg-white border border-dashed border-[#ECE4F3] rounded-xl p-8 text-center">
        {tab === 'products' ? 'No products yet. Click "Load solutions from the brief" to add the 15 solutions and their problem statements for review.'
          : tab === 'product_icp' ? 'No product-wise ICPs yet. Click "Import ICP sheet" and choose your Excel or CSV file.'
          : tab === 'cta' ? 'No CTAs yet. "Load solutions from the brief" adds the CTA examples from the brief, or add your own.'
          : 'Nothing here yet. Click "Add entry".'}</div>}

      {(tab === 'products' || tab === 'product_icp' || tab === 'cta') && byProduct.map(([product, items]) => (
        <div key={product} className="bg-white border border-[#ECE4F3] rounded-xl">
          <div className="px-3 py-2 border-b border-[#ECE4F3] flex items-center gap-2"><span className="text-sm font-semibold text-[#1C1726]">{product}</span>
            {items[0]?.pillar && <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#530093]/10 text-[#530093]">{items[0].pillar}</span>}
            <span className="text-[11px] text-slate-400">{items.length} {tab === 'product_icp' ? 'job titles' : 'entries'}</span></div>
          <div className="divide-y divide-[#ECE4F3]">{items.sort((a, b) => (a.category === 'product' ? -1 : b.category === 'product' ? 1 : 0)).map(e => <Row key={e.id} e={e}>
            {e.category === 'product' && <div className="text-[11px] text-[#5E5870]">Product</div>}
            {e.category === 'product_icp' && <div className="text-[11px] text-[#5E5870]">{[e.data.department, e.data.seniority, e.data.sheet_name && `sheet "${e.data.sheet_name}" row ${e.data.sheet_row}`].filter(Boolean).join(' · ')}</div>}
            {e.category === 'cta' && <div className="text-[11px] text-[#5E5870]">{(e.data.products || []).join(', ')}{e.data.seniorities?.length ? ` · ${e.data.seniorities.join(', ')}` : ' · any seniority'}</div>}
            {e.category === 'problem_statement' && (e.data.personas?.length || e.data.keyword_cues?.length) ? <div className="text-[11px] text-[#5E5870]">{e.data.personas?.length ? `Personas: ${e.data.personas.join(', ')}. ` : ''}{e.data.keyword_cues?.length ? `Keyword cues: ${e.data.keyword_cues.join(', ')}.` : ''}</div> : null}
            {e.body && <div className="text-[11px] text-[#5E5870] line-clamp-2">{e.body}</div>}
          </Row>)}</div>
        </div>))}

      {(tab === 'resource' || tab === 'other') && shown.length > 0 && <div className="bg-white border border-[#ECE4F3] rounded-xl divide-y divide-[#ECE4F3]">{shown.map(e => <Row key={e.id} e={e}>
        <div className="text-[11px] text-[#5E5870] flex flex-wrap gap-x-2">
          {e.category !== 'resource' && <span>{meta?.categories?.[e.category]}</span>}
          {e.product && <span>{e.product}</span>}
          {e.data.resource_type && <span>{e.data.resource_type.replace('_', ' ')}</span>}
          {e.data.seniorities?.length > 0 && <span>{e.data.seniorities.join(', ')}</span>}
          {e.data.funnel_stage && <span>{e.data.funnel_stage}</span>}
          {e.data.publication_date && <span>{e.data.publication_date}</span>}
          {e.data.url && <a href={e.data.url} target="_blank" rel="noreferrer" className="text-[#530093] underline inline-flex items-center gap-0.5"><Link2 className="w-3 h-3" />link</a>}
          {e.data.link_check && <span className={e.data.link_check.ok ? 'text-emerald-700' : 'text-red-700'}>{e.data.link_check.ok ? 'link opens' : `link problem: ${e.data.link_check.error || e.data.link_check.status}`}</span>}
          {e.category === 'resource' && <button className="underline inline-flex items-center gap-0.5" onClick={() => run('c' + e.id, () => apiClient(`/api/knowledge-entries/${e.id}/check-link`, { method: 'POST' }))}><RotateCcw className="w-3 h-3" />check again</button>}
        </div>
      </Row>)}</div>}

      {form && <EntryForm meta={meta} products={products} value={form} onClose={() => setForm(null)} onSave={async (v: any) => {
        const r = await run('save', () => v.id ? apiClient(`/api/knowledge-entries/${v.id}`, { method: 'PATCH', body: JSON.stringify(v) }) : apiClient('/api/knowledge-entries', { method: 'POST', body: JSON.stringify(v) }), () => v.id ? 'Saved. It waits for approval again.' : 'Added. It waits for approval.');
        if (r) setForm(null);
      }} />}
      {history && <Modal title={`History: ${history.entry.title}`} onClose={() => setHistory(null)}>
        <div className="space-y-2 max-h-[60vh] overflow-y-auto">{history.versions.map((v: any) => <div key={v.id} className="border border-[#ECE4F3] rounded-lg p-2 text-xs">
          <div className="font-semibold">v{v.version} · {v.change}</div><div className="text-[#5E5870]">{v.changed_by || 'unknown'} · {new Date(v.changed_at).toLocaleString()}</div>
          <div className="text-[11px] mt-1">{v.snapshot.title}{v.snapshot.product ? ` (${v.snapshot.product})` : ''} · <Status s={v.snapshot.status} /></div></div>)}</div>
      </Modal>}
      {importer && <IcpImporter state={importer} setState={setImporter} onDone={(text: string) => { setImporter(null); setTab('product_icp'); setMsg({ ok: true, text }); load(); }} />}
    </div>
  );
}

function Modal({ title, children, onClose }: any) {
  return <div className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center p-4" onClick={onClose}>
    <div className="bg-white rounded-2xl w-full max-w-2xl p-5 space-y-3 shadow-xl" onClick={e => e.stopPropagation()}>
      <div className="flex items-center justify-between"><h3 className="text-sm font-semibold text-[#1C1726]">{title}</h3><button onClick={onClose}><X className="w-4 h-4" /></button></div>{children}</div></div>;
}

const L = ({ label, children }: any) => <label className="block text-xs space-y-1"><span className="font-semibold text-[#1C1726]">{label}</span>{children}</label>;

function EntryForm({ meta, products, value, onClose, onSave }: any) {
  const [v, setV] = useState<any>(value);
  const set = (k: string, x: any) => setV((o: any) => ({ ...o, [k]: x }));
  const setD = (k: string, x: any) => setV((o: any) => ({ ...o, data: { ...o.data, [k]: x } }));
  const csv = (a: any) => Array.isArray(a) ? a.join(', ') : a || '';
  const input = 'w-full text-xs border border-[#ECE4F3] rounded-lg px-2 py-1.5';
  const multi = (k: string, opts: readonly string[]) => <div className="flex flex-wrap gap-1">{opts.map(o => { const on = (v.data[k] || []).includes(o); return <button key={o} type="button" onClick={() => setD(k, on ? v.data[k].filter((x: string) => x !== o) : [...(v.data[k] || []), o])} className={`text-[11px] px-2 py-0.5 rounded-full border ${on ? 'bg-[#530093] text-white border-[#530093]' : 'border-[#ECE4F3]'}`}>{o}</button>; })}</div>;
  const c = v.category;
  return <Modal title={v.id ? 'Edit entry' : 'Add entry'} onClose={onClose}>
    <div className="grid sm:grid-cols-2 gap-3 max-h-[65vh] overflow-y-auto pr-1">
      {!v.id && <L label="Type"><select className={input} value={c} onChange={e => setV({ category: e.target.value, data: {} })}>{Object.entries(meta?.categories || {}).map(([k, l]: any) => <option key={k} value={k}>{l}</option>)}</select></L>}
      <L label={c === 'product_icp' ? 'Job title' : c === 'cta' ? 'CTA text' : c === 'problem_statement' ? 'Problem statement' : c === 'product' ? 'Product name' : 'Title'}><input className={input} value={v.title || ''} onChange={e => set('title', e.target.value)} /></L>
      {c !== 'product' && <L label="Product"><input list="kb-products" className={input} value={v.product || ''} onChange={e => set('product', e.target.value)} /><datalist id="kb-products">{products.map((p: string) => <option key={p} value={p} />)}</datalist></L>}
      <L label="Pillar"><select className={input} value={v.pillar || ''} onChange={e => set('pillar', e.target.value || null)}><option value="">(from product)</option>{(meta?.pillars || []).map((p: string) => <option key={p}>{p}</option>)}</select></L>
      {c === 'problem_statement' && <><L label="Personas (comma separated)"><input className={input} value={csv(v.data.personas)} onChange={e => setD('personas', e.target.value)} /></L>
        <L label="Keyword cues (comma separated)"><input className={input} value={csv(v.data.keyword_cues)} onChange={e => setD('keyword_cues', e.target.value)} /></L>
        <L label="Industries"><input className={input} value={csv(v.data.industries)} onChange={e => setD('industries', e.target.value)} /></L>
        <L label="Business models"><input className={input} value={csv(v.data.business_models)} onChange={e => setD('business_models', e.target.value)} /></L></>}
      {c === 'product_icp' && <><L label="Department"><input className={input} value={v.data.department || ''} onChange={e => setD('department', e.target.value)} /></L>
        <L label="Seniority"><select className={input} value={v.data.seniority || ''} onChange={e => setD('seniority', e.target.value || null)}><option value="">(not set)</option>{(meta?.seniorities || []).map((x: string) => <option key={x}>{x}</option>)}</select></L></>}
      {c === 'resource' && <><L label="Type"><select className={input} value={v.data.resource_type || ''} onChange={e => setD('resource_type', e.target.value)}><option value="">Choose…</option>{(meta?.resource_types || []).map((x: string) => <option key={x} value={x}>{x.replace('_', ' ')}</option>)}</select></L>
        <L label="Link (https://…)"><input className={input} value={v.data.url || ''} onChange={e => setD('url', e.target.value)} /></L>
        <L label="Industries"><input className={input} value={csv(v.data.industries)} onChange={e => setD('industries', e.target.value)} /></L>
        <L label="Problem statements"><input className={input} value={csv(v.data.problem_statements)} onChange={e => setD('problem_statements', e.target.value)} /></L>
        <L label="Geographies"><input className={input} value={csv(v.data.geographies)} onChange={e => setD('geographies', e.target.value)} /></L>
        <L label="Funnel stage"><select className={input} value={v.data.funnel_stage || ''} onChange={e => setD('funnel_stage', e.target.value || null)}><option value="">(not set)</option>{(meta?.funnel_stages || []).map((x: string) => <option key={x}>{x}</option>)}</select></L>
        <L label="Publication date (YYYY-MM-DD)"><input className={input} value={v.data.publication_date || ''} onChange={e => setD('publication_date', e.target.value)} /></L>
        <div className="sm:col-span-2"><L label="For seniority">{multi('seniorities', meta?.seniorities || [])}</L></div></>}
      {c === 'cta' && <><L label="Products (comma separated)"><input className={input} value={csv(v.data.products)} onChange={e => setD('products', e.target.value)} /></L>
        <div className="sm:col-span-2"><L label="For seniority (none = any)">{multi('seniorities', meta?.seniorities || [])}</L></div></>}
      {c === 'product' && <><L label="Product page link"><input className={input} value={v.data.url || ''} onChange={e => setD('url', e.target.value)} /></L>
        <L label="Capabilities (comma separated)"><input className={input} value={csv(v.data.capabilities)} onChange={e => setD('capabilities', e.target.value)} /></L></>}
      {!['product_icp', 'cta'].includes(c) && <div className="sm:col-span-2"><L label="Details"><textarea rows={4} className={input} value={v.body || ''} onChange={e => set('body', e.target.value)} /></L></div>}
    </div>
    <div className="flex justify-end gap-2 border-t pt-3"><Btn kind="secondary" onClick={onClose}>Cancel</Btn><Btn onClick={() => onSave(v)}>Save</Btn></div>
  </Modal>;
}

function IcpImporter({ state, setState, onDone }: any) {
  const ref = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const sheet = state.sheets?.find((s: any) => s.name === state.mapping?.sheet);
  const header: string[] = sheet ? (sheet.preview[(state.mapping.header_row || 1) - 1] || []).map((x: any) => String(x).trim()).filter(Boolean) : [];
  const setM = (k: string, x: any) => setState((s: any) => ({ ...s, mapping: { ...s.mapping, [k]: x }, dry: null }));
  const call = async (dry: boolean) => {
    setBusy(true); setErr('');
    try {
      const r = await apiClient<any>('/api/knowledge-entries/icp-import', { method: 'POST', body: JSON.stringify({ data_base64: state.b64, file_name: state.file_name, mapping: state.mapping, dry_run: dry }) });
      if (dry) setState((s: any) => ({ ...s, dry: r }));
      else onDone(`Imported ${r.imported} product and job title pairs (${r.status === 'approved' ? 'approved' : 'waiting for approval'}).${r.already_there ? ` ${r.already_there} were already there.` : ''}${r.skipped?.length ? ` ${r.skipped.length} rows skipped.` : ''}`);
    } catch (e: any) { setErr(e.message); }
    setBusy(false);
  };
  const pickFile = async (f?: File) => {
    if (!f) return; setBusy(true); setErr('');
    try { const b64 = await toBase64(f); const d = await apiClient<any>('/api/knowledge-entries/icp-import/preview', { method: 'POST', body: JSON.stringify({ data_base64: b64 }) });
      setState({ step: 'map', b64, file_name: f.name, sheets: d.sheets, mapping: { sheet: d.sheets[0]?.name, layout: 'rows', header_row: 1 } }); }
    catch (e: any) { setErr(e.message); }
    setBusy(false);
  };
  const input = 'w-full text-xs border border-[#ECE4F3] rounded-lg px-2 py-1.5';
  const colSel = (k: string, label: string, optional = false) => <label className="block text-xs space-y-1"><span className="font-semibold">{label}</span>
    <select className={input} value={state.mapping[k] || ''} onChange={e => setM(k, e.target.value || undefined)}><option value="">{optional ? '(none)' : 'Choose column…'}</option>{header.map(h => <option key={h}>{h}</option>)}</select></label>;
  return <Modal title="Import product-wise ICP sheet" onClose={() => setState(null)}>
    {state.step === 'file' && <div className="space-y-2 text-xs">
      <p className="text-[#5E5870]">Choose your Excel (.xlsx) or CSV file. Every product and job title is stored exactly as written in the sheet; nothing is replaced by AI.</p>
      <Btn onClick={() => ref.current?.click()} disabled={busy}>{busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}Choose file</Btn>
      <input ref={ref} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={e => pickFile(e.target.files?.[0])} />
    </div>}
    {state.step === 'map' && <div className="space-y-3 text-xs max-h-[65vh] overflow-y-auto">
      <div className="grid sm:grid-cols-3 gap-2">
        <label className="block space-y-1"><span className="font-semibold">Sheet</span><select className={input} value={state.mapping.sheet} onChange={e => setM('sheet', e.target.value)}>{state.sheets.map((s: any) => <option key={s.name}>{s.name}</option>)}</select></label>
        <label className="block space-y-1"><span className="font-semibold">Header row</span><input type="number" min={1} className={input} value={state.mapping.header_row} onChange={e => setM('header_row', Number(e.target.value) || 1)} /></label>
        <label className="block space-y-1"><span className="font-semibold">Layout</span><select className={input} value={state.mapping.layout} onChange={e => setM('layout', e.target.value)}>
          <option value="rows">One row per job title (Product column + Job title column)</option><option value="columns">One column per product (titles listed below)</option></select></label>
      </div>
      {state.mapping.layout === 'rows' && <div className="grid sm:grid-cols-4 gap-2">{colSel('product_col', 'Product column')}{colSel('title_col', 'Job title column')}{colSel('department_col', 'Department column', true)}{colSel('seniority_col', 'Seniority column', true)}</div>}
      {sheet && <div className="overflow-x-auto border border-[#ECE4F3] rounded-lg"><table className="text-[11px]"><tbody>{sheet.preview.slice(0, 8).map((r: any[], i: number) => <tr key={i} className={i === (state.mapping.header_row || 1) - 1 ? 'bg-[#530093]/10 font-semibold' : ''}>{r.slice(0, 8).map((c, j) => <td key={j} className="px-2 py-1 border-t border-[#ECE4F3] whitespace-nowrap max-w-[180px] truncate">{String(c)}</td>)}</tr>)}</tbody></table></div>}
      {state.dry && <div className="border border-[#ECE4F3] rounded-lg p-2 space-y-1"><div className="font-semibold">{state.dry.total} pairs found across {state.dry.products.length} products{state.dry.skipped?.length ? `, ${state.dry.skipped.length} rows skipped` : ''}. First ones:</div>
        {state.dry.pairs.slice(0, 15).map((p: any, i: number) => <div key={i}>{p.product} → <b>{p.job_title}</b> <span className="text-slate-400">(row {p.sheet_row})</span></div>)}</div>}
      {err && <div className="text-red-700">{err}</div>}
      <div className="flex justify-end gap-2 border-t pt-3"><Btn kind="secondary" onClick={() => call(true)} disabled={busy}>Check</Btn><Btn onClick={() => call(false)} disabled={busy || !state.dry}>{busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}Import {state.dry ? state.dry.total : ''}</Btn></div>
    </div>}
    {err && state.step === 'file' && <div className="text-xs text-red-700">{err}</div>}
  </Modal>;
}
