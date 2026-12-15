// AI ABM Manager: one natural-language prompt -> a stored, editable campaign plan -> an automated
// workflow run (the existing ABM workflow engine, with every stage as a background job).
//
// Rules: the plan holds only what the marketer said; anything not stated is either left empty or
// filled from the configurable defaults below and marked as a default. Nothing is invented.
import crypto from 'crypto';
import type { Express, Request, Response } from 'express';

type Store = { getCollection<T = any>(c: string): Promise<T[]>; setCollection<T = any>(c: string, items: T[]): Promise<void>; updateItem?: (c: string, id: string, u: any) => Promise<any> };
const PLANS = 'abm_campaign_plans';
const now = () => new Date().toISOString();

export const EXECUTION_MODES = ['review', 'autonomous'] as const;
export interface CampaignPlan {
  id: string; prompt: string; status: 'draft' | 'launched' | 'cancelled'; created_at: string; updated_at: string; created_by?: string | null;
  campaign_name: string | null; objective: string | null;
  geographies: string[]; industries: string[]; business_models: string[]; company_size: string | null;
  company_count: number | null; contacts_per_company: number | null; preferred_products: string[];
  /** Other things the target companies must match, in the prompt's words ("listed on NSE", "raised Series B+",
   *  "runs Google and Meta ads", "has a shopping app"). The company search follows them. */
  company_criteria?: string[];
  duration_days: number | null; follow_ups: number | null; sending_mailbox: string | null; channel: string | null;
  apollo_credit_budget: number | null; execution_mode: typeof EXECUTION_MODES[number];
  defaulted: string[];          // fields filled from defaults, not from the prompt
  unknown_products: string[];   // products named in the prompt that are not in the mFilterIt catalogue
  notes: string[];
  /** People named in the prompt (name, email, job title, company). When set, the campaign runs only on them:
   *  no company or people search; their LinkedIn is looked up and the emails are written for them. */
  named_people?: NamedPerson[];
  /** Companies named in the prompt. When set (and no people are named), no company search runs: people with the
   *  plan's job titles are found inside these companies. */
  named_companies?: string[];
  /** Job titles written in the prompt. They are the campaign's ICP titles (the user gave them). */
  job_titles?: string[];
  workflow_id?: string | null; campaign_id?: string | null; launched_by?: string | null; launched_at?: string | null;
}

export interface NamedPerson { full_name: string; email: string | null; job_title: string | null; company: string | null; linkedin_url: string | null }
const EMAIL_RE = /[A-Z0-9._%+'-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
/** Cleans the AI's list of named people and adds any email address in the prompt that the AI missed. Max 200, one per email. */
export function namedPeople(raw: any, prompt = ''): NamedPerson[] {
  const out: NamedPerson[] = []; const seen = new Set<string>();
  const s = (v: any, n = 120) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null);
  const add = (x: any) => {
    const email = s(x?.email, 200)?.toLowerCase() || null; const name = s(x?.full_name || x?.name);
    if (email && !EMAIL_RE.test(email)) return;
    if (!name && !email) return;
    const key = email || `${(name || '').toLowerCase()}|${(s(x?.company) || '').toLowerCase()}`; if (seen.has(key)) return; seen.add(key);
    const li = s(x?.linkedin_url, 300); 
    out.push({ full_name: name || email!.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()), email, job_title: s(x?.job_title || x?.title), company: s(x?.company), linkedin_url: li && /^https?:\/\/([a-z]+\.)?linkedin\.com\/in\//i.test(li) ? li : null });
  };
  for (const x of Array.isArray(raw) ? raw : []) add(x);
  // Safety net: every email address written in the prompt becomes a person, with the words before it on that line as the name.
  for (const line of String(prompt).split(/\n|;/)) {
    const m = line.match(EMAIL_RE); if (!m || seen.has(m[0].toLowerCase())) continue;
    const parts = line.replace(m[0], '|').split(/[,|\t]+/).map(x => x.replace(/^[\s\-*•\d.)]+|[\s:<>()]+$/g, '').trim()).filter(Boolean);
    add({ email: m[0], full_name: parts[0] && !/@/.test(parts[0]) && parts[0].split(/\s+/).length <= 5 ? parts[0] : null, job_title: parts[1] || null, company: parts[2] || null });
  }
  return out.slice(0, 200);
}

/** Every campaign targets at least MIN_COMPANIES and at most MAX_COMPANIES companies, each with at least MIN_EMPLOYEES employees. */
export const MIN_COMPANIES = 50;
export const MAX_COMPANIES = 2000;
/** Number of companies kept between 50 and 2000 ("10" → 50, "5000" → 2000, nothing → 50). */
export const clampCompanies = (n: any) => { const v = Math.round(Number(n)); return Math.min(MAX_COMPANIES, Math.max(MIN_COMPANIES, Number.isFinite(v) && v > 0 ? v : MIN_COMPANIES)); };
export const MIN_EMPLOYEES = 100;
/** Lowest employee count the plan asks for ("500-5000 employees" → 500), never below MIN_EMPLOYEES. */
export function minEmployeesFrom(size: string | null | undefined): number {
  const m = String(size || '').replace(/,/g, '').match(/(\d+(?:\.\d+)?)\s*(k|thousand)?/i);
  const n = m ? Math.round(Number(m[1]) * (m[2] ? 1000 : 1)) : 0;
  return Math.max(MIN_EMPLOYEES, Number.isFinite(n) ? n : 0);
}
/** Defaults for details the prompt leaves out (env overrides). */
export const planDefaults = () => ({
  company_count: clampCompanies(process.env.ABM_DEFAULT_COMPANY_COUNT || MIN_COMPANIES),
  company_size: `${MIN_EMPLOYEES}+ employees`,
  contacts_per_company: Number(process.env.ABM_DEFAULT_CONTACTS_PER_COMPANY || 3),
  duration_days: Number(process.env.ABM_DEFAULT_DURATION_DAYS || 14),
  follow_ups: Number(process.env.ABM_DEFAULT_FOLLOW_UPS || 2),
  apollo_credit_budget: Number(process.env.ABM_DEFAULT_APOLLO_CREDITS || 50),
  execution_mode: 'review' as const,
});

