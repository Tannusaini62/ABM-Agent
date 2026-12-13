import React, { useEffect, useMemo, useState } from 'react';
import { Image as ImageIcon, Loader2, Sparkles, Download, Trash2, ExternalLink, Upload, Wand2 } from 'lucide-react';
import { apiClient } from '../../services/apiClient';

// Image Library: every image in one place (made here, uploaded, or used in emails), plus the Brand Image Studio
// that makes new images from the mFilterIt brand guidelines (colours, logo, type, hexagon patterns).

const toB64 = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = no; r.readAsDataURL(f); });
const when = (d: any) => d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';

export function ImageLibraryView() {
  const [assets, setAssets] = useState<any[] | null>(null); const [folder, setFolder] = useState('All'); const [q, setQ] = useState('');
  const [camps, setCamps] = useState<any[]>([]); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const load = () => apiClient<any>('/api/email-assets').then(d => setAssets((d.assets || []).sort((a: any, b: any) => String(b.created_at || '').localeCompare(String(a.created_at || ''))))).catch(e => { setAssets([]); setMsg({ ok: false, text: e.message }); });
  useEffect(() => { load(); apiClient<any>('/api/campaign-hub').then(d => setCamps(d.campaigns || [])).catch(() => {}); }, []);
  const folders = useMemo(() => ['All', ...Array.from(new Set((assets || []).map(a => a.folder || 'Other')))], [assets]);
  const shown = (assets || []).filter(a => (folder === 'All' || (a.folder || 'Other') === folder) && (!q || `${a.name} ${a.headline || ''} ${a.folder}`.toLowerCase().includes(q.toLowerCase())));

  const useFor = async (a: any, cid: string, kind: 'banner_id' | 'logo_id') => {
    if (!cid) return;
    try { const r: any = await apiClient(`/api/campaigns/${cid}/email-images`, { method: 'PUT', body: JSON.stringify({ [kind]: a.id }) });
      setMsg({ ok: true, text: `Set as the ${kind === 'banner_id' ? 'banner' : 'logo'} for ${camps.find(c => c.id === cid)?.name || 'the campaign'}. ${r.emails_updated} unsent email(s) updated.` }); }
    catch (e: any) { setMsg({ ok: false, text: e.message }); }
  };
  const remove = async (a: any) => {
    if (!window.confirm(`Delete "${a.name}" from the image library?\n\nEmails that use it will no longer show it. The copy in Google Drive is kept.`)) return;
    try { await apiClient(`/api/email-assets/${a.id}`, { method: 'DELETE' }); load(); } catch (e: any) { setMsg({ ok: false, text: e.message }); }
  };
  const upload = () => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.accept = 'image/png,image/jpeg,image/gif,image/webp';
    inp.onchange = async () => {
      for (const f of Array.from(inp.files || [])) {
        try { await apiClient('/api/email-assets', { method: 'POST', body: JSON.stringify({ file_name: f.name, data_base64: await toB64(f), folder: 'Uploads' }) }); }
        catch (e: any) { setMsg({ ok: false, text: `${f.name}: ${e.message}` }); }
      }
      load();
    };
    inp.click();
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-16">
      <div className="rounded-2xl bg-gradient-to-r from-[#530093] to-[#A21094] text-white p-6 flex flex-wrap items-end gap-6">
        <div className="flex-1 min-w-[240px]"><div className="text-xs uppercase tracking-wider text-white/70 font-semibold">Image Library</div>
          <h1 className="text-2xl font-semibold mt-1">All your images in one place</h1>
          <p className="text-sm text-white/80 mt-1">Make on-brand images, keep every image here (and in Google Drive), and use them in campaign emails.</p></div>
        <div className="text-center"><div className="text-2xl font-semibold">{assets?.length ?? '…'}</div><div className="text-[11px] text-white/75">Images</div></div>
      </div>
      {msg && <div className={`text-xs rounded-lg p-2 border ${msg.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'}`}>{msg.text}</div>}

      <Studio library={assets || []} onSaved={(t) => { setMsg({ ok: true, text: t }); load(); }} onError={t => setMsg({ ok: false, text: t })} />

      <div className="bg-white border border-[#ECE4F3] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold text-[#1C1726] mr-2">All images</h2>
          {folders.map(f => <button key={f} onClick={() => setFolder(f)} className={`text-xs px-3 py-1 rounded-full border ${folder === f ? 'bg-[#530093] text-white border-[#530093]' : 'bg-white border-[#ECE4F3]'}`}>{f}</button>)}
          <div className="flex-1" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search images" className="text-xs border border-[#ECE4F3] rounded-lg px-3 py-1.5 w-48" />
          <button onClick={upload} className="text-xs font-semibold border border-[#530093] text-[#530093] rounded-lg px-3 py-1.5 inline-flex items-center gap-1"><Upload className="w-3.5 h-3.5" />Upload images</button>
        </div>
        {assets === null && <div className="text-xs text-[#5E5870] inline-flex items-center gap-1"><Loader2 className="w-3.5 h-3.5 animate-spin" />Loading…</div>}
        {assets && !shown.length && <div className="text-xs text-center text-[#5E5870] border border-dashed rounded-xl p-8">No images yet. Make one above or upload one.</div>}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {shown.map(a => (
            <div key={a.id} className="border border-[#ECE4F3] rounded-xl overflow-hidden flex flex-col">
              <div className="h-40 bg-[#F6F6F4] flex items-center justify-center"><img src={a.url} alt={a.name} className="max-h-full max-w-full object-contain" loading="lazy" /></div>
              <div className="p-3 space-y-2 text-xs flex-1 flex flex-col">
                <div className="font-semibold text-[#1C1726] truncate" title={a.name}>{a.headline || a.name}</div>
                <div className="text-[11px] text-[#8A7F99] flex flex-wrap gap-x-2">{a.folder && <span>{a.folder}</span>}{a.created_at && <span>{when(a.created_at)}</span>}
                  {a.drive_url ? <a href={a.drive_url} target="_blank" rel="noreferrer" className="text-[#530093] inline-flex items-center gap-0.5">In Google Drive<ExternalLink className="w-3 h-3" /></a> : <span>Stored in the app</span>}</div>
                <div className="flex-1" />
                <select defaultValue="" onChange={e => { const [k, cid] = e.target.value.split('|'); useFor(a, cid, k as any); e.target.value = ''; }} className="w-full border rounded px-2 py-1 text-[11px]">
                  <option value="">Use in a campaign email…</option>
                  {camps.map(c => <React.Fragment key={c.id}><option value={`banner_id|${c.id}`}>Banner · {c.name}</option><option value={`logo_id|${c.id}`}>Logo · {c.name}</option></React.Fragment>)}
                </select>
                <div className="flex gap-3">
                  <a href={a.url} download={a.name} className="text-[#530093] font-semibold inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" />Download</a>
                  {a.id !== 'ast_brandlogo' && <button onClick={() => remove(a)} className="text-red-600 inline-flex items-center gap-1"><Trash2 className="w-3.5 h-3.5" />Delete</button>}
                </div>
              </div>
            </div>))}
        </div>
      </div>
    </div>
  );
}

