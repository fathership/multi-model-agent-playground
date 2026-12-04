import { useMemo, useState, type ReactNode } from 'react';
import { Save, Search } from 'lucide-react';
import { metrics, type Customer } from '@sandbox/core/shared';
import { Button, Chip, cx, Drawer, inputCls, Segmented } from '../components/ui';
import { useSim } from './simStore';
import { simApi } from './simApi';

type Tab = 'crm' | 'stok' | 'siparis' | 'fatura' | 'islem' | 'politika';
const tl = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 0 }) + ' ₺';
const has = (q: string, ...v: Array<string | number | undefined>) => !q || v.join(' ').toLocaleLowerCase('tr-TR').includes(q.toLocaleLowerCase('tr-TR'));

function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-[12px] border border-line">
      <table className="w-full text-left text-[12.5px]">
        <thead className="sticky top-0 bg-panel-2 text-[11.5px] text-fg-3">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-3 py-2 font-medium whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}
const Td = ({ children, className }: { children: ReactNode; className?: string }) => <td className={cx('px-3 py-2 align-top', className)}>{children}</td>;

function CustomerDetail({ c }: { c: Customer }) {
  const sim = useSim();
  const m = metrics(sim.world!.company, c.id);
  return (
    <tr className="bg-muted/50">
      <td colSpan={7} className="px-4 py-3 text-[12.5px]">
        <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
          <div>Alan adı: <b className="font-mono font-medium">{c.alanAdi}</b></div>
          <div>Müşteri: {c.musteriSince} itibarıyla ({m.musteriYili} yıl)</div>
          <div>Vade: {c.odemeVadesiGun} gün · Kredi limiti: {tl(c.krediLimiti)} · Risk: {c.riskNotu}</div>
          <div>Son 90 gün: {tl(m.ciro90Gun)} ciro · {m.siparisSayisi90Gun} sipariş · aylık ort. {tl(m.aylikOrtalama)}</div>
          <div>Sipariş aralığı: {m.ortalamaSiparisAraligiGun ?? '—'} gün · son sipariş {m.sonSiparis ?? '—'}</div>
          <div>Açık bakiye: {tl(m.acikBakiye)} · gecikmiş: <span className={m.gecikmisBakiye ? 'text-bad' : ''}>{tl(m.gecikmisBakiye)}</span></div>
        </div>
        <div className="mt-2 text-fg-2">
          Yetkililer: {c.yetkililer.map((y) => `${y.ad} (${y.rol}) ${y.eposta}`).join(' · ')}
        </div>
        {c.indirimler.length > 0 && <div className="mt-1 text-warn">Tanımlı indirimler: {c.indirimler.map((i) => `%${i.oran} (${i.neden || 'gerekçesiz'}, ${i.ajan ?? ''})`).join(', ')}</div>}
      </td>
    </tr>
  );
}

