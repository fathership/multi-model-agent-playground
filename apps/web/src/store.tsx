import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { customGuides, type Guides } from './components/GuideEditor';
import type { AgentConfig, Mode, ModelInfo, ProviderId, ProviderKeys, RunConfig, RunEvent, ScenarioSummary } from '@sandbox/core/shared';
import { api, loadKeys, saveKeys, type ProvidersResponse } from './api';
import { history, type RunRecord } from './history';

export type Route = 'run' | 'teams' | 'scenarios' | 'history' | 'connections' | 'settings';
export type ThemePref = 'system' | 'light' | 'dark';
export type DraftAgent = AgentConfig & { id: string };

export interface Draft {
  mode: Mode;
  question: string;
  scenarioId: string;
  orchestrator: DraftAgent;
  agents: DraftAgent[];
  /** Kontrol kapısı açıksa kontrolcü agent; kapalıysa null/undefined. */
  verifier?: DraftAgent | null;
  /** "Orchestrator seçsin" modunda sıralı delegasyon */
  sequential?: boolean;
  /** Orchestrator'ın sistem talimatına eklenen kılavuzlar (düzenlenmişse) */
  guides?: Guides;
}

export interface Features {
  /** Kontrol kapısı (kontrolcü agent) */
  gate: boolean;
}

export interface Team {
  id: string;
  name: string;
  savedAt: number;
  draft: Omit<Draft, 'question'>;
}

const uid = () => crypto.randomUUID().slice(0, 8);
const AGENT_PROMPT = 'Verilen görevi bağımsız çöz. Emin olmadığın bilgileri belirt. Türkçe cevapla.';
const ORCH_PROMPT =
  'Agent yanıtlarını karşılaştır; çelişkileri ve araçla doğrulanmış verileri dikkate al. Kullanıcıya Türkçe, kısa ve doğrudan tek bir nihai cevap ver. Agent’ları tek tek listeleme, yanıtlarını aktarma.';

export const VERIFIER_PROMPT =
  'Sana bir soru ve ona verilen nihai cevap gelir. Cevabı kendi araçlarınla bağımsız olarak doğrula ve hükmünü bildir. Türkçe yaz.';

const defaultDraft = (): Draft => ({
  mode: 'all',
  question: '847293 × 72641 kaçtır? Nasıl doğruladığını belirt.',
  scenarioId: 'free',
  orchestrator: { id: 'orch', name: 'Orchestrator', provider: 'mock', model: 'demo-fast', prompt: ORCH_PROMPT, tools: [] },
  agents: [{ id: uid(), name: 'Agent 1', provider: 'mock', model: 'demo-fast', prompt: AGENT_PROMPT, tools: [] }],
});

const read = <T,>(k: string, d: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : d;
  } catch {
    return d;
  }
};

export const PROVIDER_ORDER: ProviderId[] = ['anthropic', 'openai', 'mock'];
/** Provider başına ucuz varsayılan model */
export const CHEAP_DEFAULT: Partial<Record<ProviderId, string>> = { openai: 'gpt-4.1-mini', anthropic: 'claude-haiku-5-5', mock: 'demo-fast' };

