// Claude company finder: only real companies with a source page survive. Run: npx tsx tests/claudeCompanies.test.mts (no network)
const C = await import(new URL('../src/server/claudeCompanies.ts', import.meta.url).href);
const assert = (c: any, m: string) => { if (!c) { console.error('FAIL', m); process.exit(1); } console.log('ok  ', m); };
const text = 'Here you go:\n```json\n[{"name":"Acme Pay","domain":"https://www.acmepay.ae/about","country":"UAE","industry":"Fintech","source_url":"https://news.example.com/top-fintechs/"},' +
  '{"name":"Ghost Co","domain":"ghost.ae","source_url":"https://made-up.example.com/x"},{"name":"No Site","domain":"","source_url":"https://news.example.com/top-fintechs"},' +
  '{"name":"Acme Pay again","domain":"acmepay.ae","source_url":"https://news.example.com/top-fintechs"},{"name":"Old One","domain":"old.ae","source_url":"https://news.example.com/top-fintechs"}]\n```';
const raw = C.parseCompanyJson(text);
assert(raw.length === 5, 'reads the JSON list inside a code block');
assert(C.parseCompanyJson('no json here').length === 0, 'no list → nothing');
const r = C.filterCompanies(raw, [{ url: 'https://news.example.com/top-fintechs', title: 'Top fintechs' }], { exclude: ['old.ae'] });
assert(r.companies.length === 1 && r.companies[0].domain === 'acmepay.ae' && r.companies[0].website === 'https://acmepay.ae', 'keeps the real company with a clean website');
assert(r.companies[0].source_title === 'Top fintechs', 'keeps the source page');
const why = Object.fromEntries(r.dropped.map((d: any) => [d.name, d.why]));
assert(why['Ghost Co'] === 'source page not found in the search results', 'drops a company whose source was not in the search results');
assert(why['No Site'] === 'no website', 'drops a company without a website');
assert(why['Acme Pay again'] === 'already in the list' && why['Old One'] === 'already in the list', 'no duplicates and skips companies already in the campaign');
assert(!C.claudeConfigured() || !!process.env.ANTHROPIC_API_KEY, 'configured only with ANTHROPIC_API_KEY');

// Employee count: only companies with 100+ employees shown on a page from the search
const srcs = [{ url: 'https://news.example.com/list' }, { url: 'https://www.linkedin.com/company/big', title: 'Big on LinkedIn' }, { url: 'https://www.linkedin.com/company/small' }];
const emp = C.filterCompanies([
  { name: 'Big Co', domain: 'big.com', source_url: 'https://news.example.com/list', employees: '1,200+', employee_source_url: 'https://linkedin.com/company/big/' },
  { name: 'Small Co', domain: 'small.com', source_url: 'https://news.example.com/list', employees: 40, employee_source_url: 'https://www.linkedin.com/company/small' },
  { name: 'Guess Co', domain: 'guess.com', source_url: 'https://news.example.com/list', employees: 500, employee_source_url: 'https://made-up.example.com/size' },
  { name: 'Silent Co', domain: 'silent.com', source_url: 'https://news.example.com/list' },
], srcs, { minEmployees: 100 });
const ewhy = Object.fromEntries(emp.dropped.map((d: any) => [d.name, d.why]));
assert(emp.companies.length === 1 && emp.companies[0].employees === 1200 && emp.companies[0].employee_source_title === 'Big on LinkedIn', 'keeps 1,200+ employees with its LinkedIn page as proof');
assert(/fewer than 100/.test(ewhy['Small Co']), 'drops a company under 100 employees');
assert(/employee count/.test(ewhy['Guess Co']) && /employee count/.test(ewhy['Silent Co']), 'drops companies whose employee count has no page from the search');
assert(C.employeeNumber('about 2.5k employees') === 2500 && C.employeeNumber('500-1000') === 500 && C.employeeNumber('') === null, 'reads employee numbers');

