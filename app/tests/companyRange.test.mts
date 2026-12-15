// Company range (50 to 2000) and company filters from any research prompt. No database needed.
// Run: npx tsx tests/companyRange.test.mts
const M = await import(new URL('../src/server/abmManager.ts', import.meta.url).href);
const C = await import(new URL('../src/server/claudeCompanies.ts', import.meta.url).href);
const products = ['App Fraud Detection', 'Merchant Onboarding Risk Analysis', 'Brand Safety & Suitability'];

// 50 to 2000 companies, and other company filters from any kind of research prompt.
{
  const ok = (c: boolean, m: string) => { if (!c) { console.error('FAIL', m); process.exit(1); } console.log('ok  ', m); };
  const big = M.normalizePlan({ company_count: 5000, company_criteria: ['Listed on NSE', 'runs Meta ads', 'listed on nse'] }, 'x', products);
  ok(big.company_count === 2000 && big.notes.some((n: string) => /2000/.test(n)), 'more than 2000 companies is capped at 2000 with a note');
  ok(big.company_criteria!.length === 2, 'company filters from the prompt are kept (no duplicates)');
  ok(M.normalizePlan({ company_count: 750 }, 'x', products).company_count === 750, '750 companies kept as asked');
  ok(M.normalizePlan({ company_count: 20 }, 'x', products).notes.some((n: string) => /at least 50/.test(n)), 'fewer than 50 is raised to 50 with a note');
  ok(M.clampCompanies(null) === 50 && M.clampCompanies('1200') === 1200 && M.clampCompanies(99999) === 2000, 'clampCompanies keeps 50..2000');
  const pl: any = { ...M.normalizePlan({}, 'x', products), id: 'p', status: 'draft', created_at: '', updated_at: '' };
  await M.applyPlanEdits(pl, { company_count: 3000, company_criteria: ['Series B+'] }, products);
  ok(pl.company_count === 2000 && pl.company_criteria[0] === 'Series B+', 'edits keep 50..2000 and save company filters');
  ok(/company_criteria/.test(M.planPrompt('top 500 D2C brands', products)) && M.PLAN_FIELDS.includes('company_criteria' as any), 'the AI is asked for company filters and can change them');
}

// Big lists: keeps searching in waves until 2000 companies, each search asks for at most 25, and every search
// gets the plan's research rules (business models, company filters, the prompt).
{
  const ok = (c: boolean, m: string) => { if (!c) { console.error('FAIL', m); process.exit(1); } console.log('ok  ', m); };
  let n = 0, maxPer = 0, rulesSeen = true; const anglesSeen = new Set<string>();
  const fake = async (q: any) => { const k = n++; maxPer = Math.max(maxPer, q.count); anglesSeen.add(q.angle);
    if (!(q.criteria?.[0] === 'Listed on NSE' && q.businessModels?.[0] === 'D2C' && /top 2000/.test(q.brief))) rulesSeen = false;
    return { companies: Array.from({ length: q.count }, (_, i) => ({ name: `C${k}-${i}`, domain: `c${k}x${i}.com`, employees: 500 })), dropped: [], searches: 1, model: 'fake' } as any; };
  const r = await C.findManyCompanies({ products: [], industries: ['Retail', 'Fintech'], geographies: ['India'], exclude: [], minEmployees: 100, target: 2000,
    businessModels: ['D2C'], criteria: ['Listed on NSE'], brief: 'find top 2000 companies' }, fake);
  ok(r.companies.length === 2000 && !r.short, `reaches 2000 companies (${n} searches)`);
  ok(maxPer <= 25 && anglesSeen.size > 16, `at most 25 per search, many different angles (${anglesSeen.size})`);
  ok(rulesSeen, 'every search gets the business models, company filters and the prompt');
  const r2 = await C.findManyCompanies({ products: [], industries: ['x'], geographies: ['India'], exclude: [], target: 9999 }, fake);
  ok(r2.target === 2000, 'a target above 2000 is capped');
  ok(C.searchAngles({ industries: ['a'], geographies: ['b'] }, 3)[0] !== C.searchAngles({ industries: ['a'], geographies: ['b'] }, 0)[0], 'the next call starts from new angles');
}
console.log('COMPANY RANGE TESTS PASSED');
