// Campaign flow tests: approved-title matching, people picking, credit budget, and the routes end to end
// with an in-memory store and a fake Apollo (no network, no database).
// Run: npx tsx tests/campaignFlow.test.mts
const F = await import(new URL('../src/server/campaignFlow.ts', import.meta.url).href);
const expressMod: any = await import('express'); const express = expressMod.default || expressMod;
const assert = (c: any, m: string) => { if (!c) { console.error('FAIL', m); process.exit(1); } console.log('ok  ', m); };

// ---- pure helpers
const approved = ['VP Marketing', 'Head of Growth', 'CMO'];
assert(F.matchTitle('VP Marketing', approved) === 'VP Marketing', 'exact title matches');
assert(F.matchTitle('VP Marketing, India & MENA', approved) === 'VP Marketing', 'approved title inside a longer title matches');
assert(F.matchTitle('Chief Marketing Officer', approved) === null, 'a different wording is NOT treated as approved (CMO ≠ Chief Marketing Officer)');
assert(F.matchTitle('Senior VP Marketingops', approved) === null, 'partial words do not match');
assert(F.matchTitle('Head of Growth & Performance', approved) === 'Head of Growth', 'ampersand handled');
assert(F.sameProduct('Mobile Ad Fraud Detection & Prevention', 'mobile ad fraud detection') && !F.sameProduct('Brand Safety', 'Affiliate Fraud'), 'product names match loosely, different products do not');
const rows = [
  { id: 'p1', full_name: 'A One', current_job_title: 'VP Marketing', apollo_organization_id: 'o1', company_domain: 'o1.com' },
  { id: 'p2', full_name: 'B Two', current_job_title: 'Head of Growth', apollo_organization_id: 'o1', company_domain: 'o1.com' },
  { id: 'p3', full_name: 'C Three', current_job_title: 'CMO', apollo_organization_id: 'o1', company_domain: 'o1.com' },
  { id: 'p4', full_name: 'D Four', current_job_title: 'Software Engineer', apollo_organization_id: 'o2', company_domain: 'o2.com' },
  { id: 'p5', full_name: 'E Five', current_job_title: 'CMO', apollo_organization_id: 'o3', company_domain: 'o3.com' },
  { id: 'p6', full_name: 'F Six', current_job_title: 'CMO', apollo_organization_id: 'o4', company_domain: 'o4.com' },
  { id: 'p7', full_name: 'G Seven', current_job_title: 'CMO', apollo_organization_id: 'o5', company_domain: 'o5.com' },
];
const pk = F.pickPeople(rows, approved, { companies: 2, perCompany: 2, skipIds: new Set(['p5']) });
assert(pk.people.map((p: any) => p.id).join() === 'p1,p2,p6', `max 2 per company, 2 companies, skips people already in the campaign (got ${pk.people.map((p: any) => p.id)})`);
assert(pk.title_mismatch === 1 && pk.already_in_campaign === 1 && pk.people[0].matched_icp_title === 'VP Marketing', 'counts title mismatches and keeps the matched approved title');
assert(F.companyTags(['Fintech', 'fintech '], ['Gaming', 'Fintech']).join() === 'Fintech,Gaming', 'company search tags: industries then product tags, no duplicates');
assert(F.creditsLeft({ apollo_credit_budget: 10, apollo_credits_used: 7 }) === 3 && F.creditsLeft({}) === null, 'credits left from the plan budget');

