// Fast AI for research, planning and analysis: Claude (Anthropic) when ANTHROPIC_API_KEY is set.
// With web search on, Claude searches the web and every page it opened is returned as a source, in the
// same shape as Gemini's Google Search grounding, so the existing "keep only cited URLs" checks still
// apply: nothing that is not backed by a page from the search is kept.
// Env (server only): ANTHROPIC_API_KEY. Optional: ANTHROPIC_RESEARCH_MODEL, ANTHROPIC_FAST_MODEL, ANTHROPIC_EFFORT.
import Anthropic from '@anthropic-ai/sdk';

export const claudeOn = () => !!process.env.ANTHROPIC_API_KEY;
export const researchModel = () => process.env.ANTHROPIC_RESEARCH_MODEL || 'claude-sonnet-5-5';
export const fastModel = () => process.env.ANTHROPIC_FAST_MODEL || 'claude-haiku-5-5';
const effort = () => (['low', 'medium', 'high'].includes(String(process.env.ANTHROPIC_EFFORT)) ? String(process.env.ANTHROPIC_EFFORT) : 'low');

let client: Anthropic | null = null;
const anthropic = () => (client ||= new Anthropic({ timeout: 120_000, maxRetries: 1 }));
/** Called when ANTHROPIC_* keys change in Settings, so the next call uses the new key. */
export const resetClaudeClient = () => { client = null; };

export interface FastAiResult {
  text: string; provider: 'Claude'; model: string;
  sources: { url: string; title: string | null; page_age: string | null }[];
  /** Same shape as a Gemini candidate with Google Search grounding, for extractGroundingCitations(). */
  candidates: any[];
}

/** Turns Claude's web search results into Gemini-style grounding chunks. Pure (tested). */
export function toGroundingCandidate(text: string, sources: { url: string; title: string | null; page_age: string | null }[]) {
  const seen = new Set<string>(); const chunks: any[] = [];
  for (const s of sources) {
    if (!s.url || seen.has(s.url)) continue; seen.add(s.url);
    chunks.push({ web: { uri: s.url, title: s.title || undefined, publicationDate: s.page_age || undefined } });
  }
  return { content: { parts: [{ text }] }, groundingMetadata: { groundingChunks: chunks, groundingSupports: [] } };
}

/** Reads text and web-search sources out of Claude's reply blocks. Pure (tested). */
export function readClaudeBlocks(blocks: any[]) {
  let text = ''; const sources: { url: string; title: string | null; page_age: string | null }[] = [];
  for (const b of blocks || []) {
    if (b?.type === 'web_search_tool_result' && Array.isArray(b.content)) {
      for (const x of b.content) if (x?.url) sources.push({ url: x.url, title: x.title || null, page_age: x.page_age || null });
    } else if (b?.type === 'text') {
      text += b.text || '';
      for (const c of b.citations || []) if (c?.url) sources.push({ url: c.url, title: c.title || null, page_age: null });
    }
  }
  return { text, sources };
}

export async function claudeGenerate(o: { prompt: string; system?: string; search?: boolean; json?: boolean; fast?: boolean; maxSearches?: number; maxTokens?: number; model?: string }): Promise<FastAiResult> {
  if (!claudeOn()) throw new Error('ANTHROPIC_API_KEY is not set');
  const model = o.model || (o.fast ? fastModel() : researchModel());
  // Server-side fallback on a refusal is offered for the Opus/Sonnet 5.5 family, not for Haiku.
  const fallback = /claude-(opus|sonnet|fable)/.test(model) ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : {};
  const system = [o.system || '', o.json ? 'Reply with only valid JSON, no text before or after it.' : '', `Today is ${new Date().toISOString().slice(0, 10)}.`].filter(Boolean).join('\n');
  const messages: any[] = [{ role: 'user', content: o.prompt }];
  const blocks: any[] = []; let usedModel = model;
  for (let turn = 0; turn < 3; turn++) {
    const r: any = await anthropic().beta.messages.create({
      model, max_tokens: o.maxTokens || 12000, system, messages,
      output_config: { effort: effort() },
      ...(o.search ? { tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: o.maxSearches || 4 }] } : {}),
      ...fallback,
    } as any);
    usedModel = r.model || model;
    blocks.push(...(r.content || []));
    if (r.stop_reason === 'refusal') throw new Error('Claude declined this request');
    if (r.stop_reason !== 'pause_turn') break;
    messages.push({ role: 'assistant', content: r.content });   // long web search: let Claude continue
  }
  const { text, sources } = readClaudeBlocks(blocks);
  if (!text.trim()) throw new Error('Claude returned no text');
  return { text, provider: 'Claude', model: usedModel, sources, candidates: o.search ? [toGroundingCandidate(text, sources)] : [] };
}

/** Runs fn over items with at most `limit` running at the same time; keeps the input order. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length); let next = 0;
  const worker = async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); } };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker));
  return out;
}
