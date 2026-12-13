// Companies named in the prompt: Apollo's free people search often has no company id or website on each person.
// They must still be kept (the search was limited to that company), and a wrong Apollo id must not hide them.
const F = await import(new URL('../src/server/campaignFlow.ts', import.meta.url).href);
const expressMod: any = await import('express'); const express = expressMod.default || expressMod;
const assert = (c: any, m: string) => { if (!c) { console.error('FAIL', m); process.exit(1); } console.log('ok  ', m); };
const db: Record<string, any[]> = {
  abm_campaign_plans: [{ id: 'plan1', status: 'launched', campaign_id: 'camp1', named_companies: ['mFilterIt'], job_titles: ['Business Analyst', 'Vice President'], geographies: ['India'], company_count: 1, contacts_per_company: 3 }],
  target_accounts: [{ id: 'acc_named_1', campaign_id: 'camp1', company_name: 'mFilterIt', official_domain: 'mfilterit.com', apollo_organization_id: 'wrong_org', from_company_list: true, selection_status: 'SELECTED' }],
  icp_profiles: [{ id: 'icp_camp1', campaign_id: 'camp1', status: 'approved', job_titles: ['Business Analyst', 'Vice President'], allowed_job_titles: ['Business Analyst', 'Vice President'] }],
  people: [], li_email_drafts: [],
};
const store = { getCollection: async (n: string) => JSON.parse(JSON.stringify(db[n] || [])), setCollection: async (n: string, r: any[]) => { db[n] = JSON.parse(JSON.stringify(r)); } };
const upsert = async (c: string, rec: any) => { const a = db[c] ||= []; const i = a.findIndex(x => x.id === rec.id); const m = i > -1 ? { ...a[i], ...rec } : { ...rec }; if (i > -1) a[i] = m; else a.unshift(m); return m; };
const find = async (c: string, id: string) => (db[c] || []).find(x => x.id === id) || null;
const payloads: any[] = [];
const person = (id: string, title: string) => ({ id, apollo_person_id: id, full_name: 'Person ' + id, first_name: 'Person', current_job_title: title, company_name: 'mFilterIt', company_domain: null, apollo_organization_id: null, name_obfuscated: true });
let mode = 'exact';
const app = express(); app.use(express.json());
F.registerCampaignFlowRoutes(app, store, {
  apolloConfigured: () => true,
  apolloSearch: async (p: any) => {
    payloads.push(p);
    if (p.organization_ids) return { people: [], total: 0 };                 // the wrong Apollo id finds nobody
    if (mode === 'many') {
      if (p.include_similar_titles) return { people: p.person_titles[0] === 'Business Leader' ? [person('v9', 'Head of Business')] : [], total: 1 };
      return { people: [person('m1', 'Business Analyst'), person('m2', 'Business Analyst'), person('m3', 'Vice President'), person('m4', 'Vice President'), person('m5', 'Sales Manager'), person('m6', 'Account Manager')], total: 6 };
    }
    if (mode === 'exact') return { people: [person('a', 'Business Analyst'), person('b', 'Vice President')], total: 2 };
    if (p.person_seniorities) return { people: [person('c', 'Chief Executive Officer')], total: 1 };
    return { people: [], total: 0 };
  },
  addPeopleToIcp: async (cid: string, ppl: any[]) => { const out = []; for (const p of ppl) out.push(await upsert('people', { ...p, campaign_id: cid })); return out; },
  upsert, find, icpEntries: async () => [],
});
const srv = app.listen(0); const base = `http://127.0.0.1:${(srv.address() as any).port}/api/abm-manager/plans/plan1/flow`;
const call = async (path: string) => { const r = await fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); return { status: r.status, j: await r.json() }; };
try {
  let r = await call('/find-people');
  assert(payloads.some(p => (p.q_organization_domains_list || []).includes('mfilterit.com')), 'searches by the website domain too, not only the Apollo id');
  assert(r.status === 200 && r.j.added === 2, `people without company id or website in Apollo's answer are kept (got ${JSON.stringify(r.j)})`);
  db.people = []; mode = 'leaders'; payloads.length = 0;
  r = await call('/find-people');
  assert(r.j.added === 1 && /leaders/.test(r.j.note || ''), `nobody with the titles: the company's leaders are found and the note says so (got ${JSON.stringify(r.j)})`);
  // 5 ICP titles, contacts per company 3: everyone with an ICP title at the company is found, and a title nobody
  // has exactly gets a similar-title search.
  db.people = []; mode = 'many'; payloads.length = 0;
  db.abm_campaign_plans[0].job_titles = db.icp_profiles[0].job_titles = db.icp_profiles[0].allowed_job_titles = ['Business Analyst', 'Vice President', 'Sales Manager', 'Account Manager', 'Business Leader'];
  r = await call('/find-people');
  assert(r.j.added === 7, `all 6 people with ICP titles plus 1 by similar title for "Business Leader", not capped at 3 (got ${r.j.added})`);
  assert(db.people.find(x => x.id === 'pers_v9' || x.id === 'v9')?.matched_icp_title === 'Business Leader', 'the similar-title person is shown under the ICP title it was found for');
  console.log('all named company Apollo tests passed');
} finally { srv.close(); }
process.exit(0);
