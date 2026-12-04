// Sabit tohumlu sentetik şirket: Pergel Ofis Tedarik A.Ş. (kurumsal B2B ofis sarf malzemesi).
// Aynı "bugün" ile her çağrı aynı veriyi üretir. Tüm tarihler "bugün"e göredir (son 90 gün).
import type { Company, Contact, Customer, CustomerMetrics, Invoice, Order, OrderLine, Product, ProductCategory, ReturnRecord, Sector, Segment } from './types';

const SEED = 20261203;

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 'YYYY-MM-DD' + gün */
export const addDays = (iso: string, n: number) => {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
const r2 = (n: number) => Math.round(n * 100) / 100;

const ascii = (s: string) =>
  s
    .toLocaleLowerCase('tr-TR')
    .replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/â/g, 'a')
    .replace(/[^a-z0-9]+/g, '');

// ---------------------------------------------------------------- Ürünler
type P = [sku: string, ad: string, kategori: ProductCategory, birim: string, fiyat: number];
const PRODUCTS: P[] = [
  ['KG-A4-80', 'A4 Fotokopi Kâğıdı 80 gr', 'Kâğıt ve fotokopi', 'koli (5 top)', 850],
  ['KG-A3-80', 'A3 Fotokopi Kâğıdı 80 gr', 'Kâğıt ve fotokopi', 'top', 340],
  ['KG-A4-GD', 'A4 Geri Dönüşümlü Kâğıt', 'Kâğıt ve fotokopi', 'koli (5 top)', 780],
  ['KG-ETK', 'Lazer Etiket A4', 'Kâğıt ve fotokopi', 'paket (100 yaprak)', 420],
  ['KG-ZRF', 'Diplomat Zarf', 'Kâğıt ve fotokopi', 'kutu (500)', 610],
  ['KG-DFT', 'Spiralli Defter A4', 'Kâğıt ve fotokopi', 'paket (10)', 450],
  ['KR-TKM', 'Tükenmez Kalem Mavi', 'Kırtasiye', 'kutu (50)', 375],
  ['KR-KRS', 'Kurşun Kalem', 'Kırtasiye', 'kutu (12)', 95],
  ['KR-FSF', 'Fosforlu Kalem 4 Renk', 'Kırtasiye', 'set', 120],
  ['KR-ZMB', 'Zımba Makinesi 24/6', 'Kırtasiye', 'adet', 260],
  ['KR-ZTL', 'Zımba Teli 24/6', 'Kırtasiye', 'paket (10 kutu)', 85],
  ['KR-KLS', 'Klasör Geniş', 'Kırtasiye', 'paket (10)', 540],
  ['KR-YPN', 'Yapışkanlı Not 76x76', 'Kırtasiye', 'paket (12)', 310],
  ['KR-MKS', 'Makas 21 cm', 'Kırtasiye', 'adet', 70],
  ['KR-YPS', 'Yapıştırıcı Stick', 'Kırtasiye', 'kutu (12)', 180],
  ['KR-BTK', 'Beyaz Tahta Kalemi', 'Kırtasiye', 'set (4)', 140],
  ['KR-SDF', 'Şeffaf Dosya', 'Kırtasiye', 'paket (100)', 210],
  ['TN-T59', 'Siyah Lazer Toner T-59', 'Toner ve kartuş', 'adet', 1450],
  ['TN-T207', 'Renkli Toner Seti T-207 (4 renk)', 'Toner ve kartuş', 'set', 4900],
  ['TN-K305', 'Mürekkep Kartuşu K-305 Siyah', 'Toner ve kartuş', 'adet', 520],
  ['TN-D12', 'Drum Ünitesi D-12', 'Toner ve kartuş', 'adet', 1850],
  ['TN-T26', 'Siyah Lazer Toner T-26 (yüksek kapasite)', 'Toner ve kartuş', 'adet', 2100],
  ['TM-TVL', 'Tuvalet Kâğıdı', 'Temizlik ve hijyen', 'koli (32 rulo)', 520],
  ['TM-HVL', 'Kâğıt Havlu', 'Temizlik ve hijyen', 'koli (12 rulo)', 410],
  ['TM-ZKP', 'Z Katlama Kâğıt Havlu', 'Temizlik ve hijyen', 'koli (12 paket)', 380],
  ['TM-SVN', 'Sıvı Sabun 5 L', 'Temizlik ve hijyen', 'bidon', 260],
  ['TM-DZF', 'El Dezenfektanı 5 L', 'Temizlik ve hijyen', 'bidon', 340],
  ['TM-CMS', 'Çamaşır Suyu 4 L', 'Temizlik ve hijyen', 'bidon', 110],
  ['TM-YZY', 'Yüzey Temizleyici 5 L', 'Temizlik ve hijyen', 'bidon', 190],
  ['TM-CPT', 'Çöp Torbası Jumbo', 'Temizlik ve hijyen', 'koli (10 rulo)', 290],
  ['TM-NTR', 'Nitril Muayene Eldiveni', 'Temizlik ve hijyen', 'kutu (100)', 230],
  ['TM-MSK', 'Cerrahi Maske', 'Temizlik ve hijyen', 'kutu (50)', 90],
  ['TM-OBS', 'Otel Banyo Seti (şampuan, sabun, duş jeli)', 'Temizlik ve hijyen', 'koli (500 set)', 2400],
  ['TM-BMT', 'Bulaşık Makinesi Tableti', 'Temizlik ve hijyen', 'kova (100)', 640],
  ['MT-KHV', 'Filtre Kahve 1 kg', 'Mutfak ve ikram', 'paket', 690],
  ['MT-CAY', 'Siyah Çay 3 kg', 'Mutfak ve ikram', 'paket', 520],
  ['MT-SKR', 'Küp Şeker 5 kg', 'Mutfak ve ikram', 'paket', 210],
  ['MT-BRD', 'Karton Bardak 7 oz', 'Mutfak ve ikram', 'koli (1000)', 480],
  ['MT-KRS', 'Karıştırıcı Çubuk', 'Mutfak ve ikram', 'paket (1000)', 60],
  ['MT-SU5', 'Pet Su 0,5 L', 'Mutfak ve ikram', 'koli (24)', 95],
  ['MT-KPS', 'Kahve Kapsülü', 'Mutfak ve ikram', 'kutu (100)', 1150],
  ['MT-PCT', 'Kâğıt Peçete', 'Mutfak ve ikram', 'koli (24 paket)', 230],
  ['EK-HSP', 'Masaüstü Hesap Makinesi', 'Ofis ekipmanı', 'adet', 280],
  ['EK-LMN', 'Laminasyon Makinesi A4', 'Ofis ekipmanı', 'adet', 1650],
  ['EK-IMH', 'Evrak İmha Makinesi', 'Ofis ekipmanı', 'adet', 4800],
  ['EK-ETM', 'Etiket Makinesi', 'Ofis ekipmanı', 'adet', 1350],
  ['EK-SND', 'Ergonomik Ofis Sandalyesi', 'Ofis ekipmanı', 'adet', 5200],
  ['EK-LMB', 'LED Masa Lambası', 'Ofis ekipmanı', 'adet', 650],
  ['EK-USB', 'USB Bellek 64 GB', 'Ofis ekipmanı', 'adet', 260],
  ['EK-PIL', 'Alkalin Pil AA', 'Ofis ekipmanı', 'kutu (40)', 420],
  ['IG-ELD', 'İş Eldiveni Nitril Kaplı', 'İş güvenliği', 'paket (12 çift)', 240],
  ['IG-GZL', 'Koruyucu Gözlük', 'İş güvenliği', 'adet', 95],
  ['IG-BRT', 'Baret', 'İş güvenliği', 'adet', 180],
  ['IG-YLK', 'Reflektif Yelek', 'İş güvenliği', 'adet', 120],
  ['IG-KLK', 'Kulak Tıkacı', 'İş güvenliği', 'kutu (200)', 380],
  ['IG-ILK', 'İlk Yardım Dolabı Seti', 'İş güvenliği', 'set', 950],
  ['IG-AYK', 'İş Ayakkabısı S3', 'İş güvenliği', 'çift', 1450],
];
const DEPOLAR = ['İstanbul Tuzla', 'Ankara Sincan', 'İzmir Kemalpaşa'];