const strs = (v: any) => Array.isArray(v) ? v.map((x: any) => String(x).trim()).filter(Boolean).slice(0, 30) : (typeof v === 'string' && v.trim() ? [v.trim()] : []);
const int = (v: any) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.round(n) : null; };
const str = (v: any) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 300) : null);

/** Turns the AI's extraction into a clean plan: types fixed, products matched to the catalogue, defaults marked. */
export function normalizePlan(raw: any, prompt: string, products: string[]): Omit<CampaignPlan, 'id' | 'status' | 'created_at' | 'updated_at'> {
  const d = planDefaults(); const defaulted: string[] = []; const notes: string[] = [];
  const pick = <T,>(key: keyof ReturnType<typeof planDefaults>, v: T | null): any => { if (v != null) return v; defaulted.push(String(key)); return (d as any)[key]; };
  const lower = new Map(products.map(p => [p.toLowerCase(), p]));
  const named = strs(raw?.preferred_products);
  const preferred: string[] = []; const unknown: string[] = [];
  for (const n of named) {
    const hit = lower.get(n.toLowerCase()) || products.find(p => p.toLowerCase().includes(n.toLowerCase()) || n.toLowerCase().includes(p.toLowerCase()));
    if (hit) { if (!preferred.includes(hit)) preferred.push(hit); } else unknown.push(n);
  }
  if (unknown.length) notes.push(`Not in the mFilterIt product list, so not used: ${unknown.join(', ')}.`);
  let mode = String(raw?.execution_mode || '').toLowerCase().includes('auto') ? 'autonomous' : null;
  const execution_mode = pick('execution_mode', mode);
  let geographies = strs(raw?.geographies);
  // No country in the prompt: use the default market instead of stopping (marked as a default; change it in the plan).
  if (!geographies.length && !namedPeople(raw?.named_people, prompt).length) { geographies = [DEFAULT_GEO()]; defaulted.push('geographies'); }
  const namedList = namedPeople(raw?.named_people, prompt);
  // mFilterIt is the seller: "from mFilterIt" never makes it a target company.
  // ...unless the prompt clearly asks to research / target mFilterIt itself ("exclusively for mFilterIt", "its internal leadership").
  const selfTarget = SELF_TARGET.test(prompt);
  let companiesNamed = namedList.length ? [] : uniq(strs(raw?.named_companies)).filter(c => selfTarget || !isSeller(c));
  if (selfTarget && !namedList.length && !companiesNamed.some(isSeller)) companiesNamed = ['mFilterIt', ...companiesNamed];
  const titlesGiven = uniq(strs(raw?.job_titles));
  if (companiesNamed.length) notes.push(`Runs only on the ${companiesNamed.length} compan${companiesNamed.length === 1 ? 'y' : 'ies'} you named: no company search. People ${titlesGiven.length ? 'with the job titles you gave' : 'with the approved ICP job titles'} are found inside them.`);
  if (namedList.length) notes.push(`Runs only on the ${namedList.length} people you named: no company or people search. Their LinkedIn is looked up, then emails are written for them.`);
  else if (defaulted.includes('geographies') && !companiesNamed.length) notes.push(`No country in the prompt, so ${geographies.join(', ')} is used. Change it in the plan if needed.`);
  const asked = int(raw?.company_count);
  if (!namedList.length && !companiesNamed.length && asked && asked < MIN_COMPANIES) notes.push(`You asked for ${asked} companies; every campaign targets at least ${MIN_COMPANIES}, so ${MIN_COMPANIES} are searched.`);
  if (!namedList.length && !companiesNamed.length && asked && asked > MAX_COMPANIES) notes.push(`You asked for ${asked} companies; the most one campaign can target is ${MAX_COMPANIES}, so ${MAX_COMPANIES} are searched.`);
  return {
    prompt,
    campaign_name: str(raw?.campaign_name),
    objective: str(raw?.objective),
    geographies, industries: strs(raw?.industries), business_models: strs(raw?.business_models),
    company_size: pick('company_size', str(raw?.company_size) && minEmployeesFrom(str(raw?.company_size)) > MIN_EMPLOYEES ? str(raw?.company_size) : (str(raw?.company_size) ? `${MIN_EMPLOYEES}+ employees` : null)),
    company_count: clampCompanies(pick('company_count', int(raw?.company_count))),
    company_criteria: uniq(strs(raw?.company_criteria)),
    contacts_per_company: pick('contacts_per_company', int(raw?.contacts_per_company)),
    preferred_products: preferred,
    duration_days: pick('duration_days', int(raw?.duration_days)),
    follow_ups: pick('follow_ups', raw?.follow_ups === 0 ? 0 : int(raw?.follow_ups)),
    sending_mailbox: str(raw?.sending_mailbox),
    channel: str(raw?.channel) || 'Outlook', // final emails go out through the connected Outlook mailbox
    apollo_credit_budget: pick('apollo_credit_budget', int(raw?.apollo_credit_budget)),
    execution_mode,
    defaulted, unknown_products: unknown, notes,
    named_people: namedList, named_companies: companiesNamed, job_titles: titlesGiven,
  };
}
/** The prompt asks for mFilterIt itself as the target (its own leadership), not as the seller. */
export const SELF_TARGET = /(exclusively|only|strictly|solely)\s+(for|on|to|limited to|about)?\s*(\*\*)?\s*m\s*filter\s*it|m\s*filter\s*it'?s\s+(own|internal)|internal (c-suite|leadership|executives|stakeholders)|do not (identify|include|target) (any )?external compan/i;
export const isSeller = (c: any) => /^\s*m\s*filter\s*it\b/i.test(String(c || ''));
const DEFAULT_GEO = () => process.env.ABM_DEFAULT_GEOGRAPHY || 'India';
const uniq = (a: string[]) => { const seen = new Set<string>(); return a.filter(x => { const k = x.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }); };

