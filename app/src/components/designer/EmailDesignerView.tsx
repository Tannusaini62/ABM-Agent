import React, { useEffect, useMemo, useState } from 'react';
import { LayoutTemplate, Plus, Trash2, ArrowUp, ArrowDown, Monitor, Smartphone, Code2, Save, Copy, Send, AlertCircle, Loader2, BarChart3, Sparkles, RotateCcw, Users, PenTool } from 'lucide-react';
import { SentEmailsTab } from './SentEmailsTab';
import { apiClient } from '../../services/apiClient';
import { AudienceSubsetPicker, Subset } from '../mailchimp/MailchimpWorkspace';

// ----------------------------------------------------------------- blocks
type BlockType = 'header' | 'hero' | 'headline' | 'text' | 'image' | 'solution' | 'case_study' | 'blog' | 'cta' | 'social' | 'footer';
interface Block { id: string; type: BlockType; props: Record<string, string> }

const BRAND_LOGO = () => `${typeof window !== 'undefined' ? window.location.origin : ''}/api/email-assets/ast_brandlogo/raw`;
const DEFAULTS: Record<BlockType, Record<string, string>> = {
  header: { logo_url: '__BRAND__', alt: 'mFilterIt', bg: '#ffffff', align: 'center' },
  hero: { image_url: '', alt: '', link: '', title: 'Protect every rupee of your ad spend', subtitle: 'Ad fraud detection and brand safety by mFilterIt', bg: '#530093' },
  headline: { text: 'Headline', sub: '' },
  text: { text: 'Write your message here.' },
  image: { image_url: '', alt: '', link: '' },
  solution: { title: 'Solution name', text: 'What it does for this reader.', url: 'https://www.mfilterit.com/' },
  case_study: { title: 'Case study title', text: 'One-line takeaway (only from a real case study).', url: '' },
  blog: { title: 'Article title', text: 'Why it is relevant.', url: '' },
  cta: { label: 'Book a 20-minute call', url: 'https://www.mfilterit.com/contact-us', color: '#530093' },
  social: { linkedin: 'https://www.linkedin.com/company/mfilterit/', x: '', youtube: '' },
  footer: { logo_url: '__BRAND__', line1: 'Want to change how you receive these emails?', line2: 'You can', address: '*|LIST:ADDRESSLINE|*' }
};
const LABELS: Record<BlockType, string> = { header: 'Header / logo', hero: 'Hero banner', headline: 'Headline', text: 'Text', image: 'Image', solution: 'Solution', case_study: 'Case study', blog: 'Blog / guide', cta: 'CTA button', social: 'Social links', footer: 'Footer' };

const logo = (u = '') => (u === '__BRAND__' ? BRAND_LOGO() : u);
const esc = (s = '') => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const para = (s = '') => esc(s).split(/\n\s*\n/).map(p => `<p style="margin:0 0 14px 0;">${p.replace(/\n/g, '<br>')}</p>`).join('');
const FONT = "font-family:Arial,Helvetica,sans-serif;color:#1C1726;font-size:15px;line-height:1.55;";
const row = (inner: string, pad = '16px 28px') => `<tr><td style="padding:${pad};${FONT}">${inner}</td></tr>`;
const img = (p: Record<string, string>) => p.image_url
  ? `${p.link ? `<a href="${esc(p.link)}">` : ''}<img src="${esc(logo(p.image_url))}" alt="${esc(p.alt)}" width="600" style="display:block;width:100%;max-width:600px;height:auto;border:0;">${p.link ? '</a>' : ''}` : '';
const card = (p: Record<string, string>, kicker: string) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #E7E1EE;border-radius:8px;"><tr><td style="padding:16px;${FONT}">
   <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#530093;font-weight:bold;">${kicker}</div>
   <div style="font-size:16px;font-weight:bold;margin:6px 0;">${esc(p.title)}</div><div>${esc(p.text)}</div>
   ${p.url ? `<a href="${esc(p.url)}" style="color:#530093;font-weight:bold;text-decoration:none;">Read more &rarr;</a>` : ''}</td></tr></table>`;

function renderBlock(b: Block): string {
  const p = b.props;
  switch (b.type) {
    case 'header': return `<tr><td align="${p.align === 'left' ? 'left' : 'center'}" style="padding:24px 28px;background:${esc(p.bg)};">${p.logo_url ? `<img src="${esc(logo(p.logo_url))}" alt="${esc(p.alt)}" width="180" style="display:${p.align === 'left' ? 'block' : 'inline-block'};width:180px;max-width:60%;height:auto;border:0;">` : `<span style="${FONT}font-weight:bold;font-size:20px;color:#530093;">${esc(p.alt)}</span>`}</td></tr>`;
    case 'image': return p.image_url ? `<tr><td style="padding:0 28px 8px;">${img(p)}</td></tr>` : '';
    case 'hero': return p.image_url ? `<tr><td style="padding:0;">${img(p)}</td></tr>`
      : `<tr><td style="padding:0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td bgcolor="${esc(p.bg || '#530093')}" style="background:${esc(p.bg || '#530093')};background-image:linear-gradient(135deg,${esc(p.bg || '#530093')} 0%,#8A1FC1 100%);padding:40px 32px;text-align:left;">
        <div style="font-family:Arial,Helvetica,sans-serif;font-size:26px;line-height:1.25;font-weight:bold;color:#ffffff;">${esc(p.title)}</div>
        ${p.subtitle ? `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#E9D8FF;margin-top:10px;">${esc(p.subtitle)}</div>` : ''}
      </td></tr></table></td></tr>`;
    case 'headline': return row(`<h1 style="margin:0;font-size:24px;line-height:1.3;">${esc(p.text)}</h1>${p.sub ? `<p style="margin:8px 0 0;color:#5B5566;">${esc(p.sub)}</p>` : ''}`, '24px 28px 8px');
    case 'text': return row(para(p.text));
    case 'solution': return row(card(p, 'mFilterIt solution'));
    case 'case_study': return row(card(p, 'Case study'));
    case 'blog': return row(card(p, 'Recommended reading'));
    case 'cta': return row(`<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:${esc(p.color)};border-radius:6px;">
      <a href="${esc(p.url)}" style="display:inline-block;padding:12px 22px;${FONT}color:#ffffff;font-weight:bold;text-decoration:none;">${esc(p.label)}</a></td></tr></table>`, '8px 28px 20px');
    case 'social': return row(['linkedin', 'x', 'youtube'].filter(k => p[k]).map(k => `<a href="${esc(p[k])}" style="color:#530093;margin-right:14px;text-decoration:none;font-size:13px;">${k === 'x' ? 'X' : k[0].toUpperCase() + k.slice(1)}</a>`).join(''));
    case 'footer': return `<tr><td align="center" style="padding:32px 28px 28px;background:#ffffff;border-top:1px solid #EFEFEF;font-family:Arial,Helvetica,sans-serif;color:#111111;text-align:center;">
      ${p.logo_url ? `<img src="${esc(logo(p.logo_url))}" alt="mFilterIt" width="170" style="display:inline-block;width:170px;max-width:60%;height:auto;border:0;margin-bottom:22px;">` : ''}
      <p style="margin:0 0 10px;font-size:15px;line-height:1.5;">${esc(p.line1)}</p>
      <p style="margin:0;font-size:15px;line-height:1.5;">${esc(p.line2)} <a href="*|UPDATE_PROFILE|*" style="color:#111111;text-decoration:underline;">update your preferences</a> or <a href="*|UNSUB|*" style="color:#111111;text-decoration:underline;">unsubscribe</a></p>
      ${p.address ? `<p style="margin:18px 0 0;font-size:11px;color:#8A8A8A;line-height:1.5;">${p.address.includes('*|') ? p.address : esc(p.address)}</p>` : ''}
    </td></tr>`;
  }
}

export function renderEmailHtml(blocks: Block[], preheader = '') {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title></title>
<style>@media only screen and (max-width:620px){.wrap{width:100%!important}}</style></head>
<body style="margin:0;padding:0;background:#F2EFF5;">
<div style="display:none;max-height:0;overflow:hidden;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F2EFF5;"><tr><td align="center" style="padding:24px 8px;">
<table role="presentation" class="wrap" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;">
${blocks.map(renderBlock).join('\n')}
</table></td></tr></table></body></html>`;
}

