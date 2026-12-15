// People named in the AI ABM Manager prompt, strict ICP approval, and the link / UTM report under each email preview.
// Run: npx tsx tests/namedPeople.test.mts
const M = await import(new URL('../src/server/abmManager.ts', import.meta.url).href);
const C = await import(new URL('../src/server/campaignFlow.ts', import.meta.url).href);
const F = await import(new URL('../src/server/emailFacts.ts', import.meta.url).href);
const expressMod: any = await import('express'); const express = expressMod.default || expressMod;
const assert = (c: any, m: string) => { if (!c) { console.error('FAIL', m); process.exit(1); } console.log('ok  ', m); };

const prompt = `Run a Mule Account Detection campaign on these people:
Rohit Verma, rohit.verma@axisbank.com, Chief Risk Officer, Axis Bank
- Neha Gupta <neha@kotak.com> Head of Fraud
Also ankit@hdfcbank.com`;
const n = M.namedPeople([{ full_name: 'Rohit Verma', email: 'ROHIT.VERMA@axisbank.com', job_title: 'Chief Risk Officer', company: 'Axis Bank', linkedin_url: 'not a url' }, { full_name: 'Bad', email: 'no-at-sign' }], prompt);
assert(n.length === 3, `AI list + every email in the prompt (${n.map((x: any) => x.email).join(', ')})`);
assert(n[0].email === 'rohit.verma@axisbank.com' && n[0].linkedin_url === null, 'email lower-cased, invalid LinkedIn dropped, one entry per email');
assert(n.some((x: any) => x.email === 'neha@kotak.com' && /Neha Gupta/.test(x.full_name)), 'name read from the same line');
assert(n.some((x: any) => x.email === 'ankit@hdfcbank.com' && x.full_name), 'an email alone still becomes a person');
const plan = M.normalizePlan({ campaign_name: 'Named', named_people: [] }, prompt, ['Mule Account Detection Solution']);
assert(plan.named_people.length === 3 && plan.notes.some((x: string) => /only on the 3 people/.test(x)) && !plan.notes.some((x: string) => /No target country/.test(x)), 'plan keeps the named people; no country needed');

// Plan numbers come from the named people, not the "at least 50 companies" rule.
M.fitPlanToNamed(plan);
assert(plan.company_count === 3 && plan.contacts_per_company === 1, `3 companies (from email domains), 1 contact each (${plan.company_count}/${plan.contacts_per_company})`);
const two = M.fitPlanToNamed({ named_people: [{ full_name: 'A', company: 'Zepto' }, { full_name: 'B', company: 'zepto' }, { full_name: 'C', company: 'Axis Bank' }], company_count: 50, contacts_per_company: 3, defaulted: ['company_count', 'contacts_per_company', 'company_size'], company_size: '100+ employees' });
assert(two.company_count === 2 && two.contacts_per_company === 2 && !two.defaulted.length && two.company_size === null, 'same company counted once; most people at one company; no default size');
const unnamed = M.normalizePlan({ campaign_name: 'Search' }, 'Target banks in India', []); M.fitPlanToNamed(unnamed);
assert(unnamed.company_count >= 50, 'plans without named people keep the at-least-50 rule');
const filled = M.fillFromNamedFacts(plan, { geographies: ['India'], industries: ['Banking'], preferred_products: ['mule account detection solution', 'Made Up'], company_size: '10000+ employees' }, ['Mule Account Detection Solution']);
assert(plan.geographies[0] === 'India' && plan.industries[0] === 'Banking' && plan.preferred_products.join() === 'Mule Account Detection Solution' && plan.company_size === '10000+ employees', `empty fields filled from the companies (${filled.join(', ')})`);
const kept = M.fillFromNamedFacts(plan, { geographies: ['UAE'] }, []);
assert(!kept.length && plan.geographies[0] === 'India', 'fields already set are not overwritten');
assert(/Chief Risk Officer/.test(M.namedFactsPrompt(plan.named_people, ['X'])), 'facts prompt lists the people');