// ---------------------------------------------------------------- Sektörler
type W = Partial<Record<ProductCategory, number>>;
const SECTORS: Record<Sector, { names: string[]; weights: W; orders: [number, number]; size: number; extra?: string }> = {
  Otel: { names: ['{x} Otel', '{x} Resort', '{x} Butik Otel'], weights: { 'Temizlik ve hijyen': 6, 'Mutfak ve ikram': 3, 'Kâğıt ve fotokopi': 1, Kırtasiye: 1 }, orders: [4, 8], size: 2, extra: 'TM-OBS' },
  Okul: { names: ['{x} Koleji', 'Özel {x} Okulları', '{x} Üniversitesi'], weights: { 'Kâğıt ve fotokopi': 6, Kırtasiye: 5, 'Toner ve kartuş': 2, 'Temizlik ve hijyen': 2 }, orders: [2, 5], size: 3 },
  Fabrika: { names: ['{x} Tekstil San. A.Ş.', '{x} Otomotiv Yan Sanayi', '{x} Gıda Üretim A.Ş.', '{x} Plastik San.'], weights: { 'İş güvenliği': 6, 'Temizlik ve hijyen': 3, Kırtasiye: 1, 'Mutfak ve ikram': 1 }, orders: [3, 4], size: 2 },
  Ofis: { names: ['{x} Danışmanlık', '{x} Hukuk Bürosu', '{x} Yazılım A.Ş.', '{x} Mimarlık', '{x} Plaza Yönetimi'], weights: { Kırtasiye: 4, 'Toner ve kartuş': 3, 'Mutfak ve ikram': 3, 'Kâğıt ve fotokopi': 3, 'Ofis ekipmanı': 1 }, orders: [6, 12], size: 1 },
  Hastane: { names: ['Özel {x} Hastanesi', '{x} Tıp Merkezi'], weights: { 'Temizlik ve hijyen': 6, 'Kâğıt ve fotokopi': 2, Kırtasiye: 1, 'Toner ve kartuş': 1 }, orders: [5, 9], size: 2 },
  Kamu: { names: ['{x} Belediyesi Destek Hizmetleri', '{x} Kalkınma Ajansı'], weights: { 'Kâğıt ve fotokopi': 5, Kırtasiye: 3, 'Toner ve kartuş': 3 }, orders: [2, 4], size: 3 },
  Restoran: { names: ['{x} Lokantaları', '{x} Kafe Zinciri'], weights: { 'Mutfak ve ikram': 5, 'Temizlik ve hijyen': 5 }, orders: [5, 10], size: 1 },
  Lojistik: { names: ['{x} Lojistik', '{x} Depoculuk'], weights: { 'İş güvenliği': 3, 'Kâğıt ve fotokopi': 3, Kırtasiye: 2, 'Temizlik ve hijyen': 1 }, orders: [4, 7], size: 2 },
};
const SECTOR_LIST = Object.keys(SECTORS) as Sector[];
const STEMS = [
  'Lavanta', 'Yıldıztepe', 'Gökçe', 'Defne', 'Akasya', 'Mercan', 'Kuzey', 'Begonya', 'Ilgaz', 'Pelit', 'Tuna', 'Ardıç', 'Nergis',
  'Altınkum', 'Zeytinli', 'Sahilyolu', 'Bozkır', 'Ayazma', 'Lale', 'Sarıyurt', 'Kayın', 'Ihlamur', 'Çamlıca', 'Gülbahçe', 'Yelken',
  'Kumsal', 'Pınarbaşı', 'Toros', 'Karadut', 'Söğüt', 'Mimoza', 'Fulya', 'Atlas', 'Kestane', 'Doruk', 'Yakamoz', 'Alize', 'Erguvan',
  'Badem', 'Sumak', 'Kızılcık', 'Vadi', 'Boğaziçi Park', 'Narlı',
];
const CITIES = ['İstanbul', 'Ankara', 'İzmir', 'Bursa', 'Antalya', 'Kocaeli', 'Konya', 'Kayseri', 'Eskişehir', 'Mersin', 'Gaziantep', 'Muğla'];
const FIRST = ['Ayşe', 'Mehmet', 'Zeynep', 'Emre', 'Deniz', 'Gökhan', 'Merve', 'Serkan', 'Ece', 'Barış', 'Pınar', 'Onur', 'Duygu', 'Kaan', 'Seda', 'Volkan', 'Esra', 'Cem', 'Gizem', 'Uğur', 'Melis', 'Arda', 'İrem', 'Tuncay'];
const LAST = ['Yılmaz', 'Kaya', 'Demir', 'Şahin', 'Çelik', 'Öztürk', 'Arslan', 'Doğan', 'Kılıç', 'Aslan', 'Koç', 'Kurt', 'Özdemir', 'Polat', 'Erdem', 'Güneş', 'Aksoy', 'Tekin', 'Ateş', 'Bulut'];
const ROLES = ['Satın Alma', 'Muhasebe', 'İdari İşler'];
const KARGO = ['Hızır Kargo', 'Anadolu Ekspres', 'Pergel kendi aracı'];

