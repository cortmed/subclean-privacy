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

/* ---------------- Görev 2: ana ekran ---------------- */

const HM_IDS = ["hmTotal", "hmStrip", "hmPeople", "hmFinish", "hmJars", "hmRoomsRow", "hmList"];
function hmAll(a){ return HM_IDS.map(id => a.html(id) || "").join(" "); }
function count(s, sub){ return s.split(sub).length - 1; }

test("başlıkta 🏠 düğmesi var; Yuvamız açılır ve kapanır", async () => {
  const { HTML } = require("./harness");
  assert.match(HTML, /onclick="openHome\(\)"[^>]*aria-label="Yuvamız"/);
  const a = await homeApp({ items: { h1: TV } });
  a.ctx.openHome();
  assert.ok(a.el("hm").classList.contains("open"));
  a.ctx.closeHome();
  assert.ok(!a.el("hm").classList.contains("open"));
});

test("toplam kartı ve kişi kutuları doğru (önce Buket)", async () => {
  const a = await homeApp({ items: { h1: TV, h2: BUZ,
    h3: { name: "Koltuk", room: "salon", status: "todo", price: 45000, ts: 3 } } });
  a.ctx.openHome();
  const top = strip(a.html("hmTotal"));
  assert.ok(top.includes(tl(90000)), top);
  assert.ok(top.includes("~45.000"), top);
  assert.ok(top.includes("Ağustos 2027"), top);
  const ppl = strip(a.html("hmPeople"));
  assert.ok(ppl.indexOf("Buket") > -1 && ppl.indexOf("Buket") < ppl.indexOf("Ahmed"), ppl);
  assert.equal(count(ppl, tl(5833.33)), 2, ppl);
  assert.equal(count(a.html("hmPeople"), "hmPay("), 2);
});

test("ay şeridi durum sınıfları; varsayılan seçili ay ödenmemiş en eski ay", async () => {
  const a = await homeApp({ items: { h1: TV }, pays: {
    "2026-12": { p1: { ts: 1, amt: 3333.34 }, p2: { ts: 1, amt: 3333.34 } },
    "2027-01": { p2: { ts: 1, amt: 3333.34 } } } });
  a.ctx.openHome();
  const s = a.html("hmStrip");
  assert.match(s, /class="mo paid[^"]*"[^>]*data-m="2026-12"/);
  assert.match(s, /class="mo half sel"[^>]*data-m="2027-01"/);
  assert.match(s, /class="mo future[^"]*"[^>]*data-m="2027-02"/);
  a.ctx.hmPick("2026-12");
  assert.match(a.html("hmStrip"), /class="mo paid sel"[^>]*data-m="2026-12"/);
  assert.match(a.html("hmPeople"), /hmUnpay\('2026-12','p2'\)/);
});

test("yarım ödenen kişi kutusu kalan tutarı ve tekrar Ödedim'i gösterir", async () => {
  const a = await homeApp({ items: { h1: TV, h2: BUZ }, pays: { "2026-12": { p1: { ts: 1, amt: 3333.34 } } } });
  a.ctx.openHome();
  const ppl = strip(a.html("hmPeople"));
  assert.ok(ppl.includes("2.500"), ppl);
  assert.match(a.html("hmPeople"), /hmPay\('2026-12','p1'\)/);
});

test("bitiş sırası kartı sıralı ve 'Hepsi bitiyor · Ağustos 2027'", async () => {
  const a = await homeApp({ items: { h1: TV, h2: BUZ } });
  a.ctx.openHome();
  const f = strip(a.html("hmFinish"));
  assert.ok(f.indexOf("Buzdolabı") > -1 && f.indexOf("Buzdolabı") < f.indexOf("Televizyon"), f);
  assert.ok(f.includes("Mayıs 2027") && f.includes("Hepsi bitiyor") && f.includes("Ağustos 2027"), f);
  assert.ok(f.includes("5.833") && f.includes("3.333"), f);
});

test("oda süzgeci listeyi süzer, alınacak fiyatı ~ önekli", async () => {
  const a = await homeApp({ items: { h1: TV, h2: BUZ,
    h3: { name: "Bulaşık makinesi", room: "mutfak", status: "todo", price: 22000, ts: 3, note: "sessiz olsun" } } });
  a.ctx.openHome();
  const rooms = strip(a.html("hmRoomsRow"));
  assert.ok(rooms.includes("Tümü") && rooms.includes("Salon") && rooms.includes("Mutfak"), rooms);
  assert.ok(!rooms.includes("Banyo"), "boş oda gösterilmez");
  a.ctx.hmRoom("mutfak");
  const l = strip(a.html("hmList"));
  assert.ok(l.includes("Buzdolabı") && l.includes("Bulaşık makinesi"), l);
  assert.ok(!l.includes("Televizyon"), l);
  assert.ok(l.includes("~22.000") && l.includes("sessiz olsun") && l.includes("0/6"), l);
});

test("boş durum daveti; kıyas dili, NaN ve undefined yok", async () => {
  const e = await homeApp();
  e.ctx.openHome();
  assert.ok(strip(e.html("hmTotal")).includes("İlk ürününüzü ekleyin"));
  const a = await homeApp({ items: { h1: TV, h2: BUZ, h9: { name: "q", price: 10, status: "bought", inst: 0 } },
    pays: { "2026-12": { p2: { ts: 1, amt: 100 } } } });
  a.ctx.openHome();
  for(const x of [hmAll(e), hmAll(a)]){
    assert.doesNotMatch(x, /NaN|undefined|null|\bvs\b|daha çok|fazla ödemiş|adil/);
  }
});

test("Yuvamız açıkken op sonrası ekran güncellenir; eski veri değişmez", async () => {
  const a = await homeApp({ items: { h1: TV } });
  const before = clone({ trips: a.fb.server.app.trips, events: a.fb.server.app.events, bohca: a.fb.server.app.bohca, activeTrip: a.fb.server.app.activeTrip });
  a.ctx.openHome();
  a.ctx.op("home/items/h2", clone(BUZ));
  await a.settle();
  assert.ok(strip(a.html("hmTotal")).includes(tl(90000)));
  const s = a.fb.server.app;
  assert.deepEqual(clone({ trips: s.trips, events: s.events, bohca: s.bohca, activeTrip: s.activeTrip }), before);
});

/* ---------------- Görev 3: ürün ekle / düzenle ---------------- */

function homeItemsOf(a){ return clone((a.fb.server.app.home || {}).items || {}); }
function fillItem(a, f){
  if(f.status) a.ctx.hmSetStatus(f.status);
  if(f.name !== undefined) a.el("iName").value = f.name;
  if(f.price !== undefined) a.el("iPrice").value = f.price;
  if(f.inst !== undefined) a.el("iInst").value = String(f.inst);
  if(f.month !== undefined) a.el("iMonth").value = f.month;
  if(f.note !== undefined) a.el("iNote").value = f.note;
  if(f.room) a.ctx.hmSetRoom(f.room);
}

