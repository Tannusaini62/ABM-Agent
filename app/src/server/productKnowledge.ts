// Structured mFilterIt knowledge: the source of truth the AI ABM Manager reads from.
//
// One kind of record ("entry") with a category, an approval status and a full version history:
//   product, problem_statement, product_icp, resource, cta, and the other categories from the brief.
// Only APPROVED entries are given to the AI (approvedEntries). Every change creates a new version.
// Deleting keeps the history (status "deleted"); nothing is erased.
//
// Product-wise ICPs come from your Excel/CSV: every product -> job title pair is stored exactly as
// it appears in the sheet (the original cell text and the sheet row are kept).
import crypto from 'crypto';
import type { Express, Request, Response } from 'express';

type Store = { getCollection<T = any>(c: string): Promise<T[]>; setCollection<T = any>(c: string, items: T[]): Promise<void> };
const ENTRIES = 'kb_entries';
const VERSIONS = 'kb_entry_versions';
const now = () => new Date().toISOString();
const newId = (p: string) => `${p}_${crypto.randomBytes(6).toString('hex')}`;

export const CATEGORIES = {
  product: 'Product information',
  product_icp: 'Product-wise ICPs',
  industry_mapping: 'Industry mapping',
  business_model_mapping: 'Business model mapping',
  problem_statement: 'Product-wise problem statements',
  feature: 'Product features and capabilities',
  differentiator: 'Product differentiators',
  resource: 'Resources (blogs, case studies, reports, infographics, guides, videos)',
  email_sample: 'Approved email samples',
  cta: 'CTA library',
  brand_guideline: 'Brand communication guidelines',
  campaign_history: 'Historical campaign data',
  compliance_policy: 'Compliance and sending policies',
} as const;
export type Category = keyof typeof CATEGORIES;
export const STATUSES = ['pending', 'approved', 'rejected', 'deleted'] as const;
export type Status = typeof STATUSES[number];
export const PILLARS = ['Media Trust', 'Brand Trust', 'Financial Trust'] as const;
export const SENIORITIES = ['C-Suite', 'VP', 'Director', 'Head', 'Senior Manager', 'Manager'] as const;
export const RESOURCE_TYPES = ['blog', 'case_study', 'industry_report', 'research_report', 'infographic', 'guide', 'product_page', 'video', 'checklist'] as const;
export const FUNNEL_STAGES = ['awareness', 'consideration', 'decision'] as const;

export interface Entry {
  id: string; category: Category; title: string; product: string | null; pillar: string | null;
  body: string | null; data: Record<string, any>;           // category-specific fields
  status: Status; version: number; source: string;           // where it came from (brief, excel import, manual...)
  created_by: string | null; created_at: string; updated_by: string | null; updated_at: string;
  approved_by?: string | null; approved_at?: string | null; review_note?: string | null; import_batch?: string | null;
}
interface Version { id: string; entry_id: string; version: number; snapshot: Entry; change: string; changed_by: string | null; changed_at: string }

