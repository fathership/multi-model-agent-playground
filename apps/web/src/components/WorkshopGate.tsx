import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Button } from './ui';
import { Ping } from './Ping';
import { workshopCode } from '../net';

/** Workshop giriş sayfası: AInable markası, Ping ve kod kutusu. Kod doğrulanınca saklanır ve uygulama açılır. */
export function WorkshopGate({ initialCode = '', initialError = null }: { initialCode?: string; initialError?: string | null }) {
  const [code, setCode] = useState(initialCode);
  const [error, setError] = useState<string | null>(initialError);
  const [busy, setBusy] = useState(false);
  const [hover, setHover] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const r = await fetch('/api/access', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error((d as { error?: string }).error || 'Kod doğrulanamadı.');
      workshopCode.set(code);
      location.reload();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };
  return (
    <div className="flex h-full flex-col overflow-auto">
      <main className="grid flex-1 place-items-center p-6">
        <div className="fade-up flex w-full max-w-[420px] flex-col items-center text-center">
          <div onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
            <Ping className="size-28" hover={hover} status={busy ? 'running' : error ? 'error' : undefined} title="Ping" />
          </div>
          <h1 className="mt-6 text-[26px] font-semibold tracking-[-0.02em] max-sm:text-[22px]">Multi-model Agent Playground</h1>
          <p className="mt-2 max-w-[340px] text-[14px] leading-relaxed text-fg-3">
            Kendi agent ekibini kur, gerçek bir şirketin gelen kutusunda dene, nerede kırıldığını gör.
          </p>
          <form onSubmit={submit} className="mt-7 w-full rounded-[20px] border border-line bg-panel p-5 text-left shadow-card">
            <label htmlFor="workshop-code" className="text-[13px] font-medium">
              Workshop kodu
            </label>
            <div className="mt-2 flex gap-2">
              <input
                id="workshop-code"
                autoFocus
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Sahnedeki kod"
                className="h-11 min-w-0 flex-1 rounded-[12px] border border-line bg-panel px-3 text-[15px]"
              />
              <Button variant="primary" className="h-11 px-4" disabled={busy || !code.trim()} aria-label="Başla">
                Başla <ArrowRight size={15} />
              </Button>
            </div>
            {error ? (
              <p className="mt-2 text-[12.5px] text-bad" role="alert">
                {error}
              </p>
            ) : (
              <p className="mt-2 text-[12.5px] text-fg-3">QR kodu okuttuysan kod kendiliğinden gelir.</p>
            )}
          </form>
        </div>
      </main>
      <footer className="flex items-center justify-center pb-6">
        <a
          href="https://ainable.studio"
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-3 rounded-full px-3 py-2 text-[12.5px] text-fg-3 transition-colors hover:text-fg"
        >
          <img src="/ainable-logotype.svg" alt="AInable.studio" className="h-7 w-auto" draggable={false} />
          <span>designed by AInable.studio</span>
        </a>
      </footer>
    </div>
  );
}
