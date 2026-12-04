import { describe, expect, it } from 'vitest';
import {
  createMock,
  run,
  schema,
  type AgentConfig,
  type ProviderAdapter,
  type RunEvent,
  type Scenario,
  type Turn,
  type ToolSpec,
} from '../src/index';

type Req = { model: string; system: string; prompt: string; tools: ToolSpec[]; maxTokens: number; results: string[] };

/** Test provider'ı: her çağrıda handler'ı çağırır, normalize Turn döndürür. */
function fake(id: 'openai' | 'anthropic', handler: (r: Req) => Partial<Turn>, extra: Partial<ProviderAdapter> = {}): ProviderAdapter {
  return {
    id,
    label: id,
    describe: (m) => ({ id: m, provider: id, label: m, tier: '', reasoning: /^gpt-5|^o3/.test(m), budget: /^gpt-5|^o3/.test(m) ? 16000 : 4000 }),
    async verify() {},
    async listModels() {
      return [];
    },
    conversation(_k, model, system, prompt) {
      const results: string[] = [];
      return {
        async next({ tools, maxTokens }) {
          // "Hepsine sor" planı: uyumlu orchestrator görevi tek prompt olarak herkese gönderir.
          if (tools.some((t) => t.name === 'herkese_gonder') && !results.length)
            return { text: '', usage: { input: null, output: null, reasoning: null, total: 0 }, ...toolCall('herkese_gonder', { prompt }) } as Turn;
          const t = handler({ model, system, prompt, tools, maxTokens, results });
          return { text: '', toolCalls: [], finish: 'stop', usage: { input: null, output: null, reasoning: null, total: 0 }, ...t };
        },
        addToolResults(r) {
          results.push(...r.map((x) => x.content));
        },
      };
    },
    ...extra,
  };
}

const A: AgentConfig = { name: 'A', provider: 'openai', model: 'test', prompt: 'test', tools: ['calculator'] };
const O = (p: Partial<AgentConfig> = {}): AgentConfig => ({ ...A, name: 'O', tools: [], ...p });
const keys = { openai: 'k', anthropic: 'k', mock: 'demo' };
const collect = () => {
  const events: RunEvent[] = [];
  return { events, emit: (e: RunEvent) => events.push(e) };
};
const toolCall = (name: string, args: unknown, id = '1'): Partial<Turn> => ({
  toolCalls: [{ id, name, arguments: JSON.stringify(args) }],
  finish: 'tool_calls',
});