/** Company of a named person: the company given, else the email domain (rohit@axisbank.com -> axisbank). */
const namedCompany = (n: NamedPerson) => String(n.company || (String(n.email || '').split('@')[1] || '').split('.')[0] || '').trim();
/** For a campaign on named people the numbers come from them, not from the "at least 50 companies" rule:
 *  number of companies = their distinct companies, contacts per company = the most people at one company.
 *  Plans without named people are left as they are. */
export function fitPlanToNamed(p: Pick<CampaignPlan, 'named_people' | 'named_companies' | 'company_count' | 'contacts_per_company' | 'defaulted' | 'company_size'>) {
  const named = p.named_people || [];
  const cos = (p as any).named_companies as string[] | undefined;
  if (!named.length && cos?.length) {
    p.company_count = cos.length; if (!p.contacts_per_company) p.contacts_per_company = 3;
    p.defaulted = p.defaulted.filter(k => !['company_count', 'company_size'].includes(k));
    if (p.company_size === `${MIN_EMPLOYEES}+ employees`) p.company_size = null;
    return p;
  }
  if (!named.length) return p;
  const per = new Map<string, number>();
  for (const n of named) { const k = namedCompany(n).toLowerCase() || n.full_name.toLowerCase(); per.set(k, (per.get(k) || 0) + 1); }
  p.company_count = per.size; p.contacts_per_company = Math.max(...per.values());
  p.defaulted = p.defaulted.filter(k => !['company_count', 'contacts_per_company', 'company_size'].includes(k));
  if (p.company_size === `${MIN_EMPLOYEES}+ employees`) p.company_size = null;   // the size rule is for searched companies only
  return p;
}
/** Facts about the named people's companies, used only to fill plan fields the prompt left empty. */
export interface NamedFacts { geographies?: string[]; industries?: string[]; business_models?: string[]; preferred_products?: string[]; company_size?: string | null }
export function namedFactsPrompt(named: NamedPerson[], products: string[]) {
  return `These people were named for a B2B email campaign by mFilterIt (ad fraud, brand safety, digital commerce intelligence and fraud prevention).
People:
${named.map(n => `- ${n.full_name}${n.job_title ? `, ${n.job_title}` : ''}${n.company ? `, ${n.company}` : ''}${n.email ? ` <${n.email}>` : ''}`).join('\n')}

Using what is publicly known about their companies, return JSON only:
{
  "geographies": string[],        // countries where these companies are headquartered, e.g. ["India"]
  "industries": string[],         // their industries, short, e.g. ["Banking", "Quick commerce"]
  "business_models": string[],    // e.g. B2B, B2C, D2C, Marketplace, App-first
  "company_size": string|null,    // employee range covering them, e.g. "1000-50000 employees"; null if unknown
  "preferred_products": string[]  // the 1-3 best-fitting mFilterIt products for these companies, ONLY exact names from this list:
${products.map(p => `    - ${p}`).join('\n')}
}
Use null or [] when you are not sure. Do not invent.`;
}
/** Fills only empty fields from the facts (what the prompt said always wins). Returns the fields filled. */
export function fillFromNamedFacts(p: CampaignPlan, f: NamedFacts | null, products: string[]): string[] {
  if (!f) return []; const filled: string[] = [];
  for (const k of ['geographies', 'industries', 'business_models'] as const) { const v = strs((f as any)[k]); if (!p[k].length && v.length) { p[k] = v; filled.push(k); } }
  const lower = new Map(products.map(x => [x.toLowerCase(), x]));
  const prods = Array.from(new Set(strs(f.preferred_products).map(n => lower.get(n.toLowerCase())).filter(Boolean) as string[])).slice(0, 3);
  if (!p.preferred_products.length && prods.length) { p.preferred_products = prods; filled.push('preferred_products'); }
  if (!p.company_size && str(f.company_size)) { p.company_size = str(f.company_size); filled.push('company_size'); }
  if (filled.length) p.notes = [...p.notes.filter(n => !n.startsWith('Filled from the named people')), `Filled from the named people's companies: ${filled.map(k => ({ geographies: 'countries', preferred_products: 'products to pitch' } as any)[k] || k.replace(/_/g, ' ')).join(', ')}. Change any of them if needed.`];
  if (p.geographies.length) p.notes = p.notes.filter(n => !n.startsWith('No target country'));
  return filled;
}

