// 🎉 Kutlamalar, kumbara planı, fişleri indir testleri. Çalıştırma (tatil-bk26-x7q10 klasöründen):  node --test tests/
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, strip, ts, clone } = require("./harness");

const NOW = ts("2026-12-15T12:00:00+03:00");

const LEGACY_MIN = {
  activeTrip: "t1",
  trips: {
    t1: {
      meta: { name: "Bodrum", budget: 20000, created: ts("2026-07-01T10:00:00+03:00") },
      expenses: {
        e1: { amt: 450, desc: "Balık", cat: "yemek", payer: "p1", ts: ts("2026-07-02T20:30:00+03:00") },
        e2: { amt: 3200, desc: "Otel", cat: "konak", payer: "p2", ts: ts("2026-07-02T14:00:00+03:00") }
      }
    }
  },
  events: { nisan: { date: "2026-11-14", time: "" } },
  bohca: { gelin: { std_ayna: { text: "Ayna", done: true, ts: 1, doneTs: 2 } } }
};

async function homeApp(home, opts){
  const server = clone(LEGACY_MIN);
  if(home) server.home = clone(home);
  const a = loadApp(Object.assign({ now: NOW, server }, opts || {}));
  await a.settle();
  return a;
}
const SEEN = { local: { hmCeleSeen: [] } };   // bu telefon daha önce açılmış (kutlama sistemi kurulu)

// 2 taksit, aylık 1.000 → kişi başı 500
function tv(o){ return Object.assign({ name: "Televizyon", room: "salon", status: "bought", price: 2000, inst: 2, firstMonth: "2026-12", ts: 1 }, o || {}); }
function paidMonths(ms, amt){ const o = {}; ms.forEach(m => { o[m] = { p1: { ts: 1, amt: amt || 500 }, p2: { ts: 1, amt: amt || 500 } }; }); return o; }
function itemsOf(a){ return clone((a.fb.server.app.home || {}).items || {}); }
function seenOf(a){ return JSON.parse(a.ls.get("hmCeleSeen") || "null"); }
function logOf(a){ return clone(a.ctx.hm.celeLog || []).map(x => x.id + ":" + x.kind); }
function payBoth(a, m){ a.ctx.hmPay(m, "p1"); a.ctx.hmPay(m, "p2"); }

/* ---------------- Görev 1: bitiş tespiti, damga, görülme ---------------- */

test("ilk açılışta zaten bitmiş ürün kutlanmaz ve damgalanmaz", async () => {
  const a = await homeApp({ items: { h1: tv({ firstMonth: "2026-11" }) }, pays: paidMonths(["2026-11", "2026-12"]) });
  assert.deepEqual(logOf(a), []);
  assert.equal(itemsOf(a).h1.done, undefined);
  assert.deepEqual(seenOf(a), ["h1"]);
  assert.deepEqual(clone(a.ctx.hmCeleCheck()), []);
});

test("veri gelmeden (hiç ürün yokken) görülme listesi kurulmaz", async () => {
  const a = await homeApp();
  assert.equal(seenOf(a), null);
});

test("son açık ay ödenince damgalanır, tür sahne, kutlama sırasına girer", async () => {
  const a = await homeApp({ items: { h1: tv() }, pays: paidMonths(["2027-01"]) }, SEEN);
  assert.deepEqual(logOf(a), []);
  payBoth(a, "2026-12");
  await a.settle();
  assert.equal(itemsOf(a).h1.done.kind, "sahne");
  assert.deepEqual(logOf(a), ["h1:sahne"]);
});

test("son ay erken ödenip arada açık ay varsa bitmiş sayılmaz", async () => {
  const a = await homeApp({ items: { h1: tv({ inst: 3 }) }, pays: paidMonths(["2027-02"]) }, SEEN);
  payBoth(a, "2026-12");
  await a.settle();
  assert.equal(itemsOf(a).h1.done, undefined);
  assert.deepEqual(logOf(a), []);
  payBoth(a, "2027-01");
  await a.settle();
  assert.deepEqual(logOf(a), ["h1:sahne"]);
});

