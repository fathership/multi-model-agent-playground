// Provider'dan bağımsız ortak tipler. UI, sunucu ve motor bu dosyayı paylaşır.

export type ProviderId = 'openai' | 'anthropic' | 'mock';
export type Mode = 'all' | 'auto';
export type ProviderKeys = Partial<Record<ProviderId, string>>;

export interface AgentConfig {
  id?: string;
  name: string;
  provider: ProviderId;
  model: string;
  prompt: string;
  tools: string[];
}

export interface RunConfig {
  mode: Mode;
  question: string;
  orchestrator: AgentConfig;
  agents: AgentConfig[];
  scenarioId?: string;
  /** Kontrol kapısı: verilirse nihai cevap kullanıcıya gitmeden bu agent tarafından araçla doğrulanır. */
  verifier?: AgentConfig;
  /** "Orchestrator seçsin" modunda: orchestrator her turda en fazla bir agent'a delege eder, cevabı bekler. */
  sequential?: boolean;
  /** Orchestrator'ın sistem talimatına otomatik eklenen kılavuzlar. Boşsa varsayılan (DEFAULT_GUIDES) kullanılır. */
  guides?: Partial<Record<GuideKey, string>>;
}

/** delegate: "Orchestrator seçsin"; sequential: sıralı delegasyon eki; broadcast: "Hepsine sor" (tek prompt, herkese). */
export type GuideKey = 'delegate' | 'sequential' | 'broadcast';

/** Kontrolcünün yapılandırılmış hükmü. pass=null: hüküm verilemedi. */
export interface Verdict {
  pass: boolean | null;
  reason: string;
  expected?: string;
  found?: string;
  /** Hükümden önce yapılan araç çağrısı sayısı (kanıt) */
  evidence: number;
}

export interface ModelInfo {
  id: string;
  provider: ProviderId;
  label: string;
  /** Kısa açıklama: "Ekonomik", "Akıl yürütme" ... */
  tier: string;
  reasoning: boolean;
  /** Çağrı başına completion token bütçesi */
  budget: number;
  /** $ / 1M token (tahmini) */
  price?: { input: number; output: number };
  recommended?: boolean;
}

export interface JsonSchema {
  type: 'object';
  properties: Record<string, unknown>;
  required: string[];
  additionalProperties: false;
  [key: string]: unknown;
}

export interface ToolSpec {
  name: string;
  description: string;
  parameters: JsonSchema;
}

export interface ToolCall {
  id: string;
  name: string;
  /** Ham JSON metni; motor ayrıştırır ve doğrular. */
  arguments: string;
}

export type Finish = 'stop' | 'tool_calls' | 'length' | 'filter' | 'refusal' | 'unknown';

export interface Usage {
  input: number | null;
  output: number | null;
  reasoning: number | null;
  total: number;
}

export interface Turn {
  text: string;
  toolCalls: ToolCall[];
  finish: Finish;
  refusal?: string;
  usage: Usage;
}

export interface ToolResultInput {
  id: string;
  content: string;
  isError?: boolean;
}

/** Bir agent'ın tek provider'daki konuşması. Mesaj geçmişini provider'ın kendi formatında tutar. */
export interface Conversation {
  next(opts: { tools: ToolSpec[]; maxTokens: number; signal?: AbortSignal; /** 'required': model bu turda bir araç çağırmak zorunda */ toolChoice?: 'auto' | 'required' | 'none'; /** false: aynı turda birden çok araç çağrısı kapalı */ parallelToolCalls?: boolean }): Promise<Turn>;
  addToolResults(results: ToolResultInput[]): void;
}

export interface Source {
  url: string;
  title: string;
}

export interface WebSearchResult {
  text: string;
  sources: Source[];
  tokens: number;
  provider: string;
  helperModel: string;
}

export interface PythonExecution {
  code: string;
  status: string;
  output: string;
}

export interface PythonResult {
  requestedCode: string;
  executions: PythonExecution[];
  text: string;
  tokens: number;
  provider: string;
  helperModel: string;
}

export interface ProviderAdapter {
  id: ProviderId;
  label: string;
  verify(key: string, signal?: AbortSignal): Promise<void>;
  listModels(key: string, signal?: AbortSignal): Promise<ModelInfo[]>;
  /** Liste alınamazsa gösterilecek küratörlü modeller */
  fallbackModels?(): ModelInfo[];
  /** Bilinmeyen modeller dahil, bir model için metadata */
  describe(model: string): ModelInfo;
  conversation(key: string, model: string, system: string, prompt: string): Conversation;
  webSearch?(key: string, query: string, signal?: AbortSignal): Promise<WebSearchResult>;
  runPython?(key: string, code: string, signal?: AbortSignal): Promise<PythonResult>;
}

type Base = { v: 2; runId: string; t: number; agent?: string; provider?: ProviderId; model?: string };

export type RunEvent = Base &
  (
    | { type: 'start'; config: RunConfig }
    | { type: 'prompt'; system: string; prompt: string; tools: string[]; budget: number }
    | { type: 'agent_status'; status: 'idle' | 'thinking' | 'tool' | 'done' | 'error' }
    | {
        type: 'usage';
        budget: number;
        input: number | null;
        output: number | null;
        reasoning: number | null;
        finish: Finish;
        cost: number | null;
      }
    | { type: 'tool'; tool: string; input: string; executor?: ProviderId }
    | { type: 'result'; tool: string; result: unknown; executor?: ProviderId }
    | { type: 'warning'; text: string; partial?: string; finish?: Finish; budget?: number }
    | { type: 'answer'; text: string; finish: Finish }
    | ({ type: 'verdict' } & Verdict)
    | { type: 'done'; text: string; warnings: number; tokens: number; cost: number; seconds: number; verdict?: Verdict }
    | { type: 'error'; text: string }
  );

export type RunEventType = RunEvent['type'];
/** Dağıtıcı yardımcı: tip güvenli olay oluşturmak için */
export type EventInput = RunEvent extends infer E ? (E extends RunEvent ? Omit<E, 'v' | 'runId' | 't'> : never) : never;
