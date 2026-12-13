import { MFilterItSolution, MFilterItKnowledgeData, TrustPillar } from '../types/solution';
import knowledgeJson from '../data/mfilterit_knowledge.json';

const staticKnowledge = knowledgeJson as unknown as MFilterItKnowledgeData;

class SolutionService {
  private cachedSolutions: MFilterItSolution[] = staticKnowledge.products;

  getAllSolutions(): MFilterItSolution[] {
    return this.cachedSolutions;
  }

  async fetchSolutions(): Promise<MFilterItSolution[]> {
    try {
      const res = await fetch('/api/knowledge');
      if (res.ok) {
        const data = await res.json();
        if (data && Array.isArray(data.products) && data.products.length >= 18) {
          this.cachedSolutions = data.products;
          return data.products;
        }
      }
    } catch (err) {
      console.warn('[SolutionService] Using static 18 solutions catalog:', err);
    }
    return this.cachedSolutions;
  }

  getSolutionById(idOrProductId: string | number): MFilterItSolution | undefined {
    return this.cachedSolutions.find(
      (s) => s.id === Number(idOrProductId) || s.product_id === String(idOrProductId)
    );
  }

  getSolutionByNameOrTitle(title: string): MFilterItSolution | undefined {
    if (!title) return undefined;
    const lower = title.toLowerCase().trim();
    return this.cachedSolutions.find(
      (s) =>
        s.solution_title.toLowerCase().includes(lower) ||
        s.product_name.toLowerCase().includes(lower) ||
        lower.includes(s.product_name.toLowerCase()) ||
        s.product_id.toLowerCase() === lower
    );
  }

  getSolutionsByPillar(pillar: TrustPillar): MFilterItSolution[] {
    return this.cachedSolutions.filter((s) => s.trust_pillar === pillar);
  }
}

export const solutionService = new SolutionService();
