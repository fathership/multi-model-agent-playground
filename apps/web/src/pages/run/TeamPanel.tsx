import { useState } from 'react';
import { ChevronDown, Plus, Save, ShieldCheck, Wrench } from 'lucide-react';
import { t } from '../../i18n';
import { useStore, type DraftAgent } from '../../store';
import { sameTeam, type AgentStatus } from '../../runView';
import { RunTeam } from './RunTeam';
import { Button, Chip, cx, IconButton, ProviderMark, Segmented, Switch } from '../../components/ui';

/** Kullanılmayan ilk "Agent N" numarası (silinen agent'tan sonra aynı ad tekrar oluşmasın). */
const nextNumber = (agents: Array<{ name: string }>) => {
  const used = new Set(agents.map((a) => a.name));
  let n = agents.length + 1;
  while (used.has(`Agent ${n}`)) n++;
  return n;
};

const STATUS: Record<AgentStatus, { tone: 'neutral' | 'ok' | 'warn' | 'bad' | 'info' | 'accent'; label: string }> = {
  idle: { tone: 'neutral', label: 'Bekliyor' },
  thinking: { tone: 'accent', label: 'Çalışıyor' },
  tool: { tone: 'info', label: 'Araçta' },
  done: { tone: 'ok', label: 'Tamam' },
  error: { tone: 'bad', label: 'Hata' },
};

function AgentRow({ a, role, status }: { a: DraftAgent; role?: string; status?: AgentStatus }) {
  const s = useStore();
  const toolLabel = (n: string) => s.providers?.tools.find((x) => x.name === n)?.label ?? n;
  const selected = s.editing === a.id;
  return (
    <button
      onClick={() => s.setEditing(a.id)}
      disabled={s.running}
      className={cx(
        'group w-full rounded-[14px] px-3 py-2.5 text-left transition-colors disabled:cursor-default',
        selected ? 'bg-inverse text-inverse-fg' : 'hover:bg-hover',
      )}
    >
      <div className="flex items-center gap-2.5">
        <ProviderMark provider={a.provider} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-[13.5px] font-medium">{a.name || 'Adsız agent'}</span>
            {role && <span className={cx('text-[11px]', selected ? 'opacity-70' : 'text-fg-3')}>{role}</span>}
          </div>
          <div className={cx('truncate text-[12px]', selected ? 'opacity-70' : 'text-fg-3')}>{s.modelInfo(a.model)?.label ?? a.model}</div>
        </div>
        {status && status !== 'idle' && (
          <Chip tone={STATUS[status].tone} dot live={status === 'thinking' || status === 'tool'}>
            {STATUS[status].label}
          </Chip>
        )}
      </div>
      {a.tools.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1 pl-[38px]">
          {a.tools.map((x) => (
            <span key={x} className={cx('rounded-md px-1.5 py-0.5 text-[11px]', selected ? 'bg-white/15 dark:bg-black/10' : 'bg-muted text-fg-2')}>
              {toolLabel(x)}
            </span>
          ))}
        </div>
      )}
    </button>
  );
}

