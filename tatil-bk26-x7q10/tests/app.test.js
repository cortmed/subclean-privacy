// Çalıştırma (tatil-bk26-x7q10 klasöründen):  node --test tests/
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, strip, tl, ts, HTML, APP_JS, clone } = require("./harness");

const NOW = ts("2026-11-01T12:00:00+03:00");

// Eski (yeni özelliklerden önceki) veri: type yok, plans/todos/catBudgets/events/bohca yok, bozuk bir kayıt var.
const LEGACY = {
  activeTrip: "t1",
  trips: {
    t1: {
      meta: { name: "Bodrum", budget: 20000, created: ts("2026-07-01T10:00:00+03:00") },
      expenses: {
        e1: { amt: 450, desc: "Balık", cat: "yemek", payer: "p1", ts: ts("2026-07-02T20:30:00+03:00") },
        e2: { amt: 3200, desc: "Otel", cat: "konak", payer: "p2", ts: ts("2026-07-02T14:00:00+03:00") },
        e3: { amt: 120, desc: "Taksi", cat: "ulasim", payer: "p1", ts: ts("2026-07-03T09:15:00+03:00") },
        bad: { desc: "bozuk kayıt" }
      },
      settles: { s1: { from: "p2", to: "p1", amt: 100, ts: ts("2026-07-04T12:00:00+03:00") } }
    }
  }
};

function near(t){ return t >= NOW && t < NOW + 60000; }
function n(x){ return Object.keys(x || {}).length; }

async function fresh(opts){
  const a = loadApp(Object.assign({ now: NOW }, opts || {}));
  await a.settle();
  return a;
}
async function dugunApp(opts){
  const a = await fresh(opts);
  a.ctx.state.newType = "dugun";
  a.el("tName").value = "Nişan";
  a.el("tBudget").value = "300000";
  a.ctx.newTrip();
  await a.settle();
  return a;
}
function debtOf(a){
  let p1 = 0, p2 = 0, s12 = 0, s21 = 0;
  a.ctx.validItems(a.trip()).forEach(e => { if(e.payer === "p1") p1 += e.amt; else p2 += e.amt; });
  Object.values(a.trip().settles || {}).forEach(s => { if(s.from === "p1") s12 += s.amt; else s21 += s.amt; });
  return { p1, p2, total: p1 + p2, debt: (p1 - p2) / 2 - s21 + s12 };
}

// ---------------------------------------------------------------- toplam / borç / hesap paneli
test("toplam, borç ve hesap paneli aynı formülle tutarlı", async () => {
  const a = await fresh();
  a.addExpense(300, "p2", "yemek", "Kahvaltı");
  a.addExpense(1000, "p1", "konak", "Otel");
  a.addExpense(250.5, "p1", "ulasim", "Taksi");
  await a.settle();

  const d = debtOf(a);
  assert.equal(d.total, 1550.5);
  assert.equal(d.debt, 475.25);
  assert.equal(a.text("totalAmt"), tl(1550.5));

  const bal = strip(a.html("balanceBox"));
  assert.match(bal, /Buket → Ahmed/);
  assert.ok(bal.includes(tl(475.25)), bal);
  assert.equal(a.ctx.state.curDebt.from, "p2");
  assert.equal(a.ctx.state.curDebt.amt, 475.25);

  const split = strip(a.html("splitPanel"));
  assert.ok(split.includes("Kalan borç Buket → Ahmed " + tl(475.25)), split);
  assert.ok(split.includes("✓ Kontrol: " + tl(1250.5) + " + " + tl(300) + " = " + tl(1550.5)), split);
  assert.ok(split.includes("Kişi başı pay (÷2) " + tl(775.25)), split);

  // Gösterimde önce Buket, sonra Ahmed
  const brk = strip(a.html("paidBreak"));
  assert.ok(brk.indexOf("Buket") < brk.indexOf("Ahmed"), brk);
  assert.ok(split.indexOf("Buket ödedi") < split.indexOf("Ahmed ödedi"), split);
  a.ctx.openSheet("add");
  assert.deepEqual(clone(a.el("fPayer").children.map(b => b.textContent)), ["Buket", "Ahmed"]);

  // Firebase'e de aynı veri gitti
  assert.deepEqual(a.fb.server.app.trips[a.tid()].expenses, clone(a.trip().expenses));
});

test("eşit ödeme → Ödeştiniz, borç yok", async () => {
  const a = await fresh();
  a.addExpense(500, "p1", "yemek", "A");
  a.addExpense(500, "p2", "yemek", "B");
  await a.settle();
  assert.match(strip(a.html("balanceBox")), /Ödeştiniz/);
  assert.match(strip(a.html("splitPanel")), /Kalan borç Ödeştiniz ✅/);
  assert.equal(a.ctx.state.curDebt, null);
});

