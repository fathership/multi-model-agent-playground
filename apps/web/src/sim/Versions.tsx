import { useEffect, useState } from "react";
import {
  GitCommitHorizontal,
  History,
  RotateCcw,
  Save,
  Sparkles,
} from "lucide-react";
import { useStore } from "../store";
import { Button, Chip, cx, Drawer, inputCls } from "../components/ui";
import { useSim, type SimDraft, type SimVersion } from "./simStore";
import { simApi } from "./simApi";

type Line = { t: "same" | "add" | "del"; s: string };

/** Satır bazlı fark (LCS). Politika ve talimatlar birkaç yüz satırı geçmez. */
export function lineDiff(a: string, b: string): Line[] {
  const x = a.split('\n');
  const y = b.split('\n');
  const n = x.length;
  const m = y.length;
  // L[i*(m+1)+j]: x[i..] ile y[j..] arasındaki en uzun ortak satır dizisi
  const L = new Int32Array((n + 1) * (m + 1));
  const at = (i: number, j: number) => L[i * (m + 1) + j]!;
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) L[i * (m + 1) + j] = x[i] === y[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
  const out: Line[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (x[i] === y[j]) {
      out.push({ t: 'same', s: x[i]! });
      i++;
      j++;
    } else if (at(i + 1, j) >= at(i, j + 1)) out.push({ t: 'del', s: x[i++]! });
    else out.push({ t: 'add', s: y[j++]! });
  }
  while (i < n) out.push({ t: 'del', s: x[i++]! });
  while (j < m) out.push({ t: 'add', s: y[j++]! });
  return out;
}

export function DiffView({
  a,
  b,
  context = 2,
}: {
  a: string;
  b: string;
  context?: number;
}) {
  const d = lineDiff(a, b);
  if (!d.some((l) => l.t !== "same"))
    return <div className="text-[12.5px] text-fg-3">Fark yok.</div>;
  // Değişmeyen uzun blokları kısalt: değişikliğin çevresindeki birkaç satır kalır.
  const near = d.map((_, k) =>
    d
      .slice(Math.max(0, k - context), k + context + 1)
      .some((l) => l.t !== "same"),
  );
  return (
    <div className="overflow-x-auto rounded-[10px] border border-line bg-muted py-1.5 font-mono text-[12px] leading-relaxed">
      {d.map((l, k) =>
        near[k] ? (
          <div
            key={k}
            className={cx(
              "px-3 whitespace-pre-wrap",
              l.t === "add" && "bg-ok-soft text-ok",
              l.t === "del" &&
                "bg-bad-soft text-bad line-through decoration-bad/40",
            )}
          >
            {l.t === "add" ? "+ " : l.t === "del" ? "− " : "  "}
            {l.s || " "}
          </div>
        ) : near[k - 1] ? (
          <div key={k} className="px-3 text-fg-3">
            ⋯
          </div>
        ) : null,
      )}
    </div>
  );
}

/** Ekibi okunabilir düz metne çevirir; sürümler arası fark bu metin üzerinden gösterilir. */
export function teamText(d: SimDraft): string {
  const agent = (role: string, a: SimDraft["orchestrator"]) =>
    [
      `## ${role}: ${a.name} · ${a.model}`,
      a.prompt || "(talimat yok)",
      `Araçlar: ${a.tools.join(", ") || "yok"}`,
      "",
    ].join("\n");
  const guides = Object.entries(d.guides ?? {})
    .filter(([, v]) => v?.trim())
    .map(([k, v]) => `## Kılavuz (${k})\n${v}\n`);
  return [
    `Mod: ${d.mode}${d.sequential ? " · sıralı" : ""}`,
    "",
    agent("Yönetici", d.orchestrator),
    ...d.agents.map((a) => agent("Uzman", a)),
    ...guides,
  ].join("\n");
}

const when = (t: number) =>
  new Date(t).toLocaleString("tr-TR", {
    hour: "2-digit",
    minute: "2-digit",
    day: "numeric",
    month: "short",
  });

