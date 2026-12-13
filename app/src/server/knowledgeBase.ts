// Knowledge Base: document ingestion (uploads + mfilterit.com crawl), chunking,
// and keyword (BM25) retrieval with traceable citations. Persistence goes through
// the existing dataStore collections — no new SQL tables.
import crypto from 'crypto';
import { loadDriveConnection, driveCanReadAll } from './driveOAuth.js';
import { driveConfigured, uploadFile, downloadFile, createUploadSession, fileInfo, listFolderTree, downloadAny, folderIdFromLink, folderFor } from './googleDrive.js';
import type { Express, Request, Response } from 'express';

type Store = {
  getCollection<T = any>(c: string): Promise<T[]>;
  setCollection<T = any>(c: string, items: T[]): Promise<void>;
};

export interface KbDocument {
  id: string;
  title: string;
  file_name?: string;
  drive_file_id?: string;  // original uploaded file, stored permanently in Google Drive
  drive_url?: string;
  source_type: 'upload' | 'website';
  content_type: string;        // pdf, docx, blog, case-study, product-page ...
  folder: string;
  category?: string;
  canonical_url?: string;
  solution?: string | null;
  published_at?: string | null;
  version: number;
  status: 'processing' | 'indexed' | 'failed' | 'unsupported';
  error?: string | null;
  chunk_count: number;
  char_count: number;
  preview: string;
  content_hash: string;
  created_at: string;
  updated_at: string;
}

export interface KbChunk {
  id: string;
  doc_id: string;
  ord: number;
  location: string;            // "page 3", "sheet Pricing", "slide 4", "section 2"
  text: string;
}

const DOCS = 'kb_documents';
const CHUNKS = 'kb_chunks';
const MAX_FILE_BYTES = 25 * 1024 * 1024;

const now = () => new Date().toISOString();
const newId = (p: string) => p + '_' + crypto.randomBytes(5).toString('hex');
const hash = (s: string | Buffer) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 16);

// ---------------------------------------------------------------- extraction
type Section = { location: string; text: string };

async function extractSections(fileName: string, buf: Buffer): Promise<{ type: string; sections: Section[] }> {
  const ext = (fileName.split('.').pop() || '').toLowerCase();
  if (ext === 'pdf') {
    const { extractText, getDocumentProxy } = await import('unpdf');
    const pdf = await getDocumentProxy(new Uint8Array(buf));
    const { text } = await extractText(pdf, { mergePages: false });
    return { type: 'pdf', sections: (text as string[]).map((t, i) => ({ location: `page ${i + 1}`, text: t })) };
  }
  if (ext === 'docx') {
    const mammoth: any = await import('mammoth');
    const { value } = await (mammoth.default || mammoth).extractRawText({ buffer: buf });
    return { type: 'docx', sections: splitParagraphSections(value) };
  }
  if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') {
    const XLSX: any = await import('xlsx');
    const wb = (XLSX.default || XLSX).read(buf, { type: 'buffer' });
    const sections = wb.SheetNames.map((name: string) => ({
      location: ext === 'csv' ? 'table' : `sheet ${name}`,
      text: (XLSX.default || XLSX).utils.sheet_to_csv(wb.Sheets[name])
    }));
    return { type: ext, sections };
  }
  if (ext === 'pptx') {
    const JSZip: any = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(buf);
    const slides = Object.keys(zip.files)
      .filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n))
      .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
    const sections: Section[] = [];
    for (const n of slides) {
      const xml: string = await zip.files[n].async('string');
      const text = Array.from(xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)).map(m => decodeXml(m[1])).join(' ');
      sections.push({ location: `slide ${n.match(/\d+/)![0]}`, text });
    }
    return { type: 'pptx', sections };
  }
  if (ext === 'txt' || ext === 'md') {
    return { type: ext, sections: splitParagraphSections(buf.toString('utf-8')) };
  }
  // Legacy binary .doc / .ppt have no reliable pure-JS parser here.
  throw Object.assign(new Error(`.${ext} is not supported. Save it as ${ext === 'doc' ? '.docx' : ext === 'ppt' ? '.pptx' : 'PDF, DOCX, PPTX, XLSX, CSV or TXT'} and upload again.`), { unsupported: true });
}

function decodeXml(s: string) {
  return s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
}

