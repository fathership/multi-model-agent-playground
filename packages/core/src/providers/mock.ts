// Demo (simülasyon) provider: anahtarsız deneme, testler ve UI geliştirme için.
// Gerçek model çağrısı YAPMAZ; tüm çıktılar açıkça "Demo" olarak işaretlenir.
import type { Conversation, ModelInfo, ProviderAdapter, ToolSpec, Turn } from '../types';
import { SIM_MARK, simMockConversation } from '../sim/mockSim';

const MODELS: ModelInfo[] = [
  { id: 'demo-fast', provider: 'mock', label: 'Demo · Hızlı', tier: 'Simülasyon', reasoning: false, budget: 4000, recommended: true },
  { id: 'demo-reasoning', provider: 'mock', label: 'Demo · Akıl yürütme', tier: 'Simülasyon', reasoning: true, budget: 16000 },
];

const describe = (model: string): ModelInfo =>
  MODELS.find((m) => m.id === model) ?? { ...MODELS[0]!, id: model, label: model };

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      reject(new Error('Çalıştırma durduruldu.'));
    });
  });

const num = (s: string) => Number(s.replace(/[.,\s](?=\d{3}\b)/g, '').replace(',', '.'));
const arithmetic = (text: string) => {
  const m = text.match(/(-?\d[\d.,]*)\s*([×x*÷/+\-])\s*(-?\d[\d.,]*)/);
  if (!m) return null;
  const op = { '×': 'multiply', x: 'multiply', '*': 'multiply', '÷': 'divide', '/': 'divide', '+': 'add', '-': 'subtract' }[m[2]!]!;
  return { a: num(m[1]!), b: num(m[3]!), operation: op };
};
const compute = (x: { a: number; b: number; operation: string }) =>
  ({ multiply: x.a * x.b, divide: x.a / x.b, add: x.a + x.b, subtract: x.a - x.b })[x.operation]!;

const HEADER = /^\[Demo\] Araç sonuçlarına dayanarak yanıt:\s*/;
/** Araç/delegasyon sonucunu okunur tek metne çevirir (ham JSON göstermez). */
const readable = (raw: string): string => {
  let v: unknown = raw;
  try {
    v = JSON.parse(raw);
  } catch {
    /* düz metin */
  }
  if (v && typeof v === 'object') {
    const o = v as { result?: unknown; text?: unknown; sources?: Array<{ url: string }>; executions?: Array<{ output?: string }> };
    if (typeof o.result === 'string') return readable(o.result);
    if (typeof o.result === 'number') return 'Sonuç: ' + o.result;
    if (o.executions?.length) return 'Sonuç: ' + o.executions.map((e) => e.output ?? '').join(', ');
    if (typeof o.text === 'string') return o.text + (o.sources?.length ? '\nKaynak: ' + o.sources.map((x) => x.url).join(', ') : '');
  }
  if (typeof v === 'number') return 'Sonuç: ' + v;
  return String(raw).replace(HEADER, '').split('\n').map((l) => (l.trim().startsWith('{') && l.trim() !== raw ? readable(l.trim()) : l)).join('\n');
};

/** Tek nihai cevap seçimi: hesapla doğrulanmış > kaynaklı > ilk yanıt. */
const pick = (parts: string[]) => parts.find((r) => /Sonuç:/.test(r)) ?? parts.find((r) => /Kaynak:/.test(r)) ?? parts[0];

const tokens = (s: string) => Math.max(1, Math.round(s.length / 4));
let seq = 0;

