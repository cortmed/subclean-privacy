# 🏠 Yuvamız — uygulama planı

> **Uygulayıcı için:** superpowers:executing-plans (veya subagent-driven-development) ile görev görev uygula.
> Adımlar `- [ ]` kutularıyla takip edilir.

**Amaç:** `index.html`'e tam ekran "🏠 Yuvamız" görünümü ekle: oda oda ürünler, aylık taksit takvimi + kişi başı
"Ödedim", bitiş sırası, fizik animasyonlu kumbaralar, fiş/fatura fotoğrafları.

**Mimari:** Her şey tek dosyada (`index.html`, son `<script>` bloğu + `<style>`). Veri `app/home/` altında, tüm
yazmalar `op()` ile; sadece fotoğraf baytları `files/` dalına doğrudan yazılır. Hesaplar saf fonksiyonlar
(`hm*` öneki), çizim `renderHome()`; `render()` Yuvamız açıksa `renderHome()`'u da çağırır. Kumbara fiziği
`docs/mockups/kumbara.html`'den `kb*` önekiyle taşınır.

**Teknoloji:** Vanilla JS (ES5 stili, mevcut kodla aynı: `var`, `function`), CSS değişkenleri, canvas 2D,
Firebase RTDB compat. Testler: `node --test tests/` (Node, `tests/harness.js`).

**Spec:** [`docs/2026-12-02-yuvamiz-tasarim.md`](2026-12-02-yuvamiz-tasarim.md) + mockup'lar `docs/mockups/`.
Proje kuralları: [`CLAUDE.md`](../CLAUDE.md).

## Genel kısıtlar

- Sadece `tatil-bk26-x7q10/` içinde çalış. Dış kütüphane/yazı tipi ekleme (sadece Firebase + Tesseract).
- `trips/`, `events/`, `bohca/`, `activeTrip` hiçbir Yuvamız işleminde değişmez (bayt bayt).
- `p1 = Ahmed`, `p2 = Buket`; gösterim sırası her yerde **önce Buket, sonra Ahmed**.
- Kıyas dili yasak (CLAUDE.md kural 4). Renkler: turuncu = bekleyen, yeşil = kapandı, kırmızı = gecikmiş.
- Tüm renkler CSS değişkeni (para sprite renkleri hariç); 5 tema okunaklı.
- `prefers-reduced-motion: reduce` → düşme/sallanma/konfeti yok, sonuç anında.
- `requestAnimationFrame` veya `getContext` yoksa (test ortamı) çizim atlanır, mantık çalışır.
- "Bu ay" = `hmMonth(Date.now())` (cihaz yerel saati). İlk taksit ayı ≥ bu ay.
- Esnek boyut bütçesi: eklenti ~70-90 KB; `index.html` toplamı hedef ≤ 255 KB.
- Her görevden sonra **tüm** testler: `node --test tests/` → hepsi PASS (mevcut 20 dahil).
- Commit'ler yerel; **push sadece kullanıcı onayıyla**. Commit kimliği: `-c user.name=cortmed -c user.email=<repo geçmişindeki>`.

## İnceleme odağı

1. **Kumbara ekranı açıkken veri gelirse** (diğer telefon yazdı): `render()` kavanozu yeniden kurmamalı; paralar
   sıfırlanıp tekrar düşmemeli → Görev 6 testi `kb.bodies` sayısının ilgisiz `op` sonrası değişmediğini doğrular.
2. **Bozuk/eksik kayıt** (fiyat metin, `inst` 0/eksik, `firstMonth` yok, `jarTx.amt` NaN): ekranda "NaN"/"undefined"
   görünmemeli, kayıt atlanmalı → Görev 1 ve 3 testleri.
3. **Türkçe tutar yazımı** "60.000", "6.666,67", "60000": hepsi doğru sayı olmalı (mevcut `parseAmountStr("60.000")`
   = 60 döner!) → Görev 1'de `hmAmt` + testi.
4. **İki telefon aynı ay aynı anda Ödedim'e basar**: her kişi kendi yoluna yazar, biri diğerini ezmez → Görev 4
   testi yazma yolunun `home/pays/<ay>/<p>` olduğunu doğrular.
5. **Bakiyeden fazla çekme, 0/negatif tutar, ödenmiş ayların ürünü silinince eksi borç** → Görev 1 (borç ≥ 0) ve
   Görev 5 (çekme reddi) testleri.

---