test("dönüşüm: bir damgalı varken perde, dört damgalı varken yine sahne", async () => {
  const st = k => tv({ firstMonth: "2026-06", done: { ts: 1, kind: k } });
  const a = await homeApp({ items: { s1: st("sahne"), h1: tv({ ts: 5 }) }, pays: paidMonths(["2027-01"]) },
    { local: { hmCeleSeen: ["s1"] } });
  payBoth(a, "2026-12"); await a.settle();
  assert.deepEqual(logOf(a), ["h1:perde"]);
  const b = await homeApp({ items: { s1: st("sahne"), s2: st("perde"), s3: st("yolculuk"), s4: st("gece"), h1: tv({ ts: 5 }) },
    pays: paidMonths(["2027-01"]) }, { local: { hmCeleSeen: ["s1", "s2", "s3", "s4"] } });
  payBoth(b, "2026-12"); await b.settle();
  assert.deepEqual(logOf(b), ["h1:sahne"]);
});

test("diğer telefon: damgalı ama görülmemiş ürün damgadaki türle bir kez gösterilir", async () => {
  const a = await homeApp({ items: { h1: tv({ done: { ts: 9, kind: "gece" } }) }, pays: paidMonths(["2026-12", "2027-01"]) }, SEEN);
  assert.deepEqual(logOf(a), ["h1:gece"]);
  assert.deepEqual(clone(a.ctx.hmCeleCheck()), []);
  await a.settle();
  assert.deepEqual(itemsOf(a).h1.done, { ts: 9, kind: "gece" });
  assert.ok(!a.fb.writes.some(w => /done/.test(w.path)), "yeni damga yazılmamalı");
});

test("ay sonradan yarıma düşse de damgalı ürün yeniden kutlanmaz, türü değişmez", async () => {
  const a = await homeApp({ items: { h1: tv({ done: { ts: 9, kind: "perde" } }) }, pays: paidMonths(["2026-12", "2027-01"]) },
    { local: { hmCeleSeen: ["h1"] } });
  a.ctx.op("home/items/b1", { name: "Buzdolabı", room: "mutfak", status: "bought", price: 6000, inst: 6, firstMonth: "2026-12", ts: 2 });
  await a.settle();
  assert.deepEqual(logOf(a), []);
  assert.deepEqual(itemsOf(a).h1.done, { ts: 9, kind: "perde" });
});

test("ödeme geri alınıp tekrar ödenince aynı telefonda tekrar çıkmaz", async () => {
  const a = await homeApp({ items: { h1: tv() }, pays: paidMonths(["2027-01"]) }, SEEN);
  payBoth(a, "2026-12"); await a.settle();
  a.ctx.hmUnpay("2026-12", "p2"); await a.settle();
  a.ctx.hmPay("2026-12", "p2"); await a.settle();
  assert.deepEqual(logOf(a), ["h1:sahne"]);
});

test("peşin ve tamamen kumbaradan alınan ürün kutlanmaz", async () => {
  const a = await homeApp({ items: {
    p1: tv({ name: "Lamba", inst: 1 }),
    k1: tv({ name: "Halı", jarId: "j1", jarCover: 2000 })
  }, pays: paidMonths(["2026-12", "2027-01"]) }, SEEN);
  await a.settle();
  assert.deepEqual(logOf(a), []);
  assert.equal(itemsOf(a).p1.done, undefined);
  assert.equal(itemsOf(a).k1.done, undefined);
});

test("ürün düzenlenince bitiş damgası korunur", async () => {
  const a = await homeApp({ items: { h1: tv({ done: { ts: 9, kind: "gece" } }) } }, { local: { hmCeleSeen: ["h1"] } });
  a.ctx.openItem("h1");
  a.el("iNote").value = "garanti";
  a.ctx.saveItem();
  await a.settle();
  assert.deepEqual(itemsOf(a).h1.done, { ts: 9, kind: "gece" });
  assert.equal(itemsOf(a).h1.note, "garanti");
});

test("kutlama akışlarından sonra eski veri aynen durur", async () => {
  const a = await homeApp({ items: { h1: tv() }, pays: paidMonths(["2027-01"]) }, SEEN);
  payBoth(a, "2026-12"); await a.settle();
  const d = clone(a.fb.server.app);
  for(const k of ["activeTrip", "trips", "events", "bohca"]) assert.deepEqual(d[k], LEGACY_MIN[k], k);
});

module.exports = { homeApp, tv, paidMonths, itemsOf, seenOf, logOf, payBoth, SEEN, NOW, LEGACY_MIN };

/* ---------------- Görev 2: büyük kutlama ---------------- */

function partyOpen(a){ return a.el("hmParty").classList.contains("open"); }
function partyText(a){ return strip(a.html("hmParty")); }
function runAll(a, n){ for(let i = 0; i < (n || 6); i++) a.runTimeouts(); }