export function planPrompt(prompt: string, products: string[]) {
  return `Extract an ABM campaign plan from the marketer's request below. The request can be in any form or language
(English, Hindi, Hinglish; short, vague or long). The marketer works at mFilterIt, the SELLER (ad fraud, brand safety,
brand protection, fraud prevention): "from mFilterIt" only names the seller, so do not put mFilterIt in named_companies,
EXCEPT when the request asks to research or reach mFilterIt itself (for example "exclusively for mFilterIt", "mFilterIt's
internal leadership", "do not identify external companies"): then named_companies is ["mFilterIt"].
Use ONLY what the request states. If a field is not stated, use null (or [] for lists). Do not guess numbers, products,
countries or mailboxes. Roles or personas asked for (CMO, CFO, CEO, CTO, "C-suite", "marketing heads") go in job_titles,
written as job titles ("C-suite" means CEO, CFO, CMO, CTO, COO). If the request mentions ad fraud or a similar problem but
names no product, leave preferred_products empty.
Any company the request wants to reach goes in named_companies, however it is written, for example:
"target Zepto", "for Axis Bank", "people at HDFC Bank company", "Nykaa ke CMO ko email bhejo", "Swiggy aur Zomato ke marketing heads",
"campaign on Paytm". A company name is never an industry: "Axis Bank" goes in named_companies, "banking" in industries.
Any kind of research request must fill every field it states, even when said indirectly, for example:
"top 500 D2C brands" -> company_count 500, industries ["D2C brands"]; "1000+ log wali companies" -> company_size "1000+ employees";
"banks and NBFCs in Mumbai and Pune" -> industries ["Banking", "NBFC"], geographies ["Mumbai, India", "Pune, India"];
"Middle East" -> geographies ["Middle East"]; "apps with lots of installs" -> business_models ["App-first"].
Anything else the companies must match (listed on a stock exchange, funding stage, unicorns, runs Google or Meta ads,
has a shopping app, uses Shopify, recently hit by fraud, hiring for marketing) goes in company_criteria, in short phrases.

Request:
"""${prompt.slice(0, 4000)}"""

mFilterIt products (use these exact names in preferred_products, only if the request asks for them):
${products.map(p => `- ${p}`).join('\n')}

Return JSON only:
{
  "campaign_name": string|null,          // short name; build one from the request's own words if none is given
  "objective": string|null,              // what the campaign should achieve, in the request's words
  "geographies": string[],               // countries / regions
  "industries": string[],
  "business_models": string[],           // e.g. B2B, B2C, D2C, Marketplace, App-first, Payment gateway
  "company_size": string|null,           // e.g. "500-5000 employees"
  "company_count": number|null,          // number of target companies, exactly as asked (the app keeps it between 50 and 2000)
  "company_criteria": string[],          // other things the target companies must match, short phrases. [] if none.
  "contacts_per_company": number|null,
  "preferred_products": string[],
  "duration_days": number|null,
  "follow_ups": number|null,             // follow-up emails after the first email ("three-email campaign" = 2 follow-ups)
  "sending_mailbox": string|null,
  "channel": string|null,                // e.g. "Outlook", "Mailchimp"
  "apollo_credit_budget": number|null,
  "execution_mode": "review"|"autonomous"|null,
  "named_people": [{"full_name": string, "email": string|null, "job_title": string|null, "company": string|null, "linkedin_url": string|null}]
                                         // ONLY people the request names individually (name and/or email). [] if none.
  "named_companies": string[],           // ONLY companies the request names to target (e.g. "Axis Bank", "Zepto"). [] if none.
  "job_titles": string[]                 // job titles / roles the request asks to target (e.g. "CMO", "Head of Fraud"). [] if none.
}`;
}

/** Text the workflow's research and ICP stages read (the plan in plain words). */
export function goalFromPlan(p: CampaignPlan): string {
  const parts = [
    p.objective || p.campaign_name || p.prompt,
    p.industries.length ? `Industries: ${p.industries.join(', ')}.` : '',
    p.business_models.length ? `Business models: ${p.business_models.join(', ')}.` : '',
    p.company_size ? `Company size: ${p.company_size}.` : '',
    p.company_count ? `Target about ${p.company_count} companies, ${p.contacts_per_company} contacts each.` : '',
    p.company_criteria?.length ? `Companies must also match: ${p.company_criteria.join('; ')}.` : '',
    p.preferred_products.length ? `Products to consider: ${p.preferred_products.join(', ')}.` : '',
  ];
  return parts.filter(Boolean).join(' ').slice(0, 2000);
}

