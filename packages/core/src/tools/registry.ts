import type { AgentConfig, JsonSchema, ProviderAdapter, ProviderId, ProviderKeys, ToolSpec } from '../types';

export type ProviderMap = Partial<Record<ProviderId, ProviderAdapter>>;

export interface ToolContext {
  agent: AgentConfig;
  keys: ProviderKeys;
  providers: ProviderMap;
  signal?: AbortSignal;
  /** Ücretli dış çağrılar çalıştırma çağrı sınırına sayılır */
  countCall(): void;
  addTokens(n: number): void;
  fixtures: Record<string, unknown>;
}

export interface ToolOutcome {
  result: unknown;
  executor?: ProviderId;
}

export interface ToolDefinition {
  spec: ToolSpec;
  /** UI etiketi */
  label: string;
  kind: 'local' | 'provider' | 'scenario';
  /** Provider tarafından yürütülen araçlar için gereken yetenek */
  capability?: 'webSearch' | 'runPython';
  /** Yan etkili araçlar: onay alınmadan çalıştırılmaz */
  requiresApproval?: boolean;
  execute(args: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutcome>;
}

export const schema = (properties: Record<string, unknown>, required: string[]): JsonSchema => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
});

/**
 * Bir yetenek için yürütücü provider seçer: önce agent'ın kendi provider'ı,
 * yoksa anahtarı bağlı olan ve aracı destekleyen başka bir provider.
 */
export function pickExecutor(
  capability: 'webSearch' | 'runPython',
  ctx: Pick<ToolContext, 'agent' | 'keys' | 'providers'>,
): ProviderAdapter | undefined {
  const ok = (p?: ProviderAdapter) => !!p && typeof p[capability] === 'function' && !!ctx.keys[p.id];
  const own = ctx.providers[ctx.agent.provider];
  if (ok(own)) return own;
  return Object.values(ctx.providers).find((p) => p && p.id !== 'mock' && ok(p)) ?? (ok(ctx.providers.mock) ? ctx.providers.mock : undefined);
}

/** Bir agent için, provider desteğine göre araç uygunluğu (UI'da devre dışı göstermek için). */
export function toolAvailability(
  tool: ToolDefinition,
  ctx: Pick<ToolContext, 'agent' | 'keys' | 'providers'>,
): { available: boolean; executor?: ProviderId } {
  if (!tool.capability) return { available: true };
  const ex = pickExecutor(tool.capability, ctx);
  return { available: !!ex, executor: ex?.id };
}
