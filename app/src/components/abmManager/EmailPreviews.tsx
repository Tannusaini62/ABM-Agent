import React, { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, Loader2, Image as ImageIcon, ExternalLink } from 'lucide-react';
import { apiClient } from '../../services/apiClient';

// Every written email of one campaign exactly as it will be sent (layout, banner / hero image, button),
// with each link, the page it opens and its UTM tags checked.
// Images in the email point at this app's public https address. When the app is opened on http://localhost the
// preview loads them from here instead, so the logo and banner still show. The email itself is not changed.
export const previewHtml = (html: string) => {
  let h = String(html || '').replace(/\{\{UNSUB\}\}/g, '#');
  try { const here = window.location; if (here.protocol === 'http:') h = h.split(`https://${here.host}/`).join(`${here.origin}/`); } catch {}
  return h;
};

export function EmailPreviews({ cid, onReview }: { cid: string; onReview?: (id: string) => void }) {
  const [list, setList] = useState<any[] | null>(null);
  const [links, setLinks] = useState<Record<string, any>>({});
  const [show, setShow] = useState(4);
  const load = () => apiClient<any[]>(`/api/li-emails/drafts?campaign_id=${encodeURIComponent(cid)}`).then(d => setList(Array.isArray(d) ? d : [])).catch(() => setList([]));
  useEffect(() => { load(); }, [cid]);
  useEffect(() => {
    (list || []).slice(0, show).forEach(d => { if (!links[d.id]) apiClient<any>(`/api/li-emails/${encodeURIComponent(d.id)}/links`).then(r => setLinks(x => ({ ...x, [d.id]: r }))).catch(e => setLinks(x => ({ ...x, [d.id]: { error: e.message } }))); });
  }, [list, show]);
  if (!list) return <div className="text-xs text-[#5E5870] inline-flex items-center gap-1"><Loader2 className="w-3.5 h-3.5 animate-spin" />Loading email previews…</div>;
  if (!list.length) return <div className="text-xs text-[#5E5870] border border-dashed rounded-lg p-4 text-center">No emails written yet. Previews show here as soon as they are written.</div>;
  const allLinks = Object.values(links).flatMap((r: any) => r?.links || []);
  const bad = allLinks.filter((l: any) => !l.ok).length;
  return (
    <div className="space-y-3">
      <div className={`text-xs rounded-lg border p-2 flex items-center gap-1.5 ${bad ? 'border-red-200 bg-red-50 text-red-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
        {bad ? <XCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
        {bad ? `${bad} link(s) below are missing UTM tags.` : `Every link checked so far has utm_source, utm_medium, utm_campaign and utm_content (utm_term is the person's role).`}
        <button onClick={() => { setLinks({}); load(); }} className="ml-auto underline">Refresh</button>
      </div>
      {list.slice(0, show).map(d => { const r = links[d.id];
        return (
          <div key={d.id} className="border border-[#ECE4F3] rounded-xl bg-white p-3 grid lg:grid-cols-[minmax(0,620px)_1fr] gap-3">
            <div className="space-y-1">
              <div className="text-xs"><b>{d.to_name}</b>{d.title ? ` · ${d.title}` : ''}{d.company ? ` · ${d.company}` : ''} <span className="text-slate-500">&lt;{d.to_email || 'no email yet'}&gt;</span></div>
              <div className="text-xs"><span className="text-slate-500">Subject:</span> <b>{d.subject}</b></div>
              <iframe title={`email-${d.id}`} srcDoc={previewHtml(d.html)} sandbox="" className="w-full h-[680px] border rounded-lg bg-[#EEF0F8]" />
            </div>
            <div className="space-y-2 text-xs min-w-0">
              <div className="flex flex-wrap gap-1.5 items-center">
                <span className={`px-2 py-0.5 rounded-full font-semibold ${d.send_status === 'sent' ? 'bg-slate-100 text-slate-600' : d.status === 'approved' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{d.send_status === 'sent' ? 'Sent' : d.status === 'approved' ? 'Approved' : 'Needs review'}</span>
                {d.title_brief && <span className="px-2 py-0.5 rounded-full bg-[#530093]/10 text-[#530093]">Written for: {d.title_brief}</span>}
                {d.solution && <span className="px-2 py-0.5 rounded-full bg-slate-100">Product: {d.solution}</span>}
                {d.client_named && <span className="px-2 py-0.5 rounded-full bg-slate-100">Client named: {d.client_named}</span>}
                {onReview && d.send_status !== 'sent' && <button onClick={() => onReview(d.id)} className="ml-auto text-[#530093] font-semibold underline">Edit / approve</button>}
              </div>
              {(d.quality_issues || []).length > 0 && <ul className="list-disc ml-4 text-amber-700">{d.quality_issues.map((q: string, i: number) => <li key={i}>{q}</li>)}</ul>}
              <div className="flex items-center gap-1.5"><ImageIcon className="w-3.5 h-3.5 text-[#530093]" />
                {!r ? 'Checking…' : r.banner ? <>Banner / hero image: {r.banner_source} <a href={r.banner} target="_blank" rel="noreferrer" className="underline text-[#530093]">open</a></> : <span className="text-amber-700">No banner image. Pick one in step 6 (campaign images) or in Email Designer.</span>}</div>
              {r?.short_failed && <div className="text-amber-700">TinyURL did not answer for this email, so the full tracked link is used.</div>}
              <div className="font-semibold text-[#1C1726] pt-1">Links in this email</div>
              {!r ? <div className="inline-flex items-center gap-1 text-slate-500"><Loader2 className="w-3.5 h-3.5 animate-spin" />Checking links…</div> : r.error ? <div className="text-red-700">{r.error}</div> :
                <div className="space-y-2">{r.links.map((l: any, i: number) => (
                  <div key={i} className={`border rounded-lg p-2 ${l.ok ? 'border-[#ECE4F3]' : 'border-red-200 bg-red-50'}`}>
                    <div className="flex items-center gap-1.5">{l.ok ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> : <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />}
                      <b>{l.kind === 'button' ? `Button: ${l.label}` : l.label || 'Link'}</b>{l.problem && <span className="text-red-700">({l.problem})</span>}</div>
                    <div className="truncate">In the email: <a href={l.href} target="_blank" rel="noreferrer" className="text-[#530093] underline">{l.href}</a>{l.short ? ' (short link)' : ''}</div>
                    <div className="break-all text-slate-600">Opens: {l.final_url} <a href={l.final_url} target="_blank" rel="noreferrer" className="inline-block align-middle"><ExternalLink className="w-3 h-3" /></a></div>
                    {Object.keys(l.utm).length > 0 && <div className="flex flex-wrap gap-1 pt-1">{Object.entries(l.utm).map(([k, v]) => <span key={k} className="px-1.5 py-0.5 rounded bg-[#FAF8FC] border border-[#ECE4F3] font-mono text-[10px]">{k}={String(v)}</span>)}</div>}
                  </div>))}
                  {!r.links.length && <div className="text-slate-500">No links.</div>}</div>}
            </div>
          </div>);
      })}
      {list.length > show && <button onClick={() => setShow(s => s + 4)} className="text-xs font-semibold text-[#530093] underline">Show {Math.min(4, list.length - show)} more ({list.length - show} left)</button>}
    </div>
  );
}
