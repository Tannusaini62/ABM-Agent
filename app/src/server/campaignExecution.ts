// Mailchimp campaign execution + central Approval Center.
// Every external side effect (send, credit-consuming enrichment) requires an approval
// bound to a hash of the exact content/recipients. The send endpoint re-reads the live
// Mailchimp campaign and refuses if anything changed after approval.
import crypto from 'crypto';
import { recordBytes } from './googleDrive.js';
import type { Express, Request, Response } from 'express';

type Store = {
  getCollection<T = any>(c: string): Promise<T[]>;
  setCollection<T = any>(c: string, items: T[]): Promise<void>;
};

export interface Approval {
  id: string;
  kind: 'mailchimp_send' | 'apollo_enrichment' | 'external_action';
  status: 'pending' | 'approved' | 'rejected' | 'consumed' | 'invalidated';
  title: string;
  ref_id: string;               // e.g. mailchimp campaign id
  payload_hash: string;
  summary: any;                 // what the approver is looking at (recipients, subject, preview html, cost)
  requested_by?: string;
  decided_by?: string | null;
  decision_note?: string | null;
  created_at: string;
  decided_at?: string | null;
  consumed_at?: string | null;
}

export interface McCampaignRecord {
  id: string;                    // mailchimp campaign id
  web_id?: number;
  abm_campaign_id?: string | null;
  role?: string | null;          // the decision-maker role this campaign's content targets
  solution?: string | null;
  list_id: string;
  segment_id: number;
  recipient_count: number;
  subject: string;
  status: string;                // mailchimp status: save | schedule | sending | sent ...
  content_hash: string;
  approval_id?: string | null;
  created_at: string;
  sent_at?: string | null;
  last_report?: any;
  last_report_at?: string | null;
}

const APPROVALS = 'approvals';
const MC = 'mailchimp_campaigns';
const now = () => new Date().toISOString();
const id = (p: string) => p + '_' + crypto.randomBytes(5).toString('hex');
export const contentHash = (subject: string, html: string, emails: string[]) =>
  crypto.createHash('sha256').update(JSON.stringify([subject.trim(), html.trim(), emails.map(e => e.toLowerCase().trim()).sort()])).digest('hex');

async function upsert<T extends { id: string }>(store: Store, coll: string, rec: T) {
  const all = await store.getCollection<T>(coll);
  const i = all.findIndex(x => x.id === rec.id);
  if (i >= 0) all[i] = rec; else all.push(rec);
  await store.setCollection(coll, all);
  return rec;
}

export async function createApproval(store: Store, a: Omit<Approval, 'id' | 'status' | 'created_at'>) {
  // A new request for the same ref invalidates any older pending/approved one.
  const all = await store.getCollection<Approval>(APPROVALS);
  for (const x of all) if (x.ref_id === a.ref_id && x.kind === a.kind && (x.status === 'pending' || x.status === 'approved')) x.status = 'invalidated';
  const rec: Approval = { ...a, id: id('apr'), status: 'pending', created_at: now() };
  all.push(rec);
  await store.setCollection(APPROVALS, all);
  return rec;
}

/** Throws unless an approved, unconsumed approval matches kind/ref/hash. Marks it consumed. */
export async function consumeApproval(store: Store, approvalId: string, kind: Approval['kind'], refId: string, hash: string) {
  const all = await store.getCollection<Approval>(APPROVALS);
  const a = all.find(x => x.id === approvalId);
  if (!a) throw Object.assign(new Error('Approval not found'), { code: 403 });
  if (a.kind !== kind || a.ref_id !== refId) throw Object.assign(new Error('Approval is for a different action'), { code: 403 });
  if (a.status !== 'approved') throw Object.assign(new Error(`Approval is ${a.status}, not approved`), { code: 403 });
  if (a.payload_hash !== hash) {
    a.status = 'invalidated';
    await store.setCollection(APPROVALS, all);
    throw Object.assign(new Error('Content or recipients changed after approval. Request approval again.'), { code: 409 });
  }
  a.status = 'consumed'; a.consumed_at = now();
  await store.setCollection(APPROVALS, all);
  return a;
}

