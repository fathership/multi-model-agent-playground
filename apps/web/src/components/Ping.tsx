import { useEffect, useId, useRef, useState } from 'react';

/** Ping: AInable.studio ekibinin robotu. Boştayken arada göz kırpar, çalışırken gözlerini kısar. */
export type PingEyes = 'bakar' | 'kirpar' | 'goz-kirpar' | 'yan-bakar' | 'havali' | 'zorlanir' | 'mutlu' | 'sasirir';
export type PingStatus = 'running' | 'done' | 'error' | 'stopped' | null | undefined;

const INK = '#1B1A17';
const line = { fill: 'none', stroke: INK, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

function Eyes({ eyes, id }: { eyes: PingEyes; id: string }) {
  switch (eyes) {
    case 'kirpar':
      return (
        <>
          <path d="M-28.3 7L-16.18 7" {...line} strokeWidth={2.99} />
          <path d="M16.18 7L28.3 7" {...line} strokeWidth={2.99} />
        </>
      );
    case 'goz-kirpar':
      return (
        <>
          <path d="M-27.69 8.52C-26.95 6.13 -24.74 4.5 -22.24 4.5C-19.74 4.5 -17.53 6.13 -16.79 8.52" {...line} strokeWidth={3.56} />
          <circle cx={22.24} cy={7} r={7.13} fill={INK} />
        </>
      );
    case 'mutlu':
      return (
        <>
          <path d="M-27.69 8.52C-26.95 6.13 -24.74 4.5 -22.24 4.5C-19.74 4.5 -17.53 6.13 -16.79 8.52" {...line} strokeWidth={3.56} />
          <path d="M16.79 8.52C17.53 6.13 19.74 4.5 22.24 4.5C24.74 4.5 26.95 6.13 27.69 8.52" {...line} strokeWidth={3.56} />
        </>
      );
    case 'zorlanir':
      return (
        <>
          <path d="M-27.23 1.65L-18.32 7L-27.23 12.35" {...line} strokeWidth={3.56} />
          <path d="M27.23 1.65L18.32 7L27.23 12.35" {...line} strokeWidth={3.56} />
        </>
      );
    case 'sasirir':
      return (
        <>
          <circle cx={-22.24} cy={7} r={9.41} fill={INK} />
          <circle cx={22.24} cy={7} r={9.41} fill={INK} />
        </>
      );
    case 'yan-bakar':
      return (
        <>
          <circle cx={-15.69} cy={7.28} r={7.13} fill={INK} />
          <circle cx={28.8} cy={7.28} r={7.13} fill={INK} />
        </>
      );
    case 'havali':
      // Göz kısma: gözlerin yalnızca alt yarısı dolu
      return (
        <>
          <clipPath id={id + 'l'}>
            <circle cx={-25.35} cy={7} r={7.13} />
          </clipPath>
          <clipPath id={id + 'r'}>
            <circle cx={19.14} cy={7} r={7.13} />
          </clipPath>
          <rect x={-33.48} y={6.43} width={16.26} height={8.7} fill={INK} clipPath={`url(#${id}l)`} />
          <rect x={11.01} y={6.43} width={16.26} height={8.7} fill={INK} clipPath={`url(#${id}r)`} />
        </>
      );
    default:
      return (
        <>
          <circle cx={-22.24} cy={7} r={7.13} fill={INK} />
          <circle cx={22.24} cy={7} r={7.13} fill={INK} />
        </>
      );
  }
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Göz durumunu yönetir: boşta rastgele kırpma/bakınma, çalışırken kısma, bitince kısa tepki. */
function usePingEyes(status: PingStatus, hover: boolean, still: boolean): PingEyes {
  const [eyes, setEyes] = useState<PingEyes>('bakar');
  const [reaction, setReaction] = useState<PingEyes | null>(null);
  const prev = useRef<PingStatus>(status);
  const busy = status === 'running';

  // Çalışma bitince kısa tepki: başarıda mutlu, hatada şaşkın
  useEffect(() => {
    const was = prev.current;
    prev.current = status;
    if (was !== 'running' || status === 'running') return;
    const r = status === 'done' ? 'mutlu' : status === 'error' ? 'sasirir' : null;
    if (!r) return;
    setReaction(r);
    const t = setTimeout(() => setReaction(null), 2600);
    return () => clearTimeout(t);
  }, [status]);

  useEffect(() => {
    if (still || reduced()) {
      setEyes(busy ? 'havali' : 'bakar');
      return;
    }
    let alive = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (fn: () => void, ms: number) => timers.push(setTimeout(() => alive && fn(), ms));
    const base: PingEyes = busy ? 'havali' : 'bakar';
    setEyes(base);
    const tick = () => {
      const roll = Math.random();
      if (busy) {
        // Çalışırken: çoğunlukla kısık göz, arada zorlanma ya da kırpma
        if (roll < 0.35) {
          setEyes('zorlanir');
          later(() => setEyes(base), rand(500, 900));
        } else {
          setEyes('kirpar');
          later(() => setEyes(base), 130);
        }
        later(tick, rand(1800, 3600));
        return;
      }
      if (roll < 0.12) {
        setEyes('goz-kirpar');
        later(() => setEyes(base), 380);
      } else if (roll < 0.24) {
        setEyes('yan-bakar');
        later(() => setEyes(base), rand(700, 1300));
      } else if (roll < 0.4) {
        // Çift kırpma
        setEyes('kirpar');
        later(() => setEyes(base), 120);
        later(() => setEyes('kirpar'), 260);
        later(() => setEyes(base), 380);
      } else {
        setEyes('kirpar');
        later(() => setEyes(base), 140);
      }
      later(tick, rand(2400, 6000));
    };
    later(tick, rand(800, 2400));
    return () => {
      alive = false;
      timers.forEach(clearTimeout);
    };
  }, [busy, still]);

  if (reaction) return reaction;
  if (hover && !busy) return 'mutlu';
  return eyes;
}

export function Ping({
  className,
  status,
  hover = false,
  still = false,
  eyes: forced,
  title,
}: {
  className?: string;
  status?: PingStatus;
  /** Üzerine gelince mutlu */
  hover?: boolean;
  /** Animasyonsuz */
  still?: boolean;
  /** Sabit göz (animasyonu kapatır) */
  eyes?: PingEyes;
  title?: string;
}) {
  const id = useId().replace(/:/g, '');
  const live = usePingEyes(status, hover, still || !!forced);
  const eyes = forced ?? live;
  return (
    <svg viewBox="-66 -80 132 134" className={className} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <defs>
        <clipPath id={id + 'v'}>
          <rect x={-34.5} y={-2.5} width={69} height={19} rx={9.5} />
        </clipPath>
      </defs>
      <circle r={50} fill="#8FB7E0" stroke={INK} strokeWidth={2.6} />
      <path d="M21 -45Q24 -62.5 34.89 -70" {...line} strokeWidth={2.6} />
      <circle cx={34.89} cy={-70} r={6} fill="#F4CB60" stroke={INK} strokeWidth={2.6} />
      <path d="M-10 -31L-10 -19M0 -34L0 -16M10 -31L10 -19" {...line} strokeWidth={4.5} />
      <rect x={-36.5} y={-4.5} width={73} height={23} rx={11.5} fill="#F7F3EC" stroke={INK} strokeWidth={2.6} />
      <rect x={-33.75} y={-1.75} width={67.5} height={17.5} rx={8.75} {...line} strokeWidth={1.3} />
      <g clipPath={`url(#${id}v)`}>
        <Eyes eyes={eyes} id={id} />
      </g>
    </svg>
  );
}
