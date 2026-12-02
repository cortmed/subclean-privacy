# 🎉 Yuvamız: kutlamalar, kumbara planı, fişleri indir (tasarım)

Tarih: 2 Aralık 2026 · Durum: kullanıcı onayladı ("Onaylıyorum")
İlgili: [`../CLAUDE.md`](../CLAUDE.md), [`2026-12-02-yuvamiz-tasarim.md`](2026-12-02-yuvamiz-tasarim.md),
onaylı mockup: [`mockups/kutlamalar.html`](mockups/kutlamalar.html) (sekme 1–4 büyük kutlamalar, sekme 5 aylık an)

## 1. Amaç ve neden

Yuvamız canlıda. Buket ve Ahmed taksitleri birlikte ödüyor. İstekleri:

- Bir ürünün **son taksiti bitince** büyük, müzikli, efektli bir kutlama. Mockup'ı izlerken "gözlerim doldu" dediler:
  bu an duygusal, özenli olmalı.
- **Her ay "Ödedim"e basınca** küçük de olsa bir an.
- Kumbarada hedefe bir **tarih** koyup "ayda ne kadar" görmek.
- Fiş/fatura fotoğraflarını **topluca indirmek** (yedek dosyası bunları içermiyor; garanti belgeleri kaybolmasın).

**Başarı:** Son taksit ödendiğinde iki telefonda da aynı kutlama, "Harika"ya basana kadar süren havai fişeklerle
oynar; her ay ödeme anı küçük ama hissedilir; mevcut veri bayt bayt korunur.

## 2. Hedefler / hedef olmayanlar / anti-hedefler

**Hedefler**
- Dört büyük kutlama: **Sahne**, **Perde açılıyor**, **Dokuz ayın yolculuğu** (ay sayısı ürüne göre), **Gece göğü**.
- Her biten ürün sıradaki kutlamayı alır (Sahne → Perde → Yolculuk → Gece → Sahne …).
- Aylık küçük an: biri ödeyince ve ikisi de ödeyince ayrı.
- Kumbara hedef tarihi + aylık gereken tutar.
- "🧾 Fişleri indir" → tek zip dosyası.

**Hedef olmayanlar**
- Bildirim / push (uygulama kapalıyken haber vermek).
- Telifli müzik ya da dışarıdan ses dosyası: müzikler Web Audio ile uygulama içinde üretilir (kendi bestemiz).
- Fişleri yedekten geri yükleme (zip yalnızca indirme).

**Anti-hedefler**
- Kutlama yüzünden veri yazımının gecikmesi ya da bozulması. Kutlamanın yazdığı tek veri ürünün bitiş damgası (`done`).
- Kutlamanın aynı telefonda tekrar tekrar çıkması ya da eski (zaten bitmiş) ürünler için güncelleme sonrası birden patlaması.
- Kıyas dili (CLAUDE.md kural 4): "Buket daha önce ödedi" gibi ifadeler yok.
- Arka planda pil yiyen sonsuz döngü.

## 3. Kısıtlar

