import { matchTitle } from './campaignFlow.js';
import { findDeckForProduct } from './productDecks.js';
import { allowedLinks, sanitizeLinks } from './knowledgeBase.js';
// Connected ABM workflow (the handwritten flow):
// research → ICP → companies → intelligence → people/LinkedIn → FITMENT → assets → emails → campaign prep → tracking.
// Each stage reads the previous stage's saved output; gates wait for the user. Stage functions are
// also exposed to the existing agent tool registry (executeAgentTool) — there is no second agent.
import crypto from 'crypto';
import { MIN_COMPANIES, MIN_EMPLOYEES, clampCompanies, minEmployeesFrom } from './abmManager.js';
import type { Express, Request, Response } from 'express';

type Store = { getCollection<T = any>(c: string): Promise<T[]>; setCollection<T = any>(c: string, items: T[]): Promise<void> };

export interface AiResult { errors?: string; text: string; citations: { source_url: string; source: string; publication_date?: string; snippet?: string }[]; provider?: string; model?: string; fallback?: boolean }
export interface WorkflowDeps {
  ai: (prompt: string, opts: { search: boolean; json: boolean; geography?: string }) => Promise<AiResult>;
  apolloOrgs: (filters: any) => Promise<any>;
  /** Claude company search (no Apollo credits); used for company discovery when set. */
  /** The AI ABM Manager plan this workflow runs for (company count, size, filters), when there is one. */
  planFor?: (planId: string) => Promise<any | null>;
  aiCompanies?: { configured: () => boolean; provider?: () => string | null; find: (q: { products: string[]; industries: string[]; geographies: string[]; target: number; minEmployees: number; exclude: string[]; businessModels?: string[]; criteria?: string[]; brief?: string; timeBudgetMs?: number }) => Promise<{ companies: any[]; dropped: any[]; searches: number; model: string; provider?: string; short?: boolean }> };
  apolloPeople: (filters: any) => Promise<any>;
  apolloMatchPerson: (apolloPersonId: string) => Promise<any>;
  kbSearch: (q: string, opts: { limit?: number; solution?: string }) => Promise<any[]>;
  solutions: () => any[];                                  // the full official catalogue (18)
  solutionUrls: { url: string; product: string; category: string }[];
  classifyRole: (title: string) => string;
  playbooks: Record<string, { label: string; focus: string[]; tone: string; ctas: string[] }>;
  consumeApproval: (approvalId: string, kind: any, refId: string, hash: string) => Promise<any>;
  createApproval: (a: any) => Promise<any>;
  prepareMailchimpDraft: (input: any) => Promise<any>;
  mcReport: (campaignId: string) => Promise<any>;
  saveEmailDrafts?: (drafts: any[]) => Promise<void>;
  log?: (e: { action: string; status: string; details: string; workflow_id: string }) => Promise<void>;
  ensureCampaign?: (goal: string, geography: string, campaignId?: string) => Promise<string>;
  sync?: (stage: string, w: WorkflowRun) => Promise<void>;
  /** When set, each stage runs as its own background job and the next stage is queued, not run inline. */
  enqueue?: (workflowId: string, stage: string, input?: any) => Promise<void>;
  /** Cancels this workflow's queued jobs (used by cancel). */
  cancelQueued?: (workflowId: string) => Promise<void>;
  /** True for temporary problems (quota, network) that should be retried automatically. */
  isTemporary?: (e: any) => boolean;
}
/** Thrown when a stage hit a temporary problem and its job should be retried later. */
export class StageRetryLater extends Error {}

export const STAGES = [
  { key: 'research', label: 'Market intelligence', gate: false },
  { key: 'icp', label: 'ICP & target roles', gate: true },
  { key: 'companies', label: 'Company discovery (AI web search, 50 to 2000 companies, 100+ employees)', gate: true },
  { key: 'people', label: 'Decision-makers & LinkedIn', gate: true },
  { key: 'intelligence', label: 'Target account intelligence & scoring', gate: false },
  { key: 'fitment', label: 'mFilterIt solution fitment', gate: false },
  { key: 'assets', label: 'Products, assets & content matching', gate: false },
  { key: 'emails', label: 'Personalized 4-email sequences', gate: true },
  { key: 'campaign', label: 'Design & Mailchimp drafts', gate: true },
  { key: 'tracking', label: 'CTA & performance tracking', gate: false }
] as const;
type StageKey = typeof STAGES[number]['key'];
type StageStatus = 'pending' | 'in_progress' | 'completed' | 'failed' | 'requires_approval' | 'blocked';
interface StageState { key: StageKey; status: StageStatus; started_at?: string; finished_at?: string; error?: string | null; output?: any; approved_by?: string | null; approved_at?: string | null; notes?: string[] }
export interface WorkflowRun { id: string; campaign_id?: string; goal: string; geography: string; created_at: string; updated_at: string; stages: StageState[]; running: boolean; paused?: boolean; cancelled?: boolean; plan_id?: string; source?: string }
const RUNNING_STALE_MS = 15 * 60_000; // a 'running' flag older than this was left by a stopped server

const COLL = 'abm_workflows';
const now = () => new Date().toISOString();
const sha = (x: any) => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const parseJson = (t: string) => { try { const m = t.match(/\{[\s\S]*\}|\[[\s\S]*\]/); return JSON.parse(m ? m[0] : t); } catch { return null; } };
// Same page even if one copy has "www.", a trailing slash or a #fragment.
export const urlKey = (u?: string) => { try { const x = new URL(String(u)); return (x.hostname.replace(/^www\./, '') + x.pathname.replace(/\/+$/, '') + x.search).toLowerCase(); } catch { return String(u || '').trim().toLowerCase(); } };
const citedSet = (cits: { source_url: string }[]) => { const m = new Map<string, string>(); for (const c of cits || []) if (c?.source_url) m.set(urlKey(c.source_url), c.source_url); return m; };
/** Runs fn over items, at most `limit` at a time, keeping the input order. */
async function mapLimit<T, R>(items: T[], limit: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length); let next = 0;
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i]); } }));
  return out;
}
// How many AI calls one stage runs at the same time (company research, solution matching, emails).
// Was 4 (and 1 for solution matching); 8 cuts a 50-company stage to about a third of the time. ABM_AI_CONCURRENCY overrides.
const AI_PARALLEL = Math.max(1, Math.min(16, Number(process.env.ABM_AI_CONCURRENCY) || 8));
const INTEL_CACHE = 'company_research_cache';
const INTEL_CACHE_DAYS = 14;
const domainOf = (u?: string) => { if (!u) return null; try { return new URL(u.startsWith('http') ? u : `https://${u}`).hostname.replace(/^www\./, ''); } catch { return null; } };

