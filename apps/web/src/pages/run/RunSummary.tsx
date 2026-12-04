import { useState } from 'react';
import { Check, ChevronDown, X } from 'lucide-react';
import { t } from '../../i18n';
import { useStore } from '../../store';
import type { RunView } from '../../runView';
import type { RunRecord } from '../../history';
import { cx, fmt, ProviderMark } from '../../components/ui';
import type { ProviderId } from '@sandbox/core/shared';

function Stepper({ v, running }: { v: RunView; running: boolean }) {
  return (
    <ol className="flex items-start" aria-label="İlerleme">
      {t.steps.map((label, i) => {
        const done = v.stage > i || v.stage === 3;
        const active = v.stage === i && running;
        const failed = v.failed && v.stage === i;
        return (
          <li key={label} className="flex flex-1 flex-col gap-1.5 last:flex-none">
            <div className="flex items-center">
              <span
                className={cx(
                  'grid size-5 shrink-0 place-items-center rounded-full border text-[10px]',
                  failed ? 'border-bad bg-bad text-white' : done ? 'border-ok bg-ok text-white dark:text-black' : active ? 'border-accent text-accent' : 'border-line-strong text-fg-3',
                )}
              >
                {failed ? <X size={11} /> : done ? <Check size={11} strokeWidth={3} /> : active ? <span className="pulse size-1.5 rounded-full bg-accent" /> : i + 1}
              </span>
              {i < 3 && <span className={cx('mx-1.5 h-px flex-1 border-t border-dashed', done ? 'border-ok' : 'border-line-strong')} />}
            </div>
            <span className={cx('pr-1 text-[11px] leading-tight', done || active ? 'text-fg' : 'text-fg-3')}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'warn' }) {
  return (
    <div className="min-w-0">
      <div className="text-[10.5px] tracking-wide text-fg-3 uppercase">{label}</div>
      <div className={cx('mt-0.5 truncate text-[17px] font-medium tracking-[-0.02em] tabular-nums', tone === 'warn' && 'text-warn')}>{value}</div>
    </div>
  );
}

function Answers({ v }: { v: RunView }) {
  const s = useStore();
  const [open, setOpen] = useState<string | null>(null);
  if (!v.answers.length) return null;
  return (
    <div className="mt-3 border-t border-line pt-2">
      <div className="px-1 pb-1 text-[11.5px] font-medium text-fg-3">{t.task.answers} · {v.answers.length}</div>
      <div className="max-h-[220px] overflow-y-auto">
        {v.answers.map((a, i) => {
          const key = a.agent + i;
          return (
            <div key={key} className="rounded-[10px] hover:bg-hover">
              <button onClick={() => setOpen(open === key ? null : key)} className="flex w-full items-center gap-2 px-2 py-1.5 text-left">
                <ProviderMark provider={(a.provider ?? 'mock') as ProviderId} size="sm" />
                <span className="text-[12.5px] font-medium whitespace-nowrap">{a.agent}</span>
                <span className="truncate text-[11.5px] text-fg-3">{s.modelInfo(a.model ?? '')?.label ?? a.model}</span>
                <ChevronDown size={13} className={cx('ml-auto shrink-0 text-fg-3 transition-transform', open === key && 'rotate-180')} />
              </button>
              {open === key && <div className="fade-up px-2 pb-2 pl-9 text-[12.5px] leading-relaxed whitespace-pre-wrap text-fg-2">{a.text}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** İz panelinin üstündeki performans kartı: ilerleme, istatistikler, agent yanıtları. */
export function RunSummary({ v, run: given }: { v: RunView; /** Verilmezse Sandbox'ın güncel çalıştırması */ run?: RunRecord | null }) {
  const s = useStore();
  const run = given === undefined ? s.current : given;
  if (!run) return null;
  const running = run.status === 'running';
  return (
    <div className="mx-4 mb-3 rounded-[14px] border border-line bg-panel-2 p-3.5">
      <Stepper v={v} running={running} />
      <div className="mt-3.5 grid grid-cols-4 gap-3 border-t border-line pt-3">
        <Stat label={t.stats.tokens} value={fmt.num(v.tokens)} />
        <Stat label={t.stats.seconds} value={v.seconds.toFixed(1) + ' sn'} />
        <Stat label={t.stats.warnings} value={String(v.warnings)} tone={v.warnings ? 'warn' : undefined} />
        <Stat label="Maliyet" value={fmt.cost(v.cost)} />
      </div>
      <Answers v={v} />
    </div>
  );
}
