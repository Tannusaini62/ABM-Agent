// "Design with AI" for the Email Designer. The AI (OpenAI, else Gemini) writes the email as editable
// blocks in the mFilterIt layout. Facts come only from the Knowledge Base and the official product list;
// any link that is not an official mFilterIt page or a synced mfilterit.com page is removed.
import type { Express, Request, Response } from 'express';
import { allowedLinks, sanitizeLinks } from './knowledgeBase.js';

export type DesignDeps = {
  generate: (prompt: string, system: string) => Promise<{ text: string; provider: string; model: string }>;
  configured: () => boolean;
  search: (q: string) => Promise<{ title: string; text: string; canonical_url?: string | null; content_type?: string }[]>;
  solutions: { url: string; product: string }[];
};

const TYPES = ['headline', 'text', 'solution', 'case_study', 'blog', 'cta'] as const;
const KEYS: Record<string, string[]> = { headline: ['text', 'sub'], text: ['text'], solution: ['title', 'text', 'url'], case_study: ['title', 'text', 'url'], blog: ['title', 'text', 'url'], cta: ['label', 'url'] };
const CONTACT = 'https://www.mfilterit.com/contact-us';

export function parseDesign(raw: string, allowed: Map<string, string>) {
  const m = String(raw || '').match(/\{[\s\S]*\}/); if (!m) throw new Error('The AI did not return a design. Try again.');
  const j = JSON.parse(m[0]);
  const clean = (s: any, n = 1200) => sanitizeLinks(String(s ?? '').trim(), allowed).slice(0, n);
  const okUrl = (u: any) => { const s = String(u || '').trim(); return s ? (sanitizeLinks(s, allowed).trim() || '') : ''; };
  const blocks: { type: string; props: Record<string, string> }[] = [];
  for (const b of Array.isArray(j.blocks) ? j.blocks : []) {
    if (!TYPES.includes(b?.type)) continue;
    const props: Record<string, string> = {};
    for (const k of KEYS[b.type]) props[k] = k === 'url' ? okUrl(b.props?.[k]) : clean(b.props?.[k], k === 'text' ? 1500 : 200);
    if (b.type === 'cta') props.url = okUrl(b.props?.url) || CONTACT;
    if ((b.type === 'case_study' || b.type === 'blog') && !props.url) continue; // only real, linkable pages
    if (b.type === 'solution' && !props.title) continue;
    if (Object.values(props).every(v => !v)) continue;
    blocks.push({ type: b.type, props });
  }
  if (!blocks.length) throw new Error('The AI design was empty. Try again with more detail.');
  return { subject: clean(j.subject, 150), preheader: clean(j.preheader, 200), hero_title: clean(j.hero_title, 90), hero_subtitle: clean(j.hero_subtitle, 140), blocks: blocks.slice(0, 10) };
}

export function registerEmailAiDesign(app: Express, deps: DesignDeps) {
  app.post('/api/email-designer/ai-design', async (req: Request, res: Response) => {
    try {
      if (!deps.configured()) return res.status(400).json({ error: true, message: 'Add OPENAI_API_KEY or GEMINI_API_KEY to use Design with AI.' });
      const b = req.body || {};
      const goal = String(b.goal || '').trim().slice(0, 600);
      const solution = String(b.solution || '').trim().slice(0, 120);
      const role = String(b.role || '').trim().slice(0, 120);
      const industry = String(b.industry || '').trim().slice(0, 120);
      const tone = String(b.tone || 'professional and friendly').slice(0, 60);
      if (!goal && !solution) return res.status(400).json({ error: true, message: 'Write what the email is about, or pick a solution.' });
      const sol = deps.solutions.find(s => s.product.toLowerCase() === solution.toLowerCase());
      const hits = await deps.search(`${goal} ${solution} ${industry}`.trim()).catch(() => []);
      const facts = hits.slice(0, 8).map((h, i) => `[${i + 1}] ${h.title}${h.canonical_url ? ` (${h.canonical_url})` : ' (private file, no link)'}: ${String(h.text).replace(/\s+/g, ' ').slice(0, 600)}`).join('\n');
      const allowed = allowedLinks([CONTACT, 'https://www.mfilterit.com/', ...deps.solutions.map(s => s.url), ...hits.map(h => h.canonical_url)]);
      const system = `You design B2B outreach emails for mFilterIt (ad fraud detection, brand safety, digital risk). Write clear, short, plain English.
Use ONLY facts from the KNOWLEDGE and the PRODUCT given. Never invent numbers, clients, case studies, features or links. If a fact is not given, leave it out.
Links: only URLs that appear in the input. Use the merge tag *|FNAME|* for the first name in the greeting. Return JSON only.`;
      const prompt = `Design one email.
Goal: ${goal || '(not given)'}
Reader role: ${role || 'marketing or growth leader'}
Industry: ${industry || '(not given)'}
Tone: ${tone}
PRODUCT: ${sol ? `${sol.product} — ${sol.url}` : solution || '(choose from KNOWLEDGE if relevant)'}
OFFICIAL PRODUCT PAGES:\n${deps.solutions.map(s => `- ${s.product}: ${s.url}`).join('\n')}
KNOWLEDGE:\n${facts || '(nothing found; keep the email general and do not state specific facts)'}

Return JSON exactly like:
{"subject":"under 60 characters","preheader":"under 90 characters","hero_title":"under 60 characters","hero_subtitle":"under 90 characters",
 "blocks":[{"type":"text","props":{"text":"Hi *|FNAME|*,\\n\\n2 short paragraphs"}},
  {"type":"solution","props":{"title":"product name","text":"one or two sentences on what it does for this reader","url":"official page"}},
  {"type":"case_study","props":{"title":"only if KNOWLEDGE has a real one with a link","text":"one-line takeaway","url":"its link"}},
  {"type":"cta","props":{"label":"short button text","url":"${CONTACT}"}},
  {"type":"text","props":{"text":"Best regards,\\nmFilterIt Team"}}]}
Allowed block types: headline, text, solution, case_study, blog, cta. Use 4 to 7 blocks.`;
      const r = await deps.generate(prompt, system);
      const design = parseDesign(r.text, allowed);
      res.json({ ...design, provider: r.provider, model: r.model, sources: hits.slice(0, 8).map(h => ({ title: h.title, url: h.canonical_url || null })) });
    } catch (e: any) { res.status(502).json({ error: true, message: e.message }); }
  });
}