export function createWorkflowEngine(store: Store, deps: WorkflowDeps) {
  const load = async (id: string) => (await store.getCollection<WorkflowRun>(COLL)).find(w => w.id === id) || null;
  const save = async (w: WorkflowRun) => {
    w.updated_at = now();
    const all = await store.getCollection<WorkflowRun>(COLL);
    const i = all.findIndex(x => x.id === w.id); if (i >= 0) all[i] = w; else all.push(w);
    await store.setCollection(COLL, all);
  };
  const st = (w: WorkflowRun, k: StageKey) => w.stages.find(s => s.key === k)!;
  const out = (w: WorkflowRun, k: StageKey) => st(w, k).output;
  const aiJson = async (prompt: string, search: boolean, geography?: string) => {
    const writing = /"emails"\s*:\s*\[/.test(prompt); // email sequences use the stronger writing model
    const r = await deps.ai(prompt, { search, json: true, geography, writing } as any);
    if (r.fallback) throw new Error(`AI unavailable — ${r.errors || 'no detail'}. Check /api/health/ai.`);
    const data = parseJson(r.text);
    if (!data) throw new Error('AI response was not valid JSON.');
    return { data, citations: r.citations || [], provider: r.provider, model: r.model };
  };

  // ------------------------------------------------------------------ stage implementations
  const research = async (w: WorkflowRun) => {
    const topics = [
      { key: 'market', q: `Current state of the ${w.goal} market in ${w.geography}: size, growth drivers, digital advertising and customer-acquisition trends. Cite recent sources.` },
      { key: 'competitors', q: `Who are the main competitors and leading companies relevant to: "${w.goal}" in ${w.geography}? For each: positioning, products, notable strengths. Also note vendors that compete with mFilterIt (ad fraud, brand safety, brand protection) in this market.` },
      { key: 'campaigns', q: `Recent publicly reported marketing and advertising campaigns by leading companies relevant to "${w.goal}" in ${w.geography} (launches, festive/sale campaigns, celebrity ads, performance-marketing pushes). Only publicly reported campaigns with sources.` },
      { key: 'news', q: `Latest industry news (last 90 days) relevant to "${w.goal}" in ${w.geography}: funding, regulation, fraud incidents, ad-fraud or counterfeit or scam reports, leadership changes.` }
    ];
    const findings: any[] = []; const notes: string[] = []; let dropped = 0;
    // All four topics are researched at the same time (was one after another).
    await Promise.all(topics.map(async (t) => {
      try {
        const r = await deps.ai(`${t.q}\nReturn JSON: {"items":[{"title":"","summary":"","implication":"what this means for mFilterIt (ad fraud, brand safety, brand protection, scams)","entity":"company or topic","date":"YYYY-MM-DD or null","source_url":"exact URL you used"}]}. Only include items backed by a source you actually retrieved.`, { search: true, json: true, geography: w.geography });
        if (r.fallback) throw new Error(`AI unavailable — ${r.errors || 'no detail'}`);
        const items = (parseJson(r.text)?.items || []) as any[];
        const cited = citedSet(r.citations);
        // Keep only findings whose URL was really returned by the web search.
        for (const it of items) {
          const src = it.source_url ? cited.get(urlKey(it.source_url)) || null : null;
          if (!src) { dropped++; continue; }
          findings.push({ topic: t.key, title: it.title, summary: it.summary, implication: it.implication || null, entity: it.entity, published_at: it.date || null, source_url: src, retrieved_at: now() });
        }
        if (!r.citations.length) notes.push(`${t.key}: provider ${r.provider || '?'} returned no search citations, so its claims were discarded.`);
      } catch (e: any) { notes.push(`${t.key}: ${e.message}`); }
    }));
    const order = topics.map(t => t.key); findings.sort((a, b) => order.indexOf(a.topic) - order.indexOf(b.topic));
    if (dropped) notes.push(`${dropped} AI claims were discarded because their URL was not among the search results actually retrieved.`);
    // Ad libraries: report access honestly + give manual links.
    const competitors = Array.from(new Set(findings.filter(f => f.topic === 'competitors' || f.topic === 'campaigns').map(f => f.entity).filter(Boolean))).slice(0, 10);
    const ad_library_links = competitors.map(c => ({
      entity: c,
      meta_ad_library: `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=${w.geography.toLowerCase() === 'india' ? 'IN' : 'ALL'}&q=${encodeURIComponent(c)}`,
      google_ads_transparency: `https://adstransparency.google.com/?region=${w.geography.toLowerCase() === 'india' ? 'IN' : 'anywhere'}&query=${encodeURIComponent(c)}`
    }));
    notes.push('Meta Ad Library API only exposes political/issue ads (and EU-delivered ads); commercial ads in most markets and Google Ads Transparency Center have no public API, so they are linked for manual review rather than scraped.');
    if (!findings.length) throw Object.assign(new Error('No research findings with verifiable sources were returned.'), { notes });
    let analysis: any = null;
    try {
      const { data } = await aiJson(`You are mFilterIt's ABM strategist. Using ONLY these sourced findings (cite by [n]), answer for "${w.goal}" in ${w.geography}.
Findings:\n${findings.map((f, i) => `[${i}] (${f.topic}) ${f.title}: ${f.summary} — ${f.source_url}`).join('\n').slice(0, 14000)}
mFilterIt solutions: ${deps.solutions().map((s: any) => s.product_name).join('; ')}
Return JSON: {"whats_happening":"","opportunity_for_mfilterit":"","why_target_this_market":"","benefits_of_pitching":[""],"risks":[""],"pitch_angle":"","solution_demand":[{"solution":"exact name","reason":"","finding_refs":[0]}],"companies_with_buying_opportunity":[{"company":"","reason":"","finding_refs":[0]}]}
Only name companies that appear in the findings. Every claim must cite finding_refs.`, false);
      const ok = (refs: any) => Array.isArray(refs) && refs.some((i: number) => findings[i]);
      analysis = {
        ...data,
        solution_demand: (data.solution_demand || []).filter((x: any) => ok(x.finding_refs)).map((x: any) => ({ ...x, sources: x.finding_refs.map((i: number) => findings[i]?.source_url).filter(Boolean) })),
        companies_with_buying_opportunity: (data.companies_with_buying_opportunity || []).filter((x: any) => ok(x.finding_refs)).map((x: any) => ({ ...x, sources: x.finding_refs.map((i: number) => findings[i]?.source_url).filter(Boolean) }))
      };
    } catch (e: any) { notes.push(`Strategic summary not generated: ${e.message}`); }
    return { findings, analysis, ad_library_links, notes };
  };

  const icp = async (w: WorkflowRun) => {
    const r = out(w, 'research');
    const { data } = await aiJson(`Using ONLY these research findings, draft an ICP for an mFilterIt ABM campaign. Goal: "${w.goal}", geography: ${w.geography}.
Findings: ${JSON.stringify(r.findings.map((f: any) => ({ t: f.topic, title: f.title, s: f.summary, url: f.source_url }))).slice(0, 12000)}
mFilterIt solutions: ${deps.solutions().map((s: any) => s.product_name).join('; ')}
Strategic summary: ${JSON.stringify(r.analysis || {}).slice(0, 4000)}
Return JSON: {"segments":[{"name":"","ideal_company_profile":"","industry":"","geography":"","characteristics":[],"technology":[],"marketing_activity":"","buying_opportunity":"","expected_benefit":"","risk":"","reason":"","decision":"TARGET|REVIEW|DO NOT TARGET","evidence_urls":[]}],
"industries":[],"geographies":[],"employee_ranges":["e.g. 201,5000"],"revenue_range":null,"business_models":[],"products_services":[],"business_challenges":[{"challenge":"","evidence_url":""}],"departments":[],"job_titles":[],"seniorities":["c_suite","vp","head","director"],"keywords":[],"excluded":[]}
Give 2-5 segments and classify each. The top-level filters must describe the TARGET segments only (they drive Apollo search).`, false);
    return { ...data, generated_at: now() };
  };

  const companies = async (w: WorkflowRun) => {
    const icpOut = out(w, 'icp');
    // AI web search first (OpenAI, or Gemini): the plan's number of companies (50 to 2000) with its size, no Apollo credits.
    if (deps.aiCompanies?.configured()) {
      const plan = w.plan_id && deps.planFor ? await deps.planFor(w.plan_id).catch(() => null) : null;
      const target = clampCompanies(plan?.company_count), minEmployees = plan ? minEmployeesFrom(plan.company_size) : MIN_EMPLOYEES;
      // A background job, so it may take longer than one click: about 1 minute per 100 companies, at most 12 minutes (a job running 15+ minutes is picked up again, JOB_STALE_MIN).
      const r = await deps.aiCompanies.find({ products: plan?.preferred_products || [], industries: plan?.industries?.length ? plan.industries : icpOut.industries || [], geographies: plan?.geographies?.length ? plan.geographies : icpOut.geographies?.length ? icpOut.geographies : [w.geography],
        target, minEmployees, exclude: [], businessModels: plan?.business_models || [], criteria: plan?.company_criteria || [], brief: plan ? String(plan.prompt || plan.objective || '').slice(0, 800) : w.goal.slice(0, 800),
        timeBudgetMs: Math.min(12 * 60_000, Math.max(60_000, Math.ceil(target / 100) * 60_000)) });
      const orgs = r.companies.map((c: any) => ({ apollo_id: null, name: c.name, website: c.website, domain: c.domain, industry: c.industry, location: c.country, employees: c.employees,
        linkedin_url: null, description: c.reason, source: `${r.provider || 'AI'} web search`, source_url: c.source_url, employee_source_url: c.employee_source_url }));
      if (!orgs.length) throw new Error(`${r.provider || 'AI'} found no companies with ${minEmployees}+ employees and a source for this ICP. Widen the ICP industries or region and retry.`);
      return { companies: orgs, found_by: r.provider || 'AI', target, short: orgs.length < target, selected: [] as string[] };
    }
    const res = await deps.apolloOrgs({
      industry: (icpOut.industries || [])[0] || '', industries: icpOut.industries || [], keyword: (icpOut.keywords || []).slice(0, 3).join(' '),
      locations: icpOut.geographies?.length ? icpOut.geographies : [w.geography], scope: 'country',
      employee_ranges: icpOut.employee_ranges, per_page: 25, max_pages: 1
    });
    const orgs = (res.organizations || []).map((o: any) => ({
      apollo_id: o.id || o.apollo_organization_id, name: o.name || o.company_name, website: o.website_url || o.website || null,
      domain: o.primary_domain || domainOf(o.website_url || o.website), industry: o.industry || null,
      location: [o.city, o.state, o.country].filter(Boolean).join(', ') || o.location || null,
      employees: o.estimated_num_employees ?? o.employee_count ?? null, linkedin_url: o.linkedin_url || null,
      description: o.short_description || o.description || null, source: 'Apollo organization search'
    })).filter((o: any) => o.name);
    if (!orgs.length) throw new Error(res.notice || res.error_message || 'No AI is connected for company search (add an OpenAI key in Settings → Integrations → All tools), so Apollo was searched instead, and Apollo found no companies for this ICP. Add the key, widen the ICP industries or region, or name the companies in the prompt, then retry.');
    return { companies: orgs, apollo_total: res.pagination?.total_entries ?? res.total_organizations ?? orgs.length, selected: [] as string[] };
  };

  const selectedCompanies = (w: WorkflowRun) => {
    const o = out(w, 'companies'); return (o.companies || []).filter((c: any) => (o.selected || []).includes(c.apollo_id || c.domain || c.name));
  };

  const intelligenceFor = async (c: any, geography: string) => {
    const r = await deps.ai(`Research the company ${c.name}${c.domain ? ` (${c.domain})` : ''}, ${geography}. Use its official website and recent news.
Return JSON: {"description":"","sector":"","products_services":[],"business_model":"","marketing_activity":[{"item":"","source_url":"","date":null}],"competitors":[],"public_campaigns_and_ads":[{"item":"","source_url":"","date":null}],"latest_news":[{"headline":"","source_url":"","date":null}],"possible_challenges":[{"challenge":"","basis":"fact|inference","source_url":""}],"buying_signals":[{"signal":"","source_url":"","date":null}],"opportunities":[""],"account_score":0,"score_breakdown":[{"factor":"","points":0,"evidence_url":""}],"decision":"TARGET|REVIEW|DO NOT TARGET","decision_reason":""}
Mark a challenge "inference" unless a source states it. Do not claim ad fraud just because they advertise.\nScore 0-100 for fit with mFilterIt using only sourced factors; TARGET >= 65, REVIEW 40-64, DO NOT TARGET < 40.`, { search: true, json: true, geography });
    if (r.fallback) throw new Error(`AI unavailable — ${r.errors || 'no detail'}`);
    const data = parseJson(r.text);
    if (!data) throw new Error('AI response was not valid JSON');
    const citedMap = citedSet(r.citations);
    const fix = (u: any) => (u ? citedMap.get(urlKey(u)) || null : null);
    const cited = { has: (u: any) => !!fix(u) };
    const keepCited = (arr: any[] = []) => arr.filter(x => fix(x.source_url)).map(x => ({ ...x, source_url: fix(x.source_url) }));
    const out: any = {
      company: c.name, domain: c.domain, ...data,
      marketing_activity: keepCited(data.marketing_activity), public_campaigns_and_ads: keepCited(data.public_campaigns_and_ads), latest_news: keepCited(data.latest_news),
      buying_signals: keepCited(data.buying_signals),
      // Score only counts factors backed by a retrieved source.
      score_breakdown: (data.score_breakdown || []).filter((f: any) => cited.has(f.evidence_url)).map((f: any) => ({ ...f, evidence_url: fix(f.evidence_url) })),
      possible_challenges: (data.possible_challenges || []).map((x: any) => ({ ...x, basis: cited.has(x.source_url) ? x.basis : 'inference', source_url: fix(x.source_url) })),
      sources: r.citations, provider: r.provider, model: r.model, researched_at: now()
    };
    const pts = (out.score_breakdown || []).reduce((t: number, f: any) => t + (Number(f.points) || 0), 0);
    out.account_score = Math.max(0, Math.min(100, pts));
    out.decision = out.account_score >= 65 ? 'TARGET' : out.account_score >= 40 ? 'REVIEW' : 'DO NOT TARGET';
    out.decision_reason = data.decision_reason || '';
    return out;
  };
  const intelligence = async (w: WorkflowRun) => {
    const sel = selectedCompanies(w); const records: any[] = []; const failures: any[] = [];
    // Reuse research done in the last 14 days for the same company (no new AI call), and research the
    // rest several at a time (AI_PARALLEL) instead of one after another.
    const cache = await store.getCollection<any>(INTEL_CACHE).catch(() => [] as any[]);
    const keyOf = (c: any) => String(c.domain || c.name || '').toLowerCase();
    const fresh = (x: any) => x && Date.now() - Date.parse(x.researched_at || 0) < INTEL_CACHE_DAYS * 86_400_000;
    const added: any[] = []; let reused = 0;
    const results = await mapLimit(sel, AI_PARALLEL, async (c: any) => {
      const hit = cache.find(x => x.key === keyOf(c) && fresh(x.record));
      if (hit) { reused++; return { ok: true, rec: { ...hit.record, reused_from: hit.record.researched_at } }; }
      try { const rec = await intelligenceFor(c, w.geography); added.push({ id: keyOf(c), key: keyOf(c), record: rec }); return { ok: true, rec }; }
      catch (e: any) { return { ok: false, err: { company: c.name, error: e.message } }; }
    });
    for (const r of results) r.ok ? records.push((r as any).rec) : failures.push((r as any).err);
    if (added.length) {
      const keys = new Set(added.map(a => a.key));
      await store.setCollection(INTEL_CACHE, [...cache.filter(x => !keys.has(x.key)), ...added]).catch(() => {});
    }
    if (!records.length) throw new Error(`Company research failed for all companies: ${failures.map(f => `${f.company}: ${f.error}`).join('; ')}`);
    return { records, failures, reused_from_saved: reused };
  };

  const people = async (w: WorkflowRun) => {
    const icpOut = out(w, 'icp'); const sel = selectedCompanies(w);
    const domains = sel.map((c: any) => c.domain).filter(Boolean);
    if (!domains.length) throw new Error('Selected companies have no domains for Apollo people search.');
    const res = await deps.apolloPeople({ domains, titles: icpOut.job_titles || [], seniorities: icpOut.seniorities || [], per_page: 10 });
    if (res.status === 'access_issue') throw new Error(res.notice);
    const list = (res.people || []).filter((p: any) => p.full_name && p.current_job_title).map((p: any) => ({
      id: p.id, apollo_person_id: p.apollo_person_id, full_name: p.full_name, name_obfuscated: !!p.name_obfuscated,
      title: p.current_job_title, role_group: deps.classifyRole(p.current_job_title), department: p.department, seniority: p.seniority,
      company: p.company_name, company_domain: p.company_domain, location: p.location,
      linkedin_url: p.professional_profile_url && /^https?:\/\/([a-z]+\.)?linkedin\.com\/in\//i.test(p.professional_profile_url) ? p.professional_profile_url : null,
      linkedin_source: p.professional_profile_url ? 'Apollo' : null,
      email: p.email || null, email_status: p.verification_status, has_email: !!p.has_email
    }));
    // Strict ICP: Apollo can return similar titles; only people whose title matches an ICP title are kept.
    const icpTitles: string[] = icpOut.job_titles || [];
    if (icpTitles.length) { const before = list.length; for (let i = list.length - 1; i >= 0; i--) if (!matchTitle(list[i].title, icpTitles)) list.splice(i, 1);
      if (before && !list.length) throw new Error(`Apollo returned ${before} people, but none has a job title from the ICP (${icpTitles.slice(0, 6).join(', ')}). Nobody outside the ICP is selected.`); }
    if (!list.length) throw new Error('Apollo returned no people with a name and title for the selected companies and ICP titles.');
    return { people: list, selected: [] as string[], enrichment: null };
  };
  const selectedPeople = (w: WorkflowRun) => { const o = out(w, 'people'); return (o.people || []).filter((p: any) => (o.selected || []).includes(p.id)); };

  // Per-company fitment against the full catalogue; reused by the classic Company Research page.
  const fitmentFor = async (rec: any, roles: string[]) => {
    const catalogue = deps.solutions().map((s: any) => ({ id: s.product_id || s.id, name: s.product_name, pillar: s.trust_pillar, description: s.description, use_cases: s.use_cases, industries: s.target_industries, capabilities: s.capabilities }));
    const evidence = [...(rec.marketing_activity || []), ...(rec.public_campaigns_and_ads || []), ...(rec.latest_news || []).map((n: any) => ({ item: n.headline, source_url: n.source_url })), ...(rec.buying_signals || []).map((n: any) => ({ item: n.signal, source_url: n.source_url })), ...(rec.possible_challenges || []).filter((c: any) => c.source_url).map((c: any) => ({ item: c.challenge, source_url: c.source_url })), ...(rec.extra_evidence || [])];
    const { data } = await aiJson(`Decide which mFilterIt solutions fit ${rec.company}. Compare against ALL ${catalogue.length} solutions.
Company: ${JSON.stringify({ description: rec.description, sector: rec.sector, products: rec.products_services, model: rec.business_model, challenges: rec.possible_challenges }).slice(0, 4000)}
Evidence list (index: item — url): ${evidence.map((e: any, i: number) => `[${i}] ${e.item} — ${e.source_url}`).join('\n').slice(0, 5000) || 'none'}
Selected decision-makers: ${roles.join('; ') || 'none selected'}
Solutions: ${JSON.stringify(catalogue).slice(0, 20000)}
Return JSON: {"recommendations":[{"solution_id":"","solution":"exact name from list","why":"","challenge_addressed":"","why_suitable_prospect":"","strongest_benefit":"","pitch_angle":"","target_roles":[],"evidence_indexes":[0],"confidence":"high|medium|low"}],"not_recommended_reason":""}
Order by fit: the first is the best fit, the rest are alternatives. Recommend at most 3. Every recommendation MUST cite at least one evidence index; if none supports a solution, do not recommend it.`, false);
    const names = new Set(catalogue.map(c => c.name));
    const recs = (data.recommendations || []).filter((x: any) => names.has(x.solution) && Array.isArray(x.evidence_indexes) && x.evidence_indexes.some((i: number) => evidence[i]))
      .map((x: any) => ({ ...x, evidence: x.evidence_indexes.map((i: number) => evidence[i]).filter(Boolean), solution_url: deps.solutionUrls.find(u => u.product === x.solution)?.url || null }));
    return { company: rec.company, domain: rec.domain, account_score: rec.account_score, account_decision: rec.decision, solutions_considered: catalogue.length, best_fit: recs[0] || null, alternatives: recs.slice(1), recommendations: recs, dropped_without_evidence: (data.recommendations || []).length - recs.length, note: recs.length ? null : (data.not_recommended_reason || 'No solution had supporting evidence.') };
  };
  const fitment = async (w: WorkflowRun) => {
    const intel = out(w, 'intelligence').records; const ppl = selectedPeople(w);
    // Every company is matched at the same time (AI_PARALLEL at once); this used to run one company after another.
    const results = await mapLimit(intel as any[], AI_PARALLEL, async (rec: any) => {
      const roles = Array.from(new Set(ppl.filter((p: any) => p.company === rec.company || p.company_domain === rec.domain).map((p: any) => `${p.title} (${p.role_group})`))) as string[];
      return fitmentFor(rec, roles);
    });
    return { companies: results };
  };

  const assetsFor = async (company: string, r: any, roleGroups: string[]) => {
    return Promise.all((roleGroups.length ? roleGroups : ['other']).map(async (g) => {
      const focus = deps.playbooks[g]?.focus.join(' ') || '';
      const hits = await deps.kbSearch(`${r.solution} ${r.challenge_addressed} ${focus}`, { limit: 4, solution: r.solution });
      return {
        company, solution: r.solution, role_group: g,
        product_page: r.solution_url ? { title: r.solution, url: r.solution_url, why: 'Official solution page for the recommended solution' } : null,
        content: hits.map((h: any) => ({ title: h.title, type: h.content_type, url: h.canonical_url || null, location: h.location, doc_id: h.doc_id, why: `Matches "${r.solution}" and ${deps.playbooks[g]?.label || g} priorities (score ${h.score})`, excerpt: h.text.slice(0, 300) }))
      };
    }));
  };

  const assets = async (w: WorkflowRun) => {
    const fit = out(w, 'fitment').companies; const ppl = selectedPeople(w);
    const jobs = (fit as any[]).flatMap((f: any) => (f.recommendations || []).map((r: any) => ({ f, r })));
    // Knowledge Base lookups run several at a time (were one after another); order is kept.
    const items: any[] = (await mapLimit(jobs, AI_PARALLEL, async ({ f, r }: any) => {
      const groups = Array.from(new Set(ppl.filter((p: any) => p.company === f.company || p.company_domain === f.domain).map((p: any) => p.role_group))) as string[];
      return assetsFor(f.company, r, groups);
    })).flat();
    const empty = items.filter(i => !i.content.length).length;
    return { matches: items, note: empty ? `${empty} company/solution/role combinations had no Knowledge Base content — upload DAG files or sync mfilterit.com.` : null };
  };

  const sequenceFor = async (w: WorkflowRun, p: any) => {
    const intel = out(w, 'intelligence').records.find((r: any) => r.company === p.company || r.domain === p.company_domain);
    const fit = out(w, 'fitment').companies.find((f: any) => f.company === p.company || f.domain === p.company_domain);
    const rec0 = fit?.recommendations.find((r: any) => (r.target_roles || []).join(' ').toLowerCase().includes(p.role_group)) || fit?.recommendations[0];
    const a = rec0 ? (out(w, 'assets').matches.find((m: any) => m.company === p.company && m.solution === rec0.solution && m.role_group === p.role_group) || { content: [] }) : { content: [] };
    return sequenceFromContext(p, intel, fit, a.content);
  };
  // Builds a 4-email sequence from saved records; reused by the classic Email Drafts flow.
  const sequenceFromContext = async (p: any, intel: any, fit: any, assetContent: any[]) => {
    const rec = fit?.recommendations?.find((r: any) => (r.target_roles || []).join(' ').toLowerCase().includes(p.role_group)) || fit?.recommendations?.[0];
    if (!rec) throw new Error(`No evidence-backed solution for ${p.company}; run research and fitment first.`);
    const a = { content: assetContent || [] };
    const pb = deps.playbooks[p.role_group] || deps.playbooks.other;
    const { data, provider, model } = await aiJson(`Write a 4-email outreach sequence to ${p.full_name}, ${p.title} at ${p.company}.
Role group: ${pb.label}. Priorities: ${pb.focus.join('; ')}. Tone: ${pb.tone}. CTA options: ${pb.ctas.join(' | ')}.
Company intelligence (only facts you may use): ${JSON.stringify({ d: intel?.description, sector: intel?.sector, products: intel?.products_services, news: intel?.latest_news, campaigns: intel?.public_campaigns_and_ads, challenges: intel?.possible_challenges }).slice(0, 5000)}
Recommended solution: ${rec.solution} — why: ${rec.why}; challenge: ${rec.challenge_addressed}; page: ${rec.solution_url}
Approved content to reference (cite only these, by number): ${a.content.map((c: any, i: number) => `[A${i + 1}] ${c.title} (${c.type}) ${c.url || ''}: ${c.excerpt}`).join('\n') || 'none — do not mention case studies or statistics'}
Emails: 1 introduction, 2 first follow-up (day 3), 3 insight or case-study follow-up (day 7, only use [A#] content), 4 final follow-up (day 14).
Links: you may only use these exact URLs: ${[rec.solution_url, ...a.content.map((c: any) => c.url)].filter(Boolean).join(' , ') || 'none'}. Put at most one link in each email, written as the plain full URL, and put the URL of the page that email talks about in "link_url". Never write any other URL.
Rules: no invented facts, metrics, customers or prior conversations; inferences phrased as questions; 60-140 words each.
Return JSON: {"emails":[{"step":1,"type":"introduction","delay_days":0,"subject":"","body":"","cta":"","link_url":"","asset_refs":["A1"]}]}`, false);
    const allowed = allowedLinks([rec.solution_url, ...a.content.map((c: any) => c.url)]);
    const emails = (data.emails || []).filter((e: any) => e.subject && e.body).slice(0, 4).map((e: any) => {
      // Link for the button: the page the email references, else the official solution page.
      const ref = (e.asset_refs || []).map((r: string) => a.content[Number(String(r).replace(/\D/g, '')) - 1]?.url).find(Boolean);
      const link = sanitizeLinks(String(e.link_url || ''), allowed).trim() || ref || rec.solution_url || null;
      return { ...e, body: sanitizeLinks(e.body, allowed), cta: sanitizeLinks(e.cta || '', allowed), link_url: link };
    });
    if (emails.length < 4) throw new Error(`AI returned ${emails.length}/4 usable emails for ${p.full_name}.`);
    // Product deck from your Google Drive, checked live now. Only its link is added (to the intro and the
    // insight/case-study email) — nothing is uploaded. Shown for review before anything is sent.
    let deck: any = null;
    try { deck = await findDeckForProduct(store, rec.solution); } catch (e: any) { console.warn('[deck] lookup failed:', e?.message); }
    if (deck) for (const e of emails) if (e.step === 1 || e.step === 3) {
      e.body = `${e.body.trim()}\n\nHere is a short overview of ${rec.solution}: ${deck.url}`;
      Object.assign(e, { deck_url: deck.url, deck_title: deck.title });
    }
    return { person_id: p.id, account_id: p.account_id || null, person: p.full_name, title: p.title, role_group: p.role_group, company: p.company, email: p.email, solution: rec.solution, assets_used: a.content, deck, emails, status: 'draft', provider, model, generated_at: now() };
  };
  const emails = async (w: WorkflowRun) => {
    const ppl = selectedPeople(w); const seqs: any[] = []; const failures: any[] = [];
    // Written 4 at a time (was one after another); order is kept.
    const done = await mapLimit(ppl, AI_PARALLEL, async (p: any) => { try { return { seq: await sequenceFor(w, p) }; } catch (e: any) { return { err: { person: p.full_name, error: e.message } }; } });
    for (const d of done) d.seq ? seqs.push(d.seq) : failures.push((d as any).err);
    if (!seqs.length) throw new Error(`No sequences generated: ${failures.map(f => `${f.person}: ${f.error}`).join('; ')}`);
    // Mirror into the existing email_drafts records so they show in Email Drafts / Email Designer.
    if (deps.saveEmailDrafts) {
      const drafts = seqs.flatMap((q: any) => q.emails.map((e: any) => ({
        id: `drf_${w.campaign_id || w.id}_${q.person_id}_${e.step}`.replace(/[^a-zA-Z0-9_]/g, '_'), campaign_id: w.campaign_id || w.id, account_id: q.account_id || null, person_id: q.person_id,
        variant_type: `sequence_step_${e.step}`, subject: e.subject, body: e.body, cta: e.cta, link_url: e.link_url || null, deck_url: e.deck_url || null, deck_title: e.deck_title || null, deck_public: q.deck ? q.deck.anyone_with_link : null,
        personalization_reason: `${q.title} (${q.role_group}) at ${q.company}`, relevant_solution: q.solution, solution_reason: null,
        status: 'draft', version: 1, generation_run_id: w.id, created_at: now(), updated_at: now()
      })));
      try { await deps.saveEmailDrafts(drafts); } catch (e: any) { failures.push({ person: 'Email Drafts sync', error: e.message }); }
    }
    return { sequences: seqs, failures };
  };

  const htmlFor = (e: any, solutionUrl?: string) => {
    const esc = (s = '') => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const linkify = (x: string) => x.replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)]/g, (u) => `<a href="${u}" style="color:#530093;">${u}</a>`);
    const paras = esc(e.body).split(/\n\s*\n/).map(x => `<p style="margin:0 0 14px 0;">${linkify(x.replace(/\n/g, '<br>'))}</p>`).join('');
    solutionUrl = e.link_url || solutionUrl;
    return `<!DOCTYPE html><html><body style="margin:0;background:#F2EFF5;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 8px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border-radius:8px;"><tr><td style="padding:28px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#1C1726;">${paras}
${e.deck_url ? `<p style="margin:0 0 10px 0;"><a href="${e.deck_url}" style="border:1px solid #530093;color:#530093;padding:9px 18px;border-radius:6px;text-decoration:none;font-weight:bold;display:inline-block;">View the ${esc(e.deck_title ? 'deck' : 'presentation')}</a></p>` : ''}
${solutionUrl ? `<p><a href="${solutionUrl}" style="background:#530093;color:#fff;padding:11px 20px;border-radius:6px;text-decoration:none;font-weight:bold;display:inline-block;">${esc(e.cta || 'Learn more')}</a></p>` : ''}</td></tr>
<tr><td style="padding:18px 28px;background:#FAF8FC;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#6B6477;">*|LIST:ADDRESSLINE|*<br><a href="*|UNSUB|*" style="color:#6B6477;">Unsubscribe</a></td></tr></table></td></tr></table></body></html>`;
  };

  // Campaign prep runs only when the user triggers it with Mailchimp settings (gate).
  const campaign = async (w: WorkflowRun, input: any) => {
    const seqs = out(w, 'emails').sequences.filter((s: any) => s.status === 'approved');
    if (!seqs.length) throw new Error('No approved email sequences. Approve sequences in the Emails stage first.');
    if (!input?.list_id || !input?.from_name || !input?.reply_to) throw new Error('list_id, from_name and reply_to are required.');
    const drafts: any[] = []; const skipped: any[] = [];
    for (const s of seqs) {
      if (!s.email) { skipped.push({ person: s.person, reason: 'No email address on record (Apollo enrichment not approved/run)' }); continue; }
      const first = s.emails[0];
      const sol = deps.solutionUrls.find(u => u.product === s.solution)?.url;
      try {
        // One Mailchimp draft per person: individualized content is genuinely individual.
        const r = await deps.prepareMailchimpDraft({ list_id: input.list_id, from_name: input.from_name, reply_to: input.reply_to, recipients: [s.email], subset: input.subset || null, subject: first.subject, html: htmlFor(first, sol), role: s.role_group, solution: s.solution, abm_campaign_id: w.id, title: `${w.id} ${s.person} step1` });
        drafts.push({ person: s.person, email: s.email, mailchimp_campaign_id: r.campaign.id, status: r.campaign.status, excluded: r.excluded_not_subscribed });
      } catch (e: any) { skipped.push({ person: s.person, reason: e.message }); }
    }
    if (!drafts.length) throw new Error(`No Mailchimp drafts created: ${skipped.map(x => `${x.person}: ${x.reason}`).join('; ')}`);
    return { drafts, skipped, note: 'Step 1 emails are Mailchimp drafts. Request approval per draft and send from the Approval Center. Steps 2–4 stay in the app until their delay; prepare them the same way when due.' };
  };

  const tracking = async (w: WorkflowRun) => {
    const drafts = out(w, 'campaign')?.drafts || []; const reports: any[] = [];
    for (const d of drafts) { try { reports.push({ ...d, report: await deps.mcReport(d.mailchimp_campaign_id) }); } catch (e: any) { reports.push({ ...d, report: null, error: e.message }); } }
    return { reports, refreshed_at: now() };
  };

  const impl: Record<StageKey, (w: WorkflowRun, input?: any) => Promise<any>> = { research, icp, companies, intelligence, people, fitment, assets, emails, campaign, tracking };

  // ------------------------------------------------------------------ runner
  const runFrom = async (id: string, startKey: StageKey, input?: any, opts: { attempt?: number; maxAttempts?: number } = {}) => {
    let w = await load(id); if (!w) throw new Error('Workflow not found');
    if (w.cancelled) return w;                                       // cancelled: never run again
    if (w.paused) return w;                                          // paused: resume re-queues the stage
    if (w.running && Date.now() - Date.parse(w.updated_at) < RUNNING_STALE_MS) throw Object.assign(new Error('Workflow is already running'), { code: 409 });
    w.running = true; await save(w);
    try {
      let idx = STAGES.findIndex(s => s.key === startKey);
      while (idx < STAGES.length) {
        const def = STAGES[idx]; const s = st(w, def.key);
        s.status = 'in_progress'; s.started_at = now(); s.error = null; await save(w);
        try {
          s.output = await impl[def.key](w, input); input = undefined;
          s.notes = s.output?.notes || [];
          s.status = def.gate ? 'requires_approval' : 'completed'; s.finished_at = now();
          deps.log?.({ action: `ABM Agent: ${def.label}`, status: s.status, details: w.goal.slice(0, 200), workflow_id: w.id }).catch(() => {});
          await deps.sync?.(def.key, w).catch((e: any) => { s.notes = [...(s.notes || []), `Record sync: ${e.message}`]; });
        } catch (e: any) {
          const attempt = opts.attempt || 1, max = opts.maxAttempts || 1;
          if (deps.enqueue && deps.isTemporary?.(e) && attempt < max) {
            s.status = 'pending'; s.error = null; s.finished_at = now();
            s.notes = [`Temporary problem (${String(e.message).slice(0, 160)}). Retrying automatically, attempt ${attempt + 1} of ${max}.`];
            await save(w);
            throw new StageRetryLater(e.message);
          }
          s.status = 'failed'; s.error = e.message; s.notes = e.notes || []; s.finished_at = now();
          deps.log?.({ action: `ABM Agent: ${def.label}`, status: 'failed', details: e.message.slice(0, 300), workflow_id: w.id }).catch(() => {});
          await save(w); return w;
        }
        await save(w);
        if (def.gate || def.key === 'tracking') return w;     // stop at gates; tracking is on demand
        idx++;
        if (deps.enqueue && idx < STAGES.length) {            // queue mode: the next stage is its own job
          const fresh = await load(id);
          if (fresh && !fresh.paused && !fresh.cancelled) await deps.enqueue(id, STAGES[idx].key);
          return w;
        }
      }
      return w;
    } finally { const latest = await load(id); if (latest) { latest.running = false; await save(latest); } }
  };

  const create = async (goal: string, geography: string, campaignId?: string) => {
    const campaign_id = deps.ensureCampaign ? await deps.ensureCampaign(goal, geography, campaignId) : campaignId;
    const w: WorkflowRun = { id: 'wf_' + crypto.randomBytes(5).toString('hex'), campaign_id, goal, geography, created_at: now(), updated_at: now(), running: false, stages: STAGES.map(s => ({ key: s.key, status: 'pending' as StageStatus })) };
    await save(w); return w;
  };

  // Approve a gate (optionally with edits / selections) and continue to the next stage.
  const approve = async (id: string, key: StageKey, body: any) => {
    const w = await load(id); if (!w) throw Object.assign(new Error('Workflow not found'), { code: 404 });
    const s = st(w, key);
    if (s.status !== 'requires_approval' && !(key === 'campaign' && s.status === 'pending' && st(w, 'emails').status === 'completed'))
      throw Object.assign(new Error(`Stage ${key} is ${s.status}, not awaiting approval`), { code: 409 });
    if (!body?.approver) throw Object.assign(new Error('approver is required'), { code: 400 });
    if (key === 'icp' && body.icp) s.output = { ...s.output, ...body.icp };
    if (key === 'companies') { if (!body.selected?.length) throw Object.assign(new Error('Select at least one company'), { code: 400 }); s.output.selected = body.selected; }
    if (key === 'people') { if (!body.selected?.length) throw Object.assign(new Error('Select at least one person'), { code: 400 }); s.output.selected = body.selected; }
    if (key === 'emails') {
      for (const seq of s.output.sequences) if ((body.approve_person_ids || []).includes(seq.person_id)) seq.status = 'approved';
      if (!s.output.sequences.some((x: any) => x.status === 'approved')) throw Object.assign(new Error('Approve at least one sequence'), { code: 400 });
    }
    if (key !== 'campaign') { s.status = 'completed'; s.approved_by = body.approver; s.approved_at = now(); }
    await deps.sync?.(`${key}:approved`, w).catch(() => {});
    // Invalidate downstream results that depended on the old decision.
    const i = STAGES.findIndex(x => x.key === key);
    for (const d of STAGES.slice(i + 1)) { const ds = st(w, d.key); if (!(key === 'emails' && d.key === 'campaign')) { ds.status = 'pending'; ds.output = undefined; ds.error = null; } }
    await save(w);
    const next = key === 'campaign' ? 'campaign' : STAGES[i + 1]?.key;
    if (next && key !== 'campaign' && key !== 'emails' && deps.enqueue) { await deps.enqueue(id, next); return w; }
    if (key === 'emails') { st(w, 'campaign').status = 'pending'; await save(w); return w; }   // campaign needs Mailchimp settings
    if (key === 'campaign') {
      const res = await runFrom(id, 'campaign', body.mailchimp);
      const c = st(res, 'campaign'); if (c.status === 'requires_approval') { c.status = 'completed'; c.approved_by = body.approver; c.approved_at = now(); await save(res); }
      return res;
    }
    return next ? runFrom(id, next) : w;
  };

  // Pause / resume / cancel. A stage that is already running finishes; nothing new starts.
  const pause = async (id: string) => { const w = await load(id); if (!w) throw Object.assign(new Error('Workflow not found'), { code: 404 }); if (w.cancelled) throw Object.assign(new Error('Workflow was cancelled'), { code: 409 }); w.paused = true; await save(w); return w; };
  const resume = async (id: string) => {
    const w = await load(id); if (!w) throw Object.assign(new Error('Workflow not found'), { code: 404 });
    if (w.cancelled) throw Object.assign(new Error('Workflow was cancelled and cannot be resumed'), { code: 409 });
    w.paused = false; await save(w);
    // Continue with the first stage that has not run yet, unless an earlier stage waits for approval or failed.
    for (const d of STAGES) {
      const s = st(w, d.key);
      if (s.status === 'completed') continue;
      if (s.status === 'pending' && d.key !== 'campaign' && d.key !== 'tracking') { if (deps.enqueue) await deps.enqueue(id, d.key); else runFrom(id, d.key).catch(() => {}); }
      break;
    }
    return w;
  };
  const cancel = async (id: string) => { const w = await load(id); if (!w) throw Object.assign(new Error('Workflow not found'), { code: 404 }); w.cancelled = true; w.paused = false; await save(w); await deps.cancelQueued?.(id); return w; };

  return {
    create, load, runFrom, approve, save, pause, resume, cancel, research, intelligence, intelligenceFor, sequenceFor, fitmentFor, assetsFor, sequenceFromContext,
    // Research-backed ICP recommendation for the classic ICP Builder.
    recommendIcp: async (goal: string, geography: string) => {
      const tmp: WorkflowRun = { id: 'icp_rec', goal, geography, created_at: now(), updated_at: now(), running: false, stages: STAGES.map(x => ({ key: x.key, status: 'pending' as StageStatus })) };
      st(tmp, 'research').output = await research(tmp);
      const icpOut = await icp(tmp);
      return { icp: icpOut, research: st(tmp, 'research').output };
    },
    list: async () => (await store.getCollection<WorkflowRun>(COLL)).sort((a, b) => b.created_at.localeCompare(a.created_at)),
    // Edit or regenerate one person's sequence without touching anyone else's.
    editSequence: async (id: string, personId: string, body: any) => {
      const w = await load(id); if (!w) throw Object.assign(new Error('Workflow not found'), { code: 404 });
      const s = st(w, 'emails'); const seqs = s.output?.sequences || [];
      const k = seqs.findIndex((x: any) => x.person_id === personId); if (k < 0) throw Object.assign(new Error('Sequence not found'), { code: 404 });
      if (body.regenerate) { const p = (out(w, 'people').people || []).find((x: any) => x.id === personId); seqs[k] = await sequenceFor(w, p); }
      else if (Array.isArray(body.emails)) { seqs[k].emails = body.emails; seqs[k].edited_at = now(); }
      seqs[k].status = 'draft';                                     // any change needs re-approval
      if (deps.saveEmailDrafts) await deps.saveEmailDrafts(seqs[k].emails.map((e: any) => ({
        id: `drf_${w.campaign_id || w.id}_${personId}_${e.step}`.replace(/[^a-zA-Z0-9_]/g, '_'), campaign_id: w.campaign_id || w.id, account_id: seqs[k].account_id || null, person_id: personId,
        variant_type: `sequence_step_${e.step}`, subject: e.subject, body: e.body, cta: e.cta, relevant_solution: seqs[k].solution,
        status: 'draft', version: 1, generation_run_id: w.id, created_at: seqs[k].generated_at, updated_at: now()
      }))).catch(() => {});
      if (s.status === 'completed') s.status = 'requires_approval';
      await save(w); return seqs[k];
    },
    // Credit-consuming Apollo enrichment for selected people, only with an approved approval.
    requestEnrichment: async (id: string, personIds: string[], requested_by?: string) => {
      const w = await load(id); if (!w) throw Object.assign(new Error('Workflow not found'), { code: 404 });
      const ppl = (out(w, 'people')?.people || []).filter((p: any) => personIds.includes(p.id) && p.apollo_person_id);
      if (!ppl.length) throw Object.assign(new Error('No Apollo people to enrich'), { code: 400 });
      const payload = { workflow: id, apollo_ids: ppl.map((p: any) => p.apollo_person_id).sort() };
      return deps.createApproval({ kind: 'apollo_enrichment', title: `Apollo enrichment: ${ppl.length} contacts (~${ppl.length} credits)`, ref_id: `${id}:enrich`, payload_hash: sha(payload), requested_by, summary: { ...payload, people: ppl.map((p: any) => `${p.full_name} — ${p.title}, ${p.company}`), estimated_credits: ppl.length } });
    },
    runEnrichment: async (id: string, approvalId: string, personIds: string[]) => {
      const w = await load(id); if (!w) throw Object.assign(new Error('Workflow not found'), { code: 404 });
      const o = out(w, 'people'); const ppl = (o.people || []).filter((p: any) => personIds.includes(p.id) && p.apollo_person_id);
      await deps.consumeApproval(approvalId, 'apollo_enrichment', `${id}:enrich`, sha({ workflow: id, apollo_ids: ppl.map((p: any) => p.apollo_person_id).sort() }));
      const results: any[] = [];
      for (const p of ppl) {
        try {
          const m = await deps.apolloMatchPerson(p.apollo_person_id); const mp = m?.person || {};
          if (mp.email) { p.email = mp.email; p.email_status = mp.email_status || 'unknown'; }
          if (mp.linkedin_url && /linkedin\.com\/in\//i.test(mp.linkedin_url)) { p.linkedin_url = mp.linkedin_url; p.linkedin_source = 'Apollo enrichment'; }
          if (mp.last_name) { p.full_name = `${mp.first_name || ''} ${mp.last_name}`.trim(); p.name_obfuscated = false; }
          results.push({ person: p.full_name, email: !!mp.email, email_status: mp.email_status || null });
        } catch (e: any) { results.push({ person: p.full_name, error: e.message }); }
      }
      o.enrichment = { ran_at: now(), approval_id: approvalId, results };
      await save(w); return o.enrichment;
    }
  };
}