/** Applies field edits to a plan (same rules for the edit form and for a change prompt). Returns the fields changed. */
export async function applyPlanEdits(p: CampaignPlan, b: any, products: string[]): Promise<string[]> {
  const touched: string[] = [];
  const set = (k: keyof CampaignPlan, v: any) => { (p as any)[k] = v; touched.push(String(k)); };
  if ('campaign_name' in b) set('campaign_name', str(b.campaign_name));
  if ('objective' in b) set('objective', str(b.objective));
  for (const k of ['geographies', 'industries', 'business_models'] as const) if (k in b) set(k, strs(b[k]));
  if ('preferred_products' in b) {
    const lower = new Map(products.map(x => [x.toLowerCase(), x]));
    set('preferred_products', Array.from(new Set(strs(b.preferred_products).map(n => lower.get(n.toLowerCase()) || products.find(x => x.toLowerCase().includes(n.toLowerCase()) || n.toLowerCase().includes(x.toLowerCase()))).filter(Boolean) as string[])));
  }
  if ('company_size' in b) set('company_size', str(b.company_size) && minEmployeesFrom(str(b.company_size)) > MIN_EMPLOYEES ? str(b.company_size) : `${MIN_EMPLOYEES}+ employees`);
  for (const k of ['contacts_per_company', 'duration_days', 'apollo_credit_budget'] as const) if (k in b) set(k, int(b[k]));
  if ('company_count' in b) set('company_count', clampCompanies(int(b.company_count)));   // 50 to 2000 companies
  if ('company_criteria' in b) set('company_criteria', uniq(strs(b.company_criteria)));
  if (touched.includes('named_people') || p.named_people?.length || p.named_companies?.length) fitPlanToNamed(p);   // named people: numbers come from them
  if ('follow_ups' in b) set('follow_ups', Number(b.follow_ups) === 0 ? 0 : int(b.follow_ups));
  if ('sending_mailbox' in b) set('sending_mailbox', str(b.sending_mailbox));
  if ('channel' in b) set('channel', str(b.channel));
  if ('execution_mode' in b) set('execution_mode', b.execution_mode === 'autonomous' ? 'autonomous' : 'review');
  if ('named_people' in b) set('named_people', namedPeople(b.named_people));
  if ('named_companies' in b) set('named_companies', uniq(strs(b.named_companies)));
  if ('job_titles' in b) set('job_titles', uniq(strs(b.job_titles)));
  p.defaulted = p.defaulted.filter(k => !touched.includes(k)); p.updated_at = now();
  if (p.geographies.length || p.named_people?.length || p.named_companies?.length) p.notes = p.notes.filter(n => !n.startsWith('No target country'));
  return touched;
}

