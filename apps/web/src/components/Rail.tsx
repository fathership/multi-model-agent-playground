import { useState } from 'react';
import { Ping, type PingStatus } from './Ping';
import { Cable, History, LayoutGrid, Moon, Play, Settings, Sun, SunMoon, Users } from 'lucide-react';
import { t } from '../i18n';
import { useStore, type Route, type ThemePref } from '../store';
import { cx } from './ui';

const ITEMS: Array<{ id: Route; icon: typeof Play }> = [
  { id: 'run', icon: Play },
  { id: 'teams', icon: Users },
  { id: 'scenarios', icon: LayoutGrid },
  { id: 'history', icon: History },
  { id: 'connections', icon: Cable },
  { id: 'settings', icon: Settings },
];

const NEXT: Record<ThemePref, ThemePref> = { system: 'light', light: 'dark', dark: 'system' };
const THEME_ICON = { system: SunMoon, light: Sun, dark: Moon };

/** Ping (AInable.studio robotu): boştayken göz kırpar, çalışırken gözlerini kısar. */
/** Ping: tıklayınca ana ekrana döner; üzerine gelince "designed by AInable.studio" ve mutlu göz. */
export function Logo({ className, status, onClick }: { className?: string; status?: PingStatus; onClick(): void }) {
  const [hover, setHover] = useState(false);
  return (
    <button
      type="button"
      onClick={onClick}
      title="designed by AInable.studio"
      aria-label="Ana ekran"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      className={cx('group relative block size-10 rounded-full', className)}
    >
      <Ping status={status} hover={hover} className="size-10" />
      <span className="pointer-events-none absolute left-[52px] top-1/2 z-50 hidden -translate-y-1/2 rounded-md bg-inverse px-2 py-1 text-[12px] whitespace-nowrap text-inverse-fg opacity-0 shadow-pop transition-opacity group-hover:opacity-100 md:block">
        designed by AInable.studio
      </span>
    </button>
  );
}

export function Rail() {
  const s = useStore();
  const ThemeIcon = THEME_ICON[s.themePref];
  const live = s.connected.filter((p) => p !== 'mock');
  return (
    <nav
      aria-label="Ana menü"
      className="flex shrink-0 items-center gap-1 border-line bg-panel px-2 max-md:order-last max-md:h-14 max-md:justify-around max-md:border-t md:w-[68px] md:flex-col md:border-r md:py-4"
    >
      <Logo className="mb-5 max-md:hidden" status={s.current?.status} onClick={() => s.setRoute('run')} />
      {ITEMS.map(({ id, icon: Icon }) => (
        <button
          key={id}
          onClick={() => s.setRoute(id)}
          aria-current={s.route === id ? 'page' : undefined}
          title={t.nav[id]}
          className={cx(
            'group relative grid size-10 place-items-center rounded-[12px] transition-colors',
            s.route === id ? 'bg-inverse text-inverse-fg' : 'text-fg-2 hover:bg-hover hover:text-fg',
          )}
        >
          <Icon size={18} strokeWidth={1.8} />
          {id === 'connections' && (
            <span className={cx('absolute top-1.5 right-1.5 size-2 rounded-full ring-2 ring-panel', live.length ? 'bg-ok' : 'bg-warn')} />
          )}
          {id === 'run' && s.running && <span className="pulse absolute top-1.5 right-1.5 size-2 rounded-full bg-accent ring-2 ring-panel" />}
          <span className="pointer-events-none absolute left-[52px] z-50 hidden rounded-md bg-inverse px-2 py-1 text-[12px] whitespace-nowrap text-inverse-fg opacity-0 shadow-pop transition-opacity group-hover:opacity-100 md:block">
            {t.nav[id]}
          </span>
        </button>
      ))}
      <div className="flex-1 max-md:hidden" />
      <button
        onClick={() => s.setThemePref(NEXT[s.themePref])}
        title={`Tema: ${t.theme[s.themePref]}`}
        className="grid size-10 place-items-center rounded-[12px] text-fg-2 hover:bg-hover hover:text-fg max-md:hidden"
      >
        <ThemeIcon size={18} strokeWidth={1.8} />
      </button>
    </nav>
  );
}