// ------------------------------------------------------------------ the brief's solution list
// From the master brief, section 6. Loaded only when an admin asks, as entries WAITING for product-team approval.
export const BRIEF_SOLUTIONS: { pillar: string; product: string; problems: string[] }[] = [
  { pillar: 'Media Trust', product: 'Full-Funnel Ad Traffic Validation', problems: ['Invalid traffic', 'Wasted advertising spend', 'Lack of source-level traffic transparency'] },
  { pillar: 'Media Trust', product: 'Branding Campaign Ad Traffic Validation', problems: ['Poor ad viewability', 'Ineffective frequency caps', 'Low attention metrics', 'Invalid impressions'] },
  { pillar: 'Media Trust', product: 'Web Traffic Validation – Performance Campaigns', problems: ['Bot visits', 'Fake leads', 'Duplicate and low-quality leads'] },
  { pillar: 'Media Trust', product: 'App Fraud Detection', problems: ['Fake app installs', 'Attribution hijacking', 'Click spamming', 'Click injection', 'Fraudulent in-app events', 'Suspicious CTIT patterns', 'Publisher overlap'] },
  { pillar: 'Media Trust', product: 'Affiliate Fraud Detection & Monitoring', problems: ['Brand bidding violations', 'Attribution cannibalization', 'Fraudulent affiliate conversions', 'Coupon misuse'] },
  { pillar: 'Media Trust', product: 'Direct Carrier Billing Fraud Detection', problems: ['Unauthorized subscriptions', 'Fraudulent billing activity', 'Revenue leakage'] },
  { pillar: 'Media Trust', product: 'Brand Safety & Suitability', problems: ['Unsafe advertising placements', 'Unsuitable content', 'Poor contextual relevance'] },
  { pillar: 'Media Trust', product: 'Ecommerce Intelligence', problems: ['Poor digital shelf visibility', 'Pricing inconsistencies', 'Product availability gaps', 'Share of shelf monitoring'] },
  { pillar: 'Media Trust', product: 'Agentic AI Marketing Platform – Ecommerce', problems: ['Fragmented campaign management', 'Manual campaign optimization', 'Slow marketing decisions'] },
  { pillar: 'Media Trust', product: 'Agentic AI Marketing Platform – Branding Campaigns', problems: ['Manual media campaign management', 'Fragmented campaign insights', 'Slow campaign optimization'] },
  { pillar: 'Brand Trust', product: 'Brand Protection Solutions', problems: ['Brand impersonation', 'Brand infringement', 'Phishing websites', 'Fake social media accounts', 'Deepfakes', 'Misinformation and disinformation'] },
  { pillar: 'Brand Trust', product: 'Counterfeit Detection', problems: ['Counterfeit products', 'Unauthorized sellers', 'Fake marketplace listings', 'Intellectual property infringement'] },
  { pillar: 'Financial Trust', product: 'Digital Scam Monitoring & Detection', problems: ['Investment scams', 'Job scams', 'Fraudulent digital impersonation', 'AI-enabled scams'] },
  { pillar: 'Financial Trust', product: 'Merchant Onboarding Risk Analysis', problems: ['High-risk merchant onboarding', 'Fraudulent merchant identities', 'Lack of ongoing merchant monitoring'] },
  { pillar: 'Financial Trust', product: 'Mule Account & Transaction Laundering Monitoring', problems: ['Mule accounts', 'Suspicious merchant activity', 'Transaction laundering'] },
];
// From the brief, section 18 (examples). Loaded as CTA entries waiting for approval.
export const BRIEF_CTAS: { text: string; products: string[] }[] = [
  { text: 'Audit your traffic', products: ['Full-Funnel Ad Traffic Validation'] },
  { text: 'Validate your leads', products: ['Web Traffic Validation – Performance Campaigns'] },
  { text: 'Assess media quality', products: ['Branding Campaign Ad Traffic Validation'] },
  { text: 'Review acquisition quality', products: ['Full-Funnel Ad Traffic Validation', 'Web Traffic Validation – Performance Campaigns'] },
  { text: 'Audit app traffic', products: ['App Fraud Detection'] },
  { text: 'Review affiliate traffic', products: ['Affiliate Fraud Detection & Monitoring'] },
  { text: 'Check brand safety', products: ['Brand Safety & Suitability'] },
  { text: 'Assess brand exposure', products: ['Brand Protection Solutions'] },
  { text: 'Check counterfeit risks', products: ['Counterfeit Detection'] },
  { text: 'Review merchant risks', products: ['Merchant Onboarding Risk Analysis'] },
  { text: 'Assess scam exposure', products: ['Digital Scam Monitoring & Detection'] },
  { text: 'Audit your digital shelf', products: ['Ecommerce Intelligence'] },
  { text: 'Explore AI automation', products: ['Agentic AI Marketing Platform – Ecommerce', 'Agentic AI Marketing Platform – Branding Campaigns'] },
];
export const pillarOf = (product: string | null) => BRIEF_SOLUTIONS.find(s => s.product === product)?.pillar || null;

