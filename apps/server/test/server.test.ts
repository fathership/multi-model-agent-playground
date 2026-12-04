import { describe, expect, it } from 'vitest';
import { createMock } from '@sandbox/core';
import { createApp } from '../src/app';

const app = createApp({ providers: { mock: createMock({ delay: [5, 10] }) } });
const H = { host: '127.0.0.1:8892' };
const cfg = (question = '847293 × 72641 kaçtır?') => ({
  mode: 'all',
  question,
  orchestrator: { name: 'Orchestrator', provider: 'mock', model: 'demo-fast', prompt: '', tools: [] },
  agents: [{ name: 'A', provider: 'mock', model: 'demo-fast', prompt: '', tools: ['calculator'] }],
});

describe('sunucu güvenliği', () => {
  it('izin listesinde olmayan Host reddedilir (DNS rebinding)', async () => {
    const r = await app.request('/api/providers', { headers: { host: 'evil.example:8892' } });
    expect(r.status).toBe(403);
  });
  it('yabancı Origin reddedilir', async () => {
    const r = await app.request('/api/runs', { method: 'POST', headers: { ...H, origin: 'http://evil.example' }, body: JSON.stringify(cfg()) });
    expect(r.status).toBe(403);
  });
  it('aynı origin kabul edilir', async () => {
    const r = await app.request('/api/providers', { headers: { ...H, origin: 'http://127.0.0.1:8892' } });
    expect(r.status).toBe(200);
    const d = await r.json();
    expect(d.providers.find((p: any) => p.id === 'mock').connected).toBe(true);
  });
});

describe('çalıştırma akışı', () => {
  it('NDJSON olayları akar ve done ile biter', async () => {
    const r = await app.request('/api/runs', { method: 'POST', headers: H, body: JSON.stringify(cfg()) });
    expect(r.headers.get('content-type')).toContain('ndjson');
    const events = (await r.text()).trim().split('\n').map((l) => JSON.parse(l));
    expect(events[0].type).toBe('start');
    expect(events.some((e) => e.type === 'result' && e.result === 847293 * 72641)).toBe(true);
    expect(events.at(-1).type).toBe('done');
  });

  it('DELETE ile durdurulan çalıştırma error olayıyla kapanır', async () => {
    const r = await app.request('/api/runs', { method: 'POST', headers: H, body: JSON.stringify(cfg()) });
    const id = r.headers.get('x-run-id')!;
    const del = await app.request('/api/runs/' + id, { method: 'DELETE', headers: H });
    expect(del.status).toBe(200);
    const events = (await r.text()).trim().split('\n').map((l) => JSON.parse(l));
    expect(events.at(-1)).toMatchObject({ type: 'error', text: 'Çalıştırma durduruldu.' });
  });

  it('bağlı olmayan provider açık hata döndürür', async () => {
    const bad = { ...cfg(), agents: [{ ...cfg().agents[0], provider: 'openai' }] };
    const r = await app.request('/api/runs', { method: 'POST', headers: H, body: JSON.stringify(bad) });
    const events = (await r.text()).trim().split('\n').map((l) => JSON.parse(l));
    expect(events.at(-1).type).toBe('error');
  });
});
