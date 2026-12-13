// Rule checker. Run: npx tsx tests/flowChecker.test.mts (no database)
const F = await import(new URL('../src/server/flowChecker.ts', import.meta.url).href);
const assert = (c: any, m: string) => { if (!c) { console.error('FAIL', m); process.exit(1); } console.log('ok  ', m); };
const good = 'Hi Asha,\n\nShort note about ad fraud on your app installs.\n\nTeam mFilterIt';
const base = () => ({
  campaign: { id: 'c1', name: 'Test' },
  plan: { campaign_id: 'c1', company_count: 2, contacts_per_company: 2, apollo_credit_budget: 10, apollo_credits_used: 3 },
  icp: { id: 'icp_c1', status: 'approved', job_titles: ['Head of Marketing'], job_titles_locked: true },
  approvedTitles: ['Head of Marketing'],
  accounts: [{ id: 'a1', campaign_id: 'c1', selection_status: 'SELECTED', company_name: 'Acme', official_domain: 'acme.com' }],
  people: [{ id: 'p1', campaign_id: 'c1', status: 'SELECTED', full_name: 'Asha Rao', first_name: 'Asha', current_job_title: 'Head of Marketing', approved_by: 'me', email: 'asha@acme.com', target_account_id: 'a1' }],
  drafts: [{ id: 'p1', person_id: 'p1', campaign_id: 'c1', to_name: 'Asha Rao', to_email: 'asha@acme.com', subject: 'App installs', body: good, opt_links: 'two', status: 'approved', send_status: 'sent', sent_at: '2026-12-01',
    links: [{ type: 'solution', url: 'https://www.mfilterit.com/app-fraud' }, { type: 'blog', url: 'https://www.mfilterit.com/blog/x' }] }],
  unsubscribed: [] as any[],
});
const issues = (r: any, step: string) => r.steps.find((s: any) => s.key === step).issues.map((i: any) => i.rule);

const ok = F.checkCampaign(base());
assert(ok.summary.errors === 0 && ok.summary.warnings === 0, `clean campaign passes (got ${ok.summary.errors} errors, ${ok.summary.warnings} warnings)`);
assert(ok.steps.every((s: any) => s.status === 'ok'), 'every step ok');

let d = base(); d.icp.job_titles.push('Intern');
assert(issues(F.checkCampaign(d), 'icp').includes('Only approved job titles'), 'extra ICP title is an error');

d = base(); d.people[0].current_job_title = 'Sales Intern';
assert(issues(F.checkCampaign(d), 'people').includes('Only approved job titles'), 'person with wrong title is an error');

d = base(); d.drafts[0].links.push({ type: 'other', url: 'https://example.com' });
let r = F.checkCampaign(d);
assert(issues(r, 'emails').includes('Exactly two links') && issues(r, 'emails').includes('Only mfilterit.com links'), 'extra link and non-mFilterIt link');

d = base(); d.drafts[0].links = [d.drafts[0].links[0]];
r = F.checkCampaign(d);
assert(issues(r, 'emails').includes('One related blog link'), 'missing blog link');

d = base(); d.drafts[0].body = 'Hello Asha,\n\nWe leverage robust tools — 90% better.\n\nThanks';
r = F.checkCampaign(d);
const e = issues(r, 'emails');
assert(e.includes('Greeting "Hi <first name>,"') && e.includes('Sign-off "Team mFilterIt"'), 'wrong greeting and sign-off');
assert(e.includes('Plain, human wording') && e.includes('No unsupported claims'), 'AI words, dash and number flagged');

d = base(); d.drafts[0].status = 'draft';
assert(issues(F.checkCampaign(d), 'sending').includes('Human approval before sending'), 'sent without approval');

d = base(); d.unsubscribed = [{ email: 'ASHA@acme.com', at: '2026-11-01' }];
assert(issues(F.checkCampaign(d), 'sending').includes('Never email unsubscribed people'), 'sent after unsubscribe is an error');
d = base(); d.unsubscribed = [{ email: 'asha@acme.com', at: '2026-12-05' }];
assert(!issues(F.checkCampaign(d), 'sending').includes('Never email unsubscribed people'), 'unsubscribed after sending is not an error');

d = base(); d.accounts.push({ id: 'a2', campaign_id: 'c1', selection_status: 'SELECTED', company_name: 'Acme copy', official_domain: 'acme.com' });
assert(issues(F.checkCampaign(d), 'companies').includes('No duplicate companies'), 'duplicate company');

d = base(); d.plan.apollo_credits_used = 11;
assert(issues(F.checkCampaign(d), 'credits').includes('Stay within the credit budget'), 'credit budget');

d = base(); d.icp.status = 'draft';
assert(issues(F.checkCampaign(d), 'icp').includes('Approve the ICP first'), 'people before ICP approval');

d = base(); d.people[0].status = 'PENDING_APPROVAL';
assert(issues(F.checkCampaign(d), 'emails').includes('Emails only for approved people'), 'email for unapproved person');

const empty = F.checkCampaign({ ...base(), plan: null, icp: null, accounts: [], people: [], drafts: [] });
assert(empty.summary.errors === 0 && empty.steps.every((s: any) => s.status === 'not_started'), 'new campaign: nothing started, no errors');
// People named in the prompt: no ICP needed, any job title allowed. Found people without an ICP are still an error.
d = base(); (d as any).icp = null; d.people.forEach((p: any) => { p.user_provided = true; p.current_job_title = 'Chief Marketing Officer'; }); d.accounts.forEach((a: any) => { a.user_provided = true; });
assert(!issues(F.checkCampaign(d), 'icp').includes('ICP before people'), 'named people need no ICP');
assert(!issues(F.checkCampaign(d), 'people').includes('Only approved job titles'), 'named people keep their title');
d = base(); (d as any).icp = null;
assert(issues(F.checkCampaign(d), 'icp').includes('ICP before people'), 'found people still need an ICP');
console.log('all rule checker tests passed');
