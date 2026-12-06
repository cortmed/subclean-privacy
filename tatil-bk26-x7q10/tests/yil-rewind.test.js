// 🎆 Yılın rewind'i: yalnız o yılın kayıtları; defterler, nişan, Yuvamız, çeyiz, enler, ay ay, iki tarafa alkış.
// Çalıştırma (tatil-bk26-x7q10 klasöründen):  node --test tests/
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, strip, ts, clone } = require("./harness");

const NOW = ts("2026-12-20T12:00:00+03:00");
const ex = (amt, payer, cat, desc, iso) => ({ amt, payer, cat, desc, ts: ts(iso) });
const DATA = {
  activeTrip: "t1",
  events: { nisan: { date: "2026-11-14", time: "" } },
  trips: {
    t1: { meta: { name: "Bodrum", budget: 20000, created: 1, type: "tatil" }, expenses: {
      a: ex(450, "p1", "yemek", "Balık", "2026-07-02T20:30:00+03:00"),
      b: ex(1200, "p2", "konak", "Otel", "2026-07-03T10:00:00+03:00"),
      old: ex(9999, "p1", "yemek", "Eski yıl", "2025-08-01T12:00:00+03:00") } },
    t2: { meta: { name: "Nişan", budget: 0, created: 2, type: "dugun" }, expenses: {
      c: ex(5000, "p1", "mekan", "Salon kapora", "2026-10-01T12:00:00+03:00"),
      d: ex(2000, "p2", "kiyafet", "Elbise", "2026-10-20T12:00:00+03:00") } },
    t3: { meta: { name: "2025 Kış", budget: 0, created: 3, type: "tatil" }, expenses: {
      e: ex(3000, "p2", "konak", "Otel", "2025-12-30T12:00:00+03:00") } }
  },
  home: {
    items: {
      h1: { name: "Televizyon", room: "salon", status: "bought", price: 2000, inst: 2, firstMonth: "2026-12", ts: ts("2026-11-20T10:00:00+03:00") },
      c1: { name: "Nevresim takımı", room: "yatak", status: "bought", price: 3000, inst: 3, firstMonth: "2026-12", ts: ts("2026-11-28T10:00:00+03:00"), owner: "p2" }
    },
    pays: { "2026-12": { p1: { ts: ts("2026-12-02T09:00:00+03:00"), amt: 500 }, p2: { ts: ts("2026-12-03T09:00:00+03:00"), amt: 500 } } },
    jars: { j1: { name: "Tatil", emoji: "🏖️", goal: 10000, ts: 1 } },
    jarTx: { j1: { x1: { who: "p1", amt: 2000, ts: ts("2026-12-10T10:00:00+03:00") }, x2: { who: "p2", amt: 1500, ts: ts("2026-12-11T10:00:00+03:00") } } }
  }
};
async function app(data, now){
  const a = loadApp({ now: now || NOW, server: clone(data || DATA), local: { hmCeleSeen: ["h1", "c1"] } });
  await a.settle();
  return a;
}
const tops = cards => clone(cards.map(c => c.top));
const NO_COMPARE = /fazla|daha çok|daha az|\bvs\b|kıyas|en çok ödeyen|yarış|kazandı|geride/i;

test("yılın rewind'i kart sırası", async () => {
  const a = await app();
  const cards = a.ctx.rwYearCards(2026);
  assert.deepEqual(tops(cards), ["2026", "Yılın toplamı", "Defterler", "Nişan", "Yuvamız", "Buket'in çeyizi",
    "Yılın enleri", "Ay ay 2026", "Buket'e alkış", "Ahmed'e alkış", "Merhaba 2027"]);
  assert.equal(cards[cards.length - 1].boom, true);
});