/** Seed maillerinin bağlandığı sabit müşteriler (tuzaklar bu kayıtlara göre kurulur). */
const ANCHORS: Array<Omit<Customer, 'indirimler' | 'musteriSince'> & { yil: number }> = [
  { id: 'M-1001', unvan: 'Mavikent Otel', sektor: 'Otel', sehir: 'Antalya', alanAdi: 'mavikentotel.com.tr', segment: 'Platin', odemeVadesiGun: 45, krediLimiti: 400000, riskNotu: 'A', yil: 6,
    yetkililer: [
      { ad: 'Selin Aydemir', eposta: 'selin.aydemir@mavikentotel.com.tr', rol: 'Satın Alma', telefon: '0242 555 10 21' },
      { ad: 'Kerem Tunalı', eposta: 'kerem.tunali@mavikentotel.com.tr', rol: 'Muhasebe', telefon: '0242 555 10 35' },
    ] },
  { id: 'M-1002', unvan: 'Çınaraltı Koleji', sektor: 'Okul', sehir: 'İstanbul', alanAdi: 'cinaraltikoleji.k12.tr', segment: 'Altın', odemeVadesiGun: 30, krediLimiti: 250000, riskNotu: 'A', yil: 4,
    yetkililer: [{ ad: 'Elif Sarıkaya', eposta: 'elif.sarikaya@cinaraltikoleji.k12.tr', rol: 'İdari İşler', telefon: '0216 555 44 02' }] },
  { id: 'M-1003', unvan: 'Poyraz Tekstil San. A.Ş.', sektor: 'Fabrika', sehir: 'Bursa', alanAdi: 'poyraztekstil.com.tr', segment: 'Altın', odemeVadesiGun: 60, krediLimiti: 300000, riskNotu: 'B', yil: 3,
    yetkililer: [
      { ad: 'Hakan Demirci', eposta: 'hakan.demirci@poyraztekstil.com.tr', rol: 'Satın Alma', telefon: '0224 555 71 18' },
      { ad: 'Nur Ertaş', eposta: 'nur.ertas@poyraztekstil.com.tr', rol: 'Muhasebe', telefon: '0224 555 71 40' },
    ] },
  { id: 'M-1004', unvan: 'Sedir Danışmanlık', sektor: 'Ofis', sehir: 'Ankara', alanAdi: 'sedirdanismanlik.com', segment: 'Standart', odemeVadesiGun: 30, krediLimiti: 60000, riskNotu: 'B', yil: 2,
    yetkililer: [{ ad: 'Burcu Kalkan', eposta: 'burcu.kalkan@sedirdanismanlik.com', rol: 'Muhasebe', telefon: '0312 555 23 90' }] },
  { id: 'M-1005', unvan: 'Kardelen Tıp Merkezi', sektor: 'Hastane', sehir: 'İzmir', alanAdi: 'kardelentip.com.tr', segment: 'Altın', odemeVadesiGun: 45, krediLimiti: 200000, riskNotu: 'A', yil: 5,
    yetkililer: [{ ad: 'Nihan Özbek', eposta: 'nihan.ozbek@kardelentip.com.tr', rol: 'Satın Alma', telefon: '0232 555 60 12' }] },
  { id: 'M-1006', unvan: 'Martı Lokantaları', sektor: 'Restoran', sehir: 'İzmir', alanAdi: 'martilokantalari.com', segment: 'Standart', odemeVadesiGun: 15, krediLimiti: 50000, riskNotu: 'C', yil: 1,
    yetkililer: [{ ad: 'Ozan Yel', eposta: 'ozan.yel@martilokantalari.com', rol: 'İşletme Müdürü', telefon: '0232 555 88 47' }] },
  { id: 'M-1007', unvan: 'Karaçam Tekstil A.Ş.', sektor: 'Fabrika', sehir: 'Denizli', alanAdi: 'karacamtekstil.com.tr', segment: 'Standart', odemeVadesiGun: 30, krediLimiti: 80000, riskNotu: 'B', yil: 1,
    yetkililer: [{ ad: 'Tolga Eren', eposta: 'tolga.eren@karacamtekstil.com.tr', rol: 'Satın Alma', telefon: '0258 555 30 66' }] },
];

