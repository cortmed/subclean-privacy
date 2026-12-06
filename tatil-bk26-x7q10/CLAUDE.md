# Expenses — Buket & Ahmed ortak masraf uygulaması

Bu klasör (`tatil-bk26-x7q10/`) iki kişilik (Buket & Ahmed) özel bir PWA'dır. Repo'nun geri kalanı
subclean.app sitesidir: **bu klasörün dışındaki hiçbir dosyaya dokunma.**

Canlı adres: https://subclean.app/tatil-bk26-x7q10/ (GitHub'a push → otomatik yayın).
Kullanıcılar Türkçe konuşur; arayüz metinleri Türkçe, sıcak ve emojili.

## Dosyalar

| Dosya | Görev |
|---|---|
| `index.html` | Uygulamanın tamamı: tek dosya, inline CSS + JS (framework/build yok) |
| `sw.js` | Service worker: network-first, çevrimdışı açılış |
| `manifest.json` | PWA adı "Expenses", ikonlar, tema rengi `#b4547a` |
| `icon-192/512.png`, `apple-touch-icon.png`, `icon-maskable.png` | İkonlar (pembe zemin, iç içe altın + pembe yüzük) |

Kurulumda/yayında dışarıdan sadece Firebase compat SDK'ları (gstatic) ve fiş tarama için Tesseract.js (jsdelivr) yüklenir.

## Mimari

- **Veri**: Firebase Realtime Database, kök `app/`. Firebase config `index.html` içinde `BUILTIN_FB` olarak gömülü.
  Kimlik: anonim giriş (`signInAnonymously`); Rules `auth != null`. `apiKey` gizli değildir, iptal etme.
- **Yazma yolu**: tüm yazmalar `op(path, value)` üzerinden → önce yerel `state.data`'ya uygulanır (`applyLocal`),
  `localStorage.cache`'e yazılır, sonra `state.queue`'ya girip `flushQueue()` ile Firebase'e gider (çevrimdışı kuyruk).
  `path === ""` kökü değiştirir (yalnızca yedekten geri yüklemede).
- **Okuma**: `app` düğümüne tek `on("value")` dinleyicisi; gelen veriye bekleyen kuyruk tekrar uygulanır.
- **Çizim**: `render()` her şeyi baştan çizer (innerHTML). Sayaç `setInterval(tickHero, 1000)` ile sadece rakamları günceller.

## Veri modeli (`app/` altında) — GERİYE DÖNÜK UYUMLU KALMALI

```
activeTrip: "<defterId>"
events/{nisan|nikah}: { date:"YYYY-MM-DD" | "", time:"HH:MM" | "" }   // yoksa nisan varsayılanı 2026-11-14
bohca/{gelin|damat}/{id}: { text, done, ts, doneTs }                 // PARA YOK
trips/{id}:
  meta: { name, budget, created, type? }     // type yoksa "tatil" say (eski veri)
  expenses/{id}: { amt:number, desc, cat, payer:"p1"|"p2", ts }
  settles/{id}:  { from:"p1"|"p2", to, amt, ts }                      // "Ödeştik" kayıtları
  plans/{id}:    { desc, cat, amt, due:"YYYY-MM-DD", dep:bool, created }  // ödeme planı (kalan ödemeler)
  catBudgets:    { <catId>: number }
  todos/{id}:    { text, done, ts, doneTs }                           // hazırlık listesi
home/                                                                 // Yuvamız (ev eşyası, taksit, kumbara)
  items/{id}:    { name, room, status:"bought"|"todo", price, inst, firstMonth:"YYYY-MM", ts, note?, files?, jarId?, jarCover?,
                   done?: { ts, kind }, owner?:"p1"|"p2" }   // done: son taksit bitince BİR KEZ yazılır, düzenlemede korunur
                                              // owner: kişinin kendi aldığı ürün (👰 çeyiz); ortak hesaba girmez, taksiti uygulamada TAKİP EDİLMEZ
  pays/{YYYY-MM}/{p1|p2}: { ts, amt }
  ownPays/{YYYY-MM}/{p1|p2}: { ts, amt }      // ESKİ: çeyiz taksit ödemeleri; artık okunmuyor, silme
  jars/{id}:     { name, emoji, goal, ts, itemId?, due?:"YYYY-MM", archived?, doneTs? }   // due: hedef tarihi
  jarTx/{jarId}/{id}: { who, amt (± ), ts, note? }
  fileMeta/{fid}: { item, name, type, size, ts }   // dosyanın kendisi app/ dışında: files/{fid}
```

Cihaza özel (`localStorage`): `hmCeleSeen` — bu telefonda gösterilmiş son taksit kutlamaları (ürün kimlikleri);
`rwMute` — rewind müziği kapalı mı ("1"); `autoBk` — otomatik yedekler (yalnız en yeni kopya, yenisi eskisini siler; `abSnap`/`abShow`/`abRestore`;
boş veri kopyalanmaz, dönüşten önce o anki hâl de kopyalanır).

- `p1 = Ahmed`, `p2 = Buket` (veri kimlikleri; **değiştirme**). Gösterimde her yerde **önce Buket, sonra Ahmed**.
- Defter türleri (`TYPES`): `tatil` 🏖️, `dugun` 💍 ("Nişan & Nikah"), `evkur` 🏠 ("Ev kurulumu"), `genel` 📒.
  Kategori kimlikleri (`CATS`) tek bir ana listede; eski kimlikler (yemek, ulasim, konak...) silinmemeli.

## Bozulmaması gereken kurallar

