// Email tracking rules, kept in one place so the send path, the tracking routes and every counter agree.
//
// Why opens and clicks were wrong:
//  - The open image, the click redirect and the unsubscribe link pointed at the app's own address. When the app runs
//    in a private GitHub Codespace (…app.github.dev), a prospect's mail app or browser gets the GitHub sign-in page,
//    so nothing is counted and the unsubscribe link "opens GitHub".
//  - Security scanners (Outlook Safe Links, Proofpoint, Mimecast…) open the image and follow every link right after
//    delivery, and our own team's test clicks were counted like a prospect's.
//
// What happens now (ideas borrowed from Mautic's BotRatioHelper and its "a click means the email was read" rule):
//  - Before sending, the app checks whether its address can be reached from the internet without a GitHub sign-in.
//    Reachable: open image + click redirect (302 to the mFilterIt page with UTMs) + unsubscribe page, all counted.
//    Not reachable: no open image, links go straight to the mFilterIt page, and unsubscribe is a mailto: to the
//    sender, which the inbox check turns into an unsubscribe. Nothing in the email points at github.dev.
//  - Hits are scored like Mautic: hard signals (HEAD request, known scanner user agent) mark a bot at once;
//    soft signals (hit seconds after sending, IP on the block list, not a browser) mark a bot when 2 of 3 agree.
//  - Hits from someone signed in to this app (our own team testing) are kept but not counted.
//  - Several different links clicked within a few seconds is a scanner walking the email: not counted.
//  - A real click counts the email as opened too (pictures are often blocked, but the person clearly read it).

export const SCANNER_UA = /bot|crawler|spider|preview|scanner|safelinks|proofpoint|mimecast|barracuda|symantec|forcepoint|messagelabs|trendmicro|sophos|python-requests|curl\/|wget|headless|go-http-client|okhttp|java\/|axios\/|node-fetch|undici|libwww|httpclient|zgrab|masscan/i;

const listEnv = (name: string) => String(process.env[name] || '').split(',').map(s => s.trim()).filter(Boolean);

export interface Hit { kind: 'open' | 'click'; ua: string; ip?: string; method?: string; sentAt?: string | null; at?: number }

/** Why this hit is a machine, or null for a person. */
export function botReason(h: Hit): string | null {
  const ua = String(h.ua || '');
  if (String(h.method || 'GET').toUpperCase() === 'HEAD') return 'HEAD request (link checker)';
  if (SCANNER_UA.test(ua)) return 'security scanner or bot';
  const blockedUa = listEnv('TRACKING_BLOCKED_UA'); if (blockedUa.some(x => ua.includes(x))) return 'blocked user agent';
  if (h.kind === 'click' && !ua.trim()) return 'no browser';
  const age = h.sentAt ? (h.at ?? Date.now()) - Date.parse(h.sentAt) : Infinity;
  // A person cannot open, read and click within 10 seconds of the email leaving.
  if (h.kind === 'click' && age < 10_000) return 'clicked seconds after sending';
  // Mautic-style ratio of soft signals: 2 of 3 makes it a bot.
  const ip = String(h.ip || '');
  const soft = [age < 2_000, !!ip && listEnv('TRACKING_BLOCKED_IPS').some(p => ip === p || ip.startsWith(p.replace(/\*$/, ''))), !!ua.trim() && !/mozilla|outlook|microsoft office|thunderbird|applemail|googleimageproxy|yahoo/i.test(ua)];
  if (soft.filter(Boolean).length >= 2) return 'looks automatic (timing, IP, client)';
  return null;
}

/** Old name kept for callers and tests. */
export const looksLikeBot = (ua: string, sentAt?: string | null, kind: 'open' | 'click' = 'click') => !!botReason({ kind, ua, sentAt });

/** Events that count: not bots, not our own team. Clicks on 2+ different links within 3 seconds are a scanner. */
export function countedEvents<T extends { type: string; draft_id?: string; url?: string; at: string; bot?: boolean; internal?: boolean }>(events: T[]): T[] {
  const ok = events.filter(e => !e.bot && !e.internal);
  const burst = new Set<T>();
  const byDraft = new Map<string, T[]>();
  for (const e of ok) if (e.type === 'click') { const l = byDraft.get(String(e.draft_id)) || []; l.push(e); byDraft.set(String(e.draft_id), l); }
  for (const list of byDraft.values()) {
    const s = list.slice().sort((a, b) => a.at.localeCompare(b.at));
    for (let i = 0; i < s.length; i++) {
      const near = s.filter(x => Math.abs(Date.parse(x.at) - Date.parse(s[i].at)) <= 3_000);
      if (new Set(near.map(x => x.url)).size >= 2) near.forEach(x => burst.add(x));
    }
  }
  return ok.filter(e => !burst.has(e));
}