// Keeps searching until 50 qualify (first 3 searches together, then top-ups that leave out what was found)
let calls = 0; const seenExclude: number[] = [];
const fake = async (q: any) => { calls++; seenExclude.push(q.exclude.length); const start = calls * 100;
  return { companies: Array.from({ length: 15 }, (_, i) => ({ name: 'C' + (start + i), domain: `c${start + i}.com`, employees: 300 })), dropped: [], searches: 3, model: 'fake' }; };
const many = await C.findManyCompanies({ products: [], industries: ['fintech'], geographies: ['UAE'], exclude: [], minEmployees: 100, target: 50 }, fake);
assert(many.companies.length >= 50 && !many.short, `reaches 50 companies (got ${many.companies.length} in ${calls} searches)`);
assert(seenExclude.slice(0, 5).every(n => n === 0), 'first searches run together with nothing left out');
let dry = 0;
const fewOnly = await C.findManyCompanies({ products: [], industries: ['x'], geographies: ['UAE'], exclude: [], minEmployees: 100, target: 50 }, async () => { dry++; return { companies: dry === 1 ? [{ name: 'Only', domain: 'only.com', employees: 150 }] : [], dropped: [], searches: 1, model: 'fake' }; });
assert(fewOnly.companies.length === 1 && fewOnly.short && dry <= 16, `stops when nothing new is found and reports the shortfall (${dry} searches)`);
// OpenAI: sources come from web_search_call.action.sources and url_citation annotations.
const oa = C.openAiSources({ output: [
  { type: 'web_search_call', action: { sources: [{ url: 'https://a.example.com/list' }, { url: 'https://b.example.com/x', title: 'B' }] } },
  { type: 'web_search_call', action: {} },
  { type: 'message', content: [{ type: 'output_text', annotations: [{ type: 'url_citation', url: 'https://c.example.com/y', title: 'C' }] }] }] });
assert(oa.searches === 2 && oa.sources.length === 3 && oa.sources[2].title === 'C', 'reads OpenAI search sources and citations');
const env = { ...process.env };
process.env.OPENAI_API_KEY = 'x'; process.env.GEMINI_API_KEY = 'g'; process.env.ANTHROPIC_API_KEY = 'y';
assert(C.companyProvider() === 'OpenAI', 'OpenAI is used first when its key is set');
delete process.env.OPENAI_API_KEY;
assert(C.companyProvider() === 'Gemini', 'Gemini when OpenAI is not set, even with a Claude key');
delete process.env.GEMINI_API_KEY;
assert(C.companyProvider() === null && !C.aiCompaniesConfigured(), 'never Claude: nothing when only a Claude key is set');
const gs = C.geminiSources({ groundingChunks: [{ web: { uri: 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc', title: 'news.example.com' } }, { web: { uri: 'https://vertexaisearch.cloud.google.com/x', domain: 'linkedin.com', title: 'LinkedIn' } }] },
  [{ source_url: 'https://news.example.com/top', employee_source_url: 'https://www.linkedin.com/company/acme' }, { source_url: 'https://made-up.example.org/x' }]);
assert(gs.length === 2 && gs[0].url === 'https://news.example.com/top' && gs[1].url.includes('linkedin.com'), 'Gemini: a page counts only when its site came back from Google Search');
Object.assign(process.env, env);
console.log('all Claude company tests passed');

// Hard time limit: a search still running at the deadline is left behind; companies already found are kept.
{
  let n = 0; const t0 = Date.now();
  const r = await C.findManyCompanies({ products: [], industries: ['x'], geographies: ['UAE'], exclude: [], minEmployees: 100, target: 50, timeBudgetMs: 300 },
    async () => { n++; if (n === 1) return { companies: [{ name: 'Fast', domain: 'fast.com', employees: 500 }], dropped: [], searches: 1, model: 'fake' } as any; return new Promise(() => {}) as any; });
  console.log((r.companies.length === 1 && Date.now() - t0 < 1500 ? 'ok  ' : 'FAIL') + ' returns found companies when the time limit is reached');
  if (!(r.companies.length === 1 && Date.now() - t0 < 1500)) process.exit(1);
}
