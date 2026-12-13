// Cold email facts: product numbers, live clients (banks), job-title briefs, paragraph format, checks, list upload,
// and "change the campaign with a prompt" in the AI ABM Manager.
// Run: npx tsx tests/emailFacts.test.mts
import fs from 'fs';
const F = await import(new URL('../src/server/emailFacts.ts', import.meta.url).href);
const M = await import(new URL('../src/server/abmManager.ts', import.meta.url).href);
const expressMod: any = await import('express'); const express = expressMod.default || expressMod;
const assert = (c: any, m: string) => { if (!c) { console.error('FAIL', m); process.exit(1); } console.log('ok  ', m); };
const seedP = JSON.parse(fs.readFileSync(new URL('../src/data/email_data_points.json', import.meta.url), 'utf-8'));
const seedC = JSON.parse(fs.readFileSync(new URL('../src/data/live_clients.json', import.meta.url), 'utf-8'));
const points = F.toDataPoints([['Data point', 'Product mapping'], ...seedP.map((p: any) => [p.text, p.products])]);
const clients = F.toLiveClients([['Company', 'Product', 'Country'], ...seedC.map((c: any) => [c.company, c.product, c.country])]);
assert(points.length === 78 && clients.length > 150, `seed lists load (${points.length} numbers, ${clients.length} clients)`);
assert(!JSON.stringify(seedC).match(/@mfilterit|Amount|MF\//), 'live client seed has no owner emails, amounts or deal ids');
assert(F.numberOf('43% — Install-stage fraud found') === '43%' && F.numberOf('Money saved ₹41.6 Cr') === '₹41.6 Cr', 'number part of a data point');

const products = ['Full Funnel Ad Traffic Validation', 'Branding Campaign Validation', 'Web Traffic Validation', 'Meta Ad Fraud Detection', 'Google Ad Fraud Detection', 'Performance Max Ad Fraud Detection', 'Mobile Ad Fraud Detection & Prevention', 'Affiliate Fraud Detection & Monitoring', 'Direct Carrier Billing Fraud Prevention', 'Brand Safety and Ad Placement Monitoring', 'Digital Commerce Intelligence', 'AI-Powered Ecommerce Ad Management', 'mPulse by mFilterIt', 'Brand Protection', 'AI-Powered Counterfeit Detection', 'Scam++', 'Merchant Onboarding Verification', 'Mule Account Detection Solution'];
for (const p of products) assert(F.pointsFor(p, points, 'x').length > 0, `has numbers: ${p}`);
assert(F.pointsFor('Mule Account Detection Solution', points, '', 9).every((p: any) => /mule/i.test(p.products)), 'mule numbers come from the mule rows');
assert(F.pointsFor('Meta Ad Fraud Detection', points, '', 9).every((p: any) => /meta/i.test(p.text)), 'Meta numbers mention Meta');
const firsts = new Set(['p1', 'p2', 'p3', 'p4', 'p5', 'p6'].map(s => F.pointsFor('App Fraud', points, s)[0].id));
assert(firsts.size > 2, 'different people get different numbers');

assert(F.prospectSector({ company: 'Axis Bank', industry: 'Financial Services' }) === 'bank', 'bank by name');
assert(F.prospectSector({ company: 'Acme', industry: 'Banking' }) === 'bank', 'bank by industry');
assert(F.prospectSector({ company: 'Razorpay', industry: 'Financial Services' }) === 'bfsi', 'fintech is BFSI');
assert(F.prospectSector({ company: 'Zepto', industry: 'Retail' }) === null, 'retail is neither');
const c1 = F.pickClient({ company: 'Axis Bank', sector: 'bank' }, 'Mule Account Detection Solution', clients, 'p1');
assert(c1 && c1.is_bank && /transaction laundering/i.test(c1.product) && !/axis/i.test(c1.company), `bank prospect gets another bank on the same product (${c1?.company})`);
const c2 = F.pickClient({ company: 'HDFC Bank', sector: 'bank' }, 'Brand Protection', clients, 'p9');
assert(c2 && !/^hdfc/i.test(c2.company), 'never names the prospect itself');
assert(F.pickClient({ company: 'Zepto', sector: null }, 'Brand Protection', clients) === null, 'no client for non-BFSI');
assert(F.clientProductLabel('WEB Fraud Detection( PPC, Google, Facebook)', products) === 'Web Traffic Validation', 'client product named like the app');

assert(F.titleBrief('Chief Executive Officer').key === 'ceo' && F.titleBrief('CMO').key === 'cmo' && F.titleBrief('Chief Risk Officer').key === 'risk' && F.titleBrief('CFO').key === 'cfo' && F.titleBrief('VP Growth').key === 'growth', 'job titles get their own brief');
assert(F.titleBrief('Director', 'Head of Fraud Analytics at XYZ').key === 'ceo', 'title wins over headline');
assert(F.greetingName('Dr. VIJAY patil') === 'Vijay' && F.greetingName('S. Ramesh') === 'Ramesh' && F.greetingName('') === 'there', 'greeting name');

const body = 'Hi vijay,\n\nAxis Bank has a big payments book. mFilterIt saved ₹41.6 Cr across 1.75× campaigns. Banks lose money here.\n\nICICI Bank uses mFilterIt for this.\n\nWorth a 15-minute call?\n\nTeam mFilterIt';
const out = F.formatParagraphs(body, 'Vijay Patil');
assert(out.startsWith('Hi Vijay,') && out.includes('₹41.6 Cr across 1.75× campaigns.') && out.split('\n\n').length === 6, 'paragraphs kept, max 2 sentences each, numbers not split');

const pts = F.pointsFor('Mule Account Detection Solution', points, '', 3);
const good = { subject: 'axis bank mule checks', body: `Hi Priya,\n\nAxis Bank moves a lot of UPI money every day. ${pts[0].number} is what mFilterIt reports here, from the mule monitoring page.\n\nICICI Bank uses mFilterIt for transaction laundering checks, and the alerts go straight to the risk team.\n\nWould a short call this week work for you?\n\nTeam mFilterIt` };
const cl = { company: 'ICICI Bank', product: 'Transaction Laundering', country: 'India', contact_name: null, is_bank: true, is_bfsi: true, id: 'x' };
assert(F.emailProblems(good, { company: 'Axis Bank' }, { points: pts, client: cl }).length === 0, `a good email passes (${F.emailProblems(good, { company: 'Axis Bank' }, { points: pts, client: cl })})`);
const bad = F.emailProblems({ subject: 'Hi!', body: 'Hi Priya,\n\nWe leverage robust AI. It is great. Really great. Truly.\n\nKotak uses us.\n\nTeam mFilterIt' }, { company: 'Axis Bank' }, { points: pts, client: cl });
assert(bad.some((p: string) => /paragraph 1/.test(p)) && bad.some((p: string) => /ICICI/.test(p)) && bad.some((p: string) => /AI-sounding/.test(p)) && bad.some((p: string) => /more than 2 sentences/.test(p)), 'missing number, missing client, AI words and long paragraphs are caught');

// lists in the store + upload
const mem: Record<string, any[]> = {};
const store = { getCollection: async (c: string) => mem[c] || [], setCollection: async (c: string, items: any[]) => { mem[c] = items; } };
const app = express(); app.use(express.json());
F.registerEmailFactsRoutes(app, store, { seedPoints: () => seedP, seedClients: () => seedC });
const server = app.listen(0); const base = `http://127.0.0.1:${(server.address() as any).port}`;
const j = (path: string, method = 'GET', body?: any) => fetch(base + path, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then(async r => ({ status: r.status, ...(await r.json()) }));
let r = await j('/api/email-lists'); assert(r.data_points.length === 78 && r.live_clients.length === clients.length, 'lists seeded into the database on first use');
r = await j('/api/email-lists/live-clients', 'PUT', { rows: [['Deal Name', 'Stage', 'Amount'], ['Yes Bank_Brand Infringement_India', 'Live', 100], ['Old Co_App_India', 'Lost', 5]] });
assert(r.count === 1 && r.items[0].company === 'Yes Bank' && r.items[0].is_bank && !('amount' in r.items[0]), 'upload replaces the live list (only live rows, no amounts)');
r = await j('/api/email-lists'); assert(r.live_clients.length === 1 && r.data_points.length === 78 && r.uploads[0].id === 'live-clients', 'upload kept; seed not re-applied');
r = await j('/api/email-lists/data-points', 'PUT', { rows: [['Data point', 'Product mapping'], ['no number here', 'X']] }); assert(r.status === 400, 'a sheet without numbers is refused');

// change a campaign with a prompt
const plan = { id: 'plan_1', status: 'launched', prompt: 'x', created_at: '', updated_at: '', campaign_name: 'UAE banks', objective: null, geographies: ['UAE'], industries: ['Banking'], business_models: [], company_size: '100+ employees', company_count: 50, contacts_per_company: 3, preferred_products: [], duration_days: 14, follow_ups: 2, sending_mailbox: null, channel: 'Outlook', apollo_credit_budget: 50, execution_mode: 'review', defaulted: [], unknown_products: [], notes: [], campaign_id: 'c1' };
mem['abm_campaign_plans'] = [plan];
let saved: any = null; let gotPrompt = '';
const app2 = express(); app2.use(express.json());
M.registerAbmManagerRoutes(app2, store, { extract: async () => ({}), products: () => products, createWorkflow: async () => ({ id: 'w' }), linkWorkflow: async () => {}, startWorkflow: async () => {}, updateCampaign: async () => {}, workflowSummary: async () => null,
  interpretChange: async (p: string) => { gotPrompt = p; return { plan: { geographies: ['UAE', 'Saudi Arabia'], preferred_products: ['mule account detection'], bogus: 1 }, email: { cta_text: 'Book a free audit', cta_url: 'javascript:alert(1)', style_note: 'More formal.' }, rewrite_emails: true, summary: 'Done.' }; },
  getEmailSettings: async () => ({ cta_text: 'Book a 20-minute demo', cta_url: 'https://www.mfilterit.com/contact-us', style_note: null }),
  setEmailSettings: async (_c: string, s: any) => { saved = s; return { unsent: 4, updated: 4, ids: ['a', 'b', 'c', 'd'] }; } });
const s2 = app2.listen(0); const b2 = `http://127.0.0.1:${(s2.address() as any).port}`;
const ch = await fetch(b2 + '/api/abm-manager/plans/plan_1/change', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ instruction: 'Add Saudi, pitch mule detection, button Book a free audit, more formal' }) }).then(r => r.json());
assert(gotPrompt.includes('Add Saudi') && gotPrompt.includes('Book a 20-minute demo'), 'the AI sees the request and the current button');
assert(ch.plan.geographies.join() === 'UAE,Saudi Arabia' && ch.plan.preferred_products.join() === 'Mule Account Detection Solution' && ch.plan.company_count === 50, 'only the asked plan fields change; product matched to the catalogue');
assert(saved.cta_text === 'Book a free audit' && !('cta_url' in saved) && saved.style_note === 'More formal.', 'button text and writing note saved; unsafe link refused');
assert(ch.not_done.some((x: string) => /https/.test(x)) && ch.rewrite_suggested && ch.unsent_ids.length === 4, 'refused link reported; rewrite offered for unsent emails');
assert(mem['abm_campaign_plans'][0].changes.length === 1, 'change history kept on the plan');
server.close(); s2.close(); console.log('all email facts tests passed'); process.exit(0);
