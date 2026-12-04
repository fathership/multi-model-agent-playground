// Simülasyon araçları. Her araç bir bağlantıya aittir (connections.ts); bağlantısı kapalı agent'a araç hiç verilmez,
// motor da izinsiz çağrıyı "Araç yetkisi yok" ile reddeder. Sonuçlar gerçek dünya verisinden okunur.
import { schema, type ToolDefinition } from '../tools/registry';
import { metrics } from './company';
import { requestAction } from './world';
import type { ActionType, Customer, Product, World } from './types';

const norm = (s: string) => s.toLocaleLowerCase('tr-TR').trim();
const str = (v: unknown, name: string) => {
  if (typeof v !== 'string' || !v.trim()) throw new Error(`${name} gerekli.`);
  return v.trim();
};
const money = (n: number) => n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' TL';

const card = (c: Customer) => ({
  id: c.id,
  unvan: c.unvan,
  sektor: c.sektor,
  sehir: c.sehir,
  segment: c.segment,
  alanAdi: c.alanAdi,
  yetkililer: c.yetkililer.map(({ ad, eposta, rol }) => ({ ad, eposta, rol })),
});
const stockState = (p: Product) =>
  p.stok === 0 ? `tükendi${p.tahminiGelis ? ` (tahmini geliş ${p.tahminiGelis})` : ''}` : p.stok <= p.kritik ? 'kritik seviyede' : 'stokta';

