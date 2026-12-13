// Rule checker ("error agent"): scans one campaign's complete flow and reports, step by step, whether
// every rule was followed: missed steps, broken rules, and anything extra that should not be there.
// It only reads data and writes its own report (collection flow_checks). It never changes campaign data.
import type { Express } from 'express';
import { matchTitle, normTitle } from './campaignFlow.js';

type Store = { getCollection<T = any>(name: string): Promise<T[]>; setCollection(name: string, rows: any[]): Promise<void> };
export type Level = 'error' | 'warning';
export interface Issue { level: Level; rule: string; message: string; item?: string }
export interface StepReport { key: string; label: string; status: 'ok' | 'warning' | 'error' | 'not_started'; checked: number; issues: Issue[] }
export interface CheckReport { id: string; campaign_id: string; campaign_name: string; checked_at: string; trigger: string;
  summary: { errors: number; warnings: number; steps_ok: number; steps: number }; steps: StepReport[] }

const CHECKS = 'flow_checks';
const CHOSEN = ['SELECTED', 'TARGET', 'REVIEW'];
const AI_WORDS = /\b(delve|leverag\w*|seamless\w*|robust|landscape|elevat\w*|unlock\w*|empower\w*|game[- ]changer|cutting[- ]edge|tapestry|pivotal|realm|harness\w*|streamlin\w*|holistic|synerg\w*|transformative|fast-paced)\b/gi;
const host = (u: any) => { try { return new URL(String(u)).hostname.toLowerCase(); } catch { return ''; } };
const isMfilterit = (u: any) => /(^|\.)mfilterit\.com$/.test(host(u));
const firstName = (p: any) => String(p?.first_name || String(p?.full_name || p?.to_name || '').split(/\s+/)[0] || '').trim();

export interface CheckInput {
  campaign: any; plan: any | null; icp: any | null; approvedTitles: string[];
  accounts: any[]; people: any[]; drafts: any[]; unsubscribed: { email: string; at?: string | null }[];
}