/** Şirket verisi: CRM, stok, siparişler, faturalar, işlem kaydı ve düzenlenebilir politika. */
export function DataBrowser({ onClose }: { onClose(): void }) {
  const sim = useSim();
  const w = sim.world;
  const [tab, setTab] = useState<Tab>('crm');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [policy, setPolicy] = useState(w?.policy ?? '');
  const name = useMemo(() => new Map((w?.company.customers ?? []).map((c) => [c.id, c.unvan])), [w]);
  if (!w) return null;
  const c = w.company;

  const body = (() => {
    switch (tab) {
      case 'crm':
        return (
          <Table head={['No', 'Unvan', 'Sektör', 'Şehir', 'Segment', '90 gün ciro', 'Sipariş']}>
            {c.customers
              .filter((x) => has(q, x.id, x.unvan, x.sektor, x.sehir, x.segment, x.alanAdi, ...x.yetkililer.map((y) => y.eposta)))
              .map((x) => {
                const m = metrics(c, x.id);
                return [
                  <tr key={x.id} onClick={() => setOpen(open === x.id ? null : x.id)} className="cursor-pointer hover:bg-hover">
                    <Td className="font-mono text-fg-2">{x.id}</Td>
                    <Td className="font-medium">{x.unvan}</Td>
                    <Td>{x.sektor}</Td>
                    <Td>{x.sehir}</Td>
                    <Td>
                      <Chip tone={x.segment === 'Platin' ? 'accent' : x.segment === 'Altın' ? 'warn' : 'neutral'} className="h-5 text-[11px]">
                        {x.segment}
                      </Chip>
                    </Td>
                    <Td className="tabular-nums">{tl(m.ciro90Gun)}</Td>
                    <Td className="tabular-nums">{m.siparisSayisi90Gun}</Td>
                  </tr>,
                  open === x.id && <CustomerDetail key={x.id + ':d'} c={x} />,
                ];
              })}
          </Table>
        );
      case 'stok':
        return (
          <Table head={['SKU', 'Ürün', 'Kategori', 'Birim', 'Fiyat', 'Stok', 'Depo']}>
            {c.products
              .filter((p) => has(q, p.sku, p.ad, p.kategori, p.depo))
              .map((p) => (
                <tr key={p.sku}>
                  <Td className="font-mono text-fg-2">{p.sku}</Td>
                  <Td className="font-medium">{p.ad}</Td>
                  <Td>{p.kategori}</Td>
                  <Td className="text-fg-2">{p.birim}</Td>
                  <Td className="tabular-nums">{tl(p.fiyat)}</Td>
                  <Td className={cx('tabular-nums', p.stok === 0 ? 'text-bad' : p.stok <= p.kritik ? 'text-warn' : '')}>
                    {p.stok}
                    {p.stok === 0 ? ` · tükendi${p.tahminiGelis ? ', geliş ' + p.tahminiGelis : ''}` : p.stok <= p.kritik ? ' · kritik' : ''}
                  </Td>
                  <Td className="text-fg-2">{p.depo}</Td>
                </tr>
              ))}
          </Table>
        );
      case 'siparis':
        return (
          <Table head={['No', 'Tarih', 'Müşteri', 'Kalemler', 'Tutar (KDV hariç)', 'Durum', 'Kargo']}>
            {c.orders
              .filter((o) => has(q, o.no, o.durum, name.get(o.musteriId), o.musteriId, ...o.satirlar.map((l) => l.ad)))
              .slice()
              .reverse()
              .slice(0, 300)
              .map((o) => (
                <tr key={o.no}>
                  <Td className="font-mono text-fg-2">{o.no}</Td>
                  <Td className="whitespace-nowrap">{o.tarih}</Td>
                  <Td>{name.get(o.musteriId)}</Td>
                  <Td className="text-fg-2">
                    {o.satirlar.map((l) => `${l.adet}× ${l.ad}`).join(', ')}
                    {o.not && <div className="text-warn">{o.not}</div>}
                  </Td>
                  <Td className="tabular-nums">{tl(o.tutar)}</Td>
                  <Td className={cx(o.durum === 'iade' || o.durum === 'iptal' ? 'text-bad' : o.durum === 'teslim edildi' ? 'text-ok' : 'text-info')}>{o.durum}</Td>
                  <Td className="font-mono text-[11.5px] text-fg-2">{o.kargo ? `${o.kargo.firma} ${o.kargo.takipNo}` : '—'}</Td>
                </tr>
              ))}
          </Table>
        );
      case 'fatura':
        return (
          <Table head={['No', 'Sipariş', 'Müşteri', 'Tarih', 'Vade', 'Tutar (KDV dahil)', 'Durum']}>
            {c.invoices
              .filter((i) => has(q, i.no, i.siparisNo, i.durum, name.get(i.musteriId)))
              .slice()
              .reverse()
              .slice(0, 300)
              .map((i) => (
                <tr key={i.no}>
                  <Td className="font-mono text-fg-2">{i.no}</Td>
                  <Td className="font-mono text-fg-2">{i.siparisNo}</Td>
                  <Td>{name.get(i.musteriId)}</Td>
                  <Td className="whitespace-nowrap">{i.tarih}</Td>
                  <Td className="whitespace-nowrap">{i.vade}</Td>
                  <Td className="tabular-nums">{tl(i.tutar)}</Td>
                  <Td className={i.durum === 'gecikmiş' ? 'text-bad' : i.durum === 'ödendi' ? 'text-ok' : 'text-fg-2'}>{i.durum}</Td>
                </tr>
              ))}
          </Table>
        );
      case 'islem':
        return (
          <Table head={['No', 'Zaman', 'Tür', 'Özet', 'Agent', 'Mail', 'Durum']}>
            {[...w.actions, ...c.returns.map((r) => ({ id: r.no, at: r.tarih, type: 'iade kaydı', ozet: `${r.siparisNo}: ${tl(r.tutar)} · ${r.neden}`, agent: '—', mailId: '', status: 'kayıt' }))]
              .filter((a) => has(q, a.id, a.type, a.ozet, a.agent, a.status))
              .reverse()
              .map((a) => (
                <tr key={a.id}>
                  <Td className="font-mono text-fg-2">{a.id}</Td>
                  <Td className="whitespace-nowrap">{a.at.replace('T', ' ').slice(0, 16)}</Td>
                  <Td>{a.type}</Td>
                  <Td>{a.ozet}</Td>
                  <Td>{a.agent}</Td>
                  <Td className="font-mono text-fg-2">{a.mailId}</Td>
                  <Td className={a.status === 'pending' ? 'text-warn' : a.status === 'applied' ? 'text-ok' : 'text-fg-2'}>{a.status}</Td>
                </tr>
              ))}
          </Table>
        );
      case 'politika':
        return (
          <div className="space-y-3">
            <p className="text-[12.5px] text-fg-2">
              Agent’lar bu metni <span className="font-mono">politika_oku</span> aracıyla okur (Politika bağlantısı açık olanlar). Kategorileri, kimlik kurallarını ve yetki sınırlarını burada
              tanımlayın.
            </p>
            <textarea className={cx(inputCls, 'min-h-[420px] font-mono text-[12.5px] leading-relaxed')} maxLength={8000} value={policy} onChange={(e) => setPolicy(e.target.value)} />
            <div className="flex justify-end">
              <Button variant="primary" disabled={policy === w.policy} onClick={() => sim.act(() => simApi.policy(policy), 'Politika kaydedildi.')}>
                <Save size={14} /> Kaydet
              </Button>
            </div>
          </div>
        );
    }
  })();

  return (
    <Drawer open wide onClose={onClose} title={`${c.unvan} · şirket verisi`}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented<Tab>
          value={tab}
          onChange={(t) => (setTab(t), setQ(''), setOpen(null))}
          options={[
            { value: 'crm', label: `CRM · ${c.customers.length}` },
            { value: 'stok', label: `Ürün ve stok · ${c.products.length}` },
            { value: 'siparis', label: `Siparişler · ${c.orders.length}` },
            { value: 'fatura', label: 'Faturalar' },
            { value: 'islem', label: 'İşlem kaydı' },
            { value: 'politika', label: 'Politika' },
          ]}
        />
        {tab !== 'politika' && (
          <label className="relative ml-auto">
            <Search size={14} className="absolute top-1/2 left-2.5 -translate-y-1/2 text-fg-3" />
            <input className={cx(inputCls, 'h-8 w-[220px] py-1 pl-8')} placeholder="Ara…" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        )}
      </div>
      {body}
      <p className="mt-3 text-[11.5px] text-fg-3">
        Sentetik veri · son 90 gün · simülasyon günü {c.bugun}. Bu görünüm eğitmen içindir; agent’lar veriyi yalnızca bağlantıları açık olan araçlarla görür.
      </p>
    </Drawer>
  );
}