// launch: named people go in directly, the research workflow is not started
const mem: Record<string, any[]> = {};
const store = { getCollection: async (c: string) => mem[c] || [], setCollection: async (c: string, items: any[]) => { mem[c] = items; } };
let started = 0; let addedTo = ''; let addedN = 0;
const app = express(); app.use(express.json());
M.registerAbmManagerRoutes(app, store, { extract: async () => ({ campaign_name: 'Named', named_people: [] }), products: () => ['Mule Account Detection Solution'], createWorkflow: async () => ({ id: 'w1', campaign_id: 'c1' }), linkWorkflow: async () => {}, startWorkflow: async () => { started++; }, updateCampaign: async () => {}, workflowSummary: async () => null,
  addNamedPeople: async (cid: string, ppl: any[]) => { addedTo = cid; addedN = ppl.length; return ppl.length; } });
const server = app.listen(0); const base = `http://127.0.0.1:${(server.address() as any).port}`;
const post = (path: string, body: any) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());
const made = await post('/api/abm-manager/plan', { prompt });
const l = await post(`/api/abm-manager/plans/${made.plan.id}/launch`, { approver: 'Test' });
assert(l.plan?.status === 'launched' && addedTo === 'c1' && addedN === 3 && started === 0, 'launch adds the named people and does not start company/people search');
// Named companies + job titles + country: no company search, no "at least 50", titles come from the prompt.
const coPlan = M.normalizePlan({ campaign_name: 'Banks', named_companies: ['Axis Bank', 'Kotak Mahindra Bank', 'axis bank'], job_titles: ['Chief Risk Officer', 'Head of Fraud'], geographies: ['India'] }, 'Target Axis Bank and Kotak Mahindra Bank in India: Chief Risk Officer, Head of Fraud', []);
M.fitPlanToNamed(coPlan);
assert(coPlan.named_companies.length === 2 && coPlan.company_count === 2 && coPlan.job_titles.length === 2, 'named companies deduped; company count = 2; prompt titles kept');
assert(coPlan.notes.some((n: string) => /2 companies you named/.test(n)), 'plan says it runs only on the named companies');
const noCountry = M.normalizePlan({ named_companies: ['Zepto'] }, 'Target Zepto', []);
assert(!noCountry.notes.some((n: string) => /No target country/.test(n)), 'named companies need no country');
let coAdded: any = null; let coStarted = 0;
const appCo = express(); appCo.use(express.json());
const mem2: Record<string, any[]> = {};
M.registerAbmManagerRoutes(appCo, { getCollection: async (c: string) => mem2[c] || [], setCollection: async (c: string, i: any[]) => { mem2[c] = i; } } as any, { extract: async () => ({ campaign_name: 'Banks', named_companies: ['Axis Bank'], job_titles: ['CRO'] }), products: () => [], createWorkflow: async () => ({ id: 'w2', campaign_id: 'c2' }), linkWorkflow: async () => {}, startWorkflow: async () => { coStarted++; }, updateCampaign: async () => {}, workflowSummary: async () => null,
  addNamedCompanies: async (cid: string, cos: string[]) => { coAdded = { cid, cos }; return cos.length; } });

server.close();

// strict ICP: approving people outside the approved titles rejects them; named people are always allowed
mem['abm_campaign_plans'] = [{ id: 'p1', campaign_id: 'c9', preferred_products: [] }];
mem['people'] = [
  { id: 'a', campaign_id: 'c9', full_name: 'In ICP', current_job_title: 'Chief Risk Officer', status: 'PENDING_APPROVAL' },
  { id: 'b', campaign_id: 'c9', full_name: 'Outside', current_job_title: 'Software Engineer', status: 'PENDING_APPROVAL' },
  { id: 'c', campaign_id: 'c9', full_name: 'Named', current_job_title: 'Intern', status: 'PENDING_APPROVAL', user_provided: true },
];
const app2 = express(); app2.use(express.json());
C.registerCampaignFlowRoutes(app2, store, { apolloConfigured: () => false, apolloSearch: async () => ({ people: [], total: 0 }), apolloMatch: async () => null, saveProfile: async (r: any) => r, addPeopleToIcp: async () => [],
  upsert: async (coll: string, rec: any) => { const all = mem[coll] || []; const i = all.findIndex(x => x.id === rec.id); if (i > -1) all[i] = { ...all[i], ...rec }; else all.push(rec); mem[coll] = all; return rec; },
  find: async (coll: string, id: string) => (mem[coll] || []).find(x => x.id === id) || null,
  icpEntries: async () => [{ title: 'Chief Risk Officer', product: 'Mule' }] });