// ---------------------------------------------------------------- düzenleme / silme
test("masraf düzenleme aynı kaydı günceller, saati korur; silme onay ister", async () => {
  const a = await fresh();
  const id = a.addExpense(200, "p1", "yemek", "Pide");
  await a.settle();
  const before = clone(a.trip().expenses[id]);

  a.ctx.editExpense(id);
  assert.equal(a.el("fAmt").value, 200);
  assert.equal(a.text("addTitle"), "Masraf düzenle ✏️");
  a.el("fAmt").value = "260";
  a.el("fDesc").value = "Pide + ayran";
  a.ctx.state.selPayer = "p2";
  a.ctx.saveExpense();
  await a.settle();

  const ex = a.trip().expenses;
  assert.equal(Object.keys(ex).length, 1);
  assert.deepEqual(clone(ex[id]), { amt: 260, desc: "Pide + ayran", cat: "yemek", payer: "p2", ts: before.ts });

  // Tarihi değiştirince saat korunur
  a.ctx.editExpense(id);
  a.el("fDate").value = "2026-10-28";
  a.ctx.saveExpense();
  const t = new Date(a.trip().expenses[id].ts);
  assert.equal(a.ctx.dayKey(t.getTime()), "2026-10-28");
  assert.equal(t.getHours(), new Date(before.ts).getHours());

  a.ctx.__confirm = false;
  a.ctx.delExpense(id);
  assert.ok(a.trip().expenses[id], "onay verilmezse silinmemeli");
  a.ctx.__confirm = true;
  a.ctx.delExpense(id);
  await a.settle();
  assert.equal(n(a.trip().expenses), 0);
  assert.equal(a.text("totalAmt"), tl(0));
  assert.equal(a.fb.server.app.trips[a.tid()].expenses, undefined);
});

test("geçersiz tutar kaydedilmez", async () => {
  const a = await fresh();
  a.addExpense(0, "p1", "yemek", "x");
  a.addExpense(-5, "p1", "yemek", "x");
  assert.equal(Object.keys(a.trip().expenses || {}).length, 0);
  assert.equal(a.alerts.length, 2);
});

// ---------------------------------------------------------------- ödeşme
test("ödeşme borcu kapatır, kısmi kapama çubuğu ve silme borcu geri getirir", async () => {
  const a = await fresh();
  a.addExpense(1000, "p1", "yemek", "Akşam");
  a.addExpense(100, "p2", "market", "Su");
  await a.settle();
  assert.equal(debtOf(a).debt, 450);

  a.ctx.settleUp();
  await a.settle();
  const s = Object.entries(a.trip().settles);
  assert.equal(s.length, 1);
  assert.deepEqual({ from: s[0][1].from, to: s[0][1].to, amt: s[0][1].amt }, { from: "p2", to: "p1", amt: 450 });
  assert.match(strip(a.html("balanceBox")), /Ödeştiniz/);
  assert.match(strip(a.html("splitPanel")), /Elden kapatılan Buket → Ahmed 450 TL/);
  assert.ok(a.el("cele").classList.contains("open"), "ödeşme kutlaması açılmalı");
  assert.match(strip(a.html("settleList")), /Buket → Ahmed · 450 TL kapatıldı/);

  // Yeni masraf → kısmi kapanmış borç
  a.addExpense(200, "p1", "yemek", "Kahve");
  await a.settle();
  assert.equal(debtOf(a).debt, 100);
  const brk = strip(a.html("paidBreak"));
  assert.ok(brk.includes("kapatıldı " + tl(450)) && brk.includes("kalan " + tl(100)), brk);

  a.ctx.delSettle(s[0][0]);
  await a.settle();
  assert.equal(debtOf(a).debt, 550);
  assert.ok(strip(a.html("balanceBox")).includes(tl(550)));
});

test("ödeşme ters yönde (Ahmed → Buket) de borcu kapatır", async () => {
  const a = await fresh();
  a.addExpense(800, "p2", "konak", "Pansiyon");
  a.addExpense(200, "p1", "yemek", "Dürüm");
  await a.settle();
  assert.equal(debtOf(a).debt, -300);
  assert.match(strip(a.html("balanceBox")), /Ahmed → Buket 300 TL/);
  a.ctx.settleUp();
  await a.settle();
  const s = Object.values(a.trip().settles)[0];
  assert.deepEqual({ from: s.from, to: s.to, amt: s.amt }, { from: "p1", to: "p2", amt: 300 });
  assert.match(strip(a.html("balanceBox")), /Ödeştiniz/);
  assert.match(strip(a.html("splitPanel")), /Elden kapatılan Ahmed → Buket 300 TL.*Kalan borç Ödeştiniz ✅/);
});

