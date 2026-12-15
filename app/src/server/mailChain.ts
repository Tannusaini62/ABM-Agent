// Mail Chain: up to 3 emails per person in an AI ABM Manager campaign, each written for the person's job title.
//
//   Email 1  the normal first email (written, briefed, approved and sent as before).
//   Email 2  3 days after email 1.  Opened email 1 → go deeper: how the product works (from the deck),
//            a case study and the presentation link.  Did not open → pitch the same product again from a
//            new angle: a new problem statement and a new number.
//   Email 3  3 days after email 2, same rule, based on whether email 2 was opened.
//
// Opens are the app's own Outlook open tracking with security-scanner opens removed (looksLikeBot).
// The chain stops for a person who replied, bounced or unsubscribed. Follow-ups use the OK given on the
// campaign's email brief, so they go out by themselves (turn "Send follow-ups by themselves" off to approve each).
import type { Express, Request, Response } from 'express';
import { titleBrief, type DataPoint, type LiveClient } from './emailFacts.js';
import { countedEvents, openedDraftIds } from './emailTracking.js';

type Store = { getCollection<T = any>(name: string): Promise<T[]>; setCollection(name: string, rows: any[]): Promise<void> };
const SETTINGS = 'mail_chain_settings';
const DRAFTS = 'li_email_drafts', EVENTS = 'li_email_events', UNSUB = 'email_unsubscribes', PLANS = 'abm_campaign_plans';
const DAY = 86_400_000;

export interface ChainSettings { enabled: boolean; emails: number; gap_days: number; auto_send: boolean; updated_at?: string | null; updated_by?: string | null }
export const DEFAULT_CHAIN: ChainSettings = { enabled: true, emails: 3, gap_days: 3, auto_send: true };
export type Branch = 'opened' | 'not_opened';

/** Draft id of step N for a person: step 1 keeps the person id (the existing first email). */
export const chainId = (personId: string, step: number) => step <= 1 ? personId : `${personId}~s${step}`;
export const stepOf = (d: any) => Number(d?.chain_step) > 1 ? Number(d.chain_step) : 1;
export const personOf = (d: any) => String(d?.person_id || String(d?.id || '').replace(/~s\d+$/, ''));
const isSent = (d: any) => d?.send_status === 'sent' || !!d?.sent_at;

/** Clean settings from a form (pure, tested). */
export function cleanSettings(b: any, prev: ChainSettings = DEFAULT_CHAIN): ChainSettings {
  const n = (v: any, lo: number, hi: number, d: number) => { const x = Math.round(Number(v)); return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d; };
  return {
    enabled: b?.enabled === undefined ? prev.enabled : !!b.enabled,
    emails: b?.emails === undefined ? prev.emails : n(b.emails, 1, 3, prev.emails),
    gap_days: b?.gap_days === undefined ? prev.gap_days : n(b.gap_days, 1, 30, prev.gap_days),
    auto_send: b?.auto_send === undefined ? prev.auto_send : !!b.auto_send,
  };
}

/** How many emails a campaign's chain has: the Mail Chain setting, cut down when the plan asks for fewer follow-ups. */
export function chainLength(s: ChainSettings, plan: any): number {
  if (!s.enabled) return 1;
  const f = plan?.follow_ups;
  return f === null || f === undefined || f === '' ? s.emails : Math.max(1, Math.min(s.emails, 1 + Number(f)));
}

export type NextAction =
  | { action: 'write'; step: number; branch: Branch; due_at: string; after_id: string }
  | { action: 'wait'; step: number; branch: Branch; due_at: string; after_id: string }
  | { action: 'send'; step: number; id: string }
  | { action: 'stop'; reason: string };