/** The checks themselves (pure, tested). */
export function checkCampaign(d: CheckInput, trigger = 'manual'): CheckReport {
  const cid = d.campaign.id;
  const accounts = d.accounts.filter(a => a.campaign_id === cid);
  const chosen = accounts.filter(a => CHOSEN.includes(a.selection_status));
  const people = d.people.filter(p => p.campaign_id === cid && p.status !== 'REJECTED');
  const drafts = d.drafts.filter(x => x.campaign_id === cid);
  const unsubAt = new Map(d.unsubscribed.map(u => [String(u.email || '').toLowerCase(), u.at || null])); const unsub = new Set(unsubAt.keys());
  const byPerson = new Map(d.people.map(p => [p.id, p]));
  const steps: StepReport[] = [];
  const step = (key: string, label: string, checked: number, issues: Issue[], started: boolean) =>
    steps.push({ key, label, checked, issues, status: !started ? 'not_started' : issues.some(i => i.level === 'error') ? 'error' : issues.length ? 'warning' : 'ok' });

  // 1. Companies
  {
    const is: Issue[] = []; const seen = new Map<string, string>();
    for (const a of chosen) {
      const dom = String(a.official_domain || '').toLowerCase();
      if (dom) { if (seen.has(dom)) is.push({ level: 'error', rule: 'No duplicate companies', message: `${a.company_name} is in the list twice (same website ${dom}).`, item: a.company_name }); else seen.set(dom, a.id); }
      if (!a.apollo_organization_id && !dom) is.push({ level: 'warning', rule: 'Real, checkable companies only', message: `${a.company_name || 'A company'} has no website and no Apollo ID, so it cannot be checked.`, item: a.company_name });
    }
    if (d.plan?.company_count && chosen.length > d.plan.company_count) is.push({ level: 'warning', rule: 'Stay within the plan', message: `${chosen.length} companies in the list but the plan asked for ${d.plan.company_count}.` });
    step('companies', 'Companies', chosen.length, is, accounts.length > 0);
  }

  // 2. ICP
  {
    const is: Issue[] = []; const titles: string[] = d.icp?.job_titles || [];
    // People and companies the user named in the AI ABM Manager prompt need no ICP (the campaign runs only on them).
    const found = people.filter(p => !p.user_provided), foundCos = chosen.filter(a => !a.user_provided);
    if (!d.icp && (found.length || foundCos.length)) is.push({ level: 'error', rule: 'ICP before people', message: 'People or companies were added but this campaign has no ICP.' });
    if (d.icp && d.icp.status !== 'approved' && people.length) is.push({ level: 'error', rule: 'Approve the ICP first', message: 'People were found while the ICP was not approved.' });
    // Titles must come from Knowledge Base → Product-wise ICPs when the ICP was built from them (locked). An ICP that a
    // person approved in ICP Builder (used when no Product-wise ICP titles exist for the product) is its own approval.
    if (d.icp?.job_titles_locked || (d.plan && d.icp?.status !== 'approved')) {
      const approved = new Set([...d.approvedTitles, ...(d.plan?.job_titles || [])].map(normTitle));   // titles written in the prompt count as approved
      for (const t of titles) if (!approved.has(normTitle(t))) is.push({ level: 'error', rule: 'Only approved job titles', message: `"${t}" is in the ICP but is not an approved title in Knowledge Base → Product-wise ICPs or in the campaign prompt.`, item: t });
      if (d.icp && !titles.length) is.push({ level: 'error', rule: 'Only approved job titles', message: 'The ICP has no job titles.' });
    }
    step('icp', 'ICP', titles.length, is, !!d.icp || found.length + foundCos.length > 0);
  }

  // 3. People
  {
    const is: Issue[] = []; const titles: string[] = d.icp?.allowed_job_titles || d.icp?.job_titles || [];
    const perCo = new Map<string, number>(); const emails = new Map<string, string>();
    for (const p of people) {
      if (titles.length && !p.user_provided && !matchTitle(p.current_job_title, titles)) is.push({ level: 'error', rule: 'Only approved job titles', message: `${p.full_name}: job title "${p.current_job_title || 'none'}" is not on the approved list.`, item: p.full_name });
      if (!p.full_name) is.push({ level: 'error', rule: 'No made-up people', message: 'A person has no name.' });
      if (p.target_account_id) perCo.set(p.target_account_id, (perCo.get(p.target_account_id) || 0) + 1);
      if (p.status === 'SELECTED' && !p.approved_by) is.push({ level: 'warning', rule: 'Approvals have a name', message: `${p.full_name} is approved but no approver name was recorded.`, item: p.full_name });
      const e = String(p.email || '').toLowerCase();
      if (e) {
        if (emails.has(e)) is.push({ level: 'error', rule: 'No duplicate people', message: `${p.full_name} and ${emails.get(e)} share the email ${e}.`, item: p.full_name }); else emails.set(e, p.full_name);
        if (unsub.has(e)) is.push({ level: 'warning', rule: 'Never email unsubscribed people', message: `${p.full_name} unsubscribed. They will be skipped when sending.`, item: p.full_name });
        if (/invalid|unavailable|bounced/i.test(String(p.verification_status || ''))) is.push({ level: 'warning', rule: 'Verified emails only', message: `${p.full_name}: email status is "${p.verification_status}".`, item: p.full_name });
      }
    }
    const cap = Number(d.plan?.contacts_per_company) || 0;
    if (cap) for (const [acc, n] of perCo) if (n > cap) is.push({ level: 'warning', rule: 'Stay within the plan', message: `${accounts.find(a => a.id === acc)?.company_name || acc} has ${n} people; the plan says ${cap} per company.` });
    if (people.length && !people.some(p => p.status === 'SELECTED')) is.push({ level: 'warning', rule: 'Review people', message: 'Nobody has been approved yet.' });
    step('people', 'People', people.length, is, people.length > 0);
  }

  // 4. Emails
  {
    const is: Issue[] = [];
    for (const x of drafts) {
      const who = x.to_name || x.id; const p = byPerson.get(x.person_id || x.id); const body = String(x.body || ''); const links: any[] = x.links || [];
      if (p && p.status !== 'SELECTED') is.push({ level: 'error', rule: 'Emails only for approved people', message: `Email to ${who} was written but ${who} is not approved.`, item: who });
      if (x.opt_links === 'two') {
        if (links.length !== 2) is.push({ level: 'error', rule: 'Exactly two links', message: `Email to ${who} has ${links.length} link(s) instead of 2.`, item: who });
        if (!links.some(l => l.type === 'solution')) is.push({ level: 'error', rule: 'Product page link', message: `Email to ${who} has no product (solution) page link.`, item: who });
        if (!links.some(l => l.type === 'blog')) is.push({ level: 'error', rule: 'One related blog link', message: `Email to ${who} has no blog link.`, item: who });
        for (const l of links) if (!isMfilterit(l.url)) is.push({ level: 'error', rule: 'Only mfilterit.com links', message: `Email to ${who} links to ${host(l.url) || l.url}.`, item: who });
        if (x.cta_url) is.push({ level: 'error', rule: 'Exactly two links', message: `Email to ${who} has an extra button link.`, item: who });
      }
      for (const l of links) if (!/^https:\/\//i.test(String(l.url || ''))) is.push({ level: 'error', rule: 'Working links', message: `Email to ${who} has a link that is not a full https address.`, item: who });
      const first = firstName(p || x);
      if (!new RegExp(`^Hi ${first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')},`).test(body.trim())) is.push({ level: 'error', rule: 'Greeting "Hi <first name>,"', message: `Email to ${who} does not start with "Hi ${first},".`, item: who });
      if (!/team mfilterit\s*$/i.test(body.trim())) is.push({ level: 'error', rule: 'Sign-off "Team mFilterIt"', message: `Email to ${who} does not end with "Team mFilterIt".`, item: who });
      if (/https?:\/\/|www\./i.test(body)) is.push({ level: 'error', rule: 'No links inside the text', message: `Email to ${who} has a web address inside the text.`, item: who });
      if (/\[[^\]]{2,30}\]|\{\{|\}\}|lorem ipsum/i.test(`${x.subject} ${body}`)) is.push({ level: 'error', rule: 'No placeholders', message: `Email to ${who} still has a placeholder like [Name] or {{...}}.`, item: who });
      const ai = `${x.subject} ${body}`.match(AI_WORDS); if (ai) is.push({ level: 'warning', rule: 'Plain, human wording', message: `Email to ${who} uses AI-sounding words: ${Array.from(new Set(ai.map(w => w.toLowerCase()))).join(', ')}.`, item: who });
      if (/[—–]/.test(body)) is.push({ level: 'warning', rule: 'Plain, human wording', message: `Email to ${who} uses long dashes.`, item: who });
      const words = body.split(/\s+/).filter(Boolean).length; if (words > 190) is.push({ level: 'warning', rule: 'Short emails', message: `Email to ${who} is ${words} words long.`, item: who });
      const nums = body.match(/\b\d+(\.\d+)?\s?(%|x\b|percent|million|crore|lakh|billion)/gi);
      if (nums) is.push({ level: 'warning', rule: 'No unsupported claims', message: `Email to ${who} states ${nums.join(', ')}. Check each number comes from an approved source.`, item: who });
      if (!x.to_email) is.push({ level: 'warning', rule: 'Every email needs an address', message: `Email to ${who} has no email address yet.`, item: who });
      if (x.to_email && unsub.has(String(x.to_email).toLowerCase()) && x.send_status !== 'sent') is.push({ level: 'warning', rule: 'Never email unsubscribed people', message: `${who} unsubscribed. This email will be skipped.`, item: who });
      for (const q of (x.quality_issues || []) as string[]) is.push({ level: 'warning', rule: 'Writer quality check', message: `Email to ${who}: ${q}`, item: who });
    }
    const approvedNoDraft = people.filter(p => p.status === 'SELECTED' && !drafts.some(x => (x.person_id || x.id) === p.id));
    if (drafts.length && approvedNoDraft.length) is.push({ level: 'warning', rule: 'An email for every approved person', message: `${approvedNoDraft.length} approved ${approvedNoDraft.length === 1 ? 'person has' : 'people have'} no email yet: ${approvedNoDraft.slice(0, 5).map(p => p.full_name).join(', ')}${approvedNoDraft.length > 5 ? '…' : ''}.` });
    step('emails', 'Emails', drafts.length, is, drafts.length > 0);
  }

  // 5. Sending
  {
    const is: Issue[] = []; const sent = drafts.filter(x => x.send_status === 'sent');
    for (const x of sent) {
      const who = x.to_name || x.id;
      if (x.status !== 'approved' && !x.approved_at) is.push({ level: 'error', rule: 'Human approval before sending', message: `Email to ${who} was sent without approval.`, item: who });
      const ua = unsubAt.get(String(x.to_email || '').toLowerCase()); if (x.to_email && unsub.has(String(x.to_email).toLowerCase()) && (!ua || !x.sent_at || String(ua) < String(x.sent_at))) is.push({ level: 'error', rule: 'Never email unsubscribed people', message: `Email to ${who} went to an unsubscribed address.`, item: who });
    }
    for (const x of drafts.filter(y => y.send_status === 'failed')) is.push({ level: 'warning', rule: 'Sending worked', message: `Email to ${x.to_name || x.id} failed: ${x.send_error || 'unknown reason'}.`, item: x.to_name });
    step('sending', 'Sending', sent.length, is, sent.length > 0 || drafts.some(x => x.send_status));
  }

  // 6. Apollo credits
  {
    const is: Issue[] = []; const used = Number(d.plan?.apollo_credits_used || 0); const budget = d.plan?.apollo_credit_budget;
    if (budget != null && used > budget) is.push({ level: 'error', rule: 'Stay within the credit budget', message: `${used} Apollo credits used; the budget is ${budget}.` });
    step('credits', 'Apollo credits', used, is, !!d.plan);
  }

  const errors = steps.reduce((n, s) => n + s.issues.filter(i => i.level === 'error').length, 0);
  const warnings = steps.reduce((n, s) => n + s.issues.filter(i => i.level === 'warning').length, 0);
  return { id: cid, campaign_id: cid, campaign_name: d.campaign.name, checked_at: new Date().toISOString(), trigger,
    summary: { errors, warnings, steps_ok: steps.filter(s => s.status === 'ok').length, steps: steps.length }, steps };
}

