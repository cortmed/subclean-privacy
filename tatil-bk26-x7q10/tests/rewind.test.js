// 🎬 Rewind 2.0: hikâye gibi otomatik ilerleme, basılı tutunca durma, müzik, kıyas yok.
// Çalıştırma (tatil-bk26-x7q10 klasöründen):  node --test tests/
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, strip, ts, clone } = require("./harness");

const NOW = ts("2026-12-15T12:00:00+03:00");
const TRIP = {
  activeTrip: "t1",
  trips: { t1: { meta: { name: "Bodrum", budget: 20000, created: 1 }, expenses: {
    e1: { amt: 450, desc: "Balık", cat: "yemek", payer: "p1", ts: ts("2026-07-02T20:30:00+03:00") },
    e2: { amt: 1200, desc: "Otel", cat: "konak", payer: "p2", ts: ts("2026-07-03T10:00:00+03:00") },
    e3: { amt: 300, desc: "Taksi", cat: "ulasim", payer: "p1", ts: ts("2026-07-04T11:00:00+03:00") }
  } } }
};
async function app(extra){
  const a = loadApp(Object.assign({ now: NOW, server: clone(TRIP) }, extra || {}));
  await a.settle();
  return a;
}
function fakeNode(){
  return new Proxy(function(){}, { get(t, k){ if(k === Symbol.toPrimitive) return () => 0; return fakeNode(); }, set(){ return true; }, apply(){ return fakeNode(); } });
}
function fakeAudio(a){
  const made = [];
  a.ctx.AudioContext = function(){
    const me = { closed: false, currentTime: 0, state: "running", destination: fakeNode(), sampleRate: 44100 };
    me.close = () => { me.closed = true; return Promise.resolve(); };
    me.resume = () => { me.state = "running"; return Promise.resolve(); };
    me.suspend = () => { me.state = "suspended"; return Promise.resolve(); };
    ["createGain", "createOscillator", "createBufferSource", "createBiquadFilter", "createDynamicsCompressor", "createStereoPanner", "createConvolver", "createDelay"]
      .forEach(k => { me[k] = () => fakeNode(); });
    me.createBuffer = (c, n) => ({ getChannelData: () => new Float32Array(Math.max(1, n | 0)) });
    made.push(me);
    return me;
  };
  return made;
}
const open = a => a.el("rw").classList.contains("open");

test("rewind kartları kendiliğinden ilerler; son kartta durur, kapanmaz", async () => {
  const a = await app();
  a.ctx.rwStart();
  const n = a.ctx.rw.cards.length;
  assert.ok(n > 3);
  assert.equal(a.ctx.rw.i, 0);
  a.runTimeouts();
  assert.equal(a.ctx.rw.i, 1);
  for(let k = 0; k < n + 5; k++) a.runTimeouts();
  assert.equal(a.ctx.rw.i, n - 1);
  assert.ok(open(a), "son kartta açık kalmalı");
});

test("ilerleme çubuğu: geçenler dolu, şimdiki dolmakta, sonrakiler boş", async () => {
  const a = await app();
  a.ctx.rwStart();
  a.ctx.rwGo(1);
  const bars = a.html("rwBars");
  assert.match(bars, /^<i class="on"><b><\/b><\/i><i class="now"><b[^>]*><\/b><\/i><i><b><\/b><\/i>/);
});

test("duraklatınca ilerlemez, devam edince ilerler", async () => {
  const a = await app();
  a.ctx.rwStart();
  a.ctx.rwPause();
  a.runTimeouts();
  assert.equal(a.ctx.rw.i, 0);
  assert.ok(a.el("rw").classList.contains("paused"));
  a.ctx.rwResume();
  a.runTimeouts();
  assert.equal(a.ctx.rw.i, 1);
});

test("basılı tutunca durur; bırakınca sürer ve o dokunuş kart değiştirmez", async () => {
  const a = await app();
  a.ctx.rwStart();
  a.ctx.rwDown();
  a.runTimeouts();               // basılı tutma süresi doldu (ilerleme zamanlayıcısı eski kuşakta kaldı)
  assert.equal(a.ctx.rw.paused, true);
  assert.equal(a.ctx.rw.i, 0);
  a.ctx.rwUp();
  a.ctx.rwTap(1);
  assert.equal(a.ctx.rw.i, 0, "bırakma dokunuşu ileri geçmemeli");
  assert.equal(a.ctx.rw.paused, false);
  a.ctx.rwTap(1);
  assert.equal(a.ctx.rw.i, 1);
  a.ctx.rwTap(-1);
  assert.equal(a.ctx.rw.i, 0);
});