export function registerCampaignExecutionRoutes(app: Express, store: Store, deps: {
  mailchimp: () => { apiKey: string; server: string };
}) {
  const mc = async (method: string, path: string, body?: any) => {
    const { apiKey, server } = deps.mailchimp();
    if (!apiKey || !server) throw Object.assign(new Error('Mailchimp is not configured (MAILCHIMP_API_KEY / MAILCHIMP_SERVER_PREFIX).'), { code: 503 });
    const r = await fetch(`https://${server}.api.mailchimp.com/3.0${path}`, {
      method,
      headers: { Authorization: 'Basic ' + Buffer.from('anystring:' + apiKey).toString('base64'), 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    });
    const text = await r.text();
    const data = text ? JSON.parse(text) : {};
    if (!r.ok) throw Object.assign(new Error(`Mailchimp ${r.status}: ${data.detail || data.title || text.slice(0, 200)}`), { code: r.status, mailchimp: data });
    return data;
  };
  const fail = (res: Response, e: any) => res.status(Number(e.code) >= 400 && Number(e.code) < 600 ? Number(e.code) : 500).json({ error: e.message, mailchimp: e.mailchimp });

  const segmentEmails = async (listId: string, segId: number) => {
    const emails: string[] = [];
    for (let off = 0; ; off += 1000) {
      const d = await mc('GET', `/lists/${listId}/segments/${segId}/members?count=1000&offset=${off}&fields=members.email_address,members.status,total_items`);
      for (const m of d.members || []) if (m.status === 'subscribed') emails.push(m.email_address);
      if (off + 1000 >= (d.total_items || 0)) break;
    }
    return emails;
  };
  // A "subset" of an audience: { type: 'segment' | 'tag' | 'group', id, category_id? }.
  // Tags are static segments in Mailchimp; groups are interests. Only SUBSCRIBED members count.
  const subsetEmails = async (listId: string, sub: any): Promise<string[]> => {
    if (!sub?.id) return [];
    const out: string[] = [];
    for (let off = 0; ; off += 1000) {
      const path = sub.type === 'group'
        ? `/lists/${listId}/members?count=1000&offset=${off}&status=subscribed&interest_category_id=${sub.category_id}&interest_ids=${sub.id}&interest_match=any&fields=members.email_address,members.status,total_items`
        : `/lists/${listId}/segments/${sub.id}/members?count=1000&offset=${off}&fields=members.email_address,members.status,total_items`;
      const d = await mc('GET', path);
      for (const m of d.members || []) if (m.status === 'subscribed') out.push(String(m.email_address).toLowerCase());
      if (off + 1000 >= (d.total_items || 0)) break;
    }
    return out;
  };

  // ---- Email image library ------------------------------------------------------------
  // Images are kept in the app AND (when Mailchimp is connected) uploaded to Mailchimp's
  // File Manager, because email clients need a public image URL.
  const ASSETS = 'email_assets';
  const BRAND_LOGO_ID = 'ast_brandlogo';
  const ensureBrandLogo = async () => {
    const all = await store.getCollection<any>(ASSETS);
    if (all.some(a => a.id === BRAND_LOGO_ID)) return;
    try {
      const fs = await import('fs'); const path = await import('path');
      const f = path.join(process.cwd(), 'public', 'brand', 'mfilterit-logo.png');
      if (!fs.existsSync(f)) return;
      all.unshift({ id: BRAND_LOGO_ID, name: 'mFilterIt logo', folder: 'Brand', mime: 'image/png', data_base64: fs.readFileSync(f).toString('base64'), size: fs.statSync(f).size, mailchimp_url: null, created_at: now() });
      await store.setCollection(ASSETS, all);
    } catch { /* optional */ }
  };
  const pushToMailchimp = async (a: any) => {
    const r = await mc('POST', '/file-manager/files', { name: `${a.id}_${String(a.name).replace(/[^\w.-]+/g, '_')}`.slice(0, 100) + (/\.\w+$/.test(a.name) ? '' : '.' + (a.mime.split('/')[1] || 'png')), file_data: (await recordBytes(a)).toString('base64') });
    return r.full_size_url as string;
  };
  // Replace app-hosted image URLs with Mailchimp-hosted ones before a campaign is created.
  const resolveAssetUrls = async (html: string) => {
    const ids = Array.from(new Set(Array.from(html.matchAll(/(?:https?:\/\/[^"'\s)]+)?\/api\/email-assets\/(ast_[a-z0-9]+)\/raw/gi)).map(m => m[1])));
    if (!ids.length) return html;
    const all = await store.getCollection<any>(ASSETS);
    for (const id of ids) {
      const a = all.find(x => x.id === id);
      if (!a) throw bad(`Image ${id} used in the email no longer exists in the image library.`);
      if (!a.mailchimp_url) { a.mailchimp_url = await pushToMailchimp(a); await store.setCollection(ASSETS, all); }
      html = html.replace(new RegExp(`(?:https?://[^"'\\s)]+)?/api/email-assets/${id}/raw`, 'g'), a.mailchimp_url);
    }
    return html;
  };

  const liveHash = async (rec: McCampaignRecord) => {
    const [camp, content, emails] = await Promise.all([
      mc('GET', `/campaigns/${rec.id}?fields=settings.subject_line,status`),
      mc('GET', `/campaigns/${rec.id}/content?fields=html`),
      segmentEmails(rec.list_id, rec.segment_id)
    ]);
    return { hash: contentHash(camp.settings?.subject_line || '', content.html || '', emails), emails, status: camp.status };
  };

  // ---- Email designer templates
  app.get('/api/email-templates', async (_req: Request, res: Response) => {
    res.json({ templates: (await store.getCollection('email_templates')).sort((a: any, b: any) => b.updated_at.localeCompare(a.updated_at)) });
  });
  app.post('/api/email-templates', async (req: Request, res: Response) => {
    const b = req.body || {};
    if (!b.name || !Array.isArray(b.blocks)) return res.status(400).json({ error: 'name and blocks are required' });
    const all = await store.getCollection<any>('email_templates');
    const prev = b.id ? all.find(t => t.id === b.id) : null;
    const rec = { id: prev?.id || id('tpl'), name: b.name, role: b.role || null, solution: b.solution || null, blocks: b.blocks, html: b.html || '', person_id: b.person_id || null, draft_id: b.draft_id || null, created_at: prev?.created_at || now(), updated_at: now() };
    await upsert(store, 'email_templates', rec);
    res.json({ template: rec });
  });
  app.delete('/api/email-templates/:id', async (req: Request, res: Response) => {
    const all = await store.getCollection<any>('email_templates');
    await store.setCollection('email_templates', all.filter(t => t.id !== req.params.id));
    res.json({ deleted: true });
  });

  // ---- Mailchimp-style audience workspace -------------------------------------------
  app.get('/api/mc/lists', async (_req: Request, res: Response) => {
    try {
      const d = await mc('GET', '/lists?count=100&fields=lists.id,lists.name,lists.stats,lists.date_created');
      res.json({ lists: d.lists || [] });
    } catch (e: any) { fail(res, e); }
  });
  app.get('/api/mc/lists/:id/overview', async (req: Request, res: Response) => {
    try {
      const id = req.params.id;
      const [list, segs, cats] = await Promise.all([
        mc('GET', `/lists/${id}?fields=id,name,stats`),
        mc('GET', `/lists/${id}/segments?count=1000&fields=segments.id,segments.name,segments.member_count,segments.type,segments.updated_at`),
        mc('GET', `/lists/${id}/interest-categories?count=100&fields=categories.id,categories.title,categories.type`).catch(() => ({ categories: [] }))
      ]);
      const groups: any[] = [];
      for (const c of cats.categories || []) {
        const ints = await mc('GET', `/lists/${id}/interest-categories/${c.id}/interests?count=100&fields=interests.id,interests.name,interests.subscriber_count`).catch(() => ({ interests: [] }));
        groups.push({ category_id: c.id, title: c.title, type: c.type, interests: (ints.interests || []).map((x: any) => ({ id: x.id, name: x.name, count: Number(x.subscriber_count) || 0 })) });
      }
      const all = segs.segments || [];
      res.json({
        list: { id: list.id, name: list.name, stats: list.stats },
        tags: all.filter((x: any) => x.type === 'static').map((x: any) => ({ id: x.id, name: x.name, count: x.member_count, updated_at: x.updated_at })),
        segments: all.filter((x: any) => x.type !== 'static').map((x: any) => ({ id: x.id, name: x.name, count: x.member_count, type: x.type, updated_at: x.updated_at })),
        groups
      });
    } catch (e: any) { fail(res, e); }
  });
  app.get('/api/mc/lists/:id/members', async (req: Request, res: Response) => {
    try {
      const id = req.params.id; const q = req.query as any;
      const count = Math.min(Number(q.per_page) || 25, 100), page = Math.max(1, Number(q.page) || 1), offset = (page - 1) * count;
      const fields = 'members.id,members.email_address,members.full_name,members.merge_fields,members.status,members.tags,members.member_rating,members.last_changed,members.timestamp_opt,members.location,members.interests,total_items';
      let d: any;
      if (q.search) {
        const r = await mc('GET', `/search-members?list_id=${id}&query=${encodeURIComponent(q.search)}&count=${count}`);
        const ms = (r.exact_matches?.members || []).concat(r.full_search?.members || []);
        d = { members: ms, total_items: ms.length };
      } else if (q.segment_id) {
        d = await mc('GET', `/lists/${id}/segments/${q.segment_id}/members?count=${count}&offset=${offset}&fields=${fields}`);
      } else {
        const extra = q.interest_id ? `&interest_category_id=${q.category_id}&interest_ids=${q.interest_id}&interest_match=any` : '';
        d = await mc('GET', `/lists/${id}/members?count=${count}&offset=${offset}${q.status ? `&status=${q.status}` : ''}${extra}&fields=${fields}`);
      }
      const members = (d.members || []).filter((m: any) => !q.status || !q.segment_id || m.status === q.status).map((m: any) => ({
        id: m.id, email: m.email_address, name: m.full_name || [m.merge_fields?.FNAME, m.merge_fields?.LNAME].filter(Boolean).join(' ') || '',
        company: m.merge_fields?.COMPANY || m.merge_fields?.MMERGE3 || '', status: m.status, tags: (m.tags || []).map((t: any) => ({ id: t.id, name: t.name })),
        rating: m.member_rating, last_changed: m.last_changed, added: m.timestamp_opt, country: m.location?.country_code || ''
      }));
      res.json({ members, total: d.total_items ?? members.length, page, per_page: count });
    } catch (e: any) { fail(res, e); }
  });
  // Add / remove a tag on selected contacts (changes Mailchimp; requires explicit confirm).
  app.post('/api/mc/lists/:id/tags', async (req: Request, res: Response) => {
    try {
      const { emails, tag, action, confirm } = req.body || {};
      if (confirm !== true) return res.status(400).json({ error: 'Confirmation required to change tags in Mailchimp' });
      if (!tag || !Array.isArray(emails) || !emails.length) return res.status(400).json({ error: 'tag and emails are required' });
      const crypto2 = await import('crypto');
      const results: any[] = [];
      for (const e of emails.slice(0, 500)) {
        const h = crypto2.createHash('md5').update(String(e).toLowerCase()).digest('hex');
        try { await mc('POST', `/lists/${req.params.id}/members/${h}/tags`, { tags: [{ name: String(tag), status: action === 'remove' ? 'inactive' : 'active' }] }); results.push({ email: e, ok: true }); }
        catch (x: any) { results.push({ email: e, ok: false, error: x.message }); }
      }
      res.json({ updated: results.filter(r => r.ok).length, failed: results.filter(r => !r.ok) });
    } catch (e: any) { fail(res, e); }
  });

  app.get('/api/email-assets', async (_req: Request, res: Response) => {
    await ensureBrandLogo();
    const all = await store.getCollection<any>(ASSETS);
    res.json({ assets: all.map(({ data_base64, drive_file_id, ...a }) => ({ ...a, stored_in: drive_file_id ? 'google_drive' : 'app', url: `/api/email-assets/${a.id}/raw` })) });
  });
  app.get('/api/email-assets/:id/raw', async (req: Request, res: Response) => {
    if (req.params.id === BRAND_LOGO_ID) await ensureBrandLogo();
    const a = (await store.getCollection<any>(ASSETS)).find(x => x.id === req.params.id);
    if (!a) return res.status(404).end();
    res.setHeader('Content-Type', a.mime); res.setHeader('Cache-Control', 'public, max-age=86400');
    try { res.end(await recordBytes(a)); } catch (e: any) { res.status(502).end(); }
  });
  app.post('/api/email-assets', async (req: Request, res: Response) => {
    const { file_name, data_base64, folder } = req.body || {};
    const ext = String(file_name || '').split('.').pop()?.toLowerCase() || '';
    const mime = ({ png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' } as any)[ext];
    if (!mime) return res.status(400).json({ error: 'Upload a PNG, JPG, GIF or WEBP image' });
    const size = Buffer.from(data_base64 || '', 'base64').length;
    if (!size) return res.status(400).json({ error: 'Empty file' });
    if (size > 5 * 1024 * 1024) return res.status(400).json({ error: 'Image larger than 5 MB' });
    const a: any = { id: id('ast'), name: file_name, folder: String(folder || 'Headers').slice(0, 60), mime, data_base64, size, mailchimp_url: null, created_at: now() };
    let note = null;
    try { a.mailchimp_url = await pushToMailchimp(a); } catch (e: any) { note = `Saved in the app. Not yet in Mailchimp (${e.message}); it will be uploaded automatically when you create a Mailchimp draft.`; }
    await upsert(store, ASSETS, a);
    const { data_base64: _d, ...meta } = a;
    res.json({ asset: { ...meta, url: `/api/email-assets/${a.id}/raw` }, note });
  });
  app.delete('/api/email-assets/:id', async (req: Request, res: Response) => {
    const all = await store.getCollection<any>(ASSETS);
    await store.setCollection(ASSETS, all.filter(a => a.id !== req.params.id));
    res.json({ deleted: true });
  });
  // Audience merge fields (custom *|TAGS|*) for the merge-tag picker
  app.get('/api/mc/lists/:id/merge-fields', async (req: Request, res: Response) => {
    try {
      const d = await mc('GET', `/lists/${req.params.id}/merge-fields?count=100&fields=merge_fields.tag,merge_fields.name,merge_fields.type`);
      res.json({ merge_fields: (d.merge_fields || []).map((f: any) => ({ tag: `*|${f.tag}|*`, name: f.name, type: f.type })) });
    } catch (e: any) { fail(res, e); }
  });

  // ---- Approvals
  app.get('/api/approvals', async (req: Request, res: Response) => {
    const status = req.query.status ? String(req.query.status) : null;
    const all = (await store.getCollection<Approval>(APPROVALS)).filter(a => !status || a.status === status);
    res.json({ approvals: all.sort((a, b) => b.created_at.localeCompare(a.created_at)) });
  });

  app.post('/api/approvals', async (req: Request, res: Response) => {
    const { kind, title, ref_id, payload, summary, requested_by } = req.body || {};
    if (!['apollo_enrichment', 'external_action'].includes(kind) || !ref_id || !payload) return res.status(400).json({ error: 'kind (apollo_enrichment|external_action), ref_id and payload are required' });
    const h = crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
    res.json({ approval: await createApproval(store, { kind, title: title || kind, ref_id, payload_hash: h, summary: summary || payload, requested_by }) });
  });

  app.post('/api/approvals/:id/decide', async (req: Request, res: Response) => {
    const { decision, approver, note } = req.body || {};
    if (!['approved', 'rejected'].includes(decision)) return res.status(400).json({ error: 'decision must be approved or rejected' });
    if (!approver) return res.status(400).json({ error: 'approver is required' });
    const all = await store.getCollection<Approval>(APPROVALS);
    const a = all.find(x => x.id === req.params.id);
    if (!a) return res.status(404).json({ error: 'Approval not found' });
    if (a.status !== 'pending') return res.status(409).json({ error: `Approval is already ${a.status}` });
    Object.assign(a, { status: decision, decided_by: approver, decision_note: note || null, decided_at: now() });
    await store.setCollection(APPROVALS, all);
    res.json({ approval: a });
  });

  // ---- Mailchimp campaigns
  app.get('/api/mc/campaigns', async (req: Request, res: Response) => {
    const abm = req.query.abm_campaign_id ? String(req.query.abm_campaign_id) : null;
    const all = (await store.getCollection<McCampaignRecord>(MC)).filter(c => !abm || c.abm_campaign_id === abm);
    res.json({ campaigns: all.sort((a, b) => b.created_at.localeCompare(a.created_at)) });
  });

  // ---- LinkedIn & Emails drafts → Mailchimp, one personal email per person ----------------------
  // Each approved draft becomes its own Mailchimp campaign sent to a one-person segment, so every
  // person receives exactly their own email. Only SUBSCRIBED members of the chosen audience are sent
  // to (Mailchimp's rules); others are reported and skipped. Runs in small batches.
  const LI = 'li_email_drafts';
  app.post('/api/li-emails/mailchimp-send', async (req: Request, res: Response) => {
    try {
      const { ids = [], list_id, from_name, reply_to } = req.body || {};
      if (!list_id || !from_name || !reply_to) throw bad('Choose the Mailchimp audience, sender name and reply-to email.');
      const all = await store.getCollection<any>(LI);
      const queue = all.filter(d => ids.includes(d.id) && d.send_status !== 'sent');
      const results: any[] = []; const started = Date.now();
      const save = async (id: string, patch: any) => { const cur = await store.getCollection<any>(LI); const i = cur.findIndex(x => x.id === id); if (i > -1) { cur[i] = { ...cur[i], ...patch, updated_at: now() }; await store.setCollection(LI, cur); } };
      for (const d of queue) {
        if (results.length >= 5 || Date.now() - started > 120_000) break;
        if (d.status !== 'approved') { results.push({ id: d.id, status: 'skipped', error: 'Not approved yet' }); continue; }
        if (!d.to_email) { results.push({ id: d.id, status: 'skipped', error: 'No email address — reveal the profile first' }); continue; }
        const email = String(d.to_email).toLowerCase().trim();
        try {
          const hash = crypto.createHash('md5').update(email).digest('hex');
          const member = await mc('GET', `/lists/${list_id}/members/${hash}?fields=status`).catch(() => null);
          if (member?.status !== 'subscribed') { await save(d.id, { send_status: 'skipped', send_error: member ? `Mailchimp status is "${member.status}"` : 'Not in your Mailchimp audience' }); results.push({ id: d.id, status: 'skipped', error: member ? `Mailchimp status is "${member.status}"` : 'Not in your Mailchimp audience' }); continue; }
          const raw = await resolveAssetUrls(String(d.html));
          // Template has its own footer unsubscribe link ({{UNSUB}}); older drafts get one added.
          const html = raw.includes('{{UNSUB}}') ? raw.split('{{UNSUB}}').join('*|UNSUB|*') : `${raw}<p style="font-size:11px;color:#999;text-align:center;margin-top:14px;">Not relevant for you? <a href="*|UNSUB|*" style="color:#999;">Unsubscribe</a></p>`;
          const title = `LinkedIn email · ${d.to_name} · ${now().slice(0, 16)}`.slice(0, 100);
          const seg = await mc('POST', `/lists/${list_id}/segments`, { name: title, static_segment: [email] });
          const camp = await mc('POST', '/campaigns', { type: 'regular', recipients: { list_id, segment_opts: { saved_segment_id: seg.id } },
            settings: { subject_line: d.subject, title, from_name, reply_to }, tracking: { opens: true, html_clicks: true } });
          await mc('PUT', `/campaigns/${camp.id}/content`, { html });
          await mc('POST', `/campaigns/${camp.id}/actions/send`);
          await save(d.id, { send_status: 'sent', channel: 'mailchimp', sent_at: now(), mc_campaign_id: camp.id, mc_web_id: camp.web_id, mc_list_id: list_id, mc_segment_id: seg.id, send_error: null });
          results.push({ id: d.id, status: 'sent' });
        } catch (e: any) { await save(d.id, { send_status: 'failed', send_error: e.message }); results.push({ id: d.id, status: 'failed', error: e.message }); }
      }
      const handled = results.length; res.json({ results, remaining: Math.max(0, queue.length - handled), done: queue.length - handled <= 0 });
    } catch (e: any) { fail(res, e); }
  });
  // Pulls Mailchimp's report for each sent LinkedIn email (opens, clicks, bounces, unsubscribes).
  app.post('/api/li-emails/mailchimp-refresh', async (_req: Request, res: Response) => {
    try {
      const all = await store.getCollection<any>(LI); let n = 0;
      for (const d of all.filter(x => x.mc_campaign_id)) {
        try {
          const r = await mc('GET', `/reports/${d.mc_campaign_id}?fields=emails_sent,opens,clicks,bounces,unsubscribed`);
          d.mc_report = { sent: r.emails_sent || 0, opens: r.opens?.opens_total || 0, unique_opens: r.opens?.unique_opens || 0, clicks: r.clicks?.clicks_total || 0, unique_clicks: r.clicks?.unique_subscriber_clicks || 0,
            bounced: (r.bounces?.hard_bounces || 0) + (r.bounces?.soft_bounces || 0) + (r.bounces?.syntax_errors || 0), unsubscribed: r.unsubscribed || 0, at: now() };
          n++;
          // Who clicked which link and when (each campaign = one person).
          try {
            const act = await mc('GET', `/reports/${d.mc_campaign_id}/email-activity?count=10&fields=emails.email_address,emails.activity`);
            const acts = (act?.emails || []).flatMap((e: any) => (e.activity || []).map((x: any) => ({ action: x.action, at: x.timestamp, url: x.url || null })));
            d.mc_activity = acts.slice(0, 200);
          } catch { /* activity not ready yet */ }
          // Per-link totals (works even when per-click history is not available).
          try {
            const cd = await mc('GET', `/reports/${d.mc_campaign_id}/click-details?count=50&fields=urls_clicked.url,urls_clicked.total_clicks,urls_clicked.unique_clicks,urls_clicked.last_click`);
            d.mc_links = (cd?.urls_clicked || []).map((u: any) => ({ url: u.url, clicks: u.total_clicks || 0, last_at: u.last_click || null }));
          } catch { /* not ready */ }
        } catch { /* report not ready yet */ }
      }
      await store.setCollection(LI, all); res.json({ refreshed: n });
    } catch (e: any) { fail(res, e); }
  });

  // Creates a static segment with the approved recipients, a draft campaign and its HTML.
  // Only existing *subscribed* audience members end up in the segment, so Mailchimp's
  // unsubscribe/bounce/cleaned suppression is respected automatically.
  const bad = (m: string, code = 400) => Object.assign(new Error(m), { code });
  const prepareDraft = async (b: any) => {
    let emails: string[] = Array.from(new Set<string>((b.recipients || []).map((e: string) => String(e).toLowerCase().trim()).filter((e: string) => /.+@.+\..+/.test(e))));
    // Target or restrict by a Mailchimp segment / tag / group.
    if (b.subset?.id && b.list_id) {
      const members = await subsetEmails(b.list_id, b.subset);
      if (!emails.length) emails = members;                       // target the whole subset
      else {                                                       // restrict given recipients to the subset
        const set = new Set(members); const outside = emails.filter(e => !set.has(e));
        if (outside.length === emails.length) throw bad(`Recipient${emails.length > 1 ? 's are' : ' is'} not in the selected ${b.subset.type} "${b.subset.name || b.subset.id}". Nothing was created.`, 422);
        emails = emails.filter(e => set.has(e));
      }
    }
    for (const k of ['list_id', 'subject', 'html', 'from_name', 'reply_to']) if (!b[k]) throw bad(`${k} is required`);
    if (!emails.length) throw bad('recipients must contain at least one email');
    const html = await resolveAssetUrls(String(b.html));
    if (!/\*\|UNSUB\|\*|\*\|UNSUBSCRIBE\|\*/.test(html)) throw bad('HTML must contain an unsubscribe merge tag (*|UNSUB|*)');
    const segName = `ABM ${b.role || 'audience'} ${new Date().toISOString().slice(0, 16)} ${crypto.randomBytes(2).toString('hex')}`.slice(0, 100);
    const seg = await mc('POST', `/lists/${b.list_id}/segments`, { name: segName, static_segment: emails });
    const included = await segmentEmails(b.list_id, seg.id);
    if (!included.length) throw bad(`None of the recipients (${emails.length}) are subscribed members of this audience. Add them to the audience first.`, 422);
    const excluded = emails.filter(e => !included.map(x => x.toLowerCase()).includes(e));
    const camp = await mc('POST', '/campaigns', {
      type: 'regular',
      recipients: { list_id: b.list_id, segment_opts: { saved_segment_id: seg.id } },
      settings: { subject_line: b.subject, preview_text: b.preview_text || '', title: b.title || segName, from_name: b.from_name, reply_to: b.reply_to }
    });
    await mc('PUT', `/campaigns/${camp.id}/content`, { html });
    const checklist = await mc('GET', `/campaigns/${camp.id}/send-checklist`);
    const rec: McCampaignRecord = {
      id: camp.id, web_id: camp.web_id, abm_campaign_id: b.abm_campaign_id || null, role: b.role || null, solution: b.solution || null,
      list_id: b.list_id, segment_id: seg.id, recipient_count: included.length, subject: b.subject, status: camp.status,
      content_hash: contentHash(b.subject, html, included), created_at: now()
    };
    await upsert(store, MC, rec);
    return { campaign: rec, excluded_not_subscribed: excluded, send_checklist: checklist };
  };

  // Creates a static segment with the approved recipients, a draft campaign and its HTML.
  // Only existing *subscribed* audience members end up in the segment, so Mailchimp's
  // unsubscribe/bounce/cleaned suppression is respected automatically.
  app.post('/api/mc/campaigns', async (req: Request, res: Response) => {
    try { res.json(await prepareDraft(req.body || {})); } catch (e: any) { fail(res, e); }
  });

  app.get('/api/mc/campaigns/:id/preview', async (req: Request, res: Response) => {
    try {
      const [camp, content, checklist] = await Promise.all([
        mc('GET', `/campaigns/${req.params.id}`),
        mc('GET', `/campaigns/${req.params.id}/content`),
        mc('GET', `/campaigns/${req.params.id}/send-checklist`)
      ]);
      res.json({ campaign_id: camp.id, status: camp.status, audience_id: camp.recipients?.list_id, recipient_count: camp.recipients?.recipient_count, settings: camp.settings, html: content.html, send_checklist: checklist, archive_url: camp.archive_url });
    } catch (e: any) { fail(res, e); }
  });

  app.post('/api/mc/campaigns/:id/test-email', async (req: Request, res: Response) => {
    try {
      const to = (req.body?.emails || []).filter(Boolean);
      if (!to.length) return res.status(400).json({ error: 'emails required' });
      await mc('POST', `/campaigns/${req.params.id}/actions/test`, { test_emails: to, send_type: 'html' });
      res.json({ sent_test_to: to });
    } catch (e: any) { fail(res, e); }
  });

  app.post('/api/mc/campaigns/:id/request-approval', async (req: Request, res: Response) => {
    try {
      const rec = (await store.getCollection<McCampaignRecord>(MC)).find(c => c.id === req.params.id);
      if (!rec) return res.status(404).json({ error: 'Campaign not prepared through this app' });
      const live = await liveHash(rec);
      if (live.status !== 'save') return res.status(409).json({ error: `Campaign status is "${live.status}", only drafts can be approved` });
      const content = await mc('GET', `/campaigns/${rec.id}/content?fields=html`);
      const approval = await createApproval(store, {
        kind: 'mailchimp_send', title: `Send "${rec.subject}" to ${live.emails.length} recipients${rec.role ? ` (${rec.role})` : ''}`,
        ref_id: rec.id, payload_hash: live.hash, requested_by: req.body?.requested_by,
        summary: { campaign_id: rec.id, audience_id: rec.list_id, role: rec.role, solution: rec.solution, subject: rec.subject, recipients: live.emails, html: content.html }
      });
      rec.approval_id = approval.id; rec.content_hash = live.hash;
      await upsert(store, MC, rec);
      res.json({ approval });
    } catch (e: any) { fail(res, e); }
  });

  app.post('/api/mc/campaigns/:id/send', async (req: Request, res: Response) => {
    try {
      const { approval_id, confirm } = req.body || {};
      if (confirm !== 'SEND') return res.status(400).json({ error: 'Explicit confirmation required: confirm must equal "SEND"' });
      const rec = (await store.getCollection<McCampaignRecord>(MC)).find(c => c.id === req.params.id);
      if (!rec) return res.status(404).json({ error: 'Campaign not prepared through this app' });
      const live = await liveHash(rec);
      await consumeApproval(store, approval_id, 'mailchimp_send', rec.id, live.hash);
      await mc('POST', `/campaigns/${rec.id}/actions/send`);
      const after = await mc('GET', `/campaigns/${rec.id}?fields=id,status,send_time,emails_sent`);
      Object.assign(rec, { status: after.status, sent_at: after.send_time || null });
      await upsert(store, MC, rec);
      res.json({ mailchimp: after, note: after.status === 'sent' ? 'Mailchimp reports sent' : `Mailchimp accepted the send; current status is "${after.status}"` });
    } catch (e: any) { fail(res, e); }
  });

  // ---- Reporting (only what Mailchimp returns)
  const report = async (cid: string) => {
    const [rep, clicks] = await Promise.all([
      mc('GET', `/reports/${cid}`),
      mc('GET', `/reports/${cid}/click-details?count=100`).catch(() => ({ urls_clicked: [] }))
    ]);
    const out = {
      level: 'campaign',
      campaign_id: rep.id, subject: rep.subject_line, send_time: rep.send_time,
      emails_sent: rep.emails_sent,
      bounces: rep.bounces, delivered: rep.emails_sent - ((rep.bounces?.hard_bounces || 0) + (rep.bounces?.soft_bounces || 0) + (rep.bounces?.syntax_errors || 0)),
      opens: rep.opens, clicks: rep.clicks, unsubscribed: rep.unsubscribed, abuse_reports: rep.abuse_reports,
      links: (clicks.urls_clicked || []).map((u: any) => ({ url: u.url, total_clicks: u.total_clicks, unique_clicks: u.unique_clicks, click_percentage: u.click_percentage })),
      notes: ['Open rates are affected by mail privacy protection (e.g. Apple MPP) and may be inflated.']
    };
    const all = await store.getCollection<McCampaignRecord>(MC);
    const rec = all.find(c => c.id === cid);
    if (rec) { rec.last_report = out; rec.last_report_at = now(); await store.setCollection(MC, all); }
    return out;
  };
  app.get('/api/mc/campaigns/:id/report', async (req: Request, res: Response) => {
    try { res.json({ report: await report(req.params.id) }); } catch (e: any) { fail(res, e); }
  });

  // Every sent campaign in the connected Mailchimp account (not only ones prepared in this app).
  app.get('/api/mc/account-reports', async (req: Request, res: Response) => {
    try {
      const since = req.query.since ? `&since_send_time=${encodeURIComponent(String(req.query.since))}` : '';
      const reports: any[] = [];
      for (let off = 0; ; off += 1000) {
        const d = await mc('GET', `/reports?count=1000&offset=${off}${since}&fields=total_items,reports.id,reports.campaign_title,reports.subject_line,reports.list_id,reports.list_name,reports.send_time,reports.emails_sent,reports.bounces,reports.opens,reports.clicks,reports.unsubscribed,reports.abuse_reports`);
        reports.push(...(d.reports || []));
        if (!(d.reports || []).length || reports.length >= (d.total_items || 0)) break;
      }
      const app = new Map((await store.getCollection<McCampaignRecord>(MC)).map(c => [c.id, c]));
      const rows = reports.map(r => {
        const bounces = (r.bounces?.hard_bounces || 0) + (r.bounces?.soft_bounces || 0) + (r.bounces?.syntax_errors || 0);
        const delivered = Math.max(0, (r.emails_sent || 0) - bounces);
        const a = app.get(r.id);
        return {
          id: r.id, title: r.campaign_title, subject: r.subject_line, audience: r.list_name, audience_id: r.list_id, send_time: r.send_time,
          emails_sent: r.emails_sent || 0, delivered, bounces, unique_opens: r.opens?.unique_opens || 0, open_rate: r.opens?.open_rate ?? null,
          unique_clicks: r.clicks?.unique_subscriber_clicks || 0, total_clicks: r.clicks?.clicks_total || 0, click_rate: r.clicks?.click_rate ?? null,
          unsubscribed: r.unsubscribed || 0, abuse_reports: r.abuse_reports || 0,
          role: a?.role || null, solution: a?.solution || null, prepared_in_app: !!a
        };
      });
      const sum = (k: string) => rows.reduce((t, r: any) => t + (r[k] || 0), 0);
      const sent = sum('emails_sent'), delivered = sum('delivered');
      res.json({
        source: 'Mailchimp /reports',
        totals: {
          campaigns: rows.length, emails_sent: sent, delivered, delivery_rate: sent ? delivered / sent : null,
          unique_opens: sum('unique_opens'), open_rate: delivered ? sum('unique_opens') / delivered : null,
          unique_clicks: sum('unique_clicks'), click_rate: delivered ? sum('unique_clicks') / delivered : null,
          bounces: sum('bounces'), bounce_rate: sent ? sum('bounces') / sent : null,
          unsubscribed: sum('unsubscribed'), unsubscribe_rate: delivered ? sum('unsubscribed') / delivered : null
        },
        campaigns: rows.sort((a, b) => String(b.send_time).localeCompare(String(a.send_time))),
        notes: ['Totals are summed from Mailchimp campaign reports. Open rates are inflated by mail privacy protection (e.g. Apple MPP).']
      });
    } catch (e: any) { fail(res, e); }
  });

  app.get('/api/mc/campaigns/:id/recipient-activity', async (req: Request, res: Response) => {
    try {
      const d = await mc('GET', `/reports/${req.params.id}/email-activity?count=1000`);
      res.json({ level: 'recipient', emails: (d.emails || []).map((e: any) => ({ email: e.email_address, activity: e.activity })) });
    } catch (e: any) { fail(res, e); }
  });

  // Role-level metrics are only valid because each Mailchimp campaign here carries one role's content.
  app.get('/api/mc/analytics/by-role', async (req: Request, res: Response) => {
    const abm = req.query.abm_campaign_id ? String(req.query.abm_campaign_id) : null;
    const recs = (await store.getCollection<McCampaignRecord>(MC)).filter(c => (!abm || c.abm_campaign_id === abm));
    const roles: Record<string, any> = {};
    for (const c of recs) {
      const r = roles[c.role || 'unassigned'] ||= { role: c.role || 'unassigned', campaigns: 0, prepared_recipients: 0, sent: 0, delivered: 0, unique_opens: 0, unique_clicks: 0, unsubscribed: 0, bounces: 0, reported_campaigns: 0 };
      r.campaigns++; r.prepared_recipients += c.recipient_count;
      const rep = c.last_report;
      if (rep) {
        r.reported_campaigns++;
        r.sent += rep.emails_sent || 0; r.delivered += rep.delivered || 0;
        r.unique_opens += rep.opens?.unique_opens || 0; r.unique_clicks += rep.clicks?.unique_subscriber_clicks || 0;
        r.unsubscribed += rep.unsubscribed || 0;
        r.bounces += (rep.bounces?.hard_bounces || 0) + (rep.bounces?.soft_bounces || 0);
      }
    }
    const out = Object.values(roles).map((r: any) => ({
      ...r,
      delivery_rate: r.sent ? r.delivered / r.sent : null,
      open_rate: r.delivered ? r.unique_opens / r.delivered : null,
      click_rate: r.delivered ? r.unique_clicks / r.delivered : null
    }));
    res.json({ level: 'role', roles: out, note: 'Built from cached Mailchimp reports. Refresh each campaign report for current numbers.' });
  });
  return { prepareDraft, report, mc };
}
