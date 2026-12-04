import { Plus, ShieldCheck } from 'lucide-react';
import { CONNECTIONS, connectionsOf, SIM_TOOL_NAMES } from '@sandbox/core/shared';
import { useStore, type DraftAgent } from '../store';
import { sameTeam, view, type AgentStatus } from '../runView';
import { RunTeam } from '../pages/run/RunTeam';
import { Button, Chip, cx, ProviderMark, Segmented, Switch } from '../components/ui';
import { useSim } from './simStore';

const STATUS: Record<AgentStatus, { tone: 'neutral' | 'ok' | 'warn' | 'bad' | 'info' | 'accent'; label: string }> = {
  idle: { tone: 'neutral', label: 'Bekliyor' },
  thinking: { tone: 'accent', label: 'Çalışıyor' },
  tool: { tone: 'info', label: 'Araçta' },
  done: { tone: 'ok', label: 'Tamam' },
  error: { tone: 'bad', label: 'Hata' },
};

/** Agent satırı: açık bağlantılar renkli, kapalılar soluk görünür. */
function AgentRow({ a, role, status }: { a: DraftAgent; role?: string; status?: AgentStatus }) {
  const s = useStore();
  const sim = useSim();
  const on = connectionsOf(a.tools);
  const extra = a.tools.filter((t) => !SIM_TOOL_NAMES.includes(t));
  const busy = sim.running || !!sim.shift;
  return (
    <button
      onClick={() => sim.setEditing(a.id)}
      disabled={busy}
      className="w-full rounded-[14px] px-3 py-2.5 text-left transition-colors hover:bg-hover disabled:cursor-default"
    >
      <div className="flex items-center gap-2.5">
        <ProviderMark provider={a.provider} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-[13.5px] font-medium">{a.name || 'Adsız agent'}</span>
            {role && <span className="text-[11px] text-fg-3">{role}</span>}
          </div>
          <div className="truncate text-[12px] text-fg-3">{s.modelInfo(a.model)?.label ?? a.model}</div>
        </div>
        {status && status !== 'idle' && (
          <Chip tone={STATUS[status].tone} dot live={status === 'thinking' || status === 'tool'}>
            {STATUS[status].label}
          </Chip>
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-1 pl-[38px]">
        {CONNECTIONS.map((c) => (
          <span
            key={c.id}
            title={on.includes(c.id) ? `${c.label} bağlı` : `${c.label} kapalı`}
            className={cx('rounded-md px-1.5 py-0.5 text-[11px]', on.includes(c.id) ? 'bg-info-soft font-medium text-info' : 'text-fg-3 line-through decoration-fg-3/50')}
          >
            {c.label}
          </span>
        ))}
        {extra.map((t) => (
          <span key={t} className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] text-fg-2">
            {s.providers?.tools.find((x) => x.name === t)?.label ?? t}
          </span>
        ))}
      </div>
    </button>
  );
}

export function SimTeamPanel() {
  const s = useStore();
  const sim = useSim();
  const d = sim.draft;
  if (!d) return <p className="px-4 py-6 text-[13px] text-fg-3">Ekip hazırlanıyor…</p>;
  const busy = sim.running || !!sim.shift;
  const runSt = sim.current ? view(sim.current).status : {};
  const past = sim.current && sim.current.status !== 'running' && !sameTeam(sim.current.config, d) ? sim.current : null;
  const st = past ? {} : runSt;
  const nextName = () => {
    const used = new Set(d.agents.map((a) => a.name));
    let n = d.agents.length + 1;
    while (used.has(`Uzman ${n}`)) n++;
    return `Uzman ${n}`;
  };
  // Tüm ekibi tek modele geçir (workshop'ta hızlı kurulum)
  const allModels = s.connected.flatMap((p) => s.modelsOf(p));
  const same = [d.orchestrator, ...d.agents].every((a) => a.model === d.orchestrator.model && a.provider === d.orchestrator.provider);

  return (
    <div className="h-full overflow-y-auto px-2 pb-4">
      <div className="space-y-2 px-1 pb-3">
        <Segmented
          className="w-full"
          value={d.mode}
          disabled={busy}
          onChange={(mode) => sim.update((x) => ({ ...x, mode }))}
          options={[
            { value: 'auto', label: 'Yönetici dağıtsın', title: 'Destek yöneticisi maili okur, uzmanları seçip görev verir.' },
            { value: 'all', label: 'Hepsine gönder', title: 'Mail aynen tüm uzmanlara gider; yönetici cevapları birleştirir.' },
          ]}
        />
        {d.mode === 'auto' && (
          <label className="flex items-center gap-2 px-1 text-[12.5px] text-fg-2">
            <Switch label="Sıralı delegasyon" checked={!!d.sequential} disabled={busy} onChange={(v) => sim.update((x) => ({ ...x, sequential: v }))} />
            Sıralı delegasyon (her turda bir uzman)
          </label>
        )}
        <label className="block px-1">
          <span className="text-[11.5px] text-fg-3">Tüm ekibin modeli</span>
          <select
            disabled={busy}
            value={same ? `${d.orchestrator.provider}:${d.orchestrator.model}` : ''}
            onChange={(e) => {
              const [provider, ...rest] = e.target.value.split(':');
              const model = rest.join(':');
              if (!model) return;
              const set = (a: DraftAgent): DraftAgent => ({ ...a, provider: provider as DraftAgent['provider'], model });
              sim.update((x) => ({ ...x, orchestrator: set(x.orchestrator), agents: x.agents.map(set), verifier: x.verifier ? set(x.verifier) : x.verifier }));
            }}
            className="mt-1 h-8 w-full rounded-[10px] border border-line bg-panel px-2 text-[12.5px]"
          >
            <option value="">{same ? '' : 'Karışık (agent bazında)'}</option>
            {allModels.map((m) => (
              <option key={m.provider + m.id} value={`${m.provider}:${m.id}`}>
                {m.label} · {m.tier}
              </option>
            ))}
          </select>
        </label>
      </div>

      {past && (
        <div className="mb-3">
          <RunTeam
            config={past.config}
            startedAt={past.startedAt}
            status={runSt}
            onClose={() => sim.setCurrent(null)}
            onLoad={() => {
              const c = past.config;
              sim.update((x) => ({
                ...x,
                mode: c.mode,
                sequential: c.sequential,
                guides: c.guides,
                orchestrator: { ...c.orchestrator, id: 'orch' },
                agents: c.agents.map((a) => ({ ...a, id: crypto.randomUUID().slice(0, 8) })),
                verifier: c.verifier ? { ...c.verifier, id: 'verifier' } : x.verifier,
              }));
              s.notify('Çalıştırmanın ekibi taslağa yüklendi.', 'ok');
            }}
          />
          <div className="px-2 pt-3 text-[11.5px] font-medium text-fg-3">Güncel taslak (sonraki çalıştırma)</div>
        </div>
      )}
      <div className="px-2 pb-1 text-[11.5px] font-medium text-fg-3">Yönetici</div>
      <AgentRow a={d.orchestrator} role="orchestrator" status={st[d.orchestrator.name]} />
      <div className="mt-3 flex items-center justify-between px-2 pb-1">
        <span className="text-[11.5px] font-medium text-fg-3">Uzmanlar · {d.agents.length}</span>
        <Button
          size="sm"
          variant="ghost"
          disabled={busy || d.agents.length >= 10}
          onClick={() => {
            const a = s.newAgent(d.agents.length + 1, { provider: d.orchestrator.provider, model: d.orchestrator.model, name: nextName(), prompt: 'Sana verilen görevi araçlarınla kontrol et, bulgularını kısa ve Türkçe raporla.', tools: [] });
            sim.update((x) => ({ ...x, agents: [...x.agents, a] }));
            sim.setEditing(a.id);
          }}
        >
          <Plus size={14} /> Ekle
        </Button>
      </div>
      {d.agents.map((a) => (
        <AgentRow key={a.id} a={a} status={st[a.name]} />
      ))}
      {!d.agents.length && (
        <p className="px-3 py-2 text-[12.5px] text-fg-3">
          Uzman yok: yönetici tek başına çalışır, maili kendi bağlantılarıyla işler. “Hepsine gönder” modu için en az bir uzman ekle.
        </p>
      )}

      {s.features.gate && (
        <div className="mt-4 rounded-[14px] border border-line bg-panel p-3">
          <div className="flex items-center gap-2">
            <ShieldCheck size={15} className="text-fg-2" />
            <span className="text-[13px] font-medium">Kontrol kapısı</span>
            <span className="ml-auto">
              <Switch label="Kontrol kapısı" checked={!!d.verifier} disabled={busy} onChange={sim.setGate} />
            </span>
          </div>
          <p className="mt-1 text-[12px] text-fg-3">Ekibin nihai notunu, kendi bağlantılarıyla veriye bakarak doğrular.</p>
          {d.verifier && <AgentRow a={d.verifier} role="kontrolcü" status={st[d.verifier.name]} />}
        </div>
      )}

      <p className="mt-4 px-2 text-[11.5px] leading-relaxed text-fg-3">
        Bağlantı kapalıysa o araç agent’a hiç verilmez; agent o veriyi okuyamaz. Kategori ve yönlendirme kurallarını agent talimatlarına ve şirket politikasına (Şirket verisi → Politika) yazın.
      </p>
    </div>
  );
}
