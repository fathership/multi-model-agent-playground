import { RotateCcw } from 'lucide-react';
import { DEFAULT_GUIDES, type GuideKey, type Mode } from '@sandbox/core/shared';
import { cx, inputCls } from './ui';

export type Guides = Partial<Record<GuideKey, string>>;

const LABEL: Record<GuideKey, string> = {
  delegate: 'Delegasyon kılavuzu',
  sequential: 'Sıralı delegasyon eki',
  broadcast: '“Hepsine sor” kılavuzu',
};

/** Bu ekipte orchestrator'ın sistem talimatına hangi kılavuzlar eklenir? (Uzmansız ekipte hiçbiri.) */
export const guideKeys = (mode: Mode, sequential: boolean | undefined, agents: number): GuideKey[] =>
  !agents ? [] : mode === 'all' ? ['broadcast'] : sequential ? ['delegate', 'sequential'] : ['delegate'];

/** Çalıştırmaya yalnızca varsayılandan farklı olan kılavuzlar gider. */
export function customGuides(g: Guides | undefined): Guides | undefined {
  const out: Guides = {};
  for (const k of Object.keys(DEFAULT_GUIDES) as GuideKey[]) {
    const v = g?.[k]?.trim();
    if (v && v !== DEFAULT_GUIDES[k]) out[k] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Orchestrator penceresinde: talimatın altına otomatik eklenen kılavuzlar, düzenlenebilir ve varsayılana döndürülebilir. */
export function GuideEditor({
  keys,
  guides,
  onChange,
  disabled,
}: {
  keys: GuideKey[];
  guides: Guides | undefined;
  onChange(g: Guides | undefined): void;
  disabled?: boolean;
}) {
  if (!keys.length) return null;
  // Taslakta ham metin tutulur (yazarken silinebilsin); çalıştırmaya customGuides ile yalnızca farklı olanlar gider.
  const set = (k: GuideKey, v: string | undefined) => {
    const next: Guides = { ...guides };
    if (v === undefined) delete next[k];
    else next[k] = v;
    onChange(Object.keys(next).length ? next : undefined);
  };
  return (
    <div>
      <div className="mb-1 text-[12px] font-medium text-fg-2">Otomatik eklenen kılavuz</div>
      <p className="mb-2 text-[12px] text-fg-3">
        Bu metin yukarıdaki talimatın altına eklenir ve modele birlikte gider. Uzmanlara nasıl görev verileceğini anlatır; değiştirip etkisini izde görebilirsin.
      </p>
      <div className="space-y-3">
        {keys.map((k) => {
          const raw = guides?.[k];
          const custom = raw !== undefined && raw.trim() !== DEFAULT_GUIDES[k];
          return (
            <div key={k}>
              <div className="mb-1 flex items-center gap-2 text-[12.5px] font-medium">
                {LABEL[k]}
                {custom && <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-normal text-fg-2">düzenlendi</span>}
                {custom && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => set(k, undefined)}
                    className="ml-auto inline-flex items-center gap-1 text-[12px] font-normal text-fg-2 hover:text-fg disabled:opacity-45"
                  >
                    <RotateCcw size={12} /> Varsayılana dön
                  </button>
                )}
              </div>
              <textarea
                aria-label={LABEL[k]}
                disabled={disabled}
                maxLength={4000}
                className={cx(inputCls, 'min-h-[96px] text-[12.5px] leading-relaxed')}
                value={raw ?? DEFAULT_GUIDES[k]}
                onChange={(e) => set(k, e.target.value)}
              />
              {raw !== undefined && !raw.trim() && <p className="mt-1 text-[12px] text-fg-3">Boş bırakılırsa varsayılan kılavuz kullanılır.</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
