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
  assert.ok(n > 0);
  a.ctx.confetti = orig;
});