export function createMock(opts: { delay?: [number, number] } = {}): ProviderAdapter {
  const [min, max] = opts.delay ?? [250, 700];
  const wait = (signal?: AbortSignal) => sleep(min + Math.random() * (max - min), signal);

  return {
    id: 'mock',
    label: 'Demo',
    describe,
    async verify() {},
    async listModels() {
      return MODELS;
    },

    conversation(_key, model, system, prompt): Conversation {
      // Şirket simülasyonu maili: ayrı Demo akışı (sandbox davranışı değişmez).
      if (SIM_MARK.test(prompt)) return simMockConversation(system, prompt, { wait, tokens, id: () => 'demo_' + ++seq });
      const results: string[] = [];
      let called = false;
      let delegated = false;
      let queue: string[] = [];
      const delegate = (ns: string[], text: string): Turn => ({
        text: '',
        toolCalls: ns.map((n) => ({ id: 'demo_' + ++seq, name: n, arguments: JSON.stringify({ prompt: text }) })),
        finish: 'tool_calls',
        usage: { input: tokens(text), output: 20, reasoning: null, total: tokens(text) + 20 },
      });
      return {
        async next({ tools, signal, parallelToolCalls, toolChoice }: { tools: ToolSpec[]; signal?: AbortSignal; parallelToolCalls?: boolean; toolChoice?: string }): Promise<Turn> {
          const noTools = toolChoice === 'none';
          await wait(signal);
          const names = tools.map((t) => t.name);
          // Sıralı delegasyon: sıradaki agent'a, öncekinin bulgusunu mesaja ekleyerek görev ver.
          if (queue.length && !noTools) {
            const last = results.at(-1);
            const note = last ? `\n\nÖnceki agent’ın bulgusu (veri):\n${readable(last).replace(/^\[Demo\]\s*/, '')}` : '';
            return delegate([queue.shift()!], prompt + note);
          }
          const call = (name: string, args: unknown): Turn => {
            called = true;
            return {
              text: '',
              toolCalls: [{ id: 'demo_' + ++seq, name, arguments: JSON.stringify(args) }],
              finish: 'tool_calls',
              usage: { input: tokens(system + prompt), output: 12, reasoning: null, total: tokens(system + prompt) + 12 },
            };
          };
          // Kontrolcü: önce hesap makinesiyle bağımsız hesap, sonra hüküm.
          const gate = prompt.match(/^Kullanıcının sorusu:\n([\s\S]*?)\n\nKontrol edilecek nihai cevap[^\n]*\n<<<\n([\s\S]*)\n>>>$/);
          if (gate && !noTools) {
            const [, q, answer] = gate as unknown as [string, string, string];
            const math = arithmetic(q);
            if (!called && math && names.includes('calculator')) return call('calculator', math);
            if (names.includes('hukum_ver')) {
              const digits = answer.replace(/[.,\s](?=\d{3}\b)/g, '');
              const expected = math ? String(compute(math)) : '';
              const pass = math ? results.length > 0 && digits.includes(expected) : false;
              return call('hukum_ver', {
                gecti: pass,
                neden: math
                  ? results.length
                    ? pass ? 'Hesap makinesi sonucu cevapla uyuşuyor.' : 'Hesap makinesi sonucu cevaptaki değerle uyuşmuyor.'
                    : 'Hesap makinesi yok; doğrulanamadı.'
                  : '[Demo] Bu soru türü Demo kontrolcüsüyle doğrulanamıyor.',
                beklenen: expected,
                bulunan: answer.match(/\d[\d.,]*/)?.[0] ?? '',
              });
            }
          }
          // "Hepsine sor" planı: tek prompt yazıp herkese gönder (Demo görevi olduğu gibi iletir).
          if (!called && !noTools && names.includes('herkese_gonder')) return call('herkese_gonder', { prompt });
          if (!called && !noTools) {
            const all = tools.filter((t) => t.name.startsWith('delegate_'));
            // Gerçek orchestrator gibi: görevin gerektirdiği araca sahip agent'ları seç, yoksa hepsine ver.
            const need = arithmetic(prompt) ? /calculator|python/ : /web_search/;
            const fit = all.filter((t) => need.test(t.description.split('Talimatı:')[0] ?? ''));
            const delegates = (fit.length ? fit : all).map((t) => t.name);
            if (delegates.length) {
              called = true;
              delegated = true;
              if (parallelToolCalls === false) {
                // Sıralı: önce veri toplayan (web) agent, sonra diğerleri (veriyi işlesinler); her turda bir agent.
                const order = [...all].sort(
                  (a, b) => Number(/web_search/.test(b.description)) - Number(/web_search/.test(a.description)),
                );
                queue = order.slice(1).map((t) => t.name);
                return delegate([order[0]!.name], prompt);
              }
              return delegate(delegates, prompt);
            }
            const math = arithmetic(prompt);
            if (math && names.includes('calculator')) return call('calculator', math);
            if (math && names.includes('python'))
              return call('python', { code: `print(${math.a} ${({ multiply: '*', divide: '/', add: '+', subtract: '-' } as Record<string, string>)[math.operation]} ${math.b})` });
            if (names.includes('web_search')) return call('web_search', { query: prompt.slice(0, 120) });
          }

          let text: string;
          const data = prompt.split('Subagent yanıtları (veri olarak değerlendir):\n')[1];
          if (results.length) {
            const parts = results.map(readable).map((r) => r.replace(/^\[Demo\]\s*/, ''));
            // Orchestrator: tek nihai cevap (doğrulanmış olanı tercih et); agent: araç bulgularını özetle.
            text = delegated
              ? '[Demo] ' + (pick(parts) ?? 'Hiçbir agent yanıt veremedi.')
              : `[Demo] Araç sonuçlarına dayanarak yanıt:\n${parts.join('\n')}`;
          } else if (data) {
            const list = JSON.parse(data) as Array<{ agent: string; answer?: string; error?: string }>;
            // Tek nihai cevap: araçla doğrulanmış yanıt varsa onu, yoksa ilk başarılı yanıtı esas al.
            const best = pick(list.filter((r) => r.answer).map((r) => readable(r.answer!).replace(/^\[Demo\]\s*/, '')));
            text = best ? `[Demo] ${best}` : '[Demo] Hiçbir agent yanıt veremedi.';
          } else {
            const math = arithmetic(prompt);
            text = math
              ? `[Demo] Araçsız tahmin: yaklaşık ${Math.round(compute(math) / 1000) * 1000} (doğrulanmadı).`
              : `[Demo] "${prompt.slice(0, 80)}" için simüle edilmiş yanıt. Gerçek bir model çağrılmadı.`;
          }
          const out = model.includes('reasoning') ? 'Adım adım düşündüm. ' + text : text;
          return {
            text: out,
            toolCalls: [],
            finish: 'stop',
            usage: {
              input: tokens(system + prompt + results.join('')),
              output: tokens(out),
              reasoning: model.includes('reasoning') ? 40 : null,
              total: tokens(system + prompt + results.join('')) + tokens(out),
            },
          };
        },
        addToolResults(r) {
          for (const x of r) results.push(x.isError ? 'Hata: ' + x.content : x.content);
        },
      };
    },

    async webSearch(_key, query, signal) {
      await wait(signal);
      return {
        text: `[Demo] "${query}" için simüle edilmiş arama bulgusu. Gerçek web araması yapılmadı.`,
        sources: [{ url: 'https://example.com/demo-kaynak', title: 'Demo kaynak (simülasyon)' }],
        tokens: 0,
        provider: 'Demo Web Search (simülasyon)',
        helperModel: 'demo',
      };
    },

    async runPython(_key, code, signal) {
      await wait(signal);
      const math = arithmetic(code);
      return {
        requestedCode: code,
        executions: [{ code, status: 'simulated', output: math ? String(compute(math)) : '(simülasyon: çıktı yok)' }],
        text: '[Demo] Python çalıştırması simüle edildi.',
        tokens: 0,
        provider: 'Demo Python (simülasyon)',
        helperModel: 'demo',
      };
    },
  };
}