test("son ay ödenince kutlama açılır: başlık, tutar, Harika", async () => {
  const a = await homeApp({ items: { h1: tv({ price: 60000, inst: 2 }) }, pays: paidMonths(["2027-01"], 15000) }, SEEN);
  payBoth(a, "2026-12"); await a.settle();
  assert.ok(partyOpen(a));
  assert.match(partyText(a), /Televizyon artık tamamen bizim/);
  assert.match(partyText(a), /2 taksit bitti/);
  runAll(a);
  assert.equal(a.text("hpCntN"), "60.000 ₺");
  assert.ok(a.el("hpClose").classList.contains("on"));
});

test("Harika kuyruktaki sıradaki kutlamayı açar, sonra kapanır", async () => {
  const a = await homeApp({ items: { h1: tv(), h2: tv({ name: "Buzdolabı", room: "mutfak", ts: 2 }) }, pays: paidMonths(["2027-01"], 1000) }, SEEN);
  payBoth(a, "2026-12"); await a.settle();
  assert.match(partyText(a), /Televizyon/);
  a.ctx.hmCeleClose();
  assert.ok(partyOpen(a));
  assert.match(partyText(a), /Buzdolabı/);
  assert.equal(a.ctx.hp.kind, "perde");
  a.ctx.hmCeleClose();
  assert.ok(!partyOpen(a));
  assert.equal(a.ctx.hp.timers.length, 0);
  assert.equal(a.ctx.hp.open, false);
});

test("yolculuk: 9 taksitte 9 yazılı kart, 24 taksitte 24 yazısız hücre", async () => {
  const a = await homeApp({ items: { h1: tv({ inst: 9 }), h2: tv({ name: "Koltuk", inst: 24, ts: 2 }) } }, { local: { hmCeleSeen: ["h1", "h2"] } });
  a.ctx.hmCeleShow("h1", "yolculuk");
  const h = a.html("hmParty");
  assert.equal((h.match(/class="hp-mc"/g) || []).length, 9);
  assert.match(strip(h), /Ara/);
  assert.match(strip(h), /9\. taksit/);
  assert.match(strip(h), /9 ay boyunca birlikte ödediniz/);
  a.ctx.hmCeleClose();
  a.ctx.hmCeleShow("h2", "yolculuk");
  assert.equal((a.html("hmParty").match(/class="hp-mc sm"/g) || []).length, 24);
  a.ctx.hmCeleClose();
});

test("ses ve canvas yokken dört kutlama da hata atmadan açılıp kapanır", async () => {
  const a = await homeApp({ items: { h1: tv({ name: "Uzun adlı çamaşır makinesi & kurutma" }) } }, { local: { hmCeleSeen: ["h1"] } });
  for(const k of ["sahne", "perde", "yolculuk", "gece"]){
    assert.doesNotThrow(() => { a.ctx.hm.tap = true; a.ctx.hmCeleShow("h1", k); a.ctx.hm.tap = false; runAll(a, 12); a.ctx.hmCeleClose(); }, k);
  }
  assert.ok(!partyOpen(a));
  assert.match(a.ctx.escapeHtml("&"), /&amp;/);
});

test("başka telefonda (dokunuş olmadan) önce 'sürpriz' kapağı çıkar, dokununca başlar", async () => {
  const a = await homeApp({ items: { h1: tv({ done: { ts: 9, kind: "gece" } }) }, pays: paidMonths(["2026-12", "2027-01"]) }, SEEN);
  assert.ok(partyOpen(a));
  assert.match(partyText(a), /sürpriz/i);
  a.ctx.hpTapStart();
  assert.doesNotMatch(a.html("hmParty"), /id="hpTap"/);
  assert.match(partyText(a), /Televizyon artık tamamen bizim/);
});

test("arka plandayken bitmeyen havai fişek yeni patlama planlamaz", async () => {
  const a = await homeApp({ items: { h1: tv() } }, { local: { hmCeleSeen: ["h1"] } });
  a.ctx.hm.tap = true; a.ctx.hmCeleShow("h1", "sahne"); a.ctx.hm.tap = false;
  const hp = a.ctx.hp;
  let n = hp.timers.length; a.ctx.hpForever("sahne");
  assert.equal(hp.timers.length, n + 1, "görünürken planlar");
  hp.paused = true;
  n = hp.timers.length; a.ctx.hpForever("sahne");
  assert.equal(hp.timers.length, n, "gizliyken planlamaz");
  hp.paused = false; a.ctx.hpResume();
  assert.ok(hp.timers.length > n, "geri gelince devam eder");
});

