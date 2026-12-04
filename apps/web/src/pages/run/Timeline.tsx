import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Bot, Braces, CircleCheck, CircleX, Coins, ExternalLink, MessageSquareText, Play, ShieldCheck, TriangleAlert, Wrench } from 'lucide-react';
import type { RunEvent } from '@sandbox/core/shared';
import { t } from '../../i18n';
import type { RunRecord } from '../../history';
import { Chip, cx, Empty, fmt, providerName } from '../../components/ui';

type Filter = 'all' | 'prompt' | 'tool' | 'answer' | 'warning' | 'usage';
const FILTER_OF: Partial<Record<RunEvent['type'], Filter>> = {
  prompt: 'prompt',
  tool: 'tool',
  result: 'tool',
  answer: 'answer',
  done: 'answer',
  verdict: 'answer',
  warning: 'warning',
  error: 'warning',
  usage: 'usage',
};

const ICON: Partial<Record<RunEvent['type'], { icon: typeof Bot; cls: string }>> = {
  start: { icon: Play, cls: 'bg-muted text-fg-2' },
  prompt: { icon: MessageSquareText, cls: 'bg-muted text-fg-2' },
  tool: { icon: Wrench, cls: 'bg-info-soft text-info' },
  result: { icon: Braces, cls: 'bg-info-soft text-info' },
  answer: { icon: Bot, cls: 'bg-ok-soft text-ok' },
  usage: { icon: Coins, cls: 'bg-muted text-fg-3' },
  warning: { icon: TriangleAlert, cls: 'bg-warn-soft text-warn' },
  error: { icon: CircleX, cls: 'bg-bad-soft text-bad' },
  done: { icon: CircleCheck, cls: 'accent-gradient text-white' },
  verdict: { icon: ShieldCheck, cls: 'bg-ok-soft text-ok' },
};
const verdictLabel = (pass: boolean | null) => (pass === true ? 'geçti' : pass === false ? 'geçmedi' : 'doğrulanamadı');

const Pre = ({ children }: { children: ReactNode }) => (
  <pre className="mt-2 max-h-[320px] overflow-auto rounded-[10px] bg-muted px-3 py-2.5 font-mono text-[13px] leading-relaxed whitespace-pre-wrap text-fg">{children}</pre>
);
const pretty = (s: unknown) => {
  if (typeof s !== 'string') return JSON.stringify(s, null, 2);
  try {
    return JSON.stringify(JSON.parse(s), null, 2);
  } catch {
    return s;
  }
};

function Body({ e }: { e: RunEvent }) {
  switch (e.type) {
    case 'start':
      return (
        <div>
          {e.config.agents.length} subagent · {e.config.mode === 'all' ? 'Hepsine sor' : e.config.sequential ? 'Orchestrator seçsin · sıralı' : 'Orchestrator seçsin'}
          {e.config.verifier ? ' · kontrol kapısı açık' : ''}
        </div>
      );
    case 'prompt':
      return (
        <>
          <div className="whitespace-pre-wrap">{e.prompt}</div>
          <details className="mt-2 text-[13px]">
            <summary className="cursor-pointer text-fg-2 hover:text-fg">
              {t.trace.system} · {e.model} · bütçe {fmt.num(e.budget)} · {e.tools.length ? e.tools.join(', ') : 'araç yok'}
            </summary>
            <div className="mt-1.5 whitespace-pre-wrap text-fg">{e.system}</div>
          </details>
        </>
      );
    case 'usage':
      return (
        <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[13px] text-fg">
          <span>bütçe {fmt.num(e.budget)}</span>
          <span>girdi {e.input ?? '—'}</span>
          <span>çıktı {e.output ?? '—'}</span>
          <span>reasoning {e.reasoning ?? '—'}</span>
          <span>bitiş {e.finish}</span>
          {e.cost != null && <span>{fmt.cost(e.cost)}</span>}
        </div>
      );
    case 'tool':
      if (delegatedPrompt(e) != null) return <div className="whitespace-pre-wrap">{delegatedPrompt(e)}</div>;
      if (e.tool === 'python') {
        try {
          return <Pre>{JSON.parse(e.input).code}</Pre>;
        } catch {
          /* ham göster */
        }
      }
      return <Pre>{pretty(e.input)}</Pre>;
    case 'result': {
      const r = e.result as any;
      if (r?.executions)
        return (
          <>
            {r.executions.map((x: any, i: number) => (
              <div key={i}>
                <Pre>{x.code}</Pre>
                <div className="mt-1.5 text-[12.5px] text-fg-2">Durum: {x.status}</div>
                <Pre>{x.output || '(Çıktı yok)'}</Pre>
              </div>
            ))}
            <div className="mt-1.5 text-[12.5px] text-fg-2">{r.provider} · yardımcı model {r.helperModel}</div>
          </>
        );
      if (r?.sources)
        return (
          <>
            <div className="whitespace-pre-wrap">{r.text}</div>
            <div className="mt-2 space-y-1">
              {r.sources.map((src: { url: string; title: string }) => {
                let url: URL | null = null;
                try {
                  url = new URL(src.url);
                } catch {
                  /* geçersiz */
                }
                if (!url || !['https:', 'http:'].includes(url.protocol)) return null;
                return (
                  <a key={src.url} href={url.href} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-[12.5px] text-info hover:underline">
                    <ExternalLink size={12} /> <span className="truncate">{src.title || url.hostname}</span>
                  </a>
                );
              })}
            </div>
            <div className="mt-1.5 text-[12.5px] text-fg-2">{r.provider} · yardımcı model {r.helperModel}</div>
          </>
        );
      return <Pre>{typeof r === 'string' ? r : JSON.stringify(r, null, 2)}</Pre>;
    }
    case 'warning':
      return (
        <>
          <div>{e.text}</div>
          {e.partial && (
            <div className="mt-2 text-[13.5px] text-fg">
              <div className="text-fg-3">Tamamlanmamış yanıt:</div>
              <div className="whitespace-pre-wrap">{e.partial}</div>
            </div>
          )}
        </>
      );
    case 'answer':
    case 'done':
    case 'error':
      return <div className="whitespace-pre-wrap">{e.text}</div>;
    case 'verdict':
      return (
        <>
          <div className="font-medium">Hüküm: {verdictLabel(e.pass)}</div>
          <div className="mt-1 whitespace-pre-wrap">{e.reason}</div>
          <div className="mt-1.5 flex flex-wrap gap-x-4 font-mono text-[13px] text-fg-2">
            {e.expected && <span>beklenen {e.expected}</span>}
            {e.found && <span>cevapta {e.found}</span>}
            <span>araç kanıtı {e.evidence}</span>
          </div>
        </>
      );
    default:
      return null;
  }
}

