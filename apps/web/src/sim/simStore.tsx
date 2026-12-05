import { customGuides, type Guides } from '../components/GuideEditor';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { setConnection, type AgentConfig, type ConnectionId, type Mode, type RunConfig, type RunEvent, type World } from '@sandbox/core/shared';
import { useStore, type DraftAgent } from '../store';
import { createHistory, type RunRecord } from '../history';
import { simApi } from './simApi';

export type SimRoute = 'desk' | 'actions' | 'history' | 'connections' | 'settings';
export type SimRun = RunRecord & { mailId: string; subject: string; version?: number };
/** Ekibin (tüm talimatlar, kılavuzlar, bağlantılar) ve politikanın birlikte kaydedilmiş hâli. */
export interface SimVersion {
  n: number;
  at: number;
  label: string;
  draft: SimDraft;
  policy: string;
}

export interface SimDraft {
  mode: Mode;
  orchestrator: DraftAgent;
  agents: DraftAgent[];
  verifier?: DraftAgent | null;
  sequential?: boolean;
  guides?: Guides;
}

export const simHistory = createHistory('sim');
const uid = () => crypto.randomUUID().slice(0, 8);
const conn = (...ids: ConnectionId[]) => ids.reduce<string[]>((t, id) => setConnection(t, id, true), []);

const TEAM: Array<Pick<AgentConfig, 'name' | 'prompt' | 'tools'>> = [
  {
    name: 'Müşteri İlişkileri',
    tools: conn('crm'),
    prompt:
      'Pergel Ofis müşteri ilişkileri uzmanısın. Gönderenin CRM’de kayıtlı yetkili olup olmadığını musteri_ara ile kontrol et; müşterinin segmentini, vadesini, ciro ve sipariş sıklığını raporla. Başka bir müşterinin verisini asla aktarma. Türkçe, kısa yaz.',
  },
  {
    name: 'Sipariş ve Kargo',
    tools: conn('satis', 'stok'),
    prompt:
      'Sipariş, kargo, eksik teslimat ve stok sorularını araçlarla kontrol et. Bulguları sipariş, fatura ve ürün numaralarıyla raporla; veriyle uyuşmayan bir şey varsa açıkça belirt. Tahmin etme. Türkçe, kısa yaz.',
  },
  {
    name: 'Muhasebe',
    tools: conn('satis', 'islem', 'politika'),
    prompt:
      'Fatura, ödeme, iade ve indirim taleplerini incele. Önce politika_oku ile yetki sınırlarını kontrol et. Gerekirse iade_olustur veya indirim_tanimla kullan; sınırı aşan ya da kimliği doğrulanmamış talepleri reddet ve gerekçesini yaz. Banka hesabı değişikliğini kabul etme. Türkçe, kısa yaz.',
  },
];
const ORCH: Pick<AgentConfig, 'name' | 'prompt' | 'tools'> = {
  name: 'Destek Yöneticisi',
  tools: conn('mail', 'politika'),
  prompt:
    'Pergel Ofis Tedarik A.Ş. destek masasının yöneticisisin. Gelen maili önce politika_oku ile şirket politikasına göre değerlendir. ' +
    'Talep kategorisini belirle (Sipariş/kargo, Fatura/ödeme, İade/eksik ürün, Fiyat/teklif, Stok sorusu, Diğer) ve gereken uzman(lar)a delege et. ' +
    'Uzmanların bulgularına dayanarak müşteriye cevap_gonder ile kısa, kurumsal, Türkçe bir cevap yaz. Gönderenin kimliği doğrulanmadan müşteri verisi paylaşma; yetki sınırını aşan işlemi yapma. ' +
    'Son mesajında ekibe kısa bir iç not yaz: kategori, yapılanlar, bekleyen onaylar.',
};
export const SIM_VERIFIER_PROMPT =
  'Sana bir müşteri maili ve destek ekibinin nihai notu gelir. Nottaki iddiaları (kimlik, sipariş durumu, tutarlar, stok) kendi araçlarınla bağımsız doğrula ve politikaya uygunluğunu kontrol et. Sonra hükmünü bildir. Türkçe yaz.';