// ---------------------------------------------------------------- ödeme planı
test("ödeme planı: kapora → masraf, kalan → plan → Ödendi → masraf", async () => {
  const a = await dugunApp();
  assert.equal(a.trip().meta.type, "dugun");

  a.ctx.openPlan();
  a.el("pDesc").value = "Mekan";
  a.el("pTotal").value = "180000";
  a.el("pDep").value = "50000";
  a.el("pDue").value = "2026-11-10";
  a.ctx.state.planCat = "mekan";
  a.ctx.state.planPayer = "p2";
  a.ctx.planCalc();
  assert.match(strip(a.html("pCalc")), /50\.000 TL kapora.*130\.000 TL kalan/);
  a.ctx.savePlan();
  await a.settle();

  const ex = Object.values(a.trip().expenses);
  assert.equal(ex.length, 1);
  assert.deepEqual({ amt: ex[0].amt, desc: ex[0].desc, cat: ex[0].cat, payer: ex[0].payer },
    { amt: 50000, desc: "Mekan · kapora", cat: "mekan", payer: "p2" });
  const plans = Object.entries(a.trip().plans);
  assert.equal(plans.length, 1);
  const [pid, p] = plans[0];
  assert.deepEqual({ desc: p.desc, cat: p.cat, amt: p.amt, due: p.due, dep: p.dep },
    { desc: "Mekan", cat: "mekan", amt: 130000, due: "2026-11-10", dep: true });

  const planTxt = strip(a.html("planBox"));
  assert.match(planTxt, /1 bekleyen ödeme 130\.000 TL/);
  assert.match(planTxt, /Mekan kalan/);
  assert.match(planTxt, /9 gün kaldı/);
  assert.match(strip(a.html("prepBox")), /Planlı ödemeler 130\.000 TL/);
  // Kalan bütçe = bütçe − harcanan − planlı
  assert.match(strip(a.html("prepBox")), /Kalan bütçe 120\.000 TL/);

  // Vade geçince kırmızı/gecikti
  a.setNow(ts("2026-11-12T12:00:00+03:00"));
  a.ctx.render();
  assert.match(a.html("planBox"), /plrow late/);
  assert.match(strip(a.html("planBox")), /2 gün gecikti/);

  a.ctx.payPlan(pid);
  assert.ok(a.el("sheet-pay").classList.contains("open"));
  a.ctx.confirmPay("p1");
  await a.settle();
  assert.equal(n(a.trip().plans), 0);
  const ex2 = Object.values(a.trip().expenses).sort((x, y) => x.amt - y.amt);
  assert.equal(ex2.length, 2);
  assert.deepEqual({ amt: ex2[1].amt, desc: ex2[1].desc, payer: ex2[1].payer }, { amt: 130000, desc: "Mekan · kalan", payer: "p1" });
  assert.equal(debtOf(a).total, 180000);
  assert.equal(debtOf(a).debt, 40000);
  assert.equal(a.text("totalAmt"), tl(180000));
});

test("ödeme planı: tamamı ödenmişse sadece masraf; vadesiz kalan reddedilir; plan silinince kapora kalır", async () => {
  const a = await dugunApp();
  a.ctx.openPlan();
  a.el("pTotal").value = "5000"; a.el("pDep").value = "5000"; a.el("pDesc").value = "Çiçek";
  a.ctx.savePlan();
  assert.equal(Object.keys(a.trip().expenses).length, 1);
  assert.equal(n(a.trip().plans), 0);
  assert.equal(Object.values(a.trip().expenses)[0].desc, "Çiçek");

  a.ctx.openPlan();
  a.el("pTotal").value = "9000"; a.el("pDep").value = "1000"; a.el("pDue").value = "";
  a.ctx.savePlan();
  assert.ok(a.alerts.some(m => /tarih/.test(m)));
  assert.equal(Object.keys(a.trip().expenses).length, 1);

  a.ctx.openPlan();
  a.el("pTotal").value = "9000"; a.el("pDep").value = "1000"; a.el("pDue").value = "2026-12-01"; a.el("pDesc").value = "Foto";
  a.ctx.savePlan();
  const pid = Object.keys(a.trip().plans)[0];
  // düzenleme
  a.ctx.openPlan(pid);
  a.el("pAmt").value = "7500";
  a.ctx.savePlan();
  assert.equal(a.trip().plans[pid].amt, 7500);
  assert.equal(a.trip().plans[pid].dep, true);
  a.ctx.openPlan(pid);
  a.ctx.delPlan();
  assert.equal(n(a.trip().plans), 0);
  assert.equal(Object.keys(a.trip().expenses).length, 2, "kapora masraflarda kalmalı");
});

