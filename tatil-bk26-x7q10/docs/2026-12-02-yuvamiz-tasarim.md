# 🏠 Yuvamız — ev alışverişi, taksitler ve kumbara (tasarım)

Tarih: 2 Aralık 2026 · Durum: taslak, kullanıcı onayı bekliyor
İlgili: [`../CLAUDE.md`](../CLAUDE.md) (mimari ve bozulmaması gereken kurallar — bu belge onların üstüne kurulur)

## 1. Amaç ve neden

Buket ve Ahmed nişanlandı (14 Kasım 2026) ve ev alışverişine başladı. Ev eşyalarının çoğu **taksitle** alınıyor
(örn. TV 60.000 TL, 9 taksit). İhtiyaçları:

- Alınanları ve alınacakları **oda oda** görmek; fiyat, not, fiş/fatura fotoğrafı eklemek.
- Her ürünün **ana fiyatı** eve toplam harcamaya girsin; taksitler aya bölünsün ve **her ay ikisi de kendi
  yarısını** ödesin. Kartın kimden çekildiğinin **önemi yok**.
- Her kişi o ayın payını ödediğinde **"Ödedim"**e bassın, **animasyonlu kutlama** çıksın.
- **Toplam kalan taksit borcu** üstte ayrıca görünsün; hangi borcun **önce biteceği** bir zaman çizgisinde dursun.
- Bir şey için ya da hedefsiz ("kenara") **para biriktirmek** için animasyonlu **kumbara**.

Görsellik birinci öncelik: kullanıcılar arayüzün sıcak, modern ve "oyuncaklı ama zevkli" olmasını istiyor.

**Başarı**: İkisi de telefonda "bu ay ne kadar ödeyeceğim, ne kaldı, ne zaman bitiyor, kumbarada ne var" sorularına
tek bakışta cevap alıyor; mevcut defterler ve veriler bayt bayt korunuyor.

## 2. Hedefler / hedef olmayanlar / anti-hedefler

**Hedefler**
- Yeni tam ekran **"🏠 Yuvamız"** görünümü (defterlerden bağımsız).
- Ürünler: alınacak / alındı, oda, fiyat, taksit sayısı, ilk taksit ayı, not, fiş/fatura ekleri.
- Aylık taksit takvimi + kişi başı "Ödedim" + kutlama.
- Bitiş sırası zaman çizgisi.
- Birden çok kumbara: hedefli veya hedefsiz; fizik tabanlı para kavanozu animasyonu; para atma/çekme; geçmiş.
- Fotoğraflar ana veriden **ayrı** saklanır, sadece açılınca indirilir.