export function TeamPanel({ status: runStatus }: { status: Record<string, AgentStatus> }) {
  const s = useStore();
  const { draft, setDraft } = s;
  // Geçmiş bir çalıştırma görüntüleniyor ve ekibi taslaktan farklıysa: önce o çalıştırmanın kendi ekibi.
  const past = s.current && s.current.status !== 'running' && !sameTeam(s.current.config, draft) ? s.current : null;
  const status = past ? {} : runStatus;
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickTool, setQuickTool] = useState('calculator');
  const n = draft.agents.length;

  const setCount = (count: number) =>
    setDraft((d) => {
      const agents = d.agents.slice(0, count);
      while (agents.length < count) agents.push(s.newAgent(nextNumber(agents)));
      return { ...d, agents };
    });

  const saveTeam = () => {
    const name = prompt('Ekip adı', `Ekip ${s.teams.length + 1}`);
    if (!name) return;
    const { question: _q, ...rest } = draft;
    s.setTeams([{ id: crypto.randomUUID(), name, savedAt: Date.now(), draft: rest }, ...s.teams]);
    s.notify('Ekip kaydedildi.', 'ok');
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-4 pt-4 pb-2">
        <div className="text-[15px] font-semibold">{t.team.title}</div>
        <IconButton label={t.team.save} onClick={saveTeam} disabled={s.running}>
          <Save size={16} />
        </IconButton>
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-3">
        {past && (
          <div className="mb-3">
            <RunTeam
              config={past.config}
              startedAt={past.startedAt}
              status={runStatus}
              onClose={() => s.setCurrent(null)}
              onLoad={() => {
                const c = past.config;
                setDraft((d) => ({
                  ...d,
                  mode: c.mode,
                  sequential: c.sequential,
                guides: c.guides,
                  orchestrator: { ...c.orchestrator, id: 'orch' },
                  agents: c.agents.map((a) => ({ ...a, id: crypto.randomUUID().slice(0, 8) })),
                  verifier: c.verifier ? { ...c.verifier, id: 'verifier' } : d.verifier,
                }));
                s.notify('Çalıştırmanın ekibi taslağa yüklendi.', 'ok');
              }}
            />
            <div className="px-2 pt-3 text-[11.5px] font-medium text-fg-3">Güncel taslak (sonraki çalıştırma)</div>
          </div>
        )}
        <div className="px-2 pt-2 pb-1 text-[11.5px] font-medium tracking-wide text-fg-3 uppercase">{t.team.orchestrator}</div>
        <AgentRow a={draft.orchestrator} status={status[draft.orchestrator.name]} />

        <div className="mt-4 flex items-center justify-between px-2 pb-1">
          <span className="text-[11.5px] font-medium tracking-wide text-fg-3 uppercase">
            {t.team.subagents} <span className="ml-1 tabular-nums">{n}</span>
          </span>
          <IconButton
            label={t.team.add}
            disabled={n >= 10 || s.running}
            onClick={() => setDraft((d) => ({ ...d, agents: [...d.agents, s.newAgent(nextNumber(d.agents))] }))}
          >
            <Plus size={16} />
          </IconButton>
        </div>
        <div className="relative space-y-0.5 before:absolute before:top-3 before:bottom-3 before:left-[25px] before:w-px before:bg-line">
          {draft.agents.map((a) => (
            <div key={a.id} className="relative">
              <AgentRow a={a} status={status[a.name]} />
            </div>
          ))}
        </div>
        {n >= 10 && <p className="px-3 pt-2 text-[12px] text-fg-3">En fazla 10 subagent.</p>}

        {s.features.gate && (<>
        <div className="mt-4 flex items-center justify-between px-2 pb-1">
          <span className="flex items-center gap-1.5 text-[11.5px] font-medium tracking-wide text-fg-3 uppercase">
            <ShieldCheck size={13} /> Kontrol kapısı
          </span>
          <Switch label="Kontrol kapısı" checked={!!draft.verifier} disabled={s.running} onChange={s.setGate} />
        </div>
        {draft.verifier ? (
          <AgentRow a={draft.verifier} role="Kontrolcü" status={status[draft.verifier.name]} />
        ) : (
          <p className="px-2 text-[12px] text-fg-3">Açılırsa nihai cevap kullanıcıya gitmeden ayrı bir kontrolcü agent tarafından araçla doğrulanır.</p>
        )}
        </>)}
      </div>

      <div className="space-y-3 border-t border-line px-4 py-3">
        {(() => {
          // Tüm ekibi tek modele geçir: model ancak kullanıcı seçince değişir.
          const all = [draft.orchestrator, ...draft.agents, ...(draft.verifier ? [draft.verifier] : [])];
          const same = all.every((a) => a.provider === draft.orchestrator.provider && a.model === draft.orchestrator.model);
          return (
            <label className="flex items-center justify-between gap-2">
              <span className="text-[12px] whitespace-nowrap text-fg-2">Tüm ekibin modeli</span>
              <select
                disabled={s.running}
                value={same ? `${draft.orchestrator.provider}:${draft.orchestrator.model}` : ''}
                onChange={(e) => {
                  const [provider, ...rest] = e.target.value.split(':');
                  const model = rest.join(':');
                  if (!model) return;
                  const set = (a: DraftAgent): DraftAgent => ({ ...a, provider: provider as DraftAgent['provider'], model });
                  setDraft((d) => ({ ...d, orchestrator: set(d.orchestrator), agents: d.agents.map(set), verifier: d.verifier ? set(d.verifier) : d.verifier }));
                }}
                className="h-8 min-w-0 flex-1 rounded-[10px] border border-line bg-panel px-2 text-[12.5px]"
              >
                {!same && <option value="">Karışık (agent bazında)</option>}
                {s.connected.flatMap((p) => s.modelsOf(p)).map((m) => (
                  <option key={m.provider + m.id} value={`${m.provider}:${m.id}`}>
                    {m.label} · {m.tier}
                  </option>
                ))}
              </select>
            </label>
          );
        })()}
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12px] text-fg-2">{t.team.presets}</span>
          <Segmented
            value={String([1, 5, 10].includes(n) ? n : 0)}
            onChange={(v) => setCount(Number(v))}
            disabled={s.running}
            options={[1, 5, 10].map((x) => ({ value: String(x), label: `${x}` }))}
          />
        </div>
        <div>
          <button onClick={() => setQuickOpen((o) => !o)} className="flex w-full items-center gap-2 text-[12px] text-fg-2 hover:text-fg">
            <Wrench size={14} /> {t.team.quickTools}
            <ChevronDown size={14} className={cx('ml-auto transition-transform', quickOpen && 'rotate-180')} />
          </button>
          {quickOpen && (
            <div className="fade-up mt-2 space-y-2">
              <div className="flex gap-2">
                <select
                  value={quickTool}
                  onChange={(e) => setQuickTool(e.target.value)}
                  className="h-8 flex-1 rounded-[10px] border border-line bg-panel px-2 text-[12.5px]"
                >
                  {(s.providers?.tools ?? []).map((x) => (
                    <option key={x.name} value={x.name}>
                      {x.label}
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  disabled={s.running}
                  onClick={() => {
                    setDraft((d) => ({
                      ...d,
                      agents: d.agents.map((a, i) => ({ ...a, tools: [...a.tools.filter((x) => x !== quickTool), ...(i === 0 ? [quickTool] : [])] })),
                    }));
                    s.notify(`Araç yalnızca ${draft.agents[0]?.name} için etkin.`, 'ok');
                  }}
                >
                  {t.team.assignFirst}
                </Button>
              </div>
              <p className="text-[11.5px] text-fg-3">{t.team.quickToolsHelp}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