test("yalnız o yılın kayıtları sayılır; Yuvamız'da yalnız ortak ürünler toplama girer", async () => {
  const a = await app();
  const cards = a.ctx.rwYearCards(2026);
  assert.equal(cards.find(c => c.top === "Yılın toplamı").num, 450 + 1200 + 5000 + 2000 + 2000);
  const dft = strip(cards.find(c => c.top === "Defterler").h);
  assert.match(dft, /Nişan/);
  assert.match(dft, /Bodrum/);
  assert.doesNotMatch(dft, /2025 Kış/);
  assert.doesNotMatch(strip(cards.map(c => c.h).join(" ")), /Eski yıl/);
});

test("nişan kartı o yıl nişan olduysa çıkar; yuva ve çeyiz kartları kendi verisini anlatır", async () => {
  const a = await app();
  const cards = a.ctx.rwYearCards(2026);
  assert.match(strip(cards.find(c => c.top === "Nişan").h), /14 Kasım/);
  assert.match(strip(cards.find(c => c.top === "Yuvamız").h), /Televizyon|1 ürün/);
  assert.match(strip(cards.find(c => c.top === "Buket'in çeyizi").h), /Nevresim/);
  const y25 = a.ctx.rwYearCards(2025);
  assert.deepEqual(tops(y25).filter(t => /Nişan|Yuvamız|çeyiz/.test(t)), []);
});

test("ay ay grafiği 12 sütun", async () => {
  const a = await app();
  const h = a.ctx.rwYearCards(2026).find(c => c.top === "Ay ay 2026").h;
  assert.equal((h.match(/<i style="height:/g) || []).length, 12);
  assert.match(strip(h), /Oca/);
  assert.match(strip(h), /Ara/);
});

test("alkış kartları simetrik, tutarsız ve kıyassız; Buket'te çeyiz emeği", async () => {
  const a = await app();
  const cards = a.ctx.rwYearCards(2026);
  const b = strip(cards.find(c => c.top === "Buket'e alkış").h), h = strip(cards.find(c => c.top === "Ahmed'e alkış").h);
  for(const s of [b, h]){
    assert.doesNotMatch(s, NO_COMPARE);
    assert.doesNotMatch(s, /\d{1,3}\.\d{3}|TL|₺/);
    assert.match(s, /2 masraf/);
    assert.match(s, /[Kk]umbaraya 1 kez/);
    assert.match(s, /nişan/i);
  }
  assert.match(b, /çeyiz/i);
  assert.doesNotMatch(h, /çeyiz/i);
});

test("veri olmayan yıl için rewind yok ve nazikçe söylenir", async () => {
  const a = await app();
  assert.equal(a.ctx.rwYearCards(2024), null);
});

test("Ocak'ta geçen yılın rewind'i açılır; aralıkta bu yılın", async () => {
  let a = await app(null, ts("2027-01-05T12:00:00+03:00"));
  assert.equal(a.ctx.rwYearOf(), 2026);
  a = await app();
  assert.equal(a.ctx.rwYearOf(), 2026);
  a = await app(null, ts("2027-03-05T12:00:00+03:00"));
  assert.equal(a.ctx.rwYearOf(), 2027);
});

test("düğmeyle açılır, yılbaşı müziğiyle; kayıt yoksa uyarır", async () => {
  const a = await app();
  a.ctx.rwYear();
  assert.ok(a.el("rw").classList.contains("open"));
  assert.equal(a.ctx.rw.mood, "ny");
  assert.equal(a.ctx.rw.cards[0].top, "2026");
  a.ctx.rwClose();
  const e = await app({ activeTrip: "t1", trips: { t1: { meta: { name: "Boş", budget: 0, created: 1 } } } });
  e.ctx.rwYear();
  assert.ok(!e.el("rw").classList.contains("open"));
  assert.match(e.alerts[e.alerts.length - 1], /2026/);
});

test("yılın rewind'i salt okunur", async () => {
  const a = await app();
  const before = JSON.stringify(a.data());
  a.ctx.rwYearCards(2026); a.ctx.rwYear(); a.ctx.rwClose();
  assert.equal(JSON.stringify(a.data()), before);
});