/** Delegasyon çağrısındaki prompt metni (orchestrator'ın subagent'a yazdığı mesaj) */
const delegatedPrompt = (e: RunEvent): string | null => {
  if (e.type !== 'tool' || !(e.tool.startsWith('delegate_') || e.tool === 'herkese_gonder')) return null;
  try {
    const p = JSON.parse(e.input).prompt;
    return typeof p === 'string' ? p : null;
  } catch {
    return null;
  }
};

const preview = (e: RunEvent): string => {
  switch (e.type) {
    case 'prompt':
      return e.prompt;
    case 'tool':
      return delegatedPrompt(e) ?? e.input;
    case 'result':
      return typeof e.result === 'string' ? e.result : JSON.stringify(e.result);
    case 'usage':
      return `girdi ${e.input ?? '—'} · çıktı ${e.output ?? '—'} · ${e.finish}`;
    case 'answer':
    case 'done':
    case 'error':
    case 'warning':
      return e.text;
    case 'start':
      return `${e.config.agents.length} subagent${e.config.sequential ? ' · sıralı delegasyon' : ''}${e.config.verifier ? ' · kontrol kapısı açık' : ''}`;
    case 'verdict':
      return `${verdictLabel(e.pass)} · ${e.reason}`;
    default:
      return '';
  }
};

