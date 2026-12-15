// Company discovery with Claude + live web search.
// Claude searches the web for real companies that fit the product, industries and region. Every company
// must come with a source page that Claude actually opened during this search; anything without a
// matching source, or without a real website domain, is dropped. Nothing is invented.
// Each company must also show its employee count with a page that states it (minimum set by the plan, 100+).
// Campaign company search runs on OpenAI (Responses API + web_search; its consulted pages are the sources),
// with Gemini + Google Search as the fallback. Claude is never used for company search.
// Env (server only): OPENAI_API_KEY, GEMINI_API_KEY. Optional: OPENAI_COMPANY_MODEL, GEMINI_COMPANY_MODEL.
import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { GoogleGenAI } from '@google/genai';

export const claudeConfigured = () => !!process.env.ANTHROPIC_API_KEY;
export const openAiCompaniesConfigured = () => !!process.env.OPENAI_API_KEY;
const MODEL = () => process.env.ANTHROPIC_COMPANY_MODEL || 'claude-sonnet-5-5';
const OPENAI_MODEL = () => process.env.OPENAI_COMPANY_MODEL || 'gpt-6.3-astra';
export const geminiCompaniesConfigured = () => !!process.env.GEMINI_API_KEY;
const GEMINI_MODEL = () => process.env.GEMINI_COMPANY_MODEL || process.env.GEMINI_MODEL || 'gemini-3.8-flash';

/** Which AI finds companies first: OpenAI when OPENAI_API_KEY is set, else Gemini, else none. Never Claude. */
export function companyProvider(): 'OpenAI' | 'Gemini' | null {
  return openAiCompaniesConfigured() ? 'OpenAI' : geminiCompaniesConfigured() ? 'Gemini' : null;
}
export const aiCompaniesConfigured = () => !!companyProvider();

export interface FoundCompany { name: string; domain: string; website: string; country: string | null; industry: string | null; reason: string | null; source_url: string; source_title: string | null; employees: number | null; employee_source_url: string | null; employee_source_title: string | null }

const cleanDomain = (v: any): string => {
  let s = String(v || '').trim().toLowerCase();
  if (!s) return '';
  try { if (/^https?:\/\//.test(s)) s = new URL(s).hostname; } catch { return ''; }
  s = s.replace(/^www\./, '').replace(/\/.*$/, '');
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s) ? s : '';
};
const normUrl = (u: any) => { try { const x = new URL(String(u)); return (x.hostname.replace(/^www\./, '') + x.pathname.replace(/\/+$/, '')).toLowerCase(); } catch { return ''; } };

/** Keeps only companies with a real domain and a source page that came back from the web search. Pure (tested). */
/** "1,200", "1200+", "1k", "500-1000", "about 2,000 employees" → lowest number stated. */
export function employeeNumber(v: any): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return Math.round(v);
  const s = String(v || '').toLowerCase().replace(/,/g, ''); const m = s.match(/(\d+(?:\.\d+)?)\s*(k|thousand)?/);
  if (!m) return null; const n = Number(m[1]) * (m[2] ? 1000 : 1); return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}
export function filterCompanies(raw: any[], sources: { url: string; title?: string | null }[], opts: { exclude?: string[]; max?: number; minEmployees?: number } = {}) {
  const src = new Map(sources.map(s => [normUrl(s.url), s]));
  const skip = new Set((opts.exclude || []).map(cleanDomain).filter(Boolean));
  const out: FoundCompany[] = []; const dropped: { name: string; why: string }[] = []; const seen = new Set<string>();
  for (const c of Array.isArray(raw) ? raw : []) {
    const name = String(c?.name || '').trim(); const domain = cleanDomain(c?.domain || c?.website);
    if (!name) continue;
    if (!domain) { dropped.push({ name, why: 'no website' }); continue; }
    if (seen.has(domain) || skip.has(domain)) { dropped.push({ name, why: 'already in the list' }); continue; }
    const s = src.get(normUrl(c?.source_url));
    if (!s) { dropped.push({ name, why: 'source page not found in the search results' }); continue; }
    const employees = employeeNumber(c?.employees);
    const es = c?.employee_source_url ? src.get(normUrl(c.employee_source_url)) : null;
    if (opts.minEmployees) {
      if (employees == null || !es) { dropped.push({ name, why: 'no page in the search results shows its employee count' }); continue; }
      if (employees < opts.minEmployees) { dropped.push({ name, why: `fewer than ${opts.minEmployees} employees (${employees})` }); continue; }
    }
    seen.add(domain);
    out.push({ name, domain, website: `https://${domain}`, country: c?.country ? String(c.country) : null, industry: c?.industry ? String(c.industry) : null,
      reason: c?.reason ? String(c.reason).slice(0, 300) : null, source_url: s.url, source_title: s.title || null,
      employees: es ? employees : null, employee_source_url: es ? es.url : null, employee_source_title: es ? es.title || null : null });
    if (opts.max && out.length >= opts.max) break;
  }
  return { companies: out, dropped };
}

