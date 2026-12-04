import { ArrowUpRight, Building2, Calculator, Globe, Sparkles } from 'lucide-react';
import { useStore } from '../store';
import { t } from '../i18n';
import { Card, Chip, PageHeader } from '../components/ui';

const ICON: Record<string, typeof Sparkles> = { free: Sparkles, math: Calculator, web: Globe };

export function ScenariosPage() {
  const s = useStore();
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-[1100px] px-6 py-8">
        <PageHeader title={t.nav.scenarios} sub="Hazır bir kurulumla başla. Senaryo seçmek ekibi, modu ve soruyu doldurur; sonra istediğin gibi değiştirebilirsin." />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {s.scenarios.map((sc) => {
            const Icon = ICON[sc.id] ?? Sparkles;
            const active = s.draft.scenarioId === sc.id;
            return (
              <button key={sc.id} onClick={() => s.applyScenario(sc)} disabled={s.running} className="group text-left disabled:opacity-60">
                <Card className="overflow-hidden transition-shadow group-hover:shadow-pop">
                  <div className="accent-glow relative h-28 bg-muted">
                    <div className="absolute inset-0 grid place-items-center">
                      <div className="grid size-12 place-items-center rounded-[14px] bg-panel text-fg shadow-card">
                        <Icon size={20} />
                      </div>
                    </div>
                    {active && <Chip className="absolute top-3 left-3 bg-panel">Seçili</Chip>}
                  </div>
                  <div className="p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-[14.5px] font-semibold">{sc.title}</span>
                      <ArrowUpRight size={16} className="text-fg-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </div>
                    <p className="mt-1 min-h-[40px] text-[13px] text-fg-2">{sc.description}</p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <Chip>{sc.defaults.agents.length} subagent</Chip>
                      <Chip>{sc.defaults.mode === 'all' ? 'Hepsine sor' : 'Orchestrator seçsin'}</Chip>
                    </div>
                  </div>
                </Card>
              </button>
            );
          })}
          <Card className="flex flex-col border-dashed bg-transparent p-5 shadow-none">
            <div className="grid size-10 place-items-center rounded-[12px] bg-muted text-fg-2">
              <Building2 size={18} />
            </div>
            <div className="mt-3 flex items-center gap-2 text-[14.5px] font-semibold">
              Operations Lab simülasyonları <Chip tone="accent">Yakında</Chip>
            </div>
            <p className="mt-1 text-[13px] text-fg-2">
              Gerçek agent’larla iş senaryoları: CRM, sipariş ve fatura araçları; onay gerektiren aksiyonlar, prompt injection testleri ve puan kartı. Altyapı hazır; senaryolar
              <code className="mx-1 rounded bg-muted px-1 text-[12px] whitespace-nowrap">packages/core/src/scenarios</code>altına eklenir.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
