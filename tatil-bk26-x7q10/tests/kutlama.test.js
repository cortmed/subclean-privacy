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
    assert.doesNotThrow(() => { a.ctx.hm.payTs = Date.now(); a.ctx.hmCeleShow("h1", k); runAll(a, 12); a.ctx.hmCeleClose(); }, k);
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
  a.ctx.hm.payTs = Date.now(); a.ctx.hmCeleShow("h1", "sahne");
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
