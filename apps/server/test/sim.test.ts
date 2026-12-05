import { describe, expect, it } from 'vitest';
import { createMock, setConnection } from '@sandbox/core';
import { createApp } from '../src/app';

const app = createApp({ providers: { mock: createMock({ delay: [0, 2] }) } });
const H = (session: string) => ({ host: '127.0.0.1:8892', 'x-sim-session': session, 'content-type': 'application/json' });
const world = async (s: string) => (await app.request('/api/sim/world', { headers: H(s) })).json();

describe('simülasyon uçları', () => {
  it('oturumsuz istek reddedilir', async () => {
    const r = await app.request('/api/sim/world', { headers: { host: '127.0.0.1:8892' } });
    expect(r.status).toBe(400);
  });

  it('iki oturumun dünyası birbirinden ayrı', async () => {
    await app.request('/api/sim/mails', { method: 'POST', headers: H('oturum-aaaa'), body: JSON.stringify({ from: 'x@y.com', subject: 'deneme', body: 'merhaba' }) });
    const a = await world('oturum-aaaa');
    const b = await world('oturum-bbbb');
    expect(a.mails.length).toBe(b.mails.length + 1);
  });

  it('mail işlenir: akış biter, mail "işlendi" olur, cevap onaya düşer', async () => {
    const s = 'oturum-run1';
    const config = {
      mode: 'auto',
      question: 'yok sayılır',
      orchestrator: { name: 'Destek Yöneticisi', provider: 'mock', model: 'demo-fast', prompt: '', tools: setConnection(setConnection([], 'mail', true), 'politika', true) },
      agents: [{ name: 'CRM', provider: 'mock', model: 'demo-fast', prompt: '', tools: setConnection([], 'crm', true) }],
    };
    const r = await app.request('/api/sim/runs', { method: 'POST', headers: H(s), body: JSON.stringify({ config, mailId: 'MAIL-101' }) });
    expect(r.status).toBe(200);
    const lines = (await r.text()).trim().split('\n').map((l) => JSON.parse(l));
    expect(lines.at(-1).type).toBe('done');
    expect(lines[0].config.question).toMatch(/^Yeni müşteri maili geldi/);
    const w = await world(s);
    expect(w.mails.find((m: any) => m.id === 'MAIL-101').status).toBe('processed');
    const pending = w.actions.filter((a: any) => a.status === 'pending');
    expect(pending).toHaveLength(1);
    const ap = await app.request(`/api/sim/approvals/${pending[0].id}`, { method: 'POST', headers: H(s), body: JSON.stringify({ decision: 'approve' }) });
    expect((await ap.json()).status).toBe('applied');
    expect((await world(s)).mails.filter((m: any) => m.folder === 'sent')).toHaveLength(1);
    const reset = await (await app.request('/api/sim/reset', { method: 'POST', headers: H(s) })).json();
    expect(reset.mails.filter((m: any) => m.folder === 'sent')).toHaveLength(0);
  });

  it('red gerekçesinden politika önerisi: Demo gerekçeyi ekler, politikayı değiştirmez', async () => {
    const s = 'oturum-politika';
    const before = (await world(s)).policy;
    const r = await app.request('/api/sim/policy/suggest', {
      method: 'POST',
      headers: H(s),
      body: JSON.stringify({ reason: 'Sipariş no doğrulanmadan iade açılmaz.', provider: 'mock', model: 'demo-fast' }),
    });
    expect(r.status).toBe(200);
    const { policy } = await r.json();
    expect(policy.startsWith(before.trimEnd())).toBe(true);
    expect(policy).toContain('Sipariş no doğrulanmadan iade açılmaz.');
    expect((await world(s)).policy).toBe(before);
    const empty = await app.request('/api/sim/policy/suggest', { method: 'POST', headers: H(s), body: JSON.stringify({ reason: ' ', provider: 'mock' }) });
    expect(empty.status).toBe(400);
  });
});
