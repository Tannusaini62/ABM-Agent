// Mail Chain, email banner and inline pictures. Run: npx tsx tests/mailChain.test.mts (no network, no database)
const M = await import(new URL('../src/server/mailChain.ts', import.meta.url).href);
const B = await import(new URL('../src/server/brandImages.ts', import.meta.url).href);
const I = await import(new URL('../src/server/inlineImages.ts', import.meta.url).href);
const assert = (c: any, m: string) => { if (!c) { console.error('FAIL', m); process.exit(1); } console.log('ok  ', m); };
const DAY = 86_400_000; const t0 = Date.parse('2026-12-13T09:00:00Z');
const opts = { max: 3, gap_days: 3 };
const e1 = { id: 'p1', person_id: 'p1', send_status: 'sent', sent_at: new Date(t0).toISOString() };

// ---- chain logic
assert(M.chainId('p1', 1) === 'p1' && M.chainId('p1', 2) === 'p1~s2' && M.personOf({ id: 'p1~s3' }) === 'p1', 'draft ids: email 1 keeps the person id, follow-ups get ~s2 / ~s3');
assert(M.nextChainAction([{ id: 'p1', status: 'draft' }], [], opts).action === 'stop', 'no follow-up before email 1 is sent');
let n = M.nextChainAction([e1], [], { ...opts, now: t0 + 2 * DAY });
assert(n.action === 'wait' && n.step === 2 && n.due_at === '2026-12-16T09:00:00.000Z', 'email 1 sent 13 Dec → email 2 waits until 16 Dec (3 days)');
n = M.nextChainAction([e1], [], { ...opts, now: t0 + 3 * DAY });
assert(n.action === 'write' && n.branch === 'not_opened', 'after 3 days, not opened → new angle');
n = M.nextChainAction([e1], [{ draft_id: 'p1', type: 'open' }], { ...opts, now: t0 + 3 * DAY });
assert(n.action === 'write' && n.branch === 'opened', 'opened → deeper email');
n = M.nextChainAction([e1], [{ draft_id: 'p1', type: 'open', bot: true }], { ...opts, now: t0 + 3 * DAY });
assert(n.branch === 'not_opened', 'a security-scanner open does not count');
assert(M.nextChainAction([e1], [{ draft_id: 'p1', type: 'reply' }], { ...opts, now: t0 + 5 * DAY }).action === 'stop', 'a reply stops the chain');
assert(M.nextChainAction([e1], [], { ...opts, now: t0 + 5 * DAY, unsubscribed: true }).action === 'stop', 'unsubscribed stops the chain');
assert(M.nextChainAction([{ ...e1, bounced: true }], [], { ...opts, now: t0 + 5 * DAY }).action === 'stop', 'a bounce stops the chain');
const e2 = { id: 'p1~s2', person_id: 'p1', chain_step: 2, send_status: 'sent', sent_at: new Date(t0 + 3 * DAY).toISOString() };
n = M.nextChainAction([e2, e1], [{ draft_id: 'p1', type: 'open' }], { ...opts, now: t0 + 6 * DAY });
assert(n.action === 'write' && n.step === 3 && n.branch === 'not_opened', 'email 3 depends on email 2 being opened, not email 1');
n = M.nextChainAction([e1, e2], [{ draft_id: 'p1~s2', type: 'click' }], { ...opts, now: t0 + 6 * DAY });
assert(n.branch === 'opened', 'a click on email 2 counts as opened');
const e3 = { id: 'p1~s3', person_id: 'p1', chain_step: 3, send_status: 'sent', sent_at: new Date(t0 + 6 * DAY).toISOString() };
assert(M.nextChainAction([e1, e2, e3], [], { ...opts, now: t0 + 20 * DAY }).action === 'stop', 'stops after 3 emails');
n = M.nextChainAction([e1, { id: 'p1~s2', chain_step: 2, status: 'approved' }], [], { ...opts, now: t0 + 4 * DAY });
assert(n.action === 'send' && n.id === 'p1~s2', 'a written, unsent follow-up is sent next');
assert(M.chainLength(M.DEFAULT_CHAIN, { follow_ups: 2 }) === 3 && M.chainLength(M.DEFAULT_CHAIN, { follow_ups: 0 }) === 1 && M.chainLength(M.DEFAULT_CHAIN, {}) === 3, 'chain length: 3 by default, plan can ask for fewer');
assert(M.chainLength({ ...M.DEFAULT_CHAIN, enabled: false }, {}) === 1, 'turned off → only email 1');
const cs = M.cleanSettings({ emails: 9, gap_days: 0, auto_send: false });
assert(cs.emails === 3 && cs.gap_days === 1 && cs.auto_send === false && cs.enabled === true, 'settings are kept in range');