/** What happens next for one person (pure, tested). `drafts` are this person's chain drafts, `events` their tracking events. */
export function nextChainAction(drafts: any[], events: any[], opts: { max: number; gap_days: number; now?: number; unsubscribed?: boolean }): NextAction {
  const now = opts.now ?? Date.now();
  const steps = [...drafts].sort((a, b) => stepOf(a) - stepOf(b));
  const first = steps.find(d => stepOf(d) === 1);
  if (!first) return { action: 'stop', reason: 'No first email yet' };
  if (!isSent(first)) return { action: 'stop', reason: 'First email not sent yet' };
  const ids = new Set(steps.map(d => d.id)); const ev = events.filter(e => ids.has(e.draft_id) && !e.bot);
  if (steps.some(d => d.replied) || ev.some(e => e.type === 'reply')) return { action: 'stop', reason: 'Replied, so the chain stopped' };
  if (steps.some(d => d.bounced) || ev.some(e => e.type === 'bounce')) return { action: 'stop', reason: 'Email bounced, so the chain stopped' };
  if (opts.unsubscribed || ev.some(e => e.type === 'unsubscribe')) return { action: 'stop', reason: 'Unsubscribed, so the chain stopped' };
  const last = steps[steps.length - 1];
  if (!isSent(last)) return last.send_status === 'failed' ? { action: 'stop', reason: `Email ${stepOf(last)} failed to send: ${last.send_error || 'unknown reason'}` } : { action: 'send', step: stepOf(last), id: last.id };
  const step = stepOf(last) + 1;
  if (step > opts.max) return { action: 'stop', reason: `All ${opts.max} email${opts.max === 1 ? '' : 's'} sent` };
  // Opened = same rule as every stats page (no bots, not our own team's test hits; a real click counts as opened).
  const branch: Branch = openedDraftIds(ev).has(String(last.id)) ? 'opened' : 'not_opened';
  const due = Date.parse(last.sent_at) + opts.gap_days * DAY;
  const due_at = new Date(Number.isFinite(due) ? due : now).toISOString();
  return { action: now >= due ? 'write' : 'wait', step, branch, due_at, after_id: last.id };
}

/** The prompt section for a follow-up email (replaces the first email's structure). Pure (tested). */
export function followUpBrief(x: {
  step: number; max: number; gap_days: number; branch: Branch; first_name: string; title?: string | null; headline?: string | null; company?: string | null;
  product: string; previous: { step: number; subject: string; body: string; headline?: string | null; opened?: boolean }[];
  points: DataPoint[]; client: LiveClient | null; clientProduct?: string; sector: 'bank' | 'bfsi' | null;
  deck_text?: string | null; case_study?: { title: string; text: string; url?: string | null } | null; has_deck_link?: boolean; style_note?: string | null;
}): string {
  const b = titleBrief(x.title || '', x.headline || '');
  const prev = x.previous.map(p => `Email ${p.step}${p.opened === undefined ? '' : p.opened ? ' (they OPENED it)' : ' (NOT opened)'}\n  subject: ${p.subject}\n  ${String(p.body || '').replace(/\s*\n\s*/g, ' ').slice(0, 900)}`).join('\n');
  const head = `THIS IS EMAIL ${x.step} OF ${x.max} IN A MAIL CHAIN TO THE SAME PERSON. It goes ${x.gap_days} days after email ${x.step - 1}. Same product: ${x.product}.
WRITE FOR THIS JOB TITLE: ${x.title || 'unknown'} -> ${b.label}. They care about: ${b.cares}. Ask for: ${b.ask}.
Same professional, plain style as email 1: a peer writing to a senior person, short paragraphs, no hype.

EARLIER EMAILS IN THIS CHAIN (do not repeat their wording, their numbers or their opening line):
${prev}
`;
  const nums = x.points.map((p, i) => `  N${i + 1}: ${p.text}`).join('\n');
  const who = x.client ? (x.client.contact_name ? `${x.client.contact_name} at ${x.client.company}` : x.client.company) : '';
  const style = x.style_note ? `\n\nCAMPAIGN INSTRUCTIONS FROM THE MARKETER (follow them): ${x.style_note}` : '';
  if (x.branch === 'opened') return `${head}
THEY OPENED EMAIL ${x.step - 1} BUT DID NOT REPLY. They are interested, so this email GOES DEEPER.
- Explain how ${x.product} works in practice for a ${b.label} at ${x.company || 'their company'}: what it checks, what data it needs, what their team sees and how fast. Use the PRODUCT DETAIL below. Do not invent features.
- Add the CASE STUDY below: the kind of company, the problem and the result. Use only names and numbers written in the case study text.${x.has_deck_link ? '\n- Say in a few words that the presentation is linked below the email.' : ''}

PRODUCT DETAIL (from the mFilterIt presentation):
${x.deck_text || 'not available: use the product name and what the solution page says, and keep it general'}

CASE STUDY:
${x.case_study ? `${x.case_study.title}: ${x.case_study.text}` : 'none available: do not mention a case study'}

EMAIL STRUCTURE (body field)
- Line 1: "Hi ${x.first_name}," on its own line.
- Paragraph 1 (max 2 short sentences): pick up from email ${x.step - 1} in a few words (never "just following up", "circling back" or "checking in"), then the deeper point for their role.
- Paragraph 2 (max 2 short sentences): how ${x.product} works for them.
- Paragraph 3 (max 2 short sentences): ${x.case_study ? 'the case study.' : 'one concrete thing their team would see in the first weeks.'}
- Paragraph 4 (one sentence): the single ask, as a question.
- Then "Team mFilterIt" on its own line.
- 80 to 125 words in total. No URLs in the body: the links are added by the layout.
- "subject": 2 to 5 words, lower case, new (not "re:" or "follow up").${style}`;
  return `${head}
THEY DID NOT OPEN EMAIL ${x.step - 1}. Assume they never saw it. Pitch ${x.product} AGAIN IN A DIFFERENT WAY:
- A NEW problem statement that a ${b.label} at ${x.company || 'their company'} has, different from the angle of the earlier emails.
- ONE NEW number from this list, copied exactly as written (never a number used in an earlier email):
${nums || '  (no new number available: use a plain fact instead and do not invent one)'}
- A new subject line that would make them open it: 2 to 5 words, lower case, not "re:" or "follow up".

EMAIL STRUCTURE (body field)
- Line 1: "Hi ${x.first_name}," on its own line.
- Paragraph 1 (max 2 short sentences, under 35 words): the new problem, with the new number. Say plainly what the number is.
- Paragraph 2 (max 2 short sentences): ${x.client ? `name ${who} as a live mFilterIt client (they use mFilterIt for ${x.clientProduct || x.client.product}). Only the name, nothing else about them.` : `how ${x.product} solves that problem for them. Do not name any client.`}
- Paragraph 3 (one sentence): the single ask, as a question.
- Then "Team mFilterIt" on its own line.
- 60 to 110 words in total. No URLs in the body.${style}`;
}