// ---- routes, end to end (in-memory store, fake Apollo)
const db: Record<string, any[]> = {
  abm_campaign_plans: [{ id: 'plan1', status: 'launched', campaign_id: 'camp1', preferred_products: ['Mobile Ad Fraud Detection & Prevention'], geographies: ['India'], industries: ['fintech'], company_count: 2, contacts_per_company: 2, apollo_credit_budget: 3, apollo_credits_used: 0 }],
  people: [], target_accounts: [], icp_profiles: [], li_email_drafts: [], email_unsubscribes: [{ email: 'b.two@o1.com' }],
};
const store = { getCollection: async (n: string) => JSON.parse(JSON.stringify(db[n] || [])), setCollection: async (n: string, r: any[]) => { db[n] = JSON.parse(JSON.stringify(r)); } };
const upsert = async (c: string, rec: any) => { const a = db[c] ||= []; const i = a.findIndex(x => x.id === rec.id); const m = i > -1 ? { ...a[i], ...rec } : { ...rec }; if (i > -1) a[i] = m; else a.unshift(m); return m; };
const find = async (c: string, id: string) => (db[c] || []).find(x => x.id === id) || null;
let searchPayload: any = null; let matches = 0; let coSearch: any = null; let apolloCompanyCalls = 0;
const app = express(); app.use(express.json());
F.registerCampaignFlowRoutes(app, store, {
  apolloConfigured: () => true,
  apolloSearch: async (payload: any) => { searchPayload = payload; return { people: rows.map(r => ({ ...r, apollo_person_id: r.id, first_name: r.full_name.split(' ')[0], name_obfuscated: true })), total: rows.length }; },
  apolloMatch: async (q: any) => { matches++; const r = rows.find(x => x.id === q.id); return r ? { id: r.id, first_name: r.full_name.split(' ')[0], last_name: r.full_name.split(' ')[1], name: r.full_name, headline: `${r.current_job_title} | fintech`, email: r.id === 'p3' ? null : `${r.full_name.toLowerCase().replace(' ', '.')}@${r.apollo_organization_id}.com`, email_status: 'verified', organization: { name: 'Org ' + r.apollo_organization_id } } : null; },
  saveProfile: async (raw: any) => ({ person: { ...raw, linkedin_url: 'https://www.linkedin.com/in/' + raw.id }, organization: { name: raw.organization.name, description: 'About ' + raw.organization.name } }),
  addPeopleToIcp: async (cid: string, ppl: any[]) => { const out = []; for (const p of ppl) { await upsert('target_accounts', { id: 'acc_' + p.apollo_organization_id, campaign_id: cid, selection_status: 'SELECTED' }); out.push(await upsert('people', { ...p, campaign_id: cid, target_account_id: 'acc_' + p.apollo_organization_id, icp_id: 'icp_' + cid, status: 'PENDING_APPROVAL' })); } return out; },
  apolloCompanySearch: async () => { apolloCompanyCalls++; return { organizations: [], total: 0 }; },
  aiCompanies: { configured: () => true, find: async (q: any) => { coSearch = q; const co = (d: string) => ({ name: 'Org ' + d, domain: d + '.com', website: `https://${d}.com`, country: 'India', industry: 'fintech', reason: 'fits', source_url: `https://news.example.com/${d}`, source_title: 'News', employees: 250, employee_source_url: `https://www.linkedin.com/company/${d}` });
    return { companies: [co('o1'), co('o3'), co('o9')], dropped: [{ name: 'Tiny Co', why: 'fewer than 100 employees (20)' }], searches: 5, model: 'test', short: true }; } },
  upsert, find,
  icpEntries: async () => [{ title: 'VP Marketing', product: 'Mobile Ad Fraud Detection', seniority: 'vp' }, { title: 'Head of Growth', product: 'Mobile Ad Fraud Detection' }, { title: 'CMO', product: 'Mobile Ad Fraud Detection' }, { title: 'Brand Manager', product: 'Brand Safety' }],
});
const srv = app.listen(0); const base = `http://127.0.0.1:${(srv.address() as any).port}/api/abm-manager/plans/plan1/flow`;
const call = async (path: string, body?: any) => { const r = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); const t = await r.text(); let j: any = {}; try { j = JSON.parse(t); } catch {} return { status: r.status, j }; };
try {
  let r = await call('/companies', { confirm: true, approver: 'Tester' }); assert(r.status === 404 && apolloCompanyCalls === 0, 'the Apollo company search is gone (no credits)');
  r = await call('/companies-ai', {});
  assert(r.status === 200 && r.j.added === 3 && coSearch.geographies[0] === 'India', `3 companies found by Claude (got ${r.j.added})`);
  assert(coSearch.target >= 50 && coSearch.minEmployees === 100, `asks Claude for at least 50 companies with 100+ employees (got ${coSearch.target}, ${coSearch.minEmployees})`);
  assert(r.j.total === 3 && r.j.target >= 50 && /3 of \d+ companies/.test(r.j.note || ''), 'says honestly that fewer than 50 were found');
  assert(db.target_accounts.every(a => a.from_company_list && a.selection_status === 'REVIEW' && a.employee_count === 250 && /linkedin/.test(a.employee_source_url)), 'saved with employee count and its source, waiting for approval');
  assert((db.abm_campaign_plans[0].apollo_credits_used || 0) === 0, 'no Apollo credits used');
  r = await call('/companies/approve', { approver: 'Tester' }); assert(r.j.approved === 3, 'company list approved');
  r = await call('/companies/select', { ids: ['acc_web_o9_com'], keep: false }); assert(r.j.updated === 1, 'a company can be removed from the list');
  r = await call('/find-people', {}); assert(r.status === 409, 'finding people before the ICP is built is refused');
  r = await call('/icp', {}); assert(r.status === 200 && r.j.titles.join() === 'VP Marketing,Head of Growth,CMO', 'ICP uses only the approved titles for the plan product (Brand Manager left out)');
  r = await call('/find-people', {}); assert(r.status === 409, 'finding people before the ICP is approved is refused');
  db.icp_profiles[0].status = 'approved';
  r = await call('/find-people', {}); assert(r.status === 200 && r.j.added === 3 && r.j.companies === 2, `3 people (max 2 per company) at the 2 listed companies (got ${r.j.added}/${r.j.companies})`);
  assert(searchPayload.include_similar_titles === false && [...searchPayload.q_organization_domains_list].sort().join() === 'o1.com,o3.com' && !searchPayload.person_locations, 'Apollo asked for exact titles only inside the kept companies (o9 removed)');
  assert(!db.people.some(p => ['p6', 'p7'].includes(p.id)), 'nobody from companies outside the list');
  r = await call('/find-people', {}); assert(r.j.added === 1, `running again adds only new people (got ${r.j.added})`);
  r = await call('/approve-people', {}); assert(r.status === 400, 'approving needs an approver name');
  r = await call('/approve-people', { approver: 'Tester', ids: ['p1', 'p2', 'p3'] }); assert(r.j.updated === 3, '3 people approved');
  r = await call('/apollo', { what: 'profiles' }); assert(r.j.preview && r.j.credits === 3 && matches === 0, 'without confirm: shows 3 credits and spends nothing');
  r = await call('/apollo', { what: 'profiles', confirm: true }); assert(r.status === 400 && matches === 0, 'with confirm but no approver: refused, nothing spent');
  db.abm_campaign_plans[0].apollo_credit_budget = 0;
  r = await call('/apollo', { what: 'profiles', confirm: true, approver: 'Tester' }); assert(r.status === 200 && r.j.done && r.j.over_budget === 3 && matches === 0 && /budget you set/.test(r.j.note), 'a budget you set that is used up: nothing spent, the run goes on with a note (no stop)');
  // A default budget (not in the prompt) grows to cover the approved people instead of stopping the campaign.
  db.abm_campaign_plans[0].apollo_credit_budget = 1; db.abm_campaign_plans[0].defaulted = ['apollo_credit_budget'];
  db.li_email_drafts.push({ id: 'p1', campaign_id: 'camp1', to_email: null, subject: 's' });
  r = await call('/apollo', { what: 'profiles', confirm: true, approver: 'Tester' });
  assert(r.status === 200 && r.j.enriched === 3 && r.j.credits_used === 3 && r.j.emails_found === 2 && r.j.unsubscribed === 1, `profiles revealed, 2 emails, 1 unsubscribed seen (got ${JSON.stringify(r.j)})`);
  const p1 = db.people.find(p => p.id === 'p1');
  assert(p1.first_name === 'A' && p1.last_name === 'One' && p1.linkedin_headline === 'VP Marketing | fintech' && p1.company_about === 'About Org o1', 'first/last name, LinkedIn headline and company About saved');
  assert(db.li_email_drafts[0].to_email === 'a.one@o1.com', 'a draft written before the email was found gets the address');
  assert(db.target_accounts.find(a => a.id === 'acc_o1').about === 'About Org o1', 'company About saved on the target account (Company Research)');
  assert(db.abm_campaign_plans[0].apollo_credits_used === 3, 'credits used recorded on the plan');
  assert(db.abm_campaign_plans[0].apollo_credit_budget === 3 && r.j.budget_raised_to === 3, 'default budget raised from 1 to 3 to cover the approved people');
  r = await call('/apollo', { what: 'emails' }); assert(r.j.count === 0 && r.j.apollo_has_no_email === 1, 'find emails does not pay again for someone Apollo already had no email for');
  r = await call(''); assert(r.status === 200 && r.j.people.total === 4 && r.j.company_list.length === 3 && r.j.people.unsubscribed === 1 && r.j.rows.find((x: any) => x.id === 'p2').unsubscribed, 'status shows people and the unsubscribed person');
} finally { srv.close(); }
console.log('all campaign flow tests passed');
