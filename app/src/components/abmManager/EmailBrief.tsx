import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, XCircle, Loader2, ChevronDown, ChevronRight } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { previewHtml } from './EmailPreviews';

// A short brief of the emails written for one campaign: how many, what each job title gets, product, clients named,
// the links and their UTM tags, and one sample. The person reads this instead of every email, then presses one OK.
export function EmailBrief({ cid, refreshKey }: { cid: string; refreshKey?: string }) {
  const [list, setList] = useState<any[] | null>(null);
  const [links, setLinks] = useState<Record<string, any>>({});
  const [sample, setSample] = useState(false);
  useEffect(() => { apiClient<any[]>(`/api/li-emails/drafts?campaign_id=${encodeURIComponent(cid)}`).then(d => setList(Array.isArray(d) ? d : [])).catch(() => setList([])); }, [cid, refreshKey]);

  const unsent = useMemo(() => (list || []).filter(d => d.send_status !== 'sent'), [list]);
  const groups = useMemo(() => {
    const m = new Map<string, any[]>();
    for (const d of unsent) { const k = d.title_brief || d.title || 'Other roles'; m.set(k, [...(m.get(k) || []), d]); }
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [unsent]);
  // Check the links of one email per job title (same template and UTM rules for the rest).
  useEffect(() => {
    for (const [, ds] of groups.slice(0, 8)) { const d = ds[0]; if (!links[d.id]) apiClient<any>(`/api/li-emails/${encodeURIComponent(d.id)}/links`).then(r => setLinks(x => ({ ...x, [d.id]: r }))).catch(e => setLinks(x => ({ ...x, [d.id]: { error: e.message, links: [] } }))); }
  }, [groups]);

  if (!list) return <div className="inline-flex items-center gap-1 text-[#5E5870]"><Loader2 className="w-3.5 h-3.5 animate-spin" />Preparing the brief…</div>;
  if (!unsent.length) return <div className="text-[#5E5870]">{list.length ? 'All emails of this campaign are sent.' : 'No emails written yet. The brief shows here as soon as they are written.'}</div>;

  const count = (xs: string[]) => { const m = new Map<string, number>(); xs.filter(Boolean).forEach(x => m.set(x, (m.get(x) || 0) + 1)); return [...m.entries()].sort((a, b) => b[1] - a[1]); };
  const products = count(unsent.map(d => d.solution));
  const clients = count(unsent.map(d => d.client_named));
  const noEmail = unsent.filter(d => !d.to_email).length;
  const issues = unsent.filter(d => (d.quality_issues || []).length).length;
  const checked = Object.values(links).filter((r: any) => r && !r.error);
  const allLinks = checked.flatMap((r: any) => r.links || []);
  const badLinks = allLinks.filter((l: any) => !l.ok);
  const button = allLinks.find((l: any) => l.kind === 'button'); const solLink = allLinks.find((l: any) => l.kind !== 'button' && l.label !== '(image)');
  const utmKeys = button ? Object.entries(button.utm || {}).filter(([k]) => k !== 'utm_term') : [];
  const s = unsent[0];

  return (
    <div className="border border-[#ECE4F3] rounded-xl bg-[#FAF8FC] p-3 space-y-2">
      <div className="font-semibold text-[#1C1726] text-[13px]">Brief of the emails written</div>
      <ul className="list-disc ml-4 space-y-1">
        <li><b>{unsent.length}</b> email(s) to {new Set(unsent.map(d => d.company).filter(Boolean)).size || 1} company(ies), each one written for that person's job title, LinkedIn headline and company About.{noEmail ? <span className="text-amber-700"> {noEmail} have no email address yet and will be skipped.</span> : ''}</li>
        <li>Mail Chain: this OK also covers the follow-ups. Email 2 and 3 go 3 days apart. Opened → a deeper email with a case study and the deck; not opened → a new angle and a new number (ABM Workflow → Mail Chain).</li>
        <li>Format: "Hi First name,", short paragraphs of up to 2 sentences, paragraph 1 uses a number from the data points list, one solution link and one button.</li>
        {products.length > 0 && <li>Product pitched: {products.map(([p, n]) => `${p} (${n})`).join(', ')}.</li>}
        {clients.length > 0 && <li>Live client named in paragraph 2 (bank and BFSI prospects): {clients.map(([c, n]) => `${c}${n > 1 ? ` (${n})` : ''}`).join(', ')}.</li>}
        {button && <li>Button: "{button.label}" opens {String(button.final_url || '').split('?')[0]}{button.short ? ' (short link)' : ''}.</li>}
        {solLink && <li>Solution link: {String(solLink.final_url || '').split('?')[0]}{solLink.short ? ' (short link)' : ''}.</li>}
        {utmKeys.length > 0 && <li>UTM on every link: {utmKeys.map(([k, v]) => `${k}=${v}`).join(', ')}, and utm_term = the person's role.</li>}
        <li className={issues ? 'text-amber-700' : ''}>{issues ? `${issues} email(s) have a writing note (see "See each email" below).` : 'Writing check: no notes.'}</li>
      </ul>
      <div className="font-semibold text-[#1C1726] pt-1">What each job title gets</div>
      <div className="overflow-x-auto border rounded-lg bg-white"><table className="w-full text-[11px]">
        <thead className="text-left text-slate-500 bg-[#FAF8FC]"><tr><th className="p-2">Job title</th><th>Emails</th><th>Product</th><th>Sample subject</th><th>Links</th></tr></thead>
        <tbody>{groups.map(([k, ds]) => { const r = links[ds[0].id];
          return <tr key={k} className="border-t align-top">
            <td className="p-2 font-semibold">{k}</td><td>{ds.length}</td><td>{ds[0].solution || '—'}</td><td className="max-w-[260px]">{ds[0].subject}</td>
            <td className="pr-2">{!r ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : r.error ? <span className="text-red-700">{r.error}</span> : (r.links || []).every((l: any) => l.ok)
              ? <span className="text-emerald-700 inline-flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" />UTM OK</span>
              : <span className="text-red-700 inline-flex items-center gap-1"><XCircle className="w-3.5 h-3.5" />{(r.links || []).filter((l: any) => !l.ok).length} link problem(s)</span>}</td>
          </tr>; })}</tbody></table></div>
      {badLinks.length > 0 && <div className="text-red-700">{badLinks.length} link(s) are missing UTM tags. The rule check will stop sending until this is fixed.</div>}
      <button onClick={() => setSample(x => !x)} className="text-[#530093] font-semibold inline-flex items-center gap-1">{sample ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}See one sample email ({s.to_name}{s.title ? `, ${s.title}` : ''})</button>
      {sample && <div className="space-y-1"><div><span className="text-slate-500">Subject:</span> <b>{s.subject}</b></div>
        <iframe title="sample-email" srcDoc={previewHtml(s.html)} sandbox="" className="w-full max-w-[640px] h-[680px] border rounded-lg bg-[#EEF0F8]" /></div>}
    </div>
  );
}
