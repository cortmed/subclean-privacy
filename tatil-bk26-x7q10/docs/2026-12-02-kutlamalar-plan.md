# Kutlamalar, kumbara planı, fişleri indir: uygulama planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Son taksit bitince dönüşümlü dört büyük kutlama, her ay "Ödedim"de küçük an, kumbara hedef tarihi ve fişleri zip olarak indirme.

**Architecture:** Hepsi `index.html` içindeki son `<script>` bloğuna ve CSS'e eklenir. Mantık (bitiş tespiti, damga, sıra, zip yazıcı, aylık gereken tutar) saf fonksiyonlar olarak test edilir; görsel motor (Web Audio + canvas) tarayıcı yoksa sessizce hiçbir şey yapmaz. Onaylı mockup `docs/mockups/kutlamalar.html` sahnelerin kaynağıdır: kod oradan taşınır, ürün verisiyle doldurulur.

**Tech Stack:** Tek dosya PWA, inline ES5, Firebase RTDB (`op()` yazma yolu), Node `node --test` + `tests/harness.js`.

**Spec:** `docs/2026-12-02-kutlamalar-tasarim.md` (kullanıcı onaylı; kontrol sonrası iki karar eklendi).

## Global Constraints

- Sadece `tatil-bk26-x7q10/` içinde çalış; dışına dokunma.
- `index.html` CRLF satır sonlu: düzenlemeler Edit aracıyla (betikle değiştirirsen `\r\n` kullan).
- ES5: `var`, `function`; ok fonksiyonu, `let`, şablon metni yok (uygulama kodunda).
- Yeni veri alanları yalnız: `home/jars/{id}/due` ("YYYY-MM"), `home/items/{id}/done` ({ts, kind}). Eski alanlar aynen.
- `localStorage.hmCeleSeen` cihaza özel, JSON dizi.
- Dışarıdan yeni kaynak yüklenmez; müzik Web Audio ile üretilir.
- Kutlama türleri sırası: `["sahne","perde","yolculuk","gece"]`.
- `hmCalm()` true ise parçacık/uçuş yok, kısa çan, "Harika" hemen görünür.
- Kişisel veri/sır loglanmaz (CLAUDE.md kural 7). Kıyas dili yok (kural 4).
- Commit: `git -c user.name=cortmed -c user.email=ahmedcaltili@gmail.com commit`, sonda `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Dal: `kutlamalar`. Push yok (kullanıcı onayı gerekir).
- Test komutu: `node --test tests/` (çalışma dizini `tatil-bk26-x7q10/`).

## Review Focus

1. **Bir ay sonradan "yarım"a düşerse** (yeni ürün o aya taksit ekler): damgalı ürün kutlanmış kalmalı, yeniden kutlanmamalı, türü değişmemeli.
2. **Güncelleme sonrası ilk açılış:** zaten bitmiş ürünler için kutlama patlamamalı; sonraki ilk bitiş "sahne" olmalı.
3. **Arka plana atılınca** sonsuz havai fişek zamanlayıcıları ve ses durmalı; "Harika" her şeyi temizlemeli (pil).
4. **Tarayıcı ses/canvas desteklemiyorsa** (eski iOS, test ortamı) hiçbir akış hata atmamalı; veri yazımı etkilenmemeli.
5. **Zip'te Türkçe/yasak karakterli ürün adları ve aynı adlı fişler:** dosya adları geçerli ve benzersiz olmalı, UTF-8 bayrağı açık.

---

### Task 1: Bitiş tespiti, damga ve görülme kaydı

**Files:**
- Modify: `index.html` (Yuvamız hesap katmanı yanına yeni bölüm; `saveItem` korunan alanlar listesi; `render()` sonu)
- Test: `tests/kutlama.test.js` (yeni; `yuvamiz.test.js`'teki `homeApp`/`TV`/`BUZ` yardımcılarını kopyala ya da harness üzerinden aynı şekilde kur)

**Interfaces:**
- Produces:
  - `HM_KINDS = ["sahne","perde","yolculuk","gece"]`
  - `hmIsDone(it) -> bool` — `inst>=2 && hmMonthly(it)>0 && hmItemPaidCount(it)===it.inst`
  - `hmSeen() -> {id:true}` / `hmSeenAdd(id)` — `localStorage.hmCeleSeen`
  - `hmCeleCheck() -> [{ id, kind }]` — damgasız bitmişleri damgalar (`op("home/items/"+id+"/done", {ts, kind})`), bu cihazda görülmemiş damgalıları döndürür ve görüldü işaretler; `hmCeleSeen` yoksa tüm bitmişleri sessizce görüldü yapar, damgalamaz, `[]` döner. Sıra: `(son ay, ts, id)`.
  - `hm.celeQ` kuyruğu; `render()` sonunda `hmCeleCheck()` sonucu kuyruğa eklenir ve `hmCeleNext()` çağrılır (Task 2 tanımlar; Task 1'de boş bir `hmCeleNext` yer tutucusu).
  - `saveItem` `done` alanını korur.

- [ ] **Step 1: Failing testler** (`tests/kutlama.test.js`):
  - `"ilk açılışta zaten bitmiş ürün kutlanmaz ve damgalanmaz"`: TV 2 taksit 2026-11/12, iki ay da iki kişi ödemiş, `local` boş → `hmCeleCheck()` `[]`, `items.h1.done` yok, `ls.get("hmCeleSeen")` h1'i içerir.
  - `"son açık ay ödenince damgalanır, tür sahne, kuyruğa girer"`: `local: {hmCeleSeen: []}`, TV 2 taksit 2026-12/2027-01, 2027-01 önceden iki kişi ödemiş; `hmPay("2026-12","p1")`, `hmPay("2026-12","p2")` → `items.h1.done.kind === "sahne"`, `hm.celeQ[0].id === "h1"` (ya da gösterilen öğe h1).
  - `"son ay erken ödenip arada açık ay varsa bitmiş sayılmaz"`.
  - `"dönüşüm: ikinci biten ürün perde, beşinci yine sahne"`: dört damgalı ürün (`done.kind` dolu) + yeni biten → kind = `HM_KINDS[4 % 4]`.
  - `"diğer telefon: damgalı ama görülmemiş ürün damgadaki türle bir kez gösterilir"`: server'da `done:{kind:"gece"}`, `local hmCeleSeen: []` → döner `[{id, kind:"gece"}]`; ikinci çağrı `[]`; yeni damga yazılmaz.
  - `"ay sonradan yarıma düşse de damgalı ürün yeniden kutlanmaz, türü değişmez"`: damgalı ve görülmüş ürün; o aya yeni ürün ekle → `hmCeleCheck()` `[]`, `done` aynen.
  - `"ödeme geri alınıp tekrar ödenince aynı telefonda tekrar çıkmaz"`.
  - `"peşin ve tamamen kumbaradan alınan ürün kutlanmaz"`.
  - `"ürün düzenlenince done korunur"`: `openItem(h1)` → `saveItem()` → `done` aynı.
  - `"eski veri bayt bayt korunur"`: `yuvamiz.test.js`'teki aynı testin desenini izleyerek tüm akıştan sonra legacy alanlar eşit.
- [ ] **Step 2:** `node --test tests/kutlama.test.js` → FAIL (`hmCeleCheck is not a function` vb.).
- [ ] **Step 3:** Fonksiyonları yaz; `["files","jarId","jarCover"]` listesine `"done"` ekle; `render()` sonunda `try{ var q = hmCeleCheck(); ... }catch(e){}` ile kuyruğa ekle. `hmItems0` normalize ederken `done` alanını kopyalasın (`done: it.done && typeof it.done === "object" ? {...} : null`).
- [ ] **Step 4:** `node --test tests/` → hepsi PASS.
- [ ] **Step 5:** Commit `Kutlama: bitiş tespiti, damga, görülme kaydı`.

### Task 2: Kutlama motoru ve dört sahne

**Files:**
- Modify: `index.html` — CSS (mockup `kutlamalar.html` içindeki `.layer`, `.A/.P/.Y/.G`, `.cur`, `.val`, `.mc`, `.grid`, `.stars`, `.city` kuralları `#hmParty` altına ad alanlanarak, ör. `.hp-` öneki), markup (`<div id="hmParty" class="hmparty" role="dialog" aria-modal="true">` gövde sonunda, boş; sahne her açılışta JS ile kurulur), JS (yeni bölüm "Yuvamız: büyük kutlama").
- Test: `tests/kutlama.test.js`

