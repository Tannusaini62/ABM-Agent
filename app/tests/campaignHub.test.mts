// Campaigns page counts and stage. Run: npx tsx tests/campaignHub.test.mts (no database)
const H = await import(new URL('../src/server/campaignOverview.ts', import.meta.url).href);
const assert = (c: any, m: string) => { if (!c) { console.error('FAIL', m); process.exit(1); } console.log('ok  ', m); };
const d = {
  accounts: [{ campaign_id: 'c1', selection_status: 'SELECTED' }, { campaign_id: 'c1', selection_status: 'NOT SELECTED' }, { campaign_id: 'c2', selection_status: 'SELECTED' }],
  people: [{ campaign_id: 'c1', status: 'SELECTED', email: 'a@x.com' }, { campaign_id: 'c1', status: 'PENDING_APPROVAL' }, { campaign_id: 'c1', status: 'REJECTED', email: 'r@x.com' }],
  drafts: [{ campaign_id: 'c1', status: 'approved', send_status: 'sent', replied: true }, { campaign_id: 'c1', status: 'draft' }],
};
const n = H.campaignCounts('c1', d);
assert(n.companies === 1 && n.companies_total === 2, 'only kept companies count');
assert(n.people === 2 && n.people_approved === 1 && n.with_email === 1, 'rejected people are left out');
assert(n.emails_written === 2 && n.emails_approved === 1 && n.emails_sent === 1 && n.replies === 1, 'email counts');
const st = H.campaignStage(n, 'approved');
assert(st.progress === 100 && st.stage === 'Emails sent', `stage and progress (got ${st.stage} ${st.progress})`);
const empty = H.campaignStage(H.campaignCounts('nope', d), null);
assert(empty.progress === 0 && empty.stage === 'Just created', 'new campaign');
console.log('all campaign hub tests passed');
