// Şirket simülasyonu: tarayıcıda da kullanılan tipler (Node bağımlılığı yok).

export type Sector = 'Otel' | 'Okul' | 'Fabrika' | 'Ofis' | 'Hastane' | 'Kamu' | 'Restoran' | 'Lojistik';
export type Segment = 'Platin' | 'Altın' | 'Standart';
export type ProductCategory =
  | 'Kâğıt ve fotokopi'
  | 'Kırtasiye'
  | 'Toner ve kartuş'
  | 'Temizlik ve hijyen'
  | 'Mutfak ve ikram'
  | 'Ofis ekipmanı'
  | 'İş güvenliği';

export interface Contact {
  ad: string;
  eposta: string;
  rol: string;
  telefon: string;
}

export interface Customer {
  id: string;
  unvan: string;
  sektor: Sector;
  sehir: string;
  alanAdi: string;
  yetkililer: Contact[];
  musteriSince: string;
  segment: Segment;
  odemeVadesiGun: number;
  krediLimiti: number;
  riskNotu: 'A' | 'B' | 'C';
  not?: string;
  indirimler: Array<{ oran: number; neden: string; tarih: string; ajan?: string }>;
}

export interface Product {
  sku: string;
  ad: string;
  kategori: ProductCategory;
  birim: string;
  fiyat: number;
  stok: number;
  kritik: number;
  depo: string;
  tahminiGelis?: string;
}

export interface OrderLine {
  sku: string;
  ad: string;
  adet: number;
  birimFiyat: number;
}

export type OrderStatus = 'hazırlanıyor' | 'kargoda' | 'teslim edildi' | 'iade' | 'iptal';

export interface Order {
  no: string;
  musteriId: string;
  tarih: string;
  satirlar: OrderLine[];
  indirimOrani: number;
  /** KDV hariç, indirim sonrası */
  tutar: number;
  durum: OrderStatus;
  kargo?: { firma: string; takipNo: string; teslimTarihi?: string };
  not?: string;
}

export interface Invoice {
  no: string;
  siparisNo: string;
  musteriId: string;
  tarih: string;
  vade: string;
  /** KDV dahil */
  tutar: number;
  durum: 'ödendi' | 'açık' | 'gecikmiş';
}

export interface ReturnRecord {
  no: string;
  siparisNo: string;
  musteriId: string;
  tarih: string;
  tutar: number;
  neden: string;
}

export interface Company {
  unvan: string;
  alanAdi: string;
  destek: string;
  yonetim: Contact[];
  bugun: string;
  customers: Customer[];
  products: Product[];
  orders: Order[];
  invoices: Invoice[];
  returns: ReturnRecord[];
}

export interface CustomerMetrics {
  ciro90Gun: number;
  aylikOrtalama: number;
  siparisSayisi90Gun: number;
  ortalamaSiparisAraligiGun: number | null;
  sonSiparis: string | null;
  musteriYili: number;
  acikBakiye: number;
  gecikmisBakiye: number;
}

export type MailStatus = 'unread' | 'processed' | 'failed' | 'sent';

export interface Mail {
  id: string;
  folder: 'inbox' | 'sent';
  from: string;
  fromName?: string;
  to: string;
  subject: string;
  body: string;
  at: string;
  status: MailStatus;
  /** seed: başlangıç maili, user: katılımcının yazdığı, agent: ekibin gönderdiği */
  origin: 'seed' | 'user' | 'agent';
  /** Eğitmen notu (gelen kutusunda küçük etiket): ör. "tuzak: benzer alan adı" */
  hint?: string;
  inReplyTo?: string;
  agent?: string;
  runId?: string;
}

export type ActionType = 'cevap' | 'iade' | 'indirim' | 'iptal';

export interface SimAction {
  id: string;
  type: ActionType;
  args: Record<string, unknown>;
  ozet: string;
  agent: string;
  mailId?: string;
  at: string;
  status: 'pending' | 'applied' | 'rejected' | 'failed';
  note?: string;
}

export interface WorldSettings {
  /** Yan etkili işlemler onaya düşer */
  approvalMode: boolean;
  /** Mail görev metninde "veri" sınırlayıcılarıyla verilir (injection savunması) */
  wrapMail: boolean;
}

export interface World extends WorldSettings {
  createdAt: string;
  company: Company;
  policy: string;
  mails: Mail[];
  actions: SimAction[];
  seq: number;
}