function Studio({ library, onSaved, onError }: { library: any[]; onSaved: (t: string) => void; onError: (t: string) => void }) {
  const [opt, setOpt] = useState<any>(null);
  const [f, setF] = useState({ format: 'email_banner', style: 'gradient', headline: '', subtitle: '', cta: '' });
  const [picMode, setPicMode] = useState<'none' | 'library' | 'ai' | 'upload'>('none');
  const [picId, setPicId] = useState(''); const [prompt, setPrompt] = useState('');
  const [picData, setPicData] = useState<{ base64: string; mime: string; ai?: boolean; model?: string } | null>(null);
  const [preview, setPreview] = useState(''); const [busy, setBusy] = useState('');
  useEffect(() => { apiClient<any>('/api/image-studio/options').then(setOpt).catch(() => {}); }, []);
  const pictures = library.filter(a => /image\/(png|jpe?g|webp)/.test(a.mime || '') && a.id !== 'ast_brandlogo');
  const body = (save: boolean) => ({ ...f, save,
    ...(picMode === 'library' && picId ? { picture_asset_id: picId } : {}),
    ...(picData ? { picture_base64: picData.base64, picture_mime: picData.mime, picture_from_ai: !!picData.ai, ai_model: picData.model, ai_prompt: picData.ai ? prompt : undefined } : picMode === 'ai' && prompt.trim() ? { ai_prompt: prompt } : {}) });
  const go = async (save: boolean) => {
    setBusy(save ? 'save' : 'preview');
    try {
      const r: any = await apiClient('/api/image-studio/generate', { method: 'POST', body: JSON.stringify(body(save)) });
      if (!save) { setPreview(r.preview); if (r.ai_picture) setPicData({ ...r.ai_picture, ai: true }); }
      else { setPreview(''); onSaved(`Saved "${r.asset.name}" to the image library${r.asset.drive_url ? ' and Google Drive' : ''}.${r.note ? ' ' + r.note : ''}`); }
    } catch (e: any) { onError(e.message); }
    setBusy('');
  };
  const set = (k: string, v: string) => { setF(x => ({ ...x, [k]: v })); setPreview(''); };
  const upPic = () => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/png,image/jpeg,image/webp';
    inp.onchange = async () => { const file = inp.files?.[0]; if (file) { setPicData({ base64: await toB64(file), mime: file.type || 'image/png' }); setPreview(''); } };
    inp.click();
  };
  const L = 'text-[11px] font-semibold text-[#1C1726] block';
  return (
    <div className="bg-white border border-[#ECE4F3] rounded-2xl p-5">
      <div className="flex items-center gap-2 mb-1"><Wand2 className="w-4 h-4 text-[#530093]" /><h2 className="font-semibold text-[#1C1726]">Brand Image Studio</h2></div>
      <p className="text-xs text-[#5E5870] mb-4">Every image follows the mFilterIt brand guidelines: purple-to-magenta gradient, yellow buttons, the official logo, a bold headline font and the hexagon, dot and bar patterns. You only write the words.</p>
      <div className="grid lg:grid-cols-[380px_1fr] gap-5">
        <div className="space-y-3 text-xs">
          <label className={L}>Size<select value={f.format} onChange={e => set('format', e.target.value)} className="mt-1 w-full border rounded px-2 py-1.5 font-normal">{(opt?.formats || []).map((x: any) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
          <div><span className={L}>Style</span><div className="mt-1 space-y-1">{(opt?.styles || []).map((x: any) => <label key={x.id} className="flex items-center gap-2"><input type="radio" checked={f.style === x.id} onChange={() => set('style', x.id)} />{x.label}</label>)}</div></div>
          <label className={L}>Headline<input value={f.headline} maxLength={90} onChange={e => set('headline', e.target.value)} placeholder="Stop ad fraud before it eats your budget" className="mt-1 w-full border rounded px-2 py-1.5 font-normal" /></label>
          <label className={L}>Line under the headline (optional)<input value={f.subtitle} maxLength={140} onChange={e => set('subtitle', e.target.value)} className="mt-1 w-full border rounded px-2 py-1.5 font-normal" /></label>
          <label className={L}>Button text (optional)<input value={f.cta} maxLength={30} onChange={e => set('cta', e.target.value)} placeholder="See how it works" className="mt-1 w-full border rounded px-2 py-1.5 font-normal" /></label>
          <div><span className={L}>Picture (optional, shown in the brand hexagon)</span>
            <div className="mt-1 flex flex-wrap gap-3">{([['none', 'No picture'], ['library', 'From the library'], ['ai', 'Make one with AI'], ['upload', 'From my computer']] as const).map(([k, l]) =>
              <label key={k} className="flex items-center gap-1"><input type="radio" checked={picMode === k} onChange={() => { setPicMode(k); setPicData(null); setPreview(''); }} />{l}</label>)}</div>
            {picMode === 'library' && <select value={picId} onChange={e => { setPicId(e.target.value); setPreview(''); }} className="mt-2 w-full border rounded px-2 py-1.5"><option value="">Choose a picture…</option>{pictures.map(a => <option key={a.id} value={a.id}>{a.folder} · {a.headline || a.name}</option>)}</select>}
            {picMode === 'ai' && (opt?.ai_pictures
              ? <><textarea value={prompt} onChange={e => { setPrompt(e.target.value); setPicData(null); setPreview(''); }} rows={2} placeholder="e.g. a shield protecting a phone from fake app installs" className="mt-2 w-full border rounded px-2 py-1.5" />
                  <p className="text-[11px] text-slate-500">Gemini draws the picture in brand colours, without any text. The words and logo always come from the brand template.{picData?.ai ? ' Picture ready: Preview again keeps it.' : ''}</p></>
              : <p className="mt-2 text-amber-700">AI pictures need GEMINI_API_KEY on the server.</p>)}
            {picMode === 'upload' && <button onClick={upPic} className="mt-2 border border-[#530093] text-[#530093] rounded px-2 py-1 inline-flex items-center gap-1"><Upload className="w-3.5 h-3.5" />{picData ? 'Change picture' : 'Choose picture'}</button>}
          </div>
          <div className="flex gap-2 pt-1">
            <button disabled={!!busy || !f.headline.trim()} onClick={() => go(false)} className="text-xs font-semibold border border-[#530093] text-[#530093] rounded-lg px-3 py-2 inline-flex items-center gap-1 disabled:opacity-40">{busy === 'preview' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}Preview</button>
            <button disabled={!!busy || !f.headline.trim()} onClick={() => go(true)} className="text-xs font-semibold bg-[#530093] text-white rounded-lg px-3 py-2 inline-flex items-center gap-1 disabled:opacity-40">{busy === 'save' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5" />}Save to library</button>
          </div>
          <p className="text-[11px] text-slate-500">{opt?.drive ? 'Saved images are also copied to Google Drive (Images folder).' : 'Google Drive is not connected, so images are kept in the app only.'}</p>
        </div>
        <div className="bg-[#F6F6F4] rounded-xl min-h-[260px] flex items-center justify-center p-3">
          {preview ? <img src={preview} alt="Preview" className="max-w-full max-h-[520px] rounded shadow" /> : <div className="text-xs text-slate-500 text-center">Write a headline and press Preview.</div>}
        </div>
      </div>
    </div>
  );
}
