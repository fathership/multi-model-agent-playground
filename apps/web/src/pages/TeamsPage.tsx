import { Copy, Play, Trash2, Users } from 'lucide-react';
import { useStore } from '../store';
import { t } from '../i18n';
import { Button, Card, Chip, Empty, fmt, IconButton, PageHeader, ProviderMark } from '../components/ui';

export function TeamsPage() {
  const s = useStore();
  const saveCurrent = () => {
    const name = prompt('Ekip adı', `Ekip ${s.teams.length + 1}`);
    if (!name) return;
    const { question: _q, ...rest } = s.draft;
    s.setTeams([{ id: crypto.randomUUID(), name, savedAt: Date.now(), draft: rest }, ...s.teams]);
    s.notify('Ekip kaydedildi.', 'ok');
  };
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-[1100px] px-6 py-8">
        <PageHeader
          title={t.nav.teams}
          sub="Sık kullandığın ekip kurulumlarını kaydet: agent’lar, modeller, talimatlar ve araç izinleri. Bu tarayıcıda saklanır."
          actions={
            <Button variant="primary" onClick={saveCurrent}>
              Mevcut ekibi kaydet
            </Button>
          }
        />
        {!s.teams.length ? (
          <Card>
            <Empty icon={<Users size={20} />} title="Kayıtlı ekip yok">
              Çalıştır ekranındaki ekibini kaydet; burada tek tıkla geri yükle.
            </Empty>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {s.teams.map((team) => {
              const all = [team.draft.orchestrator, ...team.draft.agents];
              return (
                <Card key={team.id} className="flex flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[14.5px] font-semibold">{team.name}</div>
                      <div className="text-[12px] text-fg-3">{fmt.date(team.savedAt)}</div>
                    </div>
                    <div className="flex">
                      <IconButton
                        label="Çoğalt"
                        onClick={() => s.setTeams([{ ...team, id: crypto.randomUUID(), name: team.name + ' (kopya)', savedAt: Date.now() }, ...s.teams])}
                      >
                        <Copy size={15} />
                      </IconButton>
                      <IconButton label="Sil" onClick={() => s.setTeams(s.teams.filter((x) => x.id !== team.id))}>
                        <Trash2 size={15} />
                      </IconButton>
                    </div>
                  </div>
                  <ul className="mt-3 space-y-1.5">
                    {all.slice(0, 5).map((a, i) => (
                      <li key={a.id} className="flex items-center gap-2 text-[12.5px]">
                        <ProviderMark provider={a.provider} size="sm" />
                        <span className="font-medium">{a.name}</span>
                        <span className="truncate text-fg-3">{s.modelInfo(a.model)?.label ?? a.model}</span>
                        {i === 0 && <Chip className="ml-auto h-5 text-[11px]">Orch.</Chip>}
                      </li>
                    ))}
                    {all.length > 5 && <li className="text-[12px] text-fg-3">+{all.length - 5} agent daha</li>}
                  </ul>
                  <Button
                    className="mt-4"
                    disabled={s.running}
                    onClick={() => {
                      s.setDraft((d) => ({ ...team.draft, question: d.question }));
                      s.setCurrent(null);
                      s.setRoute('run');
                    }}
                  >
                    <Play size={14} /> Bu ekiple çalış
                  </Button>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
