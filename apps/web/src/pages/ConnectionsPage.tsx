import { useRef, useState } from 'react';
import { Check, KeyRound, Loader2, ShieldCheck, Unplug } from 'lucide-react';
import type { ProviderId } from '@sandbox/core/shared';
import { t } from '../i18n';
import { api } from '../api';
import { useStore } from '../store';
import { Button, Card, Chip, cx, fmt, inputCls, PageHeader, ProviderMark } from '../components/ui';

const INFO: Record<'openai' | 'anthropic', { title: string; desc: string; models: string; tools: string; link: string }> = {
  anthropic: {
    title: 'Anthropic · Claude',
    desc: 'Claude modelleri (Opus, Sonnet, Haiku). Web Search ve Python, Claude’un sunucu tarafı araçlarıyla çalışır.',
    models: 'Opus 5.5, Sonnet 5.5, Haiku 5.5 …',
    tools: 'Web Search · Code Execution',
    link: 'https://console.anthropic.com/settings/keys',
  },
  openai: {
    title: 'OpenAI · GPT',
    desc: 'GPT-4.1, GPT-5 ve o-serisi. Web Search ve Python, OpenAI Responses API araçlarıyla çalışır.',
    models: 'GPT-4.1 mini, GPT-5, o3 …',
    tools: 'Web Search · Code Interpreter',
    link: 'https://platform.openai.com/api-keys',
  },
};

function ProviderCard({ id }: { id: 'openai' | 'anthropic' }) {
  const s = useStore();
  const st = s.providers?.providers.find((p) => p.id === id);
  const [key, setKey] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const info = INFO[id];
  const count = s.modelsOf(id).length;
  const hostExp = s.providers?.host.expiresAt;

  const connect = async () => {
    // Parola yöneticisi/otomatik doldurma state'i güncellemeyebilir: değeri doğrudan alandan oku.
    const value = (inputRef.current?.value ?? key).trim();
    if (!value) {
      setError('Önce API anahtarını yapıştır.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api.verify(id, value);
      s.setKeys({ ...s.keys, [id]: value });
      setKey('');
      s.notify(`${info.title} bağlandı.`, 'ok');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="flex flex-col p-5">
      <div className="flex items-start gap-3">
        <ProviderMark provider={id as ProviderId} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[15px] font-semibold">{info.title}</span>
            {st?.connected ? (
              <Chip tone="ok" dot>
                {st.source === 'host' ? t.conn.host : t.conn.yours}
              </Chip>
            ) : (
              <Chip dot>Bağlı değil</Chip>
            )}
          </div>
          <p className="mt-1 text-[13px] text-fg-2">{info.desc}</p>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 rounded-[12px] bg-muted p-3 text-[12px]">
        <div>
          <dt className="text-fg-3">Modeller</dt>
          <dd className="mt-0.5 font-medium">{st?.connected && count ? `${count} model` : info.models}</dd>
        </div>
        <div>
          <dt className="text-fg-3">Araçlar</dt>
          <dd className="mt-0.5 font-medium">{info.tools}</dd>
        </div>
      </dl>
      {s.modelErrors[id] && <p className="mt-3 text-[12.5px] text-bad">{s.modelErrors[id]}</p>}
      {st?.source === 'host' && hostExp && (
        <p className="mt-3 text-[12.5px] text-fg-2">
          Paylaşılan anahtar {fmt.date(hostExp)} tarihine kadar geçerli. Kotalı kullanılır; dilersen kendi anahtarını ekleyebilirsin.
        </p>
      )}
      <div className="mt-auto pt-4">
        {s.keys[id] ? (
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 font-mono text-[12.5px] text-fg-2">
              <KeyRound size={14} /> {s.keys[id]!.slice(0, 7)}…{s.keys[id]!.slice(-4)}
            </span>
            <Button variant="soft" size="sm" onClick={() => s.setKeys({ ...s.keys, [id]: undefined })}>
              <Unplug size={14} /> {t.conn.disconnect}
            </Button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              connect();
            }}
            className="flex gap-2"
          >
            <input
              ref={inputRef}
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder={st?.source === 'host' ? 'Kendi anahtarınla değiştir (isteğe bağlı)' : 'API anahtarı'}
              value={key}
              onChange={(e) => setKey(e.target.value)}
              aria-label={`${info.title} API anahtarı`}
              className={cx(inputCls, 'font-mono')}
            />
            <Button variant="primary" disabled={busy} type="submit">
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} {t.conn.connect}
            </Button>
          </form>
        )}
        {error && <p className="mt-2 text-[12.5px] text-bad">{error}</p>}
        <a href={info.link} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-[12px] text-fg-3 hover:text-fg-2 hover:underline">
          Anahtar nereden alınır? →
        </a>
      </div>
    </Card>
  );
}

export function ConnectionsPage() {
  const s = useStore();
  const demo = s.providers?.providers.find((p) => p.id === 'mock');
  const usage = s.providers?.host.usage;
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-[1040px] px-6 py-8">
        <PageHeader title={t.conn.title} sub={t.conn.sub} />
        <div className="grid gap-4 md:grid-cols-2">
          <ProviderCard id="anthropic" />
          <ProviderCard id="openai" />
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {demo && (
            <Card className="flex items-start gap-3 p-5">
              <ProviderMark provider="mock" size="lg" />
              <div>
                <div className="flex items-center gap-2 text-[14px] font-semibold">
                  {t.conn.demo} <Chip tone="info">Her zaman açık</Chip>
                </div>
                <p className="mt-1 text-[13px] text-fg-2">
                  Anahtarsız deneme için simülasyon provider’ı. Gerçek model çağrısı yapmaz, ücret oluşturmaz; tüm çıktılar “[Demo]” olarak işaretlenir.
                </p>
              </div>
            </Card>
          )}
          <Card className="flex items-start gap-3 p-5">
            <div className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-ok-soft text-ok">
              <ShieldCheck size={18} />
            </div>
            <div className="text-[13px] text-fg-2">
              <div className="mb-1 text-[14px] font-semibold text-fg">Anahtarların nerede?</div>
              {t.conn.privacy}
              {usage && (s.providers?.host.openai || s.providers?.host.anthropic) && (
                <div className="mt-2 text-[12px] text-fg-3">
                  Paylaşılan anahtar kotası: bugün {fmt.num(usage.tokensToday)} / {fmt.num(usage.dailyTokens)} token · kişi başı saatte {usage.runsPerHour} çalıştırma
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