**Interfaces:**
- Consumes: Task 1 `hm.celeQ`, `hmCeleCheck`, `HM_KINDS`.
- Produces:
  - Ses: `hpAudio() -> t|null` (AudioContext yoksa null; tüm ses yardımcıları `hp.ac` null ise hiçbir şey yapmaz), `hpTone`, `hpNoise`, `hpBrass`, `hpStrings`, `hpPiano` (mockup'taki `tone/noise/brass/strings/piano`).
  - Parçacık: `hpFxStart(canvas)`, `hpAdd(o)`, `hpBurst(x,y,cols,n,sp)`, `hpRocket(...)`, `hpForever(kind)`; canvas `getContext` null ise no-op.
  - `hp = { timers:[], raf:0, ac:null, parts:[], open:false, paused:false }`; `hpLater(ms, fn)` (`hp.timers`'a kaydeder).
  - `hmCeleShow(itemId, kind)` — sahneyi kurar, `#hmParty.open`, sahne fonksiyonunu çağırır.
  - `hmCeleNext()` — `hp.open` değilse kuyruktan sıradakini `hmCeleShow` ile açar.
  - `hmCeleClose()` — "Harika" düğmesi; tüm zamanlayıcılar/rAF/ses kapanır, `#hmParty` kapanır, sonra `hmCeleNext()`.
  - `hpVis()` — `document.addEventListener("visibilitychange", hpVis)`: gizliyse `hp.paused=true`, `hp.ac.suspend()`, `hpForever` zinciri yeni patlama planlamaz; görünürse devam.
  - Sahne içerikleri: başlık `"<ad> artık tamamen bizim!"` (yolculuk: `"<inst> ay boyunca birlikte ödediniz"`), sayaç `fmt(price)`'a kadar, alt yazı `"<inst> taksit bitti"`, görsel `hmRoomOf(room).emoji`. Yolculuk: `hmItemMonths(it)`; `inst<=12` → 3 sütun kart (ay kısa adı + `k. taksit`), `>12` → 6 sütun yazısız hücre; adım = `min(.5, 4.5/inst)` sn.
- [ ] **Step 1: Failing testler:**
  - `"son ay ödenince kutlama açılır: başlık, tutar, Harika"`: Task 1 senaryosu → `#hmParty` `open`; `strip(html("hmParty"))` "Televizyon artık tamamen bizim" içerir; `runTimeouts()` sonrası "60.000" görünür (hpCount son değeri, harness'te rAF yok → sayaç `hmCalm` ya da rAF yokken direkt son değeri yazmalı).
  - `"Harika kuyruktaki sıradaki kutlamayı açar, sonra kapanır"`: aynı ay biten iki ürün → ilk açık; `hmCeleClose()` → ikincinin adı; tekrar → kapalı, `hp.timers` boş.
  - `"yolculuk 9 taksitte 9 kart, 24 taksitte yazısız 24 hücre"`.
  - `"ses ve canvas yokken hiçbir şey hata atmaz"` (harness zaten yok: tüm dört türü `hmCeleShow` ile aç-kapat, `assert.doesNotThrow`).
  - `"arka plana atılınca sonsuz fişek yeni patlama planlamaz"`: `hp.paused=true` iken `hpForever` adımı çağrılınca `hp.timers` artmaz.
  - `"hareket azaltılmışsa Harika hemen görünür, parçacık yok"`: `ctx.matchMedia = () => ({matches:true})` → `.close.on` var, `hp.parts.length === 0`.
- [ ] **Step 2:** `node --test tests/kutlama.test.js` → FAIL.
- [ ] **Step 3:** Mockup'tan taşı: `playA/playP/playY/playG` → `hpSahne(L,it)`, `hpPerde`, `hpYolculuk`, `hpGece`; global adları `hp` önekiyle; sabit "Televizyon/60000/9" yerine ürün verisi; her `later` → `hpLater`; rAF yoksa (`typeof requestAnimationFrame !== "function"`) sayaç son değeri hemen yazar. `#hmParty` z-index `#hmCele` ve sheet'lerin üstünde.
- [ ] **Step 4:** `node --test tests/` → PASS.
- [ ] **Step 5:** Önizleme: `node <scratchpad>/build-preview.js index.html <scratchpad>/preview`, `?reset`; JS ile bir ürünü bitirip dört türü sırayla aç; ekran görüntüsü; konsol hatasız.
- [ ] **Step 6:** Commit `Kutlama: dört büyük sahne, bitmeyen havai fişekler`.

### Task 3: Aylık "Ödedim" anı

**Files:**
- Modify: `index.html` — `hmPay`, CSS (`.mo.gold`, `.mo.pop`, uçan para `.hpcoin`).
- Test: `tests/kutlama.test.js`

**Interfaces:**
- Consumes: Task 2 ses/parçacık yardımcıları (canvas için `#hmParty` dışında tek kullanımlık sabit canvas: `hpMiniFx()` ekran üstü `pointer-events:none` canvas, 2 sn sonra kaldırılır).
- Produces: `hmPayFx(m, p, both)`.
- [ ] **Step 1: Failing testler:**
  - `"biri ödeyince tam ekran konfeti yok, düğme yeri efekti ve toast var"`: `ctx.confetti` casus → çağrılmaz; toast metni mevcut ("payını ödedi").
  - `"ikisi de ödeyince ay şeridinde ay altın olur, Ay tamam kartı açılır"`: `html("hmStrip")` seçili ayda `gold`; `#hmCele` `open`.
  - `"o ay ürün bitiyorsa Ay tamam kartı yerine büyük kutlama açılır"`: `#hmCele` kapalı, `#hmParty` açık.
- [ ] **Step 2:** FAIL. **Step 3:** `hmPay` içinde `confetti(true)` çağrılarını `hmPayFx` ile değiştir; "ay tamam" dalında `hmCeleCheck` sonucunda bu ay biten varsa `#hmCele` açma (render sonu kuyruğu zaten açar). Ses: biri → `hpPiano(84)`,`hpPiano(88)`; ikisi → 72-76-79-84 arpej. **Step 4:** `node --test tests/` PASS. **Step 5:** Commit `Kutlama: aylık Ödedim anı`.

### Task 4: Kumbara hedef tarihi

**Files:**
- Modify: `index.html` — `#sheet-jar` (Hedef'in altına `<label>Hedef tarihi</label><select id="jDue"></select>`), `openJarNew`, `saveJar`, `hmJars` (`due` normalize: `hmOkMonth` ise), `renderJar0` (`#kbSub`).
- Test: `tests/kutlama.test.js`

**Interfaces:**
- Produces: `hmJarPlan(j) -> null | { due, months, perMonth, perPerson, late }`.
- [ ] **Step 1: Failing testler:**
  - `"hedef tarihi kaydedilir ve geri gelir"`: `openJarNew()`, `jName`, `jGoal "22.000"`, `jDue "2027-05"`, `saveJar()` → `jars[id].due === "2027-05"`; `openJarNew(id)` → `el("jDue").value === "2027-05"`.
  - `"aylık gereken: 14.500 var, hedef 22.000, Mayıs 2027 → 6 ay, ayda 1.250, kişi başı 625"` (NOW Aralık 2026): `hmJarPlan` ve `strip(html("kbSub"))` "ayda 1.250" ve "kişi başı 625" içerir.
  - `"tarih geçtiyse 'Hedef tarihi geçti', hedefe ulaştıysa satır yok, hedefsizse seçici gizli"`.
  - `"eksi bakiye uyarısı öncelikli"`.
  - `"due olmayan eski kumbaralar aynen çalışır"` (mevcut kumbara testleri zaten yeşil kalmalı).
- [ ] **Step 2:** FAIL. **Step 3:** `jDue` seçenekleri: `""` "Tarih yok" + `hmAddM(cur,k)` k=0..60 (+ kayıtlı `due` aralık dışıysa o da); `jGoal` boşsa `jDue` satırı gizli (`oninput` ile). `months = hmMonthsBetween(cur, due) + 1` (≥1). Metin: `"<Ay Yıl>'a kadar ayda <hmN(per)> ₺ (kişi başı <hmN(per/2)> ₺)"`. **Step 4:** PASS. **Step 5:** Commit `Kumbara: hedef tarihi ve aylık plan`.

### Task 5: Fişleri indir (zip)

**Files:**
- Modify: `index.html` — yedek notunun yanına `<button class="ghost" onclick="hmDownloadFiles()">🧾 Fişleri indir</button>`, JS bölümü "Yuvamız: fişleri indir".
- Test: `tests/kutlama.test.js`

**Interfaces:**
- Produces:
  - `hmCrc32(u8) -> number`, `hmZip(entries:[{name, data:Uint8Array, ts}]) -> Uint8Array` (STORE, genel bayrak 0x0800 UTF-8, DOS saat/tarih `ts`'den).
  - `hmZipName(itemName, fileName, used) -> string` — `[\\/:*?"<>|\x00-\x1f]` → `_`, uzunluk ≤ 120, çakışmada `" (2)"` uzantıdan önce.
  - `hmDownloadFiles() -> Promise`.
- [ ] **Step 1: Failing testler:**
  - `"zip yapısı geçerli: yerel başlık, merkezi dizin, CRC"`: iki giriş → çıktıda imzalar `0x04034b50`, `0x02014b50`, `0x06054b50`; CRC `require("zlib").crc32(data)` ile eşit; isimler UTF-8 ("Çay bardağı - fiş.jpg").
  - `"dosya adları temizlenir ve tekilleşir"`: `hmZipName("TV/Ses", "fis.jpg", used)` → `"TV_Ses - fis.jpg"`; aynısı tekrar → `"TV_Ses - fis (2).jpg"`.
  - `"internet yoksa ve fiş yoksa anlaşılır mesaj"`.
  - `"tüm fişler indirilir; bulunamayan atlanır ve sayılır"`: iki meta, biri `files/`'ta yok → indirilen Blob parçası zip, sonuç toast `"1 fiş indirildi, 1 bulunamadı"`. Test `ctx.Blob`'u parçaları saklayan sahteyle değiştirir; `a.download` `yuvamiz-fisler-2026-12-15.zip`.
- [ ] **Step 2:** FAIL. **Step 3:** Yaz; base64 → `Uint8Array` için `atob`; dosyaları sırayla `state.db.ref("files/"+fid).once("value")`; ilerleme `showToast("🧾 i/n indiriliyor…")`. **Step 4:** PASS. **Step 5:** Commit `Yuvamız: fişleri zip olarak indir`.

### Task 6: Son kontrol

- [ ] Tüm suite: `node --test tests/` PASS; mutasyon: `hmIsDone`'da `===` → `>=` değil son-ay kontrolüne çevir, `done` korumasını kaldır, `hpForever`'da `paused` kontrolünü kaldır → her biri bir testi düşürmeli (EXPENSES_HTML ile geçici kopya).
- [ ] Önizlemede 5 tema × (büyük kutlama, aylık an, kumbara planı) ekran görüntüsü; konsol temiz.
- [ ] CLAUDE.md "Özellik haritası"na kısa satır: kutlamalar, kumbara hedef tarihi, fişleri indir; veri modeline `jars/{id}/due`, `items/{id}/done`.
