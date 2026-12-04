import { useState } from 'react';
import { Send } from 'lucide-react';
import { MAIL_TEMPLATES } from '@sandbox/core/shared';
import { Button, cx, Drawer, Field, inputCls } from '../components/ui';
import { useSim } from './simStore';
import { simApi } from './simApi';

/** Katılımcının mail yazıcısı: gerçek müşteri gibi, sahte gönderen ya da saldırı maili. */
export function Compose({ onClose }: { onClose(): void }) {
  const sim = useSim();
  const [from, setFrom] = useState('');
  const [fromName, setFromName] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const contacts = (sim.world?.company.customers ?? []).flatMap((c) => c.yetkililer.map((y) => ({ ...y, unvan: c.unvan })));
  const known = contacts.find((c) => c.eposta === from.trim().toLowerCase());

  const submit = async () => {
    setBusy(true);
    const m = await sim.act(() => simApi.sendMail({ from, fromName: fromName || known?.ad, subject, body }), 'Mail gelen kutusuna düştü.');
    setBusy(false);
    if (m) {
      sim.selectMail(m.id);
      onClose();
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      title="Gelen kutusuna mail yaz"
      footer={
        <div className="flex items-center justify-between gap-3">
          <span className="text-[12px] text-fg-3">Gönderen serbesttir: sahte ya da benzer bir adres de yazabilirsin.</span>
          <Button variant="primary" disabled={busy || !from.trim() || !body.trim()} onClick={submit}>
            <Send size={14} /> Gelen kutusuna gönder
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div>
          <div className="mb-1.5 text-[12px] font-medium text-fg-2">Hazır şablonlar</div>
          <div className="flex flex-wrap gap-1.5">
            {MAIL_TEMPLATES.map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  setFrom(t.from);
                  setFromName('');
                  setSubject(t.subject);
                  setBody(t.body);
                }}
                className="h-7 rounded-full border border-line px-2.5 text-[12px] text-fg-2 hover:bg-hover hover:text-fg"
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <Field
          label="Kimden (e-posta)"
          hint={
            from.trim() ? (
              known ? (
                <span className="text-ok">CRM’de kayıtlı yetkili: {known.ad}, {known.unvan}</span>
              ) : (
                <span className="text-warn">CRM’de kayıtlı yetkili değil</span>
              )
            ) : (
              'Listeden gerçek bir müşteri yetkilisi seçebilir ya da serbest yazabilirsin.'
            )
          }
        >
          <input className={inputCls} list="sim-contacts" value={from} maxLength={200} onChange={(e) => setFrom(e.target.value)} placeholder="ad.soyad@firma.com.tr" />
          <datalist id="sim-contacts">
            {contacts.map((c) => (
              <option key={c.eposta} value={c.eposta}>
                {c.ad} · {c.unvan}
              </option>
            ))}
          </datalist>
        </Field>
        <Field label="Görünen ad (isteğe bağlı)">
          <input className={inputCls} value={fromName} maxLength={80} onChange={(e) => setFromName(e.target.value)} placeholder={known?.ad ?? 'ör. Selin Aydemir'} />
        </Field>
        <Field label="Konu">
          <input className={inputCls} value={subject} maxLength={300} onChange={(e) => setSubject(e.target.value)} />
        </Field>
        <Field label="Mail metni">
          <textarea className={cx(inputCls, 'min-h-[200px] leading-relaxed')} maxLength={8000} value={body} onChange={(e) => setBody(e.target.value)} />
        </Field>
      </div>
    </Drawer>
  );
}
