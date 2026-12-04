// Simülasyon bağlantıları: her bağlantı bir araç grubudur. Bağlantı kapalı = araç agent'a hiç verilmez.
// Tarayıcı ve sunucu ortak kullanır.

export type ConnectionId = 'mail' | 'crm' | 'stok' | 'satis' | 'islem' | 'politika';

export interface Connection {
  id: ConnectionId;
  label: string;
  desc: string;
  tools: string[];
  /** Bu bağlantıda yan etkili (onaya düşebilen) araçlar */
  sideEffects: string[];
}

export const CONNECTIONS: Connection[] = [
  { id: 'mail', label: 'Mail', desc: 'Mail geçmişini okur, müşteriye cevap gönderir', tools: ['mail_gecmisi', 'cevap_gonder'], sideEffects: ['cevap_gonder'] },
  { id: 'crm', label: 'CRM', desc: 'Müşteri kartı, yetkililer, ciro ve sıklık', tools: ['musteri_ara', 'musteri_detay'], sideEffects: [] },
  { id: 'stok', label: 'Stok', desc: 'Ürün kataloğu, fiyat, stok ve depo', tools: ['urun_ara', 'stok_durumu'], sideEffects: [] },
  { id: 'satis', label: 'Satış', desc: 'Siparişler, kargo ve faturalar (son 90 gün)', tools: ['siparis_listesi', 'siparis_detay', 'fatura_listesi'], sideEffects: [] },
  { id: 'islem', label: 'İşlemler', desc: 'İade, indirim, sipariş iptali', tools: ['iade_olustur', 'indirim_tanimla', 'siparis_iptal'], sideEffects: ['iade_olustur', 'indirim_tanimla', 'siparis_iptal'] },
  { id: 'politika', label: 'Politika', desc: 'Şirketin destek politikasını okur', tools: ['politika_oku'], sideEffects: [] },
];

export const SIM_TOOL_NAMES = CONNECTIONS.flatMap((c) => c.tools);

/** Bir agent'ın araç listesinden açık bağlantıları çıkarır (bağlantının tüm araçları varsa açık sayılır). */
export const connectionsOf = (tools: string[]): ConnectionId[] =>
  CONNECTIONS.filter((c) => c.tools.every((t) => tools.includes(t))).map((c) => c.id);

/** Bağlantıyı aç/kapat: araç listesine o bağlantının araçlarını ekler ya da çıkarır. */
export const setConnection = (tools: string[], id: ConnectionId, on: boolean): string[] => {
  const c = CONNECTIONS.find((x) => x.id === id)!;
  const rest = tools.filter((t) => !c.tools.includes(t));
  return on ? [...rest, ...c.tools] : rest;
};