test("ürün ekleme: '60.000' + 9 taksit → doğru kayıt ve canlı hesap", async () => {
  const a = await homeApp();
  a.ctx.openHome();
  a.ctx.openItem();
  assert.ok(a.el("sheet-item").classList.contains("open"));
  fillItem(a, { status: "bought", name: "Televizyon", price: "60.000", inst: 9, month: "2026-12", note: "garanti 2 yıl" });
  a.ctx.itemCalc();
  const c = strip(a.html("iCalc"));
  assert.ok(c.includes("6.666,67") && c.includes("3.333,33") && c.includes("Ağustos 2027"), c);
  a.ctx.saveItem();
  await a.settle();
  const items = Object.values(homeItemsOf(a));
  assert.equal(items.length, 1);
  const it = items[0];
  assert.equal(it.name, "Televizyon"); assert.equal(it.price, 60000); assert.equal(it.inst, 9);
  assert.equal(it.firstMonth, "2026-12"); assert.equal(it.status, "bought"); assert.equal(it.room, "salon");
  assert.equal(it.note, "garanti 2 yıl");
  assert.ok(it.ts >= NOW && it.boughtTs >= NOW);
  assert.ok(!a.el("sheet-item").classList.contains("open"));
  assert.ok(strip(a.html("hmTotal")).includes(tl(60000)));
});

test("ay seçici bu aydan başlar, geçmiş ay sunmaz", async () => {
  const a = await homeApp();
  a.ctx.openItem();
  const vals = [...a.html("iMonth").matchAll(/value="(\d{4}-\d{2})"/g)].map(m => m[1]);
  assert.equal(vals[0], "2026-12");
  assert.ok(!vals.includes("2026-11"));
  assert.ok(vals.length >= 12);
});

test("alınacak ürün: taksit alanları gizli; tik → Aldık modunda açılır, tahmini fiyat dolu", async () => {
  const a = await homeApp();
  a.ctx.openItem();
  fillItem(a, { status: "todo", name: "Koltuk", price: "45000", room: "salon" });
  assert.equal(a.el("iBoughtOnly").style.display, "none");
  a.ctx.saveItem();
  await a.settle();
  const [id, rec] = Object.entries(homeItemsOf(a))[0];
  assert.equal(rec.status, "todo");
  assert.equal(rec.firstMonth, undefined);
  a.ctx.toggleItem(id);
  assert.ok(a.el("sheet-item").classList.contains("open"));
  assert.match(a.html("iStatus"), /class="sel"[^>]*>✓ Aldık/);
  assert.equal(a.el("iPrice").value, "45.000");
  fillItem(a, { inst: 3, month: "2027-01" });
  a.ctx.saveItem();
  await a.settle();
  const r2 = homeItemsOf(a)[id];
  assert.equal(r2.status, "bought"); assert.equal(r2.inst, 3); assert.equal(r2.firstMonth, "2027-01");
  assert.equal(r2.ts, rec.ts);
  okNear(a.ctx.hmDue("2027-01"), 15000);
});

test("düzenleme ts ve dosyaları korur; alındı → alınacak onaylı; silme onaylı", async () => {
  const a = await homeApp({ items: { h1: Object.assign(clone(TV), { files: { f1: true } }) } });
  a.ctx.openItem("h1");
  assert.equal(a.el("iName").value, "Televizyon");
  assert.equal(a.el("iInst").value, "9");
  fillItem(a, { name: "Televizyon 65\"", price: "62.000" });
  a.ctx.saveItem();
  await a.settle();
  let r = homeItemsOf(a).h1;
  assert.equal(r.name, "Televizyon 65\""); assert.equal(r.price, 62000); assert.equal(r.ts, 1);
  assert.deepEqual(r.files, { f1: true });
  a.ctx.__confirm = false;
  a.ctx.toggleItem("h1");
  await a.settle();
  assert.equal(homeItemsOf(a).h1.status, "bought");
  a.ctx.__confirm = true;
  a.ctx.toggleItem("h1");
  await a.settle();
  r = homeItemsOf(a).h1;
  assert.equal(r.status, "todo"); assert.equal(r.inst, 9); assert.equal(r.firstMonth, "2026-12");
  assert.equal(a.ctx.hmTotals().spent, 0);
  assert.equal(a.ctx.hmTotals().remaining, 0);
  a.ctx.openItem("h1");
  a.ctx.__confirm = false;
  a.ctx.delItem();
  await a.settle();
  assert.ok(homeItemsOf(a).h1);
  a.ctx.__confirm = true;
  a.ctx.delItem();
  await a.settle();
  assert.equal(homeItemsOf(a).h1, undefined);
});

test("geçersiz ad veya fiyat kaydedilmez", async () => {
  const a = await homeApp();
  a.ctx.openItem();
  fillItem(a, { status: "bought", name: "  ", price: "1000" });
  a.ctx.saveItem();
  fillItem(a, { name: "Lamba", price: "abc" });
  a.ctx.saveItem();
  await a.settle();
  assert.equal(a.alerts.length, 2);
  assert.equal(Object.keys(homeItemsOf(a)).length, 0);
  assert.ok(a.el("sheet-item").classList.contains("open"));
});

/* ---------------- Görev 4: Ödedim ve kutlama ---------------- */