function splitParagraphSections(text: string): Section[] {
  const paras = text.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
  const out: Section[] = [];
  let buf = '';
  for (const p of paras) {
    if ((buf + p).length > 3000 && buf) { out.push({ location: `section ${out.length + 1}`, text: buf }); buf = ''; }
    buf += (buf ? '\n\n' : '') + p;
  }
  if (buf) out.push({ location: `section ${out.length + 1}`, text: buf });
  return out;
}

function chunkSections(docId: string, sections: Section[]): KbChunk[] {
  const chunks: KbChunk[] = [];
  for (const s of sections) {
    const clean = s.text.replace(/[ \t]+/g, ' ').trim();
    if (!clean) continue;
    for (let i = 0; i < clean.length; i += 1100) {          // ~1200 chars with 100 overlap
      const text = clean.slice(Math.max(0, i - 100), i + 1100);
      chunks.push({ id: newId('kbc'), doc_id: docId, ord: chunks.length, location: s.location, text });
    }
  }
  return chunks;
}

// ---------------------------------------------------------------- retrieval
const STOP = new Set('the a an and or of to in for on with is are be by as at from that this it its your our we you they their'.split(' '));
const tokenize = (s: string) => (s.toLowerCase().match(/[a-z0-9ऀ-ॿ]+/g) || []).filter(t => t.length > 1 && !STOP.has(t));

export interface KbHit {
  doc_id: string; title: string; location: string; canonical_url?: string;
  content_type: string; solution?: string | null; score: number; text: string;
  citation: string;
}

export async function searchKnowledge(store: Store, query: string, opts: { limit?: number; solution?: string } = {}): Promise<KbHit[]> {
  const [docs, chunks] = await Promise.all([store.getCollection<KbDocument>(DOCS), store.getCollection<KbChunk>(CHUNKS)]);
  const live = new Map(docs.filter(d => d.status === 'indexed').map(d => [d.id, d]));
  const pool = chunks.filter(c => live.has(c.doc_id));
  const q = tokenize(query);
  if (!q.length || !pool.length) return [];
  const df = new Map<string, number>();
  const toks = pool.map(c => tokenize(c.text));
  toks.forEach(ts => new Set(ts).forEach(t => df.set(t, (df.get(t) || 0) + 1)));
  const avg = toks.reduce((a, t) => a + t.length, 0) / toks.length;
  const N = pool.length, k1 = 1.4, b = 0.75;
  const scored = pool.map((c, i) => {
    const tf = new Map<string, number>();
    toks[i].forEach(t => tf.set(t, (tf.get(t) || 0) + 1));
    let s = 0;
    for (const t of q) {
      const f = tf.get(t); if (!f) continue;
      const idf = Math.log(1 + (N - (df.get(t) || 0) + 0.5) / ((df.get(t) || 0) + 0.5));
      s += idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * toks[i].length / avg));
    }
    const d = live.get(c.doc_id)!;
    if (opts.solution && d.solution && d.solution.toLowerCase() === opts.solution.toLowerCase()) s *= 1.5;
    return { c, d, s };
  }).filter(x => x.s > 0).sort((a, b) => b.s - a.s);

  const out: KbHit[] = [];
  const perDoc = new Map<string, number>();
  for (const { c, d, s } of scored) {
    if ((perDoc.get(d.id) || 0) >= 2) continue;            // diversity: max 2 chunks per doc
    perDoc.set(d.id, (perDoc.get(d.id) || 0) + 1);
    out.push({
      doc_id: d.id, title: d.title, location: c.location, canonical_url: d.canonical_url,
      content_type: d.content_type, solution: d.solution, score: Number(s.toFixed(3)), text: c.text,
      citation: `${d.title}${d.canonical_url ? ` <${d.canonical_url}>` : ''}, ${c.location}`
    });
    if (out.length >= (opts.limit || 6)) break;
  }
  return out;
}

// ---------------------------------------------------------------- ingestion
async function saveDocument(store: Store, doc: KbDocument, chunks: KbChunk[] | null) {
  const docs = await store.getCollection<KbDocument>(DOCS);
  const i = docs.findIndex(d => d.id === doc.id);
  if (i >= 0) docs[i] = doc; else docs.push(doc);
  await store.setCollection(DOCS, docs);
  if (chunks) {
    const all = (await store.getCollection<KbChunk>(CHUNKS)).filter(c => c.doc_id !== doc.id);
    await store.setCollection(CHUNKS, all.concat(chunks));
  }
}

