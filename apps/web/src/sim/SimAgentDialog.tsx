import { useMemo } from 'react';
import { Trash2 } from 'lucide-react';
import { CONNECTIONS, connectionsOf, setConnection, type ProviderId } from '@sandbox/core/shared';
import { PROVIDER_ORDER, useStore, type DraftAgent } from '../store';
import { GuideEditor, guideKeys } from '../components/GuideEditor';
import { Button, Chip, cx, Drawer, Field, inputCls, providerName, ProviderMark, Switch } from '../components/ui';
import { useSim } from './simStore';

export function SimAgentDialog() {
  const s = useStore();
  const sim = useSim();
  const d = sim.draft!;
  const id = sim.editing;
  const isOrch = id === d.orchestrator.id;
  const isVerifier = !!d.verifier && id === d.verifier.id;
  const agent: DraftAgent | undefined = isOrch ? d.orchestrator : isVerifier ? d.verifier! : d.agents.find((a) => a.id === id);
  const providers = useMemo(() => PROVIDER_ORDER.filter((p) => s.providers?.providers.some((x) => x.id === p)), [s.providers]);
  if (!agent) return null;

  const update = (patch: Partial<DraftAgent>) =>
    sim.update((x) =>
      isOrch
        ? { ...x, orchestrator: { ...x.orchestrator, ...patch } }
        : isVerifier && x.verifier
          ? { ...x, verifier: { ...x.verifier, ...patch } }
          : { ...x, agents: x.agents.map((a) => (a.id === id ? { ...a, ...patch } : a)) },
    );
  const close = () => sim.setEditing(null);
  const status = (p: ProviderId) => s.providers?.providers.find((x) => x.id === p);
  const models = s.modelsOf(agent.provider);
  const custom = !models.some((m) => m.id === agent.model);
  const on = connectionsOf(agent.tools);

  return (
    <Drawer
      open
      onClose={close}
      title={
        <span className="flex items-center gap-2">
          <ProviderMark provider={agent.provider} /> {isOrch ? 'Destek yöneticisi' : isVerifier ? 'Kontrolcü' : 'Uzman'}
        </span>
      }
      footer={
        <div className="flex items-center justify-between">
          {isVerifier ? (
            <Button variant="danger" size="sm" onClick={() => (sim.setGate(false), close())}>
              <Trash2 size={14} /> Kontrol kapısını kapat
            </Button>
          ) : !isOrch ? (
            <Button variant="danger" size="sm" onClick={() => (sim.update((x) => { const agents = x.agents.filter((a) => a.id !== id); return { ...x, agents, mode: agents.length ? x.mode : 'auto' }; }), close())}>
              <Trash2 size={14} /> Uzmanı kov
            </Button>
          ) : (
            <span />
          )}
          <Button variant="primary" onClick={close}>
            Tamam
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <Field label="Ad">
          <input className={inputCls} value={agent.name} maxLength={60} onChange={(e) => update({ name: e.target.value })} />
        </Field>

        <Field label="Provider">
          <div className="grid grid-cols-3 gap-2">
            {providers.map((p) => {
              const st = status(p);
              return (
                <button
                  key={p}
                  disabled={!st?.connected}
                  onClick={() => update({ provider: p, model: s.defaultModel(p) ?? agent.model })}
                  className={cx(
                    'flex items-center gap-2 rounded-[12px] border p-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45',
                    agent.provider === p ? 'border-inverse bg-muted' : 'border-line hover:bg-hover',
                  )}
                >
                  <ProviderMark provider={p} size="sm" />
                  <span className="text-[12.5px] font-medium">{providerName(p)}</span>
                </button>
              );
            })}
          </div>
        </Field>

        <Field label="Model" hint={s.modelInfo(agent.model)?.tier}>
          <select className={inputCls} value={custom ? '__custom' : agent.model} onChange={(e) => update({ model: e.target.value === '__custom' ? '' : e.target.value })}>
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label} · {m.tier}
              </option>
            ))}
            <option value="__custom">Model ID yaz…</option>
          </select>
          {custom && <input className={cx(inputCls, 'mt-2 font-mono text-[12.5px]')} value={agent.model} onChange={(e) => update({ model: e.target.value.trim() })} />}
        </Field>

        <Field label="Talimat (system prompt)" hint="Talep kategorileri, yönlendirme ve ton kurallarını buraya yazabilirsin.">
          <textarea className={cx(inputCls, 'min-h-[150px] leading-relaxed')} maxLength={8000} value={agent.prompt} onChange={(e) => update({ prompt: e.target.value })} />
        </Field>

        {isOrch && (
          <GuideEditor keys={guideKeys(d.mode, d.sequential, d.agents.length)} guides={d.guides} onChange={(guides) => sim.update((x) => ({ ...x, guides }))} />
        )}

        <div>
          <div className="mb-1 text-[12px] font-medium text-fg-2">Bağlantılar</div>
          <p className="mb-2 text-[12px] text-fg-3">
            Kapalı bağlantının araçları bu agent’a hiç verilmez; o veriyi okuyamaz, o işlemi yapamaz.
            {isOrch && d.mode === 'auto' && ' Yönetici ayrıca her uzmana bir delegasyon aracıyla görev verir.'}
          </p>
          <div className="divide-y divide-line rounded-[12px] border border-line">
            {CONNECTIONS.map((c) => (
              <div key={c.id} className="flex items-center gap-3 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-[13px] font-medium">
                    {c.label}
                    {c.sideEffects.length > 0 && <Chip tone="warn" className="h-5 text-[10.5px]">yan etkili</Chip>}
                  </div>
                  <div className="text-[11.5px] text-fg-3">
                    {c.desc} · <span className="font-mono">{c.tools.join(', ')}</span>
                  </div>
                </div>
                <Switch label={c.label} checked={on.includes(c.id)} onChange={(v) => update({ tools: setConnection(agent.tools, c.id, v) })} />
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-1.5 text-[12px] font-medium text-fg-2">Genel araçlar</div>
          <div className="divide-y divide-line rounded-[12px] border border-line">
            {(s.providers?.tools ?? []).map((tool) => (
              <div key={tool.name} className="flex items-center gap-3 px-3 py-2.5">
                <div className="min-w-0 flex-1 text-[13px] font-medium">{tool.label}</div>
                {tool.capability && agent.tools.includes(tool.name) && <Chip className="h-5 text-[11px]">ek ücret</Chip>}
                <Switch
                  label={tool.label}
                  checked={agent.tools.includes(tool.name)}
                  onChange={(v) => update({ tools: v ? [...agent.tools, tool.name] : agent.tools.filter((x) => x !== tool.name) })}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </Drawer>
  );
}