### Görev 1: Saf hesap katmanı

**Dosyalar:**
- Değiştir: `index.html` — `rid()` tanımının hemen altına (`/* ---------------- Yuvamız: hesap ---------------- */`).
- Test: `tests/yuvamiz.test.js` (yeni)

**Arayüzler — üretir** (hepsi global, sonraki görevler kullanır):
- `HM_ROOMS`: dizi `{id, emoji, name, grad}` — `salon 🛋️ Salon`, `mutfak 🍳 Mutfak`, `yatak 🛏️ Yatak odası`,
  `banyo 🛁 Banyo`, `antre 🚪 Antre`, `diger 📦 Diğer`.
- `hmAmt(str) -> number` — Türkçe tutar: "60.000"→60000, "6.666,67"→6666.67, "1.250,5"→1250.5, "60000"→60000,
  "12,5"→12.5, ""/"abc"→0. Kural: virgül varsa ondalık ayırıcı; virgül yoksa ve noktalar 3'lü grup ayırıyorsa binlik.
- `hmMonth(ts) -> "YYYY-MM"`; `hmAddM(m, n) -> "YYYY-MM"`; `hmMonthName(m) -> "Aralık 2026"`.
- `hmData() -> object` (`state.data.home || {}`; değiştirmez).
- `hmRooms() -> [{id, emoji, name, grad, custom?}]` (varsayılan + `home/rooms`, `order`'a göre).
- `hmItems() -> [{id, name, room, status, price, inst, firstMonth, jarId, jarCover, note, ts, boughtTs, files:[fid]}]`
  — kopya; `name` boş veya `price` sayı değil/≤0 olanları atlar; `inst` geçersizse 1; bilinmeyen oda → `"diger"`;
  `bought` olup `firstMonth` yoksa `hmMonth(boughtTs||ts)`.
- `hmMonthly(item) -> number` = `max(0, price − jarCover) / inst` (todo → 0).
- `hmItemMonths(item) -> ["YYYY-MM", …]` (bought ve taksitli tutar > 0 ise).
- `hmDue(m) -> number` ay toplamı; `hmShare(m) = hmDue(m)/2`.
- `hmPaid(m, p) -> number` (`home/pays/m/p/amt`, geçersizse 0).
- `hmPState(m, p) -> "paid" | "half" | "none"` (eşik `share − 0.01`; share 0 ise "paid").
- `hmMState(m) -> "paid" | "half" | "late" | "now" | "future"` (spec §6.1 renkleri).
- `hmMonths() -> ["YYYY-MM", …]` sıralı: tüm taksit aylarının birleşimi.
- `hmTotals() -> {spent, todo, remaining, paidPct, lastMonth}` — spent = Σ bought price; todo = Σ todo price;
  remaining = Σ due − Σ min(paid, share) (≥ 0); paidPct = 1 − remaining/Σdue (Σdue 0 ise 1).
- `hmItemPaidCount(item) -> number` (ikisinin de "paid" olduğu ay sayısı).
- `hmFinish() -> [{item, end, left, leftAmt, pct}]` — `inst > 1` ve `hmMState(end) !== "paid"`; `end` artan, eşitse
  `price` azalan. `hmAfterShare() -> {from, to} | null` (ilk bitenin `end`'inden sonraki ayın payı).

- [ ] **Adım 1: Başarısız testleri yaz** — `tests/yuvamiz.test.js`, `NOW = ts("2026-12-15T12:00:00+03:00")`,
  yardımcı `homeApp(home)` = `fresh({ server: Object.assign(clone(LEGACY_MIN), { home }) })` (LEGACY_MIN: tek
  defterli küçük eski veri; dosyanın başında tanımla).

```js
const TV  = { name:"Televizyon", room:"salon",  status:"bought", price:60000, inst:9, firstMonth:"2026-12", ts:1 };
const BUZ = { name:"Buzdolabı",  room:"mutfak", status:"bought", price:30000, inst:6, firstMonth:"2026-12", ts:2 };
test("hmAmt Türkçe tutarları okur", …  // "60.000"→60000, "6.666,67"→6666.67, "60000"→60000, "12,5"→12.5, "x"→0
test("taksit: TV 60.000/9 → aylık 6.666,67, kişi başı 3.333,33, son ay Ağustos 2027", …
  // near(hmMonthly)==6666.67; near(hmShare("2026-12"))==3333.33; hmItemMonths(tv).at(-1)=="2027-08"; hmDue("2027-09")==0
test("çoklu ürün ay toplamı ve Σ kişi payı × 2 = Σ taksit", …
  // TV+BUZ: hmDue("2026-12")≈11666.67; hmDue("2027-06")≈6666.67; Σ_m hmShare(m)*2 ≈ 90000
test("peşin ürün kendi ayında bir kez; alınacaklar hesaba girmez", …
  // {inst:1, price:4000, firstMonth:"2026-12"} → hmDue("2026-12") += 4000, "2027-01" += 0; todo price → totals.todo
test("kalan borç ve eksi olmaz", …
  // pays 2026-12 p1,p2 = 5833.33 → remaining ≈ 90000-11666.67; sonra BUZ silinmiş veriyle → remaining ≥ 0, ay "paid"
test("ay durumları: paid / half / late / now / future", …
  // sadece p2 ödedi → "half"; NOW 2027-01-15'e alınıp 2026-12 ödenmemiş → "late"; 2027-02 → "future"
test("bitiş sırası ve sonrası aylık pay", …
  // hmFinish()[0].item.name=="Buzdolabı", end "2027-05"; hmAfterShare() → {from≈5833.33, to≈3333.33}
test("bozuk kayıtlar atlanır, NaN üretmez", …
  // {name:"", price:5}, {name:"x", price:"abc"}, {name:"y", price:100, inst:0, status:"bought"} (inst→1),
  // pays/2026-12/p1 = {amt:"z"} → hmPaid 0; hmTotals() alanlarının hepsi Number.isFinite
```

- [ ] **Adım 2: Çalıştır, başarısız olduğunu gör** — `node --test tests/yuvamiz.test.js` → FAIL ("hmAmt is not a function").
- [ ] **Adım 3: Fonksiyonları yaz** (yukarıdaki imzalar; okuyucular `state.data`'yı değiştirmez).
- [ ] **Adım 4: Tüm testler** — `node --test tests/` → hepsi PASS.
- [ ] **Adım 5: Commit** — `git add index.html tests/yuvamiz.test.js && git commit -m "Yuvamız: taksit hesap katmanı + testler"`

---

### Görev 2: Yuvamız katmanı ve ana ekran

**Dosyalar:** `index.html` (header'a buton; `.rw`'nin yanına `<div class="hm" id="hm">`; CSS `.hm*`;
JS `/* Yuvamız: ekran */`), `tests/yuvamiz.test.js`.

**Arayüzler:**
- Tüketir: Görev 1'in tamamı.
- Üretir: `hm` global durum `{open:false, room:"all", month:null, jar:null}`; `openHome()`, `closeHome()`,
  `renderHome()`; `render()` sonuna `if(hm.open) renderHome();`. Sabit kimlikler: `hmTotal`, `hmStrip`, `hmPeople`,
  `hmFinish`, `hmJars`, `hmRoomsRow`, `hmList`, `hmFab`.
- Başlık: 🎁'den önce `<button class="iconbtn" onclick="openHome()" aria-label="Yuvamız">🏠</button>`.

Görünüm `docs/mockups/yuvamiz-ana-ekran.html` sol telefona sadık; sıra spec §5.2 (1-7). Varsayılan seçili ay:
ödenmemiş/yarım en eski ay, yoksa bu ay. Kişi kutuları Buket solda. Oda kartı degradeleri `HM_ROOMS[i].grad`
(tema değişkeni + sabit ton karışımı). Boş durum: "İlk ürününüzü ekleyin 🏠".

- [ ] **Adım 1: Başarısız testler**

```js
test("🏠 Yuvamız açılır, toplam kartı ve kişi kutuları doğru", …
  // openHome(); el("hm").classList.contains("open"); strip(html("hmTotal")) içerir tl(90000);
  // strip(html("hmPeople")) "Buket" indexOf < "Ahmed" indexOf ve iki kez tl(5833.33)
test("ay şeridi durum sınıfları ve seçili ay", …  // pays sadece p2 → hmStrip'te 2026-12 "half" sınıfı
test("bitiş sırası kartı sıralı ve 'Hepsi bitiyor · Ağustos 2027'", …
test("oda süzgeci listeyi süzer, alınacak fiyatı ~ önekli", …
test("boş durum daveti; kıyas dili yok; NaN/undefined yok", …
  // tüm hm innerHTML'inde /NaN|undefined|vs\.?\b|daha çok|fazla ödemiş/ yok
```

- [ ] **Adım 2:** `node --test tests/yuvamiz.test.js` → FAIL.
- [ ] **Adım 3:** Markup + CSS + `openHome/closeHome/renderHome` yaz; ay sütununa dokunma `hmPick(m)`.
- [ ] **Adım 4:** `node --test tests/` → PASS.
- [ ] **Adım 5:** Commit "Yuvamız: ana ekran".

---

### Görev 3: Ürün ekle / düzenle / sil / tik

**Dosyalar:** `index.html` (yeni `<div class="sheet" id="sheet-item">`; JS), `tests/yuvamiz.test.js`.

**Arayüzler:**
- Üretir: `openItem(id | null, opts?)` (`opts.bought` → "Aldık" modunda aç; `opts.jar` → Görev 5), `saveItem()`,
  `delItem()`, `toggleItem(id)`, `itemCalc()` (canlı hesap kutusu `#iCalc`). Form alanları: `iStatus`
  (seg: todo/bought), `iName`, `iRoom` (çipler + "＋" → `prompt` ile özel oda, `op("home/rooms/"+rid("r"), …)`),
  `iPrice` (metin, `hmAmt` ile okunur), `iInst` (1-36 seçici), `iMonth` (`<select>`: bu ay … +12 ay; ilk değer bu ay),
  `iNote`, `iFiles` (Görev 7).
- Yazma: `op("home/items/" + id, {...})` tek seferde (düzenlemede `ts`, `files`, `jarId/jarCover` korunur;
  bought'a geçişte `boughtTs = Date.now()`).
- bought → todo: `inst/firstMonth` saklanır (hesaplara girmez çünkü status todo). Silme: `confirm` sonra `op(…, null)`.

- [ ] **Adım 1: Başarısız testler**

```js
test("ürün ekleme formu: '60.000' + 9 taksit → doğru kayıt ve canlı hesap", …
  // openItem(null); iStatus bought; iName TV; iPrice "60.000"; iInst 9; iMonth "2026-12"; itemCalc();
  // strip(html("iCalc")) içerir "6.666,67" ve "3.333,33" ve "Ağustos 2027"; saveItem();
  // kayıt {price:60000, inst:9, firstMonth:"2026-12", status:"bought"}; fb.server.app.home.items'a ulaştı
test("ay seçici geçmiş ay sunmaz", …  // iMonth seçeneklerinin ilki "2026-12"
test("alınacak tik → Aldık modunda açılır, tahmini fiyat dolu", …
test("düzenleme ts'i korur; bought→todo hesaplardan çıkar; silme onay ister", …
test("geçersiz ad/fiyat kaydedilmez (alert)", …
```

- [ ] **Adım 2:** FAIL. **Adım 3:** Uygula (mockup `yuvamiz-ekle-kutlama.html` orta telefon). **Adım 4:** `node --test tests/` PASS.
- [ ] **Adım 5:** Commit "Yuvamız: ürün ekleme/düzenleme".

---

### Görev 4: Ödedim, yarım ay, geri alma, kutlama

**Dosyalar:** `index.html` (`<div class="cele hmcele" id="hmCele">` tam ekran ay kutlaması; JS), `tests/yuvamiz.test.js`.

**Arayüzler:**
- Tüketir: `hmShare`, `hmPState`, `hmTotals`, mevcut `confetti(hearts)`, `showToast`, `NAMES_TXT`.
- Üretir: `hmPay(m, p)`, `hmUnpay(m, p)`.
- `hmPay`: `op("home/pays/"+m+"/"+p, {ts: Date.now(), amt: hmShare(m)})` (yarımda da aynı: güncel paya yükseltir).
  Ardından diğer kişi "paid" değilse → `confetti(true)` + toast `"👰 Buket kendi payını ödedi 💕 sıra Ahmed'de"`
  (Ahmed için `"🤵 Ahmed kendi payını ödedi 💕 sıra Buket'te"`); ikisi de paid → `#hmCele` açılır:
  `"<Ay> tamam! 🎉"`, kalan toplam borç, iki ✓, `confetti(true)`. Reduced motion: konfeti yok, metin aynı.
- `hmUnpay`: `confirm("<Ay> için <Kişi> ödemesi geri alınsın mı?")` → `op(…, null)`.

- [ ] **Adım 1: Başarısız testler**

```js
test("tek kişi öder → ay half, toast; ikisi öder → ay paid ve tam ekran kutlama", …
  // hmPay("2026-12","p2"): fb.writes son yolu "app/home/pays/2026-12/p2"; amt≈5833.33; hmMState "half"
  // hmPay(…,"p1") → el("hmCele").classList open; strip(text) içerir "Aralık 2026 tamam"
test("ödenmiş aya yeni taksit eklenince yarım, ikinci Ödedim tamamlar", …
  // sadece TV ile ikisi öder (3333.33), sonra BUZ eklenir → hmPState p1 "half", kutuda "2.500" kaldı;
  // hmPay p1 → amt≈5833.33, "paid"
test("geri alma onaylı; reddedilirse değişmez", …
test("geçmiş ödenmemiş ay late kalır ve seçili ay olur", …
```

- [ ] **Adım 2:** FAIL. **Adım 3:** Uygula. **Adım 4:** `node --test tests/` PASS. **Adım 5:** Commit "Yuvamız: Ödedim ve kutlama".

---

### Görev 5: Kumbara verisi ve akışları (görselsiz)

**Dosyalar:** `index.html` (`<div class="hm kb" id="kb">` katmanı iskeleti + `sheet-jar`; JS), `tests/yuvamiz.test.js`.

**Arayüzler:**
- Üretir: `hmJars(incArchived?) -> [{id, name, emoji, goal, itemId, ts, archived, doneTs, bal, month}]`,
  `hmJarTx(id) -> [{id, who, amt, note, ts}]` (yeni→eski, `amt` sayı değilse atla), `hmJarBal(id)`;
  `openJar(id)`, `closeJar()`, `renderJar()`; `openJarNew(id?)` (id verilirse düzenleme), `saveJar()` (alanlar `jName`, `jEmoji`, `jGoal`
  (boş=0, `hmAmt`), `jItem` (todo ürün seçimi)); `jarPut(who, amt)`, `jarTake(amt)`, `jarArchive()`, `jarBuy()`.
- `jarPut`: `amt > 0` değilse alert; `op("home/jarTx/"+id+"/"+rid("x"), {who, amt, ts})`; önce < goal ≤ sonra →
  `#kbCele` açılır (bir kez; aynı geçiş tekrar olmaz).
- `jarTake(amt)`: `0 < amt ≤ bal` değilse alert `"Kumbarada o kadar yok 🙂"`; who = seçili kişi; `amt` negatif yazılır.
- `jarBuy()` (`#kbCele` "Aldık, listeye ekle"): `openItem(itemId || null, {bought:true, jar:id})`; bağlı ürün yoksa
  ad = kumbara adı, fiyat = bakiye. `saveItem` jar bağlamında: `cover = min(bal, price)` → item `jarId, jarCover`;
  jarTx `{amt:-cover, note:"🛍️ <ürün> alındı"}`; `bal − cover == 0` → `op("home/jars/"+id+"/archived", true)` + `doneTs`.
- Geri alma (Görev 3'teki `toggleItem` bought→todo ve `delItem`): `item.jarId` varsa jarTx `+jarCover`
  (`note:"↩️ iade"`), `archived/doneTs` null, item'dan `jarId/jarCover` kaldırılır.

- [ ] **Adım 1: Başarısız testler**

```js
test("at/çek bakiyesi; çekme bakiyeyi aşamaz; 0/negatif reddedilir", …
test("hedef kutlaması geçişte tam bir kez", …   // goal 22000: 20000 + 2000 → open; kapat; +500 → kapalı kalır
test("hedefsiz kumbara: goal 0, 'Hedef yok' metni, 'Bu ay +X'", …
test("kumbaradan alma: fiyat = bakiye → kumbara arşiv, taksit yok, toplam harcamaya tam fiyat", …
test("fiyat > bakiye → kalan taksitlenir (30000, bal 22000, inst 2 → aylık 4000)", …
test("bakiye > fiyat → sadece fiyat çekilir, kumbara açık", …
test("kumbaradan alınan ürün alınacağa çevrilince kumbaraya iade ve arşivden çıkar", …
test("arşiv: raftan kalkar, geçmiş durur", …
```

- [ ] **Adım 2:** FAIL. **Adım 3:** Uygula (DOM metinleri; kavanoz alanı şimdilik boş `<canvas id="kbCv">`).
- [ ] **Adım 4:** `node --test tests/` PASS. **Adım 5:** Commit "Yuvamız: kumbara verisi".

---

### Görev 6: Kumbara görseli (fizik) + mini kavanozlar

**Dosyalar:** `index.html` (CSS sahne/raf/kapak/etiket; JS `/* Yuvamız: kumbara fiziği */`), `tests/yuvamiz.test.js`.

**Arayüzler:**
- Tüketir: `kumbara.html` fonksiyonları — `hwAt, jarPath, yForArea, sprite, coinSprite, noteSprite, Body, step,
  draw, drawLid, drawTag, unitFor, goalY, mixFor, fill, spawn, take, countTo, plus, celebrate, confetti` →
  **hepsi `kb` önekiyle** yeniden adlandırılır (`kbStep`, `kbDraw`, …); mockup'taki `celebrate/confetti` yerine
  uygulamanınki (`confetti(true)`) kullanılır; global `step/draw` isimleri **kullanılmaz** (çakışma).
- Üretir: `kb = {cv, ctx, bodies:[], unit, running:false, jarId}`; `kbSync(bal, goal, animate)` — hedef birim
  sayısına göre `kb.bodies`'e ekler/çıkarır (sıfırlamaz); `kbStart()` rAF döngüsü sadece `#kb` açık ve hareket varken
  (`maxV > 0.05` iken), sonra durur; `kbShake()`; `hmMiniJar(jar) -> html` (raf ve ana ekran şeridi için SVG/CSS
  mini kavanoz: dolu oranı, madeni para noktaları; canvas değil).
- `unit`: hedefli `goal/92`, hedefsiz `max(250, bal/150)` (spec §6.2). `ctx` null veya rAF yoksa: `kb.bodies`
  mantıksal olarak güncellenir, çizim atlanır.

- [ ] **Adım 1: Başarısız testler**

```js
test("kumbara canvas/rAF olmadan çökmez; bodies sayısı bakiyeyle orantılı", …
test("ilgisiz op sonrası kumbara yeniden kurulmaz (bodies aynı nesne ve sayı)", …   // İnceleme odağı 1
test("hedefsiz büyük bakiye kavanozu taşırmaz (birim ≥ bal/150)", …
test("reduced motion: spawn animasyonsuz yerleşir", …   // matchMedia → matches:true sandbox override
```

- [ ] **Adım 2:** FAIL. **Adım 3:** Taşı ve bağla (kavanoz sahnesi `kumbara.html` ile birebir).
- [ ] **Adım 4:** `node --test tests/` PASS.
- [ ] **Adım 5: Görsel kontrol** — önizleme sunucusunda örnek veri (localStorage `cache`'e home verisi) ile Yuvamız +
  kumbara; ekran görüntüsü; para at/çek/salla/hedef kutlaması elle denenir. Takılma varsa parametre ayarı.
- [ ] **Adım 6:** Commit "Yuvamız: kumbara animasyonu".

---

### Görev 7: Fiş / fatura fotoğrafları

**Dosyalar:** `tests/harness.js` (sahte Firebase'e `files/` desteği), `index.html` (sheet-item ek alanı, tam ekran
görüntüleyici `#hmView`, JS), `tests/yuvamiz.test.js`.

**Arayüzler:**
- Harness: `ref(p).set(v)` `files/…` için `fb.server.files`'a yazar (`app` dinleyicisini tetiklemez);
  `ref(p).once("value")` → `Promise<{val()}>`; `ref(p).remove()`; seçenek `loadApp({ filesError: "PERMISSION_DENIED" })`
  → `files/` yazımı `{code:"PERMISSION_DENIED"}` ile reddedilir. `FileReader.readAsDataURL(f)` → `result = f.dataUrl`.
- Üretir: `hmAddFiles(input)` (sayfadaki `<input type=file id="iFile" accept="image/*,application/pdf" capture multiple>`),
  `hmUpload(itemId, file) -> Promise`, `hmViewFile(fid)`, `hmDelFile(itemId, fid)`.
- Akış: `!state.db || !state.connected` → toast `"📶 İnternet gerekli"`, hiçbir şey yazılmaz. Görüntü → `downscale()`;
  PDF → `readAsDataURL`, `size > 2*1024*1024` → alert `"PDF çok büyük, fotoğrafını çekin 📷"`. Önce
  `state.db.ref("files/"+fid).set({data, type, name, size, ts})`; başarıda `op("home/fileMeta/"+fid, {item, name, type, size, ts})`
  ve `op("home/items/"+itemId+"/files/"+fid, true)`. `PERMISSION_DENIED` → alert
  `"Fotoğraf yüklenemedi: Firebase kurallarına files izni eklenmeli"`.
- Yeni (kaydedilmemiş) ürün: seçilen dosyalar `hm.pending` dizisinde tutulur, `saveItem` sonrası yüklenir.
- Görüntüleme: `once("value")`, oturum önbelleği `hm.fileCache`; PDF → yeni sekme.
- Yedek ekranına (`sheet-settings`, yedek düğmesinin altı) not: "Fiş fotoğrafları yedeğe dahil değildir."

- [ ] **Adım 1: Başarısız testler** (`ctx.downscale` test içinde sahte Promise ile değiştirilir)

```js
test("fotoğraf files/ altına gider, app/ altına base64 girmez, meta ve bağlantı yazılır", …
  // JSON.stringify(fb.server.app) "base64" içermez; fb.server.files[fid].data başlar "data:image/jpeg"
test("çevrimdışı: 'İnternet gerekli', hiçbir yazma yok", …
test("izin hatası mesajı; meta yazılmaz", …
test("2 MB üstü PDF reddedilir", …
test("silme: files/ ve meta ve bağlantı kalkar", …
test("yeni ürünün bekleyen dosyaları kayıttan sonra yüklenir", …
```

- [ ] **Adım 2:** FAIL. **Adım 3:** Uygula. **Adım 4:** `node --test tests/` PASS (mevcut 20 dahil — harness değişti).
- [ ] **Adım 5: Gerçek Firebase'de doğrulama** — canlı veriye dokunmadan: yerel önizlemede yükleme denemesi yapılmaz;
  bunun yerine yayın sonrası kullanıcıyla tek test fotoğrafı. İzin reddi çıkarsa spec §8 kuralı kullanıcıya gösterilir.
- [ ] **Adım 6:** Commit "Yuvamız: fiş/fatura fotoğrafları".

---

### Görev 8: Yedekten geri yükleme Yuvamız'ı korur

**Dosyalar:** `index.html:1206-1270` (`restoreBackup`), `tests/yuvamiz.test.js`.

**Arayüzler:** `restoreBackup` içinde, onaylardan önce: `keepHome = !d.home && state.data.home`; ilk `confirm`
metnine `"\n🏠 Yuvamız: N ürün, M kumbara"` (yedekteki; eski yedekse mevcut sayılar +
`" (yedekte Yuvamız yok, mevcut Yuvamız korunacak)"`). `opRoot` öncesi `if(keepHome) d.home = JSON.parse(JSON.stringify(state.data.home))`.

- [ ] **Adım 1: Başarısız testler**

```js
test("home'suz eski yedek mevcut Yuvamız'ı silmez; onay metni sayıları içerir", …
test("home'lu yedek Yuvamız'ı değiştirir", …
```

- [ ] **Adım 2:** FAIL. **Adım 3:** Uygula (sadece bu iki küçük ekleme). **Adım 4:** `node --test tests/` PASS
  (mevcut yedek testi dahil). **Adım 5:** Commit "Yuvamız: geri yükleme Yuvamız'ı korur".

---

### Görev 9: Son doğrulama

- [ ] **Adım 1: Eski veri testi** — `tests/yuvamiz.test.js`'e: LEGACY verisiyle tüm Yuvamız akışları (ürün ekle/düzenle/sil,
  Ödedim/geri al, kumbara at/çek/al/iade, fotoğraf, geri yükleme) sonrası `fb.server.app` içinde `trips`, `events`,
  `bohca`, `activeTrip` `deepEqual(clone(önce))`.
- [ ] **Adım 2:** `node --test tests/` → hepsi PASS; çıktıyı not et.
- [ ] **Adım 3: Mutasyon kontrolü** — `EXPENSES_HTML` ile 3 bilinçli bozma (ör. `min(paid, share)` → `paid`; `jarCover`
  çıkarma; `keepHome` kaldırma) → her biri en az bir testi düşürmeli.
- [ ] **Adım 4: Boyut** — `wc -c index.html` ≤ ~255 KB.
- [ ] **Adım 5: Görsel kontrol** — önizlemede örnek veriyle 5 temada (en az nisan + gece) ana ekran, ürün sayfası,
  Ödedim kutlaması, kumbara; telefon boyutu (375×812). Ekran görüntüleri kullanıcıya.
- [ ] **Adım 6:** Commit; kullanıcıya özet + **push için onay iste**.