// ---------------------------------------------------------------- kategori bütçesi
test("kategori bütçesi: kaydet, harcanan + planlı göster, aşımı işaretle, diğer kategorileri koru", async () => {
  const a = await dugunApp();
  a.ctx.op("trips/" + a.tid() + "/catBudgets", { yemek: 999 }); // bu defter türünde olmayan eski kategori
  a.ctx.openCatBudget();
  a.el("cb_mekan").value = "100000";
  a.el("cb_foto").value = "20000";
  a.ctx.cbSum();
  assert.match(strip(a.html("cbSum")), /120\.000 TL/);
  a.ctx.saveCatBudget();
  await a.settle();
  assert.deepEqual(clone(a.trip().catBudgets), { mekan: 100000, foto: 20000, yemek: 999 });

  a.ctx.openPlan();
  a.el("pDesc").value = "Salon"; a.el("pTotal").value = "180000"; a.el("pDep").value = "50000"; a.el("pDue").value = "2026-11-10";
  a.ctx.state.planCat = "mekan";
  a.ctx.savePlan();
  const cats = strip(a.html("catBox"));
  assert.ok(cats.includes("Mekan " + tl(50000) + " / " + tl(100000)), cats);
  assert.ok(cats.includes("+" + tl(130000) + " planlı"), cats);
  assert.ok(cats.includes(tl(80000) + " aşım"), cats);
  assert.ok(cats.includes("Fotoğraf " + tl(0) + " / " + tl(20000)), cats);
  assert.match(a.html("catBox"), /vdue/);

  // Hepsi boşaltılınca (yabancı kategori hariç) düğüm korunur
  a.ctx.openCatBudget();
  a.el("cb_mekan").value = ""; a.el("cb_foto").value = "";
  a.ctx.saveCatBudget();
  assert.deepEqual(clone(a.trip().catBudgets), { yemek: 999 });
});

// ---------------------------------------------------------------- hazırlık listesi
test("hazırlık listesi: ekle, işaretle, ilerleme, tamamlanma, sil, öneriler", async () => {
  const a = await dugunApp();
  assert.equal(a.el("todoCard").style.display, "block");
  const sug0 = a.el("todoSug").children.map(b => b.textContent);
  assert.ok(sug0.includes("＋ Söz tepsisi"));

  a.el("todoSug").children.find(b => b.textContent === "＋ Söz tepsisi").click();
  a.el("todoIn").value = "  Kuaför randevusu ";
  a.ctx.addTodo();
  assert.equal(a.el("todoIn").value, "");
  a.ctx.addTodo("   ");
  await a.settle();

  const ids = Object.keys(a.trip().todos);
  assert.equal(ids.length, 2);
  assert.deepEqual(Object.values(a.trip().todos).map(t => t.text).sort(), ["Kuaför randevusu", "Söz tepsisi"]);
  assert.ok(!a.el("todoSug").children.some(b => b.textContent === "＋ Söz tepsisi"));
  assert.match(strip(a.html("todoBox")), /0\/2/);

  a.ctx.toggleTodo(ids[0]);
  assert.equal(a.trip().todos[ids[0]].done, true);
  assert.ok(near(a.trip().todos[ids[0]].doneTs));
  assert.match(strip(a.html("todoBox")), /1\/2/);
  a.ctx.toggleTodo(ids[1]);
  assert.match(strip(a.html("todoBox")), /2\/2 🎉/);
  assert.match(a.text("toast"), /tamamlandı/);

  a.ctx.toggleTodo(ids[1]);
  assert.equal(a.trip().todos[ids[1]].done, false);
  assert.equal(a.trip().todos[ids[1]].doneTs, 0);
  a.ctx.delTodo(ids[1]);
  assert.equal(Object.keys(a.trip().todos).length, 1);
});

test("tatil defterinde liste boşsa hazırlık ve plan kartları gizli", async () => {
  const a = await fresh();
  assert.equal(a.el("todoCard").style.display, "none");
  assert.equal(a.el("planCard").style.display, "none");
});

