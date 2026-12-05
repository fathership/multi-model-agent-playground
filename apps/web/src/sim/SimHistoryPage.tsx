import { History, Trash2 } from 'lucide-react';
import { download } from '../history';
import { Button, Card, Chip, Empty, fmt, PageHeader } from '../components/ui';
import { simHistory, useSim } from './simStore';

const TONE = { done: 'ok', error: 'bad', stopped: 'warn', running: 'accent' } as const;
const LABEL = { done: 'Tamamlandı', error: 'Hata', stopped: 'Durduruldu', running: 'Çalışıyor' };

export function SimHistoryPage() {
  const sim = useSim();
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-[920px] px-6 py-8">
        <PageHeader
          title="Simülasyon geçmişi"
          sub="İşlenen her mailin tam izi bu tarayıcıda saklanır (son 50). Sandbox geçmişinden ayrıdır."
          actions={
            sim.runs.length > 0 && (
              <>
                <Button onClick={() => download('simulasyon-gecmisi.json', sim.runs)}>Dışa aktar</Button>
                <Button
                  variant="danger"
                  onClick={async () => {
                    if (!confirm('Simülasyon geçmişi silinsin mi?')) return;
                    await simHistory.clear();
                    sim.setRuns([]);
                  }}
                >
                  <Trash2 size={14} /> Temizle
                </Button>
              </>
            )
          }
        />
        {!sim.runs.length ? (
          <Card>
            <Empty icon={<History size={18} />} title="Henüz işlenen mail yok">
              Destek masasında bir maili işlettiğinde burada görünür.
            </Empty>
          </Card>
        ) : (
          <Card className="divide-y divide-line">
            {sim.runs.map((r) => (
              <button
                key={r.id}
                onClick={() => {
                  sim.setCurrent(r);
                  sim.selectMail(r.mailId);
                  sim.setCurrent(r);
                  sim.setRoute('desk');
                }}
                className="flex w-full items-center gap-3 px-5 py-3.5 text-left hover:bg-hover"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13.5px] font-medium">{r.subject}</div>
                  <div className="mt-0.5 truncate text-[12px] text-fg-3">
                    {r.mailId} · {fmt.date(r.startedAt)} · {r.config.agents.length} uzman · {r.config.mode === 'auto' ? 'yönetici dağıttı' : 'hepsine gönderildi'}
                    {r.tokens ? ` · ${fmt.num(r.tokens)} token` : ''} {r.cost ? ` · ${fmt.cost(r.cost)}` : ''}
                  </div>
                </div>
                {r.version && <Chip>v{r.version}</Chip>}
                {!!r.warnings && <Chip tone="warn">{r.warnings} uyarı</Chip>}
                <Chip tone={TONE[r.status]}>{LABEL[r.status]}</Chip>
              </button>
            ))}
          </Card>
        )}
      </div>
    </div>
  );
}