export async function ingestUpload(store: Store, input: { file_name: string; data_base64?: string; buffer?: Buffer; existing_drive?: { drive_file_id: string; drive_url: string }; folder?: string; category?: string; solution?: string; title?: string; replace_doc_id?: string }) {
  const buf = input.buffer || Buffer.from(input.data_base64 || '', 'base64');
  if (!buf.length) throw new Error('Empty file');
  if (buf.length > (input.buffer ? 100 * 1024 * 1024 : MAX_FILE_BYTES)) throw new Error(input.buffer ? 'File larger than 100 MB' : 'File larger than 25 MB');
  const docs = await store.getCollection<KbDocument>(DOCS);
  const prev = input.replace_doc_id ? docs.find(d => d.id === input.replace_doc_id) : undefined;
  const doc: KbDocument = {
    id: prev?.id || newId('kbd'),
    title: input.title || prev?.title || input.file_name.replace(/\.[^.]+$/, ''),
    file_name: input.file_name,
    source_type: 'upload',
    content_type: (input.file_name.split('.').pop() || '').toLowerCase(),
    folder: input.folder || prev?.folder || 'DAG',
    category: input.category || prev?.category,
    solution: input.solution || prev?.solution || null,
    version: (prev?.version || 0) + 1,
    status: 'processing', chunk_count: 0, char_count: 0, preview: '',
    content_hash: hash(buf),
    created_at: prev?.created_at || now(), updated_at: now()
  };
  // Keep the original file permanently in Google Drive (Application Storage/Knowledge Base/<folder>).
  if (input.existing_drive) { (doc as any).drive_file_id = input.existing_drive.drive_file_id; (doc as any).drive_url = input.existing_drive.drive_url; }
  else if (driveConfigured()) {
    const ext = doc.content_type;
    const mime = ({ pdf: 'application/pdf', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', csv: 'text/csv', txt: 'text/plain', md: 'text/markdown' } as any)[ext] || 'application/octet-stream';
    const f = await uploadFile(`Knowledge Base/${doc.folder}`, input.file_name, mime, buf, { abm_kb_doc: doc.id, abm_version: String(doc.version) });
    (doc as any).drive_file_id = f.drive_file_id; (doc as any).drive_url = f.drive_url;
  }
  try {
    const { sections } = await extractSections(input.file_name, buf);
    const chunks = chunkSections(doc.id, sections);
    const full = sections.map(s => s.text).join('\n');
    if (!chunks.length) throw new Error('No extractable text found (scanned image PDFs need OCR first).');
    Object.assign(doc, { status: 'indexed', chunk_count: chunks.length, char_count: full.length, preview: full.slice(0, 600), error: null });
    await saveDocument(store, doc, chunks);
  } catch (e: any) {
    Object.assign(doc, { status: e.unsupported ? 'unsupported' : 'failed', error: e.message });
    await saveDocument(store, doc, []);
  }
  return doc;
}

// Website crawl: sitemap → page fetch → readable text. Only pages that were actually
// fetched and produced text are marked indexed.
function classifyUrl(u: string): string {
  if (/case-stud/i.test(u)) return 'case-study';
  if (/\/blog/i.test(u)) return 'blog';
  if (/guide|ebook/i.test(u)) return 'guide';
  if (/whitepaper|report/i.test(u)) return 'report';
  if (/\/(solutions?|products?)\//i.test(u)) return 'product';
  return 'page';
}

function htmlToText(html: string) {
  const title = (html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] || '').trim();
  const published = html.match(/"datePublished"\s*:\s*"([^"]+)"/)?.[1]
    || html.match(/property="article:published_time"\s+content="([^"]+)"/i)?.[1] || null;
  const canonical = html.match(/<link[^>]+rel="canonical"[^>]+href="([^"]+)"/i)?.[1] || null;
  const body = html
    .replace(/<(script|style|noscript|svg|nav|footer|header)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|h[1-6]|li|div|section|br)>/gi, '\n\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n\s*(\n\s*)+/g, '\n\n').trim();
  return { title, published, canonical, body };
}

async function fetchText(url: string, ms = 15000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'mFilterIt-ABM-KB/1.0' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.text();
  } finally { clearTimeout(t); }
}

