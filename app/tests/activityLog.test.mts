// Activity log names: changes are named in plain words. Run: npx tsx tests/activityLog.test.mts
const A = await import(new URL('../src/server/activityLog.ts', import.meta.url).href);
const assert = (c: any, m: string) => { if (!c) { console.error('FAIL', m); process.exit(1); } console.log('ok  ', m); };
assert(A.actionName('POST', '/api/admin/users') === 'Created a user', 'create user');
assert(A.actionName('DELETE', '/api/admin/users/a%40b.com') === 'Removed a user', 'remove user');
assert(A.actionName('PATCH', '/api/admin/users/a%40b.com') === 'Changed a user', 'change user');
assert(A.actionName('POST', '/api/li-emails/send') === 'Sent emails (Outlook)', 'send emails');
assert(A.actionName('POST', '/api/abm-manager/plans/p1/launch') === 'Launched a campaign', 'launch');
assert(A.actionName('DELETE', '/api/abm-manager/plans/p1') === 'Deleted a campaign plan', 'delete plan');
assert(A.actionName('PUT', '/api/something/else') === 'Changed something/else', 'anything else is named by its address');
console.log('all activity log tests passed');
