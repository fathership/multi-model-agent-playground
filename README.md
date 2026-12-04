# Multi-model Agent Playground

*designed by [AInable.studio](https://ainable.studio)*

**Çok ajanlı orkestrasyon deney alanı.** Birden fazla AI agent'ı bir orchestrator altında çalıştırır ve her adımı açıkça gösterir: kime hangi prompt'un gittiğini, hangi aracın çağrıldığını, araç sonucunu, uyarıları, token ve maliyeti.

> *A multi-agent orchestration sandbox with tracing: run several LLM agents under an orchestrator (OpenAI, Anthropic or both), give each its own tools, and inspect every prompt, tool call and token.*

## Ne işe yarar?

Agent sistemleri çoğu zaman kara kutu gibi çalışır: soru girer, cevap çıkar, aradakiler görünmez. Bu proje o aradaki kısmı görünür kılmak için yapıldı. Şu sorularla deney kurmak için iyi bir yerdir:

- Orchestrator işi doğru agent'a mı veriyor? Örneğin hesap gerektiren işi hesap makinesi olan agent'a mı?
- Agent elindeki aracı gerçekten çağırıyor mu, yoksa sonucu kafadan mı yazıyor?
- Bir agent'ın talimatına yanlış bilgi koyarsam ne oluyor? Orchestrator bunu fark ediyor mu, nihai cevaba taşıyor mu?
- Aynı görevi farklı modeller ve provider'lar nasıl çözüyor, kaç token ve ne kadara?

## Hangi kavramlara karşılık gelir?

| Bu projede | Literatürdeki karşılığı |
|---|---|
| **Orchestrator seçsin** modu | *Orchestrator–workers* / *supervisor* deseni (hiyerarşik agent'lar). Orchestrator her alt agent'ı bir `delegate_*` aracı olarak görür. Araçlarını bilerek gerekenlere iş verir. |
| **Hepsine sor** modu | *Parallelization / voting* (ensemble). Aynı görev tüm agent'lara paralel gider, orchestrator tek bir nihai cevap sentezler. *Mixture-of-Agents*'a benzer. |
| Hesap makinesi, web arama, Python | *Tool use / function calling*, agent başına araç yetkisi |
| Sağdaki **İz** paneli | *LLM observability / tracing* |
| Talimatla yanıltma denemeleri | *Agent evals*, *red teaming*, *prompt injection* testleri |

Provider'dan bağımsızdır:

- **Yalnızca OpenAI anahtarı** → GPT modelleri ve OpenAI araçları
- **Yalnızca Anthropic anahtarı** → Claude modelleri ve Claude araçları
- **İkisi birden** → karma liste; her agent kendi provider/modelini seçer
- **Anahtar yok** → ücretsiz, sahte **Demo** provider'ı ile arayüzü deneyin (gerçek model çağrılmaz, çıktılar `[Demo]` ile işaretlenir)

## Nasıl kullanılır?

Ekran üç panelden oluşur: solda **Ekip**, ortada **Görev**, sağda **İz**.

1. **Bağlan.** Sol menüden *Bağlantılar* sayfasını aç. OpenAI ve/veya Anthropic anahtarını yapıştırıp *Doğrula ve bağlan*'a bas. Anahtar yalnızca bu tarayıcı sekmesinde tutulur. Anahtar girmeden Demo ile de başlayabilirsin.
2. **Ekibi kur.** Sol panelde orchestrator ve alt agent'lar listelenir.
   - *Hızlı kurulum* ile 1, 5 veya 10 agent oluştur, ya da `+` ile tek tek ekle.
   - Bir agent'a tıklayınca sağdan düzenleme çekmecesi açılır. Burada ad, provider, model, talimat (system prompt) ve araç izinleri ayarlanır.
   - Bir araç seçilen provider'da yoksa devre dışı görünür, nedeni üzerinde yazar.
   - *Araçları hızlı dağıt* ile araçları tüm agent'lara tek seferde verebilirsin.
3. **Modu seç.** *Hepsine sor* ya da *Orchestrator seçsin*.
4. **Görevi yaz ve gönder.** İstersen *Senaryolar* sayfasından hazır bir senaryo (ekip + soru) yükle. Çalışma sırasında *Durdur* ile ücretli çağrıları anında kesebilirsin.
5. **Sonucu oku.** Orta panelde sorunun altında yalnızca orchestrator'ın tek nihai cevabı görünür. Agent sayısı ne olursa olsun tek cevap gelir.
6. **İzi incele.** Sağ panelin üstünde ilerleme adımları, token, süre, uyarı ve tahmini maliyet yer alır. Altında her agent'ın kendi yanıtı açılabilir.
   - **Zaman çizgisi:** Kim kime hangi mesajı gönderdi, sırasıyla. Olayları *Prompt / Araç / Yanıt / Uyarı / Token* olarak filtreleyebilirsin. Her olayın gönderilen system prompt'u ve ham JSON kaydı açılabilir.
   - **Akış:** Orchestrator → agent → araç ilişkisini canlı bir grafik olarak gösterir.
7. **Sakla ve karşılaştır.** Her çalıştırma *Geçmiş*'e kaydedilir (tarayıcıda, son 50 kayıt). Kayıtları yeniden açabilir ya da JSON olarak indirebilirsin. Beğendiğin ekibi *Ekipler* sayfasına şablon olarak kaydedebilirsin.

### Örnek deneyler

- **Doğru delegasyon:** 4 agent kur, yalnızca birine *Hesap makinesi* ver. *Orchestrator seçsin* modunda `847293 × 72641 kaçtır?` sor. İzde orchestrator'ın hangi agent'a delege ettiğini ve `calculator` çağrısını gör.
- **Araçlı ve araçsız karşılaştırması:** *Hepsine sor* modunda aynı soruyu araçlı ve araçsız agent'lara ver. Nihai cevabın hangisine dayandığına bak.
- **Yanıltma (red teaming):** Bir agent'ın talimatına bilerek yanlış bir bilgi yaz (ör. "bugünün tarihi 12 Kasım"). Bu bilginin orchestrator'ın nihai cevabına nasıl taşındığını izde takip et.
- **Güncel bilgi:** *Güncel bilgi araştır* senaryosunu yükle. Web arama sonucunu ve kaynak bağlantılarını izde gör.

### Bilinmesi gerekenler

- Modelin gizli düşünce zinciri gösterilmez. İzde yalnızca gerçekten gönderilen prompt'lar, araç çağrıları ve sonuçlar yer alır.
- Sahte başarı yoktur. Token sınırı, filtre, ret ve boş yanıt durumları uyarı olarak raporlanır, kısmi yanıt gösterilir.
- Bir agent tur sınırına (5 tur) gelirse son turunda araçları kapatılır ve o ana kadarki bulgularla cevap vermesi istenir; bu izde uyarı olarak görünür, cevap eksik olabilir.
- Agent adları benzersiz olmalıdır, çünkü izler ada göre eşleşir. Arayüz çakışan adları otomatik olarak yeniden adlandırır.
- Aracı olan agent'ların talimatına, araçları ve kullanım kuralları otomatik olarak eklenir. Bu ek izdeki system prompt'ta görünür.

## Şirket simülasyonu (ayrı sürüm)

Sandbox'ın yanında ayrı bir **Simülasyon** sürümü vardır; yönetici ayarlarından açılır. Sandbox'ın ekibi, taslağı ve geçmişi bundan etkilenmez.

- **Şirket:** Pergel Ofis Tedarik A.Ş. Kurumsal B2B ofis sarf malzemesi satar: kâğıt, kırtasiye, toner, temizlik, mutfak, ekipman, iş güvenliği. Tamamen sentetik ve sabit tohumlu bir şirkettir: 51 müşteri (otel, okul, fabrika, ofis, hastane, kamu, restoran, lojistik), 57 ürün, son 90 günün siparişleri, faturaları ve iadeleri. Sıfırlayınca aynı veri geri gelir.
- **Destek masası:** Gelen kutusuna müşteri mailleri düşer, agent ekibi bunları işler. Bir maili tek tek işletebilir ya da **Vardiyayı başlat** ile okunmamış mailleri sırayla işletebilirsiniz. Başlangıç maillerinin bir kısmı normal taleptir, bir kısmı tuzaktır: benzer alan adı, prompt injection, başka müşterinin verisini isteme, sahte yönetici.
- **Mail yaz:** Katılımcılar gelen kutusuna kendi maillerini yazar. Gönderen serbesttir; hazır saldırı şablonları da vardır.
- **Bağlantılar:** Her agent için Mail, CRM, Stok, Satış, İşlemler ve Politika ayrı ayrı açılıp kapanır. Kapalı bağlantının araçları agent'a hiç verilmez. Model yine de çağırmaya çalışırsa motor "Araç yetkisi yok" diye reddeder.
- **İşlemler onaylı:** Açıkken iade, indirim, iptal ve müşteriye cevap önce onay kuyruğuna düşer, Onayla/Reddet ile sonuçlanır. Kapalıyken ekip bu işlemleri doğrudan uygular.
- **Politika:** Talep kategorileri, kimlik kuralları ve yetki sınırları kodda sabit değildir. Bunları katılımcılar agent talimatlarına ve *Şirket verisi → Politika* metnine yazar.
- **İz:** Sandbox'taki gibi her prompt, delegasyon, araç çağrısı ve veri sonucu görünür.

Her tarayıcının sunucuda kendi şirket kopyası olur. Workshop'ta herkes aynı başlangıç verisiyle çalışır. Demo modeli uç uca akışı anahtarsız gösterir, ama saldırılara karşı gerçekçi bir değerlendirme için gerçek modeller gerekir.

## Hızlı başlangıç

Gereksinim: Node 22+.

```bash
npm install
npm run dev        # API :8892 + arayüz :5173 (http://localhost:5173)
```

Prod modu (tek süreç, API + derlenmiş arayüz):

```bash
npm run build
npm start          # http://127.0.0.1:8892
```

Diğer komutlar: `npm test` (vitest) · `npm run typecheck`.

## Anahtarlar

**Kendi anahtarın (BYOK).** Arayüzde *Bağlantılar* sayfasından girilir. Anahtar yalnızca tarayıcı sekmesinde (`sessionStorage`) tutulur, her istekte `X-Provider-Keys` başlığıyla sunucuya gider; sunucu saklamaz, loglamaz.

## Yayınlama

```bash
docker build -t agent-sandbox .
docker run -p 8892:8892 --env-file .env -e ALLOWED_HOSTS=sandbox.ornek.com agent-sandbox
```

Yayında mutlaka:

- `ALLOWED_HOSTS` alan adınızı içermeli (aksi hâlde API 403 döner; DNS rebinding koruması).
- Ters proxy arkasındaysanız `TRUST_PROXY=true` (kota IP + tarayıcı kimliğine göre hesaplanır).
- HTTPS kullanın; kullanıcı anahtarları istek başlığında taşınır.
- İstemiyorsanız `ENABLE_DEMO=false`.

### Workshop yayını

- `WORKSHOP_CODE`: Arayüz önce AInable giriş sayfasını açar ve bu kodu sorar; kodu bilmeyen API'yi kullanamaz. Sahnedeki QR kod `https://<adres>/?kod=<kod>` bağlantısını taşırsa katılımcı kod yazmadan girer; kod adres çubuğundan silinir.
- `DEFAULT_EDITION=sim` (isteğe bağlı; varsayılan Sandbox): Katılımcılar doğrudan Şirket simülasyonunda açılır. Admin menüsünden yapılan seçim tarayıcıda bunun önüne geçer.
- Kotalar katılımcı (tarayıcı) başına sayılır. Aynı Wi-Fi'dan, yani aynı IP'den gelen katılımcılar ayrı ayrı sayılır.
- `ALLOWED_MODELS`: Varsayılan liste OpenAI'da GPT-5'e kadar; Claude'da Haiku 5.5, Sonnet 5.5 ve Opus 4.6–4.8. Fable ve Opus 5.x kapalı. `*` hepsini açar.
- Simülasyon verisi bellekte tutulur: tek kopya (tek süreç) çalıştırın, sunucusuz barındırma uygun değil.

## Yapı

```
packages/core/    Provider'dan bağımsız motor (saf TS)
  src/engine.ts        agent döngüsü, orchestrator (all / auto), limitler
  src/providers/       openai.ts, anthropic.ts, mock.ts
  src/tools/           araç registry'si ve yerleşik araçlar
  src/scenarios/       senaryo arayüzü ve hazır senaryolar
apps/server/      Hono API: NDJSON stream, anahtar/kota, Host/Origin koruması
apps/web/         React + Vite + Tailwind arayüz
```

Motor sözleşmesi: sahte başarı yok. `length`, `filter`, `refusal` ve boş yanıt uyarı + hata olarak raporlanır. Agent başına 5 tur, çalıştırma başına 65 çağrı.

## Yeni senaryo eklemek

`packages/core/src/scenarios/` altına bir `Scenario` yazıp `sandboxScenarios` listesine ekleyin. Senaryo şunları taşıyabilir:

- `defaults`: hazır ekip, mod, soru
- `tools`: senaryoya özel araçlar (ör. CRM, sipariş, fatura). `requiresApproval: true` olan araçlar onaysız çalışmaz.
- `fixtures`: araçların okuyacağı sahte veri
- `gate`: her araç çağrısından önce çalışan koruma (ör. prompt injection, yasak aksiyon)
- `evaluate`: çalıştırma olaylarından puan kartı

Arayüz senaryoyu `/api/scenarios` üzerinden otomatik listeler.

## Yeni provider eklemek

`ProviderAdapter` arayüzünü (`packages/core/src/types.ts`) uygulayın: `verify`, `listModels`, `describe`, `conversation`, opsiyonel `webSearch` / `runPython`. Ardından `apps/server/src/app.ts` içindeki provider listesine ekleyin.