test("kısa dokunuş: ileri/geri; son karttan ileri kapanır", async () => {
  const a = await app();
  a.ctx.rwStart();
  a.ctx.rwDown(); a.ctx.rwUp(); a.ctx.rwTap(1);
  assert.equal(a.ctx.rw.i, 1);
  for(let k = 0; k < 30; k++) a.ctx.rwTap(1);
  assert.ok(!open(a));
});

test("arka plana geçince durur, dönünce sürer; müzik bağlamı askıya alınır", async () => {
  const a = await app();
  const made = fakeAudio(a);
  a.ctx.rwStart();
  assert.equal(made.length, 1, "müzik tek bağlamla başlar");
  a.ctx.document.hidden = true; a.ctx.rwVis();
  assert.equal(made[0].state, "suspended");
  a.runTimeouts();
  assert.equal(a.ctx.rw.i, 0);
  a.ctx.document.hidden = false; a.ctx.rwVis();
  assert.equal(made[0].state, "running");
  a.runTimeouts();
  assert.equal(a.ctx.rw.i, 1);
});

test("müzik: kart geçişleri yeni bağlam açmaz, kapatınca bağlam kapanır", async () => {
  const a = await app();
  const made = fakeAudio(a);
  a.ctx.rwStart();
  a.ctx.rwGo(1); a.ctx.rwGo(1); a.ctx.rwGo(-1);
  for(let k = 0; k < 4; k++) a.runTimeouts();
  assert.equal(made.length, 1);
  a.ctx.rwClose();
  assert.equal(made.filter(c => !c.closed).length, 0);
});

test("sessiz düğmesi tercihi hatırlar; sessizde ses bağlamı açılmaz", async () => {
  const a = await app();
  const made = fakeAudio(a);
  a.ctx.rwStart();
  assert.match(a.html("rwMute"), /🔊/);
  a.ctx.rwToggleMute();
  assert.equal(a.ls.get("rwMute"), "1");
  assert.match(a.html("rwMute"), /🔇/);
  assert.equal(made.filter(c => !c.closed).length, 0);
  a.ctx.rwClose();
  a.ctx.rwStart();
  assert.equal(made.length, 1, "sessizken yeniden açılışta bağlam yok");
  a.ctx.rwToggleMute();
  assert.equal(a.ls.get("rwMute"), "0");
  assert.equal(made.filter(c => !c.closed).length, 1);
});

test("ses ve animasyon desteği olmayan ortamda rewind sorunsuz çalışır", async () => {
  const a = await app();
  a.ctx.rwStart();
  for(let k = 0; k < 12; k++){ a.ctx.rwGo(1); a.runTimeouts(); }
  assert.ok(!open(a) || a.ctx.rw.i === a.ctx.rw.cards.length - 1);
});

test("kart girişleri farklı animasyonlarla gelir", async () => {
  const a = await app();
  a.ctx.rwStart();
  const seen = new Set();
  for(let k = 0; k < 5; k++){ seen.add(a.el("rwBody").className); a.ctx.rwGo(1); }
  assert.ok(seen.size >= 3, [...seen].join(","));
});

test("rozetlerde kıyas yok: 'Kasa' rozeti çıkmaz", async () => {
  const a = await app();
  const o = a.ctx.rwAgg([
    { amt: 9000, payer: "p1", cat: "yemek", ts: ts("2026-07-02T12:00:00+03:00") },
    { amt: 500, payer: "p2", cat: "yemek", ts: ts("2026-07-02T13:00:00+03:00") }
  ]);
  const b = a.ctx.rwBadges(o, 0).join(" ");
  assert.doesNotMatch(b, /Kasa/);
  const cards = a.ctx.rwTripCards(a.trip()).map(c => strip(c.h)).join(" ");
  assert.doesNotMatch(cards, /Kasa/);
});
