// Outlook sending and email metrics, end to end, with an in-memory store and a fake Microsoft Graph (no network).
// Checks: UTM links are kept and tracked, opens/clicks are counted once each, scanners are not counted,
// two events at the same moment are both saved, replies are read from the inbox, unsubscribed people are skipped.
// Run: npx tsx tests/outlookMetrics.test.mts
const O = await import(new URL('../src/server/outlook.ts', import.meta.url).href);
const expressMod: any = await import('express'); const express = expressMod.default || expressMod;
const assert = (c: any, m: string) => { if (!c) { console.error('FAIL', m); process.exit(1); } console.log('ok  ', m); };

const utm = 'https://www.mfilterit.com/ad-fraud?utm_source=abm_email&utm_medium=email&utm_campaign=q4_fintech&utm_content=product_page';
const cta = 'https://www.mfilterit.com/contact?utm_source=abm_email&utm_medium=email&utm_campaign=q4_fintech&utm_content=button';
const draft = (id: string, email: string) => ({ id, campaign_id: 'camp1', to_email: email, to_name: 'Test ' + id, subject: 'Hello', status: 'approved', company: 'Org',
  links: [{ type: 'solution', title: 'Ad Fraud', url: 'https://www.mfilterit.com/ad-fraud' }],
  utm: { 'https://www.mfilterit.com/ad-fraud': utm, 'https://www.mfilterit.com/contact': cta },
  short: { 'https://www.mfilterit.com/ad-fraud': utm, 'https://www.mfilterit.com/contact': cta },
  html: `<img src="https://private-app.github.dev/brand/mfilterit-logo.png" alt="mFilterIt"><p>Hi</p><a href="${utm}">Ad Fraud</a> <a href="${cta}">Book a call</a>` });
const db: Record<string, any[]> = { li_email_drafts: [draft('d1', 'a@org.com'), draft('d2', 'b@org.com')], li_email_events: [], email_unsubscribes: [{ email: 'b@org.com' }],
  email_design: [{ id: 'default', click_tracking: true }] };   // this test covers counting clicks through the app
// Slow store so concurrent writes would overwrite each other without the write lock.
const pause = () => new Promise(r => setTimeout(r, 15));
const store = { getCollection: async (n: string) => { await pause(); return JSON.parse(JSON.stringify(db[n] || [])); }, setCollection: async (n: string, r: any[]) => { await pause(); db[n] = JSON.parse(JSON.stringify(r)); } };