// ---- follow-up brief
const base = { step: 2, max: 3, gap_days: 3, first_name: 'Asha', title: 'Chief Executive Officer', company: 'Acme Bank', product: 'Mule Account Detection Solution',
  previous: [{ step: 1, subject: 'acme bank mule checks', body: 'Hi Asha,\n\nOld body.\n\nTeam mFilterIt', opened: true }], points: [], client: null, sector: 'bank' };
const op = M.followUpBrief({ ...base, branch: 'opened', deck_text: '- (Deck) Checks 40 signals per account', case_study: { title: 'Case study: a private bank', text: 'Found mule accounts in 2 weeks' }, has_deck_link: true });
assert(/GOES DEEPER/.test(op) && /Checks 40 signals/.test(op) && /private bank/.test(op) && /presentation is linked/.test(op), 'opened brief: deeper, uses deck detail, case study and deck link');
assert(/CEO \/ Founder \/ MD/.test(op) && /Old body/.test(op) && /Hi Asha,/.test(op), 'written for the job title, with the earlier email to avoid repeating it');
const no = M.followUpBrief({ ...base, branch: 'not_opened', points: [{ id: 'x', text: '1 in 5 new accounts is a mule', number: '1 in 5', products: 'mule' }] });
assert(/DIFFERENT WAY/.test(no) && /NEW problem statement/.test(no) && /1 in 5 new accounts/.test(no), 'not-opened brief: new problem and a new number');

// ---- 600 × 200 banner
assert(B.bannerIconFor('Mule Account Detection Solution') === 'bank' && B.bannerIconFor('Mobile Ad Fraud Detection & Prevention') === 'phone' && B.bannerIconFor('Digital Commerce Intelligence') === 'cart' && B.bannerIconFor('Meta Ad Fraud Detection') === 'chart', 'a small vector that fits the product');
const svg = B.emailBannerSvg({ title: 'Stop <fake> clicks & bots', product: 'Meta Ad Fraud Detection' });
assert(svg.includes('width="600" height="200"') && svg.includes('#530093') && svg.includes('#A21094') && svg.includes('#FFCC29'), 'banner is 600 × 200 in the brand colours');
assert(svg.includes('Stop &lt;fake&gt; clicks &amp; bots') && svg.includes('data:image/png;base64,'), 'banner has the title (escaped) and the mFilterIt logo');
const png = await B.renderEmailBanner({ title: 'Catch mule accounts early', product: 'Mule Account Detection Solution' });
assert(png.subarray(1, 4).toString() === 'PNG' && png.readUInt32BE(16) === 600 && png.readUInt32BE(20) === 200, 'renders a 600 × 200 PNG');

// ---- inline pictures (logo always shows)
assert(I.imageRefOf('https://x.app.github.dev/brand/mfilterit-logo.png')?.kind === 'logo', 'finds the logo link on any address');
assert(I.imageRefOf('https://h/api/email-assets/ast_b12ab/raw')?.id === 'ast_b12ab' && I.imageRefOf('https://h/api/email-assets/banner?v=3')?.kind === 'designer_banner', 'finds library and designer banners');
assert(I.imageRefOf('https://x.app.github.dev/api/email-banner/p1~s2.png?v=Hello')?.id === 'p1~s2', 'finds each email\'s own banner link');
assert(I.imageRefOf('https://h/api/t/o/abc.gif') === null, 'leaves the open-tracking pixel as a link');
const html = '<img src="https://priv.dev/brand/mfilterit-logo.png"><img src="https://priv.dev/api/email-assets/ast_b1/raw"><img src="https://priv.dev/brand/mfilterit-logo.png"><img src="https://priv.dev/api/email-assets/ast_gone/raw">';
const r = await I.inlineImages(html, async (ref: any) => ref.kind === 'logo' ? { mime: 'image/png', data: Buffer.from('L') } : ref.id === 'ast_b1' ? { mime: 'image/png', data: Buffer.from('B') } : null);
assert(r.images.length === 2 && (r.html.match(/cid:logo-colour@mfilterit/g) || []).length === 2 && r.html.includes('cid:ast_b1@mfilterit'), 'logo and banner go inside the email (one attachment each)');
assert(r.html.includes('https://priv.dev/api/email-assets/ast_gone/raw'), 'a picture that cannot be loaded keeps its link');
const att = I.graphAttachments(r.images)[0];
assert(att.isInline === true && att.contentId === 'logo-colour@mfilterit' && att['@odata.type'] === '#microsoft.graph.fileAttachment', 'Outlook attachments are inline with a content id');
console.log('all mail chain, banner and inline picture tests passed');