test("hareket azaltılmışsa sahne hemen son haliyle açılır, Harika görünür", async () => {
  const a = await homeApp({ items: { h1: tv({ price: 60000 }) } }, { local: { hmCeleSeen: ["h1"] } });
  a.ctx.matchMedia = () => ({ matches: true });
  a.ctx.hmCeleShow("h1", "perde");
  assert.ok(a.el("hpClose").classList.contains("on"));
  assert.equal(a.text("hpCntN"), "60.000 ₺");
  assert.doesNotMatch(a.html("hmParty"), /id="hpTap"/);
});

/* ---------------- Görev 3: aylık "Ödedim" anı ---------------- */

function spyConfetti(a){ const calls = []; a.ctx.confetti = function(h){ calls.push(h); }; return calls; }

test("biri ödeyince tam ekran konfeti yok, düğme yeri efekti ve toast var", async () => {
  const a = await homeApp({ items: { h1: tv({ inst: 3 }) } }, SEEN);
  const calls = spyConfetti(a);
  a.ctx.hmPay("2026-12", "p2");
  assert.deepEqual(calls, []);
  assert.match(a.text("toast"), /Buket kendi payını ödedi/);
  assert.ok(a.ctx.hm.payFx && a.ctx.hm.payFx.m === "2026-12" && a.ctx.hm.payFx.both === false);
});

test("ikisi de ödeyince ay şeridinde ay altın olur, Ay tamam kartı açılır", async () => {
  const a = await homeApp({ items: { h1: tv({ inst: 3 }) } }, SEEN);
  a.ctx.openHome();
  const calls = spyConfetti(a);
  payBoth(a, "2026-12");
  assert.deepEqual(calls, []);
  assert.match(a.html("hmStrip"), /class="mo paid[^"]*gold[^"]*" data-m="2026-12"/);
  assert.ok(a.el("hmCele").classList.contains("open"));
  assert.equal(partyOpen(a), false);
  assert.equal(a.ctx.hm.payFx.both, true);
});

test("o ay ürün bitiyorsa Ay tamam kartı yerine büyük kutlama açılır", async () => {
  const a = await homeApp({ items: { h1: tv() }, pays: paidMonths(["2027-01"]) }, SEEN);
  payBoth(a, "2026-12");
  assert.equal(a.el("hmCele").classList.contains("open"), false);
  assert.equal(partyOpen(a), true);
  a.ctx.hmCeleClose();
});

/* ---------------- Görev 4: kumbara hedef tarihi ---------------- */

const JDEC = ts("2026-12-05T12:00:00+03:00");
function jarH(j, bal){
  return { jars: { j1: Object.assign({ name: "Bulaşık makinesi", emoji: "🍽️", goal: 22000, ts: 1 }, j || {}) },
    jarTx: bal ? { j1: { x1: { who: "p2", amt: bal, ts: JDEC } } } : {} };
}

test("hedef tarihi kaydedilir ve geri gelir", async () => {
  const a = await homeApp({});
  a.ctx.openJarNew();
  a.el("jName").value = "Balayı"; a.el("jGoal").value = "22.000"; a.el("jDue").value = "2027-05";
  a.ctx.saveJar();
  await a.settle();
  const jars = clone(a.fb.server.app.home.jars), id = Object.keys(jars)[0];
  assert.equal(jars[id].due, "2027-05");
  a.ctx.openJarNew(id);
  assert.equal(a.el("jDue").value, "2027-05");
  assert.notEqual(a.el("jDueRow").style.display, "none");
  assert.match(a.html("jDue"), /value="">Tarih yok/);
});

test("aylık gereken: 14.500 var, hedef 22.000, Mayıs 2027 → 6 ay, ayda 1.250, kişi başı 625", async () => {
  const a = await homeApp(jarH({ due: "2027-05" }, 14500));
  const p = clone(a.ctx.hmJarPlan(a.ctx.hmJarOf("j1")));
  assert.deepEqual(p, { due: "2027-05", months: 6, perMonth: 1250, perPerson: 625, late: false });
  a.ctx.openJar("j1");
  const s = strip(a.html("kbSub"));
  assert.ok(s.includes("Mayıs 2027"), s);
  assert.ok(s.includes("ayda 1.250 ₺"), s);
  assert.ok(s.includes("kişi başı 625 ₺"), s);
});