/** Ids of emails that a person opened: the open image loaded, or a real click (a click means it was read).
 *  Bots and our own team's hits are left out. Every page (dashboard, analytics, campaigns, mail chain) uses this. */
export function openedDraftIds(events: { type: string; draft_id?: string; url?: string; at: string; bot?: boolean; internal?: boolean }[]): Set<string> {
  return new Set(countedEvents(events).filter(e => e.type === 'open' || e.type === 'click').map(e => String(e.draft_id)));
}

/** Opens and clicks can be measured for this sent email: Mailchimp reports them, or it went out with the open image
 *  and tracked links. Emails sent while the app address was private (tracked: false) cannot show an open,
 *  so they are left out of open and click rates instead of pulling them down. */
export const canTrack = (d: { tracked?: boolean; mc_report?: any }) => !!d.mc_report || d.tracked !== false;

/** Client IP (first x-forwarded-for entry). */
export const clientIp = (req: { headers: any; socket?: any; ip?: string }) => String(req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress || '').split(',')[0].trim();

// ---- Is the app's address reachable by a prospect? ----
export const privateBase = (base: string) => /\.app\.github\.dev|\.githubpreview\.dev|\/\/(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1)/i.test(base);
const TEMP_TUNNEL = /\.trycloudflare\.com|\.ngrok(-free)?\.(app|io|dev)|\.loca\.lt/i;
const LOCAL = /\/\/(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1)/i;
export const PING_TEXT = 'mf-engageai-tracking-ok';
const probeCache = new Map<string, { ok: boolean; at: number }>();
/** Tests only. */
export function __setPublicForTest(base: string, ok: boolean | null) { if (ok === null) probeCache.delete(base); else probeCache.set(base, { ok, at: Date.now() + 1e12 }); }

/** True when a prospect's mail app can open `${base}/api/t/…` without signing in to anything.
 *  APP_URL / PUBLIC_URL that is not a Codespaces or local address is trusted as public (you set it on purpose).
 *  A Codespaces address is tested for real: it works only after the port is made Public. */
export async function isPublicBase(base: string): Promise<boolean> {
  base = base.replace(/\/+$/, '');
  if (!base || LOCAL.test(base)) return false;
  const env = (process.env.APP_URL || process.env.PUBLIC_URL || '').replace(/\/+$/, '');
  // A Cloudflare quick tunnel (…trycloudflare.com) gets a new address every time it restarts, so an old APP_URL
  // can point at nothing: test it for real, else the open image of every email goes to a dead address.
  const temporary = TEMP_TUNNEL.test(base);
  if (!temporary && env && base === env && !privateBase(env)) return true;
  if (!temporary && !privateBase(base)) return true;
  // A good answer is kept 5 minutes, a failed one only 1 minute (a slow moment must not switch tracking off for long).
  const hit = probeCache.get(base); if (hit && Date.now() - hit.at < (hit.ok ? 5 : 1) * 60_000) return hit.ok;
  let ok = false;
  try {
    const r = await fetch(`${base}/api/t/ping`, { redirect: 'manual', signal: AbortSignal.timeout(5000) });
    ok = r.status === 200 && (await r.text()).includes(PING_TEXT);
  } catch { ok = false; }
  probeCache.set(base, { ok, at: Date.now() });
  return ok;
}

/** Links in the email that would open the app (e.g. /s/<code> short links on a private address):
 *  send them straight to their destination instead. Anything else on the app's host goes to mfilterit.com. */
export function stripAppLinks(html: string, base: string, shortTargets: Record<string, string> = {}, website = 'https://www.mfilterit.com'): string {
  let host = ''; try { host = new URL(base).host; } catch { return html; }
  if (!host) return html;
  const esc = host.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return html.replace(new RegExp(`href="https?://${esc}(/[^"]*)?"`, 'gi'), (_m, p = '') => {
    const code = String(p).match(/^\/s\/([A-Za-z0-9]+)/)?.[1];
    return `href="${(code && shortTargets[code]) || website}"`;
  });
}
