// Product knowledge tests: ICP sheet parsing keeps every mapping exactly; entry validation.
// Run: npx tsx tests/productKnowledge.test.mts   (no database needed)
const K = await import(new URL('../src/server/productKnowledge.ts', import.meta.url).href);
const XLSX: any = await import('xlsx'); const X = XLSX.default || XLSX;
const assert = (c: any, m: string) => { if (!c) { console.error('FAIL', m); process.exit(1); } console.log('ok  ', m); };
const book = (rows: any[][], name = 'ICP') => { const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(rows), name); return X.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer; };
// rows layout with a merged-style blank product cell, a multi-title cell and odd spacing kept as written
const sheets = await K.readSheets(book([
  ['Product', 'Job Title', 'Department'],
  ['App Fraud Detection', 'Head of User Acquisition', 'Growth'],
  ['', 'VP  - Performance Marketing', 'Marketing'],
  ['Merchant Onboarding Risk Analysis', 'Chief Risk Officer\nHead - Merchant Risk', 'Risk'],
  ['App Fraud Detection', 'Head of User Acquisition', 'Growth'],
  ['Counterfeit Detection', '', ''],
]));
const r = K.icpRowsFromSheet(sheets[0], { sheet: 'ICP', layout: 'rows', product_col: 'Product', title_col: 'Job Title', department_col: 'Department', header_row: 1 });
assert(r.rows.length === 4, `4 unique pairs (got ${r.rows.length})`);
assert(r.rows[1].product === 'App Fraud Detection' && r.rows[1].job_title === 'VP  - Performance Marketing', 'blank product cell carries the product down; title text kept exactly (double space kept)');
assert(r.rows.filter((x: any) => x.product === 'Merchant Onboarding Risk Analysis').map((x: any) => x.job_title).join('|') === 'Chief Risk Officer|Head - Merchant Risk', 'several titles in one cell become separate pairs');
assert(r.rows[0].sheet_row === 2 && r.rows[0].department === 'Growth' && r.rows[0].original_cells['Job Title'] === 'Head of User Acquisition', 'sheet row, department and original cells kept');
assert(r.skipped.length === 1 && r.skipped[0].reason === 'No job title', 'row without a job title is reported, not guessed');
// columns layout
const s2 = await K.readSheets(book([['App Fraud Detection', 'Brand Safety & Suitability'], ['CMO', 'Head of Media'], ['Head of Growth', '']]));
const c = K.icpRowsFromSheet(s2[0], { sheet: 'ICP', layout: 'columns', header_row: 1 });
assert(c.rows.length === 3 && c.rows.some((x: any) => x.product === 'Brand Safety & Suitability' && x.job_title === 'Head of Media'), 'one-column-per-product layout');
// validation
let threw = ''; try { K.cleanEntry('resource', { title: 'Case study', data: { url: 'not a link', resource_type: 'case_study' } }); } catch (e: any) { threw = e.message; }
assert(/link/i.test(threw), 'resource needs a real link');
threw = ''; try { K.cleanEntry('cta', { title: 'Book a call with our team to discuss your strategy today please' }); } catch (e: any) { threw = e.message; }
assert(/short/i.test(threw), 'CTA must be short');
const p = K.cleanEntry('problem_statement', { title: 'Fake app installs', product: 'App Fraud Detection' });
assert(p.pillar === 'Media Trust', 'pillar filled from the product');
assert(K.BRIEF_SOLUTIONS.length === 15 && K.BRIEF_SOLUTIONS.filter((x: any) => x.pillar === 'Financial Trust').length === 3, '15 solutions from the brief, 3 Financial Trust');
console.log('PRODUCT KNOWLEDGE TESTS PASSED'); process.exit(0);