test("tarih geçtiyse 'Hedef tarihi geçti', hedefe ulaştıysa satır yok, hedefsizse seçici gizli", async () => {
  let a = await homeApp(jarH({ due: "2026-10" }, 1000));
  assert.equal(a.ctx.hmJarPlan(a.ctx.hmJarOf("j1")).late, true);
  a.ctx.openJar("j1");
  assert.match(strip(a.html("kbSub")), /Hedef tarihi geçti/);
  a = await homeApp(jarH({ due: "2027-05" }, 22000));
  assert.equal(a.ctx.hmJarPlan(a.ctx.hmJarOf("j1")), null);
  a.ctx.openJar("j1");
  assert.doesNotMatch(strip(a.html("kbSub")), /ayda|tarihi/);
  a = await homeApp(jarH({ goal: 0, due: "2027-05" }, 500));
  assert.equal(a.ctx.hmJarPlan(a.ctx.hmJarOf("j1")), null);
  a.ctx.openJarNew("j1");
  assert.equal(a.el("jDueRow").style.display, "none");
  a.el("jGoal").value = "5.000"; a.ctx.hmJDueSync();
  assert.notEqual(a.el("jDueRow").style.display, "none");
});

test("eksi bakiye uyarısı öncelikli", async () => {
  const a = await homeApp(jarH({ due: "2027-05" }, -300));
  a.ctx.openJar("j1");
  const s = strip(a.html("kbSub"));
  assert.match(s, /eksiye düştü/);
  assert.doesNotMatch(s, /ayda/);
});

test("bozuk due yok sayılır; hedefsiz kayıtta due yazılmaz", async () => {
  const a = await homeApp(jarH({ due: "2027-13" }, 100));
  assert.equal(a.ctx.hmJarPlan(a.ctx.hmJarOf("j1")), null);
  a.ctx.openJarNew();
  a.el("jName").value = "Kenara"; a.el("jGoal").value = ""; a.el("jDue").value = "2027-05";
  a.ctx.saveJar();
  await a.settle();
  const jars = clone(a.fb.server.app.home.jars);
  const k = Object.keys(jars).find(x => jars[x].name === "Kenara");
  assert.equal(jars[k].due, undefined);
});

/* ---------------- Görev 5: fişleri indir (zip) ---------------- */

const zlib = require("zlib");
function readZip(u8){
  const b = Buffer.from(u8), out = [];
  const eocd = b.length - 22;
  assert.equal(b.readUInt32LE(eocd), 0x06054b50);
  const n = b.readUInt16LE(eocd + 10), cdOff = b.readUInt32LE(eocd + 16);
  let p = cdOff;
  for(let i = 0; i < n; i++){
    assert.equal(b.readUInt32LE(p), 0x02014b50);
    const flags = b.readUInt16LE(p + 8), method = b.readUInt16LE(p + 10), crc = b.readUInt32LE(p + 16);
    const size = b.readUInt32LE(p + 20), nl = b.readUInt16LE(p + 28), el = b.readUInt16LE(p + 30), cl = b.readUInt16LE(p + 32);
    const lo = b.readUInt32LE(p + 42), name = b.slice(p + 46, p + 46 + nl).toString("utf8");
    assert.equal(b.readUInt32LE(lo), 0x04034b50);
    assert.equal(b.readUInt32LE(lo + 14), crc);
    const lnl = b.readUInt16LE(lo + 26), lel = b.readUInt16LE(lo + 28);
    const data = b.slice(lo + 30 + lnl + lel, lo + 30 + lnl + lel + size);
    out.push({ name, flags, method, crc, data });
    p += 46 + nl + el + cl;
  }
  return out;
}
const JPG1 = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 250, 0xff, 0xd9]);
const PDF1 = Buffer.from("%PDF-1.4 fatura", "latin1");
function dataUrl(type, buf){ return "data:" + type + ";base64," + buf.toString("base64"); }
function zipApp(extraFiles, opts){
  const a = loadApp(Object.assign({ now: NOW, server: Object.assign(clone(LEGACY_MIN), { home: {
    items: { h1: tv({ name: "TV/Ses", files: { f1: true, f2: true } }) },
    fileMeta: { f1: { item: "h1", name: "fis.jpg", type: "image/jpeg", size: 10, ts: 5 },
                f2: { item: "h1", name: "fatura.pdf", type: "application/pdf", size: 15, ts: 6 } } } }) }, opts || {}));
  a.fb.server.files = Object.assign({ f1: { data: dataUrl("image/jpeg", JPG1), type: "image/jpeg", name: "fis.jpg", size: 10, ts: 5 } }, extraFiles || {});
  a.ctx.atob = s => Buffer.from(s, "base64").toString("binary");
  const blobs = [];
  a.ctx.Blob = function(parts, o){ this.parts = parts; this.type = o && o.type; blobs.push(this); };
  a.blobs = blobs;
  return a;
}

