// Brand image studio. Run: npx tsx tests/brandImages.test.mts (renders locally, no network)
const B = await import(new URL('../src/server/brandImages.ts', import.meta.url).href);
const S = await import(new URL('../src/server/imageStudio.ts', import.meta.url).href);
const F = await import(new URL('../src/server/campaignFlow.ts', import.meta.url).href);
const assert = (c: any, m: string) => { if (!c) { console.error('FAIL', m); process.exit(1); } console.log('ok  ', m); };
const lines = B.wrapText('Stop ad fraud before it eats your app install budget this quarter', 46, 700, 2);
assert(lines.length === 2 && lines[1].endsWith('…'), 'long headlines wrap and are cut to the line limit');
const svg = B.brandSvg({ format: 'email_banner', style: 'gradient', headline: 'A & B <test>', cta: 'Go' });
assert(svg.includes('#530093') && svg.includes('#A21094') && svg.includes('#FFCC29'), 'uses the brand colours (purple, magenta, yellow)');
assert(svg.includes('A &amp; B &lt;test&gt;'), 'text is escaped');
assert(svg.includes('data:image/png;base64,') && svg.includes('width="1200" height="400"'), 'has the logo and the email banner size');
const png = await B.renderBrandPng({ format: 'square', style: 'light', headline: 'Hello' });
assert(png.subarray(1, 4).toString() === 'PNG' && png.readUInt32BE(16) === 1080, 'renders a 1080 px PNG');
assert(S.checkStudioInput({ format: 'email_banner', style: 'gradient', headline: '' }) === 'Write a headline.', 'headline is required');
assert(S.checkStudioInput({ format: 'nope', style: 'gradient', headline: 'x' }) === 'Choose a size.', 'unknown size refused');
assert(S.checkStudioInput({ format: 'social', style: 'split', headline: 'Fine' }) === null, 'valid input passes');
// Apollo data reuse
const find = F.profileIndex([{ id: 'ap1', profile: { person: { apollo_id: 'ap1', first_name: 'Asha', last_name: 'Rao', linkedin_url: 'https://www.linkedin.com/in/asha-rao/' }, organization: { name: 'Acme Pay' } } }]);
assert(find({ apollo_person_id: 'ap1' }), 'finds a saved profile by Apollo ID');
assert(find({ professional_profile_url: 'http://linkedin.com/in/asha-rao?x=1' }), 'finds it by LinkedIn URL');
assert(find({ first_name: 'asha', last_name: 'RAO', company_name: 'Acme Pay' }), 'finds it by full name at the same company');
assert(!find({ first_name: 'Asha', last_name: 'Rao', company_name: 'Other Co' }), 'same name at another company is not reused');
assert(!find({ first_name: 'Asha', company_name: 'Acme Pay' }), 'no surname, no match');
console.log('all brand image and Apollo reuse tests passed');
