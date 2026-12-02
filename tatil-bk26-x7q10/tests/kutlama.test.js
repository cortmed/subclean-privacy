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