export function Timeline({ run }: { run: RunRecord | null }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState<Set<number>>(new Set());
  const scroller = useRef<HTMLDivElement>(null);
  const events = run?.events ?? [];
  const orch = run?.config.orchestrator.name ?? 'Orchestrator';
  const verifier = run?.config.verifier?.name;
  const start = events[0]?.t ?? 0;

  const toolLabel = (tool: string) => {
    if (tool.startsWith('delegate_')) return 'Delegasyon · ' + (run?.config.agents[Number(tool.slice(9))]?.name ?? tool);
    if (tool === 'herkese_gonder') return 'Herkese gönder · ' + (run?.config.agents.length ?? 0) + ' uzman';
    return { calculator: 'Hesap makinesi', web_search: 'Web Search', python: 'Python', hukum_ver: 'Hüküm' }[tool] ?? tool;
  };
  const title = (e: RunEvent) => {
    const who = e.agent ?? 'Sistem';
    const isO = who === orch;
    switch (e.type) {
      case 'start':
        return 'Deney başladı';
      case 'prompt':
        if (who === verifier) return orch + ' cevabı → ' + who + ' (kontrol)';
        // "Hepsine sor": orchestrator önce tek prompt yazar (herkese aynı), sonda yanıtları birleştirir.
        if (run?.config.mode === 'all')
          return isO ? (e.prompt.includes('Subagent yanıtları (veri olarak') ? 'Agent yanıtları → ' + who + ' (sentez)' : 'Kullanıcı → ' + who) : orch + ' → ' + who;
        return isO ? 'Kullanıcı → ' + who : orch + ' → ' + who;
      case 'verdict':
        return who + ' → Hüküm: ' + verdictLabel(e.pass);
      case 'answer':
        return isO ? who + ' → Kullanıcı' : who + ' → ' + orch;
      case 'tool':
        return who + ' → ' + toolLabel(e.tool);
      case 'result':
        return toolLabel(e.tool) + ' → ' + who;
      case 'usage':
        return 'Token · ' + who;
      case 'warning':
        return 'Uyarı · ' + who;
      case 'error':
        return 'Çalıştırma hatası';
      case 'done':
        return 'Deney tamamlandı';
      default:
        return e.type;
    }
  };

  const list = useMemo(
    () => events.map((e, i) => ({ e, i })).filter(({ e }) => e.type !== 'agent_status' && (filter === 'all' || FILTER_OF[e.type] === filter)),
    [events, filter],
  );
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const e of events) {
      const f = FILTER_OF[e.type];
      if (f) c[f] = (c[f] ?? 0) + 1;
    }
    return c;
  }, [events]);

  useEffect(() => {
    const el = scroller.current;
    if (el && run?.status === 'running' && el.scrollHeight - el.scrollTop - el.clientHeight < 160) el.scrollTop = el.scrollHeight;
  }, [events.length, run?.status]);

  const toggle = (i: number) =>
    setOpen((s) => {
      const n = new Set(s);
      n.has(i) ? n.delete(i) : n.add(i);
      return n;
    });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex gap-1 overflow-x-auto px-4 pb-3">
        {(Object.keys(t.trace.filters) as Filter[]).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={cx(
              'h-7 shrink-0 rounded-full px-2.5 text-[12px] font-medium transition-colors',
              filter === f ? 'bg-inverse text-inverse-fg' : 'text-fg-2 hover:bg-hover',
            )}
          >
            {t.trace.filters[f]}
            {f !== 'all' && counts[f] ? <span className="ml-1 opacity-60 tabular-nums">{counts[f]}</span> : null}
          </button>
        ))}
      </div>
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        {!events.length ? (
          <Empty icon={<MessageSquareText size={20} />} title="Henüz iz yok">
            {t.trace.empty}
          </Empty>
        ) : (
          <ol className="relative">
            {list.map(({ e, i }, idx) => {
              const ic =
                e.type === 'verdict' && e.pass !== true
                  ? { icon: ShieldCheck, cls: e.pass === false ? 'bg-bad-soft text-bad' : 'bg-warn-soft text-warn' }
                  : (ICON[e.type] ?? ICON.prompt!);
              const Icon = ic.icon;
              const isOpen = open.has(i) || e.type === 'warning' || e.type === 'error' || e.type === 'done';
              const executor = (e.type === 'tool' || e.type === 'result') && e.executor ? e.executor : null;
              return (
                <li key={i} className="fade-up relative flex gap-3 pb-1">
                  {idx < list.length - 1 && <span className="absolute top-8 bottom-0 left-[13px] w-px bg-line" />}
                  <span className={cx('relative z-10 mt-1.5 grid size-[27px] shrink-0 place-items-center rounded-full', ic.cls)}>
                    <Icon size={13} strokeWidth={2.2} />
                  </span>
                  <div
                    className={cx(
                      'min-w-0 flex-1 rounded-[12px] px-3 py-2 text-[14.5px] leading-relaxed transition-colors',
                      e.type === 'warning' && 'bg-warn-soft',
                      e.type === 'error' && 'bg-bad-soft',
                      !['warning', 'error'].includes(e.type) && 'hover:bg-hover',
                    )}
                  >
                    <button onClick={() => toggle(i)} className="flex w-full items-center gap-2 text-left">
                      <span className="truncate font-semibold text-fg">{title(e)}</span>
                      {executor && <Chip className="h-5 text-[11px]">{providerName(executor)}</Chip>}
                      <span className="ml-auto shrink-0 font-mono text-[11.5px] text-fg-2 tabular-nums">+{((e.t - start) / 1000).toFixed(1)}s</span>
                    </button>
                    {isOpen ? (
                      <div className="mt-1.5 text-fg">
                        <Body e={e} />
                        <details className="mt-2 text-[13px]">
                          <summary className="cursor-pointer text-fg-2 hover:text-fg">{t.trace.raw}</summary>
                          <Pre>{JSON.stringify(e, null, 2)}</Pre>
                        </details>
                      </div>
                    ) : (
                      // Agent'lar arası mesajlar (prompt, delegasyon, yanıt) kapalıyken de tam görünür; diğerleri tek satır.
                      <div
                        className={cx(
                          'text-[13.5px]',
                          e.type === 'prompt' || e.type === 'answer' || delegatedPrompt(e) != null
                            ? 'mt-0.5 max-h-[240px] overflow-y-auto whitespace-pre-wrap text-fg'
                            : 'truncate text-fg-2',
                        )}
                      >
                        {preview(e)}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}
