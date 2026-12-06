// 👰 Çeyiz: Buket'in kendi aldığı ve taksitlerini uygulama dışında kendi ödediği ürünler.
// Ortak hesaba girmez, taksiti uygulamada takip edilmez (7 Aralık kararı: "Takip etme").
// Çalıştırma (tatil-bk26-x7q10 klasöründen):  node --test tests/
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, strip, ts, clone } = require("./harness");

const NOW = ts("2026-12-15T12:00:00+03:00");
const LEGACY_MIN = {
  activeTrip: "t1",
  trips: { t1: { meta: { name: "Bodrum", budget: 20000, created: 1 },
    expenses: { e1: { amt: 450, desc: "Balık", cat: "yemek", payer: "p1", ts: ts("2026-07-02T20:30:00+03:00") } } } }
};
async function homeApp(home, opts){
  const server = clone(LEGACY_MIN);
  if(home) server.home = clone(home);
  const a = loadApp(Object.assign({ now: NOW, server, local: { hmCeleSeen: [] } }, opts || {}));
  await a.settle();
  return a;
}
// ortak TV: 2.000 / 2 ay (Ara–Oca) → kişi başı ayda 500
const TV = { name: "Televizyon", room: "salon", status: "bought", price: 2000, inst: 2, firstMonth: "2026-12", ts: 1 };
// çeyiz: 3.000 / 3 ay (Ara–Şub) — Buket uygulama dışında öder
const NEV = { name: "Nevresim takımı", room: "yatak", status: "bought", price: 3000, inst: 3, firstMonth: "2026-12", ts: 2, owner: "p2" };
// geçmişten başlayan çeyiz (ekrandaki durum: kalan taksit = toplam görünüyordu)
const OLD = { name: "Yemek takımı", room: "mutfak", status: "bought", price: 6000, inst: 6, firstMonth: "2026-08", ts: 3, owner: "p2" };
function serverHome(a){ return clone(a.fb.server.app.home || {}); }

test("çeyiz ortak hesaba girmez: kişi başı pay, aylar ve kalan yalnız ortak üründen", async () => {
  const a = await homeApp({ items: { h1: TV, c1: NEV } });
  assert.equal(a.ctx.hmShare("2026-12"), 500);
  assert.deepEqual(clone(a.ctx.hmMonths()), ["2026-12", "2027-01"]);
  const t = a.ctx.hmTotals();
  assert.equal(t.spent, 2000);
  assert.equal(t.remaining, 2000);
  assert.equal(t.own.p2.spent, 3000);
  assert.equal(t.own.p1.spent, 0);
});

