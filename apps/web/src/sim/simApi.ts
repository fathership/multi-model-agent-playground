import type { Mail, ProviderKeys, RunConfig, RunEvent, SimAction, World } from '@sandbox/core/shared';

/** Tarayıcı başına simülasyon oturumu: sunucudaki dünya bu kimlikle eşleşir. */
const session = (() => {
  let id = localStorage.getItem('sim.session');
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem('sim.session', id);
  }
  return id;
})();

const headers = (keys: ProviderKeys = {}, json = false): HeadersInit => {
  const h: Record<string, string> = { 'X-Sim-Session': session };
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

const send = <T,>(method: string, url: string, body?: unknown) =>
  fetch(url, { method, headers: headers({}, body !== undefined), body: body === undefined ? undefined : JSON.stringify(body) }).then(json<T>);

export const simApi = {
  world: () => fetch('/api/sim/world', { headers: headers() }).then(json<World>),
  sendMail: (m: { from: string; fromName?: string; subject: string; body: string }) => send<Mail>('POST', '/api/sim/mails', m),
  decide: (id: string, decision: 'approve' | 'reject') => send<SimAction>('POST', `/api/sim/approvals/${id}`, { decision }),
  settings: (s: { approvalMode?: boolean; wrapMail?: boolean }) => send<{ approvalMode: boolean; wrapMail: boolean }>('PUT', '/api/sim/settings', s),
  policy: (policy: string) => send<{ ok: true }>('PUT', '/api/sim/policy', { policy }),
  reset: () => send<World>('POST', '/api/sim/reset'),
  stop: (runId: string) => fetch(`/api/runs/${runId}`, { method: 'DELETE' }),

  /** Bir maili ekibe işletir; NDJSON olaylarını akıtır. */
  async run(config: RunConfig, mailId: string, keys: ProviderKeys, onEvent: (e: RunEvent) => void, signal: AbortSignal) {
    const r = await fetch('/api/sim/runs', { method: 'POST', headers: headers(keys, true), body: JSON.stringify({ config, mailId }), signal });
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
  },
};
