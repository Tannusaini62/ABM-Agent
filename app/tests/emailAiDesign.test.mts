// Design with AI: the AI's blocks are cleaned, links outside mFilterIt are removed, fake case studies are dropped.
// Run: npx tsx tests/emailAiDesign.test.mts
const D = await import(new URL('../src/server/emailAiDesign.ts', import.meta.url).href);
const expressMod: any = await import('express'); const express = expressMod.default || expressMod;
const assert = (c: any, m: string) => { if (!c) { console.error('FAIL', m); process.exit(1); } console.log('ok  ', m); };
const solutions = [{ product: 'App Fraud Detection', url: 'https://www.mfilterit.com/app-fraud-detection' }];
const aiReply = JSON.stringify({ subject: 'Stop paying for fake installs', preheader: 'A quick idea for your team', hero_title: 'Every install should be real', hero_subtitle: 'App fraud detection by mFilterIt',
  blocks: [
    { type: 'text', props: { text: 'Hi *|FNAME|*,\n\nSee https://evil.example.com for more.' } },
    { type: 'solution', props: { title: 'App Fraud Detection', text: 'Finds fake installs.', url: 'https://www.mfilterit.com/app-fraud-detection' } },
    { type: 'case_study', props: { title: 'Made-up case', text: '90% saved', url: 'https://fake.example.com/case' } },
    { type: 'script', props: { text: '<script>' } },
    { type: 'cta', props: { label: 'Book a call', url: 'https://other.example.com' } },
  ] });
let gotPrompt = '';
const app = express(); app.use(express.json());
D.registerEmailAiDesign(app, { configured: () => true, solutions,
  search: async () => [{ title: 'App fraud page', text: 'mFilterIt detects install fraud.', canonical_url: 'https://www.mfilterit.com/app-fraud-detection' }],
  generate: async (p: string) => { gotPrompt = p; return { text: '```json\n' + aiReply + '\n```', provider: 'OpenAI', model: 'test' }; } });
const server = app.listen(0); const base = `http://127.0.0.1:${(server.address() as any).port}`;
const r = await fetch(base + '/api/email-designer/ai-design', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ goal: 'fake installs', solution: 'App Fraud Detection', role: 'CMO' }) }).then(r => r.json());
assert(r.subject === 'Stop paying for fake installs' && r.provider === 'OpenAI', 'subject and provider returned');
assert(r.blocks.map((b: any) => b.type).join() === 'text,solution,cta', `unknown block types and the unlinked case study are dropped (got ${r.blocks.map((b: any) => b.type)})`);
assert(!r.blocks[0].props.text.includes('evil.example.com') && r.blocks[0].props.text.includes('*|FNAME|*'), 'links outside mFilterIt are removed from text; merge tag kept');
assert(r.blocks[2].props.url === 'https://www.mfilterit.com/contact-us', 'button link that is not an mFilterIt page goes to the contact page');
assert(r.blocks[1].props.url === 'https://www.mfilterit.com/app-fraud-detection', 'official product link kept');
assert(gotPrompt.includes('mFilterIt detects install fraud.') && gotPrompt.includes('App Fraud Detection'), 'Knowledge Base facts and the product are given to the AI');
const empty = await fetch(base + '/api/email-designer/ai-design', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
assert(empty.status === 400, 'asks for a topic when nothing is given');
server.close(); console.log('all email AI design tests passed'); process.exit(0);