// Fake Microsoft Graph
const sentBodies: string[] = []; const sentItems: any[] = []; const sentAttachments: any[][] = []; let inbox: any[] = [];
const realFetch = globalThis.fetch;
globalThis.fetch = (async (url: any, init: any = {}) => {
  const u = String(url);
  if (!u.startsWith('https://graph.microsoft.com/')) return realFetch(url, init);
  const json = (b: any, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
  // Only sendMail is allowed (Mail.Send). Creating a draft in /me/messages needs Mail.ReadWrite, which IT did not grant.
  if (u.endsWith('/me/messages') && init.method === 'POST') return json({ error: { code: 'ErrorAccessDenied', message: 'Access is denied. Check credentials and try again.' } }, 403);
  if (u.endsWith('/me/sendMail') && init.method === 'POST') { const m = JSON.parse(init.body).message; sentBodies.push(m.body.content); sentAttachments.push(m.attachments || []);
    sentItems.push({ id: 's' + sentBodies.length, conversationId: 'conv' + sentBodies.length, internetMessageId: '<x>', subject: m.subject, toRecipients: m.toRecipients, sentDateTime: new Date().toISOString(),
      singleValueExtendedProperties: m.singleValueExtendedProperties }); return new Response(null, { status: 202 }); }
  if (u.includes('/me/mailFolders/sentitems/messages')) return json({ value: sentItems });
  if (/\/me\/messages\/[^/]+\/send$/.test(u)) return new Response(null, { status: 202 });
  if (u.includes('/me/mailFolders/inbox/messages')) return json({ value: inbox });
  return json({ error: { message: 'unexpected ' + u } }, 400);
}) as any;
O.__setOutlookAccessForTest('test-token');
process.env.APP_URL = 'https://abm.example.com'; // a public address: links go through click tracking

const app = express(); app.use(express.json());
O.registerOutlookRoutes(app, store);
const server = app.listen(0); const port = (server.address() as any).port; const base = `http://127.0.0.1:${port}`;
const H = { 'content-type': 'application/json', 'x-forwarded-proto': 'http', 'x-forwarded-host': `127.0.0.1:${port}` };
const post = (p: string, b: any) => fetch(base + p, { method: 'POST', headers: H, body: JSON.stringify(b) }).then(r => r.json());
const HUMAN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36';

// ---- send
const s = await post('/api/li-emails/send', { ids: ['d1', 'd2'] });
assert(s.results.find((r: any) => r.id === 'd1')?.status === 'sent', 'approved email is sent through Outlook');
assert(s.results.find((r: any) => r.id === 'd2')?.status === 'skipped' && sentBodies.length === 1, 'unsubscribed person is skipped, nothing sent to them');
const html = sentBodies[0];
const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map(m => m[1]);
const tracked = hrefs.filter(h => h.includes('/api/t/c/'));
assert(tracked.length === 2 && tracked.map(h => decodeURIComponent(h.split('?u=')[1])).join() === [utm, cta].join(), 'both links go through click tracking and keep their full UTM link');
assert(html.includes('src="cid:logo-colour@mfilterit"') && sentAttachments[0].some((a: any) => a.isInline && a.contentId === 'logo-colour@mfilterit' && a.contentBytes.length > 100), 'the mFilterIt logo is sent inside the email (shows even when the app address is private)');
assert(/\/api\/t\/o\/[^"]+\.gif/.test(html) && hrefs.some(h => h.includes('/api/t/u/')), 'open image and unsubscribe link are added');

assert(!O.privateBase('https://abm.example.com') && O.privateBase('https://x-3000.app.github.dev') && O.privateBase('http://localhost:3000'), 'a Codespaces or localhost address counts as private');
const direct = O.trackedHtml('<a href="https://tinyurl.com/abc">x</a>', 'd9', 'https://x-3000.app.github.dev');
assert(direct.includes('href="https://tinyurl.com/abc"') && !direct.includes('/api/t/c/'), 'on a private address links go straight to the mFilterIt page (no app redirect)');
// Pretend the email went out a minute ago (scanners click within seconds; people do not).
db.li_email_drafts[0].sent_at = new Date(Date.now() - 60_000).toISOString();

// ---- opens: two at the same moment, plus a scanner
const pixel = html.match(/src="([^"]+\/api\/t\/o\/[^"]+)"/)![1].replace(/^https?:\/\/[^/]+/, base);
const open = (ua: string) => fetch(pixel, { headers: { 'user-agent': ua } }).then(r => r.arrayBuffer());
await Promise.all([open(HUMAN), open(HUMAN), open('Mozilla/5.0 (compatible; Proofpoint URL Defense scanner)')]);
// ---- clicks: a person clicks the product page; a Safe Links scanner clicks the button
const click = (href: string, ua: string) => fetch(href.replace(/^https?:\/\/[^/]+/, base), { headers: { 'user-agent': ua }, redirect: 'manual' });
const c1 = await click(tracked[0], HUMAN);
assert(c1.status === 302 && c1.headers.get('location') === utm, 'click goes to the exact page with UTM tags');
await click(tracked[1], 'Microsoft Office SafeLinks scanner');
const bad = await fetch(`${base}/api/t/c/${tracked[0].split('/api/t/c/')[1].split('?')[0]}?u=${encodeURIComponent('https://evil.example.com')}`, { redirect: 'manual' });
assert(bad.status === 404, 'a link that is not in the email is refused (no open redirect)');
await new Promise(r => setTimeout(r, 300)); // events are saved after the response

const evs = db.li_email_events;
assert(evs.filter(e => e.type === 'open').length === 3, `all 3 opens are saved even though they came at the same time (got ${evs.filter(e => e.type === 'open').length})`);
assert(evs.filter(e => e.bot).length === 2, 'the scanner open and the scanner click are marked as bots');

// ---- a reply arrives in the inbox
inbox = [{ id: 'in1', conversationId: 'conv1', subject: 'RE: Hello', from: { emailAddress: { address: 'a@org.com' } }, receivedDateTime: new Date().toISOString(), bodyPreview: 'Sounds good' }];
const m = await fetch(`${base}/api/li-emails/metrics?campaign_id=camp1`).then(r => r.json());
const t = m.totals; const r1 = m.recipients.find((x: any) => x.id === 'd1');
assert(t.sent === 1 && t.delivered === 1, `sent 1, delivered 1 (got ${t.sent}/${t.delivered})`);
assert(t.opened === 1 && r1.opens === 2, `opened 1 person, 2 real opens, scanner open not counted (got ${t.opened}, ${r1.opens})`);
assert(t.clicked === 1 && r1.clicks === 1, `clicked 1, scanner click not counted (got ${t.clicked}, ${r1.clicks})`);
assert(r1.links.length === 1 && r1.links[0].label === 'Product page: Ad Fraud' && r1.links[0].clicks === 1, 'the clicked link is named like in the email');
assert(t.replies === 1 && r1.replied, 'reply is read from the inbox automatically and counted');
assert(t.open_rate === 100 && t.click_rate === 100 && t.reply_rate === 100, 'rates are worked out from delivered emails');
const again = await fetch(`${base}/api/li-emails/metrics?campaign_id=camp1`).then(r => r.json());
assert(again.totals.replies === 1 && db.li_email_events.filter(e => e.type === 'reply').length === 1, 'the same reply is not counted twice');
// An email sent while the app address was private has no open image: it must not pull the open rate down.
db.li_email_drafts.push({ id: 'd_untracked', campaign_id: 'camp1', to_email: 'z@org.com', to_name: 'Z', status: 'approved', send_status: 'sent', channel: 'outlook', tracked: false, sent_at: new Date().toISOString() });
const mixed = (await fetch(`${base}/api/li-emails/metrics?campaign_id=camp1`).then(r => r.json())).totals;
assert(mixed.sent === 2 && mixed.untracked === 1 && mixed.open_rate === 100 && mixed.click_rate === 100, `untracked emails are left out of open/click rates (sent ${mixed.sent}, open rate ${mixed.open_rate})`);
db.li_email_drafts = db.li_email_drafts.filter((d: any) => d.id !== 'd_untracked');

// ---- unsubscribe
const u = hrefs.find(h => h.includes('/api/t/u/'))!;
await fetch(u.replace(/^https?:\/\/[^/]+/, base), { headers: { 'user-agent': 'Microsoft Office SafeLinks scanner' } });
await new Promise(r => setTimeout(r, 100));
assert(!db.email_unsubscribes.some(x => x.email === 'a@org.com'), 'a scanner opening the unsubscribe link does not unsubscribe the person');
await fetch(u.replace(/^https?:\/\/[^/]+/, base), { headers: { 'user-agent': HUMAN } });
assert(db.email_unsubscribes.some(x => x.email === 'a@org.com'), 'unsubscribe link adds the person to the do-not-email list');

// ---- unsubscribe by email (the mailto: link used when the app address is private): a new conversation
db.email_unsubscribes = db.email_unsubscribes.filter(x => x.email !== 'a@org.com');
inbox = [{ id: 'in2', conversationId: 'convNEW', subject: 'Unsubscribe', from: { emailAddress: { address: 'A@org.com' } }, receivedDateTime: new Date().toISOString(), bodyPreview: 'Please stop emailing me.' }];
await post('/api/li-emails/check-inbox', {});
assert(db.email_unsubscribes.some(x => x.email === 'a@org.com') && db.li_email_events.some(e => e.type === 'unsubscribe_request'), 'an "Unsubscribe" email from the prospect is read from the inbox and they are unsubscribed');
assert(db.li_email_events.filter(e => e.type === 'reply').length === 1, 'the unsubscribe email is not counted as a reply');

server.close(); O.__setOutlookAccessForTest(null);
console.log('all outlook metrics tests passed');
process.exit(0);