test("zip yapısı geçerli: yerel başlık, merkezi dizin, CRC", async () => {
  const a = await homeApp({});
  const u8 = a.ctx.hmZip([
    { name: "Çay bardağı - fiş.jpg", data: new Uint8Array(JPG1), ts: ts("2026-12-15T12:34:56+03:00") },
    { name: "b.pdf", data: new Uint8Array(PDF1), ts: 1 }]);
  const es = readZip(u8);
  assert.equal(es.length, 2);
  assert.equal(es[0].name, "Çay bardağı - fiş.jpg");
  assert.equal(es[0].flags & 0x0800, 0x0800);
  assert.equal(es[0].method, 0);
  assert.equal(es[0].crc, zlib.crc32(JPG1));
  assert.deepEqual([...es[0].data], [...JPG1]);
  assert.equal(es[1].crc, zlib.crc32(PDF1));
  assert.equal(a.ctx.hmCrc32(new Uint8Array(PDF1)), zlib.crc32(PDF1));
});

test("dosya adları temizlenir ve tekilleşir", async () => {
  const a = await homeApp({});
  const used = {};
  assert.equal(a.ctx.hmZipName("TV/Ses", "fis.jpg", used), "TV_Ses - fis.jpg");
  assert.equal(a.ctx.hmZipName("TV/Ses", "fis.jpg", used), "TV_Ses - fis (2).jpg");
  assert.equal(a.ctx.hmZipName("TV/Ses", "fis.jpg", used), "TV_Ses - fis (3).jpg");
  assert.equal(a.ctx.hmZipName('a:b*c?"<>|', "x\u0001y.pdf", used), "a_b_c_____ - x_y.pdf");
  const long = a.ctx.hmZipName("K".repeat(200), "uzun.jpg", used);
  assert.ok(long.length <= 120, long.length);
  assert.ok(long.endsWith(".jpg"));
});

test("internet yoksa ve fiş yoksa anlaşılır mesaj", async () => {
  const a = await homeApp({ items: { h1: tv() } }, { connected: false });
  await a.ctx.hmDownloadFiles();
  assert.match(a.text("toast"), /İnternet gerekli/);
  const b = await homeApp({ items: { h1: tv() } });
  await b.ctx.hmDownloadFiles();
  assert.match(b.text("toast"), /Henüz fiş yok/);
});

test("tüm fişler indirilir; bulunamayan atlanır ve sayılır", async () => {
  const a = zipApp();
  await a.settle();
  await a.ctx.hmDownloadFiles();
  await a.settle();
  assert.equal(a.blobs.length, 1);
  assert.equal(a.blobs[0].type, "application/zip");
  const es = readZip(a.blobs[0].parts[0]);
  assert.deepEqual(es.map(e => e.name), ["TV_Ses - fis.jpg"]);
  assert.deepEqual([...es[0].data], [...JPG1]);
  assert.match(a.text("toast"), /1 fiş indirildi, 1 bulunamadı/);
  const link = a.dom.created.filter(e => e.download).pop();
  assert.equal(link.download, "yuvamiz-fisler-2026-12-15.zip");
});

test("iki fiş de varsa ikisi de zipte, PDF baytları bozulmaz", async () => {
  const a = zipApp({ f2: { data: dataUrl("application/pdf", PDF1), type: "application/pdf", name: "fatura.pdf", size: 15, ts: 6 } });
  await a.settle();
  await a.ctx.hmDownloadFiles();
  const es = readZip(a.blobs[0].parts[0]);
  assert.deepEqual(es.map(e => e.name), ["TV_Ses - fis.jpg", "TV_Ses - fatura.pdf"]);
  assert.equal(es[1].crc, zlib.crc32(PDF1));
  assert.match(a.text("toast"), /2 fiş indirildi/);
  assert.doesNotMatch(a.text("toast"), /bulunamadı/);
});

/* ---------------- Son inceleme düzeltmeleri ---------------- */

