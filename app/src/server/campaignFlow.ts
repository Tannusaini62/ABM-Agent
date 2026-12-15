// AI ABM Manager → campaign flow.
// One launched plan drives the existing pages, step by step, on the same records:
//   0. Company list by product + industry: Claude web search (real companies with a source page) or Apollo
//      company search (asks first). The list is approved before it is used → target accounts in ICP Builder
//   1. ICP from the APPROVED product-wise job titles only (Knowledge Base)
//   2. Find people with those exact titles inside those companies (Apollo search, no credits) → ICP people
//   3. Approve people → they show in People Research; their companies in Company Research
//   4. One Apollo enrichment per person gives the LinkedIn headline, company "About" AND the work email
//      (1 credit per person, once; asks first)
//   5. Emails are written by the existing writer (product page + one blog, TinyURL links)
//   6. Review, approve, rule check, then send approved emails
// Nothing here invents people, titles, emails or links. Apollo credits are only spent with an
// approver name + confirm, and never beyond the plan's credit budget.
import type { Express, Request, Response } from 'express';
import { MIN_COMPANIES, clampCompanies, minEmployeesFrom } from './abmManager.js';

type Store = { getCollection<T = any>(name: string): Promise<T[]>; setCollection(name: string, rows: any[]): Promise<void> };

const PLANS = 'abm_campaign_plans';
const DRAFTS = 'li_email_drafts';
const UNSUB = 'email_unsubscribes';
const now = () => new Date().toISOString();

