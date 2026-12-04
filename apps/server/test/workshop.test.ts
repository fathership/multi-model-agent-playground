import { afterEach, describe, expect, it } from 'vitest';
import { createMock, type ProviderAdapter } from '@sandbox/core';
import { createApp } from '../src/app';
import { config } from '../src/config';

// Anahtar doğrulaması gerektirmeyen sahte Anthropic: yalnızca model listesi döner.
const fakeAnthropic = {
  id: 'anthropic',
  label: 'Anthropic',
  listModels: async () =>
    ['claude-fable-5-2', 'claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'].map((id) => ({ id, provider: 'anthropic', label: id, tier: '', reasoning: true, budget: 1000 })),
} as unknown as ProviderAdapter;
const app = createApp({ providers: { mock: createMock({ delay: [20, 30] }), anthropic: fakeAnthropic } });
const H = { host: '127.0.0.1:8892' };
const ag = (name: string, provider = 'mock', model = 'demo-fast') => ({ name, provider, model, prompt: '', tools: [] });
const cfg = (model?: [string, string]) => ({
  mode: 'auto',
  question: 'Merhaba',
  orchestrator: model ? ag('Yönetici', ...model) : ag('Yönetici'),
  agents: [ag('A')],
});
const post = (body: unknown, h: Record<string, string> = {}) =>
  app.request('/api/runs', { method: 'POST', headers: { ...H, 'content-type': 'application/json', ...h }, body: JSON.stringify(body) });

afterEach(() => {
  config.workshopCode = '';
});

describe('model kısıtı', () => {
  it('kapalı model listede görünmez', async () => {
    const keys = Buffer.from(JSON.stringify({ anthropic: 'x' })).toString('base64');
    const r = await app.request('/api/models', { headers: { ...H, 'x-provider-keys': keys } });
    const ids = (await r.json()).models.map((m: { id: string }) => m.id);
    expect(ids).toEqual(expect.arrayContaining(['claude-sonnet-5-5', 'claude-haiku-5-5', 'demo-fast']));
    expect(ids).not.toContain('claude-opus-5-5');
    expect(ids).not.toContain('claude-fable-5-2');
  });
  it('kapalı modelle çalıştırma reddedilir', async () => {
    const keys = Buffer.from(JSON.stringify({ anthropic: 'x' })).toString('base64');
    const r = await post(cfg(['anthropic', 'claude-fable-5-2']), { 'x-provider-keys': keys });
    expect(r.status).toBe(400);
    expect((await r.json()).error).toMatch(/kapalı/);
  });
});

describe('katılımcı başına eşzamanlılık', () => {
  it('aynı IP, farklı tarayıcılar ayrı sayılır; aynı tarayıcı sınıra takılır', async () => {
    const same = await Promise.all([1, 2, 3].map(() => post(cfg(), { 'x-client-id': 'katilimci-aaaa' })));
    expect(same.map((r) => r.status).sort()).toEqual([200, 200, 429]);
    const diff = await Promise.all([1, 2, 3].map((i) => post(cfg(), { 'x-client-id': `katilimci-${i}xyz` })));
    expect(diff.map((r) => r.status)).toEqual([200, 200, 200]);
    await Promise.all([...same, ...diff].map((r) => r.text()));
  });
});

describe('workshop kodu', () => {
  it('kod tanımlıyken API kodsuz kapalı, kodla açık; sağlık ucu her zaman açık', async () => {
    config.workshopCode = 'pergel-42';
    const no = await app.request('/api/providers', { headers: H });
    expect(no.status).toBe(401);
    expect((await no.json()).code).toBe('workshop_code');
    expect((await app.request('/api/providers', { headers: { ...H, 'x-workshop-code': 'pergel-42' } })).status).toBe(200);
    expect((await app.request('/api/health', { headers: H })).status).toBe(200);
    expect(await (await app.request('/api/access', { headers: H })).json()).toMatchObject({ required: true, ok: false });
  });
  it('kod doğrulama: yanlış 401, doğru 200', async () => {
    config.workshopCode = 'pergel-42';
    const send = (code: string) =>
      app.request('/api/access', { method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ code }) });
    expect((await send('yanlis')).status).toBe(401);
    expect((await send('pergel-42')).status).toBe(200);
  });
  it('kod tanımlı değilse API açık', async () => {
    expect((await app.request('/api/providers', { headers: H })).status).toBe(200);
    expect(await (await app.request('/api/access', { headers: H })).json()).toMatchObject({ required: false, ok: true, edition: 'sandbox' });
  });
  it('çok sayıda yanlış denemeden sonra doğru kod da değerlendirilmez (tahminle bulunamaz)', async () => {
    config.workshopCode = 'pergel-42';
    const fresh = createApp({ providers: { mock: createMock({ delay: [20, 30] }) } });
    const send = (code: string) =>
      fresh.request('/api/access', { method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ code }) });
    for (let i = 0; i < 100; i++) await send('yanlis-' + i);
    expect((await send('pergel-42')).status).toBe(429);
    expect(await (await fresh.request('/api/access', { headers: { ...H, 'x-workshop-code': 'pergel-42' } })).json()).toMatchObject({ ok: false });
    expect((await fresh.request('/api/providers', { headers: { ...H, 'x-workshop-code': 'yanlis' } })).status).toBe(429);
  });
  it('varsayılan sürüm /api/access ile bildirilir', async () => {
    config.defaultEdition = 'sim';
    expect(await (await app.request('/api/access', { headers: H })).json()).toMatchObject({ edition: 'sim' });
    config.defaultEdition = 'sandbox';
  });
});