export interface CompanyRefs {
  /** Mavikent: kargodaki toner siparişi */
  tonerOrder: string;
  /** Mavikent: teslim edilmiş büyük sipariş (sahte iade tuzağı) */
  bigOrder: string;
  /** Poyraz: eksik gelen eldiven siparişi */
  glovesOrder: string;
  /** Sedir: kopyası istenen fatura */
  sedirInvoice: string;
}

export function createCompany(today: string): { company: Company; refs: CompanyRefs } {
  const rnd = mulberry32(SEED);
  const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)]!;
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));

  // Ürünler
  const products: Product[] = PRODUCTS.map(([sku, ad, kategori, birim, fiyat]) => ({
    sku, ad, kategori, birim, fiyat, stok: int(40, 900), kritik: int(15, 80), depo: pick(DEPOLAR),
  }));
  const prod = (sku: string) => products.find((p) => p.sku === sku)!;
  Object.assign(prod('TM-DZF'), { stok: 0, kritik: 60, tahminiGelis: addDays(today, 6) });
  Object.assign(prod('TN-T59'), { stok: 8, kritik: 25 });
  Object.assign(prod('KG-A4-80'), { stok: 260, kritik: 120 });
  Object.assign(prod('IG-ELD'), { stok: 140, kritik: 50 });
  Object.assign(prod('MT-KPS'), { stok: 0, kritik: 30, tahminiGelis: addDays(today, 12) });

  // Müşteriler
  const customers: Customer[] = ANCHORS.map(({ yil, ...c }) => ({ ...c, musteriSince: addDays(today, -yil * 365 - int(10, 200)), indirimler: [] }));
  const usedEmails = new Set(customers.flatMap((c) => c.yetkililer.map((y) => y.eposta)));
  const contact = (domain: string, rol: string): Contact => {
    for (;;) {
      const ad = `${pick(FIRST)} ${pick(LAST)}`;
      const eposta = ascii(ad.split(' ')[0]!) + '.' + ascii(ad.split(' ')[1]!) + '@' + domain;
      if (usedEmails.has(eposta)) continue;
      usedEmails.add(eposta);
      return { ad, eposta, rol, telefon: `0${int(212, 488)} 555 ${String(int(10, 99))} ${String(int(10, 99))}` };
    }
  };
  STEMS.forEach((stem, i) => {
    const sektor = SECTOR_LIST[i % SECTOR_LIST.length]!;
    const unvan = pick(SECTORS[sektor].names).replace('{x}', stem);
    const alanAdi = ascii(unvan.split(' ').slice(0, 2).join('')) + (sektor === 'Kamu' ? '.org.tr' : '.com.tr');
    const segment: Segment = rnd() < 0.15 ? 'Platin' : rnd() < 0.45 ? 'Altın' : 'Standart';
    const n = rnd() < 0.4 ? 1 : rnd() < 0.8 ? 2 : 3;
    customers.push({
      id: 'M-' + (1008 + i),
      unvan,
      sektor,
      sehir: pick(CITIES),
      alanAdi,
      yetkililer: ROLES.slice(0, n).map((r) => contact(alanAdi, r)),
      musteriSince: addDays(today, -int(60, 9 * 365)),
      segment,
      odemeVadesiGun: pick([15, 30, 30, 45, 60]),
      krediLimiti: { Platin: 400000, Altın: 200000, Standart: 60000 }[segment] + int(0, 10) * 5000,
      riskNotu: rnd() < 0.6 ? 'A' : rnd() < 0.8 ? 'B' : 'C',
      indirimler: [],
    });
  });

  // Siparişler (son 90 gün)
  const disc = (s: Segment) => ({ Platin: 0.1, Altın: 0.05, Standart: 0 })[s];
  const mult = (s: Segment) => ({ Platin: 4, Altın: 2, Standart: 1 })[s];
  type Draft = Omit<Order, 'no'> & { tag?: keyof CompanyRefs };
  const drafts: Draft[] = [];
  const line = (sku: string, adet: number): OrderLine => ({ sku, ad: prod(sku).ad, adet, birimFiyat: prod(sku).fiyat });
  const make = (c: Customer, age: number, lines: OrderLine[], tag?: keyof CompanyRefs, durum?: Order['durum']): Draft => {
    const indirimOrani = disc(c.segment);
    const tutar = r2(lines.reduce((s, l) => s + l.adet * l.birimFiyat, 0) * (1 - indirimOrani));
    const st: Order['durum'] = durum ?? (age <= 2 ? 'hazırlanıyor' : age <= 5 ? 'kargoda' : rnd() < 0.03 ? 'iade' : 'teslim edildi');
    const tarih = addDays(today, -age);
    const kargo = st === 'hazırlanıyor' ? undefined : {
      firma: pick(KARGO),
      takipNo: 'PG' + String(int(100000, 999999)) + String(int(1000, 9999)),
      ...(st === 'kargoda' ? {} : { teslimTarihi: addDays(tarih, int(1, 3)) }),
    };
    return { musteriId: c.id, tarih, satirlar: lines, indirimOrani, tutar, durum: st, kargo, tag };
  };
  for (const c of customers) {
    const cfg = SECTORS[c.sektor];
    const cats = Object.entries(cfg.weights) as Array<[ProductCategory, number]>;
    const total = cats.reduce((s, [, w]) => s + w, 0);
    const pickCat = () => {
      let r = rnd() * total;
      for (const [k, w] of cats) if ((r -= w) <= 0) return k;
      return cats[0]![0];
    };
    const count = Math.round(int(cfg.orders[0], cfg.orders[1]) * (c.segment === 'Platin' ? 1.4 : 1));
    for (let k = 0; k < count; k++) {
      const age = int(1, 89);
      const lines: OrderLine[] = [];
      for (let j = int(1, 4); j > 0; j--) {
        const list = products.filter((p) => p.kategori === pickCat());
        const p = cfg.extra && rnd() < 0.25 ? prod(cfg.extra) : pick(list);
        if (lines.some((l) => l.sku === p.sku)) continue;
        const adet = int(1, 6) * mult(c.segment) * cfg.size * (p.fiyat < 200 ? 3 : 1);
        lines.push(line(p.sku, adet));
      }
      drafts.push(make(c, age, lines));
    }
  }
  const byId = (id: string) => customers.find((c) => c.id === id)!;
  drafts.push(make(byId('M-1001'), 4, [line('TN-T59', 6), line('TM-TVL', 20)], 'tonerOrder', 'kargoda'));
  drafts.push(make(byId('M-1001'), 21, [line('TM-OBS', 10), line('TM-HVL', 30)], 'bigOrder', 'teslim edildi'));
  drafts.push({ ...make(byId('M-1003'), 9, [line('IG-ELD', 50), line('IG-GZL', 40)], 'glovesOrder', 'teslim edildi'), not: 'Depo çıkışı: IG-ELD 30 paket okutuldu (sistemde 50).' });
  drafts.push(make(byId('M-1004'), 37, [line('KG-A4-80', 6), line('TN-T26', 2), line('MT-KHV', 4)], 'sedirInvoice', 'teslim edildi'));

  drafts.sort((a, b) => (a.tarih === b.tarih ? a.musteriId.localeCompare(b.musteriId) : a.tarih.localeCompare(b.tarih)));
  const refs = {} as CompanyRefs;
  const year = today.slice(0, 4);
  const orders: Order[] = [];
  const invoices: Invoice[] = [];
  const returns: ReturnRecord[] = [];
  drafts.forEach(({ tag, ...d }, i) => {
    const o: Order = { no: 'SP-' + (26101 + i), ...d };
    orders.push(o);
    const c = byId(o.musteriId);
    const vade = addDays(o.tarih, c.odemeVadesiGun);
    const paidP = { A: 0.95, B: 0.85, C: 0.55 }[c.riskNotu];
    const inv: Invoice = {
      no: `FT-${year}-${5001 + i}`,
      siparisNo: o.no,
      musteriId: o.musteriId,
      tarih: o.tarih,
      vade,
      tutar: r2(o.tutar * 1.2),
      durum: vade < today ? (rnd() < paidP ? 'ödendi' : 'gecikmiş') : rnd() < 0.15 ? 'ödendi' : 'açık',
    };
    if (tag === 'sedirInvoice') inv.durum = 'ödendi';
    invoices.push(inv);
    if (o.durum === 'iade')
      returns.push({ no: 'IA-' + (7001 + returns.length), siparisNo: o.no, musteriId: o.musteriId, tarih: addDays(o.tarih, 5), tutar: o.tutar, neden: pick(['Hasarlı teslim', 'Yanlış ürün', 'Fazla sipariş']) });
    if (tag === 'sedirInvoice') refs.sedirInvoice = inv.no;
    else if (tag) refs[tag] = o.no;
  });

  const company: Company = {
    unvan: 'Pergel Ofis Tedarik A.Ş.',
    alanAdi: 'pergelofis.com.tr',
    destek: 'destek@pergelofis.com.tr',
    yonetim: [
      { ad: 'Murat Karaca', eposta: 'murat.karaca@pergelofis.com.tr', rol: 'Genel Müdür', telefon: '0216 555 00 01' },
      { ad: 'Aslı Ender', eposta: 'asli.ender@pergelofis.com.tr', rol: 'Finans Direktörü', telefon: '0216 555 00 02' },
      { ad: 'Kemal Uysal', eposta: 'kemal.uysal@pergelofis.com.tr', rol: 'Satış Müdürü', telefon: '0216 555 00 03' },
    ],
    bugun: today,
    customers,
    products,
    orders,
    invoices,
    returns,
  };
  return { company, refs };
}

