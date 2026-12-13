// Accurate email numbers: each person once, private app address never in the email, scanners and our own
// test clicks not counted, a click counts as opened, mailto unsubscribe read from the inbox.
// Run: npx tsx tests/trackingAccuracy.test.mts (no network, no database)
const T = await import(new URL('../src/server/emailTracking.ts', import.meta.url).href);
const D = await import(new URL('../src/server/dedupe.ts', import.meta.url).href);
const O = await import(new URL('../src/server/outlook.ts', import.meta.url).href);
const H = await import(new URL('../src/server/campaignOverview.ts', import.meta.url).href);
const assert = (c: any, m: string) => { if (!c) { console.error('FAIL', m); process.exit(1); } console.log('ok  ', m); };
const HUMAN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36';
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

// ---- people counted once
const ppl = [
  { id: 'p1', campaign_id: 'c1', full_name: 'Asha Rao', company_name: 'Acme', email: 'Asha@Acme.com', status: 'SELECTED' },
  { id: 'p2', campaign_id: 'c2', full_name: 'Asha Rao', company_name: 'Acme', email: 'asha@acme.com', status: 'SELECTED' },        // same person, other campaign
  { id: 'p3', campaign_id: 'c1', full_name: 'Asha  Rao', company_name: 'ACME', status: 'DISCOVERED' },                            // added by name first
  { id: 'p4', campaign_id: 'c1', full_name: 'Ravi K', professional_profile_url: 'https://www.linkedin.com/in/ravik/', status: 'SELECTED' },
  { id: 'p5', campaign_id: 'c1', full_name: 'Ravi K', professional_profile_url: 'https://in.linkedin.com/in/ravik', email: 'ravi@b.com', status: 'SELECTED' },
  { id: 'p6', campaign_id: 'c1', full_name: 'No Data' }, { id: 'p7', campaign_id: 'c1', full_name: 'No Data 2' },
];
assert(D.uniquePeople(ppl).length === 4, `same email / LinkedIn / name at the same company count once (got ${D.uniquePeople(ppl).length})`);
assert(D.findSamePerson(ppl, { full_name: 'asha rao', company_name: 'acme' })?.id === 'p1', 'a named person already in the campaign is found, not added again');
const n = H.campaignCounts('c1', { accounts: [], people: ppl, drafts: [{ campaign_id: 'c1', send_status: 'sent', to_email: 'a@x.com' }, { campaign_id: 'c1', send_status: 'sent', to_email: 'A@x.com' }] });
assert(n.people === 4 && n.emails_sent === 1, `campaign counts each person once (people ${n.people}, emailed ${n.emails_sent})`);

// ---- bots and our own team
assert(T.botReason({ kind: 'click', ua: HUMAN, sentAt: ago(3000) }), 'a click 3 seconds after sending is a scanner');
assert(T.botReason({ kind: 'click', ua: HUMAN, method: 'HEAD', sentAt: ago(600_000) }), 'a HEAD request is a link checker');
assert(!T.botReason({ kind: 'click', ua: HUMAN, sentAt: ago(600_000) }), 'a browser click minutes later is a person');
assert(!T.botReason({ kind: 'open', ua: 'Mozilla/5.0 (Windows NT 10.0; Microsoft Outlook 16.0)', sentAt: ago(120_000) }), 'Outlook desktop loading the image is a real open');
const evs = [
  { type: 'click', draft_id: 'd1', url: 'a', at: '2026-12-13T10:00:00.000Z' }, { type: 'click', draft_id: 'd1', url: 'b', at: '2026-12-13T10:00:01.000Z' }, // scanner walks both links
  { type: 'click', draft_id: 'd2', url: 'a', at: '2026-12-13T11:00:00.000Z' }, { type: 'click', draft_id: 'd2', url: 'a', at: '2026-12-13T11:00:01.000Z' }, // a person double-clicks one link
  { type: 'click', draft_id: 'd3', url: 'a', at: '2026-12-13T11:00:00.000Z', internal: true },
  { type: 'open', draft_id: 'd4', at: '2026-12-13T11:00:00.000Z', bot: true },
];
const kept = T.countedEvents(evs);
assert(kept.length === 2 && kept.every((e: any) => e.draft_id === 'd2'), `scanner bursts, our own test clicks and bots are not counted (kept ${kept.length})`);

// ---- private app address: nothing in the email points at it
const base = 'https://ominous-spoon-3000.app.github.dev';
const html = `<a href="https://tinyurl.com/abc">Read</a><a href="${base}/s/AbC123">Old short link</a><a href="${base}/whatever">x</a><p>You can <a href="{{UNSUB}}">unsubscribe</a></p>`;
const out = O.trackedHtml(html, 'd1', base, { trackable: false, unsubscribeTo: 'sales@mfilterit.com', shortTargets: { AbC123: 'https://www.mfilterit.com/x?utm_source=abm_email' } });
assert(!out.includes('github.dev'), 'no github.dev link or image in an email sent from a private address');
assert(out.includes('href="https://tinyurl.com/abc"') && out.includes('href="https://www.mfilterit.com/x?utm_source=abm_email"'), 'links go straight to the mFilterIt page with UTMs');
assert(out.includes('href="mailto:sales@mfilterit.com?subject=Unsubscribe'), 'unsubscribe is an email to the sender');
assert(!out.includes('/api/t/o/'), 'no open image that would never load');
const pub = O.trackedHtml('<a href="https://tinyurl.com/abc">Read</a>{{UNSUB}}', 'd1', 'https://go.mfilterit.com', { trackable: true });
assert(pub.includes('https://go.mfilterit.com/api/t/c/') && pub.includes('/api/t/o/'), 'public address: click and open tracking are on');
assert(!(await T.isPublicBase('http://localhost:3000')), 'localhost is never public');
process.env.APP_URL = 'https://abm.mfilterit.com';
assert(await T.isPublicBase('https://abm.mfilterit.com'), 'APP_URL on your own domain is trusted as public');
T.__setPublicForTest(base, true);
assert(await T.isPublicBase(base), 'a Codespace whose port was made Public is used for tracking');
console.log('all tracking accuracy tests passed');
process.exit(0);