export function VersionsDialog({ onClose }: { onClose(): void }) {
  const sim = useSim();
  const [label, setLabel] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const [what, setWhat] = useState<"team" | "policy">("policy");
  const list = [...sim.versions].reverse();
  const dirty = !sim.activeVersion && !!sim.draft && !!sim.world;
  return (
    <Drawer open onClose={onClose} title="Sürümler" wide>
      <p className="text-[13px] leading-relaxed text-fg-2">
        Bir sürüm ekibin tamamını (talimatlar, kılavuzlar, bağlantılar,
        modeller) ve şirket politikasını birlikte kaydeder. Politika önerisi
        uygulanınca sürüm kendiliğinden açılır; talimatları elle değiştirdiysen
        buradan kaydet. Geçmişteki her çalıştırma hangi sürümle yapıldığını
        gösterir.
      </p>
      <div className="mt-4 flex gap-2">
        <input
          className={cx(inputCls, "h-9 flex-1")}
          placeholder={
            dirty
              ? "Ne değişti? (ör. Muhasebe talimatı sıkılaştırıldı)"
              : "Şu anki hâl zaten kayıtlı"
          }
          value={label}
          maxLength={120}
          onChange={(e) => setLabel(e.target.value)}
        />
        <Button
          variant="primary"
          disabled={!dirty}
          onClick={() => {
            sim.saveVersion(label);
            setLabel("");
          }}
        >
          <Save size={14} /> Sürüm kaydet
        </Button>
      </div>
      <div className="mt-5 space-y-2">
        {list.map((v) => {
          const prev = sim.versions.find(
            (p) =>
              p.n < v.n &&
              sim.versions.indexOf(p) === sim.versions.indexOf(v) - 1,
          );
          const active = sim.activeVersion?.n === v.n;
          return (
            <div
              key={v.n}
              className={cx(
                "rounded-[14px] border p-3",
                active ? "border-accent/50 bg-accent-soft/30" : "border-line",
              )}
            >
              <div className="flex flex-wrap items-center gap-2">
                <GitCommitHorizontal size={15} className="text-fg-3" />
                <span className="text-[13.5px] font-semibold">v{v.n}</span>
                <span className="text-[13px]">{v.label}</span>
                {active && (
                  <Chip tone="accent" className="h-5 text-[11px]">
                    şu an
                  </Chip>
                )}
                <span className="ml-auto text-[11.5px] text-fg-3">
                  {when(v.at)}
                </span>
                {prev && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setOpen(open === v.n ? null : v.n)}
                  >
                    <History size={13} />{" "}
                    {open === v.n ? "Kapat" : `v${prev.n} ile fark`}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="soft"
                  disabled={active || sim.running}
                  onClick={() => sim.restoreVersion(v)}
                >
                  <RotateCcw size={13} /> Geri dön
                </Button>
              </div>
              {open === v.n && prev && (
                <div className="mt-3">
                  <div className="mb-2 flex gap-1">
                    {(["policy", "team"] as const).map((k) => (
                      <button
                        key={k}
                        onClick={() => setWhat(k)}
                        className={cx(
                          "rounded-[8px] px-2.5 py-1 text-[12px]",
                          what === k
                            ? "bg-muted font-medium"
                            : "text-fg-3 hover:bg-hover",
                        )}
                      >
                        {k === "policy" ? "Politika" : "Ekip ve talimatlar"}
                      </button>
                    ))}
                  </div>
                  {what === "policy" ? (
                    <DiffView a={prev.policy} b={v.policy} />
                  ) : (
                    <DiffView a={teamText(prev.draft)} b={teamText(v.draft)} />
                  )}
                </div>
              )}
            </div>
          );
        })}
        {dirty && (
          <div className="text-[12.5px] text-warn">
            Kaydedilmemiş değişiklik var: şu anki ekip ya da politika hiçbir
            sürümle aynı değil.
          </div>
        )}
      </div>
    </Drawer>
  );
}

/** Red gerekçesini modelle politikaya işler; fark gösterilir, kullanıcı onaylarsa uygulanır. */
export function PolicySuggestDialog({
  reason,
  actionId,
  onClose,
}: {
  reason: string;
  actionId?: string;
  onClose(): void;
}) {
  const sim = useSim();
  const { keys } = useStore();
  const [next, setNext] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const before = sim.world?.policy ?? "";
  const o = sim.draft?.orchestrator;
  useEffect(() => {
    if (!o) return;
    let live = true;
    simApi
      .suggestPolicy(
        { reason, actionId, provider: o.provider, model: o.model },
        keys,
      )
      .then((p) => live && setNext(p))
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Drawer
      open
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          <Sparkles size={15} /> Politika önerisi
        </span>
      }
      wide
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Vazgeç
          </Button>
          <Button
            variant="primary"
            disabled={!next || busy}
            onClick={async () => {
              setBusy(true);
              await sim.applyPolicy(
                next!,
                `Red gerekçesi: ${reason.slice(0, 60)}`,
              );
              onClose();
            }}
          >
            Uygula ve sürüm kaydet
          </Button>
        </div>
      }
    >
      <div className="rounded-[12px] bg-muted px-3 py-2.5 text-[13px]">
        <span className="text-fg-3">Senin gerekçen:</span> {reason}
      </div>
      <p className="mt-3 text-[12.5px] leading-relaxed text-fg-3">
        {o?.provider === "mock"
          ? "Demo modunda gerekçe olduğu gibi madde olarak eklenir. Gerçek modelde yöneticinin modeli gerekçeyi düzgün bir kurala çevirir."
          : `${o?.model} gerekçeni politikaya işliyor. Modele yalnızca politika, reddedilen işlemin özeti ve gerekçen gider; mail metni gitmez.`}{" "}
        Değişiklik sen onaylamadan uygulanmaz.
      </p>
      <div className="mt-4">
        {error ? (
          <div className="text-[13px] text-bad">{error}</div>
        ) : next === null ? (
          <div className="pulse text-[13px] text-fg-3">Öneri hazırlanıyor…</div>
        ) : (
          <DiffView a={before} b={next} />
        )}
      </div>
    </Drawer>
  );
}
