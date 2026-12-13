import React, { useEffect, useState } from 'react';
import { apiClient } from '../../services/apiClient';

// The campaign picked on one email page is remembered for the others (LinkedIn & Emails, Drafts, Send Emails).
export function useSharedCampaign(): [any[], string, (id: string) => void] {
  const [camps, setCamps] = useState<any[]>([]);
  const [cid, setCidState] = useState<string>(() => { try { return localStorage.getItem('abm_campaign') || ''; } catch { return ''; } });
  useEffect(() => {
    const get = (tries: number) => apiClient<any[]>('/api/campaigns').then(c => { setCamps(c || []); if (c?.length && !c.some(x => x.id === cid)) setCid(c[0].id); })
      .catch(() => { if (tries > 0) setTimeout(() => get(tries - 1), 2000); }); // retry if the server was busy
    get(2);
  }, []);
  const setCid = (id: string) => { setCidState(id); try { localStorage.setItem('abm_campaign', id); } catch {} };
  return [camps, cid, setCid];
}

export type WriteOpts = { product: string; case_study: 'auto' | 'none' | 'custom'; case_study_links: string; links?: 'one' | 'auto' };
export const defaultOpts: WriteOpts = { product: '', case_study: 'auto', case_study_links: '', links: 'one' };

let productCache: any[] | null = null;
export const WriteOptions: React.FC<{ value: WriteOpts; onChange: (v: WriteOpts) => void; compact?: boolean }> = ({ value, onChange, compact }) => {
  const [products, setProducts] = useState<any[]>(productCache || []);
  useEffect(() => { if (!productCache) apiClient<any[]>('/api/email-products').then(p => { productCache = p; setProducts(p); }).catch(() => {}); }, []);
  const set = (k: keyof WriteOpts, v: any) => onChange({ ...value, [k]: v });
  return (
    <div className={`flex flex-wrap items-end gap-2 text-xs ${compact ? '' : 'p-2 border border-[#ECE4F3] rounded-lg bg-[#FAF8FC]'}`}>
      <ProductPicker products={products} value={value.product} onChange={v => set('product', v)} />
      <label className="font-semibold">Links
        <select value={value.links || 'one'} onChange={e => set('links', e.target.value)} className="block mt-1 border rounded px-2 py-1 font-normal bg-white">
          <option value="one">One solution link + button (short links)</option>
          <option value="auto">Solution, case study and other resources</option>
        </select></label>
      {value.links === 'auto' && <label className="font-semibold">Case study
        <select value={value.case_study} onChange={e => set('case_study', e.target.value)} className="block mt-1 border rounded px-2 py-1 font-normal bg-white">
          <option value="auto">Auto: pick from Knowledge Base</option>
          <option value="custom">My case study link(s)</option>
          <option value="none">No case study</option>
        </select></label>}
      {value.links === 'auto' && value.case_study === 'custom' && <label className="font-semibold flex-1 min-w-[220px]">Case study link(s)
        <input value={value.case_study_links} onChange={e => set('case_study_links', e.target.value)} placeholder="https://www.mfilterit.com/case-study/… (separate several with a space)" className="block mt-1 w-full border rounded px-2 py-1 font-normal" />
        {!/https?:\/\//.test(value.case_study_links) && <span className="font-normal text-amber-700">Paste a link, or it will be picked automatically.</span>}</label>}
    </div>
  );
};
export const optsBody = (o: WriteOpts) => ({ product: o.product, links: o.links || 'one', case_study: o.case_study === 'custom' && !/https?:\/\//.test(o.case_study_links) ? 'auto' : o.case_study, case_study_links: o.case_study_links });

// Tick one or more products. None ticked = Auto (best fit for each person).
const ProductPicker: React.FC<{ products: any[]; value: string; onChange: (v: string) => void }> = ({ products, value, onChange }) => {
  const [open, setOpen] = useState(false);
  const sel = value ? value.split(',').filter(Boolean) : [];
  const toggle = (id: string) => onChange((sel.includes(id) ? sel.filter(x => x !== id) : [...sel, id]).join(','));
  const label = !sel.length ? 'Auto: best fit for each person' : sel.length === 1 ? (products.find(p => p.id === sel[0])?.product || '1 product') : `${sel.length} products selected`;
  return (
    <div className="font-semibold relative">Product(s) to pitch
      <button type="button" onClick={() => setOpen(o => !o)} className="flex items-center justify-between gap-2 mt-1 border rounded px-2 py-1 font-normal bg-white min-w-[260px] max-w-[320px] text-left">
        <span className="truncate">{label}</span><span aria-hidden="true">▾</span></button>
      {open && <div className="absolute z-30 mt-1 w-[340px] max-h-80 overflow-auto bg-white border border-[#ECE4F3] rounded-lg shadow-lg p-2 font-normal">
        <label className="flex items-center gap-2 px-1 py-1 border-b mb-1 cursor-pointer"><input type="radio" checked={!sel.length} onChange={() => onChange('')} /> Auto: best fit for each person</label>
        {products.map(p => <label key={p.id} className="flex items-center gap-2 px-1 py-1 rounded hover:bg-[#FAF8FC] cursor-pointer">
          <input type="checkbox" checked={sel.includes(p.id)} onChange={() => toggle(p.id)} /> {p.product}</label>)}
        <div className="flex justify-between items-center pt-2 border-t mt-1 text-[11px] text-slate-500">
          <span>{sel.length > 1 ? 'AI picks the best of these for each person' : sel.length === 1 ? 'Every email pitches this product' : ''}</span>
          <button type="button" onClick={() => setOpen(false)} className="bg-[#530093] text-white rounded px-3 py-1 font-semibold">Done</button></div>
      </div>}
    </div>
  );
};