- Tek dosya `index.html`, inline ES5, framework yok. Dışarıdan yeni kaynak yüklenmez (CLAUDE.md: yalnız gstatic + jsdelivr).
- Veri modeli geriye dönük uyumlu: yalnız **yeni alan** eklenir.
- 5 tema çalışmalı; renkler tema değişkeni, kutlama sahneleri kendi koyu zeminlerinde (tema bağımsız, mockup'taki gibi).
- `prefers-reduced-motion` (`hmCalm()`): parçacık/uçuş yok; sade kart + metin + kısa çan.
- iPhone sessiz modda Web Audio susar: kabul, efektler yine çalışır.
- Testler `node --test tests/` ile; her davranış önce düşen testle gelir (TDD).

## 4. Yaklaşımlar (seçilen işaretli)

1. **Mockup motorunu uygulamaya taşı (seçildi).** Mockup'taki ses yardımcıları (tone/noise/brass/strings/piano),
   parçacık motoru ve dört sahne `index.html`'e ayrı bir bölüm olarak girer; tek tam ekran katman (`#hmShow`) içinde
   sahne DOM'u her kutlamada kurulur. Kullanıcı tam bunu görüp onayladı.
2. Ses dosyası (mp3) + CSS animasyonları: daha az kod ama dosya üretmek/telif ve "dışarıdan yükleme yok" kuralı. Elendi.
3. Canvas'ta tek genel kutlama, değişen renkler: kolay ama kullanıcı dört ayrı hali istedi. Elendi.

## 5. Tasarım

### 5.1 Son taksit kutlaması

**Ne zaman "bitti" sayılır:** `inst ≥ 2` olan, kumbaradan tamamen karşılanmamış (`hmMonthly > 0`) bir ürünün
**bütün** taksit ayları (`hmItemMonths(it)`) `hmMState(ay) === "paid"` olduğunda (`hmItemPaidCount(it) === inst`).
Son ay erken ödenip arada açık ay varsa bitmiş sayılmaz; kutlama son açık ayı kapatan ödemede çıkar.
Peşin (inst 1) ve tamamen kumbaradan alınan ürünler kutlanmaz (kumbaranın kendi hedef kutlaması var).

**Bitiş damgası (kalıcı, senkron):** bir ürün ilk kez bitmiş görüldüğünde (hangi telefonda olursa) ürüne
`home/items/{id}/done = { ts, kind }` yazılır. Damga bir kez yazılır, sonra hiç değişmez: sonradan yeni ürün o aya
taksit ekleyip ayı "yarım"a düşürse ya da ödeme geri alınsa bile ürün kutlanmış kalır ve türü değişmez.

**Hangi kutlama:** damga yazılırken `kind = ["sahne","perde","yolculuk","gece"][damgalı ürün sayısı % 4]`.
Diğer telefon damgadaki `kind`'ı okur, böylece iki telefonda aynı kutlama çıkar ve sıra hiç kaymaz.

**Nerede, kaç kez:** cihazda `localStorage["hmCeleSeen"]` = bu telefonda gösterilen ürün kimlikleri (senkronize edilmez).
- Bitmiş ama damgasız ürün → damgala ve bu telefonda göster.
- Damgalı ama bu telefonda görülmemiş ürün → göster.
- Kontrol her `render()` sonrası yapılır (ödeme bu telefonda yapılınca, veri başka telefondan gelince, uygulama açılınca).
- **İlk kurulum:** `hmCeleSeen` hiç yoksa, o an bitmiş (damgalı ya da damgasız) tüm ürünler sessizce "görüldü"
  sayılır ve **damgalanmaz** (güncelleme sonrası eski ürünler patlamasın; sıra ilk yeni bitişte Sahne'den başlar).
- Aynı anda birden çok ürün biterse **sırayla**: her biri kendi kutlaması, "Harika" sonrakini açar.
- Ödeme geri alınıp tekrar ödenirse aynı telefonda tekrar çıkmaz.
- Yuvamız ekranı açık değilken de (ana ekranda) çıkabilir; tam ekran katman her şeyin üstünde.

**İçerik (ürüne göre dolar):** başlık "‹ürün adı› artık tamamen bizim!", tutar sayacı `0 → fiyat`,
alt yazı "‹inst› taksit bitti". Ürün görseli: odanın emojisi (ürünlerin kendi emojisi yok).
- **Sahne:** mockup sekme 1. Trampet → zil + fanfar → ürün uçar gelir → havai fişekler.
- **Perde:** mockup sekme 2. Kadife perde, orkestra vuruşu, tek ışık + kaide, yavaş yaylı ezgisi, altın tozu.
- **Yolculuk:** mockup sekme 3. Ürünün taksit ayları kart kart döner (ay adı + "k. taksit"). 12 aya kadar
  3 sütunlu kartlar; 12'den fazlaysa 6 sütunlu, yazısız küçük hücreler. Toplam dönme süresi en çok ~4,5 sn.
  Başlık "‹inst› ay boyunca birlikte ödediniz".
- **Gece göğü:** mockup sekme 4. Pencere yanar, fişekler, son fişek "Bizim!" yazısına dönüşür.

**Bitmeyen havai fişekler:** sahnenin ana akışı bitince `forever()` başlar ve "Harika"ya basılana kadar sürer;
sesler zamanla %35'e kadar kısılır. Uygulama arka plana atılınca (`visibilitychange`) zamanlayıcılar durur ve ses
askıya alınır, geri gelince sürer. "Harika" her şeyi (zamanlayıcı, rAF, AudioContext) temizler.

**Hareket azaltılmışsa:** sahne arka planı + ürün kartı + başlık + tutar, parçacıksız; tek kısa çan; "Harika" hemen görünür.

### 5.2 Aylık "Ödedim" anı

Mevcut `hmPay` davranışı (veri yazımı, toast, "Ay tamam" kartı `#hmCele`) korunur, üstüne:
- **Biri ödeyince:** basılan düğmeden kalpler uçar, iki notalı çan, küçük altın para seçili ayın şeridindeki
  çubuğa (`#hmStrip .mo.sel`) süzülür. Tam ekran `confetti(true)` yerine bu yerel efekt.
- **İkisi de ödeyince:** ay şeridindeki ay altın parıltıyla "pop" yapar, şerit üstünde küçük konfeti, üç notalı
  melodi; mevcut "‹Ay› tamam! 🎉" kartı da açılır. O ay bir ürün bitiyorsa kart yerine büyük kutlama açılır.
- Sesler aynı ses motorundan; `hmCalm()` ise yalnız çan, parçacık yok.

### 5.3 Kumbara hedef tarihi

- Yeni alan: `home/jars/{id}/due: "YYYY-MM"` (isteğe bağlı). Kumbara sayfasında (`sheet-jar`) "Hedef tarihi" seçici:
  "Tarih yok" + bu aydan itibaren 60 ay. Hedef tutarı yoksa seçici gizli.
- Gösterim (`#kbSub` ikinci satır ve raftaki kumbara altyazısı değil, yalnız kumbara ekranı):
  kalan = hedef − bakiye; ay sayısı = bu aydan `due` dahil ay sayısı (≥ 1);
  "‹Ay Yıl›'a kadar ayda ‹kalan/ay› ₺ (kişi başı ‹yarısı› ₺)". Hedefe ulaşıldıysa satır yok.
  `due` geçmişse "Hedef tarihi geçti, ‹kalan› ₺ kaldı".
- Mevcut eksi bakiye uyarısı varsa o öncelikli.

### 5.4 Fişleri indir (zip)

- Yedek bölümünde, "Fiş fotoğrafları yedeğe dahil değildir" notunun yanına "🧾 Fişleri indir" düğmesi.
- İnternet yoksa: "📶 İnternet gerekli". Hiç fiş yoksa: "Henüz fiş yok 🙂".
- `home/fileMeta` listesindeki her dosya `files/{id}`'den okunur (sırayla, ilerleme toast'ı "🧾 3/12 indiriliyor…"),
  base64 çözülür, **sıkıştırmasız (STORE) zip** olarak kendi küçük zip yazıcımızla paketlenir (CRC32 dahil).
- Dosya adı: `‹ürün adı› - ‹dosya adı›`, Windows/Android'de yasak karakterler `_` olur, aynı ad olursa `(2)` eklenir.
  Ürünü silinmiş dosya: `Diğer - ‹dosya adı›`. Bulunamayan dosya atlanır, sonunda "‹n› fiş indirildi, ‹k› bulunamadı".
- Zip adı `yuvamiz-fisler-YYYY-MM-DD.zip`; indirme mevcut `downloadBackup` yolu gibi (Blob + `<a download>`).

## 6. Veri modeli farkı

```
app/home/jars/{id}/due: "YYYY-MM"                 // yeni, isteğe bağlı
app/home/items/{id}/done: { ts, kind }            // yeni, ürün ilk bittiğinde bir kez yazılır
localStorage.hmCeleSeen: ["<itemId>", ...]         // cihaza özel, Firebase'e gitmez
```
Başka hiçbir alan değişmez. Ürün kaydı (`saveItem`) mevcut alanları korurken `done`'u da korumalı. Yedek/geri yükleme
yeni alanları zaten taşır.

## 7. Kullanıcının kararları (olduğu gibi)

- Dört büyük kutlamanın hepsi, her biten ürüne sırayla ayrı biri.
- Havai fişekler "Harika"ya basana kadar bitmesin.
- Her ay ödemede küçük bir an (mockup sekme 5).
- Kumbara planı ve fişleri indir (öneri 1 ve 3).

## 8. Kurucuya bırakılanlar (benim kararlarım, işaretli)

- *(karar)* Peşin ve tamamen kumbaradan alınan ürünler kutlanmaz.
- *(karar)* İlk kurulumda zaten bitmiş ürünler sessizce görüldü sayılır.
- *(karar)* Aynı ay biten birden çok ürün sırayla kutlanır.
- *(karar)* Mevcut "Ay tamam" kartı kalır; tam ekran konfeti yerini yerel efekte bırakır.
- *(karar)* Yolculuk 12 aydan uzunsa yazısız küçük hücreler.
- *(karar, kontrol sonrası)* "Bitti" = bütün taksit ayları ödendi (yalnız son ay değil).
- *(karar, kontrol sonrası)* Kutlama türü ürüne kalıcı `done` damgasıyla yazılır; iki telefonda aynı tür, sıra kaymaz.
- Ses seviyeleri, süre ince ayarları, CSS ayrıntıları kurucunun.
