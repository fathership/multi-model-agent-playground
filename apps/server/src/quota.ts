import { config } from './config';

// Bellek içi sayaçlar. Tek süreçli dağıtım için yeterli; çok örnekli dağıtımda Redis vb. ile değiştirin.
const runsByClient = new Map<string, number[]>();
const active = new Map<string, number>();
let day = new Date().toISOString().slice(0, 10);
let hostTokensToday = 0;

const rollDay = () => {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) {
    day = today;
    hostTokensToday = 0;
  }
};

/** Host anahtarıyla çalıştırma izni. Reddedilirse açıklama döner. */
export function checkHostQuota(client: string): string | null {
  rollDay();
  if (hostTokensToday >= config.quota.dailyTokens) return 'Paylaşılan anahtarın günlük token kotası doldu. Kendi anahtarınızı ekleyebilirsiniz.';
  const now = Date.now();
  const recent = (runsByClient.get(client) ?? []).filter((t) => now - t < 3600_000);
  if (recent.length >= config.quota.runsPerHour)
    return `Paylaşılan anahtarla saatte en fazla ${config.quota.runsPerHour} çalıştırma yapılabilir. Kendi anahtarınızı ekleyebilirsiniz.`;
  recent.push(now);
  runsByClient.set(client, recent);
  return null;
}

export function addHostTokens(n: number) {
  rollDay();
  hostTokensToday += n;
}

export function hostUsage() {
  rollDay();
  return { tokensToday: hostTokensToday, dailyTokens: config.quota.dailyTokens, runsPerHour: config.quota.runsPerHour };
}

export function acquireSlot(client: string): boolean {
  const n = active.get(client) ?? 0;
  if (n >= config.maxConcurrentPerClient) return false;
  active.set(client, n + 1);
  return true;
}

export function releaseSlot(client: string) {
  const n = (active.get(client) ?? 1) - 1;
  if (n <= 0) active.delete(client);
  else active.set(client, n);
}
