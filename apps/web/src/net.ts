// Tüm /api isteklerine katılımcı kimliği ve (varsa) workshop kodu eklenir.
const CODE_KEY = 'sbx.workshop';
const CLIENT_KEY = 'sbx.client';

/** Tarayıcı başına kalıcı katılımcı kimliği: kota ve eşzamanlılık IP yerine buna göre sayılır. */
const clientId = (() => {
  let id = localStorage.getItem(CLIENT_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(CLIENT_KEY, id);
  }
  return id;
})();

export const workshopCode = {
  get: () => localStorage.getItem(CODE_KEY) ?? '',
  set: (v: string) => localStorage.setItem(CODE_KEY, v.trim()),
  clear: () => localStorage.removeItem(CODE_KEY),
};

const isApi = (url: string) => url.startsWith('/api/') || url.startsWith(location.origin + '/api/');

export function installFetch() {
  const orig = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!isApi(url)) return orig(input, init);
    const headers = new Headers(init.headers ?? (input instanceof Request ? input.headers : undefined));
    headers.set('X-Client-Id', clientId);
    const code = workshopCode.get();
    if (code) headers.set('X-Workshop-Code', code);
    const r = await orig(input, { ...init, headers });
    if (r.status === 401) {
      const d = await r.clone().json().catch(() => null);
      // Kod değişti ya da geçersiz: kod ekranına dön.
      if ((d as { code?: string } | null)?.code === 'workshop_code') {
        workshopCode.clear();
        location.reload();
      }
    }
    return r;
  };
}

/**
 * Sahnedeki QR bağlantısı (…/?kod=XXXX): kod saklanır ve adres çubuğundan silinir,
 * böylece ekran paylaşımında ya da yer imlerinde görünmez.
 */
export function takeUrlCode(): string | null {
  const url = new URL(location.href);
  const code = url.searchParams.get('kod') ?? url.searchParams.get('code');
  if (code === null) return null;
  url.searchParams.delete('kod');
  url.searchParams.delete('code');
  history.replaceState(null, '', url.pathname + url.search + url.hash);
  if (code.trim()) workshopCode.set(code);
  return code.trim();
}

export type Access = { required: boolean; ok: boolean; edition?: string };

/** Kod gerekiyor mu, kayıtlı kod geçerli mi, varsayılan sürüm ne? */
export async function accessStatus(): Promise<Access> {
  try {
    const r = await fetch('/api/access');
    return r.ok ? await r.json() : { required: false, ok: true };
  } catch {
    return { required: false, ok: true };
  }
}
