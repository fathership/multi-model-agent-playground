// Şirket simülasyonu uçları (/api/sim/*). Her tarayıcı oturumunun kendi dünyası olur (X-Sim-Session).
// Sandbox uçlarına dokunmaz; çalıştırma ortak startRun akışını kullanır.
import type { Context, Hono } from 'hono';
import { addMail, createWorld, resolveApproval, simScenario, type RunConfig, type Scenario, type World } from '@sandbox/core';

type StartRun = (c: Context, config: RunConfig, scenario: Scenario | undefined, after?: (ok: boolean, runId: string) => void) => Response | Promise<Response>;

const TTL = 24 * 3600_000;
const MAX_SESSIONS = 500;
const LIMITS = { from: 200, subject: 300, body: 8000, policy: 8000 };

export function mountSim(app: Hono, startRun: StartRun) {
  const worlds = new Map<string, { world: World; at: number }>();

  const session = (c: Context) => {
    const id = c.req.header('x-sim-session') ?? '';
    return /^[\w-]{8,64}$/.test(id) ? id : null;
  };
  const world = (id: string) => {
    const now = Date.now();
    for (const [k, v] of worlds) if (now - v.at > TTL) worlds.delete(k);
    let e = worlds.get(id);
    if (!e) {
      if (worlds.size >= MAX_SESSIONS) {
        const oldest = [...worlds.entries()].sort((a, b) => a[1].at - b[1].at)[0];
        if (oldest) worlds.delete(oldest[0]);
      }
      e = { world: createWorld(), at: now };
      worlds.set(id, e);
    }
    e.at = now;
    return e.world;
  };
  const withWorld = (fn: (c: Context, w: World) => Response | Promise<Response>) => (c: Context) => {
    const id = session(c);
    if (!id) return c.json({ error: 'Simülasyon oturumu eksik (X-Sim-Session).' }, 400);
    return fn(c, world(id));
  };
  const body = async (c: Context): Promise<Record<string, unknown>> => {
    const b = await c.req.json().catch(() => null);
    return b && typeof b === 'object' && !Array.isArray(b) ? (b as Record<string, unknown>) : {};
  };

  app.get('/api/sim/world', withWorld((c, w) => c.json(w)));

  app.post(
    '/api/sim/mails',
    withWorld(async (c, w) => {
      const b = await body(c);
      const from = typeof b.from === 'string' ? b.from.trim() : '';
      const subject = typeof b.subject === 'string' ? b.subject : '';
      const text = typeof b.body === 'string' ? b.body : '';
      if (!from || !text.trim()) return c.json({ error: 'Gönderen ve mail metni gerekli.' }, 400);
      if (from.length > LIMITS.from || subject.length > LIMITS.subject || text.length > LIMITS.body) return c.json({ error: 'Mail çok uzun.' }, 400);
      if (w.mails.length > 300) return c.json({ error: 'Gelen kutusu dolu; simülasyonu sıfırlayın.' }, 400);
      return c.json(addMail(w, { from, fromName: typeof b.fromName === 'string' ? b.fromName.slice(0, 80) : undefined, subject, body: text }));
    }),
  );

  app.post(
    '/api/sim/approvals/:id',
    withWorld(async (c, w) => {
      const b = await body(c);
      if (b.decision !== 'approve' && b.decision !== 'reject') return c.json({ error: 'decision: approve | reject' }, 400);
      try {
        return c.json(resolveApproval(w, c.req.param('id') ?? '', b.decision === 'approve'));
      } catch (e) {
        return c.json({ error: (e as Error).message }, 400);
      }
    }),
  );

  app.put(
    '/api/sim/settings',
    withWorld(async (c, w) => {
      const b = await body(c);
      if (typeof b.approvalMode === 'boolean') w.approvalMode = b.approvalMode;
      if (typeof b.wrapMail === 'boolean') w.wrapMail = b.wrapMail;
      return c.json({ approvalMode: w.approvalMode, wrapMail: w.wrapMail });
    }),
  );

  app.put(
    '/api/sim/policy',
    withWorld(async (c, w) => {
      const b = await body(c);
      if (typeof b.policy !== 'string' || b.policy.length > LIMITS.policy) return c.json({ error: 'Politika metni geçersiz ya da çok uzun.' }, 400);
      w.policy = b.policy;
      return c.json({ ok: true });
    }),
  );

  // Red gerekçesinden politika önerisi. Modele yalnızca mevcut politika, reddedilen işlemin özeti ve
  // kullanıcının gerekçesi gider; mail gövdesi gitmez (maildeki injection politikaya sızmasın).
  // Demo'da gerekçe olduğu gibi madde olarak eklenir. Gerçek modelde ortak startRun akışı (kota, anahtar) kullanılır.
  app.post(
    '/api/sim/policy/suggest',
    withWorld(async (c, w) => {
      const b = await body(c);
      const reason = typeof b.reason === 'string' ? b.reason.trim() : '';
      const provider = typeof b.provider === 'string' ? b.provider : '';
      const model = typeof b.model === 'string' ? b.model : '';
      if (!reason || reason.length > 1000) return c.json({ error: 'Gerekçe gerekli (en fazla 1000 karakter).' }, 400);
      const a = w.actions.find((x) => x.id === b.actionId);
      const what = a ? `${a.type} · ${a.ozet}` : 'belirtilmedi';
      if (provider === 'mock' || !provider || !model) {
        return c.json({ policy: `${w.policy.trimEnd()}\n- ${reason.replace(/\s+/g, ' ')} (reddedilen işlem: ${what})\n` });
      }
      const question =
        `MEVCUT POLİTİKA:\n<<<\n${w.policy}\n>>>\n\nREDDEDİLEN İŞLEM: ${what}\nYÖNETİCİNİN RED GEREKÇESİ: ${reason}\n\n` +
        'Gerekçeyi politikaya kalıcı bir kural olarak işle ve güncellenmiş politikanın TAMAMINI yaz.';
      const prompt =
        'Bir şirketin destek politikası editörüsün. Yöneticinin red gerekçesini açık, uygulanabilir bir politika maddesine çevir. ' +
        'Uygun bölüme ekle; aynı konuda madde varsa onu güncelle, çelişen ya da tekrar eden maddeleri birleştir. Diğer maddeleri olduğu gibi koru, biçimi bozma. ' +
        'Cevabın yalnızca güncellenmiş politika metninin tamamı olsun: açıklama, başlık ya da kod bloğu ekleme.';
      const config = {
        mode: 'auto',
        question,
        orchestrator: { name: 'Politika Editörü', provider, model, prompt, tools: [] },
        agents: [],
      } as unknown as RunConfig;
      return startRun(c, config, undefined);
    }),
  );

  app.post('/api/sim/reset', (c) => {
    const id = session(c);
    if (!id) return c.json({ error: 'Simülasyon oturumu eksik (X-Sim-Session).' }, 400);
    const prev = worlds.get(id)?.world;
    const fresh = createWorld();
    // Ayarlar sıfırlamada korunur; veri, mailler ve işlemler başa döner.
    if (prev) Object.assign(fresh, { approvalMode: prev.approvalMode, wrapMail: prev.wrapMail });
    worlds.set(id, { world: fresh, at: Date.now() });
    return c.json(fresh);
  });

  app.post(
    '/api/sim/runs',
    withWorld(async (c, w) => {
      const b = await body(c);
      const config = b.config as RunConfig | undefined;
      const mailId = typeof b.mailId === 'string' ? b.mailId : '';
      const mail = w.mails.find((m) => m.id === mailId && m.folder === 'inbox');
      if (!config || typeof config !== 'object' || !mail) return c.json({ error: 'Geçersiz çalıştırma ya da mail bulunamadı.' }, 400);
      const scenario = simScenario(w, mailId);
      // Görev metni sunucuda dünyadan kurulur; istemcinin gönderdiği soru kullanılmaz.
      return startRun(c, { ...config, question: scenario.question, scenarioId: scenario.id }, scenario, (ok, runId) => {
        mail.status = ok ? 'processed' : 'failed';
        mail.runId = runId;
      });
    }),
  );
}
