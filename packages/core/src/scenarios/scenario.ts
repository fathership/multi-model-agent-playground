import type { ToolDefinition } from '../tools/registry';
import type { AgentConfig, Mode, RunEvent } from '../types';

export interface ToolGateRequest {
  agent: string;
  tool: string;
  args: Record<string, unknown>;
}

export type GateResult = { allow: true } | { allow: false; reason: string };

export interface ScoreCard {
  score: number;
  max: number;
  notes: string[];
}

/**
 * Senaryo: hazır ekip + soru, isteğe bağlı senaryoya özel araçlar (fixture verisiyle çalışan
 * CRM/sipariş gibi), araç kapıları (injection / onaysız yan etki engeli) ve puanlama.
 * Operations Lab tarzı simülasyonlar bu arayüzle eklenir; motor değişmez.
 */
export interface Scenario {
  id: string;
  title: string;
  description: string;
  category: 'sandbox' | 'simulation';
  defaults: {
    mode: Mode;
    question: string;
    orchestrator: Omit<AgentConfig, 'provider' | 'model'> & Partial<Pick<AgentConfig, 'provider' | 'model'>>;
    agents: Array<Omit<AgentConfig, 'provider' | 'model'> & Partial<Pick<AgentConfig, 'provider' | 'model'>>>;
  };
  /** Öneri soruları (composer altında) */
  suggestions?: string[];
  tools?: ToolDefinition[];
  fixtures?: Record<string, unknown>;
  /** Yöneticinin tur payı (varsayılan motorun hesabı). Kendi araçları çok olan senaryolar artırır. */
  orchestratorTurns?: number;
  /** Her araç çağrısından önce çalışır. allow:false aracı engeller ve uyarı üretir. */
  gate?(req: ToolGateRequest): GateResult;
  /** Çalıştırma bitince puan kartı */
  evaluate?(events: RunEvent[]): ScoreCard;
}

/** Senaryonun JSON'a dönüştürülebilir, UI'ya giden hali */
export interface ScenarioSummary {
  id: string;
  title: string;
  description: string;
  category: Scenario['category'];
  defaults: Scenario['defaults'];
  suggestions: string[];
  tools: { name: string; label: string; requiresApproval: boolean }[];
}

export const summarize = (s: Scenario): ScenarioSummary => ({
  id: s.id,
  title: s.title,
  description: s.description,
  category: s.category,
  defaults: s.defaults,
  suggestions: s.suggestions ?? [],
  tools: (s.tools ?? []).map((t) => ({ name: t.spec.name, label: t.label, requiresApproval: !!t.requiresApproval })),
});
