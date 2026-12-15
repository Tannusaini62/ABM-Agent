// Campaigns page: every campaign with everything stored for it, read from the database.
//   GET /api/campaign-hub            → one summary row per campaign (counts, progress, plan basics)
//   GET /api/campaign-hub/:id        → the full record: plan, ICP, companies, people, emails, workflow
// Read-only. Nothing here changes or deletes data.
import type { Express } from 'express';
import { uniquePeople } from './dedupe.js';
import { openedDraftIds } from './emailTracking.js';

type Store = { getCollection<T = any>(name: string): Promise<T[]> };

const CHOSEN = ['SELECTED', 'TARGET', 'REVIEW'];

/** Counts for one campaign from already-loaded collections (pure, tested). */
export function campaignCounts(cid: string, d: { accounts: any[]; people: any[]; drafts: any[]; events?: any[] }, opened: Set<string> = openedDraftIds(d.events || [])) {
  const acc = d.accounts.filter(a => a.campaign_id === cid);
  // Each person once (same email, LinkedIn profile, or name at the same company); an approved copy wins.
  const ppl = uniquePeople(d.people.filter(p => p.campaign_id === cid && p.status !== 'REJECTED').sort((a, b) => Number(b.status === 'SELECTED') - Number(a.status === 'SELECTED')));
  const sentTo = (x: any) => String(x.to_email || '').trim().toLowerCase() || x.id;
  const dr = d.drafts.filter(x => x.campaign_id === cid);
  return {
    companies: acc.filter(a => CHOSEN.includes(a.selection_status)).length,
    companies_total: acc.length,
    people: ppl.length,
    people_approved: ppl.filter(p => p.status === 'SELECTED').length,
    with_email: ppl.filter(p => p.email).length,
    emails_written: dr.length,
    emails_approved: dr.filter(x => x.status === 'approved').length,
    emails_sent: new Set(dr.filter(x => x.send_status === 'sent').map(sentTo)).size,
    // Opens live in the tracking events (open image or a real click), not on the email itself. Each person once.
    opens: new Set(dr.filter(x => x.send_status === 'sent' && (opened.has(String(x.id)) || x.opened || x.opened_at || (x.mc_report?.unique_opens || 0) > 0)).map(sentTo)).size,
    replies: dr.filter(x => x.replied).length,
  };
}

/** Where the campaign is, as one plain step name and a 0–100 progress figure. */
export function campaignStage(c: ReturnType<typeof campaignCounts>, icpStatus: string | null) {
  const steps: [boolean, string][] = [
    [c.companies > 0, 'Companies found'], [icpStatus === 'approved', 'ICP approved'], [c.people > 0, 'People found'],
    [c.people_approved > 0, 'People approved'], [c.emails_written > 0, 'Emails written'], [c.emails_sent > 0, 'Emails sent'],
  ];
  const done = steps.filter(s => s[0]).length;
  const last = [...steps].reverse().find(s => s[0]);
  return { progress: Math.round((done / steps.length) * 100), stage: last ? last[1] : 'Just created', steps: steps.map(([ok, label]) => ({ label, done: ok })) };
}

export function registerCampaignHubRoutes(app: Express, store: Store, deps: { workflowSummary?: (id: string) => Promise<any>; checkSummaries?: () => Promise<Map<string, any>> } = {}) {
  const load = async () => {
    const [campaigns, accounts, people, drafts, plans, icps, events] = await Promise.all([
      store.getCollection<any>('campaigns'), store.getCollection<any>('target_accounts'), store.getCollection<any>('people'),
      store.getCollection<any>('li_email_drafts'), store.getCollection<any>('abm_campaign_plans'), store.getCollection<any>('icp_profiles'),
      store.getCollection<any>('li_email_events').catch(() => [] as any[]),
    ]);
    return { campaigns, accounts, people, drafts, plans, icps, events, opened: openedDraftIds(events) };
  };
  const planOf = (plans: any[], cid: string) => plans.find(p => p.campaign_id === cid && p.status !== 'cancelled') || null;

  app.get('/api/campaign-hub', async (_req, res) => {
    try {
      const d = await load(); const checks = deps.checkSummaries ? await deps.checkSummaries().catch(() => new Map()) : new Map();
      const rows = d.campaigns.map(c => {
        const counts = campaignCounts(c.id, d, d.opened); const icp = d.icps.find(i => i.id === 'icp_' + c.id) || null; const plan = planOf(d.plans, c.id);
        return { id: c.id, name: c.name, status: c.status || null, created_at: c.created_at || null, updated_at: c.updated_at || null,
          description: c.description || plan?.objective || null,
          geography: c.target_geography || plan?.geographies || null, industries: c.target_industries || plan?.industries || [],
          products: plan?.preferred_products || [], source: plan ? 'AI ABM Manager' : 'Manual', plan_id: plan?.id || null,
          icp_status: icp?.status || null, check: checks.get(c.id) || null, counts, ...campaignStage(counts, icp?.status || null) };
      }).sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
      res.json({ campaigns: rows });
    } catch (e: any) { res.status(500).json({ error: true, message: e?.message || String(e) }); }
  });

  app.get('/api/campaign-hub/:id', async (req, res) => {
    try {
      const d = await load(); const cid = req.params.id;
      const c = d.campaigns.find(x => x.id === cid); if (!c) return res.status(404).json({ error: true, message: 'Campaign not found.' });
      const plan = planOf(d.plans, cid); const icp = d.icps.find(i => i.id === 'icp_' + cid) || null;
      const counts = campaignCounts(cid, d, d.opened);
      const workflow = plan?.workflow_id && deps.workflowSummary ? await deps.workflowSummary(plan.workflow_id).catch(() => null) : null;
      res.json({
        campaign: c, plan, counts, ...campaignStage(counts, icp?.status || null), workflow,
        icp: icp ? { status: icp.status, approved_by: icp.approved_by || null, job_titles: icp.job_titles || [], geographies: icp.geographies || [], industries: icp.industries || [], locked: !!icp.job_titles_locked } : null,
        companies: d.accounts.filter(a => a.campaign_id === cid).map(a => ({ id: a.id, name: a.company_name, domain: a.official_domain || null, website: a.website || null,
          industry: a.industry || null, location: a.location || null, employees: a.employee_count ?? null, about: a.about || a.description || null,
          selected: CHOSEN.includes(a.selection_status), people: d.people.filter(p => p.target_account_id === a.id && p.status !== 'REJECTED').length })),
        people: d.people.filter(p => p.campaign_id === cid && p.status !== 'REJECTED').map(p => ({ id: p.id, first_name: p.first_name || null, last_name: p.last_name || null,
          full_name: p.full_name, title: p.current_job_title || null, headline: p.linkedin_headline || null, linkedin_url: p.professional_profile_url || null,
          company: p.company_name || null, email: p.email || null, approved: p.status === 'SELECTED' })),
        emails: d.drafts.filter(x => x.campaign_id === cid).map(x => ({ id: x.id, to_name: x.to_name, to_email: x.to_email || null, company: x.company || null,
          subject: x.subject, solution: x.solution || null, status: x.status, send_status: x.send_status || null, sent_at: x.sent_at || null })),
      });
    } catch (e: any) { res.status(500).json({ error: true, message: e?.message || String(e) }); }
  });
}