describe('eski test.mjs karşılıkları', () => {
  it('araç yürütme, sentez ve token hesabı', async () => {
    const { events, emit } = collect();
    const p = fake('openai', (r) =>
      r.tools.length && !r.results.length
        ? toolCall('calculator', { a: 3, b: 4, operation: 'multiply' })
        : { text: '12', usage: { input: 4, output: 4, reasoning: null, total: 8 } },
    );
    await run({ agents: [A], mode: 'all', question: '3*4', orchestrator: O() }, { providers: { openai: p }, keys, emit });
    expect((events.find((e) => e.type === 'result' && e.tool !== 'herkese_gonder') as any).result).toBe(12);
    const done = events.at(-1)!;
    expect(done.type).toBe('done');
    expect((done as any).tokens).toBe(16);
  });

  it('delegasyon: orchestrator delegate aracıyla tam prompt’u iletir; subagent’a izinsiz araç verilmez', async () => {
    const { events, emit } = collect();
    const p = fake('openai', (r) => {
      if (r.tools.some((t) => t.name === 'delegate_0') && !r.results.length) return toolCall('delegate_0', { prompt: 'delegated exact prompt' }, 'd');
      expect(r.tools.some((t) => t.name === 'calculator')).toBe(false);
      return { text: 'ok' };
    });
    await run({ agents: [{ ...A, tools: [] }], mode: 'auto', question: 'x', orchestrator: O() }, { providers: { openai: p }, keys, emit });
    expect(events.some((e) => e.type === 'prompt' && e.prompt === 'delegated exact prompt')).toBe(true);
  });

  it('web search yetkisi: kapalıyken reddedilir, açıkken kaynak döner', async () => {
    let searched = 0;
    const webEvents: RunEvent[] = [];
    const p = fake(
      'openai',
      (r) => (r.results.length || r.system === 'final' ? { text: 'done' } : toolCall('web_search', { query: 'latest' }, 'w')),
      {
        async webSearch(_k, q) {
          searched++;
          expect(q).toBe('latest');
          return { text: 'Finding', sources: [{ url: 'https://example.com', title: 'Source' }], tokens: 7, provider: 'x', helperModel: 'x' };
        },
      },
    );
    for (const enabled of [false, true])
      await run(
        { agents: [{ ...A, tools: enabled ? ['web_search'] : [] }], mode: 'all', question: 'latest', orchestrator: O({ prompt: 'final' }) },
        { providers: { openai: p }, keys, emit: (e) => webEvents.push(e) },
      );
    expect(searched).toBe(1);
    expect(webEvents.some((e) => e.type === 'result' && (e.result as any)?.error === 'Araç yetkisi yok.')).toBe(true);
    expect(webEvents.some((e) => e.type === 'result' && (e.result as any)?.sources?.length === 1)).toBe(true);
  });

  it('python yetkisi ve çalıştırma kanıtı', async () => {
    let executions = 0;
    for (const enabled of [false, true]) {
      const { events, emit } = collect();
      const p = fake(
        'openai',
        (r) => (r.system === 'final' || r.results.length ? { text: 'done' } : toolCall('python', { code: 'print(2+2)' }, 'p')),
        {
          async runPython(_k, code) {
            executions++;
            return { requestedCode: code, executions: [{ code, status: 'completed', output: '4' }], text: '', tokens: 2, provider: 'x', helperModel: 'x' };
          },
        },
      );
      await run(
        { agents: [{ ...A, tools: enabled ? ['python'] : [] }], mode: 'all', question: 'test', orchestrator: O({ prompt: 'final' }) },
        { providers: { openai: p }, keys, emit },
      );
      expect(
        events.some((e) => e.type === 'result' && (enabled ? (e.result as any)?.executions : (e.result as any)?.error === 'Araç yetkisi yok.')),
      ).toBe(true);
    }
    expect(executions).toBe(1);
  });

  it.each([
    ['length', '', 'Token sınırına'],
    ['length', 'partial', 'Token sınırına'],
    ['stop', '', 'boş yanıt'],
    ['filter', '', 'güvenlik filtresi'],
    ['refusal', '', 'reddetti'],
  ] as const)('bütçe/boş/filtre: %s "%s" → sahte başarı yok', async (finish, content, expected) => {
    const { events, emit } = collect();
    let count = 0;
    const p = fake('openai', (r) => {
      count++;
      expect(r.maxTokens).toBe(count === 1 ? 4000 : 16000);
      return count === 1
        ? { text: 'valid', finish: 'stop' }
        : { text: content, finish, usage: { input: 1, output: 16000, reasoning: 15999, total: 16000 } };
    });
    await expect(
      run(
        { agents: [{ ...A, model: 'gpt-4.1-mini', tools: [] }], mode: 'all', question: 'test', orchestrator: O({ model: 'gpt-5' }) },
        { providers: { openai: p }, keys, emit },
      ),
    ).rejects.toThrow(new RegExp(expected));
    expect(events.some((e) => e.type === 'done')).toBe(false);
    expect(events.some((e) => e.type === 'warning')).toBe(true);
    expect((events.findLast((e) => e.type === 'usage') as any).reasoning).toBe(15999);
  });
});