// ---- Change a campaign with a prompt ("change the CTA to Book a demo", "make the emails more formal", "add Saudi Arabia") ----
export const PLAN_FIELDS = ['campaign_name', 'objective', 'geographies', 'industries', 'business_models', 'company_size', 'company_count', 'company_criteria', 'contacts_per_company', 'preferred_products', 'duration_days', 'follow_ups', 'sending_mailbox', 'channel', 'execution_mode', 'named_people', 'named_companies', 'job_titles'] as const;
export interface EmailSettings { cta_text: string | null; cta_url: string | null; style_note: string | null }
export function changePrompt(instruction: string, p: CampaignPlan, email: EmailSettings, products: string[]) {
  const cur: any = {}; for (const k of PLAN_FIELDS) cur[k] = (p as any)[k];
  return `A marketer wants to change ONE existing ABM campaign. Work out exactly what to change. Change only what they ask for; leave everything else out of your answer.

Their request:
"""${instruction.slice(0, 2000)}"""

Current campaign plan (JSON): ${JSON.stringify(cur)}
Current email settings: button text: ${JSON.stringify(email.cta_text)}, button link: ${JSON.stringify(email.cta_url)}, writing instructions for the emails: ${JSON.stringify(email.style_note)}
mFilterIt products (use these exact names): ${products.join(' | ')}

Rules
- "plan": only the plan fields to change, with their NEW full value (for lists give the whole new list, e.g. adding a country keeps the old ones).
- "plan.named_people": the people the campaign runs on, as [{"full_name","email","job_title","company","linkedin_url"}]. Adding people keeps the current ones.
- "plan.named_companies": the companies the campaign runs on (names). Adding companies keeps the current ones.
- "plan.job_titles": the job titles to target at those companies.
- "plan.company_count": number of companies to find (50 to 2000). "plan.company_criteria": other things the companies must match (short phrases).
- "email.cta_text" / "email.cta_url": only when they ask to change the button (CTA). A link must be a full https:// address. "contact us page" means https://www.mfilterit.com/contact-us.
- "email.style_note": when they ask to change how emails are written (tone, length, angle, what to mention or avoid, subject style), give the FULL new writing instructions in plain words (keep the current ones that still apply). Use "" to clear them.
- "rewrite_emails": true when the change affects what the emails say (tone, writing, product, angle). False for a button-only or plan-only change.
- "not_done": things they asked for that cannot be changed here (say why in a few words).
- "summary": one short sentence saying what you changed.

Return JSON only:
{"plan":{},"email":{"cta_text":null,"cta_url":null,"style_note":null},"rewrite_emails":false,"not_done":[],"summary":""}`;
}
export function normalizeChange(raw: any) {
  const plan: any = {}; const rp = raw?.plan && typeof raw.plan === 'object' ? raw.plan : {};
  for (const k of PLAN_FIELDS) if (k in rp && rp[k] !== undefined) plan[k] = rp[k];
  const e = raw?.email || {}; const email: Partial<EmailSettings> = {}; const not_done: string[] = strs(raw?.not_done).slice(0, 5);
  if (typeof e.cta_text === 'string' && e.cta_text.trim()) email.cta_text = e.cta_text.trim().slice(0, 60);
  if (typeof e.cta_url === 'string' && e.cta_url.trim()) { if (/^https:\/\/[^\s<>"']+$/i.test(e.cta_url.trim())) email.cta_url = e.cta_url.trim(); else not_done.push(`Button link "${e.cta_url}" is not a full https:// address.`); }
  if (typeof e.style_note === 'string') email.style_note = e.style_note.trim().slice(0, 800) || null;
  return { plan, email, rewrite_emails: !!raw?.rewrite_emails || 'style_note' in email || 'preferred_products' in plan, not_done, summary: str(raw?.summary) || '' };
}

export interface ManagerDeps {
  extract: (prompt: string) => Promise<any>;               // AI JSON extraction (throws when AI is unavailable)
  products: () => string[] | Promise<string[]>;
  /** Removes the campaign record, so its companies, people and emails leave the dashboard numbers. */
  deleteCampaign?: (id: string) => Promise<void>;
  createWorkflow: (goal: string, geography: string) => Promise<{ id: string; campaign_id?: string }>;
  linkWorkflow: (workflowId: string, planId: string) => Promise<void>;
  startWorkflow: (workflowId: string) => Promise<void>;
  updateCampaign: (campaignId: string, fields: any) => Promise<void>;
  workflowSummary: (workflowId: string) => Promise<any>;
  cancelWorkflow?: (workflowId: string) => Promise<void>;
  log?: (action: string, details: string) => Promise<void>;
  /** Change prompt: AI JSON reading of the request (Claude). */
  interpretChange?: (prompt: string) => Promise<any>;
  /** The campaign's email settings (button, writing instructions). */
  getEmailSettings?: (campaignId: string) => Promise<EmailSettings>;
  /** Saves them and updates emails not sent yet (button). Returns how many unsent emails there are and their person ids. */
  /** Puts the people named in the prompt into the campaign as approved people (no search). Idempotent. */
  addNamedPeople?: (campaignId: string, people: NamedPerson[]) => Promise<number>;
  /** AI JSON answer (Claude, may search the web) about the named people's companies; see namedFactsPrompt. */
  namedFacts?: (prompt: string) => Promise<NamedFacts | null>;
  /** Adds companies named in the prompt to the campaign's company list (found in Apollo by name when connected). */
  addNamedCompanies?: (campaignId: string, companies: string[], geographies: string[]) => Promise<number>;
  setEmailSettings?: (campaignId: string, s: Partial<EmailSettings>, host?: string) => Promise<{ unsent: number; updated: number; ids: string[] }>;
}

export function registerAbmManagerRoutes(app: Express, store: Store, deps: ManagerDeps) {
  const all = () => store.getCollection<CampaignPlan>(PLANS);
  const saveAll = (plans: CampaignPlan[]) => store.setCollection(PLANS, plans);
  const fail = (res: Response, e: any, code = 500) => res.status(Number(e?.code) || code).json({ error: true, message: e?.message || String(e) });
  const user = (req: Request) => (req as any).user?.email || null;

  // 1. Prompt -> plan (stored as a draft; nothing is launched).
  app.post('/api/abm-manager/plan', async (req: Request, res: Response) => {
    const prompt = String(req.body?.prompt || '').trim();
    if (prompt.length < 5) return res.status(400).json({ error: true, message: 'Write what the campaign is about, for example "Reach CMOs" or "ad fraud campaign for banks".' });
    try {
      const products = await deps.products();
      const raw = await deps.extract(planPrompt(prompt, products));
      const plan: CampaignPlan = { id: 'plan_' + crypto.randomBytes(6).toString('hex'), status: 'draft', created_at: now(), updated_at: now(), created_by: user(req), ...normalizePlan(raw, prompt, products) };
      if (!plan.campaign_name) plan.campaign_name = prompt.split(/[.!?\n]/)[0].slice(0, 80);
      if (plan.named_companies?.length && !plan.named_people?.length) fitPlanToNamed(plan);
      if (plan.named_people?.length) {
        fitPlanToNamed(plan); (plan as any).named_fit_at = now();
        if (deps.namedFacts) fillFromNamedFacts(plan, await deps.namedFacts(namedFactsPrompt(plan.named_people, products)).catch(() => null), products);
      }
      const plans = await all(); plans.unshift(plan); await saveAll(plans);
      deps.log?.('AI ABM Manager: plan created', `${plan.id}: ${plan.campaign_name}`).catch(() => {});
      res.json({ plan });
    } catch (e: any) { fail(res, e, 502); }
  });

  app.get('/api/abm-manager/plans', async (_req, res) => {
    try {
      const plans = await all();
      // Plans on named people made before the numbers came from the people: fix them once, and fill empty
      // fields (country, industry, products) from their companies in the background.
      const old = plans.filter(p => p.named_people?.length && !(p as any).named_fit_at);
      if (old.length) {
        for (const p of old) { fitPlanToNamed(p); (p as any).named_fit_at = now(); }
        await saveAll(plans);
        if (deps.namedFacts) (async () => {
          const products = await deps.products();
          for (const p of old) { const f = await deps.namedFacts!(namedFactsPrompt(p.named_people!, products)).catch(() => null);
            if (f) { const cur = await all(); const q = cur.find(x => x.id === p.id); if (q && fillFromNamedFacts(q, f, products).length) { q.updated_at = now(); await saveAll(cur); } } }
        })().catch(() => {});
      }
      const out = await Promise.all(plans.slice(0, 50).map(async p => ({ ...p, workflow: p.workflow_id ? await deps.workflowSummary(p.workflow_id).catch(() => null) : null })));
      res.json({ plans: out, defaults: planDefaults() });
    } catch (e: any) { fail(res, e); }
  });
  app.get('/api/abm-manager/plans/:id', async (req, res) => {
    try { const p = (await all()).find(x => x.id === req.params.id); if (!p) return res.status(404).json({ error: true, message: 'Plan not found' });
      res.json({ plan: p, workflow: p.workflow_id ? await deps.workflowSummary(p.workflow_id).catch(() => null) : null }); } catch (e: any) { fail(res, e); }
  });

  // 2. Edit a plan. Drafts: any field. Launched: the same fields; later steps use the new values
  //    (steps already done are not re-run) and the campaign name/region/industries are updated too.
  app.patch('/api/abm-manager/plans/:id', async (req, res) => {
    try {
      const plans = await all(); const i = plans.findIndex(x => x.id === req.params.id);
      if (i < 0) return res.status(404).json({ error: true, message: 'Plan not found' });
      if (plans[i].status === 'cancelled') return res.status(409).json({ error: true, message: 'This plan was deleted.' });
      const b = req.body || {}; const p = plans[i];
      const touched = await applyPlanEdits(p, b, await deps.products());
      if (touched.includes('named_people') && p.named_people?.length && deps.namedFacts) { const pr = await deps.products(); fillFromNamedFacts(p, await deps.namedFacts(namedFactsPrompt(p.named_people, pr)).catch(() => null), pr); }
      if (p.status === 'launched' && p.campaign_id && touched.some(k => ['campaign_name', 'objective', 'geographies', 'industries'].includes(k)))
        await deps.updateCampaign(p.campaign_id, { name: p.campaign_name, description: p.objective || p.prompt, target_geography: p.geographies, target_industries: p.industries }).catch(() => {});
      await saveAll(plans); res.json({ plan: p });
    } catch (e: any) { fail(res, e); }
  });

  // 2b. Change anything with a prompt. The AI reads the request into plan edits, button changes and email
  //     writing instructions; only those are applied. Emails not sent yet get the new button straight away.
  app.post('/api/abm-manager/plans/:id/change', async (req, res) => {
    try {
      const instruction = String(req.body?.instruction || '').trim();
      if (instruction.length < 4) return res.status(400).json({ error: true, message: 'Type what you want to change, e.g. "Change the button to Book a demo".' });
      if (!deps.interpretChange) return res.status(503).json({ error: true, message: 'Changing by prompt is not available.' });
      const plans = await all(); const i = plans.findIndex(x => x.id === req.params.id);
      if (i < 0) return res.status(404).json({ error: true, message: 'Plan not found' });
      const p = plans[i]; if (p.status === 'cancelled') return res.status(409).json({ error: true, message: 'This plan was deleted.' });
      const products = await deps.products();
      const before: EmailSettings = p.campaign_id && deps.getEmailSettings ? await deps.getEmailSettings(p.campaign_id) : { cta_text: null, cta_url: null, style_note: null };
      const ch = normalizeChange(await deps.interpretChange(changePrompt(instruction, p, before, products)));
      const applied: string[] = []; const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
      const touched = await applyPlanEdits(p, ch.plan, products);
      if (touched.includes('named_people') && p.named_people?.length && deps.namedFacts) touched.push(...fillFromNamedFacts(p, await deps.namedFacts(namedFactsPrompt(p.named_people, products)).catch(() => null), products));
      for (const k of touched) applied.push(`${k.replace(/_/g, ' ')}: ${Array.isArray((p as any)[k]) ? (p as any)[k].join(', ') || 'none' : (p as any)[k] ?? 'none'}`);
      if (p.status === 'launched' && p.campaign_id && touched.some(k => ['campaign_name', 'objective', 'geographies', 'industries'].includes(k)))
        await deps.updateCampaign(p.campaign_id, { name: p.campaign_name, description: p.objective || p.prompt, target_geography: p.geographies, target_industries: p.industries }).catch(() => {});
      if (touched.includes('named_people') && p.status === 'launched' && p.campaign_id && deps.addNamedPeople && p.named_people?.length) {
        await deps.addNamedPeople(p.campaign_id, p.named_people);
        const a: any = (p as any).autopilot; if (a?.done) a.done = { ...a.done, profiles: false, linkedin_web: false, write: false };   // the new people get looked up and written too
      }
      if (touched.includes('named_companies') && p.status === 'launched' && p.campaign_id && deps.addNamedCompanies && p.named_companies?.length && !p.named_people?.length) {
        await deps.addNamedCompanies(p.campaign_id, p.named_companies, p.geographies);
        const a: any = (p as any).autopilot; if (a?.done) a.done = { ...a.done, people: false, profiles: false, write: false };
      }
      let emails = { unsent: 0, updated: 0, ids: [] as string[] };
      if (Object.keys(ch.email).length) {
        if (!p.campaign_id || !deps.setEmailSettings) ch.not_done.push('Email changes need a launched campaign.');
        else {
          emails = await deps.setEmailSettings(p.campaign_id, ch.email, host);
          if (ch.email.cta_text) applied.push(`button text: ${ch.email.cta_text}`);
          if (ch.email.cta_url) applied.push(`button link: ${ch.email.cta_url}`);
          if ('style_note' in ch.email) applied.push(ch.email.style_note ? `email writing: ${ch.email.style_note}` : 'email writing instructions cleared');
        }
      } else if (p.campaign_id && deps.setEmailSettings) emails = await deps.setEmailSettings(p.campaign_id, {}, host);
      (p as any).changes = [...((p as any).changes || []), { at: now(), by: user(req), instruction: instruction.slice(0, 500), applied }].slice(-30);
      p.updated_at = now(); await saveAll(plans);
      deps.log?.('AI ABM Manager: changed by prompt', `${p.id}: ${instruction.slice(0, 200)} -> ${applied.join('; ') || 'nothing'}`).catch(() => {});
      res.json({ plan: p, applied, not_done: ch.not_done, summary: ch.summary, rewrite_suggested: ch.rewrite_emails && emails.unsent > 0, unsent_emails: emails.unsent, unsent_ids: emails.ids, emails_updated: emails.updated });
    } catch (e: any) { fail(res, e, 502); }
  });

  // 3. Launch: creates the campaign + workflow and queues the first stage. Needs an approver name.
  app.post('/api/abm-manager/plans/:id/launch', async (req, res) => {
    try {
      const approver = String(req.body?.approver || '').trim();
      if (!approver) return res.status(400).json({ error: true, message: 'Enter your name as the approver.' });
      const plans = await all(); const i = plans.findIndex(x => x.id === req.params.id);
      if (i < 0) return res.status(404).json({ error: true, message: 'Plan not found' });
      const p = plans[i];
      if (p.status !== 'draft') return res.status(409).json({ error: true, message: 'This plan was already launched.' });
      const named = p.named_people || [];
      const cos = named.length ? [] : (p.named_companies || []);
      if (!p.geographies.length && !named.length && !cos.length) { p.geographies = [DEFAULT_GEO()]; if (!p.defaulted.includes('geographies')) p.defaulted.push('geographies'); }
      const wf = await deps.createWorkflow(goalFromPlan(p), p.geographies.join(', '));
      await deps.linkWorkflow(wf.id, p.id);
      if (wf.campaign_id) await deps.updateCampaign(wf.campaign_id, { name: p.campaign_name, description: p.objective || p.prompt, target_geography: p.geographies, target_industries: p.industries, abm_plan_id: p.id }).catch(() => {});
      p.status = 'launched'; p.workflow_id = wf.id; p.campaign_id = wf.campaign_id || null; p.launched_by = approver; p.launched_at = now(); p.updated_at = now();
      await saveAll(plans);
      // Named people: they go straight into the campaign; the company and people search does not run.
      if (named.length && wf.campaign_id && deps.addNamedPeople) await deps.addNamedPeople(wf.campaign_id, named);
      // Named companies: they become the campaign's company list; no market research or company search runs.
      else if (cos.length && wf.campaign_id && deps.addNamedCompanies) await deps.addNamedCompanies(wf.campaign_id, cos, p.geographies);
      else await deps.startWorkflow(wf.id);
      deps.log?.('AI ABM Manager: campaign launched', `${p.id} -> ${wf.id} by ${approver}`).catch(() => {});
      res.status(202).json({ plan: p });
    } catch (e: any) { fail(res, e); }
  });

  app.delete('/api/abm-manager/plans/:id', async (req, res) => {
    try {
      const plans = await all(); const p = plans.find(x => x.id === req.params.id);
      if (!p) return res.status(404).json({ error: true, message: 'Plan not found' });
      if (p.status === 'cancelled') return res.json({ plan: p });
      // A launched campaign is stopped and removed from this list and from the dashboard numbers. Its companies,
      // people, emails and sent-email history stay in the database (they are never erased from here).
      if (p.status === 'launched') {
        if (req.query.confirm !== 'true' && req.body?.confirm !== true) return res.status(400).json({ error: true, message: 'Confirm to delete a launched campaign.' });
        if (p.workflow_id) await deps.cancelWorkflow?.(p.workflow_id).catch(() => {});
      }
      if (p.campaign_id) await deps.deleteCampaign?.(p.campaign_id).catch(() => {});
      p.status = 'cancelled'; (p as any).deleted_at = now(); (p as any).deleted_by = user(req); p.updated_at = now(); await saveAll(plans);
      deps.log?.('AI ABM Manager: plan deleted', `${p.id}: ${p.campaign_name}`).catch(() => {});
      res.json({ plan: p });
    } catch (e: any) { fail(res, e); }
  });
}