export function registerWorkflowRoutes(app: Express, engine: ReturnType<typeof createWorkflowEngine>, enqueue?: (workflowId: string, stage: string) => Promise<void>) {
  const fail = (res: Response, e: any) => res.status(Number(e.code) >= 400 && Number(e.code) < 600 ? Number(e.code) : 500).json({ error: e.message });
  const bg = (p: Promise<any>) => p.catch(e => console.error('[ABM Workflow]', e?.message));
  // With the job queue the stage runs as a background job; otherwise in this request's background.
  const startStage = (id: string, key: string) => enqueue ? bg(enqueue(id, key)) : bg(engine.runFrom(id, key as any));
  app.get('/api/workflows', async (_q, res) => { try { return res.json({ workflows: (await engine.list()).map(w => ({ id: w.id, goal: w.goal, geography: w.geography, created_at: w.created_at, running: w.running, paused: !!w.paused, cancelled: !!w.cancelled, plan_id: w.plan_id || null, stages: w.stages.map(s => ({ key: s.key, status: s.status })) })) }); } catch (e: any) { fail(res, e); } });
  app.get('/api/workflows/stages', (_q, res) => res.json({ stages: STAGES }));
  app.get('/api/workflows/:id', async (req, res) => { try { const w = await engine.load(req.params.id); w ? res.json({ workflow: w, stages: STAGES }) : res.status(404).json({ error: 'Workflow not found' }); } catch (e: any) { fail(res, e); } });
  app.post('/api/workflows', async (req: Request, res: Response) => {
    try {
      const { goal, geography, campaign_id } = req.body || {};
      if (!goal) return res.status(400).json({ error: 'goal is required' });
      const w = await engine.create(String(goal), String(geography || 'India'), campaign_id ? String(campaign_id) : undefined);
      startStage(w.id, 'research'); res.status(202).json({ workflow: w });
    } catch (e: any) { console.error('[ABM Workflow] start failed:', e?.stack || e); fail(res, e); }
  });
  app.post('/api/workflows/:id/stages/:key/retry', async (req, res) => {
    try { const w = await engine.load(req.params.id); if (!w) return res.status(404).json({ error: 'Workflow not found' });
      if (w.cancelled) return res.status(409).json({ error: 'Workflow was cancelled' });
      if (req.params.key === 'campaign') bg(engine.runFrom(w.id, 'campaign', req.body?.mailchimp)); else startStage(w.id, req.params.key);
      res.status(202).json({ retrying: req.params.key }); } catch (e: any) { fail(res, e); }
  });
  app.post('/api/workflows/:id/pause', async (req, res) => { try { res.json({ workflow: await engine.pause(req.params.id) }); } catch (e: any) { fail(res, e); } });
  app.post('/api/workflows/:id/resume', async (req, res) => { try { res.json({ workflow: await engine.resume(req.params.id) }); } catch (e: any) { fail(res, e); } });
  app.post('/api/workflows/:id/cancel', async (req, res) => { try { res.json({ workflow: await engine.cancel(req.params.id) }); } catch (e: any) { fail(res, e); } });
  app.post('/api/workflows/:id/stages/:key/approve', async (req, res) => {
    try { const w = await engine.load(req.params.id); if (!w) return res.status(404).json({ error: 'Workflow not found' });
      if (w.running) return res.status(409).json({ error: 'Workflow is running' });
      bg(engine.approve(w.id, req.params.key as any, req.body)); res.status(202).json({ approved: req.params.key }); } catch (e: any) { fail(res, e); }
  });
  app.patch('/api/workflows/:id/sequences/:personId', async (req, res) => { try { res.json({ sequence: await engine.editSequence(req.params.id, req.params.personId, req.body || {}) }); } catch (e: any) { fail(res, e); } });
  app.post('/api/workflows/:id/enrichment/request', async (req, res) => { try { res.json({ approval: await engine.requestEnrichment(req.params.id, req.body?.person_ids || [], req.body?.requested_by) }); } catch (e: any) { fail(res, e); } });
  app.post('/api/workflows/:id/enrichment/run', async (req, res) => { try { res.json({ enrichment: await engine.runEnrichment(req.params.id, req.body?.approval_id, req.body?.person_ids || []) }); } catch (e: any) { fail(res, e); } });
}
