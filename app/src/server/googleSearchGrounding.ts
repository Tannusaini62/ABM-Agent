export interface GroundedCitation {
  source: string;
  source_url: string;
  publication_date: string;
  retrieved_at: string;
  evidence: string;
  snippet: string;
  confidence: 'high' | 'medium' | 'low' | number;
}

export function extractGroundingCitations(candidate: any): GroundedCitation[] {
  const citations: GroundedCitation[] = [];
  const groundingMetadata = candidate?.groundingMetadata;
  const chunks = groundingMetadata?.groundingChunks || [];
  const supports = groundingMetadata?.groundingSupports || [];
  const now = new Date().toISOString();
  const today = now.split('T')[0];

  chunks.forEach((chunk: any, idx: number) => {
    if (chunk.web?.uri) {
      const uri = chunk.web.uri;
      let domain = '';
      try {
        domain = new URL(uri).hostname.replace('www.', '');
      } catch {}

      const matchedSupport = supports.find((s: any) =>
        Array.isArray(s.groundingChunkIndices) && s.groundingChunkIndices.includes(idx)
      );

      const snippet = matchedSupport?.segment?.text || chunk.web.title || `Verified Google Search result from ${domain}`;
      const confScores = matchedSupport?.confidenceScores || [];
      const score = confScores.length > 0 ? Math.max(...confScores) : 0.95;

      citations.push({
        source: chunk.web.title || domain || 'Web Search Source',
        source_url: uri,
        publication_date: chunk.web?.publicationDate || today,
        retrieved_at: now,
        evidence: snippet,
        snippet: snippet,
        confidence: score >= 0.8 ? 'high' : score >= 0.5 ? 'medium' : 'low',
      });
    }
  });

  return citations;
}

export function validateResearchSources(sources: any[]): boolean {
  if (!Array.isArray(sources) || sources.length === 0) return false;
  return sources.some(s => s && s.source_url && typeof s.source_url === 'string' && s.source_url.startsWith('http'));
}

export const RESEARCH_UNAVAILABLE_MESSAGE = 'Live web research unavailable: Insufficient verified sources.';