// her özelliği sessizce kabul eden sahte WebAudio düğümü
function fakeNode(){
  const f = function(){ return fakeNode(); };
  return new Proxy(f, { get(t, k){ if(k === "value" || k === "currentTime") return 0; if(k === "state") return "running";
    if(k === Symbol.toPrimitive) return () => 0; return fakeNode(); }, set(){ return true; }, apply(){ return fakeNode(); } });
}
function fakeAudio(a){
  const made = [];
  a.ctx.AudioContext = function(){
    const me = { closed: false, currentTime: 0, state: "running", destination: fakeNode(), sampleRate: 44100 };
    me.close = () => { me.closed = true; return Promise.resolve(); };
    me.resume = () => Promise.resolve();
    ["createGain", "createOscillator", "createBufferSource", "createBiquadFilter", "createDynamicsCompressor", "createStereoPanner", "createConvolver", "createDelay"]
      .forEach(k => { me[k] = () => fakeNode(); });
    me.createBuffer = (c, n) => ({ getChannelData: () => new Float32Array(Math.max(1, n | 0)) });
    made.push(me);
    return me;
  };
  return made;
}

test("son taksiti ödeyen telefonda Harika'dan sonra açık ses bağlamı kalmaz, Ödedim sesi sahneyi ezmez", async () => {
  const a = await homeApp({ items: { h1: tv() }, pays: paidMonths(["2027-01"]) }, SEEN);
  const made = fakeAudio(a);
  payBoth(a, "2026-12");
  assert.equal(partyOpen(a), true);
  assert.equal(made.filter(c => !c.closed).length, 1, "sahne sırasında tek bağlam");
  a.ctx.hmCeleClose();
  assert.deepEqual(made.filter(c => !c.closed).length, 0);
});

test("sıradan Ödedim sesi kısa süre sonra bağlamını kapatır", async () => {
  const a = await homeApp({ items: { h1: tv({ inst: 3 }) } }, SEEN);
  const made = fakeAudio(a);
  a.ctx.hmPay("2026-12", "p1");
  a.ctx.hmPay("2026-12", "p2");
  assert.ok(made.length >= 1);
  a.runTimeouts();
  assert.equal(made.filter(c => !c.closed).length, 0);
});

test("kutlama katmanı yoksa hp.open takılı kalmaz", async () => {
  const a = await homeApp({ items: { h1: tv() } }, { local: { hmCeleSeen: ["h1"] } });
  const g = a.ctx.gid;
  a.ctx.gid = id => id === "hmParty" ? null : g(id);
  assert.equal(a.ctx.hmCeleShow("h1", "sahne"), false);
  assert.equal(a.ctx.hp.open, false);
  a.ctx.gid = g;
});

test("zip adı: ters bölü temizlenir, emoji ortadan bölünmez", async () => {
  const a = await homeApp({});
  assert.equal(a.ctx.hmZipName("a" + String.fromCharCode(92) + "b", "c.jpg", {}), "a_b - c.jpg");
  for(let pad = 0; pad < 4; pad++){
    const n = a.ctx.hmZipName("x".repeat(pad) + "🏠".repeat(80), "f.jpg", {});
    assert.ok(n.length <= 120);
    assert.doesNotThrow(() => encodeURIComponent(n), "yarım emoji: " + pad);
    assert.doesNotThrow(() => a.ctx.hmUtf8(n));
  }
});

test("zip hazırlanamazsa anlaşılır mesaj; çift dokunuş ikinci indirme başlatmaz", async () => {
  const a = zipApp();
  await a.settle();
  const z = a.ctx.hmZip;
  a.ctx.hmZip = () => { throw new Error("x"); };
  await a.ctx.hmDownloadFiles();
  assert.match(a.text("toast"), /indirilemedi/);
  a.ctx.hmZip = z;
  const p1 = a.ctx.hmDownloadFiles(), p2 = a.ctx.hmDownloadFiles();
  await p1; await p2;
  assert.equal(a.blobs.length, 1);
});

/* ---------------- Ertelenen küçük sorunlar ---------------- */

test("iki telefon aynı anda damgalasa da aynı değeri yazar (tür ve zaman ödemelerden)", async () => {
  const home = { items: { h1: tv() }, pays: paidMonths(["2026-12", "2027-01"]) };
  home.pays["2027-01"].p2.ts = 777;
  const a = await homeApp(clone(home), SEEN), b = await homeApp(clone(home), SEEN);
  assert.deepEqual(itemsOf(a).h1.done, itemsOf(b).h1.done);
  assert.deepEqual(itemsOf(a).h1.done, { ts: 777, kind: "sahne" });
});