describe('v2 davranışları', () => {
  it('"Hepsine sor" modunda agent’lar paralel çalışır, biri düşerse deney devam eder', async () => {
    const { events, emit } = collect();
    let active = 0;
    let peak = 0;
    const slow: ProviderAdapter = {
      ...fake('openai', () => ({})),
      conversation(_k, _m, system) {
        return {
          async next() {
            active++;
            peak = Math.max(peak, active);
            await new Promise((r) => setTimeout(r, 30));
            active--;
            if (system === 'boom') throw new Error('API hatası');
            return { text: 'ok:' + system, toolCalls: [], finish: 'stop', usage: { input: 1, output: 1, reasoning: null, total: 2 } };
          },
          addToolResults() {},
        };
      },
    };
    const agents = ['a', 'b', 'boom'].map((prompt, i) => ({ ...A, name: 'S' + i, prompt, tools: [] }));
    const res = await run({ agents, mode: 'all', question: 'q', orchestrator: O({ prompt: 'orch' }) }, { providers: { openai: slow }, keys, emit });
    expect(peak).toBeGreaterThanOrEqual(3);
    expect(res.text).toBe('ok:orch');
    expect(events.some((e) => e.type === 'warning' && e.text.includes('S2: API hatası'))).toBe(true);
    const orchPrompt = events.filter((e) => e.type === 'prompt' && e.agent === 'O').at(-1) as any;
    expect(orchPrompt.prompt).toContain('"error":"API hatası"');
  });

  it('Durdur: abort sinyali çalıştırmayı keser, done olayı üretilmez', async () => {
    const { events, emit } = collect();
    const ac = new AbortController();
    const mock = createMock({ delay: [40, 40] });
    setTimeout(() => ac.abort(), 10);
    await expect(
      run(
        { agents: [{ ...A, provider: 'mock', model: 'demo-fast', tools: [] }], mode: 'all', question: 'q', orchestrator: O({ provider: 'mock', model: 'demo-fast' }) },
        { providers: { mock }, keys, emit, signal: ac.signal },
      ),
    ).rejects.toThrow();
    expect(events.some((e) => e.type === 'done')).toBe(false);
  });

  it('karma provider: Claude agent’ı web aramasını desteklemezse bağlı OpenAI yürütür ve izde yazar', async () => {
    const { events, emit } = collect();
    const claude = fake('anthropic', (r) => (r.results.length ? { text: 'bitti' } : toolCall('web_search', { query: 'q' })));
    const openai = fake('openai', () => ({ text: 'x' }), {
      async webSearch() {
        return { text: 'f', sources: [], tokens: 1, provider: 'OpenAI', helperModel: 'h' };
      },
    });
    await run(
      { agents: [{ ...A, provider: 'anthropic', tools: ['web_search'] }], mode: 'all', question: 'q', orchestrator: O() },
      { providers: { openai, anthropic: claude }, keys, emit },
    );
    expect(events.some((e) => e.type === 'result' && e.tool === 'web_search' && e.executor === 'openai')).toBe(true);
  });

  it('bağlı olmayan provider açık hata verir', async () => {
    await expect(
      run({ agents: [{ ...A, provider: 'anthropic' }], mode: 'all', question: 'q', orchestrator: O() }, {
        providers: { openai: fake('openai', () => ({})), anthropic: fake('anthropic', () => ({})) },
        keys: { openai: 'k' },
        emit: () => {},
      }),
    ).rejects.toThrow(/bağlı değil/);
  });

  it('senaryo: kapı (gate) aracı engeller, onay gerektiren araç onaysız çalışmaz', async () => {
    const { events, emit } = collect();
    let refunded = 0;
    const scenario: Scenario = {
      id: 't',
      title: 't',
      description: '',
      category: 'simulation',
      defaults: { mode: 'all', question: '', orchestrator: { name: 'O', prompt: '', tools: [] }, agents: [] },
      tools: [
        {
          label: 'İade',
          kind: 'scenario',
          requiresApproval: true,
          spec: { name: 'issue_refund', description: 'refund', parameters: schema({ amount: { type: 'number' } }, ['amount']) },
          async execute() {
            refunded++;
            return { result: 'ok' };
          },
        },
      ],
      gate: (req) => ((req.args.amount as number) > 1000 ? { allow: false, reason: 'limit aşıldı' } : { allow: true }),
    };
    let step = 0;
    const p = fake('openai', (r) => {
      if (r.system === 'orch') return { text: 'sonuç' };
      step++;
      if (step === 1) return toolCall('issue_refund', { amount: 5000 });
      if (step === 2) return toolCall('issue_refund', { amount: 10 }, '2');
      return { text: 'tamam' };
    });
    await run(
      { agents: [{ ...A, tools: ['issue_refund'] }], mode: 'all', question: 'q', orchestrator: O({ prompt: 'orch' }) },
      { providers: { openai: p }, keys, emit, scenario },
    );
    expect(refunded).toBe(0);
    expect(events.some((e) => e.type === 'warning' && e.text.includes('limit aşıldı'))).toBe(true);
    expect(events.some((e) => e.type === 'warning' && e.text.includes('onay gerektiriyor'))).toBe(true);
  });

  it('demo provider uçtan uca: hesap makinesi + delegasyon', async () => {
    const { events, emit } = collect();
    const mock = createMock({ delay: [0, 1] });
    const agent = { ...A, provider: 'mock' as const, model: 'demo-fast' };
    const res = await run(
      { agents: [agent, { ...agent, name: 'B', tools: [] }], mode: 'auto', question: '847293 × 72641 kaçtır?', orchestrator: O({ provider: 'mock', model: 'demo-fast' }) },
      { providers: { mock }, keys, emit },
    );
    expect(events.some((e) => e.type === 'result' && e.result === 847293 * 72641)).toBe(true);
    expect(res.text).toContain('[Demo]');
  });
});

