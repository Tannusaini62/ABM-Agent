// Fast research: Claude reply parsing, URL matching, parallel stages and reuse of saved research.
// Run: npx tsx tests/fastResearch.test.mts (no database, no API keys: the AI is a fake that waits)
const F = await import(new URL('../src/server/fastAi.ts', import.meta.url).href);
const W = await import(new URL('../src/server/abmWorkflow.ts', import.meta.url).href);
const assert = (c: any, m: string) => { if (!c) { console.error('FAIL', m); process.exit(1); } console.log('ok  ', m); };

// Claude reply → text + sources → Gemini-style grounding (what the rest of the app reads)
const blocks = [
  { type: 'server_tool_use', name: 'web_search' },
  { type: 'web_search_tool_result', content: [{ url: 'https://www.acme.com/news/', title: 'Acme news', page_age: '2026-11-30' }, { url: 'https://example.org/a', title: 'A' }] },
  { type: 'text', text: '{"items":[]}', citations: [{ url: 'https://example.org/a', title: 'A' }] },
];
const r = F.readClaudeBlocks(blocks);
assert(r.text === '{"items":[]}', 'text read from the reply');
assert(r.sources.length === 3, 'every web result and citation kept as a source');
const g = F.toGroundingCandidate(r.text, r.sources);
assert(g.groundingMetadata.groundingChunks.length === 2, 'duplicate URLs removed in grounding');
assert(g.groundingMetadata.groundingChunks[0].web.uri === 'https://www.acme.com/news/', 'grounding has the real URL');

// Same page written differently still counts as cited; a different page does not
assert(W.urlKey('https://www.acme.com/news/') === W.urlKey('https://acme.com/news'), 'www and trailing slash ignored');
assert(W.urlKey('https://acme.com/news') !== W.urlKey('https://acme.com/blog'), 'different page is different');

// Parallel stages: a fake AI that takes 300 ms per call
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
let calls = 0;
const mem: Record<string, any[]> = {};
const store = { getCollection: async (c: string) => structuredClone(mem[c] || []), setCollection: async (c: string, v: any[]) => { mem[c] = structuredClone(v); } };
const ai = async (prompt: string) => {
  calls++; await sleep(300);
  if (prompt.startsWith('Research the company')) return { text: JSON.stringify({ description: 'x', score_breakdown: [{ factor: 'f', points: 70, evidence_url: 'https://acme.com/p' }] }), citations: [{ source_url: 'https://www.acme.com/p/', source: 'acme' }], provider: 'fake' };
  if (prompt.includes('"items"')) return { text: JSON.stringify({ items: [{ title: 't', summary: 's', entity: 'Acme', source_url: 'https://acme.com/p' }] }), citations: [{ source_url: 'https://www.acme.com/p/', source: 'acme' }], provider: 'fake' };
  return { text: JSON.stringify({ whats_happening: 'x', solution_demand: [], companies_with_buying_opportunity: [] }), citations: [], provider: 'fake' };
};
const eng = W.createWorkflowEngine(store as any, { ai, solutions: () => [{ product_name: 'Ad Fraud' }] } as any);
const w: any = { id: 'w1', goal: 'fintech', geography: 'UAE', stages: [] };
let t0 = Date.now(); const res = await eng.research(w); const researchMs = Date.now() - t0;
assert(res.findings.length === 4, `4 topic findings kept (URL written differently still matched), got ${res.findings.length}`);
assert(researchMs < 1000, `4 research topics run together: ${researchMs} ms (one after another would be ~1500 ms)`);

// Company research: 8 companies, 4 at a time, then reused from saved research
const companies = Array.from({ length: 8 }, (_, i) => ({ name: `Co${i}`, domain: `co${i}.com`, apollo_id: `a${i}` }));
const wf: any = { id: 'w2', goal: 'g', geography: 'UAE', stages: [{ key: 'companies', output: { companies, selected: companies.map(c => c.apollo_id) } }] };
calls = 0; t0 = Date.now();
const out1 = await eng.intelligence(wf); const firstMs = Date.now() - t0;
assert(out1.records.length === 8 && calls === 8, `8 companies researched (${calls} AI calls)`);
assert(firstMs < 1000, `8 companies, 4 at a time: ${firstMs} ms (one after another would be ~2400 ms)`);
assert(out1.records[0].account_score === 70 && out1.records[0].score_breakdown[0].evidence_url === 'https://www.acme.com/p/', 'score kept, evidence URL matched to the real search result');
calls = 0; t0 = Date.now();
const out2 = await eng.intelligence(wf);
assert(calls === 0 && out2.reused_from_saved === 8, `second run reuses saved research: ${calls} AI calls, ${Date.now() - t0} ms`);

// mapLimit keeps order and limits how many run at once
let running = 0, peak = 0;
const order = await F.mapLimit([5, 1, 3, 2], 2, async (x: number) => { running++; peak = Math.max(peak, running); await sleep(x * 20); running--; return x * 10; });
assert(JSON.stringify(order) === '[50,10,30,20]' && peak === 2, 'mapLimit keeps order and runs 2 at a time');
console.log('all fast research tests passed');
