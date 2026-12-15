import React, { useEffect, useState } from 'react';
import { apiClient } from '../../services/apiClient';
import { useSharedCampaign, WriteOptions, defaultOpts, optsBody, type WriteOpts } from './writeOptions';

const CTA_PRESETS: [string, string][] = [['Book a 20-minute demo', 'https://www.mfilterit.com/contact-us'], ['Talk to our team', 'https://www.mfilterit.com/contact-us'], ['See how it works', 'https://www.mfilterit.com'], ['Get a free audit', 'https://www.mfilterit.com/contact-us']];
const TYPE_LABEL: Record<string, string> = { case_study: 'Case study', blog: 'Blog', report: 'Report', solution: 'Solution', product: 'Product page', deck: 'Presentation (PPT)', page: 'Page' };

// One row per ICP person with their LinkedIn data; each gets their own email.
export const LinkedInEmailsView: React.FC<{ onSeeAll: () => void }> = ({ onSeeAll }) => {
  const [campaigns, cid, setCid] = useSharedCampaign();
  const [opts, setOpts] = useState<WriteOpts>(defaultOpts);
  const [rows, setRows] = useState<any[] | null>(null);
  const [busy, setBusy] = useState<string>('');
  const [err, setErr] = useState('');
  const [open, setOpen] = useState<any>(null);

  const load = () => apiClient<any[]>(`/api/li-emails?campaign_id=${encodeURIComponent(cid)}`).then(setRows).catch(e => setErr(e.message));
  useEffect(() => { if (cid) { setRows(null); load(); } }, [cid]);

  const [best, setBest] = useState(false); const [progress, setProgress] = useState('');
  const [showDesign, setShowDesign] = useState(false);
  const writeOne = (r: any) => apiClient<any>(`/api/li-emails/${encodeURIComponent(r.id)}/write`, { method: 'POST', body: JSON.stringify({ quality: best ? 'best' : 'fast', ...optsBody(opts) }) });
  const write = async (r: any) => {
    setBusy(r.id); setErr('');
    try { const d = await writeOne(r); await load(); setOpen(d); }
    catch (e: any) { setErr(`${r.full_name}: ${e.message}`); } finally { setBusy(''); }
  };
  // Writes 4 emails at the same time.
  const writeAll = async () => {
    const todo = (rows || []).filter(x => !x.draft); let done = 0; const fails: string[] = []; setBusy('all'); setErr('');
    const worker = async () => { while (todo.length) { const r = todo.shift()!; try { await writeOne(r); } catch (e: any) { fails.push(`${r.full_name}: ${e.message}`); } done++; setProgress(`${done} written…`); } };
    await Promise.all([worker(), worker(), worker(), worker()]);
    setBusy(''); setProgress(''); if (fails.length) setErr(fails.join(' · ')); load();
  };
  const see = async (r: any) => { try { setOpen(await apiClient(`/api/li-emails/${encodeURIComponent(r.id)}`)); } catch (e: any) { setErr(e.message); } };

  return (
    <div className="space-y-4 max-w-7xl mx-auto pb-12">
      <div className="bg-white border border-[#ECE4F3] rounded-2xl p-5">
        <h2 className="font-bold text-[#1C1726]">LinkedIn &amp; Emails</h2>
        <p className="text-xs text-slate-500">Everyone you added to the campaign's ICP. Each person gets their <b>own</b> email, written from their job title, LinkedIn headline, recent roles and company — plus the most relevant case study, blog, solution page and PPT.</p>
        <div className="mt-3 flex flex-wrap gap-2 items-center">
          <select value={cid} onChange={e => setCid(e.target.value)} className="border rounded-lg px-2 py-1.5 text-sm">
            {campaigns.length === 0 && <option value="">No campaigns yet</option>}
            {campaigns.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <button onClick={() => {
            const cols = ['full_name', 'title', 'email', 'company', 'linkedin_url', 'headline', 'summary'];
            const q = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
            const csv = [['Name', 'Job title', 'Email', 'Company', 'LinkedIn', 'Headline', 'Profile summary', 'Email subject'].join(','), ...(rows || []).map(r => [...cols.map(c => q(r[c])), q(r.draft?.subject)].join(','))].join('\n');
            const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'linkedin-profiles.csv'; a.click();
          }} disabled={!rows?.length} className="border rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50">Download sheet (CSV)</button>
          <button onClick={writeAll} disabled={!!busy || !rows?.some(r => !r.draft)} className="bg-[#530093] text-white rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50">{busy === 'all' ? `Writing… ${progress}` : 'Write emails for everyone without one'}</button>
          <label className="text-xs flex items-center gap-1" title="Fast: a few seconds per email. Best quality: slower, uses Gemini Pro."><input type="checkbox" checked={best} onChange={e => setBest(e.target.checked)} /> Best quality (slower)</label>
          <button onClick={() => setShowDesign(v => !v)} className="border rounded-lg px-3 py-1.5 text-xs font-semibold">🎨 Email design (logo, banner, button)</button>
        </div>
        <div className="mt-3"><WriteOptions value={opts} onChange={setOpts} /></div>
        {showDesign && <EmailDesignPanel onApplied={load} />}
        {err && <div className="mt-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">{err}</div>}
      </div>

      <div className="bg-white border border-[#ECE4F3] rounded-2xl overflow-x-auto">
        <table className="w-full text-xs">
          <thead><tr className="text-left text-slate-500 border-b bg-[#FAF8FC]"><th className="p-3">Name</th><th>Email</th><th>Company</th><th>LinkedIn</th><th>Headline</th><th>Profile summary</th><th className="text-right p-3">Email</th></tr></thead>
          <tbody>
            {rows === null && <tr><td colSpan={7} className="p-4 text-slate-500">Loading…</td></tr>}
            {rows?.length === 0 && <tr><td colSpan={7} className="p-4 text-slate-500">No people in this campaign's ICP yet. Add them in ICP Builder → Find people → Add to ICP.</td></tr>}
            {rows?.map(r => (
              <tr key={r.id} className="border-b align-top">
                <td className="p-3"><div className="font-semibold text-[#1C1726]">{r.full_name}</div><div className="text-slate-500">{r.title || '—'}</div></td>
                <td className="py-3">{r.email || <span className="text-slate-400">not revealed</span>}</td>
                <td className="py-3">{r.company || '—'}{r.company_industry && <div className="text-slate-400">{r.company_industry}</div>}</td>
                <td className="py-3">{r.linkedin_url ? <a href={r.linkedin_url} target="_blank" rel="noreferrer" className="text-[#0A66C2] underline">Profile</a> : <span className="text-slate-400">reveal in ICP Builder</span>}</td>
                <td className="py-3 max-w-[220px]">{r.headline || <span className="text-slate-400">—</span>}</td>
                <td className="py-3 max-w-[260px] text-slate-600">{r.summary || r.company_about?.slice(0, 160) || <span className="text-slate-400">reveal the profile for more detail</span>}</td>
                <td className="p-3 text-right whitespace-nowrap space-x-1">
                  <button onClick={() => write(r)} disabled={!!busy} className="bg-[#530093] text-white rounded px-2 py-1 font-semibold disabled:opacity-50">{busy === r.id ? 'Writing…' : r.draft ? 'Rewrite' : 'Write an Email'}</button>
                  <button onClick={() => see(r)} disabled={!r.draft} className="border rounded px-2 py-1 font-semibold disabled:opacity-40">See Draft Email</button>
                </td>
              </tr>))}
          </tbody>
        </table>
        <div className="p-3 border-t flex justify-end"><button onClick={onSeeAll} className="bg-[#1C1726] text-white rounded-lg px-4 py-2 text-xs font-semibold">See All Draft Emails →</button></div>
      </div>
      {open && <DraftEditor draft={open} onClose={() => { setOpen(null); load(); }} />}
    </div>
  );
};

// Review and edit one draft; the preview shows the real email (logo header, body, links).
export const DraftEditor: React.FC<{ draft: any; onClose: () => void }> = ({ draft, onClose }) => {
  const [d, setD] = useState(draft); const [subject, setSubject] = useState(draft.subject); const [body, setBody] = useState(draft.body);
  const [msg, setMsg] = useState('');
  const [links, setLinks] = useState<any[]>(draft.links || []);
  const [cta, setCta] = useState({ text: draft.cta_text || '', url: draft.cta_url || '' });
  const [banner, setBanner] = useState(draft.show_banner !== false);
  const [headline, setHeadline] = useState(draft.headline || ''); const [linkSentence, setLinkSentence] = useState(draft.link_sentence || '');
  const [bullets, setBullets] = useState<any[]>(draft.bullets || []);
  const [ropts, setRopts] = useState<WriteOpts>({ product: draft.opt_product || '', case_study: draft.opt_case_study || 'auto', case_study_links: (draft.opt_case_study_links || []).join(' '), links: draft.opt_links === 'auto' ? 'auto' : 'one' });
  const [rewriting, setRewriting] = useState(false);
  const applyDraft = (n: any) => { setD(n); setSubject(n.subject); setBody(n.body); setLinks(n.links || []); setHeadline(n.headline || ''); setLinkSentence(n.link_sentence || ''); setBullets(n.bullets || []); };
  const rewrite = async () => {
    setRewriting(true); setMsg('');
    try { applyDraft(await apiClient<any>(`/api/li-emails/${encodeURIComponent(d.person_id || d.id)}/write`, { method: 'POST', body: JSON.stringify(optsBody(ropts)) })); setMsg('Rewritten by AI — edit anything below, then Save.'); }
    catch (e: any) { setMsg(e.message); }
    setRewriting(false);
  };
  const save = async () => { try {
    const n = await apiClient<any>(`/api/li-emails/${encodeURIComponent(d.id)}`, { method: 'PUT', body: JSON.stringify({ subject, body, headline, link_sentence: linkSentence, bullets, links: links.filter(l => l.url), cta_text: cta.text, cta_url: cta.url, show_banner: banner }) });
    setD(n); setLinks(n.links || []); setMsg('Saved — preview updated.'); } catch (e: any) { setMsg(e.message); } };
  const setL = (i: number, k: string, v: string) => setLinks(x => x.map((l, j) => j === i ? { ...l, [k]: v } : l));
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-5xl max-h-[92vh] overflow-auto p-5 grid md:grid-cols-2 gap-4" onClick={e => e.stopPropagation()}>
        <div className="space-y-2">
          <div className="flex justify-between"><h3 className="font-bold">Email to {d.to_name}</h3><button onClick={onClose} className="text-xl text-slate-400">×</button></div>
          <div className="text-[11px] text-slate-500">{d.title}{d.company ? ` · ${d.company}` : ''}{d.to_email ? ` · ${d.to_email}` : ''}</div>
          {d.personalised_from && <div className="text-[11px] bg-[#FAF8FC] border rounded p-2"><b>Personalised from:</b> {d.personalised_from}{d.written_by && <span className="text-slate-400"> · written by {String(d.written_by).startsWith('claude') ? 'Claude' : `Gemini (${d.written_by})`}</span>}</div>}
          {d.quality_issues?.length > 0 && <div className="text-[11px] bg-amber-50 border border-amber-200 text-amber-900 rounded p-2"><b>Please check before approving:</b> {d.quality_issues.join('; ')}.</div>}
          <label className="block text-xs font-semibold">Subject<input value={subject} onChange={e => setSubject(e.target.value)} className="mt-1 w-full border rounded px-2 py-1.5 text-sm font-normal" /></label>
          <div className="border border-[#ECE4F3] rounded-lg p-2 space-y-2 bg-[#FAF8FC]"><div className="text-xs font-semibold">Rewrite with AI <span className="font-normal text-slate-500">(you can still edit everything after)</span></div>
            <WriteOptions value={ropts} onChange={setRopts} compact />
            <button disabled={rewriting} onClick={rewrite} className="bg-[#530093] text-white rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-60">{rewriting ? 'Rewriting…' : '↻ Rewrite this email'}</button></div>
          <label className="block text-xs font-semibold">Headline (big text at the top)<input value={headline} onChange={e => setHeadline(e.target.value)} className="mt-1 w-full border rounded px-2 py-1.5 text-sm font-normal" /></label>
          <label className="block text-xs font-semibold">Email<textarea value={body} onChange={e => setBody(e.target.value)} rows={12} className="mt-1 w-full border rounded px-2 py-1.5 text-sm font-normal" /></label>
          <div className="text-xs border rounded-lg p-2 space-y-1"><b>Bullet points</b>
            {bullets.map((b, i) => <div key={i} className="flex gap-1"><input value={b.lead} onChange={e => setBullets(x => x.map((y, j) => j === i ? { ...y, lead: e.target.value } : y))} placeholder="Bold part" className="border rounded px-1 py-1 w-32 font-semibold" />
              <input value={b.text} onChange={e => setBullets(x => x.map((y, j) => j === i ? { ...y, text: e.target.value } : y))} className="border rounded px-1 py-1 flex-1" />
              <button onClick={() => setBullets(x => x.filter((_, j) => j !== i))} className="text-red-600 px-1">✕</button></div>)}
            <button onClick={() => setBullets(x => [...x, { lead: '', text: '' }])} className="text-[#530093] font-semibold">+ Add bullet</button>
            <label className="block font-semibold pt-1">Link sentence <span className="font-normal text-slate-500">(words in [brackets] become the link to the first resource)</span>
              <input value={linkSentence} onChange={e => setLinkSentence(e.target.value)} className="mt-1 w-full border rounded px-2 py-1 font-normal" /></label>
          </div>
          <div className="text-xs border rounded-lg p-2 space-y-1.5"><b>Links in this email</b> <span className="text-slate-500">— suggested by AI from your Knowledge Base. Check them, change or add your own.</span>
            {links.map((l, i) => <div key={i} className="flex flex-wrap gap-1 items-center">
              <select value={l.type} onChange={e => setL(i, 'type', e.target.value)} className="border rounded px-1 py-1">{Object.entries(TYPE_LABEL).concat([['custom', 'Link']]).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              <input value={l.title} onChange={e => setL(i, 'title', e.target.value)} placeholder="Title" className="border rounded px-1 py-1 w-36" />
              <input value={l.url} onChange={e => setL(i, 'url', e.target.value)} placeholder="https://…" className="border rounded px-1 py-1 flex-1" />
              <a href={l.url} target="_blank" rel="noreferrer" className="text-[#530093]">open</a>
              <button onClick={() => setLinks(x => x.filter((_, j) => j !== i))} className="text-red-600 px-1">✕</button>
              {l.type === 'deck' && l.anyone_with_link === false && <span className="text-amber-700" title="Set 'Anyone with the link' in Drive">⚠ not shared</span>}
              {d.short?.[l.url] && <span className="basis-full text-[10px] text-slate-500 pl-1">Short: <span className="font-mono text-[#530093]">{d.short[l.url].replace(/^https?:\/\//, '')}</span>{d.utm?.[l.url] && d.utm[l.url] !== l.url && <> · UTM: <span className="font-mono break-all">{d.utm[l.url]}</span></>}</span>}</div>)}
            <button onClick={() => setLinks(x => [...x, { type: 'custom', title: '', url: '' }])} className="text-[#530093] font-semibold">+ Add a link (PPT, case study, page…)</button>
          </div>
          <div className="text-xs border rounded-lg p-2 space-y-1"><b>Button (CTA) &amp; banner</b>
            <div className="flex flex-wrap gap-1">{CTA_PRESETS.map(([t, u]) => <button key={t} onClick={() => setCta({ text: t, url: u })} className={`border rounded-full px-2 py-0.5 ${cta.text === t ? 'bg-[#530093] text-white' : ''}`}>{t}</button>)}
              <button onClick={() => setCta({ text: '', url: '' })} className="border rounded-full px-2 py-0.5 text-slate-500">Use default</button></div> <span className="text-slate-500">(leave empty to use the default from Email design)</span>
            <div className="flex gap-1"><input value={cta.text} onChange={e => setCta({ ...cta, text: e.target.value })} placeholder="Button text, e.g. Book a demo" className="border rounded px-1 py-1 w-44" />
              <input value={cta.url} onChange={e => setCta({ ...cta, url: e.target.value })} placeholder="Button link https://…" className="border rounded px-1 py-1 flex-1" /></div>
            <label className="flex items-center gap-1"><input type="checkbox" checked={banner} onChange={e => setBanner(e.target.checked)} /> Show banner image</label>
          </div>
          {d.drive_html_url && <a href={d.drive_html_url} target="_blank" rel="noreferrer" className="text-xs text-[#530093] underline">📁 Saved in Google Drive (Emails folder)</a>}
          <div className="flex gap-2 items-center"><button onClick={save} className="bg-[#530093] text-white rounded-lg px-4 py-2 text-xs font-semibold">Save changes</button><span className="text-xs text-slate-500">{msg}</span></div>
        </div>
        <div><div className="text-xs font-semibold mb-1">Preview</div><iframe title="email preview" srcDoc={d.html} className="w-full h-[70vh] border rounded-lg bg-white" /></div>
      </div>
    </div>
  );
};

// All drafts, each shown as the finished email.
export const AllDraftsView: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const [list, setList] = useState<any[] | null>(null); const [open, setOpen] = useState<any>(null);
  const [camps, cid, setCid] = useSharedCampaign();
  const load = () => apiClient<any[]>(`/api/li-emails/drafts${cid ? `?campaign_id=${encodeURIComponent(cid)}` : ''}`).then(setList).catch(() => setList([]));
  useEffect(() => { setList(null); load(); }, [cid]);
  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-12">
      <div className="flex items-center justify-between"><div className="flex items-center gap-3"><h2 className="font-bold text-[#1C1726]">Draft Emails ({list?.length ?? '…'})</h2>
        <select value={cid} onChange={e => setCid(e.target.value)} className="border rounded-lg px-2 py-1 text-sm">{camps.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div><button onClick={onBack} className="border rounded-lg px-3 py-1.5 text-xs font-semibold">← Back to LinkedIn &amp; Emails</button></div>
      {list?.length === 0 && <div className="text-sm text-slate-500">No drafts yet.</div>}
      <div className="grid md:grid-cols-2 gap-4">
        {list?.map(d => (
          <div key={d.id} className="bg-white border border-[#ECE4F3] rounded-2xl p-3 space-y-2">
            <div className="flex justify-between items-start gap-2"><div><div className="font-semibold text-sm">{d.to_name} <span className="text-slate-400 font-normal">· {d.title}</span></div><div className="text-xs text-slate-500">{d.company} · {d.solution || ''} · <b>{d.subject}</b></div></div>
              <button onClick={() => setOpen(d)} className="border rounded px-2 py-1 text-xs font-semibold shrink-0">Review / edit</button></div>
            <iframe title={`draft-${d.id}`} srcDoc={d.html} className="w-full h-80 border rounded-lg bg-white" />
          </div>))}
      </div>
      {open && <DraftEditor draft={open} onClose={() => { setOpen(null); load(); }} />}
    </div>
  );
};

// Logo is added automatically. Banner image + main button are set once here and used in every email.
const EmailDesignPanel: React.FC<{ onApplied: () => void }> = ({ onApplied }) => {
  const [d, setD] = useState<any>(null); const [msg, setMsg] = useState(''); const [ver, setVer] = useState(Date.now());
  useEffect(() => { apiClient<any>('/api/email-design').then(setD).catch(e => setMsg(e.message)); }, []);
  const put = async (body: any, ok: string) => { try { setD(await apiClient<any>('/api/email-design', { method: 'PUT', body: JSON.stringify(body) })); setVer(Date.now()); setMsg(ok); } catch (e: any) { setMsg(e.message); } };
  const upload = (f?: File) => { if (!f) return; const r = new FileReader(); r.onload = () => put({ banner_base64: r.result }, 'Banner saved.'); r.readAsDataURL(f); };
  const apply = async () => { try { const r = await apiClient<any>('/api/li-emails/rebuild-html', { method: 'POST' }); setMsg(`Design applied to ${r.updated} drafts.`); onApplied(); } catch (e: any) { setMsg(e.message); } };
  if (!d) return <div className="mt-3 text-xs text-slate-500">{msg || 'Loading…'}</div>;
  return (
    <div className="mt-3 border rounded-xl p-3 bg-[#FAF8FC] grid md:grid-cols-2 gap-3 text-xs">
      <div className="space-y-2">
        <div><b>Email template</b>
          <div className="flex gap-2 mt-1">{[['branded', 'Branded', 'Logo header, banner, buttons, link cards, dark footer'], ['personal', 'Personal', 'Looks like a normal 1:1 email; small logo in the signature']].map(([k, t, h]) =>
            <button key={k} onClick={() => put({ template: k }, `${t} template selected — click "Apply" below to update drafts.`)} className={`flex-1 text-left border rounded-lg p-2 ${(d.template || 'branded') === k ? 'border-[#530093] bg-white ring-1 ring-[#530093]' : 'bg-white'}`}><b>{t}</b><div className="text-slate-500">{h}</div></button>)}</div></div>
        {d.template === 'personal' && <div className="flex gap-1"><input defaultValue={d.sender_name} onBlur={e => put({ sender_name: e.target.value }, 'Saved.')} placeholder="Sender name (signature)" className="flex-1 border rounded px-2 py-1" />
          <input defaultValue={d.sender_title} onBlur={e => put({ sender_title: e.target.value }, 'Saved.')} placeholder="Sender title" className="flex-1 border rounded px-2 py-1" /></div>}
        <div><b>Logo</b> — added automatically at the top of every email.<img src="/brand/mfilterit-logo.png" alt="mFilterIt" className="h-6 mt-1" /></div>
        <div><b>Banner image</b> (shown under the logo; best size 1200×400, under 650 KB)
          {d.has_banner && <img src={`/api/email-assets/banner?v=${ver}`} alt="banner" className="mt-1 w-full rounded border" />}
          <div className="flex gap-2 mt-1 items-center"><input type="file" accept="image/png,image/jpeg,image/gif,image/webp" onChange={e => upload(e.target.files?.[0])} />
            {d.has_banner && <button onClick={() => put({ remove_banner: true }, 'Banner removed.')} className="text-red-600">Remove</button>}</div>
          <label className="flex items-center gap-1 mt-1"><input type="checkbox" checked={d.show_banner !== false} onChange={e => put({ show_banner: e.target.checked }, 'Saved.')} /> Show banner in emails</label>
          <input defaultValue={d.banner_link} onBlur={e => put({ banner_link: e.target.value }, 'Saved.')} placeholder="Banner click link https://…" className="mt-1 w-full border rounded px-2 py-1" /></div>
      </div>
      <div className="space-y-2">
        <div><b>Main button (CTA)</b>
          <input defaultValue={d.cta_text} onBlur={e => put({ cta_text: e.target.value }, 'Saved.')} placeholder="Book a 20-minute demo" className="mt-1 w-full border rounded px-2 py-1" />
          <input defaultValue={d.cta_url} onBlur={e => put({ cta_url: e.target.value }, 'Saved.')} placeholder="https://www.mfilterit.com/contact-us" className="mt-1 w-full border rounded px-2 py-1" /></div>
        <div className="flex flex-wrap gap-1">{CTA_PRESETS.map(([t, u]) => <button key={t} onClick={() => put({ cta_text: t, cta_url: u }, 'Button saved — reopen this panel to see it in the boxes.')} className="border rounded-full px-2 py-0.5 bg-white">{t}</button>)}</div>
        <div><b>Your main website</b> (email links and UTM tags use this, never this tool's address)
          <input defaultValue={d.website_url} onBlur={e => put({ website_url: e.target.value }, 'Saved — click "Apply design…" below to update drafts.')} placeholder="https://www.mfilterit.com" className="mt-1 w-full border rounded px-2 py-1 font-mono" /></div>
        <div><b>Links in emails</b>
          <div className="text-slate-500">Links go straight to pages on your website with UTM tags (utm_source=abm_email, utm_medium=email, utm_campaign, utm_content, utm_term). Clicks then show in your website analytics. For short tracked links on your own domain (e.g. <span className="font-mono">go.mfilterit.com/s/Ab3dEf</span>), add that domain here after IT points it to this app.</div>
          <div className="flex flex-wrap gap-1 my-1">{[['direct', 'Full website link + UTM'], ['tinyurl', 'Short link (tinyurl.com) of the UTM link']].map(([k, t]) =>
            <button key={k} onClick={() => put({ link_mode: k }, 'Saved — click "Apply design…" below to update drafts.')} className={`border rounded-full px-2 py-0.5 ${(d.link_mode || 'direct') === k ? 'bg-[#530093] text-white' : 'bg-white'}`}>{t}</button>)}</div>
          {d.link_mode === 'tinyurl' && <div className="text-amber-700">Note: spam filters trust links to your own domain more than public short links. Best: a short domain on mfilterit (below).</div>}
          <input defaultValue={d.short_domain} onBlur={e => put({ short_domain: e.target.value }, e.target.value ? 'Short links will use this domain — click "Apply" below.' : 'Links will go straight to mfilterit.com.')} placeholder="go.mfilterit.com (optional)" className="mt-1 w-full border rounded px-2 py-1 font-mono" /></div>
        <label className="flex items-start gap-1"><input type="checkbox" className="mt-0.5" checked={d.click_tracking === true} onChange={e => put({ click_tracking: e.target.checked }, e.target.checked ? 'Links will go through this app to count clicks (they show the app address).' : 'Links will show your website with UTM tags.')} /> Count clicks in this app (links then go through this app's address first). Off: links show your website.</label>
        <div><b>Company address (footer)</b><input defaultValue={d.company_address} onBlur={e => put({ company_address: e.target.value }, 'Saved.')} placeholder="e.g. mFilterIt, Noida, India" className="mt-1 w-full border rounded px-2 py-1" /></div>
        <div><b>Footer line</b><input defaultValue={d.footer_note} onBlur={e => put({ footer_note: e.target.value }, 'Saved.')} className="mt-1 w-full border rounded px-2 py-1" /></div>
        <div className="text-slate-500">The PPT link (if one matches the product) becomes a "View the presentation" button; case studies and blogs show as cards.</div>
        <button onClick={apply} className="bg-[#530093] text-white rounded-lg px-3 py-1.5 font-semibold">Apply design + short paragraphs to all existing drafts</button>
        {msg && <div className="text-[#530093]">{msg}</div>}
      </div>
    </div>
  );
};