**Hedef olmayanlar (bu sürümde yok)**
- Banka/kart entegrasyonu, faiz/vade farkı hesabı, bildirim/hatırlatma (push).
- Fiş fotoğrafından OCR ile ürün doldurma (mevcut `scanReceipt` sadece masraf ekranında kalır).
- Aileye ayrı liste, kişi bazlı borç takibi (Yuvamız'da kart sahibi kavramı yok).
- Yuvamız ürünlerinin mevcut defterlerdeki **"kim kime borçlu"** hesabına karışması.

**Anti-hedefler (çalışsa bile başarısızlık sayılır)**
- Mevcut herhangi bir verinin değişmesi/kaybolması (CLAUDE.md kural 1).
- Fotoğraflar yüzünden uygulamanın her senkronda yavaşlaması / internet paketi yemesi.
- Kıyas/yarışma dili ("Buket daha çok attı", sıralama) — CLAUDE.md kural 4.
- Kumbaranın "turşu suyu" gibi görünmesi: **sıvı dolgu yok**, içinde tanınır madeni/kâğıt para olmalı.
- Dışarıdan yeni kütüphane/yazı tipi yüklemek (CLAUDE.md: sadece Firebase + Tesseract).

## 3. Kısıtlar

- Tek dosya: tüm kod `index.html` içinde (inline CSS + JS, framework/build yok). Dosya ~160 KB; ekleme için
  **esnek** bütçe ~70-90 KB (kumbara görseli birebir taşınır, onun için kısılmaz). Tekrarlanan kod paylaşılır
  (ör. konfeti mevcut `confetti()` ile).
- Tüm yazmalar `op(path, value)` üzerinden (`app/` altına). **İstisna**: fotoğraf verisi (bkz. §6.4).
- Okuma fonksiyonları veriyi değiştirmez; eksik alanlara karşı savunmacı yardımcılar (`homeItems()` vb.).
- Renkler CSS değişkeni; 5 tema (nisan, deniz, gunbatimi, lavanta, gece) okunaklı kalmalı. İstisna: paranın kendi
  renkleri (altın/gümüş madeni para, yeşil/pembe/turuncu banknot) temadan bağımsız sabittir.
- Gösterimde **önce Buket, sonra Ahmed**; veri kimlikleri `p1 = Ahmed`, `p2 = Buket` değişmez.
- `prefers-reduced-motion`: düşme/sallanma/konfeti animasyonları kapanır, sonuç anında gösterilir.
- Çevrimdışı: ürün, ödeme, kumbara yazmaları mevcut kuyrukla çalışır. Fotoğraf yükleme **çevrimiçi** ister.

## 4. Yaklaşımlar (fotoğraf/fiş saklama)

| | Yaklaşım | Artı | Eksi |
|---|---|---|---|
| **A ✅ seçildi** | Fotoğraf telefonda küçültülür (JPEG, uzun kenar ≤1600 px, ~150-300 KB), Realtime Database'de **`app/` dışındaki** ayrı `files/` dalına yazılır; sadece açılınca indirilir | Ücretsiz, mevcut altyapı ile hemen çalışır; `app` dinleyicisi fotoğrafları indirmez | PDF ≤ ~2 MB; ücretsiz kota 1 GB (birkaç bin fiş); Rules `files/`'a izin vermeli |
| B | Firebase Storage | Gerçek dosya deposu, büyük PDF | Ücretli plan (kart) şart, kurulum kullanıcıya düşer |
| C | Sadece cihazda (IndexedDB) | En basit | Buket'in fişini Ahmed göremez — ortak uygulama mantığına ters |

Kullanıcı **A**'yı seçti (2 Aralık 2026).

## 5. Ekranlar ve davranış (kullanıcının onayladığı görünüm)

Onaylanan görsel taslaklar `docs/mockups/` altında (tarayıcıda açılabilir):
- `yuvamiz-ana-ekran.html` — ana ekranın sırası ve **bitiş sırası** kartı (soldaki telefon). *Bu dosyadaki sağ
  telefon ve küçük kavanozlar ESKİ kumbara denemesidir; kumbaranın görünümü için sadece `kumbara.html` geçerli.*
- `yuvamiz-ekle-kutlama.html` — ürün ekleme sayfası (orta) ve "Ödedim" kutlaması (sağ).
- `kumbara.html` — **onaylanan kumbara** (fizik, raf, hedef çizgisi, para atma/çekme, kutlama). Bu dosyanın kodu
  uygulamaya taşınacak referanstır.

### 5.1 Giriş
- Başlıkta mevcut 🎁 düğmesinin yanına **🏠** düğmesi. Dokununca tam ekran "Yuvamız" görünümü açılır
  (mevcut rewind katmanı `.rw` gibi `position:fixed` bir katman; kendi kaydırması, sol üstte geri ‹).
- Ana ekranda (mevcut defter görünümü) ayrıca kart **eklenmez**; Yuvamız kendi ekranında yaşar.

### 5.2 Yuvamız ana ekranı (yukarıdan aşağıya)
1. **Genel toplam kartı** (pembe-altın degrade): "Eve toplam harcama" büyük rakam; altında 3 küçük kutu:
   *Kalan taksit* (toplam kalan taksit borcu), *Kumbarada* (tüm aktif kumbaraların toplamı), *Alınacaklar*
   (tahmini, "~" ile). Altında taksitlerin ödenme yüzdesi çubuğu + "son taksit <Ay Yıl>".
2. **Aylık taksit · kişi başı**: ayların yatay şeridi (sütun yüksekliği = o ayın kişi başı tutarı). Durumlar:
   ödendi (yeşil), bu ay (çerçeveli), gelecek (pembe), **geçmiş ve ödenmemiş (kırmızı/turuncu, kaybolmaz)**.
   Bir aya dokununca o ay seçilir; altında **Buket** ve **Ahmed** kutuları: tutar + "Ödedim 🎉" / "✓ Ödendi · <gün Ay>".
   Varsayılan seçili ay: ödenmemiş en eski ay, yoksa bu ay.
3. **⏳ Bitiş sırası**: taksiti süren ürünler son taksit ayına göre sıralı zaman çizgisi; her satırda ürün, bitiş ayı,
   kalan taksit sayısı ve tutarı, ilerleme çubuğu; ilk satırın altında "sonrası aylık pay X → Y TL"; en sonda
   "🎉 Hepsi bitiyor · <Ay Yıl>".
4. **🫙 Kumbaralar**: yatay mini kavanoz şeridi (dolu oranı + ad + tutar) ve "＋ Yeni kumbara". Dokununca kumbara
   ekranı (5.5).
5. **Odalar**: yatay renkli oda kartları ("Tümü" + odalar; her birinde "alınan/toplam" ve tutar). Seçilen oda
   aşağıdaki listeyi süzer.
6. **Oda oda ürün listesi**: her oda bir kart; satırda tik kutusu (alındı/alınacak), ad, alt satır
   (taksit "4/9", 🧾 dosya sayısı, 📝 not), sağda fiyat ve "aylık X". Alınacaklarda fiyat gri ve "~" önekli.
   Peşin ve ödenmiş ürünlerde yeşil "kapandı" etiketi. Satıra dokununca düzenleme sayfası.
7. Sağ altta **＋** (yüzen düğme) → ürün ekleme.

Boş durum: hiç ürün yoksa 1-2 numaralı kartlar yerine "İlk ürününüzü ekleyin 🏠" daveti + ＋.

### 5.3 Ürün ekle / düzenle (alt sayfa)
- **Aldık / Alacağız** seçimi.
- Ürün adı, **oda** (çipler: varsayılan odalar + "＋" ile özel oda), **fiyat**.
- Sadece "Aldık"ta: **taksit sayısı** (1 = peşin, 2-36 arası seçici), **ilk taksit ayı** (ay seçici, varsayılan
  bu ay; **sadece bu ay ve sonrası** seçilebilir). Kullanıcı kararı: taksitler bu ay (Aralık 2026) başlıyor; geçmişte
  başlamış/kısmen ödenmiş ürün girme ihtiyacı yok, "ödenmiş taksit" alanı **eklenmez**. (Mockup'lardaki Ekim/Kasım
  "ödendi" sütunları sadece örnektir.)
  Anlık hesap kutusu: "Aylık 6.666,67 TL · Buket + Ahmed: ayda 3.333,33'er TL · Son taksit: <Ay Yıl>".
- **Fiş / fatura**: "Fotoğraf çek" / "Galeriden" (`<input type=file accept="image/*,application/pdf" capture>`);
  ekli dosyalar küçük kutucuklar olarak görünür, dokununca tam ekran açılır, ✕ ile silinir.
- **Not** (serbest metin).
- Alınacak bir ürünün tikine basılınca bu sayfa "Aldık" modunda açılır (tahmini fiyat önceden dolu).
- Silme: onaylı. Alındı → alınacak'a geri çevirme mümkün (taksit bilgisi saklanır ama hesaplara girmez).

### 5.4 "Ödedim" ve kutlama
- Hangi telefondan olursa olsun iki kutuya da basılabilir (cihaz–kişi eşlemesi yok).
- Bir kişi kendi kutusundaki "Ödedim"e basınca: o ay o kişi için o anki payı kadar ödendi olarak işaretlenir.
- **Sonradan artış** *(benim kararım)*: ödenmiş bir aya yeni taksit eklenir ya da fiyat artarsa o kişi-ay **"yarım"**
  olur: kutuda "✓ 7.083 ödendi · 3.333 TL daha var" ve tekrar "Ödedim" düğmesi; basınca kayıt güncel paya yükselir.
  Ay şeridinde yarım ay turuncu görünür. Borç sessizce kaybolmaz.
  - Diğeri henüz ödemediyse: küçük kutlama (kalpler + toast: "👰 Buket kendi payını ödedi 💕 sıra Ahmed'de").
  - İkisi de ödediyse: **tam ekran kutlama** (mockup'taki "<Ay> tamam! 🎉", kalan toplam borç, iki ✓, konfeti).
- "✓ Ödendi"ye tekrar basınca onaylı geri alma.
- Her iki telefonda da kutlama, durumu **değiştiren** cihazda tetiklenir (diğer cihaz sadece yeni durumu gösterir).

### 5.5 Kumbara ekranı (`docs/mockups/kumbara.html`)
- Üstte **kumbara rafı**: her kumbara mini kavanoz + ad + tutar (hedefliyse "x / hedef"); "＋ Yeni kumbara".
- Büyük toplam; altında hedefliyse "Hedefe X ₺ kaldı, %Y doldu", hedefsizse "Hedef yok, biriktikçe dolar.
  Bu ay +X ₺".
- **Sahne**: pencere ışığı önünde rafta duran cam kavanoz, altın vidalı kapakta para yarığı, boğazda iple bağlı kraft
  etiket (emoji + ad). İçerik **canvas üzerinde 2B fizik** ile düşen/yığılan madeni ve kâğıt paralar.
  Hedefliyse camda altın kesikli **hedef çizgisi** ("hedef 22.000 ₺").
- Kavanoza dokununca kavanoz sallanır, paralar karışır.
- Alt panel: kim (Buket | Ahmed), tutar (500 / 1.000 / 2.500 / 5.000 + "Diğer" ile serbest tutar), **Kumbaraya at**,
  **Çek** (en üstteki paralar uçarak çıkar), **Son hareketler** listesi.
- Hedefe ulaşınca tam ekran kutlama: "Aldık, listeye ekle" (bağlı ürün varsa onu alındı yapar, bkz. §6.3) ve
  "Biriktirmeye devam".
- Yeni kumbara sayfası: ad, emoji, hedef (boş = hedefsiz), isteğe bağlı "alınacak bir ürüne bağla".
- Kumbara düzenleme/arşivleme (⋯ menüsü). Arşivlenen kumbara raftan kalkar, geçmişi saklanır.

## 6. Veri modeli (yeni alanlar; mevcutlara dokunulmaz)

Hepsi `app/home/` altında (defterlerden bağımsız; `trips/` hiç değişmez):

```
home/
  rooms/{roomId}: { name, emoji, order, ts }            // sadece kullanıcının eklediği özel odalar
  items/{itemId}: {
    name, room,                                         // room: varsayılan oda kimliği veya özel roomId
    status: "todo" | "bought",
    price: number,                                      // todo'da tahmini, bought'ta ana fiyat
    inst: number,                                       // taksit sayısı, 1 = peşin (todo'da yok sayılır)
    firstMonth: "YYYY-MM",                              // ilk taksit ayı (bought)
    jarId?, jarCover?: number,                          // kumbaradan karşılanan kısım (bkz. 6.3)
    note, ts, boughtTs,
    files: { <fileId>: true }                           // ek listesi (meta aşağıda)
  }
  fileMeta/{fileId}: { item, name, type, size, ts }     // küçük; listede dosya adı/sayısı için
  pays/{YYYY-MM}/{p1|p2}: { ts, amt }                   // "Ödedim" kaydı; amt = basıldığı andaki kişi başı pay
  jars/{jarId}: { name, emoji, goal: number (0 = hedefsiz), itemId?, ts, archived?: bool, doneTs? }
  jarTx/{jarId}/{txId}: { who: "p1"|"p2", amt: number (çekmede negatif), note?, ts }

files/{fileId}: { data: "data:image/jpeg;base64,...", type, name, size, ts }   // app/ DIŞINDA (bkz. 6.4)
```

Varsayılan odalar kodda sabit (veriye yazılmaz): `salon` 🛋️ Salon, `mutfak` 🍳 Mutfak, `yatak` 🛏️ Yatak odası,
`banyo` 🛁 Banyo, `antre` 🚪 Antre, `diger` 📦 Diğer. Bilinmeyen oda kimliği → "Diğer" altında gösterilir.

Kimlikler mevcut `rid(prefix)` ile (`h`, `j`, `x`, `f`, `r` önekleri). Savunmacı okuyucular:
`homeItems()`, `homeJars()`, `jarTx(jarId)`, `homePays()` — bozuk/eksik kayıtları atlar, kopya döndürür.

### 6.1 Taksit hesapları (saf fonksiyonlar, test edilecek)
- Ürün `bought` ise taksitlenen tutar `T = price − (jarCover || 0)`; `T > 0` ise aylık tutar `T / inst`;
  geçerli aylar `firstMonth` … `firstMonth + inst − 1`.
- **Ay toplamı** `monthDue(m)` = o ay geçerli ürünlerin aylık tutarlarının toplamı. **Kişi başı** = `monthDue(m) / 2`.
- Peşin (`inst = 1`) ürün de kendi ayında (firstMonth) bir kez görünür; o ay ödenince "kapandı".
- Kişi-ay durumu: `share = monthDue(m)/2`, `paid = pays[m][p].amt || 0`.
  `paid ≥ share − 0.01` → **ödendi**; `0 < paid < share` → **yarım** (kalan `share − paid`); yoksa **ödenmedi**.
  Ay: iki kişi ödendi → ödendi (yeşil); biri ödendi/yarım → turuncu; hiç → bu ay/gelecek ise pembe,
  geçmiş ise kırmızı.
- Bir ürünün **ödenen taksit sayısı** = geçerli aylarından **ikisinin de "ödendi"** olduğu ay sayısı.
- **Kalan toplam taksit borcu** = Σ (tüm aylar) `monthDue(m)` − Σ (her kişi-ay) `min(paid, share)`.
- Ödeme kaydı olan bir ayın tutarı sonradan **azalırsa** (ürün silindi/ucuzladı) fazla ödeme yok sayılır
  (`min` ile), ay "ödendi" kalır; uyarı gösterilmez.
- **Eve toplam harcama** = Σ `price` (status = bought, kumbaradan alınanlar dahil).
- **Alınacaklar tahmini** = Σ `price` (status = todo).
- **Bitiş sırası**: `inst > 1` ve son ayı ödenmemiş ürünler, son taksit ayına göre artan; eşitse fiyata göre.
  "Sonrası aylık pay" = ilk bitenin son ayından sonraki ayın kişi başı tutarı.
- Kuruş: gösterimde 2 hane (`fmt`), hesaplarda yuvarlama yok; "✓ Kontrol" mantığına benzer şekilde testte
  Σ kişi payları × 2 = Σ taksitler doğrulanır.
- "Bu ay" cihazın yerel saatine göre (`dayKey` ile aynı mantık).

### 6.2 Kumbara hesapları
- Bakiye = Σ `jarTx.amt`. Çekme bakiyeyi aşamaz. "Bu ay +X" = bu ayki pozitif işlemlerin toplamı.
- Hedefe ulaşma: bakiye ≥ goal **ve** önceki bakiye < goal olduğunda (atma işlemini yapan cihazda) kutlama.
- **Para görseli ölçeği**: her "birim" bir madeni para (ağırlık 1) veya banknot (ağırlık 2) olarak çizilir.
  Hedefli: `birim = goal / 92` (hedef ≈ kavanozun ~%80'i). Hedefsiz: `birim = max(250, bakiye / 150)` (kavanoz
  taşmaz; büyüdükçe her para daha çok değer taşır). Görseldeki para adedi temsilidir, gerçek para birimleri değildir.

### 6.3 Kumbara ↔ ürün bağlantısı *(ayrıntılar benim kararım)*
- Kumbara isteğe bağlı olarak bir `todo` ürüne bağlanır (`jars.itemId`).
- "Aldık, listeye ekle" ürün sayfasını "Aldık" modunda açar; fiyat önceden dolu (ürünün tahmini fiyatı; bağlı ürün
  yoksa kumbara bakiyesi ve ad = kumbara adı ile **yeni ürün** oluşturulur).
- Kumbaradan karşılanan tutar `cover = min(bakiye, fiyat)` → ürüne `jarId`, `jarCover = cover` yazılır; kumbaraya
  `−cover` çekme işlemi ("🛍️ <ürün> alındı") eklenir.
- **Fiyat > bakiye**: kalan `fiyat − cover` normal ürün gibi taksitlendirilir (seçilen taksit sayısı/ilk ay ile) ve
  aylık Ödedim hesabına girer. Yani taksit hesabı `price − jarCover` üzerinden yapılır.
- **Bakiye > fiyat**: sadece fiyat çekilir; kumbara açık kalır (artan para içinde durur).
- Bakiye sıfırlandıysa kumbara `archived = true, doneTs`.
- Eve toplam harcamaya ürünün tam `price`'ı girer.
- **Geri alma**: kumbaradan alınmış ürün "alınacak"a çevrilir veya silinirse, kumbaraya `+jarCover` iade işlemi
  eklenir ve kumbara arşivden çıkar.

### 6.4 Fotoğraflar (yaklaşım A)
- Yükleme: görüntü dosyaları mevcut `downscale()` ile (≤1600 px, JPEG 0.85) data URL'e çevrilir; PDF olduğu gibi
  data URL'e çevrilir ve **2 MB üstü reddedilir** ("PDF çok büyük, fotoğrafını çekin" mesajı).
- Yazma sırası: önce `state.db.ref("files/" + id).set({...})` (doğrudan, kuyruksuz); başarılıysa
  `op("home/fileMeta/" + id, …)` ve `op("home/items/<itemId>/files/" + id, true)`.
- Çevrimdışıysa veya Firebase yoksa (yerel mod): yükleme düğmesi "📶 İnternet gerekli" der, hiçbir şey yazılmaz.
- İzin hatası (`PERMISSION_DENIED`) olursa: "Fotoğraf yüklenemedi: Firebase kurallarına `files` izni eklenmeli"
  mesajı; kullanıcıya kural metni gösterilebilir (bkz. §8, kullanıcı adımı).
- Görüntüleme: dokununca `once("value")` ile `files/<id>` indirilir, tam ekran gösterilir (PDF yeni sekmede).
  Oturum boyunca bellekte önbellek.
- Silme: `files/<id>` doğrudan silinir + `fileMeta` ve item bağlantısı `op(..., null)`.
- **Yedek**: `downloadBackup` sadece `app/` verisini içerir — fotoğraflar yedeğe **girmez**. Yedek ekranına
  "Fiş fotoğrafları yedeğe dahil değildir" notu eklenir.

### 6.5 Yedekten geri yükleme *(benim kararım — CLAUDE.md kural 1 gereği)*
- Yüklenen yedekte `home` yoksa (Yuvamız'dan önceki eski yedek) **mevcut `home` korunur**; yedeğin geri kalanı
  yüklenir. Yedekte `home` varsa onunla değiştirilir.
- Onay penceresi defter/masraf sayısına ek olarak Yuvamız özetini de gösterir: "🏠 Yuvamız: N ürün, M kumbara"
  ve eski yedekse "(yedekte Yuvamız yok, mevcut Yuvamız korunacak)".
- `files/` geri yüklemeden etkilenmez; bağlantısı kalmayan fotoğraflar yerinde kalır (silinmez).
- Bu, mevcut `restoreBackup` / `opRoot` kodunda küçük ve test edilen bir değişikliktir.

## 7. Görsel dil

- Mevcut **nişan** teması esas: gül `#b4547a`, koyu mürdüm `#6e2a49`, altın `#e9bf5c / #a97a1c`, pembe zemin.
  Uygulamada bu renkler mümkün olduğunca mevcut CSS değişkenlerinden (`--teal`, `--teal-dark`, `--gold` …) türetilir
  ki diğer temalarda da uyumlu görünsün. Para renkleri sabittir.
- Yazı tipi: sistem fontu (dış yazı tipi yüklenmez). Büyük rakamlar 800-850 kalınlık, sıkı harf aralığı,
  `font-variant-numeric: tabular-nums`.
- Hareket: kullanıcının eylemine cevap veren animasyonlar (para düşmesi, sallanma, Ödedim kutlaması, sayan rakam).
  Kendiliğinden sürekli dönen animasyon yok (kumbara fizik döngüsü, paralar durunca beklemeye geçer — CPU/pil).
- Kumbara: `kumbara.html`'deki canvas çizim + Verlet fizik kodu esas alınır; kavanoz, kapak, etiket, sprite'lar,
  hedef çizgisi, sallanma, çekme ve kutlama aynen korunur. Uygulamada: fizik döngüsü sadece kumbara ekranı açıkken
  ve hareket varken çalışır; `requestAnimationFrame` yoksa (test ortamı) çizim atlanır.
- Dil: sıcak, emojili Türkçe; kıyas/yarışma dili yok; "Ödedim / Ödendi", "Kumbaraya at / Çek" gibi tutarlı fiiller.

## 8. Kullanıcıya düşebilecek tek adım

Firebase Realtime Database kuralları şu an `app/` için yazılmışsa `files/` dalı reddedilir. Uygulayıcı önce mevcut
davranışı yükleme denemesiyle doğrular; gerekiyorsa kullanıcıya Firebase panelinde eklenecek kuralı
(`"files": { ".read": "auth != null", ".write": "auth != null" }`) adım adım gösterir. Kod bu adım yapılmadan da
bozulmadan çalışır (sadece fotoğraf eklenemez, net mesaj gösterilir).

## 9. Test (CLAUDE.md "Çalışma şekli" + `tests/` genişletilir)

Yeni `tests/yuvamiz.test.js` (mevcut `harness.js` ile):
- Taksit: TV 60.000 / 9 → aylık 6.666,67, kişi başı 3.333,33; çoklu ürünle ay toplamları; ilk/son ay sınırları.
- Ödedim: tek kişi → ay turuncu; ikisi → ödendi; geri alma; kalan toplam borç formülü (§6.1); geçmiş ödenmemiş ay
  kırmızı kalır; ödenmiş aya yeni taksit eklenince kişi-ay "yarım" olur ve ikinci "Ödedim" ile tamamlanır.
- Yedek geri yükleme: `home`'suz eski yedek mevcut Yuvamız'ı silmez; `home`'lu yedek değiştirir; onay metni sayıları içerir.
- Bitiş sırası sıralaması ve "sonrası aylık pay".
- Peşin ürün, alınacak → alındı, alındı → alınacak, ürün düzenleme/silme sonrası hesaplar.
- Kumbara: atma/çekme bakiyesi, çekme bakiyeyi aşamaz, hedef kutlaması tam bir kez, hedefsiz kumbara, arşiv;
  kumbaradan alınan ürün: fiyat = bakiye / fiyat > bakiye (kalan taksitlenir) / bakiye > fiyat (kumbara açık kalır);
  toplam harcamaya tam fiyat girer; geri alınca kumbaraya iade.
- Fotoğraf: yazma `files/` altına gider (`app/` altına **base64 girmez**), meta `app/home/fileMeta`'ya; çevrimdışı ve
  izin hatası mesajları; silme. (Sahte Firebase `harness.js`'te `files/` yolu ve hata simülasyonu ile genişletilir.)
- Eski veri: tüm Yuvamız işlemlerinden sonra `trips/`, `events/`, `bohca/`, `activeTrip` bayt bayt aynı.
- Kurallar: Yuvamız metinlerinde kıyas dili yok; reduced-motion'da animasyon atlanır; render canvas olmadan çökmez.
- Mevcut 20 test geçmeye devam eder.
- Görsel kontrol: örnek veriyle önizleme açılıp 5 temada ekran görüntüsü alınır (en az nisan + gece).

## 10. Uygulayıcıya bırakılanlar

- Kodun `index.html` içindeki yerleşimi ve fonksiyon adları (mevcut stil: `renderXxx`, `openXxx`, `saveXxx`).
- Ay seçici ve taksit seçicinin tam bileşen biçimi (mockup'a sadık kalmak kaydıyla).
- Oda kartı renkleri (her varsayılan odaya sabit, temaya uyumlu degrade).
- Fizik parametrelerinin ince ayarı ve performans (≥ 50 fps hedefi, orta seviye Android).
- Tam ekran fotoğraf görüntüleyici detayları (yakınlaştırma şart değil).
- Boş durum ve hata metinlerinin son hali (ton: sıcak, net, özür dilemeyen).