// ------------------------------------------------------------------ routes
export interface ChainDeps {
  /** Writes email `step` for a person (the normal writer, with the chain brief). Returns the saved draft. */
  write: (personId: string, step: number, branch: Branch, meta: { max: number; gap_days: number; after_id: string; host: string }) => Promise<any>;
  /** Case studies and decks the follow-ups can use, per product. */
  materials: (products: string[]) => Promise<any>;
  log?: (action: string, details: string) => Promise<void>;
}
export function registerMailChainRoutes(app: Express, store: Store, deps: ChainDeps) {
  const settings = async (): Promise<ChainSettings> => ({ ...DEFAULT_CHAIN, ...((await store.getCollection<any>(SETTINGS)).find(x => x.id === 'default') || {}) });
  const fail = (res: Response, e: any) => res.status(Number(e?.code) >= 400 && Number(e?.code) < 600 ? Number(e.code) : 500).json({ error: true, message: e?.message || String(e) });

  /** Every person in an AI ABM Manager campaign whose first email exists, with their chain and what comes next. */
  const overview = async (campaignId = '') => {
    const s = await settings();
    const [plans, drafts, events, unsub, camps] = await Promise.all([store.getCollection<any>(PLANS), store.getCollection<any>(DRAFTS), store.getCollection<any>(EVENTS), store.getCollection<any>(UNSUB), store.getCollection<any>('campaigns')]);
    const chainPlans = plans.filter(p => p.status === 'launched' && p.campaign_id && (!campaignId || p.campaign_id === campaignId));
    const unsubSet = new Set(unsub.map(u => String(u.email || '').toLowerCase()));
    const people: any[] = []; const campaigns: any[] = [];
    for (const plan of chainPlans) {
      const max = chainLength(s, plan); const paused = plan.autopilot_off === true;
      const mine = drafts.filter(d => d.campaign_id === plan.campaign_id);
      const byPerson = new Map<string, any[]>(); for (const d of mine) { const k = personOf(d); if (!byPerson.has(k)) byPerson.set(k, []); byPerson.get(k)!.push(d); }
      const camp = camps.find(c => c.id === plan.campaign_id);
      campaigns.push({ campaign_id: plan.campaign_id, plan_id: plan.id, name: camp?.name || plan.campaign_name || 'Campaign', emails: max, paused, people: byPerson.size });
      for (const [pid, list] of byPerson) {
        const ids = new Set(list.map(d => d.id)); const ev = events.filter(e => ids.has(e.draft_id) && !e.bot); const real = countedEvents(ev);
        const first = list.find(d => stepOf(d) === 1) || list[0];
        const next = paused ? { action: 'stop', reason: 'Campaign paused' } as NextAction
          : nextChainAction(list, events, { max, gap_days: s.gap_days, unsubscribed: unsubSet.has(String(first?.to_email || '').toLowerCase()) });
        people.push({
          person_id: pid, campaign_id: plan.campaign_id, plan_id: plan.id, name: first?.to_name, company: first?.company, title: first?.title, email: first?.to_email, product: first?.solution, emails: max,
          steps: list.sort((a, b) => stepOf(a) - stepOf(b)).map(d => ({ step: stepOf(d), id: d.id, subject: d.subject, branch: d.chain_branch || null, status: d.status, send_status: d.send_status || null,
            sent_at: d.sent_at || null, opened: real.some(e => e.draft_id === d.id && (e.type === 'open' || e.type === 'click')), clicked: real.some(e => e.draft_id === d.id && e.type === 'click'),
            replied: !!d.replied || ev.some(e => e.draft_id === d.id && e.type === 'reply'), has_case_study: (d.links || []).some((l: any) => l.type === 'case_study') || !!d.case_study_used, has_deck: (d.links || []).some((l: any) => l.type === 'deck') })),
          next,
        });
      }
    }
    return { settings: s, campaigns, people };
  };

  app.get('/api/mail-chain/settings', async (_req: Request, res: Response) => { try { res.json(await settings()); } catch (e) { fail(res, e); } });
  app.put('/api/mail-chain/settings', async (req: Request, res: Response) => {
    try {
      const role = (req as any).user?.role; if (role && role !== 'admin') return res.status(403).json({ error: true, message: 'Only an admin can change the Mail Chain settings.' });
      const all = await store.getCollection<any>(SETTINGS); const prev = await settings();
      const next = { id: 'default', ...cleanSettings(req.body || {}, prev), updated_at: new Date().toISOString(), updated_by: (req as any).user?.email || 'admin' };
      const i = all.findIndex(x => x.id === 'default'); if (i === -1) all.push(next); else all[i] = next;
      await store.setCollection(SETTINGS, all); await deps.log?.('Mail Chain settings changed', JSON.stringify(cleanSettings(next)));
      res.json(next);
    } catch (e) { fail(res, e); }
  });
  app.get('/api/mail-chain/overview', async (req: Request, res: Response) => { try { res.json(await overview(String(req.query.campaign_id || ''))); } catch (e) { fail(res, e); } });
  app.get('/api/mail-chain/materials', async (_req: Request, res: Response) => {
    try {
      const o = await overview(); const products = Array.from(new Set(o.people.map(p => p.product).filter(Boolean))) as string[];
      res.json(await deps.materials(products));
    } catch (e) { fail(res, e); }
  });

  // Writes every follow-up that is due. With "send by themselves" on, they are approved and their ids returned for sending.
  let running: Promise<any> | null = null;
  const runDue = async (host: string) => {
    const s = await settings(); const o = await overview();
    const written: any[] = []; const errors: any[] = []; const toSend: string[] = [];
    for (const p of o.people) {
      const n = p.next as NextAction;
      if (n.action === 'send' && s.auto_send) toSend.push(n.id);
      if (n.action !== 'write' || !s.enabled) continue;
      if (written.length >= 25) break; // a few per run, so one run never takes too long
      try {
        const d = await deps.write(p.person_id, n.step, n.branch, { max: p.emails, gap_days: s.gap_days, after_id: n.after_id, host });
        written.push({ id: d.id, person: p.name, step: n.step, branch: n.branch });
        if (s.auto_send) toSend.push(d.id);
        await deps.log?.('Mail Chain email written', `${p.name} (${p.company || ''}): email ${n.step}, ${n.branch === 'opened' ? 'opened the last email → deeper email with case study and deck' : 'did not open → new angle and new number'}`);
      } catch (e: any) { errors.push({ person: p.name, step: n.step, error: e?.message || String(e) }); }
    }
    if (toSend.length && s.auto_send) {
      const all = await store.getCollection<any>(DRAFTS); let changed = false;
      for (const d of all) if (toSend.includes(d.id) && d.status !== 'approved' && !isSent(d)) {
        const first = all.find(x => x.id === personOf(d));
        d.status = 'approved'; d.approved_by = `Mail Chain (OK on email 1${first?.approved_by ? ` by ${first.approved_by}` : ''})`; d.approved_at = new Date().toISOString(); changed = true;
      }
      if (changed) await store.setCollection(DRAFTS, all);
    }
    return { written, errors, to_send: s.auto_send ? Array.from(new Set(toSend)) : [], auto_send: s.auto_send };
  };
  app.post('/api/mail-chain/run', async (req: Request, res: Response) => {
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    try { if (!running) running = runDue(/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ? '' : host).finally(() => { running = null; }); res.json(await running); } catch (e) { fail(res, e); }
  });
}