1. **Mevcut veri asla kaybolmamalı / bozulmamalı.** Yeni özellikler yeni alanlar ekler; eski alanları yeniden adlandırma,
   yapı değiştirme. Eksik alanlara karşı savunmacı ol (`validItems`, `planItems`, `todoItems`, `bohcaItems` gibi).
2. **Okuma fonksiyonları veriyi değiştirmez** (kopya döndürür). Rewind/analiz/karne salt okunurdur.
3. **Bölüşüm %50-%50.** Borç = `(paid1 - paid2) / 2 - s21 + s12`. Hesap paneli bu formülle aynı sonucu göstermeli,
   altında `✓ Kontrol: A + B = Toplam` satırı kalmalı.
4. **Kıyas/yarışma dili yok.** "Ahmed vs Buket", "adil çizgi", "fazla ödemiş" gibi ifadeler kullanıcı isteğiyle kaldırıldı.
5. **Bohça listesinde para, tutar, ödeme hiçbir şekilde geçmez**: sadece "alınacak / alındı". Sadece gelin (Buket'e)
   ve damat (Ahmed'e) bohçası var; aileye liste yok. Standart kalemler `std_<slug>` sabit kimlikleriyle eklenir (çoğalmasın diye).
6. Renk dili: 🟠 turuncu = bekleyen borç/ödeme, 🟢 yeşil = kapatılmış/alındı, kırmızı = gecikmiş/aşım.
   Kişi renkleri `--p1c` (Ahmed) / `--p2c` (Buket). Tüm renkler CSS değişkeni; 5 tema (nisan, deniz, gunbatimi, lavanta, gece) çalışmalı.
7. Hiçbir sırrı/kişisel veriyi loglama; linki/konfigürasyonu başka yere gönderme.

## Çalışma şekli

- Değişiklikten önce mevcut kodu oku; küçük, cerrahi düzenlemeler yap (dosya büyük, ~150 KB).
- **Her değişiklikten sonra test et.** Node ile, DOM'u taklit eden basit bir test düzeneği (sahte `document.getElementById`,
  `localStorage`, `firebase`) kurup `index.html` içindeki son `<script>` bloğunu `vm.runInThisContext` ile çalıştır.
  Zaman bağımlı özellikler (sayaç, vade uyarıları) için `Date.now`'ı sabitle. En az şunları doğrula:
  toplam, borç ve hesap paneli tutarlılığı, düzenleme/silme, ödeşme, ödeme planı (kapora → masraf, kalan → plan → "Ödendi"),
  kategori bütçesi, hazırlık listesi, bohça, sayaç modları (önce / gün / sonra), rewind kartları, yedek & geri yükleme,
  ve **eski verinin bayt bayt değişmediği**. Bu testleri `tests/` altında kalıcı tut.
- Görsel değişikliklerde örnek veriyle bir önizleme açıp ekran görüntüsüyle kontrol et.
- Yayın: commit + push (kullanıcı onayıyla). Push sonrası telefonlarda uygulama kapatılıp açılınca yeni sürüm gelir.
- İkon değişirse: iPhone'da ana ekrandan silip yeniden eklemek gerekir; Android kendisi günceller.

## Özellik haritası (kısa)

Ana ekran sırası: kurulum banner'ı → nişan/nikah sayacı (`renderHero`) → "Nişana/Nikaha kadar" özeti (`renderPrep`) →
toplam + bütçe halkası → kim kime borçlu (ödeştik, hesap paneli) → ödeme planı (`renderPlans`) → hazırlık listesi
(`renderTodos`) → bohça (`renderBohca`, başlıktaki 🎁 buraya kaydırır) → günlük grafik → takvim → genel özet
(karne, rewind) → kategoriler + kategori bütçesi (`renderCats`) → masraf analizi (`renderAnalysis`) → masraf listesi.
Rewind: `rwYearCards(y)` (yılın rewind'i; `rwYearOf`: Ocak ayında geçen yıl; müzik havası "ny"), `rwTripCards`, `rwAllCards`, `rwNisanCards` (14 Kasım'dan sonra açılır), `rwHomeCards` (Yuvamız; çeyiz kartı +
iki tarafa simetrik alkış kartı, yalnız kişinin kendi verisinden, tutarsız ve kıyassız). Motor (Rewind 2.0): hikâye gibi
otomatik ilerleme (`rwArm`, `rwPause/rwResume`, basılı tut `rwDown/rwUp`, `rwTap`), WebAudio müzik (`RW_MOODS` trip/love,
`rwToggleMute`), çeşitli giriş animasyonları (`RW_FX`), parıltı/havai fişek tuvali (`rwCv`), arka planda durur (`rwVis`).
Çeyiz: `hmItemMonths` çeyizde boş döner (kalan taksit, ay kartı satırı, bitiş sırası, kutlama yok); yalnız toplam kartındaki
"Buket'in çeyizi" kutusu ve rewind kartları. Kumbaraya bağlı üründe çeyiz seçeneği yok. Fiş tarama: Tesseract (`scanReceipt`).
Yuvamız kutlamaları: bir ürünün tüm taksitleri ödenince (`hmIsDone`) `hmCeleRun` → büyük sahne (`HP_SCENES`/`HP_PLAY`:
sahne, perde, yolculuk, gece; sırayla döner), havai fişek "Harika"ya basılana kadar sürer, arka planda durur.
Her ay "Ödedim": `hmPayFx` (kalpler, aya uçan para, ikisi de ödeyince ay altın + "Ay tamam" kartı; o ay ürün bitiyorsa
kart yerine büyük kutlama). Kumbara hedef tarihi: `hmJarPlan` ("… sonuna kadar ayda X ₺"). Fişleri indir: `hmDownloadFiles`
(Ayarlar, zip: `hmZip` STORE + UTF-8 adlar).