// ---------------------------------------------------------------- bohça
test("bohça: sadece gelin/damat, std_ kimlikleri, çoğalmaz, para geçmez", async () => {
  const a = await fresh();
  const tabs = a.el("bohcaTabs").children.map(b => b.innerHTML);
  assert.equal(tabs.length, 2);
  assert.ok(tabs[0].includes("Buket'e") && tabs[1].includes("Ahmed'e"), tabs.join(" | "));

  a.ctx.setBohcaTab("gelin");
  a.ctx.addBohcaStd();
  await a.settle();
  const g = a.data().bohca.gelin;
  const gIds = Object.keys(g);
  assert.equal(gIds.length, a.ctx.BOHCA.gelin.std.length);
  assert.ok(gIds.every(k => /^std_[a-z0-9_]+$/.test(k)), gIds.join(","));
  assert.ok(g.std_pijama_takimi && g.std_gecelik_sabahlik_takimi);
  const writesBefore = a.fb.writes.length;
  a.ctx.addBohcaStd(); // ikinci kez: hiçbir şey eklenmemeli
  await a.settle();
  assert.equal(a.fb.writes.length, writesBefore);
  assert.equal(Object.keys(a.data().bohca.gelin).length, gIds.length);
  assert.equal(a.el("bohcaStd").style.display, "none");

  a.ctx.setBohcaTab("damat");
  a.ctx.addBohcaStd();
  assert.equal(Object.keys(a.data().bohca.damat).length, a.ctx.BOHCA.damat.std.length);
  assert.ok(a.data().bohca.damat.std_pijama_takimi, "aynı kalem iki sekmede ayrı tutulur");

  a.el("bohcaIn").value = "Pijama takımı";
  a.ctx.addBohca();
  assert.equal(a.text("toast"), "Bu zaten listede");
  a.el("bohcaIn").value = "Kol saati kutusu";
  a.ctx.addBohca();
  assert.equal(Object.values(a.data().bohca.damat).filter(x => x.text === "Kol saati kutusu").length, 1);

  a.ctx.toggleBohca("damat", "std_saat");
  assert.equal(a.data().bohca.damat.std_saat.done, true);
  const box = strip(a.html("bohcaBox"));
  assert.match(box, /Alındı ✓/);
  assert.match(box, /Saat alındı/);
  assert.match(box, /alınacak/);

  a.ctx.__prompt = "Akıllı saat";
  a.ctx.renameBohca("damat", "std_saat");
  assert.deepEqual(clone(a.data().bohca.damat.std_saat), { text: "Akıllı saat", done: true, ts: a.data().bohca.damat.std_saat.ts, doneTs: a.data().bohca.damat.std_saat.doneTs });
  assert.ok(near(a.data().bohca.damat.std_saat.doneTs));

  a.ctx.delBohca("damat", "std_kravat");
  assert.equal(a.data().bohca.damat.std_kravat, undefined);

  // Bohça verisinde ve görünümünde para yok
  const all = JSON.stringify(a.data().bohca) + strip(a.html("bohcaBox")) + strip(a.html("bohcaTabs")) + a.text("bohcaStd");
  assert.doesNotMatch(all, /\bTL\b|₺|ödeme|ödendi|tutar|fiyat|\bpara\b|"amt"/i);
  Object.values(a.data().bohca).forEach(tab => Object.values(tab).forEach(x =>
    assert.deepEqual(Object.keys(x).sort().filter(k => !["text", "done", "ts", "doneTs"].includes(k)), [])));
  // aile listesi yok
  assert.deepEqual(clone(Object.keys(a.ctx.BOHCA).sort()), ["damat", "gelin"]);
  // bohça defterden bağımsız, kökte
  assert.ok(Object.keys(a.fb.server.app.bohca).length === 2);
});

