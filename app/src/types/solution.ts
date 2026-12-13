export type TrustPillar = 'Media Trust' | 'Brand Trust' | 'Financial Trust';

export interface MFilterItSolution {
  id: number;
  product_id: string;
  product_name: string;
  solution_title: string;
  trust_pillar: TrustPillar;
  url: string;
  description: string;
  capabilities: string[];
  use_cases: string[];
  target_industries: string[];
  target_roles: string[];
  pain_points: string[];
  value_propositions: string[];
  proof_points: string[];
}

export interface MFilterItKnowledgeData {
  updated_at: string;
  knowledge_version: string;
  homepage: string;
  trust_pillars: {
    name: TrustPillar;
    description: string;
    product_count: number;
  }[];
  products: MFilterItSolution[];
}