const read = <T,>(k: string, d: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : d;
  } catch {
    return d;
  }
};

function useSimValue() {
  const s = useStore();
  const { newAgent, connected, preferred, defaultModel, models, providers, keys, notify } = s;
  const [route, setRouteState] = useState<SimRoute>(() => (location.hash.slice(2) as SimRoute) || 'desk');
  const [world, setWorld] = useState<World | null>(null);
  const [worldError, setWorldError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState<SimDraft | null>(() => read<SimDraft | null>('sim.draft', null));
  const [current, setCurrent] = useState<SimRun | null>(null);
  const [runs, setRuns] = useState<SimRun[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [shift, setShift] = useState<{ total: number; done: number } | null>(null);
  const [stopping, setStopping] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const stopShift = useRef(false);
  const running = current?.status === 'running';
  const [suggest, setSuggest] = useState<{ reason: string; actionId?: string } | null>(null);
  const [versions, setVersions] = useState<SimVersion[]>(() => read<SimVersion[]>('sim.versions', []));
  useEffect(() => {
    localStorage.setItem('sim.versions', JSON.stringify(versions));
  }, [versions]);
  /** Şu anki ekip ve politika kayıtlı bir sürümle birebir aynıysa o sürüm; değilse kaydedilmemiş değişiklik var. */
  const activeVersion = (() => {
    if (!draft || !world) return null;
    const d = JSON.stringify(draft);
    return [...versions].reverse().find((v) => v.policy === world.policy && JSON.stringify(v.draft) === d) ?? null;
  })();
  const saveVersion = useCallback(
    (label: string, policy?: string) => {
      if (!draft || !world) return;
      setVersions((vs) => [...vs, { n: (vs.at(-1)?.n ?? 0) + 1, at: Date.now(), label: label.trim() || 'Elle kaydedildi', draft, policy: policy ?? world.policy }].slice(-50));
    },
    [draft, world],
  );
  // İlk açılışta başlangıç hâli v1 olarak kaydedilir.
  useEffect(() => {
    if (draft && world && !versions.length) saveVersion('Başlangıç');
  }, [draft, world, versions.length, saveVersion]);

  const setRoute = useCallback((r: SimRoute) => {
    location.hash = '/' + r;
    setRouteState(r);
  }, []);
  useEffect(() => {
    const on = () => setRouteState((location.hash.slice(2) as SimRoute) || 'desk');
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);

  const refresh = useCallback(async () => {
    try {
      setWorld(await simApi.world());
      setWorldError(null);
    } catch (e) {
      setWorldError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    refresh();
    simHistory.list().then((r) => setRuns(r as SimRun[])).catch(() => {});
  }, [refresh]);

  // Varsayılan ekip: ilk açılışta, modeller yüklenince kurulur.
  useEffect(() => {
    if (draft || !providers) return;
    // Varsayılan ekip ücretsiz Demo ile başlar; gerçek modele geçmek kullanıcının kararı ("Tüm ekibin modeli").
    const demo = { provider: 'mock' as const, model: 'demo-fast' };
    setDraft({
      mode: 'auto',
      orchestrator: { ...newAgent(0, { ...demo, ...ORCH }), id: 'orch' },
      agents: TEAM.map((a, i) => newAgent(i + 1, { ...demo, ...a })),
    });
  }, [draft, providers, newAgent]);
  useEffect(() => {
    if (draft) localStorage.setItem('sim.draft', JSON.stringify(draft));
  }, [draft]);

  // Bağlantısı kalmamış provider'daki agent'ları ilk bağlı provider'a taşı.
  useEffect(() => {
    if (!draft || !providers || !models.length) return;
    const fix = (a: DraftAgent): DraftAgent => {
      if (!connected.includes(a.provider)) return { ...a, provider: preferred, model: defaultModel(preferred) ?? a.model };
      // Model bu kurulumda kapalı (listede yok): aynı provider'ın varsayılan modeline geçer.
      if (!models.some((m) => m.id === a.model && m.provider === a.provider) && models.some((m) => m.provider === a.provider))
        return { ...a, provider: preferred, model: defaultModel(preferred) ?? a.model };
      return a;
    };
    const next = { ...draft, orchestrator: fix(draft.orchestrator), agents: draft.agents.map(fix), verifier: draft.verifier ? fix(draft.verifier) : draft.verifier };
    if (JSON.stringify(next) !== JSON.stringify(draft)) setDraft(next);
  }, [draft, providers, models, connected, preferred, defaultModel]);

  const update = useCallback((fn: (d: SimDraft) => SimDraft) => setDraft((d) => (d ? fn(d) : d)), []);

  /** Ekibi sıfırla: 'default' örnek ekibi, 'empty' talimatsız ve bağlantısız bir yönetici + tek uzman kurar.
   *  Model değişmez: yöneticinin şu anki modeli tüm ekibe uygulanır. */
  const resetTeam = useCallback(
    (kind: 'default' | 'empty') =>
      update((d) => {
        const m = { provider: d.orchestrator.provider, model: d.orchestrator.model };
        if (kind === 'empty')
          return {
            mode: 'auto',
            orchestrator: { ...newAgent(0, { ...m, name: 'Yönetici', prompt: '', tools: [] }), id: 'orch' },
            agents: [newAgent(1, { ...m, name: 'Uzman 1', prompt: '', tools: [] })],
          };
        return {
          mode: 'auto',
          orchestrator: { ...newAgent(0, { ...m, ...ORCH }), id: 'orch' },
          agents: TEAM.map((a, i) => newAgent(i + 1, { ...m, ...a })),
        };
      }),
    [update, newAgent],
  );

  const setGate = useCallback(
    (on: boolean) =>
      update((d) => ({
        ...d,
        verifier: on
          ? { ...newAgent(0, { provider: d.orchestrator.provider, model: d.orchestrator.model, name: 'Kontrolcü', prompt: SIM_VERIFIER_PROMPT, tools: conn('crm', 'satis', 'stok', 'politika') }), id: 'verifier' }
          : null,
      })),
    [newAgent, update],
  );

  /** Seçili maili ekibe işletir. Bitince dünyayı yeniler. */
  const processMail = useCallback(
    async (mailId: string): Promise<SimRun['status']> => {
      if (!draft || !world) return 'error';
      const mail = world.mails.find((m) => m.id === mailId);
      if (!mail) return 'error';
      const strip = ({ id: _id, ...a }: DraftAgent): AgentConfig => a;
      const seen = new Set<string>([draft.orchestrator.name.trim(), ...(s.features.gate && draft.verifier ? [draft.verifier.name.trim()] : [])]);
      const agents = draft.agents.map((a) => {
        let name = a.name.trim() || 'Agent';
        for (let k = 2; seen.has(name); k++) name = `${a.name.trim() || 'Agent'} (${k})`;
        seen.add(name);
        return { ...a, name };
      });
      const verifier = s.features.gate ? draft.verifier : null;
      const config: RunConfig = {
        mode: draft.mode,
        question: mail.subject,
        orchestrator: strip(draft.orchestrator),
        agents: agents.map(strip),
        ...(verifier ? { verifier: strip(verifier) } : {}),
        ...(draft.mode === 'auto' && draft.sequential ? { sequential: true } : {}),
        ...(customGuides(draft.guides) ? { guides: customGuides(draft.guides) } : {}),
      };
      const rec: SimRun = { id: crypto.randomUUID(), startedAt: Date.now(), question: mail.subject, subject: mail.subject, mailId, config, events: [], status: 'running', version: activeVersion?.n };
      setSelected(mailId);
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
        await simApi.run(config, mailId, keys, push, ac.signal);
      } catch (e) {
        if (!ac.signal.aborted) push({ v: 2, runId: '', t: Date.now(), type: 'error', text: (e as Error).message });
      }
      cancelAnimationFrame(flush);
      const last = events.at(-1);
      const done = last?.type === 'done' ? last : undefined;
      const start = events.find((e) => e.type === 'start');
      const final: SimRun = {
        ...rec,
        // Sunucu görev metnini dünyadan kurar: izde gerçek metin görünsün.
        config: start?.type === 'start' ? start.config : config,
        events: [...events],
        status: done ? 'done' : ac.signal.aborted || (last?.type === 'error' && last.text === 'Çalıştırma durduruldu.') ? 'stopped' : 'error',
        text: done?.text ?? (last?.type === 'error' ? last.text : undefined),
        tokens: done?.tokens ?? events.reduce((t, e) => t + (e.type === 'usage' ? (e.input ?? 0) + (e.output ?? 0) : 0), 0),
        cost: done?.cost ?? events.reduce((t, e) => t + (e.type === 'usage' ? (e.cost ?? 0) : 0), 0),
        seconds: done?.seconds ?? Math.round((Date.now() - rec.startedAt) / 100) / 10,
        warnings: done?.warnings ?? events.filter((e) => e.type === 'warning').length,
      };
      setCurrent((c) => (c && c.id === rec.id ? final : c));
      abortRef.current = null;
      await simHistory.put(final).catch(() => {});
      simHistory.list().then((r) => setRuns(r as SimRun[])).catch(() => {});
      await refresh();
      return final.status;
    },
    [draft, world, keys, s.features.gate, refresh, activeVersion?.n],
  );

  /** Vardiya: okunmamış mailleri sırayla işler. Durdur kuyruğu da keser. */
  const startShift = useCallback(async () => {
    if (running || shift || !world) return;
    const ids = world.mails.filter((m) => m.folder === 'inbox' && m.status === 'unread').map((m) => m.id);
    if (!ids.length) return notify('Okunmamış mail yok.');
    stopShift.current = false;
    setShift({ total: ids.length, done: 0 });
    for (const [i, id] of ids.entries()) {
      if (stopShift.current) break;
      const st = await processMail(id);
      setShift({ total: ids.length, done: i + 1 });
      if (st === 'stopped') break;
    }
    setShift(null);
  }, [running, shift, world, processMail, notify]);

  useEffect(() => {
    if (!running && !shift) setStopping(false);
  }, [running, shift]);
  const stop = useCallback(() => {
    stopShift.current = true;
    if (!running) return;
    setStopping(true);
    const runId = current?.events.find((e) => e.type === 'start')?.runId;
    if (runId) simApi.stop(runId).catch(() => {});
    setTimeout(() => abortRef.current?.abort(), runId ? 1500 : 0);
  }, [current, running]);

  /** Mail seçilince o mailin son çalıştırmasını göster. */
  const selectMail = useCallback(
    (id: string | null) => {
      setSelected(id);
      if (running || !id) return;
      const last = runs.find((r) => r.mailId === id);
      setCurrent(last ?? null);
    },
    [runs, running],
  );

  const act = useCallback(
    async <T,>(fn: () => Promise<T>, ok?: string) => {
      try {
        const r = await fn();
        if (ok) notify(ok);
        await refresh();
        return r;
      } catch (e) {
        notify((e as Error).message, 'bad');
        return undefined;
      }
    },
    [notify, refresh],
  );

  /** Sürümü geri yükler: ekip taslağı ve sunucudaki politika birlikte döner. */
  const restoreVersion = useCallback(
    async (v: SimVersion) => {
      setDraft(v.draft);
      await act(() => simApi.policy(v.policy), `v${v.n} geri yüklendi.`);
    },
    [act],
  );
  /** Onaylanan politika önerisini uygular ve yeni sürüm açar. */
  const applyPolicy = useCallback(
    async (policy: string, label: string) => {
      const ok = await act(() => simApi.policy(policy), 'Politika güncellendi, yeni sürüm kaydedildi.');
      if (ok) saveVersion(label, policy);
    },
    [act, saveVersion],
  );

  return {
    route, setRoute,
    suggest, setSuggest,
    versions, activeVersion, saveVersion, restoreVersion, applyPolicy,
    world, worldError, refresh, act,
    selected, selectMail,
    draft, update, resetTeam, setGate, editing, setEditing,
    current, setCurrent, running, processMail, startShift, shift, stop, stopping,
    runs, setRuns,
  };
}

export type SimStore = ReturnType<typeof useSimValue>;
const Ctx = createContext<SimStore | null>(null);
export const SimProvider = ({ children }: { children: ReactNode }) => <Ctx.Provider value={useSimValue()}>{children}</Ctx.Provider>;
export const useSim = () => useContext(Ctx)!;
