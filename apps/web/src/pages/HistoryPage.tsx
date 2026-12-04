import { Download, History as HistoryIcon, Trash2 } from 'lucide-react';
import { useStore } from '../store';
import { t } from '../i18n';
import { download, history, type RunRecord } from '../history';
import { Button, Card, Chip, Empty, fmt, IconButton, PageHeader, ProviderMark } from '../components/ui';

const STATUS: Record<RunRecord['status'], { tone: 'ok' | 'bad' | 'neutral' | 'accent'; label: string }> = {
  done: { tone: 'ok', label: 'Tamamlandı' },
  error: { tone: 'bad', label: 'Hata' },
  stopped: { tone: 'neutral', label: 'Durduruldu' },
  running: { tone: 'accent', label: 'Çalışıyor' },
};

export function HistoryPage() {
  const s = useStore();
  const reload = () => history.list().then(s.setRuns);
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-[1040px] px-6 py-8">
        <PageHeader
          title={t.nav.history}
          sub="Son 50 çalıştırma bu tarayıcıda saklanır (sunucuya gitmez). Bir kayda tıklayınca izleriyle birlikte açılır."
          actions={
            s.runs.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={async () => {
                  if (confirm('Tüm geçmiş bu tarayıcıdan silinsin mi? Geri alınamaz.')) {
                    await history.clear();
                    reload();
                  }
                }}
              >
                <Trash2 size={14} /> Tümünü sil
              </Button>
            )
          }
        />
        <Card className="overflow-hidden">
          {!s.runs.length ? (
            <Empty icon={<HistoryIcon size={20} />} title="Henüz çalıştırma yok">
              Bir deney çalıştırdığında burada görünür.
            </Empty>
          ) : (
            <ul className="divide-y divide-line">
              {s.runs.map((r) => {
                const providers = [...new Set([r.config.orchestrator, ...r.config.agents].map((a) => a.provider))];
                return (
                  <li key={r.id} className="group flex items-center gap-4 px-5 py-3.5 hover:bg-hover">
                    <button
                      className="min-w-0 flex-1 text-left"
                      onClick={() => {
                        s.setCurrent(r);
                        s.setRoute('run');
                      }}
                    >
                      <div className="flex items-center gap-2">
                        <Chip tone={STATUS[r.status].tone} dot>
                          {STATUS[r.status].label}
                        </Chip>
                        <span className="truncate text-[13.5px] font-medium">{r.question}</span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-fg-3">
                        <span>{fmt.date(r.startedAt)}</span>
                        <span>{r.config.agents.length} subagent · {r.config.mode === 'all' ? 'Hepsine sor' : r.config.sequential ? 'Orchestrator seçsin · sıralı' : 'Orchestrator seçsin'}</span>
                        <span>{fmt.num(r.tokens ?? 0)} token</span>
                        <span>{fmt.cost(r.cost)}</span>
                        {!!r.warnings && <span className="text-warn">{r.warnings} uyarı</span>}
                      </div>
                    </button>
                    <div className="flex -space-x-1.5">
                      {providers.map((p) => (
                        <ProviderMark key={p} provider={p} size="sm" />
                      ))}
                    </div>
                    <div className="flex opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      <IconButton label="JSON indir" onClick={() => download(`agent-deneyi-${r.id.slice(0, 8)}.json`, r.events)}>
                        <Download size={15} />
                      </IconButton>
                      <IconButton label="Sil" onClick={() => history.remove(r.id).then(reload)}>
                        <Trash2 size={15} />
                      </IconButton>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