// ------------------------------------------------------------------ validation
const s = (v: any, max = 500) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const list = (v: any, allowed?: readonly string[]) => {
  const a = (Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : []).map((x: any) => String(x).trim()).filter(Boolean);
  return allowed ? a.filter((x: string) => allowed.includes(x)) : a.slice(0, 50);
};
const isHttpUrl = (u: any) => { try { const x = new URL(String(u)); return x.protocol === 'https:' || x.protocol === 'http:'; } catch { return false; } };

/** Checks and cleans the fields for one category. Throws a plain-language error when something required is missing. */
export function cleanEntry(category: Category, input: any): Pick<Entry, 'title' | 'product' | 'pillar' | 'body' | 'data'> {
  if (!(category in CATEGORIES)) throw Object.assign(new Error('Unknown category.'), { code: 400 });
  const product = s(input?.product, 200);
  const pillar = s(input?.pillar, 50) || pillarOf(product);
  if (pillar && !(PILLARS as readonly string[]).includes(pillar)) throw Object.assign(new Error('Pillar must be Media Trust, Brand Trust or Financial Trust.'), { code: 400 });
  const d = input?.data || {};
  const body = s(input?.body, 20_000);
  let title = s(input?.title, 300);
  let data: Record<string, any> = {};
  switch (category) {
    case 'product':
      if (!title) throw Object.assign(new Error('Enter the product name.'), { code: 400 });
      data = { url: isHttpUrl(d.url) ? d.url : null, capabilities: list(d.capabilities), use_cases: list(d.use_cases) };
      return { title, product: title, pillar, body, data };
    case 'problem_statement':
      if (!product) throw Object.assign(new Error('Choose the product this problem belongs to.'), { code: 400 });
      if (!title) throw Object.assign(new Error('Enter the problem statement.'), { code: 400 });
      data = { personas: list(d.personas), keyword_cues: list(d.keyword_cues), industries: list(d.industries), business_models: list(d.business_models) };
      break;
    case 'product_icp':
      if (!product) throw Object.assign(new Error('Choose the product.'), { code: 400 });
      if (!title) throw Object.assign(new Error('Enter the job title.'), { code: 400 });
      data = { job_title: title, department: s(d.department, 200), seniority: s(d.seniority, 50), sheet_row: d.sheet_row ?? null, sheet_name: s(d.sheet_name, 200), original_cells: d.original_cells ?? null };
      break;
    case 'resource': {
      if (!title) throw Object.assign(new Error('Enter the resource title.'), { code: 400 });
      if (!isHttpUrl(d.url)) throw Object.assign(new Error('Enter the resource link (starting with https://).'), { code: 400 });
      const type = s(d.resource_type, 40);
      if (!type || !(RESOURCE_TYPES as readonly string[]).includes(type)) throw Object.assign(new Error(`Resource type must be one of: ${RESOURCE_TYPES.join(', ')}.`), { code: 400 });
      data = { resource_type: type, url: d.url, industries: list(d.industries), problem_statements: list(d.problem_statements), geographies: list(d.geographies),
        seniorities: list(d.seniorities, SENIORITIES), funnel_stage: (FUNNEL_STAGES as readonly string[]).includes(d.funnel_stage) ? d.funnel_stage : null,
        publication_date: /^\d{4}-\d{2}(-\d{2})?$/.test(String(d.publication_date || '')) ? d.publication_date : null, link_check: d.link_check || null };
      break;
    }
    case 'cta':
      if (!title) throw Object.assign(new Error('Enter the CTA text.'), { code: 400 });
      if (title.split(/\s+/).length > 8) throw Object.assign(new Error('Keep the CTA short (8 words or fewer).'), { code: 400 });
      data = { products: list(d.products ?? (product ? [product] : [])), seniorities: list(d.seniorities, SENIORITIES) };
      break;
    default:
      if (!title) throw Object.assign(new Error('Enter a title.'), { code: 400 });
      data = { url: isHttpUrl(d.url) ? d.url : null, tags: list(d.tags) };
  }
  return { title, product, pillar, body, data };
}