const uid = () => Math.random().toString(36).slice(2, 9);
const mk = (t: BlockType, over: Record<string, string> = {}): Block => ({ id: uid(), type: t, props: { ...DEFAULTS[t], ...over } });
// A clean, professional mFilterIt outreach layout (all text editable).
const starter = (): Block[] => [
  mk('header'),
  mk('hero'),
  mk('text', { text: 'Hi *|FNAME|*,\n\nI am reaching out because teams like yours are scaling digital acquisition fast — and a growing share of clicks, installs and leads can come from invalid traffic.\n\nmFilterIt helps brands see exactly where that happens and stop paying for it.' }),
  mk('solution', { title: 'Ad Traffic Validation', text: 'Real-time detection of invalid clicks, installs and events across your paid channels, with evidence you can take to partners.', url: 'https://www.mfilterit.com/' }),
  mk('cta', { label: 'Book a 20-minute call' }),
  mk('text', { text: 'Best regards,\nmFilterIt Team' }),
  mk('footer')
];

// ----------------------------------------------------------------- view
export function EmailDesignerView() {
  const [blocks, setBlocks] = useState<Block[]>(starter);
  const [tab, setTab] = useState<'design' | 'people' | 'mailchimp'>('design');
  const [leftTab, setLeftTab] = useState<'blocks' | 'content' | 'images' | 'more'>('blocks');
  const [mcErr, setMcErr] = useState<string | null>(null);
  const [aiGoal, setAiGoal] = useState(''); const [aiIndustry, setAiIndustry] = useState(''); const [aiBusy, setAiBusy] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [mode, setMode] = useState<'desktop' | 'mobile' | 'html'>('desktop');
  const [htmlOverride, setHtmlOverride] = useState<string | null>(null);
  const [tplName, setTplName] = useState('Untitled template');
  const [tplId, setTplId] = useState<string | null>(null);
  const [role, setRole] = useState('');
  const [solution, setSolution] = useState('');
  const [kbQ, setKbQ] = useState(''); const [kbItems, setKbItems] = useState<any[] | null>(null); const [kbBusy, setKbBusy] = useState(false);
  const kbSearch = async () => {
    setKbBusy(true);
    try { const d: any = await apiClient(`/api/kb/email-content?q=${encodeURIComponent(kbQ)}&solution=${encodeURIComponent(solution)}`); setKbItems(d.items || []); }
    catch (e: any) { setMsg({ ok: false, text: e.message }); } finally { setKbBusy(false); }
  };
  // Inserts Knowledge Base content as a block. Public pages keep their real link; uploaded files
  // (PPT/PDF) are private, so only their text is used and no link is added.
  const addFromKb = (it: any) => {
    const t: BlockType = it.kind === 'case_study' ? 'case_study' : (it.kind === 'solution' || it.kind === 'product') ? 'solution' : it.kind === 'blog' ? 'blog' : 'text';
    const props = t === 'text' ? { text: it.summary || it.title } : { ...DEFAULTS[t], title: it.title, text: it.summary || DEFAULTS[t].text, url: it.url || '' };
    setHtmlOverride(null);
    setBlocks(bs => { const i = bs.findIndex(x => x.type === 'footer'); const c = [...bs]; const b = { id: uid(), type: t, props }; c.splice(i >= 0 ? i : c.length, 0, b); setSel(b.id); return c; });
    setMsg({ ok: true, text: `Added "${it.title}" from the Knowledge Base${it.url ? '' : ' (text only — uploaded files are private, no link)'}. Edit the wording before sending.` });
  };
  const [subject, setSubject] = useState('');
  const [preheader, setPreheader] = useState('');
  const [templates, setTemplates] = useState<any[]>([]);
  const [drafts, setDrafts] = useState<any[]>([]);
  const [dragId, setDragId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Mailchimp
  const [lists, setLists] = useState<any[]>([]);
  const [mc, setMc] = useState({ list_id: '', from_name: 'mFilterIt', reply_to: '', recipients: '', abm_campaign_id: '' });
  const [mcCampaigns, setMcCampaigns] = useState<any[]>([]);
  const [subset, setSubset] = useState<Subset>(null);
  // Image library + merge tags
  const [assets, setAssets] = useState<any[]>([]); const [folder, setFolder] = useState('All'); const [upFolder, setUpFolder] = useState('Headers'); const [upBusy, setUpBusy] = useState(false);
  const [mergeFields, setMergeFields] = useState<any[]>([]);
  const assetInput = React.useRef<HTMLInputElement>(null);
  const loadAssets = () => apiClient<any>('/api/email-assets').then(d => setAssets(d.assets || [])).catch(() => {});
  useEffect(() => { loadAssets(); }, []);
  useEffect(() => { if (mc.list_id) apiClient<any>(`/api/mc/lists/${mc.list_id}/merge-fields`).then(d => setMergeFields(d.merge_fields || [])).catch(() => setMergeFields([])); }, [mc.list_id]);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<any>(null);

  const html = useMemo(() => htmlOverride ?? renderEmailHtml(blocks, preheader), [blocks, preheader, htmlOverride]);
  const [imgCache, setImgCache] = useState<Record<string, string>>({});
  useEffect(() => {
    const ids = Array.from(new Set(Array.from(html.matchAll(/\/api\/email-assets\/(ast_[a-z0-9]+)\/raw/gi)).map(m => m[1]))).filter(id => !imgCache[id]);
    ids.forEach(id => fetch(`/api/email-assets/${id}/raw`).then(r => r.ok ? r.blob() : Promise.reject()).then(b => new Promise<string>(ok => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result)); fr.readAsDataURL(b); }))
      .then(d => setImgCache(c => ({ ...c, [id]: d }))).catch(() => {}));
  }, [html]);
  const previewHtml = useMemo(() => html.replace(/(?:https?:\/\/[^"'\s)]+)?\/api\/email-assets\/(ast_[a-z0-9]+)\/raw/gi, (m, id) => imgCache[id] || m), [html, imgCache]);
  const loadSide = async () => {
    apiClient('/api/email-templates').then((d: any) => setTemplates(d.templates || [])).catch(() => {});
    apiClient('/api/email-drafts').then((d: any) => setDrafts(Array.isArray(d) ? d : d.drafts || [])).catch(() => {});
    apiClient('/api/mc/campaigns').then((d: any) => setMcCampaigns(d.campaigns || [])).catch(() => {});
  };
  useEffect(() => {
    loadSide();
    apiClient('/api/mailchimp/audiences').then((d: any) => setLists(d.lists || [])).catch((e: any) => setMcErr(`Mailchimp is not connected: ${e.message}`));
  }, []);

  const upd = (id: string, k: string, v: string) => { setHtmlOverride(null); setBlocks(bs => bs.map(b => b.id === id ? { ...b, props: { ...b.props, [k]: v } } : b)); };
  const add = (t: BlockType) => {
    const existing = (t === 'header' || t === 'footer') ? blocks.find(b => b.type === t) : null;
    if (existing) { setSel(existing.id); setMsg({ ok: true, text: `This email already has a ${LABELS[t].toLowerCase()} — it is selected so you can edit it.` }); return; }
    setHtmlOverride(null); const b = { id: uid(), type: t, props: { ...DEFAULTS[t] } }; setBlocks(bs => { const i = bs.findIndex(x => x.type === 'footer'); const c = [...bs]; c.splice(i >= 0 ? i : c.length, 0, b); return c; }); setSel(b.id); };
  const move = (id: string, d: number) => setBlocks(bs => { const i = bs.findIndex(b => b.id === id); const j = i + d; if (j < 0 || j >= bs.length) return bs; const c = [...bs]; [c[i], c[j]] = [c[j], c[i]]; return c; });
  const drop = (targetId: string) => { if (!dragId || dragId === targetId) return; setBlocks(bs => { const c = bs.filter(b => b.id !== dragId); const i = c.findIndex(b => b.id === targetId); c.splice(i, 0, bs.find(b => b.id === dragId)!); return c; }); setDragId(null); };

  const loadDraft = (d: any) => {
    setHtmlOverride(null);
    setSubject(d.subject || ''); setRole(d.role_group || ''); setSolution(d.relevant_solution || '');
    setBlocks(bs => {
      const keep = bs.filter(b => !['headline', 'text', 'cta'].includes(b.type));
      const footerAt = keep.findIndex(b => b.type === 'footer');
      const body: Block[] = [{ id: uid(), type: 'text', props: { text: d.body || '' } }];
      if (d.relevant_solution) body.push({ id: uid(), type: 'solution', props: { ...DEFAULTS.solution, title: d.relevant_solution, text: d.solution_reason || '' } });
      if (d.cta) body.push({ id: uid(), type: 'cta', props: { ...DEFAULTS.cta, label: d.cta.length > 40 ? 'Reply to book a time' : d.cta } });
      const c = [...keep]; c.splice(footerAt >= 0 ? footerAt : c.length, 0, ...body); return c;
    });
    setMsg({ ok: true, text: `Loaded draft for ${d.person_id}. Edits here do not change the original draft or anyone else's.` });
  };

  const save = async (asCopy = false) => {
    try {
      const d: any = await apiClient('/api/email-templates', { method: 'POST', body: JSON.stringify({ id: asCopy ? undefined : tplId, name: asCopy ? `${tplName} (copy)` : tplName, role, solution, blocks, html }) });
      setTplId(d.template.id); setTplName(d.template.name); setMsg({ ok: true, text: 'Template saved.' }); loadSide();
    } catch (e: any) { setMsg({ ok: false, text: e.message }); }
  };
  const openTpl = (t: any) => { setTplId(t.id); setTplName(t.name); setRole(t.role || ''); setSolution(t.solution || ''); setBlocks(t.blocks); setHtmlOverride(null); };

  const createMc = async () => {
    setBusy(true); setMsg(null);
    try {
      const recipients = mc.recipients.split(/[\s,;]+/).filter(Boolean);
      const d: any = await apiClient('/api/mc/campaigns', { method: 'POST', body: JSON.stringify({ ...mc, recipients, subset, subject, preview_text: preheader, html, role, solution, title: tplName }) });
      setMsg({ ok: true, text: `Mailchimp draft ${d.campaign.id} created for ${d.campaign.recipient_count} subscribed recipients${d.excluded_not_subscribed?.length ? `; ${d.excluded_not_subscribed.length} not subscribed in this audience and excluded` : ''}. Next: request approval.` });
      loadSide();
    } catch (e: any) { setMsg({ ok: false, text: e.message }); }
    setBusy(false);
  };
  const requestApproval = async (id: string) => {
    try { await apiClient(`/api/mc/campaigns/${id}/request-approval`, { method: 'POST', body: JSON.stringify({}) }); setMsg({ ok: true, text: 'Approval requested. Review and send it in the Approval Center.' }); }
    catch (e: any) { setMsg({ ok: false, text: e.message }); }
  };
  const loadReport = async (id: string) => {
    try { const d: any = await apiClient(`/api/mc/campaigns/${id}/report`); setReport(d.report); }
    catch (e: any) { setMsg({ ok: false, text: e.message }); }
  };

  const selected = blocks.find(b => b.id === sel);
  const toB64 = (f: File) => new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => bad(r.error); r.readAsDataURL(f); });
  const uploadAssets = async (files: FileList | null) => {
    if (!files?.length) return; setUpBusy(true); const notes: string[] = [];
    for (const f of Array.from(files)) {
      try { const d: any = await apiClient('/api/email-assets', { method: 'POST', body: JSON.stringify({ file_name: f.name, data_base64: await toB64(f), folder: upFolder }) }); if (d.note) notes.push(`${f.name}: ${d.note}`); }
      catch (e: any) { notes.push(`${f.name}: ${e.message}`); }
    }
    setUpBusy(false); loadAssets(); setMsg(notes.length ? { ok: false, text: notes.join(' · ') } : { ok: true, text: `${files.length} image(s) added to "${upFolder}"${''}.` });
  };
  const useAsset = (a: any) => {
    const url = a.id === 'ast_brandlogo' ? '__BRAND__' : `${window.location.origin}${a.url}`;
    setHtmlOverride(null);
    if (selected && ('logo_url' in selected.props || 'image_url' in selected.props)) { upd(selected.id, 'logo_url' in selected.props ? 'logo_url' : 'image_url', url); setMsg({ ok: true, text: `Image set on "${LABELS[selected.type]}".` }); return; }
    const b: Block = { id: uid(), type: 'hero', props: { ...DEFAULTS.hero, image_url: url, alt: a.name } };
    setBlocks(bs => { const i = bs.findIndex(x => x.type === 'header'); const c = [...bs]; c.splice(i >= 0 ? i + 1 : 0, 0, b); return c; }); setSel(b.id);
    setMsg({ ok: true, text: 'Added as a banner under the header. Select a block first to replace its image instead.' });
  };
  const STD_TAGS: [string, string][] = [['*|FNAME|*', 'First name'], ['*|LNAME|*', 'Last name'], ['*|EMAIL|*', 'Email address'], ['*|LIST:COMPANY|*', 'Your company name'], ['*|LIST:ADDRESSLINE|*', 'Your postal address'], ['*|CURRENT_YEAR|*', 'Current year'], ['*|DATE:d/m/Y|*', "Today's date"], ['*|UNSUB|*', 'Unsubscribe link'], ['*|UPDATE_PROFILE|*', 'Update preferences link'], ['*|ARCHIVE|*', 'View in browser link'], ['*|FORWARD|*', 'Forward to a friend'], ['*|REWARDS|*', 'Mailchimp badge']];
  const insertTag = (tag: string) => {
    try { navigator.clipboard?.writeText(tag)?.catch?.(() => {}); } catch {}
    if (selected) {
      const key = ['text', 'label', 'sub', 'line1', 'title'].find(k => k in selected.props);
      if (key) { upd(selected.id, key, `${selected.props[key] || ''}${selected.props[key] ? ' ' : ''}${tag}`); setMsg({ ok: true, text: `${tag} inserted into "${LABELS[selected.type]}" (also copied).` }); return; }
    }
    setSubject(sj => `${sj}${sj ? ' ' : ''}${tag}`); setMsg({ ok: true, text: `${tag} added to the subject line (also copied). Select a text block to insert there instead.` });
  };
  const folders = ['All', ...Array.from(new Set(assets.map(a => a.folder)))];
  const pct = (v: any) => (typeof v === 'number' ? `${(v * 100).toFixed(1)}%` : '—');

  // Design with AI: the AI writes the blocks; the logo and banner come from the Image Library.
  const designWithAi = async () => {
    setAiBusy(true); setMsg(null);
    try {
      const d: any = await apiClient('/api/email-designer/ai-design', { method: 'POST', body: JSON.stringify({ goal: aiGoal, solution, role, industry: aiIndustry }) });
      const banner = assets.find(a => a.id !== 'ast_brandlogo' && /banner|hero|header/i.test(`${a.folder} ${a.name}`) && !/logo/i.test(String(a.name)));
      const hero = mk('hero', { title: d.hero_title || DEFAULTS.hero.title, subtitle: d.hero_subtitle || '', ...(banner ? { image_url: `${window.location.origin}${banner.url}`, alt: banner.name } : {}) });
      setBlocks([mk('header'), hero, ...d.blocks.map((b: any) => mk(b.type, b.props)), mk('footer')]);
      if (d.subject) setSubject(d.subject); if (d.preheader) setPreheader(d.preheader);
      setHtmlOverride(null); setSel(null); setTplId(null); if (d.subject) setTplName(d.subject.slice(0, 60));
      setMsg({ ok: true, text: `Designed with ${d.provider}${banner ? `, using the banner "${banner.name}"` : ''} and the mFilterIt logo. ${d.sources?.length ? `Facts from ${d.sources.length} Knowledge Base item(s).` : 'No Knowledge Base match, so it stays general.'} Check it and change anything you like.` });
    } catch (e: any) { setMsg({ ok: false, text: e.message }); }
    setAiBusy(false);
  };
  const box = 'bg-white border border-[#ECE4F3] rounded-2xl';
  const field = 'h-9 w-full border border-[#E4DAEE] rounded-lg px-3 text-xs focus:border-[#530093] focus:outline-none';
  const label = 'text-[11px] font-semibold text-slate-600 mb-1 block';
  return (
    <div className="p-6 max-w-[1440px] mx-auto space-y-5">
      <div className={`${box} p-5 flex flex-wrap items-center justify-between gap-4`}>
        <div>
          <h1 className="text-xl font-bold text-[#1C1726] flex items-center gap-2"><LayoutTemplate className="w-5 h-5 text-[#530093]" /> Email Designer</h1>
          <p className="text-xs text-slate-500 mt-1">Let AI design the email, change anything by hand, and see the email each person got.</p>
        </div>
        <div className="flex bg-[#F5F0FA] rounded-xl p-1 gap-1">
          {([['design', 'Design an email', PenTool], ['people', 'Emails sent to each person', Users], ['mailchimp', 'Mailchimp', Send]] as const).map(([k, l, I]) => (
            <button key={k} onClick={() => setTab(k)} className={`h-9 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${tab === k ? 'bg-white text-[#530093] shadow-sm' : 'text-slate-600 hover:text-[#530093]'}`}><I className="w-3.5 h-3.5" />{l}</button>
          ))}
        </div>
      </div>
      {msg && <div className={`text-xs rounded-xl p-3 border flex gap-2 ${msg.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'}`}><AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />{msg.text}</div>}

      {tab === 'people' && <SentEmailsTab />}

      {tab === 'design' && <>
        <div className={`${box} p-5 bg-gradient-to-r from-white to-[#FAF6FD]`}>
          <div className="flex items-center gap-2 mb-3"><Sparkles className="w-4 h-4 text-[#530093]" /><span className="text-sm font-bold text-[#1C1726]">Design with AI</span>
            <span className="text-[11px] text-slate-500">Uses OpenAI (or Gemini), facts from the Knowledge Base, and the logo and banner from the Image Library.</span></div>
          <div className="grid grid-cols-12 gap-3 items-end">
            <div className="col-span-12 lg:col-span-5"><label className={label}>What is this email about?</label>
              <input value={aiGoal} onChange={e => setAiGoal(e.target.value)} onKeyDown={e => e.key === 'Enter' && !aiBusy && designWithAi()} placeholder="e.g. Invite fintech marketing heads to a call about fake app installs" className={field} /></div>
            <div className="col-span-6 lg:col-span-2"><label className={label}>mFilterIt solution</label><input value={solution} onChange={e => setSolution(e.target.value)} placeholder="e.g. App Fraud Detection" className={field} /></div>
            <div className="col-span-6 lg:col-span-2"><label className={label}>Reader role</label><input value={role} onChange={e => setRole(e.target.value)} placeholder="e.g. CMO" className={field} /></div>
            <div className="col-span-6 lg:col-span-1"><label className={label}>Industry</label><input value={aiIndustry} onChange={e => setAiIndustry(e.target.value)} placeholder="Fintech" className={field} /></div>
            <div className="col-span-6 lg:col-span-2"><button onClick={designWithAi} disabled={aiBusy} className="h-9 w-full rounded-lg bg-[#530093] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60">{aiBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}{aiBusy ? 'Designing…' : 'Design with AI'}</button></div>
          </div>
        </div>

        <div className={`${box} px-5 py-3 flex flex-wrap items-center gap-2`}>
          <span className="text-xs font-semibold text-slate-600 mr-1">Template</span>
          <input value={tplName} onChange={e => setTplName(e.target.value)} className="h-9 border border-[#E4DAEE] rounded-lg px-3 text-xs w-64" />
          <button onClick={() => save(false)} className="h-9 text-xs font-semibold bg-[#530093] text-white rounded-lg px-4 inline-flex items-center gap-1.5"><Save className="w-3.5 h-3.5" />Save</button>
          <button onClick={() => save(true)} className="h-9 text-xs font-semibold border border-[#E4DAEE] rounded-lg px-4 inline-flex items-center gap-1.5"><Copy className="w-3.5 h-3.5" />Duplicate</button>
          <button onClick={() => { if (confirm('Start again from the standard mFilterIt layout?')) { setBlocks(starter()); setHtmlOverride(null); setTplId(null); setSel(null); } }} className="h-9 text-xs font-semibold border border-[#E4DAEE] rounded-lg px-4 inline-flex items-center gap-1.5"><RotateCcw className="w-3.5 h-3.5" />Start over</button>
        </div>

        <div className="grid grid-cols-12 gap-5 items-start">
          <div className={`col-span-12 lg:col-span-3 ${box} p-4 space-y-3`}>
            <div className="grid grid-cols-4 gap-1 bg-[#F5F0FA] rounded-lg p-1">
              {([['blocks', 'Blocks'], ['content', 'Content'], ['images', 'Images'], ['more', 'More']] as const).map(([k, l]) => (
                <button key={k} onClick={() => setLeftTab(k)} className={`h-7 rounded-md text-[11px] font-semibold ${leftTab === k ? 'bg-white text-[#530093] shadow-sm' : 'text-slate-600'}`}>{l}</button>))}
            </div>
            {leftTab === 'blocks' && <div className="space-y-2">
              <p className="text-[11px] text-slate-500">Click a block to add it above the footer.</p>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(LABELS) as BlockType[]).map(t => <button key={t} title={LABELS[t]} onClick={() => add(t)} className="h-9 text-[11px] font-medium border border-[#E4DAEE] rounded-lg px-2 hover:border-[#530093] hover:text-[#530093] inline-flex items-center gap-1.5 min-w-0"><Plus className="w-3 h-3 shrink-0" /><span className="truncate">{LABELS[t]}</span></button>)}
              </div>
            </div>}
            {leftTab === 'content' &&           <div className="space-y-2">
            <div className="text-[11px] font-semibold text-slate-500">CONTENT FROM KNOWLEDGE BASE</div>
            <div className="flex gap-1">
              <input value={kbQ} onChange={e => setKbQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && kbSearch()} placeholder={solution ? `Topic (solution: ${solution})` : 'Topic, e.g. ad fraud fintech'} className="flex-1 border rounded px-2 py-1 text-[11px]" />
              <button onClick={kbSearch} disabled={kbBusy} className="bg-[#4B0F87] text-white rounded px-2 text-[11px] disabled:opacity-50">{kbBusy ? '…' : 'Find'}</button>
            </div>
            {kbItems && (kbItems.length === 0
              ? <div className="text-[10px] text-slate-500">Nothing matched. Upload PPTs/case studies or sync mfilterit.com in Knowledge Base.</div>
              : <div className="max-h-72 overflow-auto space-y-1">{kbItems.map((it, i) => (
                  <div key={i} className="border rounded p-1.5 text-[10px]">
                    <div className="flex items-start gap-1">
                      <span className="shrink-0 rounded bg-[#F3ECFA] text-[#4B0F87] px-1 font-semibold">{({ solution: 'Solution page', product: 'Product page', case_study: 'Case study', blog: 'Blog', document: (it.content_type || 'file').toUpperCase(), page: 'Web page' } as any)[it.kind] || it.kind}</span>
                      <span className="font-semibold text-slate-800 flex-1">{it.title}</span>
                      <button onClick={() => addFromKb(it)} className="shrink-0 text-[#4B0F87] font-semibold">+ Add</button>
                    </div>
                    {it.summary && <div className="text-slate-500 mt-0.5 line-clamp-2">{it.summary}</div>}
                    {it.url ? <a href={it.url} target="_blank" rel="noreferrer" className="text-[#0A66C2] break-all">{it.url}</a> : it.kind === 'document' && <div className="text-slate-400">Private file — text only, no link</div>}
                  </div>))}</div>)}
          </div>}
            {leftTab === 'images' &&           <div className="space-y-2">
            <div className="flex items-center justify-between"><div className="text-[11px] font-semibold text-slate-500">IMAGE LIBRARY</div>
              <select value={folder} onChange={e => setFolder(e.target.value)} className="text-[11px] border rounded px-1 py-0.5">{folders.map(f => <option key={f}>{f}</option>)}</select></div>
            <div className="grid grid-cols-3 gap-1.5 max-h-48 overflow-auto">
              {assets.filter(a => folder === 'All' || a.folder === folder).map(a => (
                <div key={a.id} className="group relative border rounded-md bg-[#F6F6F4] h-14 flex items-center justify-center cursor-pointer hover:border-[#530093]" title={`${a.name} · ${a.folder}${a.mailchimp_url ? ' · hosted in Mailchimp' : ''}`} onClick={() => useAsset(a)}>
                  <img src={a.url} alt={a.name} className="max-h-12 max-w-full object-contain" />
                  {a.mailchimp_url && <span className="absolute bottom-0 left-0 text-[8px] bg-emerald-600 text-white px-1 rounded-tr">MC</span>}
                  {a.id !== 'ast_brandlogo' && <button onClick={e => { e.stopPropagation(); if (confirm(`Delete ${a.name}?`)) apiClient(`/api/email-assets/${a.id}`, { method: 'DELETE' }).then(loadAssets); }} className="hidden group-hover:block absolute top-0 right-0 text-[10px] bg-white/90 text-red-600 px-1 rounded">✕</button>}
                </div>))}
            </div>
            <div className="flex gap-1">
              <input value={upFolder} onChange={e => setUpFolder(e.target.value)} placeholder="Folder" className="text-[11px] border rounded px-1.5 py-1 w-20" />
              <button disabled={upBusy} onClick={() => assetInput.current?.click()} className="flex-1 text-[11px] border border-[#530093] text-[#530093] rounded px-2 py-1">{upBusy ? 'Uploading…' : '⬆ Upload images'}</button>
              <input ref={assetInput} type="file" accept=".png,.jpg,.jpeg,.gif,.webp" multiple className="hidden" onChange={e => { uploadAssets(e.target.files); e.target.value = ''; }} />
            </div>
            <p className="text-[10px] text-slate-400">Click an image to use it in the selected block (header, banner, image, footer), or to add it as a banner. MC = hosted in Mailchimp.</p>
          </div>}
            {leftTab === 'more' && <div className="space-y-4">          <div className="space-y-2">
            <div className="text-[11px] font-semibold text-slate-500 mb-2">      {/* Mailchimp */}
      <div className={`${box} p-5 space-y-3`}>
        <div className="text-sm font-semibold flex items-center gap-2"><Send className="w-4 h-4 text-sky-600" />Prepare in Mailchimp (draft only — sending happens in the Approval Center)</div>
        <div className="grid grid-cols-4 gap-2">
          <select value={mc.list_id} onChange={e => setMc({ ...mc, list_id: e.target.value })} className="text-xs border rounded-lg px-2 py-1.5">
            <option value="">Select audience…</option>
            {lists.map(l => <option key={l.id} value={l.id}>{l.name} ({l.stats?.member_count ?? '?'} members)</option>)}
          </select>
          <AudienceSubsetPicker listId={mc.list_id} value={subset} onChange={setSubset} allLabel="Send to the emails typed below" />
          <input value={mc.from_name} onChange={e => setMc({ ...mc, from_name: e.target.value })} placeholder="From name" className="text-xs border rounded-lg px-2 py-1.5" />
          <input value={mc.reply_to} onChange={e => setMc({ ...mc, reply_to: e.target.value })} placeholder="Reply-to (verified domain)" className="text-xs border rounded-lg px-2 py-1.5" />
          <input value={mc.abm_campaign_id} onChange={e => setMc({ ...mc, abm_campaign_id: e.target.value })} placeholder="ABM campaign ID (optional)" className="text-xs border rounded-lg px-2 py-1.5" />
          <textarea value={mc.recipients} onChange={e => setMc({ ...mc, recipients: e.target.value })} placeholder={subset ? `Leave empty to send to everyone in ${subset.type} "${subset.name}", or type emails to send only to those who are in it` : "Approved recipient emails for THIS role's version (must already be subscribed in the audience)"} rows={2} className="col-span-4 text-xs border rounded-lg px-2 py-1.5" />
        </div>
        <button disabled={busy || !mc.list_id || !subject} onClick={createMc} className="text-xs font-semibold bg-sky-600 text-white rounded-lg px-3 py-1.5 flex items-center gap-1 disabled:opacity-40">
          {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}Create Mailchimp draft</button>

        {mcCampaigns.length > 0 && (
          <table className="w-full text-xs">
            <thead className="text-slate-500"><tr><th className="text-left p-1">Mailchimp ID</th><th className="text-left p-1">Subject</th><th className="text-left p-1">Role</th><th className="text-left p-1">Audience</th><th className="text-left p-1">Recipients</th><th className="text-left p-1">Status</th><th></th></tr></thead>
            <tbody>{mcCampaigns.map(c => (
              <tr key={c.id} className="border-t">
                <td className="p-1 font-mono">{c.id}</td><td className="p-1">{c.subject}</td><td className="p-1">{c.role || '—'}</td><td className="p-1 font-mono">{c.list_id}</td>
                <td className="p-1">{c.recipient_count}</td><td className="p-1">{c.status}</td>
                <td className="p-1 flex gap-2">
                  {c.status === 'save' && <button onClick={() => requestApproval(c.id)} className="text-[#530093] font-semibold">Request approval</button>}
                  {c.status === 'sent' && <button onClick={() => loadReport(c.id)} className="text-sky-700 font-semibold flex items-center gap-1"><BarChart3 className="w-3 h-3" />Report</button>}
                </td>
              </tr>))}</tbody>
          </table>
        )}
        {report && (
          <div className="border rounded-lg p-3 text-xs">
            <div className="font-semibold mb-2">Campaign-level report · {report.subject} (from Mailchimp)</div>
            <div className="grid grid-cols-6 gap-2">
              <div>Sent<br /><b>{report.emails_sent}</b></div>
              <div>Delivered<br /><b>{report.delivered}</b></div>
              <div>Unique opens<br /><b>{report.opens?.unique_opens}</b> ({pct(report.opens?.open_rate)})</div>
              <div>Unique clicks<br /><b>{report.clicks?.unique_subscriber_clicks}</b> ({pct(report.clicks?.click_rate)})</div>
              <div>Bounces<br /><b>{(report.bounces?.hard_bounces || 0) + (report.bounces?.soft_bounces || 0)}</b></div>
              <div>Unsubscribed<br /><b>{report.unsubscribed}</b></div>
            </div>
            {report.links?.length > 0 && <div className="mt-2">{report.links.map((l: any) => <div key={l.url}>{l.url} — {l.unique_clicks} unique / {l.total_clicks} total</div>)}</div>}
            <p className="text-[10px] text-slate-500 mt-2">{report.notes?.join(' ')}</p>
          </div>
        )}
      </div>
 MERGE TAGS</div>
            <div className="max-h-48 overflow-auto space-y-0.5">
              {mergeFields.length > 0 && <div className="text-[10px] text-slate-400">Your audience fields</div>}
              {mergeFields.map(f => <button key={f.tag} onClick={() => insertTag(f.tag)} className="w-full flex justify-between text-[11px] hover:bg-[#FAF8FC] rounded px-1 py-0.5"><code className="text-[#007C89]">{f.tag}</code><span className="text-slate-500 truncate ml-2">{f.name}</span></button>)}
              <div className="text-[10px] text-slate-400 pt-1">Standard tags</div>
              {STD_TAGS.map(([t, l]) => <button key={t} onClick={() => insertTag(t)} className="w-full flex justify-between text-[11px] hover:bg-[#FAF8FC] rounded px-1 py-0.5"><code className="text-[#007C89]">{t}</code><span className="text-slate-500 truncate ml-2">{l}</span></button>)}
            </div>
            <p className="text-[10px] text-slate-400 mt-1">{mc.list_id ? 'Click to insert into the selected block (or subject).' : 'Choose a Mailchimp audience below to also see its custom fields.'}</p>
          </div>
          <div className="space-y-2">
            <div className="text-[11px] font-semibold text-slate-500 mb-2">LOAD A PERSON'S DRAFT</div>
            <div className="max-h-40 overflow-auto space-y-1">
              {drafts.length === 0 && <p className="text-[11px] text-slate-400">No email drafts yet.</p>}
              {drafts.slice(0, 50).map(d => <button key={d.id} onClick={() => loadDraft(d)} className="block w-full text-left text-[11px] border rounded px-2 py-1 hover:bg-[#FAF8FC]"><b>{d.variant_type}</b> · {d.subject}</button>)}
            </div>
          </div>
          <div className="space-y-2">
            <div className="text-[11px] font-semibold text-slate-500 mb-2">SAVED TEMPLATES</div>
            <div className="max-h-40 overflow-auto space-y-1">
              {templates.map(t => <button key={t.id} onClick={() => openTpl(t)} className="block w-full text-left text-[11px] border rounded px-2 py-1 hover:bg-[#FAF8FC]">{t.name}{t.role && <span className="text-slate-400"> · {t.role}</span>}</button>)}
            </div>
          </div></div>}
          </div>

        {/* middle: canvas */}
        <div className={`col-span-12 lg:col-span-5 ${box} p-4 space-y-3`}>
          <div className="grid grid-cols-2 gap-2">
            <input value={subject} onChange={e => setSubject(e.target.value)} placeholder="Subject line" className={`${field} col-span-2`} />
            <input value={preheader} onChange={e => setPreheader(e.target.value)} placeholder="Preview text" className={`${field} col-span-2`} />
          </div>
          <div className="text-[11px] font-semibold text-slate-500">Blocks · drag or use the arrows to reorder, click to edit</div>
          {blocks.map(b => (
            <div key={b.id} draggable onDragStart={() => setDragId(b.id)} onDragOver={e => e.preventDefault()} onDrop={() => drop(b.id)}
              className={`border rounded-xl ${sel === b.id ? 'border-[#530093] ring-1 ring-[#530093]/20' : 'border-[#ECE4F3]'}`}>
              <div className="flex items-center justify-between px-3 h-9 bg-[#FAF8FC] rounded-xl cursor-move" onClick={() => setSel(sel === b.id ? null : b.id)}>
                <span className="text-xs font-semibold text-[#1C1726]">{LABELS[b.type]}</span>
                <span className="flex gap-2 text-slate-500">
                  <button onClick={e => { e.stopPropagation(); move(b.id, -1); }}><ArrowUp className="w-3 h-3" /></button>
                  <button onClick={e => { e.stopPropagation(); move(b.id, 1); }}><ArrowDown className="w-3 h-3" /></button>
                  <button onClick={e => { e.stopPropagation(); setBlocks(bs => bs.filter(x => x.id !== b.id)); }}><Trash2 className="w-3 h-3 text-red-500" /></button>
                </span>
              </div>
              {sel === b.id && selected && (
                <div className="p-3 space-y-2">
                  {Object.keys(selected.props).map(k => (
                    k === 'text'
                      ? <textarea key={k} value={selected.props[k]} onChange={e => upd(b.id, k, e.target.value)} rows={6} className="w-full text-xs border rounded px-2 py-1" />
                      : <input key={k} value={selected.props[k]} onChange={e => upd(b.id, k, e.target.value)} placeholder={k} className="w-full text-xs border rounded px-2 py-1" />
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
        {/* right: preview */}
        <div className={`col-span-12 lg:col-span-4 ${box} p-4 space-y-3 lg:sticky lg:top-4`}>
          <div className="flex gap-1">
            {([['desktop', Monitor], ['mobile', Smartphone], ['html', Code2]] as const).map(([m, I]) => (
              <button key={m} onClick={() => setMode(m)} className={`h-8 text-[11px] font-semibold px-3 rounded-lg inline-flex items-center gap-1 capitalize ${mode === m ? 'bg-[#530093] text-white' : 'border border-[#E4DAEE] text-slate-600'}`}><I className="w-3 h-3" />{m}</button>
            ))}
            {htmlOverride !== null && <button onClick={() => setHtmlOverride(null)} className="text-[11px] text-amber-700 ml-auto">HTML edited by hand · reset</button>}
          </div>
          {mode === 'html'
            ? <textarea value={html} onChange={e => setHtmlOverride(e.target.value)} className="w-full h-[520px] font-mono text-[10px] border rounded p-2" />
            : <div className="flex justify-center bg-[#F2EFF5] rounded-xl p-3"><iframe title="preview" srcDoc={previewHtml} sandbox="" style={{ width: mode === 'mobile' ? 375 : '100%', height: 520 }} className="bg-white border rounded" /></div>}
        </div>
        </div>
      </>}

      {tab === 'mailchimp' && <>
        {mcErr && <div className="text-xs rounded-xl p-3 border bg-amber-50 border-amber-200 text-amber-800">{mcErr}. Connect it in Settings → Integrations to prepare Mailchimp drafts.</div>}
      {/* Mailchimp */}
      <div className={`${box} p-5 space-y-3`}>
        <div className="text-sm font-semibold flex items-center gap-2"><Send className="w-4 h-4 text-sky-600" />Prepare in Mailchimp (draft only — sending happens in the Approval Center)</div>
        <div className="grid grid-cols-4 gap-2">
          <select value={mc.list_id} onChange={e => setMc({ ...mc, list_id: e.target.value })} className="text-xs border rounded-lg px-2 py-1.5">
            <option value="">Select audience…</option>
            {lists.map(l => <option key={l.id} value={l.id}>{l.name} ({l.stats?.member_count ?? '?'} members)</option>)}
          </select>
          <AudienceSubsetPicker listId={mc.list_id} value={subset} onChange={setSubset} allLabel="Send to the emails typed below" />
          <input value={mc.from_name} onChange={e => setMc({ ...mc, from_name: e.target.value })} placeholder="From name" className="text-xs border rounded-lg px-2 py-1.5" />
          <input value={mc.reply_to} onChange={e => setMc({ ...mc, reply_to: e.target.value })} placeholder="Reply-to (verified domain)" className="text-xs border rounded-lg px-2 py-1.5" />
          <input value={mc.abm_campaign_id} onChange={e => setMc({ ...mc, abm_campaign_id: e.target.value })} placeholder="ABM campaign ID (optional)" className="text-xs border rounded-lg px-2 py-1.5" />
          <textarea value={mc.recipients} onChange={e => setMc({ ...mc, recipients: e.target.value })} placeholder={subset ? `Leave empty to send to everyone in ${subset.type} "${subset.name}", or type emails to send only to those who are in it` : "Approved recipient emails for THIS role's version (must already be subscribed in the audience)"} rows={2} className="col-span-4 text-xs border rounded-lg px-2 py-1.5" />
        </div>
        <button disabled={busy || !mc.list_id || !subject} onClick={createMc} className="text-xs font-semibold bg-sky-600 text-white rounded-lg px-3 py-1.5 flex items-center gap-1 disabled:opacity-40">
          {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}Create Mailchimp draft</button>

        {mcCampaigns.length > 0 && (
          <table className="w-full text-xs">
            <thead className="text-slate-500"><tr><th className="text-left p-1">Mailchimp ID</th><th className="text-left p-1">Subject</th><th className="text-left p-1">Role</th><th className="text-left p-1">Audience</th><th className="text-left p-1">Recipients</th><th className="text-left p-1">Status</th><th></th></tr></thead>
            <tbody>{mcCampaigns.map(c => (
              <tr key={c.id} className="border-t">
                <td className="p-1 font-mono">{c.id}</td><td className="p-1">{c.subject}</td><td className="p-1">{c.role || '—'}</td><td className="p-1 font-mono">{c.list_id}</td>
                <td className="p-1">{c.recipient_count}</td><td className="p-1">{c.status}</td>
                <td className="p-1 flex gap-2">
                  {c.status === 'save' && <button onClick={() => requestApproval(c.id)} className="text-[#530093] font-semibold">Request approval</button>}
                  {c.status === 'sent' && <button onClick={() => loadReport(c.id)} className="text-sky-700 font-semibold flex items-center gap-1"><BarChart3 className="w-3 h-3" />Report</button>}
                </td>
              </tr>))}</tbody>
          </table>
        )}
        {report && (
          <div className="border rounded-lg p-3 text-xs">
            <div className="font-semibold mb-2">Campaign-level report · {report.subject} (from Mailchimp)</div>
            <div className="grid grid-cols-6 gap-2">
              <div>Sent<br /><b>{report.emails_sent}</b></div>
              <div>Delivered<br /><b>{report.delivered}</b></div>
              <div>Unique opens<br /><b>{report.opens?.unique_opens}</b> ({pct(report.opens?.open_rate)})</div>
              <div>Unique clicks<br /><b>{report.clicks?.unique_subscriber_clicks}</b> ({pct(report.clicks?.click_rate)})</div>
              <div>Bounces<br /><b>{(report.bounces?.hard_bounces || 0) + (report.bounces?.soft_bounces || 0)}</b></div>
              <div>Unsubscribed<br /><b>{report.unsubscribed}</b></div>
            </div>
            {report.links?.length > 0 && <div className="mt-2">{report.links.map((l: any) => <div key={l.url}>{l.url} — {l.unique_clicks} unique / {l.total_clicks} total</div>)}</div>}
            <p className="text-[10px] text-slate-500 mt-2">{report.notes?.join(' ')}</p>
          </div>
        )}
      </div>
      </>}
    </div>
  );
}