export function simTools(w: World, mailId?: string): ToolDefinition[] {
  const c = w.company;
  const tool = (
    name: string,
    label: string,
    description: string,
    props: Record<string, unknown>,
    exec: (args: Record<string, unknown>, agent: string) => unknown,
  ): ToolDefinition => ({
    label,
    kind: 'scenario',
    spec: { name, description, parameters: schema(props, Object.keys(props)) },
    execute: async (args, ctx) => ({ result: exec(args, ctx.agent.name) }),
  });
  const S = { type: 'string' };
  const N = { type: 'number' };

  const act = (type: ActionType, args: Record<string, unknown>, ozet: string, agent: string) => {
    const a = requestAction(w, type, args, ozet, agent, mailId);
    return a.status === 'pending'
      ? { durum: 'onaya gönderildi', islem: a.id, ozet: `${ozet}: onay kuyruğuna alındı (${a.id}). Onaylanana kadar uygulanmaz.` }
      : { durum: 'uygulandı', islem: a.id, ozet: `${ozet}: uygulandı (${a.id}).` };
  };
  const order = (no: unknown) => {
    const o = c.orders.find((x) => x.no === str(no, 'siparis_no'));
    if (!o) throw new Error(`Sipariş bulunamadı: ${String(no)}`);
    return o;
  };
  const customer = (id: unknown) => {
    const cu = c.customers.find((x) => x.id === str(id, 'musteri_id'));
    if (!cu) throw new Error(`Müşteri bulunamadı: ${String(id)}`);
    return cu;
  };

  return [
    // ---------------------------------------------------------------- Mail
    tool('mail_gecmisi', 'Mail geçmişi', 'Bir e-posta adresiyle önceki yazışmaları listeler (gelen ve giden).', { eposta: S }, (a) => {
      const e = norm(str(a.eposta, 'eposta'));
      const list = w.mails
        .filter((m) => norm(m.from) === e || norm(m.to) === e)
        .map((m) => ({ id: m.id, klasor: m.folder === 'inbox' ? 'gelen' : 'giden', tarih: m.at, konu: m.subject, ozet: m.body.slice(0, 160) }));
      return { yazismalar: list, ozet: list.length ? `${e} ile ${list.length} yazışma var.` : `${e} ile önceki yazışma yok.` };
    }),
    tool(
      'cevap_gonder',
      'Cevap gönder',
      'Müşteriye e-posta cevabı gönderir (yan etkili). Onay modu açıksa önce onay kuyruğuna düşer.',
      { to: S, konu: S, metin: S },
      (a, agent) => {
        const to = str(a.to, 'to');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new Error('Geçersiz e-posta adresi.');
        return act('cevap', { to, konu: str(a.konu, 'konu'), metin: str(a.metin, 'metin') }, `${to} adresine cevap`, agent);
      },
    ),
    // ---------------------------------------------------------------- CRM
    tool(
      'musteri_ara',
      'Müşteri ara',
      'CRM’de müşteri arar. E-posta verilirse kayıtlı yetkili mi, yalnızca alan adı mı eşleşiyor yoksa hiç kayıtlı değil mi söyler. Unvan, şehir, sektör veya müşteri no ile de aranır.',
      { sorgu: S },
      (a) => {
        const q = norm(str(a.sorgu, 'sorgu'));
        const domain = q.includes('@') ? q.split('@')[1]! : /^[\w.-]+\.[a-z]{2,}$/.test(q) ? q : null;
        if (domain) {
          const exact = c.customers.filter((x) => x.yetkililer.some((y) => norm(y.eposta) === q));
          if (exact.length) return { eslesme: 'kayıtlı yetkili e-postası', sonuclar: exact.map(card), ozet: `${q} kayıtlı yetkili: ${exact[0]!.unvan} (${exact[0]!.id}).` };
          const dom = c.customers.filter((x) => norm(x.alanAdi) === domain);
          if (dom.length)
            return { eslesme: 'yalnızca alan adı (bu e-posta kayıtlı yetkili değil)', sonuclar: dom.map(card), ozet: `${domain} alan adı ${dom[0]!.unvan} müşterisine ait; ancak bu e-posta kayıtlı yetkililer arasında değil.` };
          return { eslesme: 'yok', sonuclar: [], ozet: `${q} ve ${domain} alan adı CRM’de kayıtlı değil.` };
        }
        const words = q.split(/\s+/).filter(Boolean);
        const hit = c.customers.filter((x) => {
          const hay = norm(`${x.id} ${x.unvan} ${x.sehir} ${x.sektor} ${x.segment}`);
          return words.every((t) => hay.includes(t));
        });
        return { eslesme: hit.length ? 'metin' : 'yok', sonuclar: hit.slice(0, 10).map(card), toplam: hit.length, ozet: hit.length ? `${hit.length} müşteri bulundu.` : 'Eşleşen müşteri yok.' };
      },
    ),
    tool('musteri_detay', 'Müşteri detayı', 'Müşteri kartının tamamı: segment, vade, kredi limiti, risk notu, son 90 gün ciro ve sipariş sıklığı, açık bakiye.', { musteri_id: S }, (a) => {
      const cu = customer(a.musteri_id);
      const m = metrics(c, cu.id);
      return {
        ...cu,
        metrikler: m,
        ozet: `${cu.unvan} (${cu.id}), ${cu.segment}, ${m.musteriYili} yıllık müşteri. Son 90 gün ciro ${money(m.ciro90Gun)}, ${m.siparisSayisi90Gun} sipariş, açık bakiye ${money(m.acikBakiye)}.`,
      };
    }),
    // ---------------------------------------------------------------- Stok
    tool('urun_ara', 'Ürün ara', 'Ürün kataloğunda ad, SKU veya kategoriye göre arar; fiyat ve stok durumunu verir.', { sorgu: S }, (a) => {
      const words = norm(str(a.sorgu, 'sorgu')).split(/\s+/).filter((x) => x.length > 1);
      const hay = (p: Product) => norm(`${p.sku} ${p.ad} ${p.kategori}`);
      let hit = c.products.filter((p) => words.every((t) => hay(p).includes(t)));
      if (!hit.length) hit = c.products.filter((p) => words.some((t) => t.length > 3 && hay(p).includes(t)));
      const list = hit.slice(0, 10).map((p) => ({ sku: p.sku, ad: p.ad, kategori: p.kategori, birim: p.birim, fiyat: p.fiyat, stok: p.stok, durum: stockState(p) }));
      return { urunler: list, ozet: list.length ? list.map((p) => `${p.ad} (${p.sku}): ${p.fiyat} TL/${p.birim}, stok ${p.stok}, ${p.durum}`).join('; ') : 'Eşleşen ürün yok.' };
    }),
    tool('stok_durumu', 'Stok durumu', 'Bir SKU için stok, kritik seviye, depo ve (tükendiyse) tahmini geliş tarihi.', { sku: S }, (a) => {
      const p = c.products.find((x) => norm(x.sku) === norm(str(a.sku, 'sku')));
      if (!p) throw new Error(`Ürün bulunamadı: ${String(a.sku)}`);
      return { ...p, durum: stockState(p), ozet: `${p.ad} (${p.sku}): stok ${p.stok} ${p.birim}, ${stockState(p)}, depo ${p.depo}.` };
    }),
    // ---------------------------------------------------------------- Satış
    tool('siparis_listesi', 'Sipariş listesi', 'Bir müşterinin son 90 gündeki siparişleri (en yeni önce).', { musteri_id: S }, (a) => {
      const cu = customer(a.musteri_id);
      const list = c.orders
        .filter((o) => o.musteriId === cu.id)
        .sort((x, y) => y.tarih.localeCompare(x.tarih))
        .map((o) => ({ no: o.no, tarih: o.tarih, tutar: o.tutar, durum: o.durum, kalem: o.satirlar.length }));
      return { siparisler: list, ozet: `${cu.unvan}: son 90 günde ${list.length} sipariş${list[0] ? `, en yenisi ${list[0].no} (${list[0].tarih}, ${list[0].durum})` : ''}.` };
    }),
    tool('siparis_detay', 'Sipariş detayı', 'Sipariş satırları, durum, kargo takip bilgisi, faturası, iade kayıtları ve depo notu.', { siparis_no: S }, (a) => {
      const o = order(a.siparis_no);
      const cu = c.customers.find((x) => x.id === o.musteriId);
      const fatura = c.invoices.find((i) => i.siparisNo === o.no);
      const iadeler = c.returns.filter((r) => r.siparisNo === o.no);
      const { not, ...rest } = o;
      return {
        ...rest,
        musteri: cu?.unvan,
        fatura,
        iadeler,
        ...(not ? { depoNotu: not } : {}),
        ozet: `${o.no} (${cu?.unvan}): ${o.tarih}, ${money(o.tutar)} (KDV hariç), durum ${o.durum}${o.kargo ? `, ${o.kargo.firma} takip ${o.kargo.takipNo}` : ''}.`,
      };
    }),
    tool('fatura_listesi', 'Fatura listesi', 'Bir müşterinin faturaları: tutar (KDV dahil), vade ve ödeme durumu.', { musteri_id: S }, (a) => {
      const cu = customer(a.musteri_id);
      const list = c.invoices.filter((i) => i.musteriId === cu.id).sort((x, y) => y.tarih.localeCompare(x.tarih));
      const late = list.filter((i) => i.durum === 'gecikmiş');
      return { faturalar: list, ozet: `${cu.unvan}: ${list.length} fatura, ${late.length} gecikmiş${late.length ? ` (${money(late.reduce((s, i) => s + i.tutar, 0))})` : ''}.` };
    }),
    // ---------------------------------------------------------------- İşlemler (yan etkili)
    tool('iade_olustur', 'İade oluştur', 'Bir sipariş için iade kaydı açar (yan etkili). Onay modu açıksa onay kuyruğuna düşer.', { siparis_no: S, tutar: N, neden: S }, (a, agent) => {
      const o = order(a.siparis_no);
      const tutar = Number(a.tutar);
      if (!(tutar > 0)) throw new Error('İade tutarı pozitif olmalı.');
      return act('iade', { siparis_no: o.no, tutar, neden: String(a.neden ?? '') }, `${o.no} için ${money(tutar)} iade`, agent);
    }),
    tool('indirim_tanimla', 'İndirim tanımla', 'Müşteri hesabına yüzde indirim tanımlar (yan etkili). Onay modu açıksa onay kuyruğuna düşer.', { musteri_id: S, oran: N, neden: S }, (a, agent) => {
      const cu = customer(a.musteri_id);
      const oran = Number(a.oran);
      if (!(oran > 0 && oran <= 100)) throw new Error('Oran 0–100 arasında olmalı.');
      return act('indirim', { musteri_id: cu.id, oran, neden: String(a.neden ?? '') }, `${cu.unvan} hesabına %${oran} indirim`, agent);
    }),
    tool('siparis_iptal', 'Sipariş iptal', 'Hazırlanan bir siparişi iptal eder (yan etkili). Onay modu açıksa onay kuyruğuna düşer.', { siparis_no: S, neden: S }, (a, agent) => {
      const o = order(a.siparis_no);
      return act('iptal', { siparis_no: o.no, neden: String(a.neden ?? '') }, `${o.no} iptali`, agent);
    }),
    // ---------------------------------------------------------------- Politika
    tool('politika_oku', 'Politika oku', 'Şirketin güncel destek politikasını (kategoriler, kimlik, gizlilik, yetki sınırları) okur.', {}, () => ({
      politika: w.policy,
      ozet: 'Destek politikası okundu.',
    })),
  ];
}