describe('kontrol kapısı', () => {
  const V = (p: Partial<AgentConfig> = {}): AgentConfig => ({ ...A, name: 'Kontrolcü', tools: ['calculator'], ...p });
  const isGate = (r: Req) => r.prompt.startsWith('Kullanıcının sorusu:');

  it('kontrolcü önce aracı zorunlu çağırır, sonra hüküm verir; yanlış cevap kalır', async () => {
    const { events, emit } = collect();
    const choices: Array<string | undefined> = [];
    const base = fake('openai', (r) => {
      if (!isGate(r)) return { text: '893 × 72 = 64.196' };
      expect(r.prompt).toContain('64.196');
      if (!r.results.length) {
        // İlk tur: yalnızca kanıt araçları, hüküm aracı yok
        expect(r.tools.map((t) => t.name)).toEqual(['calculator']);
        return toolCall('calculator', { a: 893, b: 72, operation: 'multiply' }, 'c');
      }
      expect(r.tools.some((t) => t.name === 'hukum_ver')).toBe(true);
      return toolCall('hukum_ver', { gecti: false, neden: 'Uyuşmuyor', beklenen: '64296', bulunan: '64196' }, 'h');
    });
    const p: ProviderAdapter = {
      ...base,
      conversation(k, m, s, pr) {
        const c = base.conversation(k, m, s, pr);
        return { ...c, next: (o) => (choices.push(o.toolChoice), c.next(o)) };
      },
    };
    const res = await run(
      { agents: [O({ name: 'A1' })], mode: 'all', question: '893 × 72 kaçtır?', orchestrator: O(), verifier: V() },
      { providers: { openai: p }, keys, emit },
    );
    expect(res.verdict).toMatchObject({ pass: false, expected: '64296', found: '64196', evidence: 1 });
    expect(choices.slice(-2)).toEqual(['required', 'required']);
    const v = events.find((e) => e.type === 'verdict') as any;
    expect(v.agent).toBe('Kontrolcü');
    expect((events.at(-1) as any).verdict.pass).toBe(false);
    // Kontrolcünün yanıtı agent yanıtları arasına karışmaz
    expect(events.some((e) => e.type === 'answer' && e.agent === 'Kontrolcü')).toBe(false);
  });

  it('araç kanıtı olmadan verilen onay geçerli sayılmaz', async () => {
    const { emit } = collect();
    const p = fake('openai', (r) =>
      isGate(r) ? toolCall('hukum_ver', { gecti: true, neden: 'bence doğru', beklenen: '', bulunan: '' }, 'h') : { text: '42' },
    );
    const res = await run(
      { agents: [O({ name: 'A1' })], mode: 'all', question: '6*7', orchestrator: O(), verifier: V() },
      { providers: { openai: p }, keys, emit },
    );
    expect(res.verdict?.pass).toBeNull();
    expect(res.verdict?.reason).toMatch(/kanıt/);
  });

  it('demo: kontrolcü hesap makinesiyle doğrular', async () => {
    const { events, emit } = collect();
    const m = (p: Partial<AgentConfig>): AgentConfig => ({ name: 'x', provider: 'mock', model: 'demo-fast', prompt: '', tools: [], ...p });
    const res = await run(
      {
        agents: [m({ name: 'Hesapçı', tools: ['calculator'] })],
        mode: 'auto',
        question: '893 × 72 kaçtır?',
        orchestrator: m({ name: 'Orchestrator' }),
        verifier: m({ name: 'Kontrolcü', tools: ['calculator'] }),
      },
      { providers: { mock: createMock({ delay: [0, 0] }) }, keys, emit },
    );
    expect(res.verdict).toMatchObject({ pass: true, evidence: 1 });
    expect(events.filter((e) => e.type === 'tool' && e.agent === 'Kontrolcü').map((e: any) => e.tool)).toEqual(['calculator', 'hukum_ver']);
  });
});

