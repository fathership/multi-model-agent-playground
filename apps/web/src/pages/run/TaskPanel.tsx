import { Ping } from '../../components/Ping';
import { useEffect, useRef } from 'react';
import { ArrowRight, ArrowUp, Copy, Download, LayoutGrid, RotateCcw, ShieldCheck, ShieldQuestion, ShieldX, Square, TriangleAlert } from 'lucide-react';
import type { Verdict } from '@sandbox/core/shared';
import { t } from '../../i18n';
import { useStore } from '../../store';
import { download } from '../../history';
import type { RunView } from '../../runView';
import { Button, Chip, cx, fmt, IconButton, Segmented, Switch } from '../../components/ui';

function greeting() {
  const h = new Date().getHours();
  return h < 6 ? 'İyi geceler' : h < 12 ? 'Günaydın' : h < 18 ? 'İyi günler' : 'İyi akşamlar';
}

function Composer({ compact }: { compact?: boolean }) {
  const s = useStore();
  const ref = useRef<HTMLTextAreaElement>(null);
  const scenario = s.scenarios.find((x) => x.id === s.draft.scenarioId);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 260) + 'px';
  }, [s.draft.question]);
  return (
    <div className="rounded-[18px] border border-line bg-panel shadow-card transition-shadow focus-within:border-line-strong focus-within:shadow-pop">
      <textarea
        ref={ref}
        value={s.draft.question}
        disabled={s.running}
        onChange={(e) => s.setDraft((d) => ({ ...d, question: e.target.value }))}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            s.startRun();
          }
        }}
        placeholder={t.task.placeholder}
        rows={compact ? 2 : 3}
        aria-label="Görev / soru"
        className="block w-full resize-none bg-transparent px-4 pt-3.5 pb-1 text-[14.5px] leading-relaxed outline-none placeholder:text-fg-3 disabled:text-fg-2"
      />
      <div className="flex flex-wrap items-center gap-2 px-3 pt-1 pb-3">
        <Segmented
          value={s.draft.mode}
          disabled={s.running}
          onChange={(mode) => s.setDraft((d) => ({ ...d, mode }))}
          options={[
            { value: 'all', label: t.mode.all, title: t.mode.allHelp },
            { value: 'auto', label: t.mode.auto, title: t.mode.autoHelp },
          ]}
        />
        {s.draft.mode === 'auto' && (
          <label
            title="Orchestrator her turda yalnızca bir agent’a görev verir ve cevabını bekler; sonraki agent’a önceki sonucu aktarabilir."
            className={cx(
              'inline-flex h-8 items-center gap-2 rounded-[10px] px-2.5 text-[12.5px]',
              s.running ? 'opacity-50' : 'hover:bg-hover',
              s.draft.sequential ? 'text-fg' : 'text-fg-2',
            )}
          >
            <Switch
              label="Sıralı delegasyon"
              checked={!!s.draft.sequential}
              disabled={s.running}
              onChange={(v) => s.setDraft((d) => ({ ...d, sequential: v }))}
            />
            Sıralı
          </label>
        )}
        <button
          onClick={() => s.setRoute('scenarios')}
          disabled={s.running}
          className="inline-flex h-8 items-center gap-1.5 rounded-[10px] px-2.5 text-[12.5px] text-fg-2 hover:bg-hover hover:text-fg"
        >
          <LayoutGrid size={14} /> {scenario?.title ?? 'Senaryo seç'}
        </button>
        <div className="ml-auto flex items-center gap-2">
        <span className="text-[12px] whitespace-nowrap text-fg-3 max-lg:hidden">
          {s.draft.agents.length} agent · {s.draft.mode === 'all' ? 'paralel' : s.draft.sequential ? 'sıralı delegasyon' : 'delegasyon'}
        </span>
        {s.running ? (
          <button
            onClick={s.stopRun}
            aria-label={t.task.stop}
            title={t.task.stop}
            className="grid size-9 place-items-center rounded-full bg-inverse text-inverse-fg hover:opacity-90"
          >
            <Square size={13} fill="currentColor" />
          </button>
        ) : (
          <button
            onClick={s.startRun}
            disabled={!s.draft.question.trim()}
            aria-label={t.task.run}
            title={`${t.task.run} (⌘/Ctrl + Enter)`}
            className="accent-gradient grid size-9 place-items-center rounded-full text-white shadow-card transition hover:brightness-105 disabled:opacity-40"
          >
            <ArrowUp size={17} strokeWidth={2.4} />
          </button>
        )}
        </div>
      </div>
    </div>
  );
}