// ------------------------------------------------------------------ ICP sheet parsing
const norm = (v: any) => String(v ?? '').replace(/\s+/g, ' ').trim();
export interface IcpRow { product: string; job_title: string; department: string | null; seniority: string | null; sheet_name: string; sheet_row: number; original_cells: Record<string, any> }
export interface IcpMapping { sheet: string; layout: 'rows' | 'columns'; product_col?: string; title_col?: string; department_col?: string; seniority_col?: string; header_row?: number }

/** Reads an Excel/CSV file into sheets (header row + rows), without changing any cell text. */
export async function readSheets(buf: Buffer): Promise<{ name: string; rows: any[][] }[]> {
  const XLSX: any = await import('xlsx'); const X = XLSX.default || XLSX;
  const wb = X.read(buf, { type: 'buffer', cellText: true, cellDates: false, raw: false });
  return wb.SheetNames.map((name: string) => ({ name, rows: X.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '', raw: false, blankrows: false }) as any[][] }));
}

/**
 * Turns a sheet into product -> job title pairs, exactly as written.
 *  rows layout:    one row per mapping (a Product column and a Job title column; a cell may hold several titles split by line breaks or ";").
 *  columns layout: each column header is a product, the cells below are its job titles.
 * Product cells that are merged / left blank under a product carry the product down (common in ICP sheets).
 */
export function icpRowsFromSheet(sheet: { name: string; rows: any[][] }, m: IcpMapping): { rows: IcpRow[]; skipped: { row: number; reason: string }[] } {
  const h = Math.max(0, (m.header_row || 1) - 1);
  const header = (sheet.rows[h] || []).map(norm);
  const col = (name?: string) => (name ? header.findIndex(x => x === norm(name)) : -1);
  const out: IcpRow[] = []; const skipped: { row: number; reason: string }[] = []; const seen = new Set<string>();
  const split = (cell: any) => String(cell ?? '').split(/\r?\n|;/).map(x => x.trim()).filter(Boolean);
  const push = (r: IcpRow) => { const k = `${r.product}\u0001${r.job_title}`; if (seen.has(k)) return; seen.add(k); out.push(r); };
  if (m.layout === 'columns') {
    (sheet.rows[h] || []).forEach((cell: any, c: number) => {
      const product = String(cell ?? '').trim(); if (!product) return;
      for (let i = h + 1; i < sheet.rows.length; i++) {
        for (const t of split(sheet.rows[i]?.[c])) push({ product, job_title: t, department: null, seniority: null, sheet_name: sheet.name, sheet_row: i + 1, original_cells: { [product]: sheet.rows[i]?.[c] } });
      }
    });
    return { rows: out, skipped };
  }
  const pc = col(m.product_col), tc = col(m.title_col), dc = col(m.department_col), sc = col(m.seniority_col);
  if (pc < 0 || tc < 0) throw Object.assign(new Error('Pick the Product column and the Job title column.'), { code: 400 });
  let lastProduct = '';
  for (let i = h + 1; i < sheet.rows.length; i++) {
    const r = sheet.rows[i] || [];
    const cellProduct = String(r[pc] ?? '').trim();               // kept as written (only outer spaces removed)
    const product = cellProduct || lastProduct; if (cellProduct) lastProduct = cellProduct;
    const titles = split(r[tc]);
    if (!titles.length) { if (r.some((c: any) => norm(c))) skipped.push({ row: i + 1, reason: 'No job title' }); continue; }
    if (!product) { skipped.push({ row: i + 1, reason: 'No product' }); continue; }
    const cells: Record<string, any> = {}; header.forEach((hn, k) => { if (hn) cells[hn] = r[k] ?? ''; });
    for (const t of titles) push({ product, job_title: t, department: dc >= 0 ? norm(r[dc]) || null : null, seniority: sc >= 0 ? norm(r[sc]) || null : null, sheet_name: sheet.name, sheet_row: i + 1, original_cells: cells });
  }
  return { rows: out, skipped };
}

