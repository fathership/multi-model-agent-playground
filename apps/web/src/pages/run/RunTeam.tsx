import { History, Upload, X } from 'lucide-react';
import type { AgentConfig, RunConfig } from '@sandbox/core/shared';
import { useStore } from '../../store';
import type { AgentStatus } from '../../runView';
import { Button, ProviderMark } from '../../components/ui';

function Row({ a, role, status }: { a: AgentConfig; role?: string; status?: AgentStatus }) {
  const s = useStore();
  return (
    <div className="flex items-center gap-2.5 rounded-[12px] px-3 py-2">
      <ProviderMark provider={a.provider} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-[13px] font-medium">{a.name}</span>
          {role && <span className="text-[11px] text-fg-3">{role}</span>}
          {status === 'error' && <span className="text-[11px] text-bad">hata</span>}
        </div>
        <div className="truncate text-[12px] text-fg-3">{s.modelInfo(a.model)?.label ?? a.model}</div>
        {a.tools.length > 0 && <div className="truncate text-[11px] text-fg-3">{a.tools.join(', ')}</div>}
      </div>
    </div>
  );
}

/** Geçmiş bir çalıştırmayı görüntülerken: o çalıştırmanın KENDİ ekibi (salt okunur). Güncel taslak değişmiş olabilir. */
export function RunTeam({ config, startedAt, status, onLoad, onClose }: { config: RunConfig; startedAt: number; status: Record<string, AgentStatus>; onLoad(): void; onClose(): void }) {
  return (
    <div className="rounded-[14px] border border-info/30 bg-info-soft/60 p-2">
      <div className="flex items-start gap-2 px-2 pt-1 pb-2">
        <History size={15} className="mt-0.5 shrink-0 text-info" />
        <div className="min-w-0 flex-1 text-[12px] leading-snug text-fg-2">
          <b className="font-semibold text-fg">Görüntülenen çalıştırmanın ekibi</b>
          <br />
          {new Date(startedAt).toLocaleString('tr-TR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })} · çalıştığı andaki modellerle. Güncel taslağın bundan farklı.
        </div>
      </div>
      <Row a={config.orchestrator} role="orchestrator" status={status[config.orchestrator.name]} />
      {config.agents.map((a) => (
        <Row key={a.name} a={a} status={status[a.name]} />
      ))}
      {config.verifier && <Row a={config.verifier} role="kontrolcü" status={status[config.verifier.name]} />}
      <div className="mt-2 flex gap-2 px-2 pb-1">
        <Button size="sm" variant="soft" onClick={onLoad} title="Bu çalıştırmanın ekibini (modeller, talimatlar, araçlar) taslağa kopyalar">
          <Upload size={13} /> Bu ekibi yükle
        </Button>
        <Button size="sm" variant="ghost" onClick={onClose} title="Görüntülemeyi kapat, güncel taslağa dön">
          <X size={13} /> Taslağa dön
        </Button>
      </div>
    </div>
  );
}