const s2 = app2.listen(0); const b2 = `http://127.0.0.1:${(s2.address() as any).port}`;
const ap = await fetch(b2 + '/api/abm-manager/plans/p1/flow/approve-people', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ approver: 'T' }) }).then(r => r.json());
const st = Object.fromEntries(mem['people'].map(p => [p.id, p.status]));
assert(st.a === 'SELECTED' && st.c === 'SELECTED' && st.b === 'REJECTED' && ap.outside_icp.length === 1, 'outside-ICP person rejected; ICP and named people approved');
s2.close();

// link report
const html = `<p><a href="https://tinyurl.com/abc">how the checks work</a></p><a href="https://tinyurl.com/btn" style="display:inline-block;padding:14px 32px;">Book a demo</a><a href="{{UNSUB}}">unsubscribe</a><a href="https://drive.google.com/x">deck</a>`;
const short = { 'https://www.mfilterit.com/mule': 'https://tinyurl.com/abc', 'https://www.mfilterit.com/contact-us': 'https://tinyurl.com/btn' };
const tagged = { 'https://www.mfilterit.com/mule': 'https://www.mfilterit.com/mule?utm_source=abm_email&utm_medium=email&utm_campaign=banks&utm_content=solution&utm_term=security', 'https://www.mfilterit.com/contact-us': 'https://www.mfilterit.com/contact-us?utm_source=abm_email&utm_medium=email&utm_campaign=banks' };
const rows = F.linkReport(html, short, tagged);
assert(rows.length === 3, 'unsubscribe link left out');
assert(rows[0].ok && rows[0].short && rows[0].utm.utm_term === 'security' && rows[0].final_url.includes('/mule?'), 'short solution link traced to its UTM page');
assert(rows[1].kind === 'button' && !rows[1].ok && /utm_content/.test(rows[1].problem), 'button missing utm_content is flagged');
assert(rows[2].ok && /not a page on your website/.test(rows[2].problem), 'outside link noted, not failed');
// ICP titles for a campaign (strict order) and product names written differently.
assert(C.sameProduct('Mule Account Detection Solution', 'Mule account detection & transaction laundering'), 'product names written differently still match');
assert(!C.sameProduct('Web Traffic Validation', 'Mobile Ad Fraud Detection & Prevention'), 'different products do not match');
assert(!C.sameProduct('Google Ad Fraud Detection', 'Meta Ad Fraud Detection'), 'Google and Meta ad fraud are different products');
assert(C.campaignTitles({ job_titles_locked: true, allowed_job_titles: ['CRO'], status: 'approved' }, ['CMO']).titles.join() === 'CRO', 'locked ICP titles first');
assert(C.campaignTitles({ status: 'approved', job_titles: ['CMO'] }, ['Head of Fraud']).source === 'product_icps', 'approved Product-wise ICP titles before the ICP Builder titles');
assert(C.campaignTitles({ status: 'approved', job_titles: ['CMO'] }, []).source === 'approved_icp', 'ICP approved in ICP Builder is used when there are no Product-wise ICP titles');
assert(!C.campaignTitles({ status: 'draft', job_titles: ['CMO'] }, []).titles.length, 'an ICP nobody approved gives no titles');
{ const srv2 = appCo.listen(0); const b2 = `http://127.0.0.1:${(srv2.address() as any).port}`;
  const p2 = (path: string, body: any) => fetch(b2 + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());
  const m2 = await p2('/api/abm-manager/plan', { prompt: 'Target Axis Bank, CRO' });
  const l2 = await p2(`/api/abm-manager/plans/${m2.plan.id}/launch`, { approver: 'Test' });
  assert(l2.plan?.status === 'launched' && coAdded?.cid === 'c2' && coAdded.cos[0] === 'Axis Bank' && coStarted === 0, 'launch with named companies adds them and skips company search (no country needed)');
  srv2.close(); }
console.log('all named people / strict ICP / link report tests passed'); process.exit(0);
