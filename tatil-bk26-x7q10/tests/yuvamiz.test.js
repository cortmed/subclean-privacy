// 🏠 Yuvamız testleri. Çalıştırma (tatil-bk26-x7q10 klasöründen):  node --test tests/
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, strip, tl, ts, clone } = require("./harness");

const NOW = ts("2026-12-15T12:00:00+03:00");

// Küçük eski veri: Yuvamız işlemleri bunu asla değiştirmemeli.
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

const TV  = { name: "Televizyon", room: "salon",  status: "bought", price: 60000, inst: 9, firstMonth: "2026-12", ts: 1 };
const BUZ = { name: "Buzdolabı",  room: "mutfak", status: "bought", price: 30000, inst: 6, firstMonth: "2026-12", ts: 2 };

function near(a, b){ return Math.abs(a - b) < 0.01; }
function okNear(a, b, msg){ assert.ok(near(a, b), (msg || "") + " beklenen≈" + b + " gelen=" + a); }

async function homeApp(home, opts){
  const server = clone(LEGACY_MIN);
  if(home) server.home = clone(home);
  const a = loadApp(Object.assign({ now: NOW, server }, opts || {}));
  await a.settle();
  return a;
}

/* ---------------- Görev 1: hesap katmanı ---------------- */

test("hmAmt Türkçe tutarları okur", async () => {
  const a = await homeApp();
  const f = a.ctx.hmAmt;
  assert.equal(f("60.000"), 60000);
  assert.equal(f("6.666,67"), 6666.67);
  assert.equal(f("1.250,5"), 1250.5);
  assert.equal(f("60000"), 60000);
  assert.equal(f("12,5"), 12.5);
  assert.equal(f("1.234.567"), 1234567);
  assert.equal(f(" 4 000 "), 4000);
  assert.equal(f("x"), 0);
  assert.equal(f(""), 0);
});

test("ay yardımcıları", async () => {
  const a = await homeApp();
  assert.equal(a.ctx.hmMonth(NOW), "2026-12");
  assert.equal(a.ctx.hmAddM("2026-12", 1), "2027-01");
  assert.equal(a.ctx.hmAddM("2026-12", 8), "2027-08");
  assert.equal(a.ctx.hmAddM("2027-01", -1), "2026-12");
  assert.equal(a.ctx.hmMonthName("2027-08"), "Ağustos 2027");
});

test("taksit: TV 60.000/9 → aylık 6.666,67, kişi başı 3.333,33, son ay Ağustos 2027", async () => {
  const a = await homeApp({ items: { h1: TV } });
  const it = a.ctx.hmItems()[0];
  okNear(a.ctx.hmMonthly(it), 6666.67);
  okNear(a.ctx.hmShare("2026-12"), 3333.33);
  const ms = clone(a.ctx.hmItemMonths(it));
  assert.equal(ms.length, 9);
  assert.equal(ms[0], "2026-12");
  assert.equal(ms[8], "2027-08");
  assert.equal(a.ctx.hmDue("2027-09"), 0);
  assert.equal(a.ctx.hmDue("2026-11"), 0);
  assert.equal(a.ctx.hmTotals().lastMonth, "2027-08");
});

test("çoklu ürün ay toplamı ve Σ kişi payı × 2 = Σ taksit", async () => {
  const a = await homeApp({ items: { h1: TV, h2: BUZ } });
  okNear(a.ctx.hmDue("2026-12"), 11666.67);
  okNear(a.ctx.hmDue("2027-05"), 11666.67);
  okNear(a.ctx.hmDue("2027-06"), 6666.67);
  const months = clone(a.ctx.hmMonths());
  assert.equal(months[0], "2026-12");
  assert.equal(months[months.length - 1], "2027-08");
  const sum = months.reduce((s, m) => s + a.ctx.hmShare(m) * 2, 0);
  okNear(sum, 90000);
  const t = a.ctx.hmTotals();
  okNear(t.spent, 90000);
  okNear(t.remaining, 90000);
  okNear(t.paidPct, 0);
});

test("peşin ürün kendi ayında bir kez; alınacaklar hesaba girmez", async () => {
  const a = await homeApp({ items: {
    h1: { name: "Halı", room: "salon", status: "bought", price: 4000, inst: 1, firstMonth: "2026-12", ts: 1 },
    h2: { name: "Koltuk", room: "salon", status: "todo", price: 45000, ts: 2 }
  } });
  okNear(a.ctx.hmDue("2026-12"), 4000);
  assert.equal(a.ctx.hmDue("2027-01"), 0);
  const t = a.ctx.hmTotals();
  okNear(t.spent, 4000);
  okNear(t.todo, 45000);
  okNear(t.remaining, 4000);
});

