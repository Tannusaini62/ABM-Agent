// AI ABM Manager autopilot: runs a launched campaign by itself. The ONLY human step is reviewing the
// written emails. Everything before (plan → research → companies → ICP → people → LinkedIn details + email →
// writing emails) and after (rule check → send with Outlook → tracking) happens on its own.
//
// It presses the same buttons a person would, by calling the app's own routes on this server (127.0.0.1 with a
// secret header that only this process knows), so every rule, credit budget and rule check still applies and the
// pages under ABM Workflow show exactly the same records.
//
//   - Every 20 seconds each launched, not paused, not cancelled AI campaign gets the next step that is due.
//   - It stops at "emails written" and waits. When you approve emails (Approve button), it runs the rule check and
//     sends the approved ones from Outlook. If the rule check finds errors, nothing is sent and the reason shows.
//   - A step that fails is tried again at most 3 times, then it waits and shows the error.
//   - Turn it off for one campaign with "Pause", or for the whole app with ABM_AUTOPILOT=off.
import crypto from 'crypto';
import type { Request } from 'express';

type Store = { getCollection<T = any>(name: string): Promise<T[]>; setCollection(name: string, rows: any[]): Promise<void> };
const PLANS = 'abm_campaign_plans';
const TOKEN = crypto.randomBytes(24).toString('hex');
const HEADER = 'x-abm-autopilot';
const MAX_TRIES = 3;
const now = () => new Date().toISOString();

export const AUTOPILOT_USER = { email: 'ai-abm-manager@autopilot', name: 'AI ABM Manager (automatic)', role: 'admin' };
const loopback = (req: Request) => /^(::1|127\.0\.0\.1|::ffff:127\.0\.0\.1)$/.test(String(req.socket?.remoteAddress || ''));
/** True for requests made by the autopilot itself (secret header + from this machine). */
export const isAutopilotRequest = (req: Request) => req.headers[HEADER] === TOKEN && loopback(req);