test("tür, bitmiş ürünler içindeki sıradan gelir (eski damga sayısına bağlı değil)", async () => {
  const a = await homeApp({ items: { h0: tv({ firstMonth: "2026-10", ts: 0 }), h1: tv() },
    pays: paidMonths(["2026-10", "2026-11", "2026-12", "2027-01"]) }, { local: { hmCeleSeen: ["h0"] } });
  assert.equal(itemsOf(a).h1.done.kind, "perde");
  assert.equal(itemsOf(a).h0.done, undefined);
});

test("silinmiş ürüne düşen yetim damga temizlenir", async () => {
  const a = await homeApp({ items: { h1: tv(), x9: { done: { ts: 1, kind: "gece" } } } }, SEEN);
  await a.settle();
  assert.equal(itemsOf(a).x9, undefined);
  assert.ok(itemsOf(a).h1);
});

test("uygulama arka plandayken sahne zamanlayıcıları durur, dönünce devam eder", async () => {
  const a = await homeApp({ items: { h1: tv() } }, { local: { hmCeleSeen: ["h1"] } });
  a.ctx.hm.tap = true; a.ctx.hmCeleShow("h1", "sahne"); a.ctx.hm.tap = false;
  let n = 0;
  a.ctx.hpLater(50, () => { n++; });
  a.ctx.document.hidden = true; a.ctx.hpVis();
  a.runTimeouts();
  assert.equal(n, 0);
  a.ctx.document.hidden = false; a.ctx.hpVis();
  a.runTimeouts();
  assert.equal(n, 1);
  a.runTimeouts();
  assert.equal(n, 1);
  a.ctx.hmCeleClose();
});

test("telefon döndürülünce sahne yeniden boyutlanır", async () => {
  const a = await homeApp({ items: { h1: tv() } }, { local: { hmCeleSeen: ["h1"] } });
  a.ctx.hmCeleShow("h1", "sahne");
  a.ctx.innerWidth = 800; a.ctx.innerHeight = 400;
  a.ctx.hpOnResize();
  assert.equal(a.ctx.hp.W, 800);
  assert.equal(a.ctx.hp.H, 400);
  a.ctx.hmCeleClose();
});

test("başka telefondan gelen bitiş, yakın zamanda ilgisiz bir dokunuş olsa da dokunma ekranıyla açılır", async () => {
  const a = await homeApp({ items: { h1: tv(), h2: tv({ name: "Koltuk", inst: 3, firstMonth: "2027-01", ts: 2 }) },
    pays: paidMonths(["2026-12"]) }, SEEN);
  a.ctx.hmPay("2027-01", "p1");   // ilgisiz dokunuş (h1 hâlâ bitmedi: p2 eksik)
  await a.fb.database().ref("app/home/pays/2027-01/p2").set({ ts: 9, amt: a.ctx.hmShare("2027-01") });
  await a.settle();
  assert.equal(partyOpen(a), true);
  assert.match(a.html("hmParty"), /hpTap/);
  a.ctx.hmCeleClose();
});

test("kendi dokunuşuyla biten üründe dokunma ekranı yok (sesli başlar)", async () => {
  const a = await homeApp({ items: { h1: tv() }, pays: paidMonths(["2027-01"]) }, SEEN);
  payBoth(a, "2026-12");
  assert.equal(partyOpen(a), true);
  assert.doesNotMatch(a.html("hmParty"), /hpTap/);
  a.ctx.hmCeleClose();
});

test("zip: base64 olmayan data URL de doğru bayt verir", async () => {
  const a = await homeApp({});
  assert.deepEqual([...a.ctx.hmDataBytes("data:text/plain,a%20b%C3%A7")], [...Buffer.from("a bç")]);
  a.ctx.atob = s => Buffer.from(s, "base64").toString("binary");
  assert.deepEqual([...a.ctx.hmDataBytes(dataUrl("image/jpeg", JPG1))], [...JPG1]);
});

test("zip: bağlantı yarıda koparsa takılmaz, anlaşılır mesaj verir", async () => {
  const a = zipApp();
  await a.settle();
  a.fb.connected = false;   // once() asılı kalır, uygulama hâlâ çevrimiçi sanıyor
  const p = a.ctx.hmDownloadFiles();
  await a.settle();
  a.runTimeouts();
  await a.settle();
  assert.match(a.text("toast"), /indirilemedi/);
  void p;
  assert.equal(a.blobs.length, 0);
});

test("kumbara: tarih geçince kalan tutar da yazar", async () => {
  const a = await homeApp(jarH({ due: "2026-10" }, 15500));
  a.ctx.openJar("j1");
  assert.match(strip(a.html("kbSub")), /Hedef tarihi geçti \(Ekim 2026\), 6\.500 ₺ kaldı/);
});
