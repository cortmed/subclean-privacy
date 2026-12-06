// 🏠 Yuvamız rewind'ı: ev, taksit yolculuğu, kumbara, Buket'in çeyizi ve ikisine de alkış (kıyas yok).
// Çalıştırma (tatil-bk26-x7q10 klasöründen):  node --test tests/
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, strip, ts, clone } = require("./harness");

const NOW = ts("2027-01-20T12:00:00+03:00");
const LEGACY_MIN = { activeTrip: "t1", trips: { t1: { meta: { name: "Bodrum", budget: 0, created: 1 }, expenses: {} } } };
const TV = { name: "Televizyon", room: "salon", status: "bought", price: 2000, inst: 2, firstMonth: "2026-12", ts: ts("2026-11-20T10:00:00+03:00") };
const KOLTUK = { name: "Koltuk takımı", room: "salon", status: "bought", price: 30000, inst: 1, firstMonth: "2026-12", ts: ts("2026-11-25T10:00:00+03:00") };
const NEV = { name: "Nevresim takımı", room: "yatak", status: "bought", price: 3000, inst: 3, firstMonth: "2026-12", ts: ts("2026-11-28T10:00:00+03:00"), owner: "p2" };
const pay = (iso, amt) => ({ ts: ts(iso), amt });
const FULL = {
  items: { h1: TV, h2: KOLTUK, c1: NEV },
  pays: {
    "2026-12": { p1: pay("2026-12-03T09:00:00+03:00", 15500), p2: pay("2026-12-02T09:00:00+03:00", 15500) },
    "2027-01": { p1: pay("2027-01-02T09:00:00+03:00", 500), p2: pay("2027-01-04T09:00:00+03:00", 500) }
  },
  ownPays: { "2026-12": { p2: pay("2026-12-05T09:00:00+03:00", 1000) } },
  jars: { j1: { name: "Tatil", emoji: "🏖️", goal: 10000, ts: 1 } },
  jarTx: { j1: { x1: { who: "p1", amt: 2000, ts: ts("2026-12-10T10:00:00+03:00") }, x2: { who: "p2", amt: 1500, ts: ts("2026-12-11T10:00:00+03:00") } } }
};
async function homeApp(home){
  const server = clone(LEGACY_MIN);
  if(home) server.home = clone(home);
  const a = loadApp({ now: NOW, server, local: { hmCeleSeen: ["h1", "h2", "c1"] } });
  await a.settle();
  return a;
}
const NO_COMPARE = /fazla|daha çok|daha az|\bvs\b|kıyas|en çok ödeyen|yarış|kazandı|geride/i;
const tops = cards => clone(cards.map(c => c.top));

test("Yuvamız rewind kart sırası: giriş → toplam → odalar → taksit → kumbara → çeyiz → alkışlar → final", async () => {
  const a = await homeApp(FULL);
  const cards = a.ctx.rwHomeCards();
  assert.deepEqual(tops(cards), ["Yuvamız rewind", "Eve toplam", "Odalar", "Taksit yolculuğu", "Kumbara",
    "Buket'in çeyizi", "Buket'e alkış", "Ahmed'e alkış", "Birlikte"]);
  assert.equal(cards.find(c => c.top === "Eve toplam").num, 32000, "toplam yalnız ortak ürünler");
  assert.equal(cards[cards.length - 1].boom, true);
});

test("çeyiz kartı Buket'in emeğini anlatır: tutar, ürün, kendi ödediği taksit", async () => {
  const a = await homeApp(FULL);
  const c = a.ctx.rwHomeCards().find(x => x.top === "Buket'in çeyizi");
  const s = strip(c.h);
  assert.match(s, /3\.000/);
  assert.match(s, /Nevresim/);
  assert.match(s, /kendi/i);
  assert.doesNotMatch(s, /\/\s*3|taksidi ödendi/, "çeyiz taksiti takip edilmez");
});

test("alkış kartları simetrik: ikisi de kendi verisinden övülür, para ve kıyas yok", async () => {
  const a = await homeApp(FULL);
  const cards = a.ctx.rwHomeCards();
  const b = strip(cards.find(x => x.top === "Buket'e alkış").h);
  const h = strip(cards.find(x => x.top === "Ahmed'e alkış").h);
  for(const s of [b, h]){
    assert.doesNotMatch(s, NO_COMPARE);
    assert.doesNotMatch(s, /\d{1,3}\.\d{3}|TL|₺/, "övgüde tutar yok");
    assert.match(s, /2 ayın taksidini vaktinde/);
    assert.match(s, /[Kk]umbaraya 1 kez/);
  }
  assert.match(b, /Buket/);
  assert.match(h, /Ahmed/);
  assert.match(b, /çeyiz/i, "Buket'in kartında çeyiz emeği");
  assert.doesNotMatch(h, /çeyiz/i);
});

test("veri azken de iki tarafa sıcak yedek cümleler; çeyiz/kumbara/taksit kartı yoksa atlanır", async () => {
  const todo = { name: "Buzdolabı", room: "mutfak", status: "todo", price: 40000, inst: 1, ts: 1 };
  const a = await homeApp({ items: { t1: todo } });
  const cards = a.ctx.rwHomeCards();
  assert.deepEqual(tops(cards), ["Yuvamız rewind", "Eve toplam", "Odalar", "Buket'e alkış", "Ahmed'e alkış", "Birlikte"]);
  const b = strip(cards.find(x => x.top === "Buket'e alkış").h), h = strip(cards.find(x => x.top === "Ahmed'e alkış").h);
  assert.ok(b.length > 30 && h.length > 30);
  assert.doesNotMatch(b + h, NO_COMPARE);
});

test("ürün yoksa Yuvamız rewind'ı açılmaz, nazikçe söyler", async () => {
  const a = await homeApp(null);
  assert.equal(a.ctx.rwHomeCards(), null);
  a.ctx.rwHome();
  assert.ok(!a.el("rw").classList.contains("open"));
  assert.match(a.alerts[a.alerts.length - 1], /Yuvamız/);
});

test("Yuvamız'da rewind düğmesi var; açınca romantik müzik havasıyla başlar", async () => {
  const a = await homeApp(FULL);
  a.ctx.openHome();
  assert.match(a.html("hmTotal"), /rwHome\(\)/);
  a.ctx.rwHome();
  assert.ok(a.el("rw").classList.contains("open"));
  assert.equal(a.ctx.rw.mood, "love");
  assert.equal(a.ctx.rw.cards[0].top, "Yuvamız rewind");
});

test("Yuvamız rewind'ı salt okunur: veri bayt bayt aynı kalır", async () => {
  const a = await homeApp(FULL);
  const before = JSON.stringify(a.data());
  a.ctx.rwHomeCards();
  a.ctx.rwHome();
  a.ctx.rwClose();
  assert.equal(JSON.stringify(a.data()), before);
});