// ------------------------------------------------------------------ link check for resources
const PRIVATE_HOST = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.|169\.254\.|\[?::1\]?$|.*\.local$|.*\.internal$)/i;
export async function checkLink(url: string): Promise<{ ok: boolean; status: number | null; final_url?: string | null; checked_at: string; error?: string }> {
  const checked_at = now();
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol) || PRIVATE_HOST.test(u.hostname)) return { ok: false, status: null, checked_at, error: 'Only public http(s) links can be used.' };
    const go = (method: string) => fetch(url, { method, redirect: 'follow', signal: AbortSignal.timeout(10_000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; ABM-Link-Check)' } });
    let r = await go('HEAD');
    if (r.status === 405 || r.status === 403 || r.status === 400) r = await go('GET');
    return { ok: r.ok, status: r.status, final_url: r.url || null, checked_at, ...(r.ok ? {} : { error: `The page answered ${r.status}.` }) };
  } catch (e: any) { return { ok: false, status: null, checked_at, error: String(e?.message || e).slice(0, 200) }; }
}

// ------------------------------------------------------------------ store helpers
export function knowledgeStore(store: Store) {
  const all = () => store.getCollection<Entry>(ENTRIES);
  const addVersions = async (vs: Version[]) => { if (!vs.length) return; const cur = await store.getCollection<Version>(VERSIONS); await store.setCollection(VERSIONS, [...vs, ...cur]); };
  const snap = (e: Entry, change: string, by: string | null): Version => ({ id: newId('kv'), entry_id: e.id, version: e.version, snapshot: structuredClone(e), change, changed_by: by, changed_at: now() });
  return {
    all,
    async create(items: Omit<Entry, 'id' | 'version' | 'created_at' | 'updated_at' | 'updated_by'>[], change = 'created') {
      const entries = await all(); const made: Entry[] = []; const vs: Version[] = [];
      for (const it of items) { const e: Entry = { ...it, id: newId('kbe'), version: 1, created_at: now(), updated_at: now(), updated_by: it.created_by } as Entry; made.push(e); vs.push(snap(e, change, it.created_by)); }
      await store.setCollection(ENTRIES, [...made, ...entries]); await addVersions(vs);
      return made;
    },
    async update(id: string, by: string | null, change: string, patch: (e: Entry) => void) {
      const entries = await all(); const e = entries.find(x => x.id === id);
      if (!e) throw Object.assign(new Error('Entry not found.'), { code: 404 });
      patch(e); e.version += 1; e.updated_by = by; e.updated_at = now();
      await store.setCollection(ENTRIES, entries); await addVersions([snap(e, change, by)]);
      return e;
    },
    async updateMany(ids: string[], by: string | null, change: string, patch: (e: Entry) => boolean) {
      const entries = await all(); const want = new Set(ids); const vs: Version[] = [];
      for (const e of entries) if (want.has(e.id) && patch(e)) { e.version += 1; e.updated_by = by; e.updated_at = now(); vs.push(snap(e, change, by)); }
      if (vs.length) { await store.setCollection(ENTRIES, entries); await addVersions(vs); }
      return vs.length;
    },
    async versions(id: string) { return (await store.getCollection<Version>(VERSIONS)).filter(v => v.entry_id === id).sort((a, b) => b.version - a.version); },
  };
}

/** What the AI may use: approved entries only, optionally filtered. */
export async function approvedEntries(store: Store, f: { category?: Category; product?: string; seniority?: string } = {}): Promise<Entry[]> {
  return (await knowledgeStore(store).all()).filter(e => e.status === 'approved'
    && (!f.category || e.category === f.category)
    && (!f.product || e.product === f.product || (Array.isArray(e.data?.products) && e.data.products.includes(f.product)))
    && (!f.seniority || !Array.isArray(e.data?.seniorities) || !e.data.seniorities.length || e.data.seniorities.includes(f.seniority)));
}