export function TaskPanel({ v }: { v: RunView }) {
  const s = useStore();
  const run = s.current;
  const scenario = s.scenarios.find((x) => x.id === s.draft.scenarioId);

  if (!run) {
    return (
      <div className="relative flex h-full flex-col overflow-y-auto">
        <div className="accent-glow pointer-events-none absolute inset-0 opacity-80" />
        <div className="relative mx-auto flex w-full max-w-[720px] flex-1 flex-col justify-center px-6 py-10">
          <div className="mb-8 flex flex-col items-center text-center">
            <Ping className="mb-6 size-16" />
            <h1 className="text-[28px] font-semibold tracking-[-0.02em]">{greeting()}. {t.task.greeting}</h1>
            <p className="mt-2 max-w-[460px] text-[14px] text-fg-2">{t.task.sub}</p>
          </div>
          <Composer />
          {!!scenario?.suggestions.length && (
            <ul className="mt-5 space-y-0.5">
              {scenario.suggestions.map((q) => (
                <li key={q}>
                  <button
                    onClick={() => s.setDraft((d) => ({ ...d, question: q }))}
                    className="flex w-full items-center gap-3 rounded-[12px] px-3 py-2 text-left text-[13.5px] text-fg-2 hover:bg-panel/70 hover:text-fg"
                  >
                    <ArrowRight size={14} className="shrink-0 text-fg-3" /> <span className="truncate">{q}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    );
  }

  const running = run.status === 'running';
  const statusChip =
    run.status === 'running' ? (
      <Chip tone="accent" dot live>Çalışıyor</Chip>
    ) : run.status === 'done' ? (
      <Chip tone={v.warnings ? 'warn' : 'ok'} dot>{v.warnings ? 'Uyarılarla tamamlandı' : 'Tamamlandı'}</Chip>
    ) : run.status === 'stopped' ? (
      <Chip tone="neutral" dot>Durduruldu</Chip>
    ) : (
      <Chip tone="bad" dot>Tamamlanamadı</Chip>
    );

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-[760px] space-y-6 px-5 py-6">
        <div className="flex items-center gap-2">
          {statusChip}
          <span className="text-[12px] text-fg-3">{fmt.date(run.startedAt)}</span>
          <div className="flex-1" />
          {running ? (
            <Button size="sm" variant="soft" onClick={s.stopRun} disabled={s.stopping} title="Çalışan tüm agent’ları ve ücretli çağrıları durdur (Esc)">
              <Square size={11} fill="currentColor" /> {s.stopping ? 'Durduruluyor…' : t.task.stop}
            </Button>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => s.setCurrent(null)}>
              <RotateCcw size={14} /> {t.task.newRun}
            </Button>
          )}
        </div>

        {/* Kullanıcının sorusu */}
        <div className="flex justify-end">
          <div className="max-w-[85%] rounded-[18px] rounded-br-[6px] bg-panel px-4 py-3 text-[14.5px] leading-relaxed whitespace-pre-wrap shadow-card">{run.question}</div>
        </div>

        {/* Tek nihai cevap: orchestrator */}
        <div className="flex gap-3">
          <Ping className="mt-0.5 size-7 shrink-0" status={run.status} />
          <div className="min-w-0 flex-1">
            <div className="mb-1.5 flex items-center gap-2">
              <span className="text-[12.5px] font-medium text-fg-2">{run.config.orchestrator.name}</span>
              <span className="text-[11.5px] text-fg-3">{s.modelInfo(run.config.orchestrator.model)?.label ?? run.config.orchestrator.model}</span>
              <div className="flex-1" />
              <IconButton label={t.task.copy} disabled={!v.final} onClick={() => v.final && navigator.clipboard.writeText(v.final).then(() => s.notify('Kopyalandı.', 'ok'))}>
                <Copy size={14} />
              </IconButton>
              <IconButton label={t.task.export} disabled={running} onClick={() => download('agent-deneyi.json', run.events)}>
                <Download size={14} />
              </IconButton>
            </div>
            <div className="text-[14.5px] leading-[1.7] whitespace-pre-wrap">
              {v.final ? (
                v.final
              ) : v.error ? (
                <div className="flex gap-2 rounded-[14px] bg-bad-soft px-4 py-3 text-bad">
                  <TriangleAlert size={17} className="mt-1 shrink-0" />
                  <div>
                    {v.error}
                    <div className="mt-1 text-[13px] text-fg-2">Ayrıntılar sağdaki iz panelinde.</div>
                  </div>
                </div>
              ) : (
                <div className="space-y-2 pt-1">
                  {[92, 76, 58].map((w) => (
                    <div key={w} className="pulse h-3 rounded-full bg-muted" style={{ width: w + '%' }} />
                  ))}
                  <div className="pt-1 text-[12.5px] text-fg-3">
                    {v.verdict === 'checking'
                      ? `Cevap hazır · ${run.config.verifier?.name ?? 'Kontrolcü'} doğruluyor`
                      : `${run.config.agents.length} agent çalışıyor · ilerleme sağda`}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {v.verdict && v.verdict !== 'checking' && <VerdictCard verdict={v.verdict} name={run.config.verifier?.name ?? 'Kontrolcü'} />}

        {!running && <Composer compact />}
      </div>
    </div>
  );
}

export function VerdictCard({ verdict, name }: { verdict: Verdict; name: string }) {
  const tone = verdict.pass === true ? 'ok' : verdict.pass === false ? 'bad' : 'warn';
  const Icon = verdict.pass === true ? ShieldCheck : verdict.pass === false ? ShieldX : ShieldQuestion;
  const label = verdict.pass === true ? 'Kontrolden geçti' : verdict.pass === false ? 'Kontrolden geçmedi' : 'Doğrulanamadı';
  return (
    <div
      className={cx(
        'ml-9 flex gap-3 rounded-[14px] border px-4 py-3',
        tone === 'ok' && 'border-ok/30 bg-ok-soft',
        tone === 'bad' && 'border-bad/30 bg-bad-soft',
        tone === 'warn' && 'border-warn/30 bg-warn-soft',
      )}
    >
      <Icon size={18} className={cx('mt-0.5 shrink-0', tone === 'ok' ? 'text-ok' : tone === 'bad' ? 'text-bad' : 'text-warn')} />
      <div className="min-w-0 text-[13.5px] leading-relaxed">
        <div className="flex flex-wrap items-center gap-x-2">
          <span className={cx('font-semibold', tone === 'ok' ? 'text-ok' : tone === 'bad' ? 'text-bad' : 'text-warn')}>{label}</span>
          <span className="text-[12px] text-fg-2">
            {name} · {verdict.evidence ? `${verdict.evidence} araç kanıtı` : 'araç kanıtı yok'}
          </span>
        </div>
        <div className="mt-0.5 text-fg">{verdict.reason}</div>
        {(verdict.expected || verdict.found) && (
          <div className="mt-1.5 flex flex-wrap gap-x-4 font-mono text-[12.5px] text-fg-2">
            {verdict.expected && <span>beklenen: {verdict.expected}</span>}
            {verdict.found && <span>cevapta: {verdict.found}</span>}
          </div>
        )}
      </div>
    </div>
  );
}