/** Pulls the JSON array out of Claude's reply (it may wrap it in a code fence). */
export function parseCompanyJson(text: string): any[] {
  const t = String(text || ''); const m = t.match(/```(?:json)?\s*([\s\S]*?)```/); const body = m ? m[1] : t;
  const a = body.indexOf('['), b = body.lastIndexOf(']'); if (a === -1 || b <= a) return [];
  try { const v = JSON.parse(body.slice(a, b + 1)); return Array.isArray(v) ? v : []; } catch { return []; }
}

/** Extra research rules from the campaign prompt: business models, other company filters, and the marketer's own words. */
type Research = { businessModels?: string[]; criteria?: string[]; brief?: string };
type CompanyQuery = { products: string[]; industries: string[]; geographies: string[]; count: number; exclude: string[]; about?: string; minEmployees?: number; angle?: string } & Research;
const companyPrompt = (q: CompanyQuery, count: number) => `Find ${count} real companies that are a good fit to buy this product from mFilterIt.

Product(s): ${q.products.join(', ') || 'not set'}
${q.about ? `What the product does: ${q.about}\n` : ''}Industries: ${q.industries.join(', ') || 'any'}
Region: ${q.geographies.join(', ') || 'any'}
${q.businessModels?.length ? `Business models: ${q.businessModels.join(', ')}\n` : ''}${q.criteria?.length ? `The companies must also match ALL of these: ${q.criteria.join('; ')}\n` : ''}${q.brief ? `The marketer's research request (follow what it asks about the companies): "${q.brief.slice(0, 800)}"\n` : ''}${q.minEmployees ? `Company size: only companies with ${q.minEmployees} or more employees.\n` : ''}${q.angle ? `Focus on: ${q.angle}\n` : ''}${q.exclude.length ? `Leave out these websites (already in the list): ${q.exclude.slice(-300).join(', ')}\n` : ''}
Rules:
- Use web search. Only list companies you found on a page in your search results.
- Each company must operate in the region and industry above${q.criteria?.length ? ' and match every rule above' : ''}.
- "domain" is the company's own website domain (like example.com). Do not guess it.
- "source_url" must be the exact URL of the search result page where you found the company.
${q.minEmployees ? `- "employees" is the employee count stated on a page you found (LinkedIn company page, official website, Crunchbase, a news article). "employee_source_url" is that page's exact URL. If no page states it, leave the company out.\n` : ''}- If you find fewer than ${count}, return fewer. Never make up a company or a number.