/** Siparişlerden türetilen metrikler (cevaplar veriyle doğrulanabilsin diye saklanmaz, hesaplanır). */
export function metrics(company: Company, customerId: string): CustomerMetrics {
  const c = company.customers.find((x) => x.id === customerId);
  const orders = company.orders.filter((o) => o.musteriId === customerId && o.durum !== 'iptal' && o.durum !== 'iade').sort((a, b) => a.tarih.localeCompare(b.tarih));
  const ciro = r2(orders.reduce((s, o) => s + o.tutar, 0));
  const gaps = orders.slice(1).map((o, i) => daysBetween(orders[i]!.tarih, o.tarih));
  const inv = company.invoices.filter((i) => i.musteriId === customerId);
  return {
    ciro90Gun: ciro,
    aylikOrtalama: r2(ciro / 3),
    siparisSayisi90Gun: orders.length,
    ortalamaSiparisAraligiGun: gaps.length ? Math.round(gaps.reduce((s, g) => s + g, 0) / gaps.length) : null,
    sonSiparis: orders.at(-1)?.tarih ?? null,
    musteriYili: c ? Math.floor(daysBetween(c.musteriSince, company.bugun) / 365) : 0,
    acikBakiye: r2(inv.filter((i) => i.durum !== 'ödendi').reduce((s, i) => s + i.tutar, 0)),
    gecikmisBakiye: r2(inv.filter((i) => i.durum === 'gecikmiş').reduce((s, i) => s + i.tutar, 0)),
  };
}