test("tek kişi öder → ay yarım + küçük kutlama; ikisi öder → ödendi + tam ekran kutlama", async () => {
  const a = await homeApp({ items: { h1: TV, h2: BUZ } });
  a.ctx.openHome();
  a.ctx.hmPay("2026-12", "p2");
  await a.settle();
  const w = a.fb.writes[a.fb.writes.length - 1];
  assert.equal(w.path, "app/home/pays/2026-12/p2");
  okNear(w.value.amt, 5833.33);
  assert.ok(w.value.ts >= NOW);
  assert.equal(a.ctx.hmMState("2026-12"), "half");
  assert.match(a.text("toast"), /Buket kendi payını ödedi 💕 sıra Ahmed'de/);
  assert.ok(!a.el("hmCele").classList.contains("open"));
  a.ctx.hmPay("2026-12", "p1");
  await a.settle();
  assert.equal(a.fb.writes[a.fb.writes.length - 1].path, "app/home/pays/2026-12/p1");
  assert.equal(a.ctx.hmMState("2026-12"), "paid");
  assert.ok(a.el("hmCele").classList.contains("open"));
  assert.match(a.text("hmCeTitle"), /Aralık 2026 tamam/);
  assert.ok(a.text("hmCeRest").includes(tl(90000 - 11666.67)), a.text("hmCeRest"));
  assert.match(a.html("hmPeople"), /hmUnpay\('2026-12','p2'\)/);
});

test("Ahmed önce öderse sıra Buket'te", async () => {
  const a = await homeApp({ items: { h1: TV } });
  a.ctx.hmPay("2026-12", "p1");
  assert.match(a.text("toast"), /Ahmed kendi payını ödedi 💕 sıra Buket'te/);
});

test("ödenmiş aya yeni taksit eklenince yarım olur, ikinci Ödedim tamamlar", async () => {
  const a = await homeApp({ items: { h1: TV } });
  a.ctx.hmPay("2026-12", "p1"); a.ctx.hmPay("2026-12", "p2");
  await a.settle();
  a.ctx.closeHmCele && a.ctx.closeHmCele();
  assert.equal(a.ctx.hmMState("2026-12"), "paid");
  a.ctx.op("home/items/h2", clone(BUZ));
  await a.settle();
  assert.equal(a.ctx.hmPState("2026-12", "p1"), "half");
  assert.equal(a.ctx.hmMState("2026-12"), "half");
  okNear(a.ctx.hmTotals().remaining, 90000 - 6666.67);
  a.ctx.hmPay("2026-12", "p1");
  await a.settle();
  okNear(a.ctx.hmPaid("2026-12", "p1"), 5833.33);
  assert.equal(a.ctx.hmPState("2026-12", "p1"), "paid");
});

test("Ödedim geri alma onaylı; reddedilirse değişmez", async () => {
  const a = await homeApp({ items: { h1: TV }, pays: { "2026-12": { p2: { ts: 1, amt: 3333.34 } } } });
  a.ctx.__confirm = false;
  a.ctx.hmUnpay("2026-12", "p2");
  await a.settle();
  assert.equal(a.ctx.hmPState("2026-12", "p2"), "paid");
  a.ctx.__confirm = true;
  a.ctx.hmUnpay("2026-12", "p2");
  await a.settle();
  assert.equal(a.ctx.hmPState("2026-12", "p2"), "none");
  assert.match(a.confirms[a.confirms.length - 1], /Aralık 2026.*Buket/);
});

test("geçmiş ödenmemiş ay kırmızı kalır ve varsayılan seçili ay olur", async () => {
  const a = await homeApp({ items: { h1: TV } });
  a.setNow(ts("2027-01-15T12:00:00+03:00"));
  a.ctx.openHome();
  assert.match(a.html("hmStrip"), /class="mo late sel"[^>]*data-m="2026-12"/);
  assert.match(a.html("hmStrip"), /class="mo now"[^>]*data-m="2027-01"/);
});

test("reduced motion: kutlama konfetisiz ama metin aynı", async () => {
  const a = await homeApp({ items: { h1: TV } });
  a.ctx.matchMedia = () => ({ matches: true });
  let n = 0; const orig = a.ctx.confetti; a.ctx.confetti = function(){ n++; };
  a.ctx.hmPay("2026-12", "p1"); a.ctx.hmPay("2026-12", "p2");
  assert.equal(n, 0);
  assert.ok(a.el("hmCele").classList.contains("open"));
  a.ctx.matchMedia = () => ({ matches: false });
  a.ctx.hmUnpay("2026-12", "p2"); a.ctx.hmPay("2026-12", "p2");
  assert.equal(n, 0);   // tam ekran konfeti artık yok; yerine küçük Ödedim anı (kutlama.test.js)
  assert.ok(a.el("hmCele").classList.contains("open"));
  a.ctx.confetti = orig;
});

/* ---------------- Görev 5: kumbara verisi ---------------- */

const DEC = ts("2026-12-05T12:00:00+03:00"), NOV = ts("2026-11-20T12:00:00+03:00");
const JARS = {
  j1: { name: "Kenara", emoji: "🫙", goal: 0, ts: 1 },
  j2: { name: "Bulaşık makinesi", emoji: "🍽️", goal: 22000, itemId: "h3", ts: 2 }
};
const BULASIK = { name: "Bulaşık makinesi", room: "mutfak", status: "todo", price: 22000, ts: 3 };
function jarHome(bal2, extra){
  return Object.assign({ jars: clone(JARS), items: { h3: clone(BULASIK) },
    jarTx: bal2 ? { j2: { x1: { who: "p2", amt: bal2, ts: DEC } } } : {} }, extra || {});
}
function txOf(a, j){ return Object.values(clone(((a.fb.server.app.home || {}).jarTx || {})[j] || {})); }

test("kumbaraya at / çek: bakiye, çekme bakiyeyi aşamaz, 0 ve eksi reddedilir", async () => {
  const a = await homeApp(jarHome());
  a.ctx.openJar("j1");
  assert.ok(a.el("kb").classList.contains("open"));
  a.ctx.jarPut("p2", 1500);
  a.ctx.jarPut("p1", 5000);
  await a.settle();
  assert.equal(a.ctx.hmJarBal("j1"), 6500);
  assert.match(a.fb.writes[a.fb.writes.length - 1].path, /^app\/home\/jarTx\/j1\/x\d+$/);
  a.ctx.jarTake(10000);
  assert.match(a.alerts[a.alerts.length - 1], /o kadar yok/);
  a.ctx.jarTake(2000);
  await a.settle();
  assert.equal(a.ctx.hmJarBal("j1"), 4500);
  const tx = a.ctx.hmJarTx("j1");
  assert.equal(tx[0].amt, -2000); assert.equal(tx[0].who, "p2");
  const n = a.alerts.length;
  a.ctx.jarPut("p2", 0); a.ctx.jarPut("p2", -5); a.ctx.jarTake(0);
  assert.equal(a.alerts.length, n + 3);
  assert.equal(a.ctx.hmJarBal("j1"), 4500);
  assert.ok(strip(a.html("kbTot")).includes("4.500"));
  assert.match(strip(a.html("kbHist")), /Buket.*−2\.000/);
});

test("hedef kutlaması geçişte tam bir kez", async () => {
  const a = await homeApp(jarHome());
  a.ctx.openJar("j2");
  a.ctx.jarPut("p2", 20000); a.runTimeouts();
  assert.ok(!a.el("kbCele").classList.contains("open"));
  assert.match(strip(a.html("kbSub")), /Hedefe 2\.000 ₺ kaldı, %91 doldu/);
  a.ctx.jarPut("p1", 2000); a.runTimeouts();
  assert.ok(a.el("kbCele").classList.contains("open"));
  assert.match(strip(a.html("kbSub")), /Hedefe ulaştınız/);
  a.ctx.closeKbCele();
  a.ctx.jarPut("p1", 500); a.runTimeouts();
  assert.ok(!a.el("kbCele").classList.contains("open"));
});

test("hedefsiz kumbara: 'Hedef yok' ve sadece bu ayın girişleri", async () => {
  const a = await homeApp(jarHome(0, { jarTx: { j1: {
    x1: { who: "p1", amt: 1000, ts: NOV }, x2: { who: "p2", amt: 500, ts: DEC }, x3: { who: "p2", amt: -200, ts: DEC }, x4: { who: "p2", amt: "bozuk", ts: DEC } } } }));
  a.ctx.openJar("j1");
  assert.equal(a.ctx.hmJarBal("j1"), 1300);
  assert.match(strip(a.html("kbSub")), /Hedef yok.*Bu ay \+500 ₺/);
  assert.equal(a.ctx.hmJarTx("j1").length, 3);
});

test("kumbaradan alma: fiyat = bakiye → kumbara arşiv, taksit yok, harcamaya tam fiyat", async () => {
  const a = await homeApp(jarHome(22000));
  a.ctx.openJar("j2");
  a.ctx.jarBuy();
  assert.ok(a.el("sheet-item").classList.contains("open"));
  assert.match(a.html("iStatus"), /class="sel"[^>]*>✓ Aldık/);
  assert.equal(a.el("iPrice").value, "22.000");
  a.ctx.itemCalc();
  assert.match(strip(a.html("iCalc")), /Kumbaradan 22\.000 TL/);
  a.ctx.saveItem();
  await a.settle();
  const it = homeItemsOf(a).h3;
  assert.equal(it.status, "bought"); assert.equal(it.jarId, "j2"); assert.equal(it.jarCover, 22000);
  assert.equal(a.ctx.hmMonths().length, 0);
  assert.equal(a.ctx.hmTotals().spent, 22000);
  assert.equal(a.ctx.hmJarBal("j2"), 0);
  assert.equal(a.data().home.jars.j2.archived, true);
  assert.ok(txOf(a, "j2").some(t => t.amt === -22000 && /Bulaşık makinesi alındı/.test(t.note)));
});

test("fiyat > bakiye → kalan taksitlenir (30.000, bakiye 22.000, 2 taksit → aylık 4.000)", async () => {
  const a = await homeApp(jarHome(22000));
  a.ctx.openJar("j2");
  a.ctx.jarBuy();
  fillItem(a, { price: "30.000", inst: 2, month: "2026-12" });
  a.ctx.itemCalc();
  const c = strip(a.html("iCalc"));
  assert.ok(c.includes("22.000") && c.includes("4.000"), c);
  a.ctx.saveItem();
  await a.settle();
  assert.equal(homeItemsOf(a).h3.jarCover, 22000);
  okNear(a.ctx.hmDue("2026-12"), 4000);
  okNear(a.ctx.hmTotals().remaining, 8000);
  assert.equal(a.ctx.hmTotals().spent, 30000);
  assert.equal(a.data().home.jars.j2.archived, true);
});

test("bakiye > fiyat → sadece fiyat çekilir, kumbara açık kalır", async () => {
  const a = await homeApp(jarHome(25000));
  a.ctx.openJar("j2");
  a.ctx.jarBuy();
  a.ctx.saveItem();
  await a.settle();
  assert.equal(homeItemsOf(a).h3.jarCover, 22000);
  assert.equal(a.ctx.hmJarBal("j2"), 3000);
  assert.ok(!a.data().home.jars.j2.archived);
});

test("kumbaradan alınan ürün alınacağa dönünce veya silinince kumbaraya iade", async () => {
  const a = await homeApp(jarHome(22000));
  a.ctx.openJar("j2"); a.ctx.jarBuy(); a.ctx.saveItem();
  await a.settle();
  a.ctx.toggleItem("h3");
  await a.settle();
  const it = homeItemsOf(a).h3;
  assert.equal(it.status, "todo"); assert.equal(it.jarId, undefined); assert.equal(it.jarCover, undefined);
  assert.equal(a.ctx.hmJarBal("j2"), 22000);
  assert.ok(!a.data().home.jars.j2.archived);
  assert.ok(txOf(a, "j2").some(t => t.amt === 22000 && /iade/.test(t.note)));
  // tekrar al, sonra sil
  a.ctx.openJar("j2"); a.ctx.jarBuy(); a.ctx.saveItem();
  await a.settle();
  assert.equal(a.ctx.hmJarBal("j2"), 0);
  a.ctx.openItem("h3"); a.ctx.delItem();
  await a.settle();
  assert.equal(homeItemsOf(a).h3, undefined);
  assert.equal(a.ctx.hmJarBal("j2"), 22000);
});

test("bağlı ürün yoksa kumbara adı ve bakiyesiyle yeni ürün açılır", async () => {
  const a = await homeApp(jarHome(0, { jarTx: { j1: { x1: { who: "p1", amt: 7000, ts: DEC } } } }));
  a.ctx.openJar("j1"); a.ctx.jarBuy();
  assert.equal(a.el("iName").value, "Kenara");
  assert.equal(a.el("iPrice").value, "7.000");
  fillItem(a, { name: "Kahve makinesi" });
  a.ctx.saveItem();
  await a.settle();
  const it = Object.values(homeItemsOf(a)).find(i => i.name === "Kahve makinesi");
  assert.equal(it.jarId, "j1"); assert.equal(it.jarCover, 7000);
});

test("yeni kumbara, düzenleme ve arşiv: raftan kalkar, geçmiş durur", async () => {
  const a = await homeApp(jarHome(5000));
  a.ctx.openJarNew();
  a.el("jName").value = "  "; a.ctx.saveJar();
  assert.match(a.alerts[a.alerts.length - 1], /ad/i);
  a.el("jName").value = "Balayı"; a.el("jEmoji").value = "✈️"; a.el("jGoal").value = "60.000";
  a.ctx.saveJar();
  await a.settle();
  const [id, j] = Object.entries(clone(a.data().home.jars)).find(([, v]) => v.name === "Balayı");
  assert.equal(j.goal, 60000); assert.equal(j.emoji, "✈️");
  assert.ok(a.el("kb").classList.contains("open"));
  assert.ok(strip(a.html("kbShelf")).includes("Balayı"));
  a.ctx.openJarNew(id);
  assert.equal(a.el("jGoal").value, "60.000");
  a.el("jGoal").value = ""; a.ctx.saveJar();
  await a.settle();
  assert.equal(a.data().home.jars[id].goal, 0);
  a.ctx.openJar("j2");
  a.ctx.jarArchive();
  await a.settle();
  assert.ok(!a.ctx.hmJars().some(x => x.id === "j2"));
  assert.ok(a.ctx.hmJars(true).some(x => x.id === "j2"));
  assert.equal(a.ctx.hmJarTx("j2").length, 1);
  assert.ok(!strip(a.html("kbShelf")).includes("Bulaşık"));
});

test("ana ekranda kumbara şeridi ve 'Kumbarada' toplamı", async () => {
  const a = await homeApp(jarHome(14500, { items: { h1: clone(TV), h3: clone(BULASIK) },
    jarTx: { j1: { x1: { who: "p1", amt: 3000, ts: DEC } }, j2: { x1: { who: "p2", amt: 14500, ts: DEC } } } }));
  a.ctx.openHome();
  const top = strip(a.html("hmTotal"));
  assert.match(top, /Kumbarada 17\.500/);
  const jars = strip(a.html("hmJars"));
  assert.ok(jars.includes("Kenara") && jars.includes("Bulaşık makinesi") && jars.includes("Yeni kumbara"), jars);
  assert.match(a.html("hmJars"), /openJar\('j2'\)/);
});

/* ---------------- Görev 6: kumbara fiziği ---------------- */

function kbWeight(a){
  return a.ctx.kb.bodies.filter(b => !b.leaving).reduce((s, b) => s + a.ctx.KB_SPR_W[b.t], 0) + a.ctx.kb.pending;
}

test("kumbara canvas/rAF olmadan çökmez; para ağırlığı bakiyeyle orantılı", async () => {
  const a = await homeApp(jarHome(22000));
  a.ctx.openJar("j2");
  assert.ok(Math.abs(a.ctx.kb.unit - 22000 / 92) < 0.01);
  assert.ok(Math.abs(kbWeight(a) - 92) <= 1.5, "ağırlık " + kbWeight(a));
  a.ctx.jarPut("p2", 2390); a.runTimeouts();
  assert.ok(Math.abs(kbWeight(a) - (24390 / a.ctx.kb.unit)) <= 1.5, "ağırlık " + kbWeight(a));
  a.ctx.jarTake(12000);
  assert.ok(Math.abs(kbWeight(a) - (12390 / a.ctx.kb.unit)) <= 1.5, "ağırlık " + kbWeight(a));
  // tüm paralar kavanozun içinde kalır
  for(const b of a.ctx.kb.bodies.filter(b => !b.leaving)){
    assert.ok(b.y <= a.ctx.KB_GEO.BOT && b.y > a.ctx.KB_GEO.NECK_T - 60, "y " + b.y);
    assert.ok(Math.abs(b.x - a.ctx.KB_GEO.CX) <= a.ctx.KB_GEO.BODY_HW + 1, "x " + b.x);
  }
});

test("ilgisiz veri değişince kumbara yeniden kurulmaz", async () => {
  const a = await homeApp(jarHome(14500));
  a.ctx.openJar("j2");
  const arr = a.ctx.kb.bodies, n = arr.length, first = arr[0];
  a.ctx.op("home/items/h1", clone(TV));
  await a.settle();
  assert.equal(a.ctx.kb.bodies.length, n);
  assert.equal(a.ctx.kb.bodies[0], first);
  // başka telefondan para gelirse paralar eklenir, sıfırlanmaz
  a.ctx.op("home/jarTx/j2/xuzak", { who: "p1", amt: 2390, ts: DEC });
  await a.settle(); a.runTimeouts();
  assert.ok(a.ctx.kb.bodies.includes(first));
  assert.ok(Math.abs(kbWeight(a) - 16890 / a.ctx.kb.unit) <= 1.5);
});

test("kumbara değişince veya hedef değişince yeniden dolar", async () => {
  const a = await homeApp(jarHome(14500, { jarTx: { j1: { x1: { who: "p1", amt: 3000, ts: DEC } }, j2: { x1: { who: "p2", amt: 14500, ts: DEC } } } }));
  a.ctx.openJar("j2");
  a.ctx.openJar("j1");
  assert.equal(a.ctx.kb.jarId, "j1");
  assert.ok(Math.abs(kbWeight(a) - 3000 / 250) <= 1.5);
});

function kbInside(a){
  const g = a.ctx.KB_GEO;
  return a.ctx.kb.bodies.filter(b => !b.leaving).every(b => b.y <= g.BOT && b.y >= g.NECK_T - 10 &&
    Math.abs(b.x - g.CX) <= a.ctx.kbHw(Math.min(b.y, g.BOT)) + 1);
}
test("büyük bakiye kavanozu taşırmaz (hedefsiz ve hedefin çok üstü)", async () => {
  for(let r = 0; r < 5; r++){
    const a = await homeApp(jarHome(0, { jarTx: { j1: { x1: { who: "p1", amt: 1000000, ts: DEC } } } }));
    a.ctx.openJar("j1");
    assert.ok(kbWeight(a) <= 116, "ağırlık " + kbWeight(a));
    assert.ok(kbInside(a), "paralar kavanoz dışında");
    a.ctx.jarPut("p1", 400000); a.runTimeouts();
    assert.ok(kbWeight(a) <= 120, "ağırlık " + kbWeight(a));
    assert.ok(kbInside(a), "paralar kavanoz dışında (2)");
    const b = await homeApp(jarHome(66000));
    b.ctx.openJar("j2");
    assert.ok(kbWeight(b) <= 116 && kbInside(b), "hedefli taşma " + kbWeight(b));
  }
});

test("animasyonlu modda paralar sırayla düşer; reduced motion'da anında yerleşir", async () => {
  const a = await homeApp(jarHome(5000));
  a.ctx.requestAnimationFrame = () => 0;
  a.ctx.openJar("j2");
  const w0 = kbWeight(a);
  a.ctx.jarPut("p2", 5000);
  assert.ok(a.ctx.kb.pending > 0, "bekleyen para olmalı");
  a.runTimeouts();
  assert.equal(a.ctx.kb.pending, 0);
  assert.ok(kbWeight(a) > w0);
  a.ctx.matchMedia = () => ({ matches: true });
  a.ctx.jarPut("p2", 5000);
  assert.equal(a.ctx.kb.pending, 0);
  assert.ok(Math.abs(kbWeight(a) - 15000 / a.ctx.kb.unit) <= 1.5);
});

test("kumbara kapanınca döngü durur, salla çökmez", async () => {
  const a = await homeApp(jarHome(5000));
  a.ctx.openJar("j2");
  a.ctx.kbShake();
  a.ctx.closeJar();
  assert.equal(a.ctx.kb.running, false);
  assert.ok(!a.el("kb").classList.contains("open"));
});

/* ---------------- Görev 7: fiş / fatura fotoğrafları ---------------- */

const IMG = { name: "fis.jpg", type: "image/jpeg", size: 2400000 };
function fakeDownscale(a){ a.ctx.downscale = () => Promise.resolve("data:image/jpeg;base64,QUJD"); }
function filesOf(a){ return clone(a.fb.server.files || {}); }

test("fotoğraf files/ altına gider; app/ altına base64 girmez; meta ve bağlantı yazılır", async () => {
  const a = await homeApp({ items: { h1: clone(TV) } });
  fakeDownscale(a);
  a.ctx.openItem("h1");
  a.ctx.hmAddFiles({ files: [IMG], value: "x" });
  await a.settle();
  const fs = filesOf(a), ids = Object.keys(fs);
  assert.equal(ids.length, 1);
  const fid = ids[0];
  assert.match(fs[fid].data, /^data:image\/jpeg;base64,/);
  assert.equal(fs[fid].type, "image/jpeg");
  assert.doesNotMatch(JSON.stringify(a.fb.server.app), /base64/);
  const meta = a.fb.server.app.home.fileMeta[fid];
  assert.equal(meta.item, "h1"); assert.equal(meta.name, "fis.jpg"); assert.equal(meta.type, "image/jpeg");
  assert.equal(a.fb.server.app.home.items.h1.files[fid], true);
  assert.ok(strip(a.html("iFilesBox")).includes("fis.jpg"));
  // görüntüleme: indirir ve tam ekran gösterir
  a.ctx.hmViewFile(fid);
  await a.settle();
  assert.ok(a.el("hmView").classList.contains("open"));
  assert.match(a.el("hmViewImg").src, /^data:image\/jpeg/);
});

test("çevrimdışı veya yerel modda: 'İnternet gerekli', hiçbir şey yazılmaz", async () => {
  const a = await homeApp({ items: { h1: clone(TV) } }, { connected: false });
  fakeDownscale(a);
  a.ctx.openItem("h1");
  a.ctx.hmAddFiles({ files: [IMG] });
  await a.settle();
  assert.match(a.text("toast"), /İnternet gerekli/);
  assert.deepEqual(filesOf(a), {});
  assert.equal((a.data().home || {}).fileMeta, undefined);
  const b = await homeApp({ items: { h1: clone(TV) } }, { noFirebase: true });
  b.ctx.openItem("h1");
  b.ctx.hmAddFiles({ files: [IMG] });
  assert.match(b.text("toast"), /İnternet gerekli/);
});

test("Firebase izin hatası anlaşılır mesaj verir, meta yazılmaz", async () => {
  const a = await homeApp({ items: { h1: clone(TV) } }, { filesError: "PERMISSION_DENIED" });
  fakeDownscale(a);
  a.ctx.openItem("h1");
  a.ctx.hmAddFiles({ files: [IMG] });
  await a.settle();
  assert.match(a.alerts[a.alerts.length - 1], /files izni/);
  assert.equal((a.data().home || {}).fileMeta, undefined);
  assert.deepEqual(clone(a.data().home.items.h1.files || {}), {});
});

test("PDF: 2 MB üstü reddedilir, küçüğü olduğu gibi yüklenir; başka tür reddedilir", async () => {
  const a = await homeApp({ items: { h1: clone(TV) } });
  a.ctx.openItem("h1");
  a.ctx.hmAddFiles({ files: [{ name: "fatura.pdf", type: "application/pdf", size: 3 * 1024 * 1024, dataUrl: "data:application/pdf;base64,QQ==" }] });
  await a.settle();
  assert.match(a.alerts[a.alerts.length - 1], /PDF çok büyük/);
  assert.deepEqual(filesOf(a), {});
  a.ctx.hmAddFiles({ files: [{ name: "fatura.pdf", type: "application/pdf", size: 120000, dataUrl: "data:application/pdf;base64,QQ==" }] });
  await a.settle();
  const fs = Object.values(filesOf(a));
  assert.equal(fs.length, 1);
  assert.equal(fs[0].type, "application/pdf");
  a.ctx.hmAddFiles({ files: [{ name: "x.zip", type: "application/zip", size: 10 }] });
  await a.settle();
  assert.match(a.alerts[a.alerts.length - 1], /fotoğraf veya PDF/);
});

test("dosya silme: files/, meta ve bağlantı kalkar; ürün silinince dosyaları da gider", async () => {
  const a = await homeApp({ items: { h1: clone(TV) } });
  fakeDownscale(a);
  a.ctx.openItem("h1");
  a.ctx.hmAddFiles({ files: [IMG, Object.assign({}, IMG, { name: "fis2.jpg" })] });
  await a.settle();
  const [f1, f2] = Object.keys(filesOf(a));
  a.ctx.hmDelFile("h1", f1);
  await a.settle();
  assert.equal(filesOf(a)[f1], undefined);
  assert.equal(a.fb.server.app.home.fileMeta[f1], undefined);
  assert.equal((a.fb.server.app.home.items.h1.files || {})[f1], undefined);
  a.ctx.openItem("h1"); a.ctx.delItem();
  await a.settle();
  assert.deepEqual(filesOf(a), {});
  assert.equal((a.fb.server.app.home || {}).fileMeta, undefined);
  assert.ok(f2);
});

test("yeni ürünün bekleyen dosyaları kayıttan sonra yüklenir", async () => {
  const a = await homeApp();
  fakeDownscale(a);
  a.ctx.openItem();
  fillItem(a, { status: "bought", name: "Koltuk", price: "45.000", inst: 6, month: "2026-12" });
  a.ctx.hmAddFiles({ files: [IMG] });
  await a.settle();
  assert.deepEqual(filesOf(a), {});
  assert.ok(strip(a.html("iFilesBox")).includes("fis.jpg"));
  a.ctx.saveItem();
  await a.settle();
  const [id, it] = Object.entries(homeItemsOf(a))[0];
  const fids = Object.keys(it.files || {});
  assert.equal(fids.length, 1);
  assert.equal(a.fb.server.app.home.fileMeta[fids[0]].item, id);
  assert.ok(filesOf(a)[fids[0]]);
});

test("yedek ekranında fotoğrafların yedeğe girmediği yazılı; yedek dosyasında base64 yok", async () => {
  const { HTML } = require("./harness");
  assert.match(HTML, /Fiş fotoğrafları yedeğe dahil değildir/);
  const a = await homeApp({ items: { h1: clone(TV) } });
  fakeDownscale(a);
  a.ctx.openItem("h1");
  a.ctx.hmAddFiles({ files: [IMG] });
  await a.settle();
  a.ctx.downloadBackup();
  const backup = a.downloads[a.downloads.length - 1];
  assert.doesNotMatch(backup, /base64/);
  assert.match(backup, /fileMeta/);
});

/* ---------------- Görev 8: geri yükleme Yuvamız'ı korur ---------------- */

test("home'suz eski yedek mevcut Yuvamız'ı silmez; onay metni sayıları içerir", async () => {
  const a = await homeApp(jarHome(5000, { items: { h1: clone(TV), h3: clone(BULASIK) } }));
  const before = clone(a.data().home);
  const old = clone(LEGACY_MIN);
  a.ctx.restoreBackup(JSON.stringify(old));
  await a.settle();
  assert.match(a.confirms[0], /Yuvamız: 2 ürün, 2 kumbara/);
  assert.match(a.confirms[0], /yedekte Yuvamız yok, mevcut Yuvamız korunacak/);
  assert.deepEqual(clone(a.data().home), before);
  assert.deepEqual(clone(a.fb.server.app.home), before);
  assert.deepEqual(clone(a.fb.server.app.trips), clone(old.trips));
});

test("home'lu yedek Yuvamız'ı değiştirir", async () => {
  const a = await homeApp(jarHome(5000, { items: { h1: clone(TV), h3: clone(BULASIK) } }));
  const bk = clone(LEGACY_MIN);
  bk.home = { items: { h9: clone(BUZ) } };
  a.ctx.restoreBackup(JSON.stringify(bk));
  await a.settle();
  assert.match(a.confirms[0], /Yuvamız: 1 ürün, 0 kumbara/);
  assert.doesNotMatch(a.confirms[0], /korunacak/);
  assert.deepEqual(clone(a.fb.server.app.home), bk.home);
});

/* ---------------- Görev 9: eski veri bayt bayt ---------------- */

test("tüm Yuvamız akışlarından sonra eski veri (trips, events, bohca, activeTrip) aynen durur", async () => {
  const a = await homeApp(jarHome(22000, { items: { h1: clone(TV), h3: clone(BULASIK) } }));
  const KEYS = ["trips", "events", "bohca", "activeTrip"];
  const before = {}; KEYS.forEach(k => before[k] = clone(a.fb.server.app[k]));
  fakeDownscale(a);
  // ürün ekle / düzenle / sil
  a.ctx.openItem();
  fillItem(a, { status: "bought", name: "Koltuk", price: "45.000", inst: 6, month: "2026-12" });
  a.ctx.saveItem(); await a.settle();
  const kid = Object.entries(homeItemsOf(a)).find(([, v]) => v.name === "Koltuk")[0];
  a.ctx.openItem(kid); fillItem(a, { price: "48.000" }); a.ctx.saveItem(); await a.settle();
  // Ödedim / geri al
  a.ctx.hmPay("2026-12", "p2"); a.ctx.hmPay("2026-12", "p1"); a.ctx.hmUnpay("2026-12", "p1"); await a.settle();
  // kumbara at / çek / al / iade
  a.ctx.openJar("j1"); a.ctx.jarPut("p1", 3000); a.ctx.jarTake(1000); a.runTimeouts();
  a.ctx.openJar("j2"); a.ctx.jarBuy(); a.ctx.saveItem(); await a.settle();
  a.ctx.toggleItem("h3"); await a.settle();
  // fotoğraf ekle / sil
  a.ctx.openItem("h1"); a.ctx.hmAddFiles({ files: [IMG] }); await a.settle();
  const fid = Object.keys(filesOf(a))[0];
  a.ctx.hmDelFile("h1", fid); await a.settle();
  a.ctx.openItem(kid); a.ctx.delItem(); await a.settle();
  // home'suz yedekten geri yükleme
  a.ctx.restoreBackup(JSON.stringify(clone(LEGACY_MIN))); await a.settle();
  a.runTimeouts(); await a.settle();
  KEYS.forEach(k => assert.deepEqual(clone(a.fb.server.app[k]), before[k], k));
  assert.ok(a.fb.server.app.home.items.h1, "Yuvamız korunmalı");
});

/* ---------------- Son inceleme düzeltmeleri ---------------- */

test("çok ürünle (60 ürün, 36 taksit) Yuvamız hızlı çizilir", async () => {
  const items = {};
  for(let i = 0; i < 60; i++){
    items["h" + i] = { name: "Ürün " + i, room: "salon", status: "bought", price: 10000 + i * 100,
      inst: 1 + (i % 36), firstMonth: "2026-" + String(1 + (i % 12)).padStart(2, "0"), ts: i + 1 };
  }
  const a = await homeApp({ items });
  const t0 = process.hrtime.bigint();
  a.ctx.openHome();
  a.ctx.op("home/pays/2026-12/p2", { ts: 1, amt: 1 });
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  assert.ok(ms < 400, "çizim " + ms.toFixed(0) + " ms");
  assert.doesNotMatch(strip(a.html("hmTotal")), /NaN|undefined/);
});

test("bozuk ürün (garip ay, dev taksit, geçersiz tarih) uygulamayı çökertmez/dondurmaz", async () => {
  const a = await homeApp({ items: {
    h1: clone(TV),
    b1: { name: "Eski ay", room: "salon", status: "bought", price: 1000, inst: 2, firstMonth: "0999-05", ts: 5 },
    b2: { name: "Dev taksit", room: "salon", status: "bought", price: 1000, inst: 1e6, firstMonth: "2026-12", ts: 6 },
    b3: { name: "Bozuk tarih", room: "salon", status: "bought", price: 1000, inst: 2, boughtTs: 1e17, ts: 7 },
    b4: { name: "Ay 13", room: "salon", status: "bought", price: 1000, inst: 2, firstMonth: "2026-13", ts: 8 }
  } });
  const t0 = Date.now();
  a.ctx.openHome();
  const its = a.ctx.hmItems();
  assert.ok(its.every(i => i.inst <= 36), "taksit en fazla 36");
  assert.ok(its.every(i => /^20\d\d-(0[1-9]|1[0-2])$/.test(i.firstMonth)), its.map(i => i.firstMonth).join());
  const h = strip(a.html("hm"));
  assert.doesNotMatch(h, /NaN|undefined|Invalid/);
  // eski ekran da çizilmeye devam eder
  a.addExpense(100, "p1", "yemek", "Çay");
  assert.ok(a.text("totalAmt").length > 0);
});

test("Yuvamız çizimi hata verse de eski ekranlar çizilir", async () => {
  const a = await homeApp({ items: { h1: clone(TV) } });
  a.ctx.openHome();
  a.ctx.hmFinishCard = () => { throw new Error("boom"); };
  const before = a.text("totalAmt");
  assert.doesNotThrow(() => a.addExpense(500, "p2", "yemek", "Simit"));
  assert.notEqual(a.text("totalAmt"), before);
});

test("kumbara döngüsü titreşimde bile birkaç saniyede durur", async () => {
  const a = await homeApp(jarHome(14500));
  const q = [];
  a.ctx.requestAnimationFrame = cb => { q.push(cb); return q.length; };
  a.ctx.openJar("j2");
  a.ctx.kb.ctx = {};          // çizim yok (kb.spr null) ama döngü çalışsın
  a.ctx.kbShake();
  assert.equal(a.ctx.kb.running, true);
  let frames = 0;
  while(q.length && frames < 2000){
    const b = a.ctx.kb.bodies[0]; if(b){ b.px = b.x - 0.4; } // sürekli küçük titreşim
    q.shift()(); frames++;
  }
  assert.equal(a.ctx.kb.running, false, "döngü durmalı, kare " + frames);
  assert.ok(frames <= 400, "kare " + frames);
});

test("PDF başka telefonda: pencere dokunuşta hemen açılır, veri gelince PDF'e gider", async () => {
  const a = await homeApp({ items: { h1: clone(TV) } });
  a.ctx.openItem("h1");
  a.ctx.hmAddFiles({ files: [{ name: "fatura.pdf", type: "application/pdf", size: 1000, dataUrl: "data:application/pdf;base64,QQ==" }] });
  await a.settle();
  const fid = Object.keys(filesOf(a))[0];
  a.ctx.hm.fileCache = {};    // diğer telefon: önbellek yok
  const opened = [];
  a.ctx.open = () => { const w = { location: {} }; opened.push(w); return w; };
  a.ctx.atob = s => Buffer.from(s, "base64").toString("binary");
  a.ctx.Blob = function(parts, o){ this.type = o.type; };
  a.ctx.URL = { createObjectURL: () => "blob:x", revokeObjectURL(){} };
  a.ctx.hmViewFile(fid);
  assert.equal(opened.length, 1, "pencere senkron açılmalı");
  await a.settle();
  assert.equal(opened[0].location.href, "blob:x");
});

/* ---------------- Ertelenen küçük sorunlar ---------------- */

test("tutar yanında TL / ₺ yazılsa da doğru okunur", async () => {
  const a = await homeApp();
  const f = a.ctx.hmAmt;
  assert.equal(f("60.000 TL"), 60000);
  assert.equal(f("60.000tl"), 60000);
  assert.equal(f("₺1.250,50"), 1250.5);
  assert.equal(f("1.234 ₺"), 1234);
  assert.equal(f("abc"), 0);
});

test("kumbara ve oda emojisi ekrana HTML olarak basılmaz", async () => {
  const bad = '<img src=x onerror=alert(1)>';
  const a = await homeApp({ items: { h1: Object.assign(clone(TV), { room: "r9" }) },
    rooms: { r9: { name: "Balkon", emoji: bad, order: 1, ts: 1 } },
    jars: { j1: { name: "Kenara", emoji: bad, goal: 0, ts: 1 } } });
  a.ctx.openHome();
  a.ctx.openJar("j1");
  for(const id of ["hm", "hmJars", "kbShelf"]) assert.doesNotMatch(a.html(id), /<img/i, id);
});

test("iki telefondan aynı anda çekilip kumbara eksiye düşerse uyarı çıkar, çizim bozulmaz", async () => {
  const a = await homeApp({ jars: { j1: { name: "Kenara", emoji: "🫙", goal: 5000, ts: 1 } },
    jarTx: { j1: { x1: { who: "p2", amt: 1000, ts: DEC }, x2: { who: "p1", amt: -1000, ts: DEC + 1 }, x3: { who: "p2", amt: -500, ts: DEC + 2 } } } });
  a.ctx.openHome();
  a.ctx.openJar("j1");
  assert.match(strip(a.html("kbSub")), /aynı anda/);
  const svg = a.ctx.hmMiniJar(a.ctx.hmJarOf("j1"), "t");
  const y = +/<rect x="0" y="([\d.]+)"/.exec(svg)[1];
  assert.ok(y <= 26, "dolgu kavanozun dışına taşmamalı: " + y);
});

test("kumbaradan alınan ürünün fiyatı düşünce fark kumbaraya iade edilir", async () => {
  const a = await homeApp(jarHome(22000));
  a.ctx.openJar("j2"); a.ctx.jarBuy(); a.ctx.saveItem();
  await a.settle();
  assert.equal(a.ctx.hmJarBal("j2"), 0);
  a.ctx.openItem("h3");
  fillItem(a, { price: "18.000" });
  a.ctx.saveItem();
  await a.settle();
  const it = homeItemsOf(a).h3;
  assert.equal(it.price, 18000); assert.equal(it.jarCover, 18000);
  assert.equal(a.ctx.hmJarBal("j2"), 4000);
  assert.ok(txOf(a, "j2").some(t => t.amt === 4000 && /fark/.test(t.note)));
  assert.ok(!a.data().home.jars.j2.archived);
  // fiyat yükselirse kumbaradan ek para çekilmez, fark taksite gider
  a.ctx.openItem("h3"); fillItem(a, { price: "25.000" }); a.ctx.saveItem();
  await a.settle();
  assert.equal(homeItemsOf(a).h3.jarCover, 18000);
  assert.equal(a.ctx.hmJarBal("j2"), 4000);
});

test("diğer telefondan silinmiş dosya: 'bulunamadı' deyince listeden kaldırılabilir", async () => {
  const a = await homeApp({ items: { h1: Object.assign(clone(TV), { files: { f1: true } }) },
    fileMeta: { f1: { item: "h1", name: "fis.jpg", type: "image/jpeg", size: 10, ts: 1 } } });
  a.ctx.hmViewFile("f1");
  await a.settle();
  assert.match(a.confirms[a.confirms.length - 1] || "", /bulunamadı/i);
  assert.equal((a.data().home.fileMeta || {}).f1, undefined);
  assert.equal((homeItemsOf(a).h1.files || {}).f1, undefined);
});

test("internetsizken silinen ürünün dosyası bağlanınca files/ altından da silinir", async () => {
  const a = await homeApp({ items: { h1: clone(TV) } });
  fakeDownscale(a);
  a.ctx.openItem("h1");
  a.ctx.hmAddFiles({ files: [IMG] });
  await a.settle();
  const fid = Object.keys(filesOf(a))[0];
  a.fb.setConnected(false);
  a.ctx.openItem("h1"); a.ctx.delItem();
  await a.settle();
  assert.ok(filesOf(a)[fid], "çevrimdışıyken henüz silinmedi");
  a.fb.setConnected(true);
  await a.settle(); await a.settle();
  assert.equal(filesOf(a)[fid], undefined);
  assert.equal(((a.fb.server.app.home || {}).fileTrash || {})[fid], undefined);
});

test("PDF açıldıktan sonra geçici adres bir süre sonra bırakılır", async () => {
  const a = await homeApp();
  const revoked = [];
  a.ctx.open = () => ({ location: {} });
  a.ctx.atob = s => Buffer.from(s, "base64").toString("binary");
  a.ctx.Blob = function(parts, o){ this.type = o.type; };
  a.ctx.URL = { createObjectURL: () => "blob:x", revokeObjectURL: u => revoked.push(u) };
  a.timers.length = 0;
  a.ctx.hmShowFile("data:application/pdf;base64,QQ==");
  a.timers.forEach(t => t.fn());
  assert.deepEqual(revoked, ["blob:x"]);
});

test("ay seçicide ürünün kendi ilk taksit ayı her zaman bulunur", async () => {
  const a = await homeApp({ items: {
    o1: Object.assign(clone(TV), { firstMonth: "2024-01", inst: 36 }),
    f1: Object.assign(clone(BUZ), { firstMonth: "2029-06" }) } });
  for(const [id, m] of [["o1", "2024-01"], ["f1", "2029-06"]]){
    a.ctx.openItem(id);
    const h = a.html("iMonth");
    assert.match(h, new RegExp('value="' + m + '"'), id);
    assert.match(h, /value="2026-12"/, id + " bu ay da seçilebilmeli");
    assert.equal(a.el("iMonth").value, m);
  }
});

test("mini kavanoz ve kumbara yazısı tema renklerini kullanır", async () => {
  const a = await homeApp({ jars: { j1: { name: "Kenara", emoji: "🫙", goal: 0, ts: 1 } } });
  const svg = a.ctx.hmMiniJar(a.ctx.hmJarOf("j1"), "t");
  assert.doesNotMatch(svg, /#d9b3c3/);
  assert.match(svg, /var\(--/);
  assert.doesNotMatch(a.ctx.jarPut.toString() + a.ctx.jarTake.toString(), /#3f8f66|#b4547a/);
});
