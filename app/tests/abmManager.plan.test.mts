// Needs a TEST MySQL database (never your real one): set MYSQL_HOST, MYSQL_USER, MYSQL_PASSWORD, MYSQL_DATABASE.
// Run: npx tsx tests/<file>
if (!process.env.MYSQL_DATABASE) { console.error('Set MYSQL_* to a test database first.'); process.exit(1); }
const M = await import(new URL('../src/server/abmManager.ts', import.meta.url).href);
const { TableStore } = await import(new URL('../src/server/tableStore.ts', import.meta.url).href);
const assert = (c: any, m: string) => { if (!c) { console.error('FAIL', m); process.exit(1); } console.log('ok  ', m); };
const products = ['App Fraud Detection', 'Merchant Onboarding Risk Analysis', 'Brand Safety & Suitability'];
const p = M.normalizePlan({ campaign_name: 'UAE fintech', geographies: ['UAE'], industries: ['Fintech', 'eCommerce'], company_count: '50', follow_ups: 2, duration_days: 15, preferred_products: ['app fraud detection', 'Quantum Shield'], execution_mode: null }, 'prompt text', products);
assert(p.company_count === 50 && p.follow_ups === 2 && p.duration_days === 15, 'numbers from the prompt kept');
assert(p.preferred_products.length === 1 && p.preferred_products[0] === 'App Fraud Detection', 'product matched to the catalogue name');
assert(p.unknown_products[0] === 'Quantum Shield' && p.notes.some((n: string) => n.includes('Quantum Shield')), 'unknown product is flagged, not used');
assert(p.defaulted.includes('contacts_per_company') && p.contacts_per_company === 3 && p.execution_mode === 'review', 'missing fields use defaults and are marked');
assert(!p.defaulted.includes('company_count'), 'stated fields are not marked as defaults');
const q = M.normalizePlan({}, 'x', products); assert(q.geographies[0] === 'India' && q.defaulted.includes('geographies') && q.notes.some((n: string) => n.startsWith('No country in the prompt')), 'missing country: default market used and marked (no stop)');
// "from mFilterIt company": mFilterIt is the seller, never a target company. C-suite roles become job titles.
const cs = M.normalizePlan({ named_companies: ['mFilterIt', 'MFilterIt Technologies'], job_titles: ['CMO', 'CFO', 'CEO', 'CTO'] }, 'Research and build an ABM campaign targeting C-suite executives (CMOs, CFOs, CEOs, and CTOs) from mFilterIt company', products);
assert(!cs.named_companies.length && cs.job_titles.length === 4 && cs.geographies.length === 1, 'seller name dropped; personas kept as job titles; default country');
const self = M.normalizePlan({ named_companies: [], job_titles: ['CEO', 'CFO', 'CMO', 'CTO'] }, "Research and develop a comprehensive ABM campaign exclusively for **mFilterIt**. Identify mFilterIt's internal C-suite executives. Do not identify external companies, prospective client accounts, or their decision-makers.", products);
assert(self.named_companies.join() === 'mFilterIt' && self.job_titles.length === 4, 'a prompt about mFilterIt itself targets only mFilterIt and its own C-suite');
assert(/SELLER/.test(M.planPrompt('x', products)) && /Hinglish/.test(M.planPrompt('x', products)), 'extraction prompt knows mFilterIt is the seller and accepts any language');
assert(/Nykaa ke CMO/.test(M.planPrompt('x', products)) && /never an industry/.test(M.planPrompt('x', products)), 'extraction prompt shows how named companies are written (English and Hinglish)');
assert(q.company_count === 50 && q.company_size === '100+ employees' && q.defaulted.includes('company_size'), 'defaults: 50 companies, 100+ employees');
const small = M.normalizePlan({ company_count: 10, company_size: '10-50 employees' }, 'x', products);
assert(small.company_count === 50 && small.company_size === '100+ employees', 'never fewer than 50 companies or under 100 employees');
assert(M.normalizePlan({ company_size: '500-5000 employees' }, 'x', products).company_size === '500-5000 employees' && M.minEmployeesFrom('500-5000 employees') === 500 && M.minEmployeesFrom(null) === 100, 'a larger size from the prompt is kept');
const store = new TableStore();
const plan = { id: 'plan_test1', status: 'draft', created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...p };
await store.insertItem('abm_campaign_plans', plan);
console.log('PLAN TESTS PASSED'); process.exit(0);
