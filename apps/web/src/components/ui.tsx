import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { X } from 'lucide-react';
import type { ProviderId } from '@sandbox/core/shared';

export const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(' ');

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'accent' | 'ghost' | 'soft' | 'danger'; size?: 'sm' | 'md' };
export function Button({ variant = 'soft', size = 'md', className, ...p }: BtnProps) {
  return (
    <button
      {...p}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 rounded-[10px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap',
        size === 'sm' ? 'h-8 px-2.5 text-[13px]' : 'h-9 px-3.5 text-[13px]',
        variant === 'primary' && 'bg-inverse text-inverse-fg hover:opacity-90',
        variant === 'accent' && 'accent-gradient text-white shadow-card hover:brightness-105',
        variant === 'soft' && 'border border-line bg-panel text-fg hover:bg-hover',
        variant === 'ghost' && 'text-fg-2 hover:bg-hover hover:text-fg',
        variant === 'danger' && 'text-bad hover:bg-bad-soft',
        className,
      )}
    />
  );
}

export function IconButton({ label, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      {...p}
      className={cx('grid size-8 place-items-center rounded-[10px] text-fg-2 transition-colors hover:bg-hover hover:text-fg disabled:opacity-40', className)}
    />
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx('rounded-[18px] border border-line bg-panel shadow-card', className)}>{children}</div>;
}

export type Tone = 'neutral' | 'ok' | 'warn' | 'bad' | 'info' | 'accent';
export function Chip({ tone = 'neutral', className, children, dot, live }: { tone?: Tone; className?: string; children: ReactNode; dot?: boolean; live?: boolean }) {
  return (
    <span
      className={cx(
        'inline-flex h-6 items-center gap-1.5 rounded-full px-2 text-[12px] font-medium whitespace-nowrap',
        tone === 'neutral' && 'bg-muted text-fg-2',
        tone === 'ok' && 'bg-ok-soft text-ok',
        tone === 'warn' && 'bg-warn-soft text-warn',
        tone === 'bad' && 'bg-bad-soft text-bad',
        tone === 'info' && 'bg-info-soft text-info',
        tone === 'accent' && 'bg-accent-soft text-accent',
        className,
      )}
    >
      {dot && <span className={cx('size-1.5 rounded-full bg-current', live && 'pulse')} />}
      {children}
    </span>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
  disabled,
}: {
  value: T;
  onChange(v: T): void;
  options: Array<{ value: T; label: ReactNode; title?: string; disabled?: boolean }>;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <div role="radiogroup" className={cx('inline-flex rounded-[11px] bg-muted p-0.5', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          title={o.title}
          disabled={disabled || o.disabled}
          onClick={() => onChange(o.value)}
          className={cx(
            'h-7 flex-1 rounded-[9px] px-2.5 text-[12.5px] font-medium whitespace-nowrap transition-all disabled:opacity-40',
            value === o.value ? 'bg-panel text-fg shadow-card' : 'text-fg-2 hover:text-fg',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[12px] font-medium text-fg-2">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-[12px] text-fg-3">{hint}</span>}
    </label>
  );
}

export const inputCls =
  'w-full rounded-[10px] border border-line bg-panel px-3 py-2 text-[13.5px] text-fg placeholder:text-fg-3 outline-none transition-colors focus:border-line-strong focus:ring-4 focus:ring-[color-mix(in_oklab,var(--accent)_14%,transparent)] disabled:opacity-60';

export function Switch({ checked, onChange, disabled, label }: { checked: boolean; onChange(v: boolean): void; disabled?: boolean; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx('relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-40', checked ? 'bg-inverse' : 'bg-line-strong')}
    >
      <span className={cx('absolute top-0.5 size-4 rounded-full bg-panel shadow transition-all', checked ? 'left-[18px]' : 'left-0.5')} />
    </button>
  );
}

const PROVIDER_STYLE: Record<ProviderId, { letter: string; cls: string; name: string }> = {
  anthropic: { letter: 'A', cls: 'bg-[#e9d9c8] text-[#8a4b2a] dark:bg-[#3a2a1f] dark:text-[#f0b48f]', name: 'Anthropic' },
  openai: { letter: 'O', cls: 'bg-[#e4e4e7] text-[#18181b] dark:bg-[#2a2b30] dark:text-[#e4e4e7]', name: 'OpenAI' },
  mock: { letter: 'D', cls: 'bg-info-soft text-info', name: 'Demo' },
};
export const providerName = (p: ProviderId) => PROVIDER_STYLE[p].name;

export function ProviderMark({ provider, size = 'md' }: { provider: ProviderId; size?: 'sm' | 'md' | 'lg' }) {
  const s = PROVIDER_STYLE[provider];
  return (
    <span
      title={s.name}
      className={cx(
        'grid shrink-0 place-items-center rounded-[8px] font-semibold',
        size === 'sm' && 'size-5 text-[10px] rounded-[6px]',
        size === 'md' && 'size-7 text-[12px]',
        size === 'lg' && 'size-10 text-[15px] rounded-[12px]',
        s.cls,
      )}
    >
      {s.letter}
    </span>
  );
}

export function Drawer({ open, onClose, title, children, footer, wide }: { open: boolean; onClose(): void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const on = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 isolate grid place-items-center p-4">
      <div aria-hidden className="absolute inset-0 z-0 bg-black/30" onClick={onClose} />
      <aside
        role="dialog"
        aria-modal
        className={cx('pop-in relative z-10 flex max-h-[min(860px,calc(100vh-32px))] flex-col rounded-[20px] border border-line bg-panel shadow-pop', wide ? 'w-[min(1080px,calc(100vw-32px))]' : 'w-[min(560px,calc(100vw-32px))]')}
      >
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="text-[15px] font-semibold">{title}</div>
          <IconButton label="Kapat" onClick={onClose}>
            <X size={16} />
          </IconButton>
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
        {footer && <footer className="border-t border-line px-5 py-3">{footer}</footer>}
      </aside>
    </div>
  );
}

export function Empty({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      <div className="grid size-11 place-items-center rounded-[14px] bg-muted text-fg-3">{icon}</div>
      <div className="text-[14px] font-medium">{title}</div>
      {children && <div className="max-w-[320px] text-[13px] text-fg-3">{children}</div>}
    </div>
  );
}

export function PageHeader({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[22px] font-semibold tracking-[-0.01em]">{title}</h1>
        {sub && <p className="mt-1 max-w-[640px] text-[13.5px] text-fg-2">{sub}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}

export const fmt = {
  num: (n: number) => n.toLocaleString('tr-TR'),
  cost: (n: number | undefined | null) => (n == null ? '—' : n === 0 ? '$0' : n < 0.01 ? '<$0.01' : '$' + n.toFixed(n < 1 ? 3 : 2)),
  date: (t: number) => new Date(t).toLocaleString('tr-TR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }),
};
