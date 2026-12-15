// Facts for cold emails, kept in MySQL and replaceable by upload:
//   - email_data_points: product numbers from the mFilterIt website ("Data point" + "Product mapping").
//   - live_clients: live client companies (company + product + country; no deal amounts or owner emails).
// Also: the per-job-title brief, the human-writing rules, the paragraph formatter and the email checks
// used by the email writer in server.ts.
import crypto from 'crypto';
import type { Express, Request, Response } from 'express';

type Store = { getCollection<T = any>(c: string): Promise<T[]>; setCollection<T = any>(c: string, items: T[]): Promise<void> };
export const DATA_POINTS = 'email_data_points';
export const LIVE_CLIENTS = 'live_clients';
const META = 'email_lists_meta';

export interface DataPoint { id: string; text: string; number: string; products: string }
export interface LiveClient { id: string; company: string; product: string; country: string; contact_name: string | null; is_bank: boolean; is_bfsi: boolean }

const hid = (s: string) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);
const clean = (v: any) => String(v ?? '').replace(/\s+/g, ' ').trim();

// ---------- products ----------
// App product name -> how it is written in the data-point sheet ("Product mapping"), in the text, and in the live list.
const PRODUCTS: { name: RegExp; points: RegExp; text?: RegExp; clients: RegExp; fallback?: RegExp }[] = [
  { name: /full.?funnel/i, points: /full-?funnel/i, clients: /full.?funnel|click integrity/i },
  { name: /branding campaign|branding validation/i, points: /branding campaign ad traffic/i, clients: /fraud detection.?_?\s*branding|web fraud_branding|youtube relevancy|ad monitoring/i },
  { name: /web traffic validation/i, points: /web traffic validation/i, clients: /web fraud detection\s*\(\s*(ppc|google)|click integrity|lead scoring/i },
  { name: /meta ad/i, points: /(?!)/, text: /\bmeta\b/i, fallback: /web traffic validation/i, clients: /web fraud detection\s*\(\s*(ppc|google)/i },
  { name: /google ad|google search/i, points: /(?!)/, text: /google search/i, fallback: /web traffic validation/i, clients: /web fraud detection\s*\(\s*(ppc|google)/i },
  { name: /performance max|pmax/i, points: /(?!)/, text: /google search|performance max|pmax/i, fallback: /web traffic validation/i, clients: /web fraud detection\s*\(\s*(ppc|google)/i },
  { name: /mobile ad fraud|app fraud/i, points: /app fraud/i, clients: /app fraud|incent|retargeting|fingerprint/i },
  { name: /affiliate/i, points: /affiliate/i, clients: /affiliate|brand bidding/i },
  { name: /carrier billing|dcb/i, points: /carrier billing/i, clients: /dcb/i },
  { name: /brand safety/i, points: /brand safety/i, clients: /brand safety|youtube/i },
  { name: /digital commerce intelligence|ecommerce intelligence/i, points: /^ecommerce intelligence|; ?ecommerce intelligence/i, clients: /ecommerce intelligence|mscanit/i },
  { name: /ecommerce ad management/i, points: /agentic ai marketing for ecommerce/i, clients: /ecommerce mpulse/i },
  { name: /mpulse/i, points: /agentic ai marketing for branding/i, clients: /mpulse/i },
  { name: /^brand protection|digital brand protection/i, points: /digital brand protection/i, clients: /brand infringement|brand shield|takedown/i },
  { name: /counterfeit/i, points: /counterfeit/i, clients: /counterfeit|brand infringement/i },
  { name: /scam/i, points: /scam/i, clients: /scam/i },
  { name: /merchant onboarding/i, points: /merchant onboarding/i, clients: /merchant onboard/i },
  { name: /mule|transaction laundering/i, points: /mule account/i, clients: /transaction laundering|mule/i },
];
const productRule = (product: string) => PRODUCTS.find(p => p.name.test(String(product || '')));

/** The number part of a data point ("43% — Install-stage fraud ..." -> "43%"). */
export function numberOf(text: string): string {
  const t = clean(text); const i = t.search(/\s[—–-]\s/);
  if (i > 0 && /\d/.test(t.slice(0, i))) return t.slice(0, i).trim();
  const m = t.match(/[₹$€£]?\s?\d[\d,.]*\s?(%|×|x\b|cr\b|lakh|m\+?|b\+?|k\+?|\+)?/i); return m ? m[0].trim() : '';
}

/** Data points for one product. Rotates by `seed` so emails to different people use different numbers. */
export function pointsFor(product: string, all: DataPoint[], seed = '', n = 3): DataPoint[] {
  const r = productRule(product); if (!r) return [];
  let hit = all.filter(p => r.points.test(p.products) || (r.text && r.text.test(p.text)));
  if (!hit.length && r.fallback) hit = all.filter(p => r.fallback!.test(p.products));
  // Rows where this product is listed first are the product's own numbers: those come first (rotated per person), then the shared ones.
  const own = hit.filter(p => r.points.test(p.products.split(';')[0]) || (r.text && r.text.test(p.text)));
  const shared = hit.filter(p => !own.includes(p));
  const rot = (xs: DataPoint[]) => { if (!xs.length) return xs; const st = seed ? parseInt(hid(seed).slice(0, 6), 16) % xs.length : 0; return [...xs.slice(st), ...xs.slice(0, st)]; };
  return [...rot(own), ...rot(shared)].slice(0, n);
}

// ---------- banks / BFSI ----------
const BANK = /\bbank(s|ing)?\b|\bbanco\b|\bbancorp\b/i;
const BFSI = /\b(nbfc|financ\w*|finserv|fintech|insurance|insurer|assurance|lending|loans?|payments?|paytm|payu|pine ?labs|npci|wallet|upi|securities|broking|brokerage|wealth|asset management|mutual funds?|credit cards?|bfsi|microfinance)\b/i;
export const isBankName = (s: string) => BANK.test(String(s || ''));
export const isBfsiName = (s: string) => BANK.test(String(s || '')) || BFSI.test(String(s || ''));

/** Is the prospect's company a bank (or other BFSI)? Uses the company name and industry; the About text only when no industry is known. */
export function prospectSector(p: { company?: string | null; industry?: string | null; about?: string | null }): 'bank' | 'bfsi' | null {
  const named = `${p.company || ''} ${p.industry || ''}`;
  if (BANK.test(named)) return 'bank';
  if (/banking/i.test(String(p.industry || ''))) return 'bank';
  if (BFSI.test(named)) return 'bfsi';
  if (!p.industry && p.about) { const a = String(p.about).slice(0, 400); if (/\b(is|are) (a|an|one of)[^.]{0,60}\bbank\b/i.test(a)) return 'bank'; }
  return null;
}

const coreName = (s: string) => String(s || '').toLowerCase().replace(/\b(bank|ltd|limited|pvt|private|inc|llc|india|group|the|co|corp|corporation)\b|[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
/** Client product as the app names it ("WEB Fraud Detection( PPC, Google, Facebook)" -> "Web Traffic Validation"). */
export function clientProductLabel(raw: string, products: string[] = []): string {
  const r = PRODUCTS.find(p => p.clients.test(raw));
  if (r) { const hit = products.find(n => r.name.test(n)); if (hit) return hit; }
  return clean(raw).replace(/\s*\(\s*/g, ' (').replace(/_/g, ' ');
}

/** One live client to name in paragraph 2: a bank for a bank, same product first. Never the prospect's own company. */
export function pickClient(prospect: { company?: string | null; sector: 'bank' | 'bfsi' | null }, product: string, clients: LiveClient[], seed = ''): LiveClient | null {
  if (!prospect.sector) return null;
  const own = coreName(prospect.company || ''); const r = productRule(product);
  const ok = clients.filter(c => c.company && (!own || (coreName(c.company) !== own && !coreName(c.company).startsWith(own + ' ') && !own.startsWith(coreName(c.company) + ' '))));
  const same = (c: LiveClient) => !!r && r.clients.test(c.product);
  const tiers = prospect.sector === 'bank'
    ? [ok.filter(c => c.is_bank && same(c)), ok.filter(c => c.is_bank), ok.filter(c => c.is_bfsi && same(c))]
    : [ok.filter(c => c.is_bfsi && same(c)), ok.filter(c => c.is_bank), ok.filter(c => c.is_bfsi)];
  const tier = tiers.find(t => t.length); if (!tier) return null;
  const uniq = Array.from(new Map(tier.map(c => [c.company.toLowerCase(), c])).values());
  return uniq[seed ? parseInt(hid(seed + 'c').slice(0, 6), 16) % uniq.length : 0];
}

// ---------- job titles ----------
export interface TitleBrief { key: string; label: string; cares: string; angle: string; ask: string }
const BRIEFS: [RegExp, TitleBrief][] = [
  [/\b(chief risk|cro|head of risk|risk officer|fraud|aml|anti-money|compliance|vigilance)\b/i, { key: 'risk', label: 'Risk / Fraud / Compliance head', cares: 'fraud losses, mule accounts, regulator questions, audit trail', angle: 'what gets caught and how fast, in risk terms', ask: 'a short call to walk through the checks' }],
  [/\b(ciso|cso|information security|cyber|security)\b/i, { key: 'security', label: 'CISO / Security head', cares: 'threat coverage, impersonation, takedown speed', angle: 'coverage and response time, stated plainly', ask: 'a technical session' }],
  [/\b(cfo|chief financial|finance director|head of finance|vp finance|controller|treasurer)\b/i, { key: 'cfo', label: 'CFO / Finance head', cares: 'money spent on fake traffic or fraud, recoverable spend, proof for audits', angle: 'money lost and money recovered', ask: 'a 15-minute call on the numbers' }],
  [/\b(cmo|chief marketing|marketing|brand manager|head of brand|brand head|media)\b/i, { key: 'cmo', label: 'CMO / Marketing head', cares: 'media budget quality, real reach, brand reputation, campaign results', angle: 'how much of their media spend reaches real people', ask: 'a quick look at one live campaign' }],
  [/\b(growth|performance|acquisition|user acquisition|affiliate|paid media|sem|ppc)\b/i, { key: 'growth', label: 'Growth / Performance head', cares: 'CPA, install and lead quality, invalid clicks, scaling paid channels', angle: 'cost per real user or lead', ask: 'a quick review of one channel' }],
  [/\b(e-?commerce|marketplace|digital commerce|quick commerce|category|d2c)\b/i, { key: 'ecommerce', label: 'Ecommerce head', cares: 'availability on marketplaces, listings, retail media results', angle: 'what shoppers see on each platform', ask: 'a short digital shelf review' }],
  [/\b(cdo|chief digital|digital|head of online)\b/i, { key: 'digital', label: 'Digital head', cares: 'digital channels working as planned, clean traffic, customer trust online', angle: 'quality of their digital channels', ask: 'a short call' }],
  [/\b(cto|cio|chief technology|chief information|technology|engineering|it head|head of it|architect)\b/i, { key: 'tech', label: 'CTO / Technology head', cares: 'integration effort, data access, no extra load on their team', angle: 'how it plugs in and what data it needs', ask: 'a technical walkthrough' }],
  [/\b(payments?|merchant|acquiring|cards?)\b/i, { key: 'payments', label: 'Payments / Merchant head', cares: 'risky merchants, transaction laundering, onboarding speed', angle: 'merchant risk caught before it costs them', ask: 'a short call' }],
  [/\b(coo|chief operating|operations)\b/i, { key: 'coo', label: 'COO / Operations head', cares: 'losses from fraud, manual checks, process speed', angle: 'work taken off their team and losses avoided', ask: 'a 15-minute call' }],
  [/\b(product|cpo)\b/i, { key: 'product', label: 'Product head', cares: 'real users, clean funnels, trust in the product', angle: 'quality of users coming in', ask: 'a short call' }],
  [/\b(ceo|chief executive|founder|co-founder|managing director|\bmd\b|president|chairman|owner|director|general manager|country manager|business head)\b/i, { key: 'ceo', label: 'CEO / Founder / MD', cares: 'growth, revenue at risk, brand reputation, money lost to fraud', angle: 'one business outcome, said in one line', ask: 'a 15-minute call' }],
];
export function titleBrief(title: string, headline = ''): TitleBrief {
  const t = String(title || ''); const h = String(headline || '');
  for (const [re, b] of BRIEFS) if (re.test(t)) return b;
  for (const [re, b] of BRIEFS) if (re.test(h)) return b;
  return { key: 'other', label: 'Decision maker', cares: 'the part of the product closest to their stated title', angle: 'one clear benefit for their role', ask: 'a short call' };
}

// ---------- writing ----------
/** Distilled from the humanizer (github.com/blader/humanizer) and cold-email (github.com/borghei/Claude-Skills) skills. */
export const HUMAN_WRITING_RULES = `WRITE LIKE A PERSON (not an AI, not a marketer)
- One peer writing to another. Would a smart colleague send this to someone at another company? If not, rewrite.
- Lead with their world (their role, headline, company), not with mFilterIt. Do not open with "I" or "We", and do not start more than one sentence with "We".
- Every sentence must add a fact the reader did not have. Cut anything that only adds weight.
- State points directly. No "not X but Y" or "it's not just X, it's Y". No one-line dramatic closers, no sayings that sound deep, no run-ups like "Here's the thing" or "The truth is".
- No forced lists of three, no stacked qualifiers ("may potentially"), no inflated importance ("pivotal", "game-changing"), no vague authority ("experts say").
- No sales language or hype. No em dashes or en dashes. No bold, emojis, arrows or exclamation marks. Straight quotes only.
- Plain verbs: is, are, has. Avoid: delve, leverage, seamless, robust, landscape, elevate, unlock, empower, game-changer, cutting-edge, navigate, tapestry, pivotal, crucial, realm, harness, streamline, holistic, synergy, transformative, ever-evolving, fast-paced, "I hope this email finds you well", "just checking in", "circling back".
- Never explain their own job to them. Personal details must connect to the reason for writing.
- One ask only, as a short question. No placeholders like [Name] or {{first_name}}.`;

export interface EmailBriefInput {
  full_name: string; first_name: string; title?: string | null; headline?: string | null; company?: string | null; industry?: string | null; about?: string | null;
  product: string; points: DataPoint[]; client: LiveClient | null; clientProduct?: string; sector: 'bank' | 'bfsi' | null; style_note?: string | null;
  multi?: boolean;   // the AI picks the product: numbers and client are listed under each solution
}
/** The prompt section that fixes the email's structure for this person. */
export function structureBlock(x: EmailBriefInput): string {
  const b = titleBrief(x.title || '', x.headline || '');
  const nums = x.points.map((p, i) => `  N${i + 1}: ${p.text}`).join('\n');
  const who = x.client ? (x.client.contact_name ? `${x.client.contact_name} at ${x.client.company}` : x.client.company) : '';
  return `WRITE FOR THIS JOB TITLE: ${x.title || 'unknown'} -> ${b.label}
They usually care about: ${b.cares}. Usual angle: ${b.angle} (fit it to the product). Ask for: ${b.ask}.
Use their LinkedIn headline and the company About to make the first line about them. A CEO email and a CMO email to the same company must read differently.

EMAIL STRUCTURE (body field)
- Line 1: "Hi ${x.first_name}," on its own line.
- Paragraph 1 (max 2 short sentences, under 35 words): about their role or company, and ONE number ${x.multi ? 'listed under the solution you pick (see the solutions list), copied exactly as written' : `from the list below for ${x.product}, copied exactly as written`}. Say plainly what the number is.
${x.multi ? '' : nums ? `${nums}\n` : '  (no number available for this product: use a plain fact instead and do not invent one)\n'}- Paragraph 2 (max 2 short sentences): ${x.multi ? (x.sector ? 'name the "client to name" listed under the solution you pick, as a live mFilterIt client (company name only, nothing else about them).' : `how the solution helps a ${b.label} at ${x.company || 'their company'}. Do not name any client.`) : x.client ? `name ${who} as a live mFilterIt client (they use mFilterIt for ${x.clientProduct || x.client.product}). Only the name${x.client.contact_name ? ' and company' : ''}, nothing else about them, no numbers about them.` : `how ${x.product} helps a ${b.label} at ${x.company || 'their company'}. Do not name any client.`}
- Paragraph 3 (one sentence): the single ask, as a question.
- Then "Team mFilterIt" on its own line.
- 60 to 110 words in total. Each paragraph is at most 2 sentences, so it fits on about two lines.
- No URLs in the body. The one solution link and the button are added by the layout.${x.style_note ? `\n\nCAMPAIGN INSTRUCTIONS FROM THE MARKETER (follow them): ${x.style_note}` : ''}`;
}

/** First name for the greeting: honorifics and initials skipped, case fixed. */
export function greetingName(fullName: string): string {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean)
    .filter(w => !/^(mr|mrs|ms|miss|dr|prof|er|ca|cs|sir|shri|smt)\.?$/i.test(w));
  let first = parts.find(w => w.replace(/[^A-Za-zÀ-ɏ]/g, '').length > 1) || parts[0] || '';
  first = first.replace(/[^A-Za-zÀ-ɏ'-]/g, '');
  if (!first) return 'there';
  if (first === first.toLowerCase() || first === first.toUpperCase()) first = first[0].toUpperCase() + first.slice(1).toLowerCase();
  return first;
}

/** Sentences, without breaking numbers like 41.6 or 1.75×. */
export function sentences(text: string): string[] {
  return String(text || '').replace(/\s*\n+\s*/g, ' ').split(/(?<!\b(?:e\.g|i\.e|vs|etc|approx|Dr|Mr|Ms|Mrs)\.)(?<=[.!?]["')\]]?)\s+(?=["'(]?[A-Za-z0-9₹$])/).map(s => s.trim()).filter(Boolean);
}

/** "Hi First," + the writer's paragraphs, each cut to at most 2 sentences + sign-off. */
export function formatParagraphs(body: string, fullName: string): string {
  body = String(body || '').replace(/\r/g, '').replace(/\s*[—–]\s*/g, ', ').replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
  let lines = body.trim().split('\n');
  if (/^\s*(hi|hello|dear|hey)\b[^\n]{0,40},?\s*$/i.test(lines[0] || '')) lines.shift();
  let text = lines.join('\n').trim();
  let sign = 'Team mFilterIt';
  const m = text.match(/\n?\s*((best|regards|warm regards|thanks|cheers|sincerely)[^\n]*\n\s*)?team mfilterit\.?\s*$/i);
  if (m) { text = text.slice(0, m.index).trim(); sign = (m[1] ? m[1].trim() + '\n' : '') + 'Team mFilterIt'; }
  const paras: string[] = [];
  for (const block of text.split(/\n\s*\n/).map(b => b.trim()).filter(Boolean)) {
    const s = sentences(block);
    for (let i = 0; i < s.length; i += 2) paras.push(s.slice(i, i + 2).join(' '));
  }
  return [`Hi ${greetingName(fullName)},`, ...paras, sign].join('\n\n');
}

const digits = (s: string) => (String(s).match(/\d[\d,.]*/g) || []).map(x => x.replace(/[,.]$/, ''));
/** Problems in a written email (empty = good). */
export function emailProblems(j: any, c: { company?: string | null }, x?: { points?: DataPoint[]; client?: LiveClient | null }): string[] {
  const p: string[] = [];
  const subject = String(j?.subject || '').trim(); const body = String(j?.body || '').trim();
  const words = body.split(/\s+/).filter(Boolean).length;
  if (!subject) p.push('subject is missing');
  if (subject.length > 60) p.push('subject is longer than 60 characters');
  if (words < 45) p.push(`body is too short (${words} words, need 60–110)`);
  if (words > 130) p.push(`body is too long (${words} words, need 60–110)`);
  if (/\[[^\]]{2,30}\]|\{\{|\}\}|<[A-Z][a-z]+>|\bXX+\b|lorem ipsum/i.test(subject + body)) p.push('contains a placeholder like [Name] or {{...}}');
  if (/https?:\/\/|www\./i.test(body)) p.push('contains a URL (links are added separately)');
  if (c.company && !body.toLowerCase().includes(String(c.company).toLowerCase().split(/\s+/)[0])) p.push(`does not mention their company (${c.company})`);
  if (/i hope (this|you|all)|hope you('| a)re (doing )?well|trust this (email|finds)|just checking in|circling back/i.test(body)) p.push('uses a generic opener or filler like "I hope you are well"');
  if (!/team mfilterit/i.test(body)) p.push('missing the sign-off "Team mFilterIt"');
  const ai = (subject + ' ' + body).match(/\b(delve|leverag\w*|seamless\w*|robust|landscape|elevat\w*|unlock\w*|empower\w*|game[- ]changer|cutting[- ]edge|tapestry|pivotal|crucial|realm|harness\w*|streamlin\w*|holistic|synerg\w*|transformative|fast-paced|ever-evolving)\b/gi);
  if (ai) p.push(`uses AI-sounding words (${Array.from(new Set(ai.map(w => w.toLowerCase()))).join(', ')}): use plain words`);
  if (/—|–/.test(body)) p.push('uses dashes: rewrite as normal sentences');
  if (/\bnot (just|only|merely)\b[^.]{0,60}\bbut\b/i.test(body)) p.push('uses "not just X but Y" framing: say it directly');
  if (/!/.test(subject + body)) p.push('uses exclamation marks');
  const blocks = body.split(/\n\s*\n/).map(b => b.trim()).filter(b => b && !/^(hi|hello|dear)\b/i.test(b) && !/team mfilterit\.?$/i.test(b));
  if (blocks.some(b => sentences(b).length > 2)) p.push('a paragraph has more than 2 sentences');
  if (x?.points?.length) {
    const want = new Set(x.points.flatMap(pt => digits(pt.number || pt.text)));
    if (blocks[0] && !digits(blocks[0]).some(d => want.has(d))) p.push('paragraph 1 does not use one of the given product numbers');
    const used = new Set(digits(body)); const allowed = new Set(x.points.flatMap(pt => digits(pt.text)));
    const odd = [...used].filter(d => !allowed.has(d) && Number(d.replace(/,/g, '')) > 31);
    if (odd.length) p.push(`uses numbers that are not in the data points (${odd.join(', ')})`);
  }
  if (x?.client && blocks[1] !== undefined && !blocks[1].toLowerCase().includes(x.client.company.toLowerCase().split(/\s+/)[0])) p.push(`paragraph 2 does not name the client ${x.client.company}`);
  if (x && !x.client && /\b(client|customer)s? (like|such as|including)\b/i.test(body)) p.push('names clients although none was given');
  return p;
}

// ---------- the two lists: parse, store, upload ----------
export function toDataPoints(rows: any[][]): DataPoint[] {
  if (!rows.length) return [];
  const h = rows[0].map(x => clean(x).toLowerCase());
  let ti = h.findIndex(x => /data ?point|fact|stat/.test(x)), pi = h.findIndex(x => /product/.test(x));
  const hasHeader = ti > -1 || pi > -1; if (ti < 0) ti = 0; if (pi < 0) pi = ti === 0 ? 1 : 0;
  const out: DataPoint[] = []; const seen = new Set<string>();
  for (const r of rows.slice(hasHeader ? 1 : 0)) {
    const text = clean(r?.[ti]); if (!text || !/\d/.test(text) || seen.has(text)) continue; seen.add(text);
    out.push({ id: 'dp_' + hid(text), text, number: numberOf(text), products: clean(r?.[pi]) });
  }
  return out;
}
/** Live clients from a sheet: a "Deal Name" column (Company_Product_Country) or Company/Client + Product columns. Only live rows when a Stage column exists. */
export function toLiveClients(rows: any[][]): LiveClient[] {
  if (rows.length < 2) return [];
  const h = rows[0].map(x => clean(x).toLowerCase()); const col = (re: RegExp) => h.findIndex(x => re.test(x));
  const deal = col(/^deal ?name$/), company = col(/^(company|client|client company|account|account name|company name)$/), product = col(/^(product|product name|solution)$/);
  const country = col(/^country$/), stage = col(/^stage$|^status$/), contact = col(/^(contact|contact name|client name|person|person name|name)$/);
  const first = col(/^first ?name$/), last = col(/^last ?name$/);
  const out: LiveClient[] = []; const seen = new Set<string>();
  for (const r of rows.slice(1)) {
    if (stage > -1 && r?.[stage] != null && clean(r[stage]) && !/live/i.test(clean(r[stage]))) continue;
    const d = deal > -1 ? clean(r?.[deal]).split('_') : [];
    const comp = company > -1 ? clean(r?.[company]) : clean(d[0]); if (!comp) continue;
    const prod = product > -1 && clean(r?.[product]) ? clean(r?.[product]) : clean(d[1]);
    const person = contact > -1 ? clean(r?.[contact]) : first > -1 ? clean(`${r?.[first] ?? ''} ${last > -1 ? r?.[last] ?? '' : ''}`) : '';
    const k = `${comp.toLowerCase()}|${prod.toLowerCase()}`; if (seen.has(k)) continue; seen.add(k);
    out.push({ id: 'lc_' + hid(k), company: comp.replace(/\bbank\b/g, 'Bank'), product: prod, country: country > -1 ? clean(r?.[country]) : clean(d[2]), contact_name: person || null, is_bank: isBankName(comp), is_bfsi: isBfsiName(comp) });
  }
  return out;
}

export interface FactsDeps { seedPoints?: () => any[]; seedClients?: () => any[]; readSheet?: (buf: Buffer, filename: string) => Promise<{ name: string; rows: any[][] }[]>; log?: (a: string, d: string) => Promise<void> }

export function emailFactsStore(store: Store, deps: FactsDeps = {}) {
  let seeding: Promise<void> | null = null;
  const seed = async () => {
    const meta = await store.getCollection<any>(META).catch(() => [] as any[]);
    if (meta.some(m => m.id === 'seeded')) return;
    if (!(await store.getCollection(DATA_POINTS)).length && deps.seedPoints) await store.setCollection(DATA_POINTS, toDataPoints([['Data point', 'Product mapping'], ...deps.seedPoints().map((p: any) => [p.text, p.products])]));
    if (!(await store.getCollection(LIVE_CLIENTS)).length && deps.seedClients) await store.setCollection(LIVE_CLIENTS, toLiveClients([['Company', 'Product', 'Country'], ...deps.seedClients().map((c: any) => [c.company, c.product, c.country])]));
    await store.setCollection(META, [...meta, { id: 'seeded', at: new Date().toISOString() }]);
  };
  const ready = () => (seeding ||= seed().catch(e => { seeding = null; throw e; }));
  return {
    points: async () => { await ready(); return store.getCollection<DataPoint>(DATA_POINTS); },
    clients: async () => { await ready(); return store.getCollection<LiveClient>(LIVE_CLIENTS); },
    ready,
  };
}

export function registerEmailFactsRoutes(app: Express, store: Store, deps: FactsDeps = {}) {
  const facts = emailFactsStore(store, deps);
  const meta = async () => (await store.getCollection<any>(META).catch(() => [] as any[]));
  app.get('/api/email-lists', async (_req: Request, res: Response) => {
    try {
      const [points, clients, m] = await Promise.all([facts.points(), facts.clients(), meta()]);
      res.json({ data_points: points, live_clients: clients, uploads: m.filter(x => x.id !== 'seeded') });
    } catch (e: any) { res.status(500).json({ error: true, message: e.message }); }
  });
  // Replace one list with an uploaded .xlsx / .csv (sent as base64) or with rows.
  app.put('/api/email-lists/:kind', async (req: Request, res: Response) => {
    try {
      const kind = req.params.kind === 'live-clients' ? 'live-clients' : req.params.kind === 'data-points' ? 'data-points' : '';
      if (!kind) return res.status(404).json({ error: true, message: 'Unknown list' });
      const b = req.body || {}; let sheets: { name: string; rows: any[][] }[] = [];
      if (Array.isArray(b.rows)) sheets = [{ name: 'rows', rows: b.rows }];
      else if (b.file_base64 && deps.readSheet) {
        const raw = String(b.file_base64).replace(/^data:[^,]*,/, '');
        if (raw.length > 14_000_000) return res.status(400).json({ error: true, message: 'File is too big (max about 10 MB).' });
        sheets = await deps.readSheet(Buffer.from(raw, 'base64'), String(b.filename || 'upload.xlsx'));
      } else return res.status(400).json({ error: true, message: 'Upload a .xlsx or .csv file.' });
      let items: any[] = [];
      if (kind === 'data-points') { for (const s of sheets) { items = toDataPoints(s.rows); if (items.length) break; } }
      else {
        const order = [...sheets.filter(s => /live/i.test(s.name)), ...sheets.filter(s => !/live/i.test(s.name))];
        for (const s of order) { const h = (s.rows[0] || []).map((x: any) => clean(x).toLowerCase()); if (!h.some((x: string) => /deal ?name|^company|^client/.test(x))) continue; items = toLiveClients(s.rows); if (items.length) break; }
      }
      if (!items.length) return res.status(400).json({ error: true, message: kind === 'data-points' ? 'No data points found. The sheet needs a "Data point" column (with numbers) and a "Product mapping" column.' : 'No live clients found. The sheet needs a "Deal Name" column (Company_Product_Country) or "Company" and "Product" columns.' });
      await facts.ready();
      await store.setCollection(kind === 'data-points' ? DATA_POINTS : LIVE_CLIENTS, items);
      const m = (await meta()).filter(x => x.id !== kind); m.push({ id: kind, filename: String(b.filename || ''), count: items.length, at: new Date().toISOString(), by: (req as any).user?.email || null });
      await store.setCollection(META, m);
      deps.log?.(`Email lists: ${kind} replaced`, `${items.length} rows from ${b.filename || 'rows'}`).catch(() => {});
      res.json({ kind, count: items.length, items });
    } catch (e: any) { res.status(500).json({ error: true, message: e.message }); }
  });
  return facts;
}

// ---------- links in a written email: where each one goes and its UTM tags ----------
export interface LinkRow { label: string; kind: string; href: string; short: boolean; final_url: string; utm: Record<string, string>; ok: boolean; problem: string | null }
const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'];
/** Every link in the email HTML, with the page it really opens and its UTM tags. `short` maps original -> link in the email,
 *  `tagged` maps original -> the UTM-tagged address (from the draft). The unsubscribe link is left out. */
export function linkReport(html: string, short: Record<string, string> = {}, tagged: Record<string, string> = {}, hosts: string[] = ['mfilterit.com']): LinkRow[] {
  const back = new Map<string, string>(); for (const [orig, s] of Object.entries(short || {})) back.set(s, orig);
  const rows: LinkRow[] = []; const seen = new Set<string>();
  const re = /<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi; let m: RegExpExecArray | null;
  while ((m = re.exec(String(html || '')))) {
    const href = m[1].replace(/&amp;/g, '&'); if (/\{\{UNSUB\}\}|unsubscribe/i.test(href)) continue;
    const text = m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() || (/<img/i.test(m[2]) ? '(image)' : '');
    const key = href + '|' + text; if (seen.has(key)) continue; seen.add(key);
    const orig = back.get(href) || (tagged[href] ? href : '') || href.split('?')[0];
    const final = tagged[orig] || (/utm_/.test(href) ? href : back.has(href) ? tagged[back.get(href)!] || href : href);
    const utm: Record<string, string> = {}; let host = '';
    try { const u = new URL(final); host = u.hostname; u.searchParams.forEach((v, k) => { if (k.startsWith('utm_')) utm[k] = v; }); } catch {}
    const ours = hosts.some(h => host.toLowerCase() === h || host.toLowerCase().endsWith('.' + h));
    const missing = UTM_KEYS.filter(k => !utm[k]);
    const isShort = /tinyurl\.com|\/s\/[A-Za-z0-9]+$/.test(href);
    const kind = /display:inline-block;padding:1[24]px/.test(m[0]) ? 'button' : /contact-us/i.test(final) ? 'button' : 'link';
    rows.push({ label: text, kind, href, short: isShort, final_url: final, utm, ok: !ours || !missing.length,
      problem: ours && missing.length ? `missing ${missing.join(', ')}` : !ours ? 'not a page on your website, so no UTM tags' : null });
  }
  return rows;
}