// Tracking links in sent emails need the public address of the app (not 127.0.0.1). It is taken from the last
// request a person made, or APP_URL / PUBLIC_URL.
let publicProto = ''; let publicHost = '';
export function notePublicAddress(req: Request) {
  if (!req.path.startsWith('/api/') || isAutopilotRequest(req)) return;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (!host || /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return;
  publicHost = host; publicProto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
}
const publicHeaders = (): Record<string, string> => {
  const env = process.env.APP_URL || process.env.PUBLIC_URL || '';
  if (publicHost) return { 'x-forwarded-host': publicHost, 'x-forwarded-proto': publicProto || 'https' };
  try { if (env) { const u = new URL(env); return { 'x-forwarded-host': u.host, 'x-forwarded-proto': u.protocol.replace(':', '') }; } } catch {}
  return {};
};

export type AutopilotState = { status: string; step?: string; updated_at: string; error?: string | null; tries?: Record<string, number>; done?: Record<string, boolean> };

export function startAutopilot(store: Store, port: number, everyMs = 10_000) {
  if (/^(0|off|false|no)$/i.test(process.env.ABM_AUTOPILOT || '')) { console.log('[Autopilot] off (ABM_AUTOPILOT=off)'); return; }
  const base = `http://127.0.0.1:${port}`;
  const call = async (method: string, path: string, body?: any): Promise<any> => {
    const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', [HEADER]: TOKEN, ...publicHeaders() }, body: body === undefined ? undefined : JSON.stringify(body) });
    const t = await r.text(); let j: any = {}; try { j = t ? JSON.parse(t) : {}; } catch { j = { message: t.slice(0, 200) }; }
    if (!r.ok) throw Object.assign(new Error(j?.message || j?.error || `${r.status}`), { status: r.status, body: j });
    return j;
  };
  const busy = new Set<string>();
  const progressed = new Set<string>(); // plans whose last step succeeded: run the next step at once

  const save = async (id: string, patch: Partial<AutopilotState>) => {
    const all = await store.getCollection<any>(PLANS); const p = all.find(x => x.id === id); if (!p) return;
    p.autopilot = { ...(p.autopilot || {}), ...patch, updated_at: now() };
    await store.setCollection(PLANS, all);
  };

  /** Runs one step once. Returns true when it did something (then the next round continues). */
  async function step(p: any, key: string, label: string, fn: () => Promise<any>): Promise<'done' | 'skip'> {
    const tries = { ...(p.autopilot?.tries || {}) };
    if ((tries[key] || 0) >= MAX_TRIES) return 'skip';
    await save(p.id, { status: 'running', step: label, error: null });
    try { await fn(); delete tries[key]; await save(p.id, { tries, error: null }); progressed.add(p.id); return 'done'; }
    catch (e: any) {
      tries[key] = (tries[key] || 0) + 1;
      const stop = tries[key] >= MAX_TRIES;
      await save(p.id, { tries, status: stop ? 'needs_attention' : 'running', step: label, error: `${label}: ${e.message}${stop ? ' (stopped after 3 tries; press "Try again" on the campaign)' : ' (will try again)'}` });
      return 'done';
    }
  }

  async function advance(p: any) {
    const approver = p.launched_by || AUTOPILOT_USER.name;
    const wid = p.workflow_id; const pid = p.id;
    // People named in the prompt: no research, company or people search. Only LinkedIn lookup, then writing.
    const named = (p.named_people || []).length > 0;

    // 1. Background research workflow: approve its review gates (ICP, companies, people) with everything selected.
    if (wid && !named) {
      const { workflow: w } = await call('GET', `/api/workflows/${wid}`).catch(() => ({ workflow: null }));
      if (w?.cancelled || w?.paused) return;
      if (w && !w.running) {
        const gate = (w.stages || []).find((s: any) => s.status === 'requires_approval' && ['icp', 'companies', 'people'].includes(s.key));
        if (gate) {
          const o = gate.output || {};
          const body: any = { approver };
          if (gate.key === 'companies') body.selected = (o.companies || []).map((c: any) => c.apollo_id || c.domain || c.name).filter(Boolean);
          if (gate.key === 'people') body.selected = (o.people || []).map((x: any) => x.id).filter(Boolean);
          if ((gate.key === 'companies' || gate.key === 'people') && !body.selected.length) { /* nothing to pick: leave it */ }
          else if (await step(p, `wf_${gate.key}`, `Approving ${gate.key} in the research workflow`, () => call('POST', `/api/workflows/${wid}/stages/${gate.key}/approve`, body)) === 'done') return;
        }
      }
    }
    if (!p.campaign_id) return;

    // 2. The campaign steps (same as the buttons under "Campaign steps").
    const f = await call('GET', `/api/abm-manager/plans/${pid}/flow`);
    const list: any[] = f.company_list || []; const pr = f.people || {}; const rows: any[] = f.rows || [];
    const done = p.autopilot?.done || {};
    const mark = (k: string) => save(pid, { done: { ...(p.autopilot?.done || {}), [k]: true } });

    // Companies named in the prompt: research each of them (Company Research) before finding people. A failed
    // research does not stop the campaign; it shows on the Company Research page.
    if (!named && f.named_companies > 0 && !done.co_research) {
      const todo = list.filter(c => c.selected && !c.research_status);
      return void await step(p, 'co_research', `Researching ${todo.map(c => c.name).join(', ') || 'the named companies'}`, async () => {
        for (const c of todo) await call('POST', `/api/accounts/${encodeURIComponent(c.id)}/research`, {}).catch(e => console.warn('[Autopilot] research', c.name, e?.message));
        await mark('co_research');
      });
    }
    if (!named) {
    if (!list.length && f.claude && !done.companies_ai)
      return void await step(p, 'companies_ai', `Finding companies with ${f.company_ai || 'AI'}`, async () => { await call('POST', `/api/abm-manager/plans/${pid}/flow/companies-ai`, {}); await mark('companies_ai'); });
    if (list.some(c => c.needs_approval))
      return void await step(p, 'companies_ok', 'Approving the company list', () => call('POST', `/api/abm-manager/plans/${pid}/flow/companies/approve`, { approver }));
    if (f.approved_titles?.length && !f.icp?.locked)
      return void await step(p, 'icp', 'Building the ICP from the approved job titles', () => call('POST', `/api/abm-manager/plans/${pid}/flow/icp`, {}));
    if (f.icp?.locked && f.icp.status !== 'approved')
      return void await step(p, 'icp_ok', 'Approving the ICP', () => call('POST', `/api/campaigns/${f.campaign_id}/icp/approve`, { approver }));
    if (f.icp?.status === 'approved' && f.apollo && !pr.total && !done.people && !f.titles_in_use?.titles?.length)
      return void await save(pid, { status: 'needs_attention', step: 'Finding decision-makers', error: `No job titles to search for: the ICP has none and Knowledge Base → Product-wise ICPs has no approved titles for ${(p.preferred_products || []).join(', ') || 'this product'}${(f.icp_products_available || []).length ? ` (it has titles for: ${f.icp_products_available.join(', ')})` : ''}. Add titles, then press Try again.` });
    if (f.icp?.status === 'approved' && f.apollo && !pr.total && !done.people)
      return void await step(p, 'people', 'Finding decision-makers', async () => { await call('POST', `/api/abm-manager/plans/${pid}/flow/find-people`, {}); await mark('people'); });
    if (pr.pending > 0)
      return void await step(p, 'people_ok', 'Approving the people found', () => call('POST', `/api/abm-manager/plans/${pid}/flow/approve-people`, { approver }));
    }
    if (f.apollo && pr.selected > (pr.revealed || 0) && !done.profiles)
      return void await step(p, 'profiles', 'Getting LinkedIn details and work emails', async () => {
        for (let i = 0; i < 20; i++) { const r = await call('POST', `/api/abm-manager/plans/${pid}/flow/apollo`, { what: 'profiles', approver, confirm: true }); if (r.done || r.preview || !r.enriched) break; }
        await mark('profiles');
      });
    // Named people Apollo could not find (or no Apollo): look up their LinkedIn on the web.
    if (named && f.web_linkedin && !done.linkedin_web && rows.some(r => r.user_provided && r.status === 'SELECTED' && !r.headline && !r.web_checked && (!f.apollo || r.revealed)))
      return void await step(p, 'linkedin_web', 'Searching LinkedIn for the people you named', async () => {
        for (let i = 0; i < 25; i++) { const r = await call('POST', `/api/abm-manager/plans/${pid}/flow/linkedin-web`, {}); if (r.done || !r.checked) break; }
        await mark('linkedin_web');
      });

    // 3. Write an email for every approved person who has none yet.
    const toWrite = rows.filter(r => r.status === 'SELECTED' && !r.draft);
    if (toWrite.length && !done.write) {
      const product = await pickProduct(f);
      return void await step(p, 'write', `Writing emails (${toWrite.length})`, async () => {
        const bad: string[] = [];
        // Four emails are written at the same time.
        let next = 0;
        const worker = async () => { while (next < toWrite.length) { const r = toWrite[next++]; try { await call('POST', `/api/li-emails/${encodeURIComponent(r.id)}/write`, { product, case_study: 'none', links: 'one' }); } catch (e: any) { bad.push(`${r.full_name}: ${e.message}`); } } };
        await Promise.all(Array.from({ length: Math.min(4, toWrite.length) }, worker));
        await mark('write');
        if (bad.length === toWrite.length) throw new Error(bad.slice(0, 3).join('; '));
      });
    }

    // 4. The human step: review and approve the emails. Approved, not yet sent emails go out now.
    const ready = rows.filter(r => r.draft?.status === 'approved' && r.draft.send_status !== 'sent' && r.email && !r.unsubscribed);
    const waiting = rows.filter(r => r.draft && r.draft.status !== 'approved' && r.draft.send_status !== 'sent');
    if (ready.length) {
      const outlook = await call('GET', '/api/integrations/outlook/status').catch(() => null);
      if (!outlook?.connected) return void await save(pid, { status: 'needs_attention', step: 'Sending', error: 'Emails are approved, but Outlook is not connected. Connect Outlook and they go out automatically.' });
      return void await step(p, 'send', `Rule check and sending ${ready.length} approved email(s) from Outlook`, async () => {
        const c = await call('POST', `/api/campaign-hub/${f.campaign_id}/check`);
        if (c.check?.summary?.errors) throw Object.assign(new Error(`The rule check found ${c.check.summary.errors} error(s), so nothing was sent. Open "Rule check" in step 8 to see them.`), {});
        for (let round = 0; round < 100; round++) { const r = await call('POST', '/api/li-emails/send', { ids: ready.map(x => x.id) }); if (r.done || !r.results?.length) break; }
      });
    }
    if (waiting.length) return void await save(pid, { status: 'waiting_review', step: `Waiting for your OK on the brief of ${waiting.length} email(s)`, error: null });
    if (rows.some(r => r.draft?.send_status === 'sent')) return void await save(pid, { status: 'sent', step: 'Emails sent. Opens, clicks and replies are tracked below.', error: null });
    // Nothing more can be done automatically (e.g. no approved job titles, no Apollo, no companies found).
    const why = named ? (!rows.length ? 'The people you named are not in the campaign yet. Press "Try again".' : '')
      : !f.titles_in_use?.titles?.length && !f.approved_titles?.length ? `No job titles to target yet: write them in the prompt, approve titles for ${(f.products || []).join(', ') || 'this product'} in Knowledge Base → Product-wise ICPs${(f.icp_products_available || []).length ? ` (titles exist for: ${f.icp_products_available.join(', ')})` : ''}, or approve the ICP with job titles in ICP Builder. It continues by itself.`
      : !f.apollo ? 'Apollo is not connected, so people cannot be found. Connect it and it continues by itself.'
      : !f.claude && !list.length ? 'No AI is connected, so companies cannot be found. Add an OpenAI key in Settings → Integrations → All tools.'
      : pr.selected && !rows.some(r => r.email) ? 'No work emails were found for the approved people.' : '';
    if (why) await save(pid, { status: 'needs_attention', step: 'Waiting', error: why });
  }

  // Product to pitch: the plan's product when it is in the email product list, otherwise the best one per person.
  async function pickProduct(f: any): Promise<string> {
    const products: any[] = await call('GET', '/api/email-products').catch(() => []);
    const n = (x: string) => String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const hit = products.find(p => (f.products || []).some((q: string) => n(p.product).includes(n(q)) || n(q).includes(n(p.product))));
    return hit ? hit.id : '';
  }

  const tick = async () => {
    let plans: any[] = [];
    try { plans = (await store.getCollection<any>(PLANS)).filter(p => p.status === 'launched' && p.autopilot_off !== true); } catch { return; }
    for (const p of plans) {
      if (busy.has(p.id)) continue;
      busy.add(p.id);
      (async () => {
        // A step that succeeded goes straight on to the next one (up to 25 in a row), instead of waiting for the next round.
        for (let i = 0; i < 25; i++) {
          progressed.delete(p.id);
          const fresh = i === 0 ? p : (await store.getCollection<any>(PLANS)).find(x => x.id === p.id);
          if (!fresh || fresh.status !== 'launched' || fresh.autopilot_off === true) break;
          await advance(fresh);
          if (!progressed.has(p.id)) break;
        }
      })().catch(e => console.warn('[Autopilot]', p.id, e?.message)).finally(() => { progressed.delete(p.id); busy.delete(p.id); });
    }
  };
  setTimeout(tick, 5_000); setInterval(tick, everyMs);

  // Mail Chain: every 10 minutes, write the follow-ups that are due (3 days after the last email) and send them.
  let chainBusy = false;
  const chainTick = async () => {
    if (chainBusy) return; chainBusy = true;
    try {
      const r = await call('POST', '/api/mail-chain/run', {});
      if (r.to_send?.length) {
        const outlook = await call('GET', '/api/integrations/outlook/status').catch(() => null);
        if (!outlook?.connected) console.warn('[Mail Chain] follow-ups are ready but Outlook is not connected');
        else for (let round = 0; round < 100; round++) { const s = await call('POST', '/api/li-emails/send', { ids: r.to_send }); if (s.done || !s.results?.length) break; }
      }
      if (r.written?.length || r.errors?.length) console.log(`[Mail Chain] wrote ${r.written?.length || 0}, sent ${r.to_send?.length || 0}, errors ${r.errors?.length || 0}`);
    } catch (e: any) { console.warn('[Mail Chain]', e?.message); }
    finally { chainBusy = false; }
  };
  setTimeout(chainTick, 60_000); setInterval(chainTick, 10 * 60_000);
  console.log('[Autopilot] on: AI campaigns run by themselves; only the email review waits for a person.');
}

/** "Try again" on a campaign whose automatic run stopped: clears the failed tries so the next round runs again. */
export function registerAutopilotRoutes(app: any, store: Store) {
  app.post('/api/abm-manager/plans/:id/autopilot/retry', async (req: Request, res: any) => {
    try {
      const all = await store.getCollection<any>(PLANS); const p = all.find(x => x.id === req.params.id);
      if (!p) return res.status(404).json({ error: true, message: 'Plan not found' });
      p.autopilot = { ...(p.autopilot || {}), tries: {}, done: {}, error: null, status: 'running', step: 'Starting again', updated_at: now() };
      await store.setCollection(PLANS, all); res.json({ autopilot: p.autopilot });
    } catch (e: any) { res.status(500).json({ error: true, message: e.message }); }
  });
}
