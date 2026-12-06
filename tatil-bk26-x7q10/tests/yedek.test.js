// 💾 Otomatik yedek: her telefon günün ilk açılışında aldığı en son kopyayı kendinde tutar (yenisi eskisini siler); Ayarlar'dan o güne dönülebilir.
// Çalıştırma (tatil-bk26-x7q10 klasöründen):  node --test tests/
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, strip, ts, clone } = require("./harness");

const D1 = ts("2026-12-06T10:00:00+03:00");
const DAY = 864e5;
const DATA = {
  activeTrip: "t1",
  trips: { t1: { meta: { name: "Bodrum", budget: 20000, created: 1 }, expenses: {
    e1: { amt: 450, desc: "Balık", cat: "yemek", payer: "p1", ts: ts("2026-07-02T20:30:00+03:00") },
    e2: { amt: 1200, desc: "Otel", cat: "konak", payer: "p2", ts: ts("2026-07-03T10:00:00+03:00") } } } },
  home: { items: { h1: { name: "Televizyon", room: "salon", status: "bought", price: 2000, inst: 2, firstMonth: "2026-12", ts: 1 } } }
};
async function app(extra){
  const a = loadApp(Object.assign({ now: D1, server: clone(DATA) }, extra || {}));
  await a.settle();
  return a;
}
const snaps = a => JSON.parse(a.ls.get("autoBk") || "[]");

test("veri gelince günün kopyası alınır: tarih, masraf ve ürün sayısı", async () => {
  const a = await app();
  const s = snaps(a);
  assert.equal(s.length, 1);
  assert.equal(s[0].day, "2026-12-06");
  assert.equal(s[0].n, 2);
  assert.equal(s[0].items, 1);
  assert.deepEqual(s[0].data, DATA);
});

test("aynı gün ikinci kopya alınmaz; ertesi gün değişen veri yeni kopya olur, değişmeyen olmaz", async () => {
  const a = await app();
  a.ctx.op("trips/t1/expenses/e3", { amt: 100, desc: "Su", cat: "market", payer: "p1", ts: D1 });
  a.ctx.abSnap();
  assert.equal(snaps(a).length, 1, "aynı gün");
  a.setNow(D1 + DAY);
  a.ctx.abSnap();
  assert.equal(snaps(a).length, 1, "yeni kopya eskisinin yerine geçer");
  assert.equal(snaps(a)[0].day, "2026-12-07");
  assert.equal(snaps(a)[0].n, 3);
  a.setNow(D1 + 2 * DAY);
  a.ctx.abSnap();
  assert.equal(snaps(a).length, 1);
  assert.equal(snaps(a)[0].day, "2026-12-07", "değişmeyen veri kopyalanmaz");
});

test("yeni kopya alınınca bir öncekisi silinir; hep yalnız en yeni kopya kalır", async () => {
  const a = await app();
  for(let i = 1; i <= 9; i++){
    a.setNow(D1 + i * DAY);
    a.ctx.op("trips/t1/expenses/x" + i, { amt: i, desc: "k" + i, cat: "market", payer: "p1", ts: D1 });
    a.ctx.abSnap();
  }
  const s = snaps(a);
  assert.equal(s.length, 1);
  assert.equal(s[0].day, "2026-12-15");
  assert.equal(s[0].n, 2 + 9);
});

test("boş veri kopyalanmaz (silinmiş hâl eski iyi kopyaları itmez)", async () => {
  const a = await app({ server: { activeTrip: "t1", trips: { t1: { meta: { name: "Boş", budget: 0, created: 1 } } } } });
  assert.equal(snaps(a).length, 0);
});

test("yer yetmezse uygulama bozulmaz", async () => {
  const a = await app();
  a.ls.delete("autoBk");
  const orig = a.ctx.localStorage.setItem;
  a.ctx.localStorage.setItem = (k, v) => { if(k === "autoBk") throw new Error("QuotaExceededError"); return orig(k, v); };
  a.setNow(D1 + DAY);
  a.ctx.op("trips/t1/expenses/e3", { amt: 100, desc: "Su", cat: "market", payer: "p1", ts: D1 });
  assert.doesNotThrow(() => a.ctx.abSnap());
  assert.equal(a.ls.get("autoBk"), undefined);
  assert.equal(a.data().trips.t1.expenses.e3.amt, 100, "uygulama verisi etkilenmez");
});

test("Ayarlar'da otomatik yedek listesi: tarih ve sayılar", async () => {
  const a = await app();
  a.ctx.abShow();
  const s = strip(a.html("abList"));
  assert.match(s, /6 Aralık/);
  assert.match(s, /2 masraf/);
  assert.match(s, /1 ürün/);
  assert.match(a.html("abList"), /abRestore\(0\)/);
});

test("bu güne dön: iki onay, veri o güne döner, önceki hâl de kopyalanır", async () => {
  const a = await app();
  a.ctx.op("trips/t1/expenses/e1", null);   // aynı gün: yeni kopya alınmaz, sabahki kopya duruyor
  a.ctx.op("home", null);
  a.ctx.abSnap();
  const before = snaps(a).length;
  assert.equal(before, 1);
  const nConf = a.confirms.length;
  a.ctx.abRestore(0);
  await a.settle();
  assert.equal(a.confirms.length - nConf, 2);
  assert.deepEqual(clone(a.fb.server.app), DATA);
  assert.deepEqual(clone(a.data()), DATA);
  const s = snaps(a);
  assert.ok(s.length >= before);
  assert.ok(s.some(x => x.pre && x.n === 1 && x.items === 0), "dönüş öncesi hâl saklanmalı");
  a.setNow(D1 + DAY);
  a.ctx.op("trips/t1/expenses/e9", { amt: 5, desc: "Su", cat: "market", payer: "p1", ts: D1 });
  a.ctx.abSnap();
  assert.equal(snaps(a).length, 1, "ertesi günün kopyası öncekilerin hepsini siler");
  assert.equal(snaps(a)[0].day, "2026-12-07");
});

test("onay verilmezse hiçbir şey değişmez", async () => {
  const a = await app();
  a.ctx.op("trips/t1/expenses/e1", null);
  const cur = JSON.stringify(a.data());
  a.ctx.__confirm = false;
  a.ctx.abRestore(0);
  await a.settle();
  assert.equal(JSON.stringify(a.data()), cur);
});

test("yedek almak veriyi değiştirmez", async () => {
  const a = await app();
  assert.deepEqual(clone(a.fb.server.app), DATA);
});