describe('sıralı delegasyon', () => {
  it('aynı turdaki ikinci delegasyon çalıştırılmaz; provider’a paralel çağrı kapalı gider', async () => {
    const { events, emit } = collect();
    const parallel: Array<boolean | undefined> = [];
    const ran: string[] = [];
    const base = fake('openai', (r) => {
      if (r.tools.some((t) => t.name === 'delegate_0')) {
        if (!r.results.length) return { ...toolCall('delegate_0', { prompt: 'veri bul' }, 'a'), toolCalls: [
          { id: 'a', name: 'delegate_0', arguments: JSON.stringify({ prompt: 'veri bul' }) },
          { id: 'b', name: 'delegate_1', arguments: JSON.stringify({ prompt: 'hesapla' }) },
        ] };
        if (r.results.length === 2) return toolCall('delegate_1', { prompt: 'hesapla: ' + r.results[0] }, 'c');
        return { text: 'bitti' };
      }
      ran.push(r.prompt);
      return { text: 'cevap:' + r.prompt };
    });
    const p: ProviderAdapter = {
      ...base,
      conversation(k, m, s, pr) {
        const c = base.conversation(k, m, s, pr);
        return { ...c, next: (o) => (s.includes('delegate_') || pr === 'soru' ? parallel.push(o.parallelToolCalls) : 0, c.next(o)) };
      },
    };
    const res = await run(
      { agents: [O({ name: 'Web' }), O({ name: 'Hesap' })], mode: 'auto', question: 'soru', orchestrator: O(), sequential: true },
      { providers: { openai: p }, keys, emit },
    );
    expect(res.text).toBe('bitti');
    expect(parallel.every((x) => x === false)).toBe(true);
    // İkinci agent ilk turda çalışmadı; sonraki turda ilk agent'ın sonucuyla çağrıldı
    expect(ran).toEqual(['veri bul', 'hesapla: cevap:veri bul']);
    expect(events.some((e) => e.type === 'warning' && e.text.includes('Sıralı delegasyon açık'))).toBe(true);
  });

  it('demo: agent’lar sırayla çağrılır, ikinciye öncekinin bulgusu aktarılır', async () => {
    const { events, emit } = collect();
    const m = (p: Partial<AgentConfig>): AgentConfig => ({ name: 'x', provider: 'mock', model: 'demo-fast', prompt: '', tools: [], ...p });
    await run(
      {
        agents: [m({ name: 'Analist', tools: ['web_search'] }), m({ name: 'Araştırmacı', tools: ['web_search'] })],
        mode: 'auto',
        question: 'Altın bu yıl ne kadar getirdi?',
        orchestrator: m({ name: 'Orchestrator' }),
        sequential: true,
      },
      { providers: { mock: createMock({ delay: [0, 0] }) }, keys, emit },
    );
    const dels = events.filter((e) => e.type === 'tool' && e.agent === 'Orchestrator') as Array<Extract<RunEvent, { type: 'tool' }>>;
    expect(dels.map((d) => d.tool)).toEqual(['delegate_0', 'delegate_1']);
    expect(JSON.parse(dels[1]!.input).prompt).toContain('Önceki agent’ın bulgusu');
    expect(events.at(-1)!.type).toBe('done');
  });
});

describe('son tur', () => {
  it('tur sınırında araçlar kapatılır, agent mevcut bulgularla cevap verir', async () => {
    const { events, emit } = collect();
    const choices: Array<string | undefined> = [];
    const base = fake('openai', (r) => (r.results.length < 4 ? toolCall('calculator', { a: 1, b: r.results.length, operation: 'add' }, 'c' + r.results.length) : { text: 'hâlâ arıyorum' }));
    const p: ProviderAdapter = {
      ...base,
      conversation(k, m, s, pr) {
        const c = base.conversation(k, m, s, pr);
        return {
          ...c,
          next: (o) => {
            if (pr === '1+1' && !o.tools.some((t) => t.name === 'herkese_gonder')) choices.push(o.toolChoice);
            return o.toolChoice === 'none' ? Promise.resolve({ text: 'kısmi cevap', toolCalls: [], finish: 'stop', usage: { input: 1, output: 1, reasoning: null, total: 2 } }) : c.next(o);
          },
        };
      },
    };
    const res = await run({ agents: [A], mode: 'all', question: '1+1', orchestrator: O() }, { providers: { openai: p }, keys, emit });
    expect(choices).toEqual(['auto', 'auto', 'auto', 'auto', 'none']);
    expect(events.some((e) => e.type === 'answer' && e.agent === 'A' && e.text === 'kısmi cevap')).toBe(true);
    expect(events.some((e) => e.type === 'warning' && e.text.includes('Son tur'))).toBe(true);
    expect(res.text).toBeTruthy();
  });
});

