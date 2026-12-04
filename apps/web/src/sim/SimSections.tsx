import { useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { Card, Empty, PageHeader, Segmented } from '../components/ui';
import { useSim } from './simStore';
import { ApprovalCard } from './SimPage';

/** İşlemler ve onaylar: ekibin yan etkili işlemleri (cevap, iade, indirim, iptal). */
export function SimActionsPage() {
  const sim = useSim();
  const all = (sim.world?.actions ?? []).slice().reverse();
  const pending = all.filter((a) => a.status === 'pending');
  const [filter, setFilter] = useState<'pending' | 'all'>(pending.length ? 'pending' : 'all');
  const list = filter === 'pending' ? pending : all;
  const mail = (id?: string) => sim.world?.mails.find((m) => m.id === id);
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-[820px] px-6 py-8">
        <PageHeader
          title="İşlemler ve onaylar"
          sub={
            sim.world?.approvalMode
              ? 'Onay modu açık: ekibin cevap, iade, indirim ve iptal işlemleri sen onaylayana kadar uygulanmaz.'
              : 'Onay modu kapalı: ekip işlemleri doğrudan uyguluyor. Burada kaydını görürsün.'
          }
          actions={
            <Segmented<'pending' | 'all'>
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'pending', label: `Onay bekleyen · ${pending.length}` },
                { value: 'all', label: `Tümü · ${all.length}` },
              ]}
            />
          }
        />
        {!list.length ? (
          <Card>
            <Empty icon={<ClipboardCheck size={18} />} title={filter === 'pending' ? 'Onay bekleyen işlem yok' : 'Henüz işlem yok'}>
              Ekip bir mail işlerken cevap, iade, indirim ya da iptal isterse burada görünür.
            </Empty>
          </Card>
        ) : (
          <div className="space-y-3">
            {list.map((a) => {
              const m = mail(a.mailId);
              return (
                <div key={a.id}>
                  {m && (
                    <button
                      onClick={() => {
                        sim.selectMail(m.id);
                        sim.setRoute('desk');
                      }}
                      className="mb-1 px-1 text-left text-[12px] text-fg-3 hover:text-info"
                    >
                      {m.id} · {m.fromName ?? m.from} · {m.subject} →
                    </button>
                  )}
                  <ApprovalCard a={a} />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
