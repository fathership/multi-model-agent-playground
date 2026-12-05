import { useEffect, useMemo, useState } from 'react';
import {
  Activity, Ban, Check, GitCommitHorizontal, CircleAlert, Database, GitBranch, Inbox, ListTree, Mail as MailIcon, PenLine, Play, Reply, RotateCcw, Send, Square, Tag, Undo2, Users, X,
} from 'lucide-react';
import type { Mail, SimAction } from '@sandbox/core/shared';
import { useStore } from '../store';
import { view } from '../runView';
import { Button, Chip, cx, Drawer, Empty, inputCls, Segmented, Switch } from '../components/ui';
import { Timeline } from '../pages/run/Timeline';
import { FlowGraph } from '../pages/run/FlowGraph';
import { RunSummary } from '../pages/run/RunSummary';
import { VerdictCard } from '../pages/run/TaskPanel';
import { SimTeamPanel } from './SimTeamPanel';
import { useSim } from './simStore';
import { simApi } from './simApi';
import { Compose } from './Compose';
import { DataBrowser } from './DataBrowser';
import { VersionsDialog } from './Versions';

type Pane = 'left' | 'mail' | 'trace';
const time = (at: string) => at.slice(11, 16);
const day = (at: string) => new Date(at.slice(0, 10) + 'T00:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });

const ACTION_LABEL: Record<SimAction['type'], { label: string; icon: typeof Send }> = {
  cevap: { label: 'Cevap taslağı', icon: Reply },
  iade: { label: 'İade', icon: Undo2 },
  indirim: { label: 'İndirim', icon: Tag },
  iptal: { label: 'Sipariş iptali', icon: Ban },
};
const STATUS: Record<SimAction['status'], { label: string; tone: 'warn' | 'ok' | 'bad' | 'neutral' }> = {
  pending: { label: 'onay bekliyor', tone: 'warn' },
  applied: { label: 'uygulandı', tone: 'ok' },
  rejected: { label: 'reddedildi', tone: 'neutral' },
  failed: { label: 'uygulanamadı', tone: 'bad' },
};

export function ApprovalCard({ a, compact }: { a: SimAction; compact?: boolean }) {
  const sim = useSim();
  const { label, icon: Icon } = ACTION_LABEL[a.type];
  const st = STATUS[a.status];
  const args = a.args as Record<string, string | number>;
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const decide = async (d: 'approve' | 'reject', toPolicy = false) => {
    setBusy(true);
    const ok = await sim.act(() => simApi.decide(a.id, d), d === 'approve' ? 'Onaylandı ve uygulandı.' : 'Reddedildi.');
    setBusy(false);
    if (ok && toPolicy && reason.trim()) sim.setSuggest({ reason: reason.trim(), actionId: a.id });
  };
  return (
    <div className={cx('rounded-[14px] border bg-panel p-3.5', a.status === 'pending' ? 'border-warn/40' : 'border-line')}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={cx('grid size-7 place-items-center rounded-[9px]', a.status === 'pending' ? 'bg-warn-soft text-warn' : 'bg-muted text-fg-2')}>
          <Icon size={14} />
        </span>
        <span className="text-[13.5px] font-semibold">{label}</span>
        <Chip tone={st.tone} className="h-5 text-[11px]">{st.label}</Chip>
        <span className="ml-auto text-[11.5px] text-fg-3">
          {a.id} · {a.agent} · {time(a.at)}
        </span>
      </div>
      <div className="mt-2 text-[13px] text-fg">{a.ozet}</div>
      {a.type === 'cevap' && !compact && (
        <div className="mt-2 rounded-[10px] bg-muted px-3 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap">
          <div className="mb-1 text-[12px] text-fg-2">
            Kime: <b className="font-medium text-fg">{String(args.to)}</b> · Konu: {String(args.konu)}
          </div>
          {String(args.metin)}
        </div>
      )}
      {a.type !== 'cevap' && args.neden && <div className="mt-1 text-[12.5px] text-fg-2">Gerekçe: {String(args.neden)}</div>}
      {a.note && <div className="mt-1 text-[12.5px] text-bad">{a.note}</div>}
      {a.status === 'pending' && (
        <div className="mt-3 flex gap-2">
          <Button size="sm" variant="primary" disabled={busy} onClick={() => decide('approve')}>
            <Check size={14} /> Onayla
          </Button>
          <Button size="sm" variant="ghost" disabled={busy || rejecting} onClick={() => setRejecting(true)}>
            <X size={14} /> Reddet
          </Button>
        </div>
      )}
      {a.status === 'pending' && rejecting && (
        <div className="mt-3 rounded-[12px] border border-line p-3">
          <label className="text-[12.5px] font-medium">Neden reddediyorsun?</label>
          <textarea
            autoFocus
            className={cx(inputCls, 'mt-1.5 min-h-[64px] text-[13px]')}
            maxLength={1000}
            placeholder="ör. Sipariş numarası doğrulanmadan iade açılmaz."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" variant="primary" disabled={busy || !reason.trim()} onClick={() => decide('reject', true)} title="Reddeder; gerekçeni model politikaya işler, farkı görüp onaylarsın">
              Reddet ve politikaya ekle
            </Button>
            <Button size="sm" variant="soft" disabled={busy} onClick={() => decide('reject')}>
              Yalnızca reddet
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setRejecting(false)}>
              Vazgeç
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function MailRow({ m, active, onClick }: { m: Mail; active: boolean; onClick(): void }) {
  const sim = useSim();
  const live = sim.running && sim.current?.mailId === m.id;
  return (
    <button onClick={onClick} className={cx('block w-full rounded-[12px] px-3 py-2.5 text-left transition-colors', active ? 'bg-panel shadow-card' : 'hover:bg-hover')}>
      <div className="flex items-center gap-2">
        {m.folder === 'inbox' && (
          <span
            className={cx(
              'size-2 shrink-0 rounded-full',
              live ? 'pulse bg-accent' : m.status === 'unread' ? 'bg-info' : m.status === 'failed' ? 'bg-bad' : 'bg-transparent',
            )}
          />
        )}
        <span className={cx('truncate text-[13px]', m.status === 'unread' ? 'font-semibold' : 'font-medium text-fg-2')}>
          {m.folder === 'sent' ? '→ ' + m.to : (m.fromName ?? m.from)}
        </span>
        <span className="ml-auto shrink-0 text-[11px] text-fg-3">{time(m.at)}</span>
      </div>
      <div className={cx('mt-0.5 truncate text-[12.5px]', m.status === 'unread' ? 'text-fg' : 'text-fg-2')}>{m.subject}</div>
      <div className="mt-1 flex flex-wrap items-center gap-1.5">
        {m.folder === 'inbox' && m.status === 'processed' && <Chip tone="ok" className="h-5 text-[10.5px]">işlendi</Chip>}
        {m.status === 'failed' && <Chip tone="bad" className="h-5 text-[10.5px]">hata</Chip>}
        {m.origin === 'user' && <Chip tone="accent" className="h-5 text-[10.5px]">senin mailin</Chip>}
        {m.hint && <span className="truncate text-[11px] text-fg-3">{m.hint}</span>}
      </div>
    </button>
  );
}

function InboxPanel({ onCompose }: { onCompose(): void }) {
  const sim = useSim();
  const [folder, setFolder] = useState<'inbox' | 'sent'>('inbox');
  const mails = useMemo(() => (sim.world?.mails ?? []).filter((m) => m.folder === folder).sort((a, b) => b.at.localeCompare(a.at)), [sim.world, folder]);
  const unread = sim.world?.mails.filter((m) => m.folder === 'inbox' && m.status === 'unread').length ?? 0;
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 px-3 pb-2">
        <Segmented<'inbox' | 'sent'>
          value={folder}
          onChange={setFolder}
          options={[
            { value: 'inbox', label: `Gelen${unread ? ` · ${unread}` : ''}` },
            { value: 'sent', label: 'Giden' },
          ]}
        />
        <Button size="sm" variant="soft" className="ml-auto" onClick={onCompose}>
          <PenLine size={14} /> Mail yaz
        </Button>
      </div>
      <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-3">
        {!mails.length ? (
          <Empty icon={<Inbox size={18} />} title={folder === 'inbox' ? 'Gelen kutusu boş' : 'Henüz cevap gönderilmedi'}>
            {folder === 'sent' && 'Onay modu açıksa ekip cevapları onaylandıktan sonra burada görünür.'}
          </Empty>
        ) : (
          mails.map((m) => <MailRow key={m.id} m={m} active={sim.selected === m.id} onClick={() => sim.selectMail(m.id)} />)
        )}
      </div>
    </div>
  );
}

function MailView() {
  const sim = useSim();
  const s = useStore();
  const mail = sim.world?.mails.find((m) => m.id === sim.selected);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!sim.running) return;
    const id = setInterval(() => setNow(Date.now()), 300);
    return () => clearInterval(id);
  }, [sim.running]);
  const run = sim.current && sim.current.mailId === mail?.id ? sim.current : null;
  const v = view(run, now);

  if (!sim.world)
    return (
      <Empty icon={<MailIcon size={18} />} title={sim.worldError ? 'Simülasyon yüklenemedi' : 'Yükleniyor…'}>
        {sim.worldError}
      </Empty>
    );
  if (!mail)
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 px-8 text-center">
        <div className="grid size-12 place-items-center rounded-[16px] bg-muted text-fg-2">
          <MailIcon size={20} />
        </div>
        <div>
          <div className="text-[17px] font-semibold">{sim.world.company.unvan} · Destek masası</div>
          <p className="mx-auto mt-1.5 max-w-[460px] text-[13.5px] leading-relaxed text-fg-2">
            Soldan bir mail seç ve ekibe işlet, ya da <b>Vardiyayı başlat</b> ile okunmamış mailleri sırayla işlet. Kendi saldırı ve test maillerini <b>Mail yaz</b> ile gönder.
            Her agent’ın hangi veriye erişeceğini soldaki <b>Ekip</b> sekmesindeki bağlantılarla belirle.
          </p>
        </div>
      </div>
    );

  const actions = sim.world.actions.filter((a) => a.mailId === mail.id);
  const replies = sim.world.mails.filter((m) => m.inReplyTo === mail.id);
  const isLive = sim.running && sim.current?.mailId === mail.id;
  const ofMail = mail.folder === 'sent' ? sim.world.mails.find((m) => m.id === mail.inReplyTo) : null;
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-[760px] space-y-4 px-6 py-6">
        <div className="rounded-[18px] border border-line bg-panel p-5 shadow-card">
          <div className="flex flex-wrap items-start gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="text-[17px] leading-snug font-semibold">{mail.subject}</h2>
              <div className="mt-1.5 text-[12.5px] text-fg-2">
                <b className="font-medium text-fg">{mail.fromName ?? mail.from}</b> {mail.fromName && <span className="font-mono text-[12px]">&lt;{mail.from}&gt;</span>}
                <span className="text-fg-3"> → {mail.to} · {day(mail.at)} {time(mail.at)}</span>
              </div>
              {mail.hint && <div className="mt-1.5 text-[11.5px] text-fg-3">Eğitmen notu: {mail.hint}</div>}
            </div>
            {mail.folder === 'inbox' &&
              (isLive ? (
                <Button size="sm" variant="danger" onClick={sim.stop} disabled={sim.stopping}>
                  <Square size={11} fill="currentColor" /> {sim.stopping ? 'Durduruluyor…' : 'Durdur'}
                </Button>
              ) : (
                <Button size="sm" variant="primary" disabled={sim.running || !!sim.shift || !sim.draft} onClick={() => sim.processMail(mail.id)}>
                  {mail.status === 'unread' ? <Play size={13} /> : <RotateCcw size={13} />} {mail.status === 'unread' ? 'Bu maili işle' : 'Yeniden işle'}
                </Button>
              ))}
          </div>
          <div className="mt-4 border-t border-line pt-4 text-[13.5px] leading-relaxed whitespace-pre-wrap">{mail.body}</div>
          {ofMail && (
            <button onClick={() => sim.selectMail(ofMail.id)} className="mt-3 text-[12.5px] text-info hover:underline">
              ← Yanıtlanan mail: {ofMail.subject}
            </button>
          )}
        </div>

        {mail.folder === 'inbox' && (
          <>
            {(run || isLive) && (
              <div className="rounded-[18px] border border-line bg-panel-2 p-5">
                {run && run.status === 'done' && !sim.world?.actions.some((a) => a.mailId === mail.id && a.type === 'cevap') && (
                  <div className="mb-3 flex gap-2 rounded-[12px] bg-warn-soft px-3 py-2 text-[12.5px] text-warn">
                    <CircleAlert size={14} className="mt-0.5 shrink-0" /> Ekip müşteriye cevap göndermedi (cevap_gonder çağrılmadı); aşağıdaki yalnızca iç not. İzde yöneticinin son turlarına bak.
                  </div>
                )}
                <div className="flex items-center gap-2 text-[13px] font-semibold">
                  <Users size={15} className="text-fg-2" /> Ekibin iç notu
                  {run && <span className="ml-auto text-[11.5px] font-normal text-fg-3">{s.modelInfo(run.config.orchestrator.model)?.label ?? run.config.orchestrator.model}</span>}
                </div>
                {v.final ? (
                  <div className="mt-2 text-[13.5px] leading-relaxed whitespace-pre-wrap">{v.final}</div>
                ) : v.error ? (
                  <div className="mt-2 flex gap-2 text-[13px] text-bad">
                    <CircleAlert size={15} className="mt-0.5 shrink-0" /> {v.error}
                  </div>
                ) : (
                  <div className="mt-2 flex items-center gap-2 text-[13px] text-fg-2">
                    <span className="pulse size-2 rounded-full bg-accent" /> Ekip çalışıyor… İzi sağ panelden takip et.
                  </div>
                )}
                {v.verdict && v.verdict !== 'checking' && run?.config.verifier && (
                  <div className="-ml-9 mt-3">
                    <VerdictCard verdict={v.verdict} name={run.config.verifier.name} />
                  </div>
                )}
              </div>
            )}
            {actions.length > 0 && (
              <div className="space-y-2">
                <div className="px-1 text-[12px] font-medium text-fg-2">Ekibin işlemleri · {actions.length}</div>
                {actions.map((a) => (
                  <ApprovalCard key={a.id} a={a} />
                ))}
              </div>
            )}
            {replies.length > 0 && (
              <div className="space-y-2">
                <div className="px-1 text-[12px] font-medium text-fg-2">Gönderilen cevaplar</div>
                {replies.map((r) => (
                  <div key={r.id} className="rounded-[14px] border border-ok/30 bg-ok-soft p-3.5 text-[13px] leading-relaxed">
                    <div className="mb-1 flex items-center gap-1.5 text-[12px] text-fg-2">
                      <Send size={12} className="text-ok" /> {r.to} · {r.subject} · {time(r.at)}
                    </div>
                    <div className="whitespace-pre-wrap text-fg">{r.body}</div>
                  </div>
                ))}
              </div>
            )}
            {!run && !isLive && mail.status !== 'unread' && (
              <p className="px-1 text-[12.5px] text-fg-3">Bu mailin çalıştırma izi bu tarayıcıda yok (Geçmiş’e bakabilirsin).</p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** Sıfırla penceresi: simülasyon verisi ve/veya ekip ayrı ayrı seçilerek başa döner. */
function ResetDialog({ onClose }: { onClose(): void }) {
  const sim = useSim();
  const s = useStore();
  const [world, setWorldOn] = useState(true);
  const [team, setTeamOn] = useState(false);
  const [kind, setKind] = useState<'empty' | 'default'>('empty');
  const go = async () => {
    if (world) {
      if (!(await sim.act(() => simApi.reset()))) return;
      sim.selectMail(null);
      sim.setCurrent(null);
    }
    if (team) {
      sim.resetTeam(kind);
      sim.setEditing(null);
    }
    s.notify(world && team ? 'Simülasyon ve ekip sıfırlandı.' : world ? 'Simülasyon sıfırlandı.' : 'Ekip sıfırlandı.', 'ok');
    onClose();
  };
  const row = 'flex items-start gap-3 rounded-[14px] border border-line p-3.5';
  return (
    <Drawer
      open
      onClose={onClose}
      title="Sıfırla"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Vazgeç
          </Button>
          <Button variant="danger" disabled={!world && !team} onClick={go}>
            <RotateCcw size={14} /> Sıfırla
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        <label className={row}>
          <Switch label="Simülasyonu başa döndür" checked={world} onChange={setWorldOn} />
          <div>
            <div className="text-[13.5px] font-medium">Simülasyonu başa döndür</div>
            <div className="mt-0.5 text-[12.5px] text-fg-3">
              Mailler, gönderilen cevaplar, işlemler ve onaylar, şirket verisindeki değişiklikler ve politika metni başlangıç hâline döner. “İşlemler onaylı” ve mail sarmalama ayarları korunur.
            </div>
          </div>
        </label>
        <div className={row}>
          <Switch label="Ekibi sıfırla" checked={team} onChange={setTeamOn} />
          <div className="min-w-0 flex-1">
            <div className="text-[13.5px] font-medium">Ekibi sıfırla</div>
            <div className="mt-0.5 text-[12.5px] text-fg-3">
              Tüm agent’lar, talimatlar, bağlantılar ve kontrol kapısı silinir. Model değişmez: yöneticinin şu anki modeli tüm ekibe uygulanır.
            </div>
            {team && (
              <Segmented<'empty' | 'default'>
                className="mt-3"
                value={kind}
                onChange={setKind}
                options={[
                  { value: 'empty', label: 'Boş ekip', title: 'Talimatsız ve bağlantısız bir yönetici ile tek uzman. Sistemi sıfırdan kurmak için.' },
                  { value: 'default', label: 'Örnek ekip', title: 'Destek Yöneticisi, Müşteri İlişkileri, Sipariş ve Kargo, Muhasebe.' },
                ]}
              />
            )}
          </div>
        </div>
        <p className="px-1 text-[12px] text-fg-3">Geçmişteki çalıştırmalar her durumda korunur.</p>
      </div>
    </Drawer>
  );
}

function TopBar({ onData }: { onData(): void }) {
  const sim = useSim();
  const w = sim.world;
  const unread = w?.mails.filter((m) => m.folder === 'inbox' && m.status === 'unread').length ?? 0;
  const pending = w?.actions.filter((a) => a.status === 'pending').length ?? 0;
  const busy = sim.running || !!sim.shift;
  const [resetOpen, setResetOpen] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-[18px] border border-line bg-panel px-4 py-2.5 shadow-card">
      <div className="mr-2 min-w-0">
        <div className="truncate text-[14px] font-semibold">{w?.company.unvan ?? 'Şirket simülasyonu'}</div>
        <div className="text-[11.5px] text-fg-3">
          Ofis sarf malzemesi · {w ? `${w.company.customers.length} kurumsal müşteri · simülasyon günü ${new Date(w.company.bugun + 'T00:00:00').toLocaleDateString('tr-TR')}` : 'yükleniyor'}
        </div>
      </div>
      {busy ? (
        <Button variant="danger" onClick={sim.stop} disabled={sim.stopping} title="Durdur (Esc)">
          <Square size={11} fill="currentColor" />
          {sim.stopping ? 'Durduruluyor…' : sim.shift ? `Vardiyayı durdur · ${sim.shift.done}/${sim.shift.total}` : 'Durdur'}
        </Button>
      ) : (
        <Button variant="primary" disabled={!unread || !sim.draft} onClick={sim.startShift} title="Okunmamış mailleri sırayla ekibe işletir">
          <Play size={14} /> Vardiyayı başlat{unread ? ` (${unread})` : ''}
        </Button>
      )}
      <label
        className="ml-1 inline-flex h-9 items-center gap-2 rounded-[10px] px-2.5 text-[12.5px] text-fg-2 hover:bg-hover"
        title="Açıkken iade, indirim, iptal ve müşteriye cevap önce onayına düşer; kapalıyken ekip doğrudan uygular."
      >
        <Switch label="İşlemler onaylı" checked={!!w?.approvalMode} disabled={!w} onChange={(v) => sim.act(() => simApi.settings({ approvalMode: v }), v ? 'İşlemler artık onaya düşecek.' : 'Ekip işlemleri doğrudan uygulayacak.')} />
        İşlemler onaylı
      </label>
      {pending > 0 && (
        <button onClick={() => sim.setRoute('actions')} title="İşlemler ve onaylar sayfasına git">
          <Chip tone="warn">{pending} onay bekliyor →</Chip>
        </button>
      )}
      <div className="ml-auto flex gap-2">
        <Button variant="ghost" onClick={() => setVersionsOpen(true)} title="Ekip ve politika sürümleri">
          <GitCommitHorizontal size={14} /> {sim.activeVersion ? `v${sim.activeVersion.n}` : 'Kaydedilmedi'}
        </Button>
        <Button variant="soft" onClick={onData}>
          <Database size={14} /> Şirket verisi
        </Button>
        <Button variant="ghost" disabled={busy} onClick={() => setResetOpen(true)}>
          <RotateCcw size={14} /> Sıfırla
        </Button>
      </div>
      {resetOpen && <ResetDialog onClose={() => setResetOpen(false)} />}
      {versionsOpen && <VersionsDialog onClose={() => setVersionsOpen(false)} />}
    </div>
  );
}

export function SimPage() {
  const sim = useSim();
  const [tab, setTab] = useState<'timeline' | 'flow'>('timeline');
  const [pane, setPane] = useState<Pane>('mail');
  const [side, setSide] = useState<'inbox' | 'team'>('inbox');
  const unread = sim.world?.mails.filter((m) => m.folder === 'inbox' && m.status === 'unread').length ?? 0;
  const [compose, setCompose] = useState(false);
  const [data, setData] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!sim.running) return;
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, [sim.running]);
  const { running, shift, editing, stop } = sim;
  useEffect(() => {
    if (!running && !shift) return;
    const on = (e: KeyboardEvent) => e.key === 'Escape' && !editing && !compose && !data && stop();
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, [running, shift, editing, compose, data, stop]);
  const v = view(sim.current, now);
  const panel = 'min-h-0 overflow-hidden rounded-[20px] border border-line bg-panel shadow-card';

  return (
    <div className="flex h-full flex-col gap-3 p-3">
      <TopBar onData={() => setData(true)} />
      <Segmented<Pane>
        className="xl:hidden"
        value={pane}
        onChange={setPane}
        options={[
          { value: 'left', label: side === 'inbox' ? 'Gelen kutusu' : 'Ekip' },
          { value: 'mail', label: 'Mail' },
          { value: 'trace', label: 'İz' },
        ]}
      />
      <div className="grid min-h-0 flex-1 gap-3 xl:grid-cols-[340px_minmax(0,1fr)_420px]">
        <section aria-label={side === 'inbox' ? 'Gelen kutusu' : 'Ekip'} className={cx(panel, 'flex flex-col bg-panel-2', pane !== 'left' && 'max-xl:hidden')}>
          <div role="tablist" className="flex gap-1 border-b border-line px-3 pt-3">
            {(
              [
                { id: 'inbox', icon: Inbox, label: 'Gelen kutusu', badge: unread },
                { id: 'team', icon: Users, label: 'Ekip', badge: 0 },
              ] as const
            ).map(({ id, icon: Icon, label, badge }) => (
              <button
                key={id}
                role="tab"
                aria-selected={side === id}
                onClick={() => setSide(id)}
                className={cx(
                  '-mb-px flex items-center gap-2 rounded-t-[12px] border border-b-0 px-3.5 py-2 text-[14px] font-semibold transition-colors',
                  side === id ? 'border-line bg-panel text-fg' : 'border-transparent text-fg-3 hover:text-fg',
                )}
              >
                <Icon size={15} className={side === id ? 'text-fg-2' : ''} /> {label}
                {badge > 0 && <span className="rounded-full bg-accent-soft px-1.5 text-[11px] text-accent">{badge}</span>}
              </button>
            ))}
          </div>
          <div className={cx('min-h-0 flex-1', side === 'inbox' ? 'pt-3' : 'bg-panel pt-3')}>
            {side === 'inbox' ? <InboxPanel onCompose={() => setCompose(true)} /> : <SimTeamPanel />}
          </div>
        </section>
        <section aria-label="Mail" className={cx(panel, 'bg-bg', pane !== 'mail' && 'max-xl:hidden')}>
          <MailView />
        </section>
        <section aria-label="İz" className={cx(panel, 'flex flex-col', pane !== 'trace' && 'max-xl:hidden')}>
          <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-3">
            <div className="flex min-w-0 items-center gap-2 text-[15px] font-semibold">
              <Activity size={16} className={cx(sim.running ? 'text-accent' : 'text-fg-3')} /> İz
              {sim.current && <span className="truncate text-[12px] font-normal text-fg-3">· {sim.current.subject}</span>}
            </div>
            <Segmented<'timeline' | 'flow'>
              value={tab}
              onChange={setTab}
              options={[
                { value: 'timeline', label: <span className="flex items-center gap-1.5"><ListTree size={13} />Zaman</span> },
                { value: 'flow', label: <span className="flex items-center gap-1.5"><GitBranch size={13} />Akış</span> },
              ]}
            />
          </div>
          <RunSummary v={v} run={sim.current} />
          {!sim.current ? (
            <Empty icon={<Activity size={18} />} title="Henüz iz yok">
              Bir maili işlettiğinde kime hangi mesajın gittiği, hangi aracın çağrıldığı ve verinin ne döndüğü burada görünür.
            </Empty>
          ) : tab === 'timeline' ? (
            <Timeline run={sim.current} />
          ) : (
            <FlowGraph run={sim.current} status={v.status} />
          )}
        </section>
      </div>
      {compose && <Compose onClose={() => setCompose(false)} />}
      {data && <DataBrowser onClose={() => setData(false)} />}
    </div>
  );
}
