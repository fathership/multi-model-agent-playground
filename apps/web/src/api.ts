import type { ModelInfo, ProviderId, ProviderKeys, RunConfig, RunEvent, ScenarioSummary } from '@sandbox/core/shared';

export interface ProviderStatus {
  id: ProviderId;
  label: string;
  connected: boolean;
  source: 'user' | 'host' | 'demo' | null;
  capabilities: { webSearch: boolean; python: boolean };
}

export interface ToolInfo {
  name: string;
  label: string;
  kind: string;
  capability: 'webSearch' | 'runPython' | null;
}

export interface ProvidersResponse {
  providers: ProviderStatus[];
  host: { openai: boolean; anthropic: boolean; expiresAt: number | null; usage: { tokensToday: number; dailyTokens: number; runsPerHour: number } };
  tools: ToolInfo[];
}

const KEY_STORE = 'sbx.keys';
export const loadKeys = (): ProviderKeys => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY_STORE) || '{}');
  } catch {
    return {};
  }
};
export const saveKeys = (k: ProviderKeys) => sessionStorage.setItem(KEY_STORE, JSON.stringify(k));

const headers = (keys: ProviderKeys, json = false): HeadersInit => {
  const h: Record<string, string> = {};
  const clean = Object.fromEntries(Object.entries(keys).filter(([, v]) => v));
  if (Object.keys(clean).length) h['X-Provider-Keys'] = btoa(JSON.stringify(clean));
  if (json) h['Content-Type'] = 'application/json';
  return h;
};

async function json<T>(r: Response): Promise<T> {
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((d as { error?: string }).error || `İstek başarısız (${r.status})`);
  return d as T;
}

export const api = {
  providers: (keys: ProviderKeys) => fetch('/api/providers', { headers: headers(keys) }).then(json<ProvidersResponse>),
  models: (keys: ProviderKeys) =>
    fetch('/api/models', { headers: headers(keys) }).then(json<{ models: ModelInfo[]; errors: Record<string, string> }>),
  scenarios: () => fetch('/api/scenarios').then(json<{ scenarios: ScenarioSummary[] }>),
  verify: (id: ProviderId, key: string) =>
    fetch(`/api/providers/${id}/verify`, { method: 'POST', headers: headers({}, true), body: JSON.stringify({ key }) }).then(json<{ ok: true }>),
  stop: (runId: string) => fetch(`/api/runs/${runId}`, { method: 'DELETE' }),

  /** NDJSON akışını okur; her olay için onEvent çağrılır. */
  async run(config: RunConfig, keys: ProviderKeys, onEvent: (e: RunEvent) => void, signal: AbortSignal) {
    const r = await fetch('/api/runs', { method: 'POST', headers: headers(keys, true), body: JSON.stringify(config), signal });
    if (!r.ok || !r.body) await json(r);
    const reader = r.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop()!;
      for (const l of lines) if (l.trim()) onEvent(JSON.parse(l));
    }
    if (buffer.trim()) onEvent(JSON.parse(buffer));
    return r.headers.get('x-run-id');
  },
};