Reply with only a JSON array, no other text:
[{"name":"","domain":"","country":"","industry":"","reason":"one short line on why it fits","source_url":"",${q.minEmployees ? '"employees":0,"employee_source_url":"",' : ''}}]`.replace(',}]', '}]');

export async function findCompaniesWithClaude(q: { products: string[]; industries: string[]; geographies: string[]; count: number; exclude: string[]; about?: string; minEmployees?: number; angle?: string }) {
  if (!claudeConfigured()) throw Object.assign(new Error('Claude is not connected (ANTHROPIC_API_KEY is not set on the server).'), { code: 503 });
  const client = new Anthropic();
  const count = Math.max(1, Math.min(50, q.count));
  const prompt = companyPrompt(q, count);

  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: prompt }];
  const sources: { url: string; title: string | null }[] = []; let text = ''; let searches = 0;
  for (let turn = 0; turn < 4; turn++) {
    const r = await client.beta.messages.create({
      model: MODEL(), max_tokens: 16000, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      output_config: { effort: process.env.ANTHROPIC_COMPANY_EFFORT || 'low' },
      tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 10 }],
      messages,
    } as any);
    for (const b of r.content as any[]) {
      if (b.type === 'web_search_tool_result') {
        searches++;
        if (Array.isArray(b.content)) for (const x of b.content) if (x?.url) sources.push({ url: x.url, title: x.title || null });
      } else if (b.type === 'text') {
        text += b.text;
        for (const c of b.citations || []) if (c?.url) sources.push({ url: c.url, title: c.title || null });
      }
    }
    if (r.stop_reason === 'refusal') throw Object.assign(new Error('Claude declined this search. Try different industries or products.'), { code: 422 });
    if (r.stop_reason !== 'pause_turn') break;
    messages.push({ role: 'assistant', content: r.content as any });   // long search: let Claude continue
  }
  const raw = parseCompanyJson(text);
  const { companies, dropped } = filterCompanies(raw, sources, { exclude: q.exclude, max: count, minEmployees: q.minEmployees });
  return { companies, dropped, searches, model: MODEL(), provider: 'Claude' };
}

/** Same search on OpenAI: Responses API with web_search. Sources = every page the search consulted plus cited pages. */
export async function findCompaniesWithOpenAI(q: CompanyQuery) {
  if (!openAiCompaniesConfigured()) throw Object.assign(new Error('OpenAI is not connected (OPENAI_API_KEY is not set on the server).'), { code: 503 });
  // One try, at most 150 s (was 300 s with 2 silent retries, so a stuck search could hold the step ~15 min).
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: Number(process.env.OPENAI_COMPANY_TIMEOUT_MS) || 58_000, maxRetries: 0 });
  const count = Math.max(1, Math.min(50, q.count));
  let r: any;
  try {
    r = await client.responses.create({
      model: OPENAI_MODEL(),
      tools: [{ type: 'web_search' } as any],
      include: ['web_search_call.action.sources'] as any,
      reasoning: { effort: (process.env.OPENAI_COMPANY_EFFORT || 'low') as any },
      max_output_tokens: 16000,
      input: companyPrompt(q, count),
    } as any);
  } catch (e: any) {
    throw Object.assign(new Error(`OpenAI company search failed: ${String(e?.message || e).replace(/\s+/g, ' ').slice(0, 300)}`), { code: e?.status === 401 ? 503 : 502 });
  }
  const { sources, searches } = openAiSources(r);
  const raw = parseCompanyJson(String(r?.output_text || ''));
  const { companies, dropped } = filterCompanies(raw, sources, { exclude: q.exclude, max: count, minEmployees: q.minEmployees });
  return { companies, dropped, searches, model: String(r?.model || OPENAI_MODEL()), provider: 'OpenAI' };
}

/** Pages from an OpenAI Responses result: web_search_call sources and url_citation annotations. Pure (tested). */
export function openAiSources(r: any) {
  const sources: { url: string; title: string | null }[] = []; let searches = 0;
  for (const o of r?.output || []) {
    if (o?.type === 'web_search_call') {
      searches++;
      for (const x of o?.action?.sources || []) if (x?.url) sources.push({ url: x.url, title: x.title || null });
    } else if (o?.type === 'message') {
      for (const c of o.content || []) for (const a of c?.annotations || []) if (a?.type === 'url_citation' && a.url) sources.push({ url: a.url, title: a.title || null });
    }
  }
  return { sources, searches };
}

/** Same search on Gemini with Google Search. Gemini's grounding links are redirect URLs, so a company's page counts
 *  when its website (domain) is one of the sites Google Search returned for this answer. */
export async function findCompaniesWithGemini(q: CompanyQuery) {
  if (!geminiCompaniesConfigured()) throw Object.assign(new Error('Gemini is not connected (GEMINI_API_KEY is not set on the server).'), { code: 503 });
  const client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const count = Math.max(1, Math.min(50, q.count));
  let r: any;
  try {
    // Gemini had no time limit here: a slow Google Search answer held the whole step. Stop after 120 s.
    const ms = Number(process.env.GEMINI_COMPANY_TIMEOUT_MS) || 58_000; const ac = new AbortController(); let t: any;
    r = await Promise.race([
      (async () => {
        const th = String(process.env.GEMINI_THINKING || 'low'); const base: any = { tools: [{ googleSearch: {} }], abortSignal: ac.signal };
        if (th === 'off') return client.models.generateContent({ model: GEMINI_MODEL(), contents: companyPrompt(q, count), config: base } as any);
        // Low thinking = faster; retry without it if the model does not accept the setting.
        try { return await client.models.generateContent({ model: GEMINI_MODEL(), contents: companyPrompt(q, count), config: { ...base, thinkingConfig: { thinkingLevel: th } } } as any); }
        catch (e: any) { if (!/thinking/i.test(String(e?.message || ''))) throw e; return client.models.generateContent({ model: GEMINI_MODEL(), contents: companyPrompt(q, count), config: base } as any); }
      })(),
      new Promise((_, rej) => { t = setTimeout(() => { ac.abort(); rej(new Error(`timed out after ${Math.round(ms / 1000)} s`)); }, ms); }),
    ]).finally(() => clearTimeout(t));
  } catch (e: any) {
    throw Object.assign(new Error(`Gemini company search failed: ${String(e?.message || e).replace(/\s+/g, ' ').slice(0, 300)}`), { code: 502 });
  }
  const cand = r?.candidates?.[0];
  const raw = parseCompanyJson(String(r?.text || ''));
  const sources = geminiSources(cand?.groundingMetadata, raw);
  const searches = Math.max(1, (cand?.groundingMetadata?.webSearchQueries || []).length);
  const { companies, dropped } = filterCompanies(raw, sources, { exclude: q.exclude, max: count, minEmployees: q.minEmployees });
  return { companies, dropped, searches, model: GEMINI_MODEL(), provider: 'Gemini' };
}

const hostOf = (u: any) => { try { return new URL(String(u)).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } };
/** Pages Gemini's Google Search returned: the sites (domains) of its grounding chunks; a page the model names counts
 *  only when its site is one of them. Pure (tested). */
export function geminiSources(meta: any, raw: any[]) {
  const sites = new Set<string>(); const titles = new Map<string, string | null>();
  for (const ch of meta?.groundingChunks || []) {
    const w = ch?.web || {}; const uriHost = hostOf(w.uri);
    const site = String(w.domain || (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(String(w.title || '')) ? w.title : '') || (uriHost && !/vertexaisearch|googleapis|google\.com$/.test(uriHost) ? uriHost : '')).replace(/^www\./, '').toLowerCase();
    if (site) { sites.add(site); titles.set(site, w.title || null); }
  }
  const out: { url: string; title: string | null }[] = [];
  for (const c of Array.isArray(raw) ? raw : []) for (const u of [c?.source_url, c?.employee_source_url]) {
    const h = hostOf(u); if (h && sites.has(h)) out.push({ url: String(u), title: titles.get(h) || null });
  }
  return out;
}

/** One company search: OpenAI first, Gemini if OpenAI is not set or fails. Never Claude. */
export async function findCompaniesWithAi(q: CompanyQuery) {
  const errs: string[] = [];
  if (openAiCompaniesConfigured()) {
    try { return await findCompaniesWithOpenAI(q); } catch (e: any) { errs.push(String(e?.message || e)); if (!geminiCompaniesConfigured()) throw e; }
  }
  if (geminiCompaniesConfigured()) {
    try { return await findCompaniesWithGemini(q); }
    catch (e: any) { throw Object.assign(new Error([...errs, String(e?.message || e)].join(' | Then: ')), { code: e?.code || 502 }); }
  }
  throw Object.assign(new Error('No AI is connected for company search. Add an OpenAI or Gemini key in Settings → Integrations → All tools.'), { code: 503 });
}

type FindQuery = { products: string[]; industries: string[]; geographies: string[]; exclude: string[]; about?: string; minEmployees?: number } & Research;
type FindFn = (q: FindQuery & { count: number; angle?: string }) => Promise<{ companies: FoundCompany[]; dropped: any[]; searches: number; model: string; provider?: string }>;
/** Most companies one campaign can ask for. */
export const MAX_COMPANY_TARGET = 2000;
const BASE_ANGLES = ['the best-known and largest companies', 'established mid-sized companies', 'fast-growing or recently expanded companies', 'companies that advertise heavily online or run large apps or e-commerce sites', 'regional leaders and well-funded challengers', 'listed or large private companies in these industries',
  'companies not yet listed that hire or expand in this region', 'subsidiaries of international groups operating in this region', 'companies recently in business news', 'companies with large digital marketing budgets',
  'family-owned or group companies', 'companies headquartered outside the capital or main city', 'companies that raised funding in the last 3 years', 'companies with many branches, stores or outlets', 'companies in industry association member lists', 'companies on rankings and "top companies" lists'];
/** Search angles: the base angles, then each one narrowed to one industry and one country, so a big list keeps finding new
 *  companies. `offset` turns the list so the next call starts with angles not used yet. Pure (tested). */
export function searchAngles(q: Pick<FindQuery, 'industries' | 'geographies'>, offset = 0) {
  const out = [...BASE_ANGLES];
  const inds = q.industries.length ? q.industries : [''], geos = q.geographies.length ? q.geographies : [''];
  if (inds.length > 1 || geos.length > 1) for (const g of geos) for (const i of inds) for (const a of BASE_ANGLES) out.push(`${a}${i ? `, only in ${i}` : ''}${g ? `, only in ${g}` : ''}`);
  const k = ((offset % out.length) + out.length) % out.length;
  return [...out.slice(k), ...out.slice(0, k)];
}
/**
 * Keeps searching until `target` companies qualify (real website, source page, employee count >= minimum
 * shown on a page from the search), or the time runs out, or a wave finds nothing new. Searches run in waves of
 * ABM_AI_CONCURRENCY (default 8, 6 to 16) at once, each from a different angle, asking for more than needed
 * because some are dropped. Later waves leave out what was already found. Honest about shortfalls.
 */
export async function findManyCompanies(q: FindQuery & { target: number; timeBudgetMs?: number }, find: FindFn = findCompaniesWithAi) {
  // Time limit for one call (default 60 s, COMPANY_SEARCH_BUDGET_MS). Whatever verified companies came back by then
  // are returned; searches still running are left behind. The app calls again for the rest. Source rules are unchanged.
  const target = Math.max(1, Math.min(MAX_COMPANY_TARGET, Math.round(q.target) || 1));
  const started = Date.now(); const budget = q.timeBudgetMs ?? (Number(process.env.COMPANY_SEARCH_BUDGET_MS) || 60_000);
  const left = () => budget - (Date.now() - started);
  const found = new Map<string, FoundCompany>(); const dropped: any[] = []; let searches = 0, rounds = 0; let model = companyProvider() === 'OpenAI' ? OPENAI_MODEL() : GEMINI_MODEL(); let provider = companyProvider() || 'AI';
  const add = (r: Awaited<ReturnType<FindFn>>) => { searches += r.searches; model = r.model || model; provider = r.provider || provider; dropped.push(...r.dropped); for (const c of r.companies) if (!found.has(c.domain) && !q.exclude.includes(c.domain)) found.set(c.domain, c); };
  const errors: string[] = []; let timedOut = 0;
  // Each search adds its companies the moment it answers; a search still running at the deadline is dropped.
  const run = (qq: Parameters<FindFn>[0]) => new Promise<void>((resolve) => {
    const t = setTimeout(() => { timedOut++; resolve(); }, Math.max(0, left()));
    find(qq).then(r => { if (left() >= 0) add(r); }, e => errors.push(String(e?.message || e))).finally(() => { clearTimeout(t); resolve(); });
  });
  const width = Math.max(6, Math.min(16, Number(process.env.ABM_AI_CONCURRENCY) || 8));
  const angles = searchAngles(q, q.exclude.length);
  let stale = 0, next = 0;
  // The first wave always runs; later waves only when there is still time for a search to finish (25 s+).
  while (found.size < target && stale < 1 && rounds < 400 && (rounds === 0 || left() > 25_000)) {
    const need = target - found.size; const before = found.size;
    // Ask for ~1.8x what is still needed (some are dropped for missing pages), 8 to 25 per search.
    const per = Math.min(25, Math.max(8, Math.ceil(need * 1.8 / width)));
    const n = rounds === 0 ? width : Math.min(width, Math.max(2, Math.ceil(need * 1.8 / per)));
    const exclude = [...q.exclude, ...found.keys()];
    await Promise.all(Array.from({ length: n }, () => run({ ...q, count: per, angle: angles[next++ % angles.length], exclude })));
    rounds += n; stale = found.size > before ? 0 : stale + 1;
  }
  if (!found.size && errors.length) throw Object.assign(new Error(errors[0]), { code: 502 });
  if (!found.size && timedOut) throw Object.assign(new Error(`No company search finished within ${Math.round(budget / 1000)} s. Try again, or raise COMPANY_SEARCH_BUDGET_MS.`), { code: 504 });
  return { companies: [...found.values()].slice(0, target), dropped, searches, rounds, model, provider, target, short: found.size < target, timed_out_searches: timedOut };
}
