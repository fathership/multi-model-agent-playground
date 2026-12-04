import type { ProviderId, ProviderKeys } from '@sandbox/core';
import { config, hostKeysActive } from './config';

export type KeySource = 'user' | 'host' | 'demo';

export interface ResolvedKeys {
  keys: ProviderKeys;
  sources: Partial<Record<ProviderId, KeySource>>;
}

/**
 * İstemcinin anahtarları X-Provider-Keys başlığında base64(JSON) olarak gelir.
 * Sunucu bunları saklamaz ve loglamaz; yalnızca bu istekte kullanır.
 * Kullanıcı anahtarı yoksa (ve süresi dolmadıysa) host anahtarı kullanılır.
 */
export function resolveKeys(header: string | undefined): ResolvedKeys {
  let user: ProviderKeys = {};
  if (header) {
    try {
      const parsed = JSON.parse(Buffer.from(header, 'base64').toString('utf8'));
      if (parsed && typeof parsed === 'object') user = parsed;
    } catch {
      /* geçersiz başlık yok sayılır */
    }
  }
  const keys: ProviderKeys = {};
  const sources: ResolvedKeys['sources'] = {};
  for (const id of ['openai', 'anthropic'] as const) {
    const u = typeof user[id] === 'string' ? user[id]!.trim() : '';
    if (u) {
      keys[id] = u;
      sources[id] = 'user';
    } else if (config.host_keys[id] && hostKeysActive()) {
      keys[id] = config.host_keys[id];
      sources[id] = 'host';
    }
  }
  if (config.enableDemo) {
    keys.mock = 'demo';
    sources.mock = 'demo';
  }
  return { keys, sources };
}
