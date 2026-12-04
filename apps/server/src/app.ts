import { createHash, timingSafeEqual } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getConnInfo } from '@hono/node-server/conninfo';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import {
  builtinTools,
  createAnthropic,
  createMock,
  createOpenAI,
  run,
  sandboxScenarios,
  summarize,
  type ModelInfo,
  type ProviderAdapter,
  type ProviderId,
  type RunConfig,
  type RunEvent,
  type Scenario,
} from '@sandbox/core';
import { config, modelAllowed } from './config';
import { resolveKeys } from './keys';
import { mountSim } from './sim';
import { acquireSlot, addHostTokens, checkHostQuota, hostUsage, releaseSlot } from './quota';

export interface AppDeps {
  providers?: Partial<Record<ProviderId, ProviderAdapter>>;
}

const LIMITS_TEXT = { question: 20000, prompt: 8000, name: 60 };

export function createApp(deps: AppDeps = {}) {
  const providers: Partial<Record<ProviderId, ProviderAdapter>> = deps.providers ?? {
    openai: createOpenAI(),
    anthropic: createAnthropic({ helperModel: config.anthropicToolModel }),
    ...(config.enableDemo ? { mock: createMock() } : {}),
  };
  const scenarios = sandboxScenarios;
  const runs = new Map<string, AbortController>();
  const modelCache = new Map<string, { at: number; models: ModelInfo[] }>();

  const app = new Hono();
  const clientId = (c: Context) => {
    if (config.trustProxy) {
      const fwd = c.req.header('x-forwarded-for')?.split(',')[0]?.trim();
      if (fwd) return fwd;
    }
    let ip = 'local';
    try {
      ip = getConnInfo(c).remote.address ?? 'local';
    } catch {
      /* yerel */
    }
    return ip;
  };
  /** Kota ve eşzamanlılık için katılımcı kimliği: IP + tarayıcı kimliği.
   *  Workshop'ta herkes aynı Wi-Fi'dan (aynı IP) çıkar; yalnız IP'ye göre sayılırsa tüm salon tek kişi sayılır. */
  const participantId = (c: Context) => {
    const ip = clientId(c);
    const cid = c.req.header('x-client-id') ?? '';
    return /^[\w-]{8,64}$/.test(cid) ? `${ip}|${cid}` : ip;
  };

  app.use('*', secureHeaders({ referrerPolicy: 'no-referrer', crossOriginEmbedderPolicy: false }));

  // DNS rebinding ve cross-site istek koruması: Host izin listesi + Origin kontrolü.
  app.use('/api/*', async (c, next) => {
    const host = (c.req.header('host') ?? '').toLowerCase();
    if (!config.allowedHosts.includes('*') && !config.allowedHosts.includes(host))
      return c.json({ error: 'Bu host’a izin verilmiyor.' }, 403);
    const origin = c.req.header('origin')?.toLowerCase();
    if (origin) {
      const ok = config.allowedOrigins.includes(origin) || origin === `http://${host}` || origin === `https://${host}`;
      if (!ok) return c.json({ error: 'Bu kaynaktan (origin) istek kabul edilmiyor.' }, 403);
    }
    c.header('Cache-Control', 'no-store');
    await next();
  });

  // Workshop kodu: WORKSHOP_CODE tanımlıysa API yalnızca kodu bilenlere açık (paylaşılan anahtarı korur).
  const digest = (v: string) => createHash('sha256').update(v).digest();
  const codeOk = (v: string | undefined) => !config.workshopCode || (!!v && timingSafeEqual(digest(v.trim()), digest(config.workshopCode)));
  // Yanlış kod denemeleri IP başına sayılır. Salondaki herkes aynı IP'den çıkabildiği için sınır geniş tutulur;
  // sınır dolunca kod hiç değerlendirilmez (tahmin yoluyla bulunamaz).
  const attempts = new Map<string, number[]>();
  const TOO_MANY = { error: 'Çok fazla hatalı deneme. Birkaç dakika sonra tekrar deneyin.' };
  const check = (c: Context, code: string | undefined): boolean | 'blocked' => {
    if (!config.workshopCode) return true;
    if (!code) return false;
    const ip = clientId(c);
    const recent = (attempts.get(ip) ?? []).filter((t) => Date.now() - t < 10 * 60_000);
    if (recent.length >= 100) return 'blocked';
    if (codeOk(code)) return true;
    attempts.set(ip, [...recent, Date.now()]);
    return false;
  };
  app.get('/api/access', (c) =>
    c.json({ required: !!config.workshopCode, ok: check(c, c.req.header('x-workshop-code')) === true, edition: config.defaultEdition }),
  );
  app.post('/api/access', async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const r = check(c, typeof body.code === 'string' ? body.code : '');
    if (r === 'blocked') return c.json(TOO_MANY, 429);
    return r ? c.json({ ok: true }) : c.json({ error: 'Kod hatalı.' }, 401);
  });
  app.use('/api/*', async (c, next) => {
    if (c.req.path === '/api/health' || c.req.path === '/api/access') return next();
    const r = check(c, c.req.header('x-workshop-code'));
    if (r === 'blocked') return c.json(TOO_MANY, 429);
    if (!r) return c.json({ error: 'Workshop kodu gerekli.', code: 'workshop_code' }, 401);
    await next();
  });
  app.use('/api/*', bodyLimit({ maxSize: 100_000, onError: (c) => c.json({ error: 'İstek çok büyük.' }, 413) }));

  app.get('/api/health', (c) => c.json({ ok: true }));

  app.get('/api/providers', (c) => {
    const { sources } = resolveKeys(c.req.header('x-provider-keys'));
    return c.json({
      providers: Object.values(providers).map((p) => ({
        id: p!.id,
        label: p!.label,
        connected: !!sources[p!.id],
        source: sources[p!.id] ?? null,
        capabilities: { webSearch: typeof p!.webSearch === 'function', python: typeof p!.runPython === 'function' },
      })),
      host: {
        openai: !!config.host_keys.openai,
        anthropic: !!config.host_keys.anthropic,
        expiresAt: config.host_keys.expiresAt,
        usage: hostUsage(),
      },
      tools: builtinTools.map((t) => ({ name: t.spec.name, label: t.label, kind: t.kind, capability: t.capability ?? null })),
    });
  });

  app.post('/api/providers/:id/verify', async (c) => {
    const p = providers[c.req.param('id') as ProviderId];
    if (!p) return c.json({ error: 'Bilinmeyen provider.' }, 404);
    const body = await c.req.json().catch(() => ({}));
    const key = typeof body.key === 'string' ? body.key.trim() : '';
    if (!key) return c.json({ error: 'API anahtarı girin.' }, 400);
    try {
      await p.verify(key, c.req.raw.signal);
      return c.json({ ok: true });
    } catch (e) {
      return c.json({ error: (e as Error).message }, 400);
    }
  });

  app.get('/api/models', async (c) => {
    const { keys } = resolveKeys(c.req.header('x-provider-keys'));
    const models: ModelInfo[] = [];
    const errors: Record<string, string> = {};
    await Promise.all(
      Object.values(providers).map(async (p) => {
        const key = keys[p!.id];
        if (!key) return;
        const cacheKey = p!.id + ':' + createHash('sha256').update(key).digest('hex');
        const hit = modelCache.get(cacheKey);
        if (hit && Date.now() - hit.at < 10 * 60_000) return void models.push(...hit.models);
        try {
          const list = await p!.listModels(key, c.req.raw.signal);
          modelCache.set(cacheKey, { at: Date.now(), models: list });
          models.push(...list);
        } catch (e) {
          errors[p!.id] = (e as Error).message;
          models.push(...(p!.fallbackModels?.() ?? []));
        }
      }),
    );
    const order: ProviderId[] = ['anthropic', 'openai', 'mock'];
    models.sort((a, b) => order.indexOf(a.provider) - order.indexOf(b.provider));
    return c.json({ models: models.filter((m) => modelAllowed(m.provider, m.id)), errors });
  });

  app.get('/api/scenarios', (c) => c.json({ scenarios: scenarios.map(summarize) }));

  /** Ortak çalıştırma akışı (NDJSON): doğrulama, kota, durdurma. Sandbox ve simülasyon aynı yolu kullanır. */
  const startRun = (c: Context, config_: RunConfig, scenario: Scenario | undefined, after?: (ok: boolean, runId: string) => void) => {
    const tooLong =
      typeof config_?.question !== 'string' ||
      config_.question.length > LIMITS_TEXT.question ||
      [config_.orchestrator, ...(config_.agents ?? []), ...(config_.verifier ? [config_.verifier] : [])].some(
        (a) => !a || String(a.prompt ?? '').length > LIMITS_TEXT.prompt || String(a.name ?? '').length > LIMITS_TEXT.name,
      );
    if (tooLong) return c.json({ error: 'Soru, ad veya talimat çok uzun.' }, 400);

    const { keys, sources } = resolveKeys(c.req.header('x-provider-keys'));
    const used = new Set([config_.orchestrator, ...config_.agents, ...(config_.verifier ? [config_.verifier] : [])].map((a) => a.provider));
    const usesHost = [...used].some((p) => sources[p] === 'host');
    const blocked = [config_.orchestrator, ...config_.agents, ...(config_.verifier ? [config_.verifier] : [])].find((a) => !!keys[a.provider] && !modelAllowed(a.provider, a.model));
    if (blocked) return c.json({ error: `${blocked.name}: ${blocked.model} modeli bu kurulumda kapalı. Listeden başka bir model seçin.` }, 400);
    const client = participantId(c);
    if (usesHost) {
      const denied = checkHostQuota(client);
      if (denied) return c.json({ error: denied }, 429);
    }
    if (!acquireSlot(client)) return c.json({ error: 'Aynı anda çok fazla çalıştırma var. Birinin bitmesini bekleyin.' }, 429);

    const runId = crypto.randomUUID();
    const ac = new AbortController();
    runs.set(runId, ac);
    c.req.raw.signal.addEventListener('abort', () => ac.abort());
    const enc = new TextEncoder();
    let closed = false;

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const write = (e: object) => {
          if (!closed) controller.enqueue(enc.encode(JSON.stringify(e) + '\n'));
        };
        run(config_, {
          providers,
          keys,
          scenario,
          runId,
          signal: ac.signal,
          emit: (e: RunEvent) => write(e),
        })
          .then((r) => {
            if (usesHost) addHostTokens(r.tokens);
            after?.(true, runId);
          })
          .catch((e: Error) => {
            after?.(false, runId);
            write({ v: 2, runId, t: Date.now(), type: 'error', text: ac.signal.aborted ? 'Çalıştırma durduruldu.' : e.message });
          })
          .finally(() => {
            runs.delete(runId);
            releaseSlot(client);
            if (!closed) {
              closed = true;
              controller.close();
            }
          });
      },
      cancel() {
        // İstemci bağlantıyı kesti: ücretli çağrıları durdur.
        closed = true;
        ac.abort();
      },
    });
    return new Response(stream, {
      headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no', 'X-Run-Id': runId },
    });
  };

  app.post('/api/runs', async (c) => {
    let config_: RunConfig;
    try {
      config_ = await c.req.json();
    } catch {
      return c.json({ error: 'Geçersiz JSON.' }, 400);
    }
    return startRun(c, config_, scenarios.find((s) => s.id === config_?.scenarioId));
  });

  app.delete('/api/runs/:id', (c) => {
    const ac = runs.get(c.req.param('id'));
    if (!ac) return c.json({ error: 'Çalıştırma bulunamadı.' }, 404);
    ac.abort();
    return c.json({ ok: true });
  });

  mountSim(app, startRun);

  app.all('/api/*', (c) => c.json({ error: 'Bulunamadı.' }, 404));

  // Prod: derlenmiş web arayüzünü sun (SPA).
  const here = path.dirname(fileURLToPath(import.meta.url));
  const staticDir = config.staticDir ?? path.resolve(here, '../../web/dist');
  if (existsSync(path.join(staticDir, 'index.html'))) {
    const index = readFileSync(path.join(staticDir, 'index.html'), 'utf8');
    app.use('/assets/*', serveStatic({ root: path.relative(process.cwd(), staticDir) }));
    // Kökteki statik dosyalar (favicon, logolar…): index.html dışındaki her dosya kendi yolunda sunulur.
    for (const f of readdirSync(staticDir, { withFileTypes: true }))
      if (f.isFile() && f.name !== 'index.html') app.use('/' + f.name, serveStatic({ root: path.relative(process.cwd(), staticDir) }));
    app.get('*', (c) => {
      c.header('Cache-Control', 'no-cache');
      return c.html(index);
    });
  } else {
    app.get('/', (c) => c.text('Arayüz derlenmemiş. Geliştirme için: npm run dev  ·  Prod için: npm run build'));
  }

  return app;
}
