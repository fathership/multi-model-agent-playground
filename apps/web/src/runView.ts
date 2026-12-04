import type { AgentConfig, RunConfig, RunEvent, Verdict } from '@sandbox/core/shared';
import type { RunRecord } from './history';

export type AgentStatus = 'idle' | 'thinking' | 'tool' | 'done' | 'error';

export interface RunView {
  stage: number; // 0 hazırlık · 1 agent'lar · 2 sentez · 3 bitti
  failed: boolean;
  status: Record<string, AgentStatus>;
  answers: Array<{ agent: string; text: string; provider?: string; model?: string }>;
  tokens: number;
  cost: number;
  calls: number;
  warnings: number;
  seconds: number;
  final?: string;
  /** Kontrol kapısı: 'checking' sürerken, sonra hüküm */
  verdict?: Verdict | 'checking';
  error?: string;
  start?: number;
}

export function view(run: RunRecord | null, now = Date.now()): RunView {
  const ev: RunEvent[] = run?.events ?? [];
  const orch = run?.config.orchestrator.name ?? 'Orchestrator';
  const status: Record<string, AgentStatus> = {};
  const answers: RunView['answers'] = [];
  let tokens = 0;
  let cost = 0;
  let calls = 0;
  let warnings = 0;
  let stage = 0;
  let final: string | undefined;
  let verdict: RunView['verdict'];
  const verifier = run?.config.verifier?.name;
  let error: string | undefined;
  let seconds: number | undefined;
  const start = ev.find((e) => e.type === 'start')?.t;
  const mode = run?.config.mode;

  for (const e of ev) {
    switch (e.type) {
      case 'start':
        stage = 1;
        break;
      case 'agent_status':
        if (e.agent) status[e.agent] = e.status;
        break;
      case 'prompt':
        if (mode === 'all' && e.agent === orch) stage = 2;
        if (verifier && e.agent === verifier) verdict = 'checking';
        break;
      case 'result':
        if (mode === 'auto' && e.agent === orch && e.tool.startsWith('delegate_')) stage = 2;
        break;
      case 'usage':
        calls++;
        tokens += (e.input ?? 0) + (e.output ?? 0);
        cost += e.cost ?? 0;
        break;
      case 'warning':
        warnings++;
        break;
      case 'verdict': {
        const { type: _t, v: _v, runId: _r, t: _time, agent: _a, provider: _p, model: _m, ...rest } = e;
        verdict = rest;
        break;
      }
      case 'answer':
        if (e.agent !== orch && e.agent !== verifier) answers.push({ agent: e.agent!, text: e.text, provider: e.provider, model: e.model });
        break;
      case 'done':
        stage = 3;
        final = e.text;
        tokens = e.tokens;
        cost = e.cost;
        warnings = e.warnings;
        seconds = e.seconds;
        break;
      case 'error':
        error = e.text;
        break;
    }
  }
  return {
    stage,
    failed: !!error,
    status,
    answers,
    tokens,
    cost,
    calls,
    warnings,
    seconds: seconds ?? (start ? Math.round(((run?.status === 'running' ? now : (ev.at(-1)?.t ?? now)) - start) / 100) / 10 : 0),
    final,
    verdict,
    error,
    start,
  };
}

/** Çalıştırmadaki ekip, güncel taslakla aynı mı? (ad, model, talimat, araçlar) Değilse Ekip paneli çalıştırmanın kendi ekibini gösterir. */
export function sameTeam(cfg: RunConfig, d: { orchestrator: AgentConfig; agents: AgentConfig[] }): boolean {
  const key = (a: AgentConfig) => JSON.stringify([a.name.trim(), a.provider, a.model, a.prompt, [...a.tools].sort()]);
  const team = (o: AgentConfig, as: AgentConfig[]) => [o, ...as].map(key).join('|');
  return team(cfg.orchestrator, cfg.agents) === team(d.orchestrator, d.agents);
}
