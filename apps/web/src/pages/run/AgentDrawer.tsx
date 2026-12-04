import { useMemo } from 'react';
import { Trash2 } from 'lucide-react';
import type { ProviderId } from '@sandbox/core/shared';
import { t } from '../../i18n';
import { PROVIDER_ORDER, useStore, type DraftAgent } from '../../store';
import { GuideEditor, guideKeys } from '../../components/GuideEditor';
import { Button, Chip, Drawer, Field, inputCls, providerName, ProviderMark, Switch, cx } from '../../components/ui';

export function AgentDrawer() {
  const s = useStore();
  const { draft, setDraft, editing } = s;
  const isOrch = editing === draft.orchestrator.id;
  const isVerifier = !!draft.verifier && editing === draft.verifier.id;
  const agent: DraftAgent | undefined = isOrch ? draft.orchestrator : isVerifier ? draft.verifier! : draft.agents.find((a) => a.id === editing);

  const update = (patch: Partial<DraftAgent>) =>
    setDraft((d) =>
      isOrch
        ? { ...d, orchestrator: { ...d.orchestrator, ...patch } }
        : isVerifier && d.verifier
          ? { ...d, verifier: { ...d.verifier, ...patch } }
          : { ...d, agents: d.agents.map((a) => (a.id === editing ? { ...a, ...patch } : a)) },
    );

  const models = agent ? s.modelsOf(agent.provider) : [];
  const custom = agent && !models.some((m) => m.id === agent.model);
  const providers = useMemo(() => PROVIDER_ORDER.filter((p) => s.providers?.providers.some((x) => x.id === p)), [s.providers]);

  if (!agent) return null;

  const status = (p: ProviderId) => s.providers?.providers.find((x) => x.id === p);
  const toolState = (cap: 'webSearch' | 'runPython' | null) => {
    if (!cap) return { ok: true, note: '' };
    const key = cap === 'webSearch' ? 'webSearch' : 'python';
    const own = status(agent.provider);
    if (own?.connected && own.capabilities[key]) return { ok: true, note: `${providerName(agent.provider)} yürütür` };
    const other = s.providers?.providers.find((p) => p.connected && p.id !== 'mock' && p.capabilities[key]);
    if (other) return { ok: true, note: `${other.label} üzerinden çalışır` };
    return { ok: false, note: 'Bu aracı destekleyen bağlı provider yok' };
  };

  return (
    <Drawer
      open
      onClose={() => s.setEditing(null)}
      title={
        <span className="flex items-center gap-2">
          <ProviderMark provider={agent.provider} /> {isOrch ? 'Orchestrator' : isVerifier ? 'Kontrolcü' : t.agent.edit}
        </span>
      }
      footer={
        <div className="flex items-center justify-between">
          {isVerifier ? (
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                s.setGate(false);
                s.setEditing(null);
              }}
            >
              <Trash2 size={14} /> Kontrol kapısını kapat
            </Button>
          ) : !isOrch && draft.agents.length > 1 ? (
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                setDraft((d) => ({ ...d, agents: d.agents.filter((a) => a.id !== editing) }));
                s.setEditing(null);
              }}
            >
              <Trash2 size={14} /> {t.agent.remove}
            </Button>
          ) : (
            <span />
          )}
          <Button variant="primary" onClick={() => s.setEditing(null)}>
            Tamam
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <Field label={t.agent.name}>
          <input className={inputCls} value={agent.name} maxLength={60} onChange={(e) => update({ name: e.target.value })} />
        </Field>

        <Field label={t.agent.provider}>
          <div className="grid grid-cols-3 gap-2">
            {providers.map((p) => {
              const st = status(p);
              const active = agent.provider === p;
              return (
                <button
                  key={p}
                  disabled={!st?.connected}
                  title={st?.connected ? undefined : `${providerName(p)} bağlı değil · Bağlantılar’dan anahtar ekleyin`}
                  onClick={() => update({ provider: p, model: s.defaultModel(p) ?? agent.model })}
                  className={cx(
                    'flex flex-col items-start gap-2 rounded-[12px] border p-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45',
                    active ? 'border-inverse bg-muted' : 'border-line hover:bg-hover',
                  )}
                >
                  <ProviderMark provider={p} size="sm" />
                  <span className="text-[12.5px] font-medium">{providerName(p)}</span>
                  <span className="text-[11px] text-fg-3">{st?.connected ? (st.source === 'host' ? 'Paylaşılan' : st.source === 'demo' ? 'Simülasyon' : 'Bağlı') : t.agent.notConnected}</span>
                </button>
              );
            })}
          </div>
        </Field>

        <Field
          label={t.agent.model}
          hint={(() => {
            const m = s.modelInfo(agent.model);
            return m ? `${m.tier} · çağrı başına ${m.budget.toLocaleString('tr-TR')} token${m.price ? ` · $${m.price.input}/$${m.price.output} per 1M` : ''}` : 'Hesabının desteklediği bir model ID’si yazabilirsin.';
          })()}
        >
          <select
            className={inputCls}
            value={custom ? '__custom' : agent.model}
            onChange={(e) => update({ model: e.target.value === '__custom' ? '' : e.target.value })}
          >
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label} · {m.tier}
              </option>
            ))}
            <option value="__custom">{t.agent.customModel}…</option>
          </select>
          {s.modelErrors[agent.provider] && (
            <p className="mt-2 text-[12px] text-bad">Model listesi alınamadı, varsayılanlar gösteriliyor: {s.modelErrors[agent.provider]}</p>
          )}
          {custom && (
            <input className={cx(inputCls, 'mt-2 font-mono text-[12.5px]')} placeholder="ör. gpt-5-mini veya claude-sonnet-5-5" value={agent.model} onChange={(e) => update({ model: e.target.value.trim() })} />
          )}
        </Field>

        <Field label={t.agent.prompt}>
          <textarea className={cx(inputCls, 'min-h-[120px] leading-relaxed')} maxLength={8000} value={agent.prompt} onChange={(e) => update({ prompt: e.target.value })} />
        </Field>

        {isOrch && (
          <GuideEditor
            keys={guideKeys(draft.mode, draft.sequential, draft.agents.length)}
            guides={draft.guides}
            onChange={(guides) => setDraft((d) => ({ ...d, guides }))}
          />
        )}

        <div>
          <div className="mb-1.5 text-[12px] font-medium text-fg-2">{t.agent.tools}</div>
          {isVerifier && (
            <p className="mb-2 text-[12px] text-fg-3">
              Kontrolcü ilk turda bu araçlardan birini çağırmak zorundadır; ardından <code className="whitespace-nowrap">hukum_ver</code> ile yapılandırılmış hüküm verir.
              Araç kanıtı olmadan verilen onay geçerli sayılmaz. Orchestrator’ın gerekçesini görmez, yalnızca soruyu ve nihai cevabı görür.
            </p>
          )}
          {isOrch && draft.mode === 'auto' && (
            <p className="mb-2 text-[12px] text-fg-3">“Orchestrator seçsin” modunda her subagent orchestrator’a bir delegasyon aracı olarak ayrıca verilir.</p>
          )}
          <div className="divide-y divide-line rounded-[12px] border border-line">
            {(s.providers?.tools ?? []).map((tool) => {
              const st = toolState(tool.capability);
              const on = agent.tools.includes(tool.name);
              return (
                <div key={tool.name} className="flex items-center gap-3 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-medium">{tool.label}</div>
                    <div className={cx('text-[11.5px]', st.ok ? 'text-fg-3' : 'text-warn')}>
                      {tool.capability ? st.note : 'Yerel, tam aritmetik'}
                    </div>
                  </div>
                  {tool.capability && on && st.ok && <Chip className="h-5 text-[11px]">ek ücret</Chip>}
                  <Switch
                    label={tool.label}
                    checked={on}
                    disabled={!st.ok && !on}
                    onChange={(v) => update({ tools: v ? [...agent.tools, tool.name] : agent.tools.filter((x) => x !== tool.name) })}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Drawer>
  );
}