export async function sitemapUrls(base = 'https://www.mfilterit.com'): Promise<string[]> {
  base = base.replace(/\/$/, '');
  let urls: string[] = []; const seen = new Set<string>();
  const readMap = async (u: string, depth = 0): Promise<void> => {
    if (seen.has(u) || depth > 3) return; seen.add(u);
    const xml = await fetchText(u);
    const locs = Array.from(xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)).map(m => m[1].replace(/&amp;/g, '&'));
    if (/<sitemapindex/i.test(xml)) { for (const l of locs) await readMap(l, depth + 1).catch(() => {}); }
    else urls.push(...locs);
  };
  try { await readMap(`${base}/sitemap.xml`); } catch { /* try the WordPress default too */ }
  if (!urls.length) await readMap(`${base}/sitemap_index.xml`).catch(() => {});
  if (!urls.length) await readMap(`${base}/wp-sitemap.xml`).catch(() => {});
  const host = new URL(base).hostname.replace(/^www\./, '');
  urls = Array.from(new Set(urls.map(u => u.replace(/#.*$/, '')))).filter(u => { try { return new URL(u).hostname.replace(/^www\./, '') === host && !/\.(jpg|jpeg|png|gif|webp|svg|pdf|zip|mp4)$/i.test(u) && !/\/page\/\d+\/?$|\/(category|tag|author)\//i.test(u); } catch { return false; } });
  // Important content first: solutions/products, case studies, blogs, then everything else.
  const rank = (u: string) => /\/(solutions?|products?)\//i.test(u) ? 0 : /case-stud/i.test(u) ? 1 : /\/blog/i.test(u) ? 2 : 3;
  return urls.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

export async function indexWebPage(store: Store, url: string, solutionByUrl: Map<string, string>): Promise<'indexed' | 'unchanged'> {
  const docs = await store.getCollection<KbDocument>(DOCS);
  const prev = docs.find(d => d.source_type === 'website' && (d.canonical_url === url || (d as any).source_url === url));
  const page = htmlToText(await fetchText(url));
  if (page.body.length < 200) throw new Error('page had too little readable text');
  const h = hash(page.body);
  if (prev && prev.content_hash === h && prev.status === 'indexed') return 'unchanged';
  const doc: KbDocument = {
    id: prev?.id || newId('kbd'), title: page.title || url, source_type: 'website',
    content_type: solutionByUrl.has(url.replace(/\/$/, '')) ? 'product' : classifyUrl(url), folder: 'mfilterit.com', canonical_url: page.canonical || url,
    solution: solutionByUrl.get(url.replace(/\/$/, '')) || null, published_at: page.published,
    version: (prev?.version || 0) + (prev && prev.content_hash !== h ? 1 : prev ? 0 : 1),
    status: 'indexed', chunk_count: 0, char_count: page.body.length, preview: page.body.slice(0, 600),
    content_hash: h, created_at: prev?.created_at || now(), updated_at: now()
  };
  (doc as any).source_url = url;
  const chunks = chunkSections(doc.id, splitParagraphSections(page.body));
  doc.chunk_count = chunks.length;
  await saveDocument(store, doc, chunks);
  return 'indexed';
}

export async function crawlWebsite(store: Store, opts: { base?: string; max_pages?: number; solutions?: { url: string; product: string }[] } = {}) {
  const base = (opts.base || 'https://www.mfilterit.com').replace(/\/$/, '');
  const report = { base, sitemap_urls: 0, attempted: 0, indexed: 0, failed: [] as { url: string; error: string }[] };
  let urls: string[] = [];
  const seenMaps = new Set<string>();
  const readMap = async (u: string, depth = 0): Promise<void> => {
    if (seenMaps.has(u) || depth > 2) return; seenMaps.add(u);
    const xml = await fetchText(u);
    const locs = Array.from(xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)).map(m => m[1]);
    if (/<sitemapindex/i.test(xml)) { for (const l of locs) await readMap(l, depth + 1).catch(() => {}); }
    else urls.push(...locs);
  };
  try { await readMap(`${base}/sitemap.xml`); }
  catch (e: any) { throw new Error(`Could not read ${base}/sitemap.xml: ${e.message}`); }
  urls = Array.from(new Set(urls)).filter(u => u.startsWith(base));
  report.sitemap_urls = urls.length;
  const solutionByUrl = new Map((opts.solutions || []).map(s => [s.url.replace(/\/$/, ''), s.product]));
  const docs = await store.getCollection<KbDocument>(DOCS);
  for (const url of urls.slice(0, opts.max_pages || 150)) {
    report.attempted++;
    const prev = docs.find(d => d.source_type === 'website' && d.canonical_url === url);
    try {
      const page = htmlToText(await fetchText(url));
      if (page.body.length < 200) throw new Error('page had too little readable text');
      const h = hash(page.body);
      if (prev && prev.content_hash === h && prev.status === 'indexed') { report.indexed++; continue; }
      const doc: KbDocument = {
        id: prev?.id || newId('kbd'), title: page.title || url, source_type: 'website',
        content_type: solutionByUrl.has(url.replace(/\/$/, '')) ? 'product' : classifyUrl(url), folder: 'mfilterit.com', canonical_url: page.canonical || url,
        solution: solutionByUrl.get(url.replace(/\/$/, '')) || null, published_at: page.published,
        version: (prev?.version || 0) + (prev && prev.content_hash !== h ? 1 : prev ? 0 : 1),
        status: 'indexed', chunk_count: 0, char_count: page.body.length, preview: page.body.slice(0, 600),
        content_hash: h, created_at: prev?.created_at || now(), updated_at: now()
      };
      const chunks = chunkSections(doc.id, splitParagraphSections(page.body));
      doc.chunk_count = chunks.length;
      await saveDocument(store, doc, chunks);
      report.indexed++;
    } catch (e: any) {
      report.failed.push({ url, error: e.message });
    }
  }
  return report;
}

// ---------------------------------------------------------------- routes
export function registerKnowledgeBaseRoutes(app: Express, store: Store, deps: { solutions: { url: string; product: string }[] }) {
  let crawlState: any = { running: false, last: null };

  app.get('/api/kb/documents', async (req: Request, res: Response) => {
    const q = String(req.query.q || '').toLowerCase();
    const docs = (await store.getCollection<KbDocument>(DOCS))
      .filter(d => !q || `${d.title} ${d.folder} ${d.content_type} ${d.solution || ''}`.toLowerCase().includes(q))
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    const ps = (store as any).persistStatus as Map<string, any> | undefined;
    const bad = ps ? [ps.get(DOCS), ps.get(CHUNKS)].find(x => x && !x.ok) : null;
    res.json({ documents: docs, crawl: crawlState, persistence: bad ? { ok: false, error: bad.error } : { ok: true } });
  });

  // Download the original uploaded file from Google Drive.
  app.get('/api/kb/documents/:id/file', async (req: Request, res: Response) => {
    try {
      const doc = (await store.getCollection<KbDocument>(DOCS)).find(d => d.id === req.params.id);
      if (!doc?.drive_file_id) return res.status(404).json({ error: true, message: 'No stored original file for this document (uploaded before Google Drive was connected).' });
      const buf = await downloadFile(doc.drive_file_id);
      res.setHeader('Content-Disposition', `attachment; filename="${String(doc.file_name || doc.title).replace(/"/g, '')}"`);
      res.setHeader('Content-Type', 'application/octet-stream');
      res.end(buf);
    } catch (e: any) { res.status(502).json({ error: true, message: e?.message }); }
  });
  app.get('/api/kb/documents/:id', async (req: Request, res: Response) => {
    const doc = (await store.getCollection<KbDocument>(DOCS)).find(d => d.id === req.params.id);
    if (!doc) return res.status(404).json({ error: 'Document not found' });
    const chunks = (await store.getCollection<KbChunk>(CHUNKS)).filter(c => c.doc_id === doc.id).sort((a, b) => a.ord - b.ord);
    res.json({ document: doc, chunks });
  });

  // Large files: the browser uploads straight to Google Drive (Application Storage/Knowledge Base/<folder>),
  // then the server reads the file from Drive and indexes it. Avoids the hosting request-size limit.
  app.post('/api/kb/upload-session', async (req: Request, res: Response) => {
    try {
      if (!driveConfigured()) return res.status(400).json({ error: true, message: 'Connect Google Drive in Settings → Integrations to upload large files.' });
      const { file_name, size, mime } = req.body || {};
      if (!file_name || !size) return res.status(400).json({ error: true, message: 'file_name and size are required' });
      if (Number(size) > MAX_FILE_BYTES) return res.status(400).json({ error: true, message: 'File larger than 25 MB' });
      const folder = String(req.body?.folder || 'General').replace(/[\\/]+/g, '/').trim() || 'General';
      const origin = String(req.headers.origin || `${String(req.headers['x-forwarded-proto'] || 'https').split(',')[0]}://${req.headers['x-forwarded-host'] || req.headers.host}`);
      const upload_url = await createUploadSession(`Knowledge Base/${folder}`, String(file_name), String(mime || 'application/octet-stream'), Number(size), origin, { abm_kb: '1' });
      res.json({ upload_url });
    } catch (e: any) { res.status(502).json({ error: true, message: e.message }); }
  });
  app.post('/api/kb/documents/from-drive', async (req: Request, res: Response) => {
    try {
      const { drive_file_id, file_name, folder } = req.body || {};
      if (!drive_file_id) return res.status(400).json({ error: true, message: 'drive_file_id required' });
      const info = await fileInfo(String(drive_file_id));
      const buffer = await downloadFile(info.id);
      const doc = await ingestUpload(store, { file_name: String(file_name || info.name), buffer, folder, existing_drive: { drive_file_id: info.id, drive_url: info.webViewLink } });
      res.json({ documents: [doc] });
    } catch (e: any) { res.status(500).json({ error: true, message: e.message }); }
  });

  // Import files you put in Google Drive yourself. Default folder: Application Storage/Knowledge Base
  // (or any folder link). Subfolder names become Knowledge Base folders. Runs in small batches so each
  // request stays within the hosting time limit; the page calls it again until "done". Files already
  // imported and unchanged are skipped; changed files are re-indexed as a new version.
  const updateDoc = async (id: string, patch: Record<string, any>) => {
    const all = await store.getCollection<KbDocument>(DOCS);
    const i = all.findIndex(d => d.id === id); if (i === -1) return;
    all[i] = { ...all[i], ...patch } as any; await store.setCollection(DOCS, all);
  };
  const SUPPORTED = new Set(['pdf', 'pptx', 'docx', 'xlsx', 'xls', 'csv', 'txt', 'md']);
  const GOOGLE_NATIVE = new Set(['application/vnd.google-apps.presentation', 'application/vnd.google-apps.document', 'application/vnd.google-apps.spreadsheet']);
  app.post('/api/kb/import-drive', async (req: Request, res: Response) => {
    try {
      if (!driveConfigured()) return res.status(400).json({ error: true, message: 'Connect Google Drive in Settings → Integrations first.' });
      await loadDriveConnection(true);
      if (!driveCanReadAll()) return res.status(403).json({ error: true, message: 'Google Drive is connected with limited access (only files the app itself uploaded). Go to Settings → Integrations → Google Drive → Reconnect, and on the Google screen tick the box "See and download all your Google Drive files", then Continue.' });
      const link = String(req.body?.folder_link || '').trim();
      const rootId = link ? folderIdFromLink(link) : await folderFor('Knowledge Base');
      if (!rootId) return res.status(400).json({ error: true, message: 'That does not look like a Google Drive folder link.' });
      let files;
      console.log(`[KB import] folder ${link ? 'from link' : 'Application Storage/Knowledge Base'} id=${rootId}`);
      try { files = await listFolderTree(rootId); }
      catch (e: any) { console.error('[KB import] listing failed:', e.message); return res.status(403).json({ error: true, message: /403|404|insufficient/i.test(e.message) ? 'The app cannot read that folder. In Settings → Integrations click "Reconnect" on Google Drive and allow access, then try again.' : e.message }); }
      const ext = (n: string) => (n.split('.').pop() || '').toLowerCase();
      const usable = files.filter(f => GOOGLE_NATIVE.has(f.mimeType) || SUPPORTED.has(ext(f.name)));
      const unsupported = files.filter(f => !usable.includes(f)).map(f => `${f.path ? f.path + '/' : ''}${f.name}`);
      const docs = await store.getCollection<KbDocument>(DOCS);
      const byDrive = new Map(docs.filter((d: any) => d.drive_file_id).map((d: any) => [d.drive_file_id, d]));
      const todo = usable.filter(f => { const d: any = byDrive.get(f.id); return !d || d.drive_modified !== f.modifiedTime || d.status === 'failed'; });
      const started = Date.now(); const results: any[] = [];
      for (const f of todo) {
        if (results.length >= 4 || Date.now() - started > 150_000) break;
        try {
          const { buffer, file_name } = await downloadAny(f);
          const prev: any = byDrive.get(f.id);
          const doc: any = await ingestUpload(store, { file_name, buffer, folder: f.path || (link ? 'Google Drive' : 'General'), existing_drive: { drive_file_id: f.id, drive_url: f.webViewLink }, replace_doc_id: prev?.id });
          await updateDoc(doc.id, { drive_modified: f.modifiedTime });
          results.push({ file: file_name, folder: doc.folder, status: doc.status, error: doc.error || null });
        } catch (e: any) { results.push({ file: f.name, folder: f.path, status: 'failed', error: e.message }); }
      }
      const remaining = todo.length - results.length;
      console.log(`[KB import] found ${files.length}, supported ${usable.length}, processed ${results.length} (${results.filter(r => r.status !== 'indexed').map(r => r.file + ': ' + r.error).join('; ')}), remaining ${remaining}`);
      if (!files.length) return res.json({ done: true, found: 0, supported: 0, already_imported: 0, processed: [], remaining: 0, unsupported: [], unsupported_count: 0,
        message: link ? 'That folder is empty, or the app cannot see its files. Check the link, and that you clicked Reconnect on Google Drive in Settings → Integrations and allowed access to your Drive files.'
          : 'Application Storage › Knowledge Base in your Drive has no files. Paste the link of the Drive folder where you put your PPTs.' });
      res.json({ done: remaining <= 0, found: files.length, supported: usable.length, already_imported: usable.length - todo.length, processed: results, remaining, unsupported: unsupported.slice(0, 30), unsupported_count: unsupported.length });
    } catch (e: any) { console.error('[KB import] failed:', e.message); res.status(500).json({ error: true, message: e.message }); }
  });

  app.post('/api/kb/documents', async (req: Request, res: Response) => {
    try {
      const files = Array.isArray(req.body?.files) ? req.body.files : [req.body];
      const results = [];
      for (const f of files) {
        if (!f?.file_name || !f?.data_base64) { results.push({ file_name: f?.file_name, status: 'failed', error: 'file_name and data_base64 required' }); continue; }
        results.push(await ingestUpload(store, f));
      }
      res.json({ documents: results });
    } catch (e: any) { res.status(400).json({ error: e.message }); }
  });

  app.patch('/api/kb/documents/:id', async (req: Request, res: Response) => {
    const docs = await store.getCollection<KbDocument>(DOCS);
    const d = docs.find(x => x.id === req.params.id);
    if (!d) return res.status(404).json({ error: 'Document not found' });
    for (const k of ['title', 'folder', 'category', 'solution'] as const) if (req.body?.[k] !== undefined) (d as any)[k] = req.body[k];
    d.updated_at = now();
    await store.setCollection(DOCS, docs);
    res.json({ document: d });
  });

  app.delete('/api/kb/documents/:id', async (req: Request, res: Response) => {
    const docs = await store.getCollection<KbDocument>(DOCS);
    if (!docs.some(d => d.id === req.params.id)) return res.status(404).json({ error: 'Document not found' });
    await store.setCollection(DOCS, docs.filter(d => d.id !== req.params.id));
    await store.setCollection(CHUNKS, (await store.getCollection<KbChunk>(CHUNKS)).filter(c => c.doc_id !== req.params.id));
    res.json({ deleted: true });
  });

  app.get('/api/kb/search', async (req: Request, res: Response) => {
    const hits = await searchKnowledge(store, String(req.query.q || ''), { limit: Number(req.query.limit) || 8, solution: req.query.solution ? String(req.query.solution) : undefined });
    res.json({ query: req.query.q, hits });
  });

  // Content picker for the Email Designer: best Knowledge Base matches grouped by kind.
  // Links are only given for public mfilterit.com pages and official solution pages; uploaded files
  // (PPT/PDF) are private, so only their text is offered.
  app.get('/api/kb/email-content', async (req: Request, res: Response) => {
    const q = String(req.query.q || '').trim();
    const sol = req.query.solution ? String(req.query.solution) : '';
    const hits = q || sol ? await searchKnowledge(store, `${q} ${sol}`.trim(), { limit: 40 }) : [];
    const seen = new Set<string>(); const items: any[] = [];
    const kindOf = (t: string) => t === 'case-study' ? 'case_study' : t === 'product' ? 'product' : t === 'blog' ? 'blog'
      : ['pptx', 'ppt', 'pdf', 'docx', 'doc', 'xlsx', 'csv', 'txt', 'md'].includes(t) ? 'document' : 'page';
    for (const h of hits) {
      if (seen.has(h.doc_id)) continue; seen.add(h.doc_id);
      const clean = h.text.replace(/\s+/g, ' ').trim();
      items.push({ doc_id: h.doc_id, kind: kindOf(h.content_type), content_type: h.content_type, title: h.title, location: h.location,
        url: h.canonical_url || null, summary: clean.length > 320 ? clean.slice(0, clean.lastIndexOf(' ', 320)) + '…' : clean, score: h.score });
    }
    const solPages = deps.solutions.filter(s => !sol || s.product.toLowerCase() === sol.toLowerCase() || (q && s.product.toLowerCase().includes(q.toLowerCase())))
      .slice(0, 6).map(s => ({ kind: 'solution', title: s.product, url: s.url, summary: '', doc_id: null }));
    res.json({ query: q, solution: sol || null, items: [...solPages, ...items] });
  });

  // Website sync in batches: each request indexes the next pages and returns where to continue,
  // so it works on hosting that stops a request after it answers (Vercel). No page limit.
  let sitemapCache: { at: number; urls: string[] } | null = null;
  app.post('/api/kb/website/sync-batch', async (req: Request, res: Response) => {
    try {
      const offset = Math.max(0, Number(req.body?.offset) || 0);
      if (!sitemapCache || offset === 0 || Date.now() - sitemapCache.at > 30 * 60_000) sitemapCache = { at: Date.now(), urls: await sitemapUrls(String(req.body?.base || 'https://www.mfilterit.com')) };
      const urls = sitemapCache.urls;
      if (!urls.length) return res.status(502).json({ error: true, message: 'Could not read the mfilterit.com sitemap (sitemap.xml).' });
      const solutionByUrl = new Map(deps.solutions.map(s => [s.url.replace(/\/$/, ''), s.product]));
      const started = Date.now(); let i = offset; let indexed = 0; let unchanged = 0; const failed: any[] = [];
      while (i < urls.length && Date.now() - started < 100_000 && i - offset < 25) {
        try { (await indexWebPage(store, urls[i], solutionByUrl)) === 'indexed' ? indexed++ : unchanged++; }
        catch (e: any) { failed.push({ url: urls[i], error: e.message }); }
        i++;
      }
      console.log(`[KB website] ${offset}-${i} of ${urls.length}: indexed ${indexed}, unchanged ${unchanged}, failed ${failed.length}`);
      res.json({ total: urls.length, next_offset: i, done: i >= urls.length, indexed, unchanged, failed });
    } catch (e: any) { console.error('[KB website] failed:', e.message); res.status(500).json({ error: true, message: e.message }); }
  });

  app.post('/api/kb/website/sync', async (req: Request, res: Response) => {
    if (crawlState.running) return res.status(409).json({ error: 'A website sync is already running', crawl: crawlState });
    crawlState = { running: true, started_at: now(), last: crawlState.last };
    crawlWebsite(store, { max_pages: Number(req.body?.max_pages) || 150, solutions: deps.solutions })
      .then(r => { crawlState = { running: false, last: { ...r, finished_at: now(), ok: true } }; })
      .catch(e => { crawlState = { running: false, last: { ok: false, error: e.message, finished_at: now() } }; });
    res.status(202).json({ crawl: crawlState });
  });

  // Scheduled refresh (every 24h) — only if explicitly enabled.
  if (process.env.KB_WEBSITE_REFRESH === 'true') {
    setInterval(() => {
      if (crawlState.running) return;
      crawlState = { running: true, started_at: now(), last: crawlState.last };
      crawlWebsite(store, { solutions: deps.solutions })
        .then(r => { crawlState = { running: false, last: { ...r, finished_at: now(), ok: true } }; })
        .catch(e => { crawlState = { running: false, last: { ok: false, error: e.message, finished_at: now() } }; });
    }, 24 * 3600 * 1000);
  }
}

// ---- Links in emails -------------------------------------------------------------------
// Emails may only contain links that really exist: the official solution page and public
// mfilterit.com pages from the Knowledge Base (website sync). Uploaded files (PPT/PDF) live in a
// private Google Drive and are never linked to prospects. Any other URL the AI writes is removed.
const normUrl = (u: string) => u.trim().replace(/[).,;:!?'"\]]+$/, '').replace(/^http:/i, 'https:').replace(/^https:\/\/www\./i, 'https://').replace(/\/$/, '').toLowerCase();
export function allowedLinks(urls: (string | null | undefined)[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const u of urls) if (u && /^https?:\/\//i.test(u)) m.set(normUrl(u), u.trim());
  return m;
}
/** Replaces each URL with its exact approved form, or removes it if it is not approved. */
export function sanitizeLinks(text: string, allowed: Map<string, string>): string {
  if (!text) return text;
  return text.replace(/https?:\/\/[^\s<>"')\]]+/gi, (u) => {
    const trail = (u.match(/[.,;:!?]+$/) || [''])[0];
    const ok = allowed.get(normUrl(u));
    return ok ? ok + trail : trail;
  }).replace(/\(\s*\)/g, '').replace(/[ \t]{2,}/g, ' ');
}