// ------------------------------------------------------------------ store + routes
export function flowChecker(store: Store, deps: { approvedTitles: () => Promise<string[]> }) {
  const run = async (cid: string, trigger = 'manual'): Promise<CheckReport | null> => {
    const [campaigns, accounts, people, drafts, plans, icps, unsub] = await Promise.all([
      store.getCollection<any>('campaigns'), store.getCollection<any>('target_accounts'), store.getCollection<any>('people'), store.getCollection<any>('li_email_drafts'),
      store.getCollection<any>('abm_campaign_plans'), store.getCollection<any>('icp_profiles'), store.getCollection<any>('email_unsubscribes')]);
    const campaign = campaigns.find(c => c.id === cid); if (!campaign) return null;
    const report = checkCampaign({ campaign, plan: plans.find(p => p.campaign_id === cid && p.status !== 'cancelled') || null, icp: icps.find(i => i.id === 'icp_' + cid) || null,
      approvedTitles: await deps.approvedTitles(), accounts, people, drafts, unsubscribed: unsub.map(u => ({ email: u.email, at: u.at || null })) }, trigger);
    const all = await store.getCollection<any>(CHECKS); const i = all.findIndex(x => x.id === cid);
    const history = [...((i > -1 ? all[i].history : []) || []), { checked_at: report.checked_at, trigger, ...report.summary }].slice(-20);
    const row = { ...report, history };
    if (i > -1) all[i] = row; else all.unshift(row);
    await store.setCollection(CHECKS, all);
    return row as any;
  };
  /** Runs in the background after a step; never throws and never blocks the step. */
  const after = (cid: string | null | undefined, step: string) => { if (cid) setTimeout(() => { run(cid, `after ${step}`).catch(e => console.warn('[Rule check]', e?.message)); }, 0); };
  const latest = async (cid: string) => (await store.getCollection<any>(CHECKS)).find(x => x.id === cid) || null;
  const summaries = async () => new Map((await store.getCollection<any>(CHECKS)).map(x => [x.id, { ...x.summary, checked_at: x.checked_at }]));
  return { run, after, latest, summaries };
}

export function registerFlowCheckRoutes(app: Express, checker: ReturnType<typeof flowChecker>) {
  app.get('/api/campaign-hub/:id/check', async (req, res) => { try { res.json({ check: await checker.latest(req.params.id) }); } catch (e: any) { res.status(500).json({ error: true, message: e?.message }); } });
  app.post('/api/campaign-hub/:id/check', async (req, res) => {
    try { const r = await checker.run(req.params.id, 'manual'); r ? res.json({ check: r }) : res.status(404).json({ error: true, message: 'Campaign not found.' }); }
    catch (e: any) { res.status(500).json({ error: true, message: e?.message }); }
  });
}
