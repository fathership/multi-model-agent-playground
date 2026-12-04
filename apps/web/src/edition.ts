// Uygulama sürümü: Sandbox ya da Şirket simülasyonu. Gizli admin menüsünden değiştirilir.
// Tarayıcıda seçim yoksa sunucunun varsayılanı (DEFAULT_EDITION) geçerli olur.
export type Edition = 'sandbox' | 'sim';
let serverDefault: Edition = 'sandbox';
export const setServerEdition = (e: unknown) => {
  serverDefault = e === 'sim' ? 'sim' : 'sandbox';
};
export const getEdition = (): Edition => {
  const v = localStorage.getItem('sbx.edition');
  return v === 'sim' || v === 'sandbox' ? v : serverDefault;
};
export function setEdition(e: Edition) {
  localStorage.setItem('sbx.edition', e);
  location.hash = '';
  location.reload();
}
