import { LIMITS } from '@sandbox/core/shared';
import { useRef, useState, type ReactNode } from 'react';
import { getEdition, setEdition, type Edition } from '../edition';
import { ArrowUpRight, ShieldCheck } from 'lucide-react';
import { useStore, type ThemePref } from '../store';
import { t } from '../i18n';
import { history } from '../history';
import { Button, Card, PageHeader, Segmented, Switch } from '../components/ui';

function Row({ title, desc, children, onTitleClick }: { title: string; desc?: string; children: React.ReactNode; onTitleClick?(): void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
      <div>
        <div className="text-[13.5px] font-medium select-none" onClick={onTitleClick}>
          {title}
        </div>
        {desc && <div className="mt-0.5 max-w-[520px] text-[12.5px] text-fg-3">{desc}</div>}
      </div>
      {children}
    </div>
  );
}

/** Gizli admin menüsü: "Çalıştırma sınırları" başlığına 3 sn içinde 7 kez tıklanınca açılır/kapanır. */
function useAdminUnlock() {
  const [admin, setAdmin] = useState(() => localStorage.getItem('sbx.admin') === '1');
  const clicks = useRef<number[]>([]);
  const tap = () => {
    const now = Date.now();
    clicks.current = [...clicks.current.filter((t) => now - t < 3000), now];
    if (clicks.current.length < 7) return;
    clicks.current = [];
    setAdmin((a) => {
      localStorage.setItem('sbx.admin', a ? '0' : '1');
      return !a;
    });
  };
  const lock = () => {
    localStorage.setItem('sbx.admin', '0');
    setAdmin(false);
  };
  return { admin, tap, lock };
}

export function SettingsPage({ adminExtra }: { /** Simülasyon sürümünün admin ayarları */ adminExtra?: ReactNode } = {}) {
  const s = useStore();
  const { admin, tap, lock } = useAdminUnlock();
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-[820px] px-6 py-8">
        <PageHeader title={t.nav.settings} />
        <a
          href="https://ainable.studio"
          target="_blank"
          rel="noreferrer"
          className="group mb-6 flex flex-wrap items-center gap-5 rounded-[20px] border border-line bg-panel px-5 py-5 shadow-card transition-colors hover:bg-hover"
        >
          <img src="/ainable-logotype.svg" alt="AInable.studio" className="h-10 w-auto" draggable={false} />
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-semibold">Multi-model Agent Playground</div>
            <div className="mt-0.5 text-[12.5px] text-fg-3">designed by AInable.studio</div>
          </div>
          <span className="inline-flex items-center gap-1 text-[13px] font-medium text-fg-2 group-hover:text-fg">
            ainable.studio <ArrowUpRight size={14} />
          </span>
        </a>
        <Card className="divide-y divide-line">
          <Row title="Tema" desc="Sistem, işletim sisteminin açık/koyu ayarını izler.">
            <Segmented<ThemePref>
              value={s.themePref}
              onChange={s.setThemePref}
              options={(['system', 'light', 'dark'] as const).map((v) => ({ value: v, label: t.theme[v] }))}
            />
          </Row>
          <Row title="Dil" desc="Arayüz metinleri tek sözlükte; İngilizce sonraki sürümde.">
            <Segmented value="tr" onChange={() => {}} options={[{ value: 'tr', label: 'Türkçe' }, { value: 'en', label: 'English', disabled: true }]} />
          </Row>
          <Row
            onTitleClick={tap}
            title="Çalıştırma sınırları"
            desc={`En fazla ${LIMITS.agents} subagent · agent başına ${LIMITS.turnsPerAgent} tur · çalıştırma başına ${LIMITS.callsPerRun} çağrı. Token sınırı, boş veya filtrelenmiş yanıt başarı sayılmaz; otomatik ücretli yeniden deneme yapılmaz.`}
          >
            <span />
          </Row>
          <Row title="Yerel verileri sıfırla" desc="Ekip taslağı, kayıtlı ekipler, geçmiş ve bu oturumdaki anahtarlar silinir.">
            <Button
              variant="danger"
              onClick={async () => {
                if (!confirm('Bu tarayıcıdaki tüm Agent Sandbox verileri silinsin mi? Geri alınamaz.')) return;
                localStorage.removeItem('sbx.draft');
                localStorage.removeItem('sbx.teams');
                sessionStorage.removeItem('sbx.keys');
                await history.clear().catch(() => {});
                location.reload();
              }}
            >
              Sıfırla
            </Button>
          </Row>
        </Card>

        {admin && (
          <Card className="fade-up mt-6 divide-y divide-line">
            <div className="flex items-center justify-between gap-4 px-5 py-4">
              <div className="flex items-center gap-2 text-[14px] font-semibold">
                <ShieldCheck size={16} className="text-accent" /> Admin
              </div>
              <Button size="sm" variant="ghost" onClick={lock}>
                Menüyü gizle
              </Button>
            </div>
            <Row
              title="Sürüm"
              desc="Sandbox: serbest çok-agent deneyleri. Simülasyon: B2B ofis sarf malzemesi şirketinin destek masası (gelen kutusu, şirket verisi, bağlantılar). İki sürümün ekipleri, taslakları ve geçmişi ayrı tutulur."
            >
              <Segmented<Edition>
                value={getEdition()}
                onChange={(e) => e !== getEdition() && setEdition(e)}
                options={[
                  { value: 'sandbox', label: 'Sandbox' },
                  { value: 'sim', label: 'Simülasyon' },
                ]}
              />
            </Row>
            <Row
              title="Kontrol kapısı"
              desc="Açıkken Ekip panelinde kontrolcü agent ayarı görünür; nihai cevap kullanıcıya gitmeden araçla doğrulanır. Kapalıyken kontrolcü gizlenir ve çalıştırmaya gönderilmez (ayarları silinmez)."
            >
              <Switch label="Kontrol kapısı" checked={s.features.gate} onChange={(v) => s.setFeature('gate', v)} />
            </Row>
            {adminExtra}
          </Card>
        )}
      </div>
    </div>
  );
}
