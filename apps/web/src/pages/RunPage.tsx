import { useEffect, useState } from 'react';
import { Activity, GitBranch, ListTree, Square } from 'lucide-react';
import { t } from '../i18n';
import { useStore } from '../store';
import { view } from '../runView';
import { cx, Segmented } from '../components/ui';
import { TeamPanel } from './run/TeamPanel';
import { TaskPanel } from './run/TaskPanel';
import { Timeline } from './run/Timeline';
import { FlowGraph } from './run/FlowGraph';
import { AgentDrawer } from './run/AgentDrawer';
import { RunSummary } from './run/RunSummary';

type Pane = 'team' | 'task' | 'trace';

export function RunPage() {
  const s = useStore();
  const [now, setNow] = useState(Date.now());
  const [tab, setTab] = useState<'timeline' | 'flow'>('timeline');
  const [pane, setPane] = useState<Pane>('task');
  useEffect(() => {
    if (!s.running) return;
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, [s.running]);
  // Esc: çalışan deneyi durdur (açık bir agent penceresi yoksa; o zaman Esc pencereyi kapatır).
  const { running, editing, stopRun } = s;
  useEffect(() => {
    if (!running) return;
    const on = (e: KeyboardEvent) => e.key === 'Escape' && !editing && stopRun();
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, [running, editing, stopRun]);
  const v = view(s.current, now);

  const panel = 'min-h-0 overflow-hidden rounded-[20px] border border-line bg-panel shadow-card';
  return (
    <div className="flex h-full flex-col gap-3 p-3">
      {/* Dar ekranlar için panel seçici */}
      <Segmented<Pane>
        className="xl:hidden"
        value={pane}
        onChange={setPane}
        options={[
          { value: 'team', label: t.team.title },
          { value: 'task', label: 'Görev' },
          { value: 'trace', label: t.trace.title },
        ]}
      />
      <div className="grid min-h-0 flex-1 gap-3 xl:grid-cols-[300px_minmax(0,1fr)_420px]">
        <section aria-label={t.team.title} className={cx(panel, 'bg-panel-2', pane !== 'team' && 'max-xl:hidden')}>
          <TeamPanel status={s.current ? v.status : {}} />
        </section>
        <section aria-label="Görev" className={cx(panel, 'bg-bg', pane !== 'task' && 'max-xl:hidden')}>
          <TaskPanel v={v} />
        </section>
        <section aria-label={t.trace.title} className={cx(panel, 'flex flex-col', pane !== 'trace' && 'max-xl:hidden')}>
          <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-3">
            <div className="flex items-center gap-2 text-[15px] font-semibold">
              <Activity size={16} className={cx(s.running ? 'text-accent' : 'text-fg-3')} /> {t.trace.title}
              {s.running && (
                <button
                  onClick={s.stopRun}
                  disabled={s.stopping}
                  title="Akışı durdur (Esc)"
                  className="ml-1 inline-flex h-7 items-center gap-1.5 rounded-full bg-bad-soft px-2.5 text-[12px] font-medium text-bad hover:brightness-95 disabled:opacity-60"
                >
                  <Square size={9} fill="currentColor" /> {s.stopping ? 'Durduruluyor…' : 'Durdur'}
                </button>
              )}
            </div>
            <Segmented<'timeline' | 'flow'>
              value={tab}
              onChange={setTab}
              options={[
                { value: 'timeline', label: <span className="flex items-center gap-1.5"><ListTree size={13} />{t.trace.timeline}</span> },
                { value: 'flow', label: <span className="flex items-center gap-1.5"><GitBranch size={13} />{t.trace.flow}</span> },
              ]}
            />
          </div>
          <p className="-mt-1 px-4 pb-3 text-[11.5px] text-fg-3">{t.trace.note}</p>
          <RunSummary v={v} />
          {tab === 'timeline' ? <Timeline run={s.current} /> : <FlowGraph run={s.current} status={v.status} />}
        </section>
      </div>
      {s.editing && <AgentDrawer />}
    </div>
  );
}