test("çeyiz taksiti takip edilmez: kalan taksit yok, şeritte çeyiz ayı yok", async () => {
  const a = await homeApp({ items: { h1: TV, c1: NEV, c2: OLD } });
  assert.equal(a.ctx.hmTotals().own.p2.remaining, 0);
  assert.deepEqual(clone(a.ctx.hmPayMonths()), ["2026-12", "2027-01"]);
  a.ctx.openHome();
  const total = strip(a.html("hmTotal"));
  assert.match(total, /Buket'in çeyizi/);
  assert.match(total, /9\.000/);
  assert.doesNotMatch(total, /kalan taksit 9/, "çeyizde kalan taksit yazmaz");
  assert.doesNotMatch(a.html("hmStrip"), /data-m="2026-08"|data-m="2027-02"/);
  assert.doesNotMatch(a.html("hmStrip"), /👰/);
});

test("ay kartında çeyiz satırı ve çeyiz Ödedim düğmesi yok", async () => {
  const a = await homeApp({ items: { h1: TV, c1: NEV } });
  a.ctx.openHome();
  for(const m of ["2026-12", "2027-01"]){
    a.ctx.hmPick(m);
    const h = a.html("hmPeople");
    assert.doesNotMatch(h, /Çeyiz taksidi|hmPayOwn/, m);
    assert.match(h, /data-p="p2"/);
    assert.match(h, /data-p="p1"/);
  }
});

test("yalnız çeyiz varsa ay kartı hiç çıkmaz", async () => {
  const a = await homeApp({ items: { c1: NEV } });
  a.ctx.openHome();
  assert.equal(a.el("hmPayCard").style.display, "none");
});

test("çeyiz bitiş sırasında görünmez ve kutlama tetiklemez", async () => {
  const a = await homeApp({ items: { h1: TV, c1: NEV } });
  a.ctx.openHome();
  assert.doesNotMatch(strip(a.html("hmFinish")), /Nevresim/);
  assert.equal(a.ctx.hmIsDone(a.ctx.hmItems().find(x => x.id === "c1")), false);
  assert.ok(!a.el("hmParty").classList.contains("open"));
});

test("listede çeyiz etiketi; taksit ilerlemesi yerine yalnız taksit sayısı", async () => {
  const a = await homeApp({ items: { h1: TV, c1: NEV } });
  const sub = a.ctx.hmItemSub(a.ctx.hmItems().find(x => x.id === "c1"));
  assert.match(sub, /👰 çeyiz/);
  assert.match(sub, /3 taksit/);
  assert.doesNotMatch(sub, /0\/3/);
  const as = a.ctx.hmAfterShare();
  assert.equal(as.month, "2027-02");
  assert.equal(as.from, 500);
  assert.equal(as.to, 0);
});

test("eski çeyiz ödeme kayıtları (ownPays) görmezden gelinir, silinmez", async () => {
  const own = { "2026-12": { p2: { ts: 1, amt: 1000 } } };
  const a = await homeApp({ items: { h1: TV, c1: NEV }, ownPays: own });
  a.ctx.openHome();
  assert.doesNotMatch(strip(a.html("hmTotal")), /kalan taksit/);
  await a.settle();
  assert.deepEqual(serverHome(a).ownPays, own);
});

test("ürün formu: çeyiz seçilince owner yazılır ve hesap 'Buket öder' der; ortağa dönünce owner silinir", async () => {
  const a = await homeApp({ items: { h1: TV } });
  a.ctx.openItem(null, { bought: true });
  assert.match(a.html("iOwner"), /Buket'in çeyizi/);
  a.ctx.hmSetOwner("p2");
  a.el("iName").value = "Yemek takımı"; a.el("iPrice").value = "6.000"; a.el("iInst").value = "3";
  a.ctx.itemCalc();
  assert.match(strip(a.html("iCalc")), /Buket öder/);
  assert.doesNotMatch(strip(a.html("iCalc")), /kişi başı/);
  a.ctx.saveItem();
  await a.settle();
  const items = serverHome(a).items, id = Object.keys(items).find(k => items[k].name === "Yemek takımı");
  assert.equal(items[id].owner, "p2");
  a.ctx.openItem(id);
  assert.match(a.html("iOwner"), /class="sel"[^>]*>👰/);
  a.ctx.hmSetOwner(null);
  a.ctx.saveItem();
  await a.settle();
  assert.equal(serverHome(a).items[id].owner, undefined);
});

test("kumbaradan alınan üründe çeyiz seçeneği yok", async () => {
  const a = await homeApp({ items: { h1: TV }, jars: { j1: { name: "Kenara", goal: 0, ts: 1 } },
    jarTx: { j1: { x1: { who: "p1", amt: 5000, ts: 1 } } } });
  a.ctx.openItem(null, { bought: true, jar: "j1" });
  assert.equal(a.el("iOwnerRow").style.display, "none");
});

test("toplam kartında çeyiz ayrı kutuda; çeyiz yoksa kutu yok", async () => {
  let a = await homeApp({ items: { h1: TV, c1: NEV } });
  a.ctx.openHome();
  assert.match(strip(a.html("hmTotal")), /Buket'in çeyizi/);
  assert.match(strip(a.html("hmTotal")), /3\.000/);
  a = await homeApp({ items: { h1: TV } });
  a.ctx.openHome();
  assert.doesNotMatch(strip(a.html("hmTotal")), /çeyiz/);
});

test("bozuk owner değeri ortak sayılır; eski veri değişmez", async () => {
  const bad = Object.assign({}, TV, { owner: "kayınvalide" });
  const a = await homeApp({ items: { h1: bad } });
  assert.equal(a.ctx.hmShare("2026-12"), 500);
  a.ctx.openHome();
  await a.settle();
  assert.deepEqual(serverHome(a).items.h1, bad);
});