function useStoreValue() {
  const [route, setRouteState] = useState<Route>(() => (location.hash.slice(2) as Route) || 'run');
  // Varsayılan açık tema. Tercih yalnızca kullanıcı değiştirince kaydedilir (eski otomatik kayıtlı 'sbx.theme' yok sayılır).
  const [themePref, setThemePrefState] = useState<ThemePref>(() => (localStorage.getItem('sbx.themePref') as ThemePref) || 'light');
  const setThemePref = useCallback((v: ThemePref) => {
    localStorage.setItem('sbx.themePref', v);
    setThemePrefState(v);
  }, []);
  const [keys, setKeysState] = useState<ProviderKeys>(loadKeys);
  const [providers, setProviders] = useState<ProvidersResponse | null>(null);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [modelErrors, setModelErrors] = useState<Record<string, string>>({});
  const [scenarios, setScenarios] = useState<ScenarioSummary[]>([]);
  const [draft, setDraft] = useState<Draft>(() => read('sbx.draft', defaultDraft()));
  const [teams, setTeams] = useState<Team[]>(() => read('sbx.teams', []));
  // Admin menüsünden açılıp kapanan özellikler (varsayılan: kapalı)
  const [features, setFeatures] = useState<Features>(() => ({ gate: false, ...read<Partial<Features>>('sbx.features', {}) }));
  const setFeature = useCallback((k: keyof Features, v: boolean) => setFeatures((f) => ({ ...f, [k]: v })), []);
  const [current, setCurrent] = useState<RunRecord | null>(null);
  const [runs, setRuns] = useState<RunRecord[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; tone?: 'ok' | 'bad' } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const running = current?.status === 'running';

  // Rota (hash)
  const setRoute = useCallback((r: Route) => {
    location.hash = '/' + r;
    setRouteState(r);
  }, []);
  useEffect(() => {
    const on = () => setRouteState((location.hash.slice(2) as Route) || 'run');
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);

  // Tema
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const apply = () =>
      (document.documentElement.dataset.theme = themePref === 'dark' || (themePref === 'system' && mq.matches) ? 'dark' : 'light');
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [themePref]);

  useEffect(() => localStorage.setItem('sbx.draft', JSON.stringify(draft)), [draft]);
  useEffect(() => localStorage.setItem('sbx.teams', JSON.stringify(teams)), [teams]);
  useEffect(() => localStorage.setItem('sbx.features', JSON.stringify(features)), [features]);

  const notify = useCallback((text: string, tone?: 'ok' | 'bad') => {
    setToast({ text, tone });
    setTimeout(() => setToast((t) => (t?.text === text ? null : t)), 3200);
  }, []);

  // Provider + model listesi (anahtarlar değişince yenilenir)
  const refresh = useCallback(async (k: ProviderKeys) => {
    try {
      const [p, m] = await Promise.all([api.providers(k), api.models(k)]);
      setProviders(p);
      setModels(m.models);
      setModelErrors(m.errors);
    } catch (e) {
      notify((e as Error).message, 'bad');
    }
  }, [notify]);
  useEffect(() => {
    refresh(keys);
  }, [keys, refresh]);
  useEffect(() => {
    api.scenarios().then((d) => setScenarios(d.scenarios)).catch(() => {});
    history.list().then(setRuns).catch(() => {});
  }, []);

  // Anahtar eklemek mevcut agent'ların modelini DEĞİŞTİRMEZ; model yalnızca kullanıcı değiştirince değişir.
  const setKeys = useCallback((k: ProviderKeys) => {
    saveKeys(k);
    setKeysState(k);
  }, []);

  const connected = useMemo(
    () => PROVIDER_ORDER.filter((id) => providers?.providers.find((p) => p.id === id)?.connected),
    [providers],
  );
  const modelsOf = useCallback((p: ProviderId) => models.filter((m) => m.provider === p), [models]);
  // Varsayılan model ucuz olandır: GPT'de GPT-4.1 mini, Claude'da Haiku 5.5.
  const defaultModel = useCallback(
    (p: ProviderId) => {
      const list = modelsOf(p);
      return (list.find((m) => m.id === CHEAP_DEFAULT[p]) ?? list.find((m) => m.recommended) ?? list[0])?.id;
    },
    [modelsOf],
  );
  // Yeni agent'lar ve kapalı modelden taşınanlar için tercih: GPT bağlıysa GPT, sonra Claude, sonra Demo.
  const preferred: ProviderId = (['openai', 'anthropic', 'mock'] as const).find((p) => connected.includes(p)) ?? 'mock';
  const modelInfo = useCallback(
    (id: string) => models.find((m) => m.id === id),
    [models],
  );

  // Yalnızca bağlantısı KALKAN provider'daki agent'lar ilk bağlı provider'a taşınır (çalıştırılamazlar).
  useEffect(() => {
    if (!providers || !models.length) return;
    const fix = (a: DraftAgent): DraftAgent =>
    {
      if (!connected.includes(a.provider)) return { ...a, provider: preferred, model: defaultModel(preferred) ?? a.model };
      const known = models.find((m) => m.id === a.model);
      if (known && known.provider !== a.provider) return { ...a, model: defaultModel(a.provider) ?? a.model };
      // Model bu kurulumda kapalı (listede yok): aynı provider'ın varsayılan modeline geçer.
      if (!known && modelsOf(a.provider).length) return { ...a, provider: preferred, model: defaultModel(preferred) ?? a.model };
      return a;
    };
    setDraft((d) => {
      const next = { ...d, orchestrator: fix(d.orchestrator), agents: d.agents.map(fix), verifier: d.verifier ? fix(d.verifier) : d.verifier };
      return JSON.stringify(next) === JSON.stringify(d) ? d : next;
    });
  }, [providers, models, connected, preferred, defaultModel, modelsOf]);

  /** Yeni agent: verilen provider/model yoksa ekibin mevcut modelini (orchestrator) alır; bağlantı eklemek ekibi değiştirmez. */
  const team = draft.orchestrator;
  const newAgent = useCallback(
    (n: number, base?: Partial<AgentConfig>): DraftAgent => {
      const src = base?.provider && connected.includes(base.provider) ? base : connected.includes(team.provider) ? team : { provider: preferred, model: undefined };
      const provider = src.provider!;
      return {
        id: uid(),
        name: base?.name ?? `Agent ${n}`,
        provider,
        model: src.model || defaultModel(provider) || 'demo-fast',
        prompt: base?.prompt ?? AGENT_PROMPT,
        tools: base?.tools ?? [],
      };
    },
    [connected, preferred, defaultModel, team.provider, team.model],
  );

  const applyScenario = useCallback(
    (s: ScenarioSummary) => {
      const d = s.defaults;
      const orch = newAgent(0, d.orchestrator);
      setDraft((prev) => ({
        mode: d.mode,
        question: d.question,
        scenarioId: s.id,
        orchestrator: { ...orch, id: 'orch' },
        agents: d.agents.map((a, i) => newAgent(i + 1, a)),
        verifier: prev.verifier,
        sequential: prev.sequential,
        guides: prev.guides,
      }));
      setCurrent(null);
      setRoute('run');
    },
    [newAgent, setRoute],
  );

  /** Kontrol kapısını aç/kapat. Açılınca hesap makineli bir kontrolcü oluşturur. */
  const setGate = useCallback(
    (on: boolean) =>
      setDraft((d) => ({
        ...d,
        verifier: on ? { ...newAgent(0, { name: 'Kontrolcü', prompt: VERIFIER_PROMPT, tools: ['calculator'] }), id: 'verifier' } : null,
      })),
    [newAgent],
  );

  const startRun = useCallback(async () => {
    if (running) return;
    if (!draft.question.trim()) return notify('Önce bir görev yaz.', 'bad');
    const strip = ({ id: _id, ...a }: DraftAgent): AgentConfig => a;
    // İzler agent adıyla eşleşir: aynı adı taşıyan iki agent karışmasın diye adları benzersiz yap.
    const verifier = features.gate ? draft.verifier : null;
    const seen = new Set<string>([draft.orchestrator.name.trim(), ...(verifier ? [verifier.name.trim()] : [])]);
    const agents = draft.agents.map((a) => {
      const base = a.name.trim() || 'Agent';
      let name = base;
      for (let k = 2; seen.has(name); k++) name = `${base} (${k})`;
      seen.add(name);
      return name === a.name ? a : { ...a, name };
    });
    if (agents.some((a, i) => a !== draft.agents[i])) {
      setDraft((d) => ({ ...d, agents }));
      notify('Aynı adlı agent’lar vardı; izler karışmasın diye yeniden adlandırıldı.');
    }
    const config: RunConfig = {
      mode: draft.mode,
      question: draft.question,
      scenarioId: draft.scenarioId,
      orchestrator: strip(draft.orchestrator),
      agents: agents.map(strip),
      ...(verifier ? { verifier: strip(verifier) } : {}),
      ...(draft.mode === 'auto' && draft.sequential ? { sequential: true } : {}),
      ...(customGuides(draft.guides) ? { guides: customGuides(draft.guides) } : {}),
    };
    const rec: RunRecord = { id: crypto.randomUUID(), startedAt: Date.now(), question: draft.question, config, events: [], status: 'running' };
    setCurrent(rec);
    const ac = new AbortController();
    abortRef.current = ac;
    const events: RunEvent[] = [];
    let flush = 0;
    const push = (e: RunEvent) => {
      events.push(e);
      cancelAnimationFrame(flush);
      flush = requestAnimationFrame(() => setCurrent((c) => (c && c.id === rec.id ? { ...c, events: [...events] } : c)));
    };
    try {
      await api.run(config, keys, push, ac.signal);
    } catch (e) {
      if (!ac.signal.aborted) push({ v: 2, runId: '', t: Date.now(), type: 'error', text: (e as Error).message });
    }
    cancelAnimationFrame(flush);
    const last = events.at(-1);
    const done = last?.type === 'done' ? last : undefined;
    const final: RunRecord = {
      ...rec,
      events: [...events],
      status: done ? 'done' : ac.signal.aborted || (last?.type === 'error' && last.text === 'Çalıştırma durduruldu.') ? 'stopped' : 'error',
      text: done?.text ?? (last?.type === 'error' ? last.text : undefined),
      tokens: done?.tokens ?? events.reduce((s, e) => s + (e.type === 'usage' ? (e.input ?? 0) + (e.output ?? 0) : 0), 0),
      cost: done?.cost ?? events.reduce((s, e) => s + (e.type === 'usage' ? (e.cost ?? 0) : 0), 0),
      seconds: done?.seconds ?? Math.round((Date.now() - rec.startedAt) / 100) / 10,
      warnings: done?.warnings ?? events.filter((e) => e.type === 'warning').length,
    };
    setCurrent((c) => (c && c.id === rec.id ? final : c));
    abortRef.current = null;
    await history.put(final).catch(() => {});
    history.list().then(setRuns).catch(() => {});
  }, [running, draft, keys, notify, features.gate]);

  // Durdur: sunucuya iptal gönder (ücretli çağrılar kesilir), cevap gelmezse bağlantıyı da kapat.
  const [stopping, setStopping] = useState(false);
  useEffect(() => {
    if (!running) setStopping(false);
  }, [running]);
  const stopRun = useCallback(() => {
    if (!running) return;
    setStopping(true);
    const runId = current?.events.find((e) => e.type === 'start')?.runId;
    if (runId) api.stop(runId).catch(() => {});
    setTimeout(() => abortRef.current?.abort(), runId ? 1500 : 0);
  }, [current, running]);

  return {
    route, setRoute, themePref, setThemePref,
    keys, setKeys, providers, models, modelErrors, connected, modelsOf, defaultModel, modelInfo, preferred, refresh: () => refresh(keys),
    scenarios, applyScenario,
    draft, setDraft, newAgent, setGate, features, setFeature,
    teams, setTeams,
    current, setCurrent, running, startRun, stopRun, stopping,
    runs, setRuns,
    editing, setEditing,
    toast, notify,
  };
}

export type Store = ReturnType<typeof useStoreValue>;
const Ctx = createContext<Store | null>(null);
export const StoreProvider = ({ children }: { children: ReactNode }) => <Ctx.Provider value={useStoreValue()}>{children}</Ctx.Provider>;
export const useStore = () => useContext(Ctx)!;