// ---------------------------------------------------------------- sayaç modları
test("sayaç: önce (geri sayım), gün (büyük gün), sonra (Nişanlandık), sonra nikaha geçiş", async () => {
  const a = await fresh();
  // önce: varsayılan nişan 2026-11-14
  let hero = strip(a.html("evHero"));
  assert.match(hero, /Söz & Nişan'a/);
  assert.match(hero, /14 Kasım 2026/);
  a.setNow(NOW - 500); a.ctx.tickHero(); // yarım saniye pay: saat her çağrıda 1 ms ilerliyor
  assert.equal(a.text("hD"), "12");
  assert.equal(a.text("hH"), "12");
  assert.match(hero, /🔒 Nişan rewind'i 14 Kas'ta açılır/);
  a.ctx.render();
  assert.match(strip(a.html("prepBox")), /Kalan süre 12 gün 1[12] sa/);
  a.setNow(NOW + 60500);
  a.ctx.tickHero();
  assert.equal(a.text("hM"), "58");
  assert.equal(a.text("hS"), "59");

  // saatli etkinlik: tarih formu üzerinden
  a.ctx.openEvents();
  assert.equal(a.el("evd_nisan").value, "2026-11-14");
  a.el("evt_nisan").value = "19:00";
  a.ctx.saveEvents();
  await a.settle();
  assert.deepEqual(clone(a.data().events), { nisan: { date: "2026-11-14", time: "19:00" }, nikah: { date: "", time: "" } });

  // gün: saatten önce hâlâ sayar, saatten sonra "Bugün büyük gün"
  a.setNow(ts("2026-11-14T10:00:00+03:00") - 500);
  a.ctx.render();
  assert.match(strip(a.html("evHero")), /Söz & Nişan'a/);
  assert.equal(a.text("hD"), "0");
  assert.equal(a.text("hH"), "09");
  a.setNow(ts("2026-11-14T19:30:00+03:00"));
  a.ctx.tickHero();
  hero = strip(a.html("evHero"));
  assert.match(hero, /Bugün büyük gün!/);
  assert.match(hero, /✨ Nişan rewind'i/);

  // sonra
  a.setNow(ts("2026-11-20T12:00:00+03:00"));
  a.ctx.tickHero(); // gün değişti → yeniden çizim
  hero = strip(a.html("evHero"));
  assert.match(hero, /Nişanlandık!/);
  assert.match(hero, /6 gün oldu/);
  assert.match(hero, /Nikah tarihi belli olunca/);
  assert.equal(a.el("prepCard").style.display, "none");

  // nikah eklenince sayaç ona geçer
  a.ctx.openEvents();
  a.el("evd_nikah").value = "2027-05-01";
  a.ctx.saveEvents();
  hero = strip(a.html("evHero"));
  assert.match(hero, /Nikaha/);
  assert.match(hero, /Nişanlandık · 6 gün oldu/);
  assert.match(a.text("prepTitle"), /Nikaha kadar/);
  assert.match(a.html("evHero"), /msn done/);
});

test("sayaç: tarih yoksa boş durum gösterilir", async () => {
  const a = await fresh({ server: { events: { nisan: { date: "", time: "" } } } });
  assert.match(strip(a.html("evHero")), /Henüz tarih yok/);
});

// ---------------------------------------------------------------- rewind
test("rewind kartları (defter, tüm zamanlar, nişan) üretilir ve veriyi değiştirmez", async () => {
  const a = await dugunApp();
  a.addExpense(40000, "p1", "taki", "Alyans", "2026-10-01");
  a.addExpense(12000, "p2", "kiyafet", "Abiye", "2026-10-10");
  a.addExpense(3000, "p2", "cikolata", "Söz çikolatası", "2026-10-10");
  a.addExpense(1500, "p1", "cicek", "Çiçek", "2026-10-20");
  a.addExpense(1500, "p1", "cicek", "Çiçek", "2026-11-20"); // nişandan sonra
  a.ctx.addTodo("Söz tepsisi");
  await a.settle();

  const snapshot = JSON.stringify(a.data());
  const cards = a.ctx.rwTripCards(a.trip());
  const tops = cards.map(c => c.top);
  ["Rewind", "Toplam", "Günlük ritim", "En yüklü gün", "Kategori şampiyonu", "Birlikte", "En pahalı an", "Rozetler", "Bitti"]
    .forEach(t => assert.ok(tops.includes(t), t + " kartı yok: " + tops.join(",")));
  assert.equal(cards.find(c => c.top === "Toplam").num, 58000);
  assert.match(strip(cards.find(c => c.top === "En pahalı an").h), /40\.000 TL.*Alyans.*Ahmed ödedi/);
  assert.match(strip(cards.find(c => c.top === "Bitti").h), /Buket ❤️ Ahmed/);

  const nis = a.ctx.rwNisanCards();
  assert.ok(nis && nis.length >= 5);
  assert.equal(nis.find(c => c.top === "Toplam").num, 56500, "nişandan sonraki masraf hariç");
  assert.match(strip(nis[nis.length - 1].h), /Nişanlandık!/);

  // ikinci defter → tüm zamanlar
  a.ctx.state.newType = "tatil"; a.el("tName").value = "Kapadokya"; a.el("tBudget").value = "";
  a.ctx.newTrip();
  a.addExpense(2000, "p2", "konak", "Otel");
  const snap2 = JSON.stringify(a.data());
  const all = a.ctx.rwAllCards();
  assert.equal(all[0].top, "Tüm zamanlar");
  assert.equal(all.find(c => c.top === "Toplam").num, 60000);
  assert.match(strip(all.find(c => c.top === "Sıralama").h), /🥇 Nişan.*🥈 Kapadokya/);

  // gezinme
  a.ctx.rwStart();
  assert.ok(a.el("rw").classList.contains("open"));
  for(let i = 0; i < 30; i++) a.ctx.rwGo(1);
  assert.ok(!a.el("rw").classList.contains("open"));

  // salt okunur: analiz/karne/rewind veriyi değiştirmez
  a.ctx.analyzeDescriptions(a.ctx.validItems(a.trip()));
  a.ctx.openKarne();
  assert.match(strip(a.html("karneBox")), /Buket: .* · Ahmed: /);
  assert.equal(JSON.stringify(a.data()), snap2);
  assert.notEqual(snapshot, snap2);

  // boş defter → rewind açılmaz
  const b = await fresh();
  assert.equal(b.ctx.rwTripCards(b.trip()), null);
  b.ctx.rwStart();
  assert.ok(b.alerts.some(m => /Rewind/.test(m)));
});

// ---------------------------------------------------------------- yedek & geri yükleme
test("yedek indirilir ve başka cihazda aynen geri yüklenir", async () => {
  const a = await dugunApp();
  a.addExpense(1234.56, "p2", "mekan", "Salon");
  a.ctx.addTodo("Davetiye");
  a.ctx.addBohcaStd();
  a.ctx.downloadBackup();
  assert.equal(a.downloads.length, 1);
  const backup = a.downloads[0];
  assert.deepEqual(JSON.parse(backup), clone(a.data()));

  const b = await fresh({ now: NOW + 1000 });
  // geçersiz dosya
  b.ctx.restoreBackup("{bozuk");
  b.ctx.restoreBackup(JSON.stringify({ foo: 1 }));
  assert.equal(b.alerts.filter(m => /geçerli bir Expenses yedeği değil/.test(m)).length, 2);
  // onay verilmezse değişmez
  const bBefore = JSON.stringify(b.data());
  b.ctx.__confirm = false;
  b.ctx.restoreBackup(backup);
  assert.equal(JSON.stringify(b.data()), bBefore);

  b.ctx.__confirm = true;
  b.ctx.restoreBackup(backup);
  await b.settle();
  assert.deepEqual(clone(b.data()), JSON.parse(backup));
  assert.deepEqual(b.fb.server.app, JSON.parse(backup));
  assert.ok(b.fb.writes.some(w => w.path === "app"), "kök yazma yapılmalı");
  assert.ok(b.alerts.some(m => /Yedek yüklendi: 2 defter, 1 masraf/.test(m)), b.alerts.join("\n"));
  assert.equal(b.text("totalAmt"), tl(1234.56));
});

// ---------------------------------------------------------------- eski veri bayt bayt
test("eski veri: açılışta hiçbir şey yazılmaz, doğru okunur, yeni özellikler eski kayda dokunmaz", async () => {
  const a = await fresh({ server: LEGACY });
  a.runTimeouts(); // 2.5 sn sonraki ensureTrip
  await a.settle();
  assert.deepEqual(a.fb.writes, [], "açılışta sunucuya yazma olmamalı");
  assert.equal(JSON.stringify(a.fb.server.app), JSON.stringify(LEGACY));

  // eski veri doğru okunur
  assert.equal(a.text("tripName"), "🏖️ Bodrum");
  assert.equal(a.text("totalAmt"), tl(3770));
  assert.match(strip(a.html("balanceBox")), new RegExp("Ahmed → Buket " + tl(1415).replace(".", "\\.")));
  assert.match(strip(a.html("catBox")), /Konaklama/);
  assert.match(strip(a.html("catBox")), /Ulaşım/);
  assert.match(strip(a.html("splitPanel")), /✓ Kontrol: 570 TL \+ 3\.200 TL = 3\.770 TL/);

  // salt okunur işlemler
  a.ctx.rwTripCards(a.trip()); a.ctx.rwAllCards(); a.ctx.rwNisanCards(); a.ctx.openKarne(); a.ctx.downloadBackup();
  a.ctx.planItems(a.trip()); a.ctx.todoItems(a.trip()); a.ctx.bohcaItems("gelin");

  // yeni defter + tüm yeni özellikler
  a.ctx.state.newType = "dugun"; a.el("tName").value = "Nişan"; a.el("tBudget").value = "100000";
  a.ctx.newTrip();
  a.addExpense(500, "p1", "taki", "Yüzük");
  a.ctx.openPlan(); a.el("pTotal").value = "1000"; a.el("pDep").value = "100"; a.el("pDue").value = "2026-11-10"; a.ctx.savePlan();
  a.ctx.addTodo("Çiçek");
  a.ctx.addBohcaStd();
  a.ctx.openCatBudget(); a.el("cb_taki").value = "5000"; a.ctx.saveCatBudget();
  a.ctx.openEvents(); a.ctx.saveEvents();
  a.ctx.switchTrip("t1");
  a.ctx.render();
  a.runTimeouts();
  await a.settle();

  assert.equal(JSON.stringify(a.fb.server.app.trips.t1), JSON.stringify(LEGACY.trips.t1), "eski defter sunucuda bayt bayt aynı");
  assert.equal(JSON.stringify(a.data().trips.t1), JSON.stringify(LEGACY.trips.t1), "eski defter yerelde bayt bayt aynı");
  assert.ok(a.fb.writes.every(w => w.path !== "app/trips/t1" && !w.path.startsWith("app/trips/t1/")), a.fb.writes.map(w => w.path).join("\n"));

  // eski deftere masraf eklemek diğer kayıtları değiştirmez
  a.addExpense(80, "p2", "yemek", "Dondurma");
  await a.settle();
  const t1 = a.fb.server.app.trips.t1;
  ["e1", "e2", "e3", "bad"].forEach(k => assert.equal(JSON.stringify(t1.expenses[k]), JSON.stringify(LEGACY.trips.t1.expenses[k])));
  assert.equal(JSON.stringify(t1.meta), JSON.stringify(LEGACY.trips.t1.meta));
  assert.equal(JSON.stringify(t1.settles), JSON.stringify(LEGACY.trips.t1.settles));
  assert.equal(Object.keys(t1.expenses).length, 5);
});

test("eski veri: localStorage'daki ilk sürüm masrafları deftere taşınır (sunucusuz)", async () => {
  const old = { x1: { amt: 75, desc: "Simit", cat: "yemek", payer: "p2", ts: NOW - 864e5 } };
  const a = await fresh({ noFirebase: true, local: { expenses: old, meta: { trip: "Eski tatil", budget: 500 } } });
  assert.equal(a.text("tripName"), "🏖️ Eski tatil");
  assert.deepEqual(clone(a.trip().expenses), old);
  assert.equal(a.text("syncPill"), "yerel mod");
});

// ---------------------------------------------------------------- çevrimdışı kuyruk
test("çevrimdışı yazılar kuyrukta bekler, bağlantı gelince gönderilir", async () => {
  const a = await fresh({ server: LEGACY, connected: false });
  a.addExpense(60, "p1", "yemek", "Çay");
  await a.settle();
  assert.equal(a.ctx.state.queue.length, 1);
  assert.equal(JSON.parse(a.ls.get("queue")).length, 1);
  assert.match(a.text("syncPill"), /çevrimdışı · 1 bekliyor/);
  assert.equal(a.text("totalAmt"), tl(3830));

  a.fb.setConnected(true);
  await a.settle();
  assert.equal(a.ctx.state.queue.length, 0);
  assert.equal(a.text("syncPill"), "senkron ✓");
  assert.equal(Object.keys(a.fb.server.app.trips.t1.expenses).length, 5);
});

// ---------------------------------------------------------------- statik kurallar
test("kurallar: 5 tema, kişi renkleri, kıyas dili yok, log yok", async () => {
  const a = await fresh();
  assert.deepEqual(clone(a.ctx.THEMES.map(t => t.id)), ["nisan", "deniz", "gunbatimi", "lavanta", "gece"]);
  ["nisan", "gunbatimi", "lavanta", "gece"].forEach(t => assert.ok(HTML.includes("html[data-theme=" + t + "]"), t));
  a.ctx.applyTheme("deniz");
  assert.equal(a.ctx.document.documentElement.attr_data_theme, undefined);
  a.ctx.applyTheme("gece");
  assert.equal(a.ctx.document.documentElement["attr_data-theme"], "gece");
  assert.ok(/--p1c:/.test(HTML) && /--p2c:/.test(HTML));
  assert.equal(a.ctx.P1, "Ahmed");
  assert.equal(a.ctx.P2, "Buket");

  assert.doesNotMatch(HTML, /Ahmed vs Buket|Buket vs Ahmed|adil çizgi|fazla ödemiş/i);
  assert.doesNotMatch(APP_JS, /console\.(log|info|debug)/);

  // Eski kategori kimlikleri duruyor
  ["yemek", "ulasim", "konak", "eglence", "market", "diger"].forEach(id =>
    assert.ok(a.ctx.CATS.some(c => c.id === id), id));
  assert.deepEqual(clone(a.ctx.TYPES.map(t => t.id)), ["tatil", "dugun", "evkur", "genel"]);
});