// ------------------------------------------------------------------ pure helpers (tested)
export const normTitle = (t: any) => String(t || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();

/** The approved title this job title matches, or null. Exact match, or the approved title as whole words inside it
 *  ("VP Marketing" matches "VP Marketing, India"; "CMO" does not match "Chief Marketing Officer"). */
export function matchTitle(title: any, approved: string[]): string | null {
  const t = ` ${normTitle(title)} `; if (!t.trim()) return null;
  let best: string | null = null;
  for (const a of approved) {
    const n = normTitle(a); if (!n) continue;
    if (t.trim() === n) return a;
    if (t.includes(` ${n} `) && (!best || n.length > normTitle(best).length)) best = a;
  }
  return best;
}

/** Loose product-name match between the plan (catalogue names) and the ICP sheet (user's names). */
const PRODUCT_FILLER = new Set(['and', 'the', 'of', 'for', 'by', 'mfilterit', 'solution', 'solutions', 'platform', 'suite', 'service', 'services', 'ai', 'powered', 'tool']);
const productWords = (v: any) => normTitle(v).split(' ').filter(w => w.length > 1 && !PRODUCT_FILLER.has(w));
/** Same mFilterIt product, even when the names are written differently
 *  ("Mule Account Detection Solution" = "Mule account detection & transaction laundering"). */
export function sameProduct(a: any, b: any): boolean {
  const x = normTitle(a), y = normTitle(b); if (!x || !y) return false;
  if (x === y || x.includes(y) || y.includes(x)) return true;
  // Every main word of the shorter name is in the longer one (Google Ad Fraud ≠ Meta Ad Fraud).
  let wa = productWords(a), wb = productWords(b); if (!wa.length || !wb.length) return false;
  if (wa.length > wb.length) [wa, wb] = [wb, wa];
  const longer = new Set(wb); return wa.length >= 2 && wa.every(w => longer.has(w));
}
/** The job titles a campaign may use, strictest first: the locked ICP built from approved Product-wise ICP titles;
 *  else the approved Product-wise ICP titles for the plan's products; else the job titles of the campaign's ICP once a
 *  person has approved it (ICP Builder). Empty = no approved titles anywhere. */
export function campaignTitles(icp: any, kbTitles: string[]): { titles: string[]; source: 'locked_icp' | 'product_icps' | 'approved_icp' | null } {
  if (icp?.job_titles_locked && (icp.allowed_job_titles || []).length) return { titles: icp.allowed_job_titles, source: 'locked_icp' };
  if (kbTitles.length) return { titles: kbTitles, source: 'product_icps' };
  const t = (icp?.allowed_job_titles || icp?.job_titles || []).filter(Boolean);
  if (icp?.status === 'approved' && t.length) return { titles: t, source: 'approved_icp' };
  return { titles: [], source: null };
}

/** Keeps only people whose title matches an approved title; at most `perCompany` per company and `companies` companies.
 *  People already in the campaign are skipped. */
export function pickPeople(rows: any[], approved: string[], opts: { companies: number; perCompany: number; skipIds?: Set<string>; anyTitle?: boolean }) {
  const byCo = new Map<string, any[]>(); let mismatch = 0, dupes = 0;
  for (const r of rows) {
    if (!r?.id || !r.full_name) continue;
    if (opts.skipIds?.has(r.id)) { dupes++; continue; }
    const m = matchTitle(r.current_job_title, approved) || (opts.anyTitle && r.current_job_title ? String(r.current_job_title) : null); if (!m) { mismatch++; continue; }
    const co = String(r.apollo_organization_id || r.company_domain || r.company_name || '').toLowerCase(); if (!co) { mismatch++; continue; }
    if (!byCo.has(co)) { if (byCo.size >= opts.companies) continue; byCo.set(co, []); }
    const list = byCo.get(co)!; if (list.length >= opts.perCompany || list.some(x => x.id === r.id)) continue;
    list.push({ ...r, matched_icp_title: m });
  }
  return { people: [...byCo.values()].flat(), companies: byCo.size, title_mismatch: mismatch, already_in_campaign: dupes };
}

/** Search tags for companies: the plan's industries first, then product-related tags; de-duplicated, max 10. */
export function companyTags(industries: string[] = [], productTags: string[] = []): string[] {
  const seen = new Set<string>(); const out: string[] = [];
  for (const t of [...industries, ...productTags]) { const k = normTitle(t); if (k && !seen.has(k)) { seen.add(k); out.push(String(t).trim()); } }
  return out.slice(0, 10);
}

/** Credits left in the plan budget (null = no budget set). */
export const creditsLeft = (plan: any): number | null => plan?.apollo_credit_budget == null ? null : Math.max(0, Number(plan.apollo_credit_budget) - Number(plan.apollo_credits_used || 0));

/** Splits "Jane van Dyke" into first/last when Apollo gives only the full name. */
export const splitName = (full: any) => { const parts = String(full || '').trim().split(/\s+/).filter(Boolean); return { first: parts[0] || null, last: parts.length > 1 ? parts.slice(1).join(' ') : null }; };

/** Profiles already bought from Apollo, so the same person is never paid for twice. Matches by Apollo ID,
 *  LinkedIn URL, or full first + last name at the same company. Pure (tested). */
const liKey = (u: any) => { const m = String(u || '').toLowerCase().match(/linkedin\.com\/in\/([^/?#]+)/); return m ? m[1] : ''; };
export function profileIndex(rows: { id: string; profile: any }[]) {
  const by = new Map<string, any>();
  for (const r of rows || []) {
    const prof = r?.profile; const per = prof?.person; if (!per) continue;
    by.set('id:' + (per.apollo_id || r.id), prof);
    const li = liKey(per.linkedin_url); if (li) by.set('li:' + li, prof);
    if (per.first_name && per.last_name && prof.organization?.name) by.set(`nm:${normTitle(per.first_name)} ${normTitle(per.last_name)}|${normTitle(prof.organization.name)}`, prof);
  }
  return (p: any): any | null => {
    if (p?.apollo_person_id && by.has('id:' + p.apollo_person_id)) return by.get('id:' + p.apollo_person_id);
    const li = liKey(p?.professional_profile_url); if (li && by.has('li:' + li)) return by.get('li:' + li);
    if (p?.first_name && p?.last_name && p?.company_name) return by.get(`nm:${normTitle(p.first_name)} ${normTitle(p.last_name)}|${normTitle(p.company_name)}`) || null;
    return null;
  };
}

// ------------------------------------------------------------------ routes
export interface FlowDeps {
  apolloConfigured: () => boolean;
  /** Apollo people search (free, no emails). Returns rows already normalised like the People Finder. */
  apolloSearch: (payload: any) => Promise<{ people: any[]; total: number }>;
  /** Apollo people/match for one person (1 credit). Returns Apollo's raw person, or null. */
  apolloMatch: (q: any) => Promise<any | null>;
  /** Saves Apollo's raw person as a stored profile and returns the normalised profile. */
  saveProfile: (raw: any) => Promise<{ person: any; organization: any }>;
  addPeopleToIcp: (campaignId: string, people: any[]) => Promise<any[]>;
  upsert: (coll: string, rec: any) => Promise<any>;
  find: (coll: string, id: string) => Promise<any>;
  /** Approved Product-wise ICP entries: { title, product, seniority, department }. */
  icpEntries: () => Promise<{ title: string; product: string | null; seniority?: string | null; department?: string | null }[]>;
  /** Profiles already bought from Apollo (collection apollo_profiles): { id, profile }. */
  savedProfiles?: () => Promise<{ id: string; profile: any }[]>;
  log?: (action: string, details: string) => Promise<void>;
  /** Claude + web search company finder (real companies with a source page). */
  /** Claude company search (no Apollo credits). Keeps searching until `target` companies with `minEmployees`+ employees qualify. */
  aiCompanies?: { configured: () => boolean; provider?: () => string | null; find: (q: { products: string[]; industries: string[]; geographies: string[]; target: number; minEmployees: number; exclude: string[]; businessModels?: string[]; criteria?: string[]; brief?: string; timeBudgetMs?: number }) => Promise<{ companies: any[]; dropped: any[]; searches: number; model: string; provider?: string; short?: boolean }> };
  /** LinkedIn lookup on the web (Claude web search) for people named in the prompt, when Apollo has nothing. */
  webLinkedIn?: { configured: () => boolean; find: (q: { full_name: string; email: string | null; company: string | null; job_title: string | null }) => Promise<{ linkedin_url: string | null; headline: string | null; job_title: string | null; company: string | null; company_about: string | null; source_url: string | null }> };
  /** Called after each step finishes (used to run the rule check). */
  afterStep?: (campaignId: string, step: string) => void;
}

export function registerCampaignFlowRoutes(app: Express, store: Store, deps: FlowDeps) {
  const fail = (res: Response, e: any) => res.status(Number(e?.code) >= 400 && Number(e?.code) < 600 ? Number(e.code) : 500).json({ error: true, message: e?.message || String(e) });
  const err = (code: number, message: string) => Object.assign(new Error(message), { code });
  const loadPlan = async (id: string) => {
    const p = (await store.getCollection<any>(PLANS)).find(x => x.id === id);
    if (!p) throw err(404, 'Plan not found.');
    if (!p.campaign_id) throw err(409, 'Launch the plan first. The campaign is created at launch.');
    return p;
  };
  const savePlan = async (id: string, patch: any) => {
    const all = await store.getCollection<any>(PLANS); const i = all.findIndex(x => x.id === id);
    if (i > -1) { all[i] = { ...all[i], ...patch, updated_at: now() }; await store.setCollection(PLANS, all); return all[i]; }
  };
  /** Approved titles for the plan's products. With no products in the plan, every approved title is used. */
  const titlesFor = async (plan: any) => {
    const entries = await deps.icpEntries();
    // Job titles the user wrote in the prompt are the ICP (the user gave them), like people the user named.
    const given = ((plan.job_titles || []) as string[]).filter(Boolean);
    if (given.length) return { titles: given, entries: given.map(t => entries.find(e => normTitle(e.title) === normTitle(t)) || { title: t, product: null, seniority: null, department: null }), available_products: Array.from(new Set(entries.map(e => e.product).filter(Boolean))) as string[], from_prompt: true };
    const products = (plan.preferred_products || []) as string[];
    const chosen = products.length ? entries.filter(e => products.some(p => sameProduct(p, e.product))) : entries;
    return { titles: Array.from(new Set(chosen.map(e => e.title).filter(Boolean))), entries: chosen, available_products: Array.from(new Set(entries.map(e => e.product).filter(Boolean))) as string[] };
  };
  const campaignPeople = async (cid: string) => (await store.getCollection<any>('people')).filter(p => p.campaign_id === cid);

  // ---- Status of every step, plus the people table ----
  app.get('/api/abm-manager/plans/:id/flow', async (req, res) => {
    try {
      const plan = await loadPlan(req.params.id); const cid = plan.campaign_id;
      const icp = await deps.find('icp_profiles', 'icp_' + cid);
      const { titles, available_products } = await titlesFor(plan);
      const people = await campaignPeople(cid);
      const accounts = (await store.getCollection<any>('target_accounts')).filter(a => a.campaign_id === cid);
      const drafts = (await store.getCollection<any>(DRAFTS)).filter(d => d.campaign_id === cid);
      const unsub = new Set((await store.getCollection<any>(UNSUB)).map(u => String(u.email || '').toLowerCase()));
      const dmap = new Map(drafts.map(d => [d.id, d]));
      const active = people.filter(p => p.status !== 'REJECTED');
      res.json({
        plan_id: plan.id, campaign_id: cid, products: plan.preferred_products || [], named_people: (plan.named_people || []).length,
        named_companies: (plan.named_people || []).length ? 0 : (plan.named_companies || []).length, titles_from_prompt: (plan.job_titles || []).length > 0,
        web_linkedin: !!deps.webLinkedIn?.configured(),
        approved_titles: titles, icp_products_available: available_products,
        icp: icp ? { status: icp.status, job_titles: icp.job_titles || [], locked: !!icp.job_titles_locked, approved_by: icp.approved_by || null } : null,
        titles_in_use: campaignTitles(icp, titles),
        accounts: accounts.filter(a => ['SELECTED', 'TARGET', 'REVIEW'].includes(a.selection_status)).length,
        company_list: accounts.filter(a => a.from_company_list).map(a => ({ id: a.id, name: a.company_name, domain: a.official_domain || null, industry: a.industry || null,
          location: a.location || null, employees: a.employee_count ?? null, employee_source_url: a.employee_source_url || null, about: a.about || a.description || null, selected: ['SELECTED', 'TARGET'].includes(a.selection_status),
          needs_approval: a.selection_status === 'REVIEW', research_status: a.research_status || null, source: a.found_by || 'Apollo', source_url: a.source_url || null, reason: a.fit_reason || null,
          people: people.filter(p => p.target_account_id === a.id && p.status !== 'REJECTED').length })),
        search_tags: plan.company_search_tags || null,
        people: {
          total: active.length, pending: active.filter(p => p.status === 'PENDING_APPROVAL').length, selected: active.filter(p => p.status === 'SELECTED').length,
          revealed: active.filter(p => p.profile_revealed_at).length, with_email: active.filter(p => p.email).length,
          unsubscribed: active.filter(p => p.email && unsub.has(String(p.email).toLowerCase())).length,
        },
        drafts: { written: drafts.length, approved: drafts.filter(d => d.status === 'approved').length, sent: drafts.filter(d => d.send_status === 'sent').length,
          failed: drafts.filter(d => d.send_status === 'failed').length, no_email: drafts.filter(d => !d.to_email).length },
        company_target: (plan.named_companies || []).length ? plan.named_companies.length : clampCompanies(plan.company_count), company_criteria: plan.company_criteria || [], min_employees: minEmployeesFrom(plan.company_size),
        credits: { budget: plan.apollo_credit_budget ?? null, used: Number(plan.apollo_credits_used || 0), left: creditsLeft(plan) },
        apollo: deps.apolloConfigured(), claude: !!deps.aiCompanies?.configured(), company_ai: deps.aiCompanies?.provider?.() || null,
        rows: active.map(p => { const d: any = dmap.get(p.id); return {
          id: p.id, first_name: p.first_name || null, last_name: p.last_name || null, full_name: p.full_name, title: p.current_job_title, matched_icp_title: p.matched_icp_title || null,
          headline: p.linkedin_headline || null, linkedin_url: p.professional_profile_url || null, company: p.company_name, company_about: p.company_about || null,
          email: p.email || null, email_status: p.verification_status || null, unsubscribed: !!(p.email && unsub.has(String(p.email).toLowerCase())),
          status: p.status, revealed: !!p.profile_revealed_at, apollo_no_email: !!p.apollo_no_email, user_provided: !!p.user_provided, web_checked: !!p.linkedin_web_at, linkedin_checked: !!(p.profile_revealed_at || p.linkedin_web_at),
          draft: d ? { subject: d.subject, status: d.status, send_status: d.send_status || null, solution: d.solution || null, links: (d.links || []).length } : null }; }),
      });
    } catch (e) { fail(res, e); }
  });

  // ---- Step 1: companies found by Claude with web search (no Apollo, no credits). At least 50 per campaign, each
  // with 100+ employees (or the plan's larger size) shown on a page from the search. Saved as "needs approval". ----
  app.post('/api/abm-manager/plans/:id/flow/companies-ai', async (req, res) => {
    try {
      const plan = await loadPlan(req.params.id); const cid = plan.campaign_id;
      if (!deps.aiCompanies?.configured()) throw err(503, 'No AI is connected for company search. Add an OpenAI or Gemini key in Settings → Integrations → All tools.');
      const target = clampCompanies(Number(req.body?.count) || Number(plan.company_count) || MIN_COMPANIES);   // 50 to 2000
      const minEmployees = minEmployeesFrom(plan.company_size);
      const accounts = await store.getCollection<any>('target_accounts');
      const mine = accounts.filter(a => a.campaign_id === cid && a.from_company_list && a.selection_status !== 'NOT SELECTED');
      const exclude = accounts.filter(a => a.campaign_id === cid && a.official_domain).map(a => String(a.official_domain));
      const need = Math.max(0, target - mine.length);
      if (!need) return res.json({ added: 0, total: mine.length, target, min_employees: minEmployees, dropped: [], searches: 0, note: `This campaign already has ${mine.length} companies (target ${target}).` });
      // The search follows the whole plan: industries, region, business models, other company filters and the prompt itself.
      const r = await deps.aiCompanies.find({ products: plan.preferred_products || [], industries: plan.industries || [], geographies: plan.geographies || [], target: need, minEmployees, exclude,
        businessModels: plan.business_models || [], criteria: plan.company_criteria || [], brief: String(plan.prompt || plan.objective || '').slice(0, 800) });
      const existing = new Set(accounts.map(a => a.id)); let added = 0;
      for (const c of r.companies) {
        const id = 'acc_web_' + c.domain.replace(/[^a-z0-9]+/g, '_');
        if (existing.has(id)) continue;
        await deps.upsert('target_accounts', { id, campaign_id: cid, icp_id: 'icp_' + cid, company_name: c.name, official_domain: c.domain, website: c.website,
          industry: c.industry, country: c.country, location: c.country, source: `${r.provider || 'AI'} web search (AI ABM Manager)`, found_by: r.provider || 'AI', source_url: c.source_url, source_title: c.source_title,
          employee_count: c.employees ?? null, company_size: c.employees ?? null, employee_source_url: c.employee_source_url || null, employee_source_title: c.employee_source_title || null,
          fit_reason: c.reason, from_company_list: true, selection_status: 'REVIEW', status: 'DISCOVERED' });
        added++;
      }
      const total = mine.length + added;
      deps.afterStep?.(cid, 'companies'); deps.log?.(`Campaign flow: companies found by ${r.provider || 'AI'}`, `${cid}: ${added} companies with ${minEmployees}+ employees (${r.searches} web searches, ${r.model})`).catch(() => {});
      // more: the app calls again by itself (each call is about 1 minute) until the target is reached or nothing new is found.
      res.json({ added, total, target, min_employees: minEmployees, dropped: r.dropped, searches: r.searches, more: total < target && added > 0,
        note: total >= target ? null : added
          ? `Found ${total} of ${target} companies with ${minEmployees}+ employees and a page showing it. Searching more…`
          : `${r.provider || 'AI'} found no new companies with ${minEmployees}+ employees and a page showing it for these industries and this region. Widen the industries or region in the plan.` });
    } catch (e) { fail(res, e); }
  });
  // Approve the company list: every company still waiting is kept. Only approved companies go to the ICP and people search.
  app.post('/api/abm-manager/plans/:id/flow/companies/approve', async (req, res) => {
    try {
      const plan = await loadPlan(req.params.id); const approver = String(req.body?.approver || '').trim();
      if (!approver) throw err(400, 'Enter your name as approver.');
      const waiting = (await store.getCollection<any>('target_accounts')).filter(a => a.campaign_id === plan.campaign_id && a.from_company_list && a.selection_status === 'REVIEW');
      for (const a of waiting) await deps.upsert('target_accounts', { id: a.id, selection_status: 'SELECTED', approved_by: approver, approved_at: now() });
      deps.afterStep?.(plan.campaign_id, 'companies');
      res.json({ approved: waiting.length });
    } catch (e) { fail(res, e); }
  });
  // Keep or drop companies from the list (dropped ones are not searched for people).
  app.post('/api/abm-manager/plans/:id/flow/companies/select', async (req, res) => {
    try {
      const plan = await loadPlan(req.params.id); const ids: string[] = Array.isArray(req.body?.ids) ? req.body.ids : [];
      const keep = req.body?.keep !== false;
      const accs = (await store.getCollection<any>('target_accounts')).filter(a => a.campaign_id === plan.campaign_id && ids.includes(a.id));
      for (const a of accs) await deps.upsert('target_accounts', { id: a.id, selection_status: keep ? 'SELECTED' : 'NOT SELECTED' });
      res.json({ updated: accs.length });
    } catch (e) { fail(res, e); }
  });

  // ---- Step 2: ICP from approved job titles only ----
  app.post('/api/abm-manager/plans/:id/flow/icp', async (req, res) => {
    try {
      const plan = await loadPlan(req.params.id); const cid = plan.campaign_id;
      const { titles, entries, available_products } = await titlesFor(plan);
      if (!titles.length) throw err(400, (plan.preferred_products || []).length
        ? `No approved job titles for ${plan.preferred_products.join(', ')}. Approve them in Knowledge Base → Product-wise ICPs${available_products.length ? ` (approved titles exist for: ${available_products.join(', ')})` : ''}.`
        : 'No approved job titles yet. Import and approve them in Knowledge Base → Product-wise ICPs.');
      const prev = await deps.find('icp_profiles', 'icp_' + cid);
      const icp = await deps.upsert('icp_profiles', {
        ...(prev || { created_at: now() }), id: 'icp_' + cid, campaign_id: cid,
        geographies: plan.geographies || [], industries: plan.industries || [], business_models: plan.business_models || [],
        products_services: plan.preferred_products || [], job_titles: titles, allowed_job_titles: titles, job_titles_locked: true,
        seniority_levels: Array.from(new Set(entries.map(e => e.seniority).filter(Boolean))), departments: Array.from(new Set(entries.map(e => e.department).filter(Boolean))),
        source: (plan.job_titles || []).length ? 'AI ABM Manager (job titles from the prompt)' : 'AI ABM Manager (approved Product-wise ICPs)', status: 'draft', approved_by: null, approved_at: null,
      });
      deps.afterStep?.(cid, 'ICP'); deps.log?.('Campaign flow: ICP built', `${cid}: ${titles.length} approved job titles`).catch(() => {});
      res.json({ icp, titles });
    } catch (e) { fail(res, e); }
  });

  // ---- Step 2: find people with exactly those titles (Apollo search, no credits) ----
  app.post('/api/abm-manager/plans/:id/flow/find-people', async (req, res) => {
    try {
      const plan = await loadPlan(req.params.id); const cid = plan.campaign_id;
      if (!deps.apolloConfigured()) throw err(503, 'Apollo is not connected (APOLLO_API_KEY).');
      const icp = await deps.find('icp_profiles', 'icp_' + cid);
      if (!icp) throw err(409, 'This campaign has no ICP yet. Build it from the approved job titles (step 2), or approve one in ICP Builder.');
      if (icp.status !== 'approved') throw err(409, 'Approve the ICP first (step 2), here or in ICP Builder.');
      const { titles: kb, available_products } = await titlesFor(plan);
      const { titles } = campaignTitles(icp, kb);
      if (!titles.length) throw err(409, `The approved ICP has no job titles${(plan.preferred_products || []).length ? `, and Knowledge Base → Product-wise ICPs has no approved titles for ${plan.preferred_products.join(', ')}${available_products.length ? ` (it has titles for: ${available_products.join(', ')})` : ''}` : ''}. Add job titles to the ICP in ICP Builder, or approve titles for this product.`);
      const companies = Math.max(1, Math.min(2000, Number(plan.company_count) || 25)), perCompany = Math.max(1, Math.min(10, Number(plan.contacts_per_company) || 3));
      const existing = new Set((await campaignPeople(cid)).map(p => p.id));
      // With a company list (step 1), search only inside those companies; otherwise by region and industry.
      const kept = (await store.getCollection<any>('target_accounts')).filter(a => a.campaign_id === cid && a.from_company_list && a.selection_status === 'SELECTED');
      const listOrgs = kept.filter(a => a.apollo_organization_id).map(a => String(a.apollo_organization_id));
      // Website domains of every listed company (also those with an Apollo id: an id from the name lookup can be the wrong company).
      const listDomains = Array.from(new Set(kept.filter(a => a.official_domain || a.domain || a.website).map(a => String(a.official_domain || a.domain || a.website).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, ''))));
      // Companies named in the prompt: search only inside them, never by region. A company Apollo could not find by name is reported.
      const namedCos = !(plan.named_people || []).length && (plan.named_companies || []).length > 0;
      const unresolved = kept.filter(a => !a.apollo_organization_id && !a.official_domain).map(a => a.company_name);
      if (namedCos && !listOrgs.length && !listDomains.length) throw err(404, `Apollo could not find ${unresolved.join(', ') || 'the companies you named'} by name, so their people cannot be searched. Check the spelling in the plan (Companies you named), or add the company website.`);
      // Companies named in the prompt: everyone with an ICP job title there is found (search is free), not only "contacts per company".
      const perCo = namedCos ? Math.max(perCompany, 50) : perCompany;
      const useList = listOrgs.length + listDomains.length > 0;
      const companiesCap = useList ? Math.max(1, kept.length) : companies;
      const rows: any[] = []; let total = 0, pages = 0;
      // Big lists (up to 2000 companies) are searched 500 companies at a time, with enough pages for their contacts.
      const chunk = <T,>(a: T[], n = 500) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
      const filters: any[] = useList ? [...chunk(listOrgs).map(ids => ({ organization_ids: ids })), ...chunk(listDomains).map(d => ({ q_organization_domains_list: d }))]
        : [{ ...((icp.geographies || []).length ? { person_locations: icp.geographies } : {}), ...((icp.industries || []).length ? { q_organization_keyword_tags: icp.industries } : {}) }];
      const size = (f: any) => (f.organization_ids || f.q_organization_domains_list || []).length || companiesCap;
      for (const f of filters) for (let page = 1; page <= Math.min(20, Math.max(5, Math.ceil(size(f) * perCompany * 1.5 / 100))); page++) {
        const r = await deps.apolloSearch({ page, per_page: 100, person_titles: titles, include_similar_titles: false, ...f }); pages++; total += r.total; rows.push(...r.people);
        if ((!namedCos && pickPeople(rows, titles, { companies: companiesCap, perCompany, skipIds: existing }).companies >= companiesCap) || r.people.length < 100) break;
      }
      const allowedOrgs = new Set(listOrgs), allowedDomains = new Set(listDomains);
      // Apollo's free people search often leaves out the company id and website on each person. The search itself was
      // limited to these companies, so a person without them is matched by company name (or kept when only one company was searched).
      const normCo = (x: any) => String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
      const keptNames = new Set(kept.map(a => normCo(a.company_name)).filter(Boolean));
      const inList = (r: any) => allowedOrgs.has(String(r.apollo_organization_id)) || allowedDomains.has(String(r.company_domain || '').toLowerCase().replace(/^www\./, ''))
        || (!r.apollo_organization_id && !r.company_domain && (keptNames.has(normCo(r.company_name)) || (useList && kept.length === 1)));
      let pick = pickPeople(useList ? rows.filter(inList) : rows, titles, { companies: companiesCap, perCompany: perCo, skipIds: existing });
      // Companies named in the prompt: when nobody has exactly these titles, try similar titles, then the company's
      // leaders (founder, C-level, VP, head, director). Apollo search costs no credits.
      let widened: string | null = null;
      // Named companies: every ICP job title gets its own search. A title nobody has exactly is searched once more with
      // Apollo's similar titles (e.g. "VP" for "Vice President"), so each ICP is covered. Search costs no credits.
      if (namedCos && pick.people.length) {
        const have = new Set(pick.people.map((x: any) => x.id));
        const missing = titles.filter(t => !pick.people.some((x: any) => x.matched_icp_title === t)).slice(0, 10);
        for (const t of missing) {
          const more: any[] = [];
          for (const f of filters) { const r = await deps.apolloSearch({ page: 1, per_page: 100, person_titles: [t], include_similar_titles: true, ...f }); pages++; total += r.total; more.push(...r.people); }
          for (const x of more.filter(inList)) if (!have.has(x.id) && !existing.has(x.id) && x.full_name && x.current_job_title) { have.add(x.id); pick.people.push({ ...x, matched_icp_title: t }); }
        }
      }
      if (namedCos && !pick.people.length) {
        const passes: [string, any][] = [
          ['similar job titles', { person_titles: titles, include_similar_titles: true }],
          ['leaders (founder, C-level, VP, head, director)', { person_seniorities: ['owner', 'founder', 'c_suite', 'partner', 'vp', 'head', 'director'] }],
        ];
        for (const [label, q] of passes) {
          const more: any[] = [];
          for (const f of filters) { const r = await deps.apolloSearch({ page: 1, per_page: 100, ...q, ...f }); pages++; total += r.total; more.push(...r.people); }
          pick = pickPeople(more.filter(inList), titles, { companies: companiesCap, perCompany: perCo, skipIds: existing, anyTitle: true });
          if (pick.people.length) { widened = label; break; }
        }
      }
      const added = pick.people.length ? await deps.addPeopleToIcp(cid, pick.people.map(p => ({ ...p, first_name: p.first_name || splitName(p.full_name).first, last_name: p.name_obfuscated ? null : (p.last_name || splitName(p.full_name).last) }))) : [];
      deps.afterStep?.(cid, 'people'); deps.log?.('Campaign flow: people found', `${cid}: ${added.length} people at ${pick.companies} companies`).catch(() => {});
      res.json({ added: added.length, companies: pick.companies, searched_company_list: listOrgs.length + listDomains.length, title_mismatch: pick.title_mismatch, already_in_campaign: pick.already_in_campaign, apollo_total: total, pages_searched: pages,
        not_found_companies: unresolved, widened_to: widened,
        note: added.length ? (widened ? `Nobody at ${kept.map(a => a.company_name).join(', ')} had exactly these job titles, so ${widened} were added. Check them before approving.` : null) || (unresolved.length ? `Not searched (Apollo could not find them by name): ${unresolved.join(', ')}.` : null) : namedCos ? `Apollo found nobody with these job titles at ${kept.map(a => a.company_name).join(', ')}. Add more job titles in the plan (Job titles to target).` : 'Apollo found nobody with these exact job titles in this region. Add more approved titles in Knowledge Base → Product-wise ICPs, or widen the region in the plan.' });
    } catch (e) { fail(res, e); }
  });

  // ---- People named in the prompt: LinkedIn lookup on the web (Claude) when Apollo is not connected or found nothing ----
  app.post('/api/abm-manager/plans/:id/flow/linkedin-web', async (req, res) => {
    try {
      const plan = await loadPlan(req.params.id); const cid = plan.campaign_id;
      if (!deps.webLinkedIn?.configured()) throw err(503, 'Claude is not connected (ANTHROPIC_API_KEY), so LinkedIn cannot be searched on the web.');
      const todo = (await campaignPeople(cid)).filter(p => p.user_provided && p.status === 'SELECTED' && !p.linkedin_headline && !p.linkedin_web_at && (!deps.apolloConfigured() || p.profile_revealed_at)).slice(0, 10);
      let found = 0; const missing: string[] = [];
      for (const p of todo) {
        try {
          const r = await deps.webLinkedIn.find({ full_name: p.full_name, email: p.email || null, company: p.company_name || null, job_title: p.current_job_title || null });
          await deps.upsert('people', { id: p.id, linkedin_web_at: now(), linkedin_source: r.source_url || null,
            ...(r.linkedin_url ? { professional_profile_url: p.professional_profile_url || r.linkedin_url } : {}), ...(r.headline ? { linkedin_headline: r.headline } : {}),
            ...(r.company_about ? { company_about: p.company_about || r.company_about } : {}), ...(!p.current_job_title && r.job_title ? { current_job_title: r.job_title } : {}), ...(!p.company_name && r.company ? { company_name: r.company } : {}) });
          if (r.headline || r.linkedin_url) found++; else missing.push(p.full_name);
        } catch (e: any) { await deps.upsert('people', { id: p.id, linkedin_web_at: now() }); missing.push(`${p.full_name} (${e?.message || 'error'})`); }
      }
      deps.afterStep?.(cid, 'LinkedIn');
      res.json({ checked: todo.length, found, not_found: missing, done: todo.length < 10 });
    } catch (e) { fail(res, e); }
  });

  // ---- Step 3: approve people (they then show in People Research; companies in Company Research) ----
  app.post('/api/abm-manager/plans/:id/flow/approve-people', async (req, res) => {
    try {
      const plan = await loadPlan(req.params.id); const approver = String(req.body?.approver || '').trim();
      if (!approver) throw err(400, 'Enter your name as approver.');
      const ids: string[] | null = Array.isArray(req.body?.ids) ? req.body.ids : null; const decision = req.body?.decision === 'reject' ? 'REJECTED' : 'SELECTED';
      const all = (await campaignPeople(plan.campaign_id)).filter(p => ids ? ids.includes(p.id) : p.status === 'PENDING_APPROVAL');
      // Strict ICP: only people whose job title matches an approved ICP title, or people you named yourself, can be approved.
      const { titles } = campaignTitles(await deps.find('icp_profiles', 'icp_' + plan.campaign_id), (await titlesFor(plan)).titles);
      const inIcp = (p: any) => p.user_provided || !!matchTitle(p.current_job_title, titles);
      const ppl = decision === 'SELECTED' ? all.filter(inIcp) : all; const outside = decision === 'SELECTED' ? all.filter(p => !inIcp(p)) : [];
      for (const p of ppl) await deps.upsert('people', { id: p.id, status: decision, approved_by: approver, approved_at: now() });
      for (const p of outside) await deps.upsert('people', { id: p.id, status: 'REJECTED', rejected_reason: 'Job title is outside the approved ICP titles', approved_by: approver, approved_at: now() });
      deps.afterStep?.(plan.campaign_id, 'people review');
      res.json({ updated: ppl.length, status: decision, outside_icp: outside.map(p => `${p.full_name} (${p.current_job_title || 'no title'})`) });
    } catch (e) { fail(res, e); }
  });

  // ---- Steps 4 and 6: Apollo enrichment (LinkedIn headline + company About, and work emails) ----
  // Without confirm it only returns the credit cost. With approver + confirm it runs (max 40 per call; call again for the rest).
  app.post('/api/abm-manager/plans/:id/flow/apollo', async (req, res) => {
    try {
      const plan = await loadPlan(req.params.id); const cid = plan.campaign_id;
      const what: 'profiles' | 'emails' = req.body?.what === 'emails' ? 'emails' : 'profiles';
      const ids: string[] | null = Array.isArray(req.body?.ids) && req.body.ids.length ? req.body.ids : null;
      const sel = (await campaignPeople(cid)).filter(p => p.status === 'SELECTED' && (!ids || ids.includes(p.id)));
      const todoAll = what === 'profiles' ? sel.filter(p => !p.profile_revealed_at)
        : sel.filter(p => !p.email && !(p.profile_revealed_at && p.apollo_no_email));       // Apollo already said "no email" → don't pay again
      // People already bought from Apollo (any campaign) come from the database: no credits.
      const saved = profileIndex(deps.savedProfiles ? await deps.savedProfiles() : []);
      const fromDb = todoAll.filter(p => saved(p)); const todo = todoAll.filter(p => !saved(p));
      const skippedNoEmail = what === 'emails' ? sel.filter(p => !p.email && p.profile_revealed_at && p.apollo_no_email).length : 0;
      const left = creditsLeft(plan);
      const summary = { what, count: todo.length, from_database: fromDb.length, credits: todo.length, credits_left: left, budget: plan.apollo_credit_budget ?? null, already_done: sel.length - todoAll.length - skippedNoEmail, apollo_has_no_email: skippedNoEmail };
      if (req.body?.confirm !== true) return res.json({ preview: true, ...summary });
      const approver = String(req.body?.approver || '').trim();
      if (!approver) throw err(400, 'Enter your name as approver. This uses Apollo credits.');
      const unsubAll = new Set((await store.getCollection<any>(UNSUB)).map(u => String(u.email || '').toLowerCase()));
      const applyProfile = async (p: any, prof: any, rawId: string | null, how: string) => {
        const per = prof.person || {}; const org = prof.organization || {};
        const email = per.email && !/unavailable|not_found/i.test(String(per.email_status || '')) ? String(per.email) : null;
        await deps.upsert('people', { id: p.id, apollo_person_id: rawId || per.apollo_id || p.apollo_person_id || null,
          first_name: per.first_name || p.first_name || null, last_name: per.last_name || p.last_name || null, full_name: per.name || p.full_name,
          linkedin_headline: per.headline || null, professional_profile_url: per.linkedin_url || p.professional_profile_url || null,
          company_about: org.description || p.company_about || null, company_linkedin_url: org.linkedin_url || null,
          // An email the user gave in the prompt is kept; Apollo's is used only when there is none.
          ...(email && !(p.user_provided && p.email) ? { email, verification_status: per.email_status || 'unknown' } : {}), apollo_no_email: !email && !p.email,
          ...(p.user_provided ? { current_job_title: p.current_job_title || per.title || null, company_name: p.company_name || org.name || null } : {}),
          profile_revealed_at: now(), revealed_by: approver, profile_source: how });
        if (p.target_account_id && org.name) {
          const acc = await deps.find('target_accounts', p.target_account_id);
          await deps.upsert('target_accounts', { id: p.target_account_id, about: acc?.about || org.description || null, linkedin_url: acc?.linkedin_url || org.linkedin_url || null,
            industry: acc?.industry || org.industry || null, employee_count: acc?.employee_count || org.employees || null, location: acc?.location || org.hq || null });
        }
        if (email) {
          const drafts = await store.getCollection<any>(DRAFTS); const i = drafts.findIndex(d => d.id === p.id);
          if (i > -1 && !drafts[i].to_email) { drafts[i] = { ...drafts[i], to_email: email, updated_at: now() }; await store.setCollection(DRAFTS, drafts); }
        }
        return { email, unsub: !!(email && unsubAll.has(email.toLowerCase())) };
      };
      let reused = 0, reusedEmails = 0;
      for (const p of fromDb) { const r = await applyProfile(p, saved(p), null, 'database (already bought from Apollo)'); reused++; if (r.email) reusedEmails++; }
      if (!todo.length) { if (fromDb.length) deps.afterStep?.(cid, 'Apollo'); return res.json({ ...summary, done: true, enriched: reused, emails_found: reusedEmails, from_database: reused, credits_used: 0, not_found: [] }); }
      if (!deps.apolloConfigured()) throw err(503, 'Apollo is not connected (APOLLO_API_KEY).');
      let batch = todo.slice(0, 40); let budgetRaisedTo: number | null = null, overBudget = 0;
      if (left != null && batch.length > left) {
        if ((plan.defaulted || []).includes('apollo_credit_budget')) {
          // The prompt set no budget, so the default only guards against surprises: it grows to cover the people you approved.
          budgetRaisedTo = Number(plan.apollo_credits_used || 0) + todo.length;
          await savePlan(plan.id, { apollo_credit_budget: budgetRaisedTo }); plan.apollo_credit_budget = budgetRaisedTo;
        } else { overBudget = todo.length - left; batch = batch.slice(0, left); }   // a budget you set is kept: use what is left
      }
      if (!batch.length) return res.json({ ...summary, done: true, enriched: reused, emails_found: reusedEmails, from_database: reused, credits_used: 0, not_found: [], over_budget: overBudget,
        note: `The Apollo credit budget you set (${plan.apollo_credit_budget}) is used up, so ${overBudget} person(s) were not looked up. Raise the budget in the plan to include them.` });
      const out = { enriched: 0, emails_found: 0, not_found: [] as string[], unsubscribed: 0 };
      let used = 0;
      for (const p of batch) {
        try {
          const nm = splitName(p.full_name);
          const q = p.apollo_person_id ? { id: p.apollo_person_id } : { first_name: p.first_name || nm.first, last_name: p.last_name || nm.last || undefined, organization_name: p.company_name || undefined, linkedin_url: p.professional_profile_url || undefined, email: p.user_provided && p.email ? p.email : undefined };
          const raw = await deps.apolloMatch(q); used++;
          if (!raw) { out.not_found.push(p.full_name); await deps.upsert('people', { id: p.id, profile_revealed_at: now(), apollo_no_email: true }); continue; }
          const prof = await deps.saveProfile(raw);
          const r = await applyProfile(p, prof, raw.id || null, 'Apollo');
          if (r.unsub) out.unsubscribed++;
          if (r.email) out.emails_found++;
          out.enriched++;
        } catch (e: any) { out.not_found.push(`${p.full_name} (${e?.response?.status || e?.message || 'error'})`); }
      }
      await savePlan(plan.id, { apollo_credits_used: Number(plan.apollo_credits_used || 0) + used });
      deps.afterStep?.(cid, 'Apollo'); deps.log?.(`Campaign flow: Apollo ${what}`, `${cid}: ${used} credits by ${approver}`).catch(() => {});
      res.json({ ...summary, ...out, enriched: out.enriched + reused, emails_found: out.emails_found + reusedEmails, from_database: reused, credits_used: used, remaining: overBudget ? 0 : todo.length - batch.length, done: overBudget > 0 || todo.length <= batch.length,
        budget_raised_to: budgetRaisedTo, over_budget: overBudget,
        note: budgetRaisedTo ? `The default credit budget was raised to ${budgetRaisedTo} to cover the ${todo.length} approved people.` : overBudget ? `${overBudget} person(s) were not looked up: the credit budget you set (${plan.apollo_credit_budget}) is used up.` : null });
    } catch (e) { fail(res, e); }
  });
}