test("kalan borç ödemeleri düşer ve eksiye inmez", async () => {
  const pays = { "2026-12": { p1: { ts: 1, amt: 5833.33 }, p2: { ts: 1, amt: 5833.34 } } };
  const a = await homeApp({ items: { h1: TV, h2: BUZ }, pays });
  okNear(a.ctx.hmTotals().remaining, 90000 - 11666.67);
  assert.equal(a.ctx.hmMState("2026-12"), "paid");
  // Buzdolabı silinmiş: Aralık'ta fazla ödeme var, borç eksiye inmez, ay "paid" kalır
  const b = await homeApp({ items: { h1: TV }, pays });
  okNear(b.ctx.hmTotals().remaining, 60000 - 6666.67);
  assert.equal(b.ctx.hmMState("2026-12"), "paid");
  assert.ok(b.ctx.hmTotals().remaining >= 0);
});

test("ay ve kişi durumları: paid / half / late / now / future", async () => {
  const a = await homeApp({ items: { h1: TV }, pays: { "2026-12": { p2: { ts: 1, amt: 3333.34 } } } });
  assert.equal(a.ctx.hmPState("2026-12", "p2"), "paid");
  assert.equal(a.ctx.hmPState("2026-12", "p1"), "none");
  assert.equal(a.ctx.hmMState("2026-12"), "half");
  assert.equal(a.ctx.hmMState("2027-01"), "future");
  const b = await homeApp({ items: { h1: TV }, pays: { "2026-12": { p1: { ts: 1, amt: 1000 } } } });
  assert.equal(b.ctx.hmPState("2026-12", "p1"), "half");
  assert.equal(b.ctx.hmMState("2026-12"), "half");
  const c = await homeApp({ items: { h1: TV } });
  assert.equal(c.ctx.hmMState("2026-12"), "now");
  c.setNow(ts("2027-01-15T12:00:00+03:00"));
  assert.equal(c.ctx.hmMState("2026-12"), "late");
  assert.equal(c.ctx.hmMState("2027-01"), "now");
  assert.equal(c.ctx.hmMState("2027-02"), "future");
});

test("ödenen taksit sayısı: ikisinin de ödediği aylar", async () => {
  const a = await homeApp({ items: { h1: TV }, pays: {
    "2026-12": { p1: { ts: 1, amt: 3333.34 }, p2: { ts: 1, amt: 3333.34 } },
    "2027-01": { p2: { ts: 1, amt: 3333.34 } }
  } });
  assert.equal(a.ctx.hmItemPaidCount(a.ctx.hmItems()[0]), 1);
});

test("bitiş sırası ve sonrası aylık pay", async () => {
  const a = await homeApp({ items: { h1: TV, h2: BUZ,
    h3: { name: "Halı", room: "salon", status: "bought", price: 4000, inst: 1, firstMonth: "2026-12", ts: 3 } } });
  const f = a.ctx.hmFinish();
  assert.equal(f.length, 2);
  assert.equal(f[0].item.name, "Buzdolabı");
  assert.equal(f[0].end, "2027-05");
  assert.equal(f[0].left, 6);
  okNear(f[0].leftAmt, 30000);
  assert.equal(f[1].item.name, "Televizyon");
  const as = a.ctx.hmAfterShare();
  assert.equal(as.month, "2027-06");
  okNear(as.from, 5833.33);
  okNear(as.to, 3333.33);
});

test("bozuk kayıtlar atlanır, NaN üretmez, veri değişmez", async () => {
  const home = { items: {
    a: { name: "", price: 5, status: "bought", inst: 1, firstMonth: "2026-12" },
    b: { name: "x", price: "abc", status: "bought" },
    c: { name: "y", price: 100, inst: 0, status: "bought", firstMonth: "2026-12" },
    d: { name: "z", price: 200, status: "bought", inst: 2, ts: NOW },
    e: { name: "w", price: 50, room: "uzay", status: "todo" },
    f: null
  }, pays: { "2026-12": { p1: { amt: "z" } } } };
  const a = await homeApp(home);
  const before = JSON.stringify(a.data().home);
  const items = a.ctx.hmItems();
  assert.deepEqual(clone(items.map(i => i.name)).sort(), ["w", "y", "z"]);
  const y = items.find(i => i.name === "y");
  assert.equal(y.inst, 1);
  const z = items.find(i => i.name === "z");
  assert.equal(z.firstMonth, "2026-12");
  assert.equal(items.find(i => i.name === "w").room, "diger");
  assert.equal(a.ctx.hmPaid("2026-12", "p1"), 0);
  const t = clone(a.ctx.hmTotals());
  for(const k of ["spent", "todo", "remaining", "paidPct"]) assert.ok(Number.isFinite(t[k]), k);
  okNear(t.spent, 300);
  assert.equal(JSON.stringify(a.data().home), before);
});

test("odalar: varsayılanlar + özel oda sırası", async () => {
  const a = await homeApp({ rooms: { r1: { name: "Balkon", emoji: "🌿", order: 1, ts: 1 } } });
  const ids = clone(a.ctx.hmRooms().map(r => r.id));
  assert.deepEqual(ids.slice(0, 6), ["salon", "mutfak", "yatak", "banyo", "antre", "diger"]);
  assert.equal(ids[6], "r1");
});
