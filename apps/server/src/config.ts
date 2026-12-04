// Tüm ayarlar ortam değişkenlerinden okunur (.env.example'a bakın).
import { existsSync } from 'node:fs';
import path from 'node:path';

// Proje kökündeki .env varsa yükle (zaten tanımlı değişkenleri ezmez).
for (const dir of [process.cwd(), path.resolve(process.cwd(), '../..')]) {
  const file = path.join(dir, '.env');
  if (existsSync(file) && !process.env.VITEST) {
    process.loadEnvFile(file);
    break;
  }
}
const num = (v: string | undefined, d: number) => (v && Number.isFinite(Number(v)) ? Number(v) : d);
const list = (v: string | undefined) => (v ? v.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean) : []);

const PORT = num(process.env.PORT, 8892);

/** Varsayılan model listesi: OpenAI'da en fazla GPT-5; Claude'da Haiku/Sonnet 5.5 ve Opus 4.6–4.8 (Opus 5.x ve Fable kapalı). */
export const DEFAULT_ALLOWED_MODELS = [
  'gpt-4o-mini',
  'gpt-4.1-mini',
  'gpt-4.1',
  'gpt-5-nano',
  'gpt-5-mini',
  'gpt-5',
  'claude-haiku-5-5',
  'claude-sonnet-5-5',
  'claude-opus-4-6',
  'claude-opus-4-7',
  'claude-opus-4-8',
];
const HOST = process.env.HOST || '127.0.0.1';

export const config = {
  port: PORT,
  host: HOST,
  /** İzin verilen Host başlıkları (DNS rebinding koruması). "*" kontrolü kapatır (önerilmez). */
  allowedHosts: list(process.env.ALLOWED_HOSTS).length
    ? list(process.env.ALLOWED_HOSTS)
    : [`127.0.0.1:${PORT}`, `localhost:${PORT}`],
  allowedOrigins: list(process.env.ALLOWED_ORIGINS),
  trustProxy: process.env.TRUST_PROXY === 'true',
  enableDemo: process.env.ENABLE_DEMO !== 'false',
  anthropicToolModel: process.env.ANTHROPIC_TOOL_MODEL || undefined,
  host_keys: {
    openai: process.env.HOST_OPENAI_KEY || '',
    anthropic: process.env.HOST_ANTHROPIC_KEY || '',
    /** ISO tarih. Bu andan sonra host anahtarları otomatik devre dışı kalır. */
    expiresAt: process.env.HOST_KEYS_EXPIRE_AT ? Date.parse(process.env.HOST_KEYS_EXPIRE_AT) : null,
  },
  quota: {
    /** Host anahtarıyla, istemci (IP) başına saatlik çalıştırma sayısı */
    runsPerHour: num(process.env.HOST_RUNS_PER_HOUR, 20),
    /** Host anahtarıyla, tüm kullanıcılar için günlük toplam token */
    dailyTokens: num(process.env.HOST_DAILY_TOKENS, 2_000_000),
  },
  /** İstemci başına eşzamanlı çalıştırma */
  maxConcurrentPerClient: num(process.env.MAX_CONCURRENT_PER_CLIENT, 2),
  staticDir: process.env.STATIC_DIR,
  /** Seçilebilir modeller (virgülle). "*" hepsini açar. Demo her zaman açık. */
  allowedModels: list(process.env.ALLOWED_MODELS).length ? list(process.env.ALLOWED_MODELS) : DEFAULT_ALLOWED_MODELS,
  /** Doluysa /api/* yalnızca bu kodu bilenlere açık (workshop yayını). */
  workshopCode: (process.env.WORKSHOP_CODE ?? '').trim(),
  /** Tarayıcıda sürüm seçilmemişse açılacak sürüm: sandbox (varsayılan) ya da sim. */
  defaultEdition: process.env.DEFAULT_EDITION === 'sim' ? 'sim' : 'sandbox',
};

export const modelAllowed = (provider: string, model: string) =>
  provider === 'mock' || config.allowedModels.includes('*') || config.allowedModels.includes(model.toLowerCase());

export const hostKeysActive = () => config.host_keys.expiresAt === null || Date.now() < config.host_keys.expiresAt;