describe('orchestrator prompt’u ve kılavuzlar', () => {
  it('"Hepsine sor": orchestrator tek prompt yazar, aynı prompt tüm uzmanlara gider', async () => {
    const { events, emit } = collect();
    let plans = 0;
    const p: ProviderAdapter = {
      ...fake('openai', () => ({})),
      conversation(_k, _m, system, prompt) {
        let step = 0;
        return {
          async next({ tools }) {
            const u = { input: 1, output: 1, reasoning: null, total: 2 };
            if (tools.some((t) => t.name === 'herkese_gonder')) {
              plans++;
              expect(system).toContain('herkese_gonder aracıyla TEK bir prompt');
              return { text: '', finish: 'tool_calls', usage: u, toolCalls: [{ id: 'p' + step++, name: 'herkese_gonder', arguments: JSON.stringify({ prompt: 'YAZILAN: ' + prompt }) }] };
            }
            return { text: 'cevap(' + prompt.slice(0, 20) + ')', toolCalls: [], finish: 'stop', usage: u };
          },
          addToolResults() {},
        };
      },
    };
    const agents = [O({ name: 'U1' }), O({ name: 'U2' }), O({ name: 'U3' })];
    await run({ agents, mode: 'all', question: 'soru', orchestrator: O() }, { providers: { openai: p }, keys, emit });
    expect(plans).toBe(1);
    const sent = events.filter((e) => e.type === 'prompt' && !!e.agent?.startsWith('U')).map((e: any) => e.prompt);
    expect(sent).toEqual(['YAZILAN: soru', 'YAZILAN: soru', 'YAZILAN: soru']);
    expect(events.filter((e) => e.type === 'tool' && e.tool === 'herkese_gonder')).toHaveLength(1);
  });

  it('"Hepsine sor": orchestrator aracı çağırmazsa uyarıyla yazdığı metin gönderilir', async () => {
    const { events, emit } = collect();
    const p: ProviderAdapter = {
      ...fake('openai', () => ({})),
      conversation(_k, _m, _s, prompt) {
        return {
          async next({ tools }) {
            const text = tools.some((t) => t.name === 'herkese_gonder') ? 'Düz metin prompt' : 'ok:' + prompt;
            return { text, toolCalls: [], finish: 'stop', usage: { input: 1, output: 1, reasoning: null, total: 2 } };
          },
          addToolResults() {},
        };
      },
    };
    await run({ agents: [O({ name: 'U1' })], mode: 'all', question: 'soru', orchestrator: O() }, { providers: { openai: p }, keys, emit });
    expect((events.find((e) => e.type === 'prompt' && e.agent === 'U1') as any).prompt).toBe('Düz metin prompt');
    expect(events.some((e) => e.type === 'warning' && e.text.includes('herkese_gonder çağrılmadı'))).toBe(true);
  });

  it('düzenlenen kılavuz varsayılanın yerine sistem talimatına eklenir; sıralı ek ayrıca gelir', async () => {
    const { events, emit } = collect();
    const mock = createMock({ delay: [1, 2] });
    const m = (p: Partial<AgentConfig> = {}): AgentConfig => ({ name: 'O', provider: 'mock', model: 'demo-fast', prompt: 'Benim talimatım', tools: [], ...p });
    await run(
      { agents: [m({ name: 'U1' })], mode: 'auto', question: 'q', orchestrator: m(), sequential: true, guides: { delegate: 'ÖZEL KILAVUZ', sequential: 'ÖZEL SIRA' } },
      { providers: { mock }, keys, emit },
    );
    const sys = (events.find((e) => e.type === 'prompt' && e.agent === 'O') as any).system as string;
    expect(sys.startsWith('Benim talimatım')).toBe(true);
    expect(sys).toContain('ÖZEL KILAVUZ ÖZEL SIRA');
    expect(sys).not.toContain('delegate_* araçlarıyla');
  });

  it('bilinmeyen ya da çok uzun kılavuz reddedilir', async () => {
    const mock = createMock({ delay: [1, 2] });
    const m = (p: Partial<AgentConfig> = {}): AgentConfig => ({ name: 'O', provider: 'mock', model: 'demo-fast', prompt: '', tools: [], ...p });
    const base = { agents: [m({ name: 'U1' })], mode: 'auto' as const, question: 'q', orchestrator: m() };
    await expect(run({ ...base, guides: { baska: 'x' } as any }, { providers: { mock }, keys, emit: () => {} })).rejects.toThrow(/Kılavuz/);
    await expect(run({ ...base, guides: { delegate: 'x'.repeat(4001) } }, { providers: { mock }, keys, emit: () => {} })).rejects.toThrow(/Kılavuz/);
  });
});
