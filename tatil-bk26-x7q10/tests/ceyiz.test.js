// 👰 Çeyiz: Buket'in kendi aldığı ve taksitlerini kendi ödediği ürünler. Çalıştırma (tatil-bk26-x7q10 klasöründen):  node --test tests/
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
// çeyiz: 3.000 / 3 ay (Ara–Şub) → Buket ayda 1.000
const NEV = { name: "Nevresim takımı", room: "yatak", status: "bought", price: 3000, inst: 3, firstMonth: "2026-12", ts: 2, owner: "p2" };
function serverHome(a){ return clone(a.fb.server.app.home || {}); }

test("çeyiz ortak hesaba girmez: kişi başı pay, aylar ve kalan yalnız ortak üründen", async () => {
  const a = await homeApp({ items: { h1: TV, c1: NEV } });
  assert.equal(a.ctx.hmShare("2026-12"), 500);
  assert.deepEqual(clone(a.ctx.hmMonths()), ["2026-12", "2027-01"]);
  const t = a.ctx.hmTotals();
  assert.equal(t.spent, 2000);
  assert.equal(t.remaining, 2000);
  assert.equal(t.own.p2.spent, 3000);
  assert.equal(t.own.p2.remaining, 3000);
  assert.equal(t.own.p1.spent, 0);
});

test("çeyiz taksidi Buket'in kendi ödemesi: ownPays'e yazılır, ortak ödemelere dokunmaz", async () => {
  const a = await homeApp({ items: { h1: TV, c1: NEV } });
  assert.equal(a.ctx.hmOwnDue("2026-12", "p2"), 1000);
  assert.equal(a.ctx.hmOwnDue("2026-12", "p1"), 0);
  assert.equal(a.ctx.hmOwnState("2026-12", "p2"), "none");
  a.ctx.hmPayOwn("2026-12", "p2");
  await a.settle();
  const h = serverHome(a);
  assert.equal(h.ownPays["2026-12"].p2.amt, 1000);
  assert.equal(h.pays, undefined);
  assert.equal(a.ctx.hmOwnState("2026-12", "p2"), "paid");
  const c1 = a.ctx.hmItems().find(x => x.id === "c1");
  assert.equal(a.ctx.hmItemPaidCount(c1), 1);
  assert.equal(a.ctx.hmTotals().own.p2.remaining, 2000);
  assert.match(a.text("toast"), /Buket.*çeyiz/);
});

test("çeyiz taksidi geri alınabilir (onaylı)", async () => {
  const a = await homeApp({ items: { c1: NEV }, ownPays: { "2026-12": { p2: { ts: 1, amt: 1000 } } } });
  a.ctx.hmUnpayOwn("2026-12", "p2");
  await a.settle();
  assert.match(a.confirms[a.confirms.length - 1], /çeyiz/i);
  assert.equal((serverHome(a).ownPays || {})["2026-12"], undefined);
});

test("yalnız çeyiz taksidi olan ay şeritte yeşil görünmez; ödenince yeşil olur", async () => {
  const a = await homeApp({ items: { h1: TV, c1: NEV } });
  a.ctx.openHome();
  const feb = () => (a.html("hmStrip").match(/<button class="mo ([^"]*)" data-m="2027-02"/) || [])[1];
  assert.ok(feb(), "Şubat şeritte olmalı");
  assert.doesNotMatch(feb(), /\bpaid\b/);
  a.ctx.hmPayOwn("2027-02", "p2");
  await a.settle();
  assert.match(feb(), /\bpaid\b/);
});

test("ay kartı: çeyiz satırı yalnız Buket'in kutusunda, ayrı Ödedim düğmesiyle", async () => {
  const a = await homeApp({ items: { h1: TV, c1: NEV } });
  a.ctx.openHome();
  a.ctx.hmPick("2026-12");
  const h = a.html("hmPeople");
  const p2 = h.slice(h.indexOf('data-p="p2"'), h.indexOf('data-p="p1"') > h.indexOf('data-p="p2"') ? h.indexOf('data-p="p1"') : undefined);
  assert.match(p2, /Çeyiz taksidi/);
  assert.match(p2, /hmPayOwn\('2026-12','p2'\)/);
  const p1 = h.slice(h.indexOf('data-p="p1"'));
  assert.doesNotMatch(p1.split('data-p="p2"')[0], /Çeyiz/);
});

test("ortak taksit olmayan ayda yalnız Buket'in kutusu görünür", async () => {
  const a = await homeApp({ items: { h1: TV, c1: NEV } });
  a.ctx.openHome();
  a.ctx.hmPick("2027-02");
  const h = a.html("hmPeople");
  assert.doesNotMatch(h, /Bu ay taksit yok/);
  assert.match(h, /data-p="p2"/);
  assert.doesNotMatch(h, /data-p="p1"/);
  assert.match(strip(h), /1\.000/);
});

test("çeyiz bitince kutlanır: tüm aylarını Buket ödeyince; sahnede 'birlikte' yerine Buket", async () => {
  const two = Object.assign({}, NEV, { inst: 2, price: 2000 });
  const a = await homeApp({ items: { c1: two }, ownPays: { "2027-01": { p2: { ts: 5, amt: 1000 } } } });
  a.ctx.hmPayOwn("2026-12", "p2");
  await a.settle();
  assert.ok(serverHome(a).items.c1.done, "damga yazılmalı");
  assert.ok(a.el("hmParty").classList.contains("open"));
  for(const k of ["sahne", "perde", "yolculuk", "gece"]){
    a.ctx.hmCeleClose();
    a.ctx.hmCeleShow("c1", k);
    const s = strip(a.html("hmParty"));
    assert.doesNotMatch(s, /birlikte/i, k);
    assert.match(s, /Buket/, k);
  }
  a.ctx.hmCeleClose();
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

test("listede ve bitiş sırasında çeyiz etiketi; sonraki aylık pay ortak üründen", async () => {
  const a = await homeApp({ items: { h1: TV, c1: NEV } });
  const c1 = a.ctx.hmItems().find(x => x.id === "c1");
  assert.match(a.ctx.hmItemSub(c1), /👰 çeyiz/);
  a.ctx.openHome();
  assert.match(strip(a.html("hmFinish")), /Nevresim/);
  assert.match(a.html("hmFinish"), /👰/);
  const as = a.ctx.hmAfterShare();
  assert.equal(as.month, "2027-02");
  assert.equal(as.from, 500);
  assert.equal(as.to, 0);
});

test("toplam kartında çeyiz ayrı kutuda; çeyiz yoksa kutu yok", async () => {
  let a = await homeApp({ items: { h1: TV, c1: NEV } });
  a.ctx.openHome();
  assert.match(strip(a.html("hmTotal")), /Buket'in çeyizi/);
  assert.match(strip(a.html("hmTotal")), /2\.000/);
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