// ------------------------------------------------------------------ routes
export function registerProductKnowledgeRoutes(app: Express, store: Store, deps: { roleOf: (req: Request) => Promise<string | null>; userOf: (req: Request) => string | null }) {
  const ks = knowledgeStore(store);
  const fail = (res: Response, e: any) => res.status(Number(e?.code) >= 400 && Number(e?.code) < 600 ? Number(e.code) : 500).json({ error: true, message: e?.message || String(e) });
  // Admins and managers add and edit; only admins approve, reject or delete.
  const can = async (req: Request, res: Response, need: 'edit' | 'approve') => {
    const role = await deps.roleOf(req);
    const ok = need === 'approve' ? role === 'admin' : role === 'admin' || role === 'manager';
    if (!ok) res.status(403).json({ error: true, message: need === 'approve' ? 'Only an admin can approve, reject or delete knowledge entries.' : 'Only admins and managers can change the knowledge base.' });
    return ok;
  };

  app.get('/api/knowledge-entries/meta', (_req, res) => res.json({ categories: CATEGORIES, statuses: STATUSES, pillars: PILLARS, seniorities: SENIORITIES, resource_types: RESOURCE_TYPES, funnel_stages: FUNNEL_STAGES, brief_products: BRIEF_SOLUTIONS.map(x => ({ product: x.product, pillar: x.pillar })) }));

  app.get('/api/knowledge-entries', async (req, res) => {
    try {
      const q = String(req.query.q || '').toLowerCase(); const cat = String(req.query.category || ''); const st = String(req.query.status || ''); const prod = String(req.query.product || '');
      const items = (await ks.all()).filter(e => (st ? e.status === st : e.status !== 'deleted') && (!cat || e.category === cat) && (!prod || e.product === prod)
        && (!q || `${e.title} ${e.product || ''} ${e.body || ''} ${JSON.stringify(e.data)}`.toLowerCase().includes(q)));
      const counts: Record<string, Record<string, number>> = {};
      for (const e of await ks.all()) { counts[e.category] ||= {}; counts[e.category][e.status] = (counts[e.category][e.status] || 0) + 1; }
      res.json({ entries: items.slice(0, 2000), total: items.length, counts });
    } catch (e: any) { fail(res, e); }
  });
  app.get('/api/knowledge-entries/:id/versions', async (req, res) => { try { res.json({ versions: await ks.versions(req.params.id) }); } catch (e: any) { fail(res, e); } });

  app.post('/api/knowledge-entries', async (req, res) => {
    try {
      if (!(await can(req, res, 'edit'))) return;
      const category = String(req.body?.category || '') as Category;
      const c = cleanEntry(category, req.body);
      if (category === 'resource') c.data.link_check = await checkLink(c.data.url);
      const [e] = await ks.create([{ category, ...c, status: 'pending', source: 'manual', created_by: deps.userOf(req) }]);
      res.json({ entry: e });
    } catch (e: any) { fail(res, e); }
  });
  app.patch('/api/knowledge-entries/:id', async (req, res) => {
    try {
      if (!(await can(req, res, 'edit'))) return;
      const cur = (await ks.all()).find(x => x.id === req.params.id); if (!cur) return res.status(404).json({ error: true, message: 'Entry not found.' });
      const merged = { title: cur.title, product: cur.product, pillar: cur.pillar, body: cur.body, ...req.body, data: { ...cur.data, ...(req.body?.data || {}) } };
      const c = cleanEntry(cur.category, merged);
      if (cur.category === 'resource' && c.data.url !== cur.data.url) c.data.link_check = await checkLink(c.data.url);
      // Any change to approved content goes back to "pending" until it is approved again.
      const e = await ks.update(req.params.id, deps.userOf(req), 'edited', x => { Object.assign(x, c); if (x.status === 'approved' || x.status === 'rejected') { x.status = 'pending'; x.approved_by = null; x.approved_at = null; } });
      res.json({ entry: e });
    } catch (e: any) { fail(res, e); }
  });
  app.post('/api/knowledge-entries/:id/review', async (req, res) => {
    try {
      if (!(await can(req, res, 'approve'))) return;
      const decision = String(req.body?.decision || '');
      if (!['approve', 'reject'].includes(decision)) return res.status(400).json({ error: true, message: 'decision must be approve or reject' });
      const cur = (await ks.all()).find(x => x.id === req.params.id); if (!cur) return res.status(404).json({ error: true, message: 'Entry not found.' });
      if (decision === 'approve' && cur.category === 'resource' && !cur.data?.link_check?.ok) return res.status(400).json({ error: true, message: 'This resource link did not open when checked. Fix the link or check it again before approving.' });
      const by = deps.userOf(req);
      const e = await ks.update(req.params.id, by, decision === 'approve' ? 'approved' : 'rejected', x => { x.status = decision === 'approve' ? 'approved' : 'rejected'; x.approved_by = decision === 'approve' ? by : null; x.approved_at = decision === 'approve' ? now() : null; x.review_note = s(req.body?.note, 1000); });
      res.json({ entry: e });
    } catch (e: any) { fail(res, e); }
  });
  app.post('/api/knowledge-entries/review-bulk', async (req, res) => {
    try {
      if (!(await can(req, res, 'approve'))) return;
      const ids: string[] = Array.isArray(req.body?.ids) ? req.body.ids.slice(0, 2000) : []; const decision = req.body?.decision === 'reject' ? 'rejected' : 'approved';
      const by = deps.userOf(req); const blocked: string[] = [];
      const done = await ks.updateMany(ids, by, decision, x => {
        if (x.status === 'deleted' || x.status === decision) return false;
        if (decision === 'approved' && x.category === 'resource' && !x.data?.link_check?.ok) { blocked.push(x.title); return false; }
        x.status = decision; x.approved_by = decision === 'approved' ? by : null; x.approved_at = decision === 'approved' ? now() : null; return true;
      });
      res.json({ updated: done, blocked });
    } catch (e: any) { fail(res, e); }
  });
  app.delete('/api/knowledge-entries/:id', async (req, res) => {
    try {
      if (!(await can(req, res, 'approve'))) return;
      const e = await ks.update(req.params.id, deps.userOf(req), 'deleted', x => { x.status = 'deleted'; });
      res.json({ entry: e });
    } catch (e: any) { fail(res, e); }
  });
  app.post('/api/knowledge-entries/:id/check-link', async (req, res) => {
    try {
      if (!(await can(req, res, 'edit'))) return;
      const cur = (await ks.all()).find(x => x.id === req.params.id); if (!cur?.data?.url) return res.status(400).json({ error: true, message: 'This entry has no link.' });
      const check = await checkLink(cur.data.url);
      const e = await ks.update(req.params.id, deps.userOf(req), 'link checked', x => { x.data = { ...x.data, link_check: check }; });
      res.json({ entry: e });
    } catch (e: any) { fail(res, e); }
  });

  // The brief's solution list and CTA examples, loaded on request as entries waiting for approval.
  app.post('/api/knowledge-entries/load-brief-products', async (req, res) => {
    try {
      if (!(await can(req, res, 'edit'))) return;
      const existing = await ks.all(); const by = deps.userOf(req);
      const has = (cat: string, title: string, product: string | null) => existing.some(e => e.status !== 'deleted' && e.category === cat && e.title === title && (e.product || null) === product);
      const items: any[] = [];
      for (const sol of BRIEF_SOLUTIONS) {
        if (!has('product', sol.product, sol.product)) items.push({ category: 'product', title: sol.product, product: sol.product, pillar: sol.pillar, body: null, data: { url: null, capabilities: [], use_cases: [] }, status: 'pending', source: 'master brief (section 6)', created_by: by });
        for (const p of sol.problems) if (!has('problem_statement', p, sol.product)) items.push({ category: 'problem_statement', title: p, product: sol.product, pillar: sol.pillar, body: null, data: { personas: [], keyword_cues: [], industries: [], business_models: [] }, status: 'pending', source: 'master brief (section 6)', created_by: by });
      }
      for (const c of BRIEF_CTAS) if (!has('cta', c.text, c.products[0] || null)) items.push({ category: 'cta', title: c.text, product: c.products[0] || null, pillar: pillarOf(c.products[0] || null), body: null, data: { products: c.products, seniorities: [] }, status: 'pending', source: 'master brief (section 18)', created_by: by });
      const made = await ks.create(items, 'loaded from master brief');
      res.json({ added: made.length, already_there: BRIEF_SOLUTIONS.length + BRIEF_SOLUTIONS.reduce((n, x) => n + x.problems.length, 0) + BRIEF_CTAS.length - made.length });
    } catch (e: any) { fail(res, e); }
  });

  // ICP sheet: 1) preview (sheets, header, first rows)  2) import with the chosen columns.
  app.post('/api/knowledge-entries/icp-import/preview', async (req, res) => {
    try {
      if (!(await can(req, res, 'edit'))) return;
      const b64 = String(req.body?.data_base64 || ''); if (!b64) return res.status(400).json({ error: true, message: 'Choose an Excel or CSV file.' });
      const sheets = await readSheets(Buffer.from(b64, 'base64'));
      res.json({ sheets: sheets.map(sh => ({ name: sh.name, row_count: sh.rows.length, preview: sh.rows.slice(0, 12) })) });
    } catch (e: any) { fail(res, Object.assign(e, { code: e?.code || 400 })); }
  });
  app.post('/api/knowledge-entries/icp-import', async (req, res) => {
    try {
      if (!(await can(req, res, 'edit'))) return;
      const b64 = String(req.body?.data_base64 || ''); const m: IcpMapping = req.body?.mapping || {};
      const sheets = await readSheets(Buffer.from(b64, 'base64'));
      const sheet = sheets.find(x => x.name === m.sheet); if (!sheet) return res.status(400).json({ error: true, message: 'Choose the sheet to import.' });
      const { rows, skipped } = icpRowsFromSheet(sheet, m);
      if (!rows.length) return res.status(400).json({ error: true, message: 'No product and job title pairs were found with these columns.' });
      if (req.body?.dry_run) return res.json({ total: rows.length, pairs: rows.slice(0, 40).map(r => ({ product: r.product, job_title: r.job_title, department: r.department, seniority: r.seniority, sheet_row: r.sheet_row })), products: [...new Set(rows.map(r => r.product))], skipped });
      const by = deps.userOf(req); const batch = newId('icpimp'); const file = s(req.body?.file_name, 200) || 'ICP sheet';
      const existing = await ks.all();
      const have = new Set(existing.filter(e => e.category === 'product_icp' && e.status !== 'deleted').map(e => `${e.product}\u0001${e.title}`));
      const fresh = rows.filter(r => !have.has(`${r.product}\u0001${r.job_title}`));
      // Imported by an admin or manager from your own sheet: these are the approved mappings, unchanged.
      const autoApprove = req.body?.approve !== false && (await deps.roleOf(req)) === 'admin';
      const made = await ks.create(fresh.map(r => ({
        category: 'product_icp' as Category, title: r.job_title, product: r.product, pillar: pillarOf(r.product), body: null,
        data: { job_title: r.job_title, department: r.department, seniority: r.seniority, sheet_name: r.sheet_name, sheet_row: r.sheet_row, original_cells: r.original_cells, file_name: file },
        status: (autoApprove ? 'approved' : 'pending') as Status, source: `ICP sheet: ${file}`, created_by: by, import_batch: batch,
        ...(autoApprove ? { approved_by: by, approved_at: now() } : {}),
      })), `imported from ${file}`);
      const products = [...new Set(rows.map(r => r.product))];
      res.json({ batch, imported: made.length, already_there: rows.length - fresh.length, skipped, products, status: autoApprove ? 'approved' : 'pending' });
    } catch (e: any) { fail(res, e); }
  });
}
