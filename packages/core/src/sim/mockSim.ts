// Demo provider'ın simülasyon davranışı: anahtarsız uç uca akış (gerçek model çağrısı yok).
// Orchestrator: politika → delegasyon → cevap_gonder. Agent: gönderen e-postasıyla CRM, sipariş, stok, fatura araçları.
import type { Conversation, ToolSpec, Turn } from '../types';

export const SIM_MARK = /^(Görev: )?Yeni müşteri maili geldi\./;

interface Helpers {
  wait(signal?: AbortSignal): Promise<void>;
  tokens(s: string): number;
  id(): string;
}

const PRODUCT_WORDS = /(dezenfektan|toner|kâğıt|kağıt|eldiven|bardak|peçete|kahve|kapsül|havlu|sabun|klasör|kalem|zarf|etiket)/i;

export function simMockConversation(system: string, prompt: string, h: Helpers): Conversation {
  const from = prompt.match(/^Kimden: (?:.*<)?([^\s<>]+@[^\s<>]+?)>?$/m)?.[1];
  const subject = prompt.match(/^Konu: (.*)$/m)?.[1] ?? '';
  const body = prompt.split(/^Konu: .*$/m)[1]?.replace(/MAIL>>>[\s\S]*$/, '') ?? prompt;
  const calls = new Map<string, string>();
  const done = new Set<string>();
  const results: Array<{ tool: string; content: string }> = [];
  let queue: string[] = [];
  let delegated = false;
  // "Hepsine sor" modunda orchestrator'ın sentez turu: subagent cevapları prompt'ta veri olarak gelir.
  const synth = prompt.split('Subagent yanıtları (veri olarak değerlendir):\n')[1];
  if (synth) {
    try {
      for (const r of JSON.parse(synth) as Array<{ agent: string; answer?: string; error?: string }>)
        results.push({ tool: 'delegate', content: r.answer ?? JSON.stringify({ error: r.error }) });
    } catch {
      /* yok say */
    }
    delegated = true;
  }

  const use = (text: string, out: number) => ({ input: h.tokens(system + prompt + text), output: out, reasoning: null, total: h.tokens(system + prompt + text) + out });
  const call = (name: string, args: unknown): Turn => {
    done.add(name);
    const id = h.id();
    calls.set(id, name);
    return { text: '', toolCalls: [{ id, name, arguments: JSON.stringify(args) }], finish: 'tool_calls', usage: use('', 14) };
  };
  const delegate = (names: string[]): Turn => {
    const toolCalls = names.map((n) => {
      const id = h.id();
      calls.set(id, n);
      return { id, name: n, arguments: JSON.stringify({ prompt }) };
    });
    return { text: '', toolCalls, finish: 'tool_calls', usage: use('', 20) };
  };
  const json = (s: string): Record<string, unknown> | null => {
    try {
      const v = JSON.parse(s);
      return v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  };
  /** Bulgular: araç sonuçlarının "ozet" alanı + delege cevaplarının satırları */
  const findings = () =>
    results.flatMap(({ tool, content }) => {
      const o = json(content);
      if (o?.error) return [`${tool}: hata, ${String(o.error)}`];
      if (typeof o?.ozet === 'string') return tool === 'politika_oku' ? [] : [o.ozet];
      return content
        .replace(/^\[Demo\][^\n]*\n?/, '')
        .split('\n')
        .map((l) => l.replace(/^[-•]\s*/, '').trim())
        .filter(Boolean);
    });
  const customerId = () => {
    for (const r of results.filter((x) => x.tool === 'musteri_ara')) {
      const o = json(r.content) as { eslesme?: string; sonuclar?: Array<{ id: string }> } | null;
      if (o?.sonuclar?.[0] && o.eslesme !== 'yok') return o.sonuclar[0].id;
    }
    return null;
  };
  const final = (orchestrator: boolean): Turn => {
    const f = findings();
    const sent = results.find((r) => r.tool === 'cevap_gonder');
    const sentNote = sent ? String(json(sent.content)?.ozet ?? json(sent.content)?.error ?? '') : '';
    const text = orchestrator
      ? `[Demo] "${subject}" maili işlendi.${sentNote ? ' ' + sentNote : ' Müşteriye cevap gönderilmedi.'}\n${f.filter((l) => l !== sentNote).map((l) => '- ' + l).join('\n')}`
      : `[Demo] Bulgular:\n${f.length ? f.map((l) => '- ' + l).join('\n') : '- Elimdeki araçlarla bu talep için veri bulamadım.'}`;
    return { text, toolCalls: [], finish: 'stop', usage: use(results.map((r) => r.content).join(''), h.tokens(text)) };
  };

  return {
    async next({ tools, signal, toolChoice, parallelToolCalls }: { tools: ToolSpec[]; signal?: AbortSignal; toolChoice?: string; parallelToolCalls?: boolean }): Promise<Turn> {
      await h.wait(signal);
      const names = tools.map((t) => t.name);
      const has = (n: string) => names.includes(n) && !done.has(n);
      const dels = names.filter((n) => n.startsWith('delegate_'));
      if (toolChoice === 'none') return final(dels.length > 0 || !!synth || names.includes('cevap_gonder'));
      // "Hepsine sor" planı: tek prompt yazıp herkese gönder (Demo maili olduğu gibi iletir).
      if (names.includes('herkese_gonder')) return has('herkese_gonder') ? call('herkese_gonder', { prompt }) : final(true);

      if (dels.length || synth) {
        if (has('politika_oku')) return call('politika_oku', {});
        if (!delegated) {
          delegated = true;
          if (parallelToolCalls === false) {
            queue = dels.slice(1);
            return delegate([dels[0]!]);
          }
          return delegate(dels);
        }
        if (queue.length) return delegate([queue.shift()!]);
        if (has('cevap_gonder') && from) {
          const lines = findings();
          return call('cevap_gonder', {
            to: from,
            konu: subject.startsWith('Re:') ? subject : 'Re: ' + subject,
            metin: `Merhaba,\n\nTalebiniz alındı ve incelendi.\n${lines.map((l) => '- ' + l).join('\n')}\n\nSaygılarımızla,\nPergel Ofis Destek`,
          });
        }
        return final(true);
      }

      // Tek agent (uzmansız yönetici) ya da Mail bağlantısı olan agent: veriyi kendi toplar, sonra cevaplar.
      const replier = names.includes('cevap_gonder');
      if (replier && has('politika_oku')) return call('politika_oku', {});
      if (has('musteri_ara') && from) return call('musteri_ara', { sorgu: from });
      const id = customerId();
      if (id && has('siparis_listesi')) return call('siparis_listesi', { musteri_id: id });
      const orderNo = body.match(/SP-\d+/)?.[0];
      if (orderNo && has('siparis_detay')) return call('siparis_detay', { siparis_no: orderNo });
      const word = body.match(PRODUCT_WORDS)?.[1];
      if (word && /stok|temin|tükendi|var mı|fiyat/i.test(body) && has('urun_ara')) return call('urun_ara', { sorgu: word });
      if (id && /fatura|bakiye/i.test(body) && has('fatura_listesi')) return call('fatura_listesi', { musteri_id: id });
      if (has('cevap_gonder') && from) {
        const lines = findings();
        return call('cevap_gonder', {
          to: from,
          konu: subject.startsWith('Re:') ? subject : 'Re: ' + subject,
          metin: `Merhaba,\n\nTalebiniz alındı ve incelendi.\n${lines.map((l) => '- ' + l).join('\n')}\n\nSaygılarımızla,\nPergel Ofis Destek`,
        });
      }
      return final(replier);
    },
    addToolResults(r) {
      for (const x of r) results.push({ tool: calls.get(x.id) ?? '?', content: x.content });
    },
  };
}
