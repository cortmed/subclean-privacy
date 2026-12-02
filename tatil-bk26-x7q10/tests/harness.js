// Expenses test düzeneği: index.html içindeki son <script> bloğunu sahte DOM, localStorage,
// Firebase ve sabit saat ile bir vm bağlamında çalıştırır. Harici bağımlılık yok (sadece Node).
"use strict";
process.env.TZ = "Europe/Istanbul";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const HTML_PATH = process.env.EXPENSES_HTML || path.join(__dirname, "..", "index.html");
const HTML = fs.readFileSync(HTML_PATH, "utf8");

function lastScript(html){
  const re = /<script>([\s\S]*?)<\/script>/g;
  let m, last = null;
  while((m = re.exec(html))) last = m[1];
  if(!last) throw new Error("index.html içinde inline <script> bulunamadı");
  return last;
}
const APP_JS = lastScript(HTML);

function decodeAttr(s){
  return s.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

// ---------------- Sahte DOM ----------------
function makeDom(){
  const byId = new Map();
  const known = new Set();
  const created = [];

  function classList(){
    const s = new Set();
    return {
      add: (...c) => c.forEach(x => s.add(x)),
      remove: (...c) => c.forEach(x => s.delete(x)),
      contains: c => s.has(c),
      toggle: c => (s.has(c) ? (s.delete(c), false) : (s.add(c), true)),
      _set: s
    };
  }

  function registerFromHtml(html){
    const tagRe = /<[a-zA-Z][^>]*\bid="([^"]+)"[^>]*>/g;
    let m;
    while((m = tagRe.exec(html))){
      const id = m[1];
      known.add(id);
      const vm2 = /\bvalue="([^"]*)"/.exec(m[0]);
      const el = getOrCreate(id);
      el.value = vm2 ? decodeAttr(vm2[1]) : (el.value || "");
      el.textContent = "";
    }
  }

  function makeEl(tag, id){
    let inner = "";
    const el = {
      tagName: (tag || "div").toUpperCase(),
      id: id || "",
      value: "",
      textContent: "",
      placeholder: "",
      className: "",
      type: "",
      style: {},
      classList: classList(),
      children: [],
      offsetWidth: 100,
      onclick: null,
      get innerHTML(){ return inner; },
      set innerHTML(v){
        inner = String(v);
        el.children = [];
        if(inner) registerFromHtml(inner);
      },
      appendChild(c){ el.children.push(c); return c; },
      remove(){},
      focus(){},
      click(){ if(typeof el.onclick === "function") el.onclick(); },
      scrollIntoView(){},
      addEventListener(){},
      setAttribute(k, v){ el["attr_" + k] = v; },
      removeAttribute(k){ delete el["attr_" + k]; },
      getContext(){ return null; }
    };
    return el;
  }

  function getOrCreate(id){
    if(!byId.has(id)) byId.set(id, makeEl("div", id));
    return byId.get(id);
  }

  registerFromHtml(HTML.slice(0, HTML.lastIndexOf("<script>")));

  const documentElement = makeEl("html");
  const document = {
    documentElement,
    body: makeEl("body"),
    head: makeEl("head"),
    getElementById(id){ return known.has(id) ? getOrCreate(id) : null; },
    createElement(tag){ const e = makeEl(tag); created.push(e); return e; },
    addEventListener(){}
  };
  return { document, byId, known, created };
}

// ---------------- Sahte Firebase (bellekte RTDB) ----------------
function makeFirebase(serverData, opts){
  opts = opts || {};
  const server = { app: serverData === undefined ? null : clone(serverData) };
  const writes = [];
  const listeners = [];
  let connectedCb = null;
  const fb = {
    server, writes,
    connected: opts.connected !== false,
    apps: [],
    initializeApp(cfg){ fb.apps.push(cfg); },
    database(){
      return {
        ref(p){
          return {
            on(evt, cb){
              if(p === ".info/connected"){ connectedCb = cb; cb({ val: () => fb.connected }); return; }
              if(p === "app"){ listeners.push(cb); cb({ val: () => clone(server.app) }); }
            },
            set(v){
              if(!fb.connected) return new Promise(() => {}); // asılı kalır (çevrimdışı)
              if(opts.filesError && p.indexOf("files/") === 0) return Promise.reject({ code: opts.filesError });
              writes.push({ path: p, value: clone(v) });
              setPath(server, p, clone(v));
              return Promise.resolve().then(() => {
                listeners.forEach(cb => cb({ val: () => clone(server.app) }));
              });
            },
            remove(){ return this.set(null); },
            once(){
              if(!fb.connected) return new Promise(() => {});
              let node = server;
              for(const k of p.split("/")){ node = node && typeof node === "object" ? node[k] : undefined; }
              return Promise.resolve({ val: () => clone(node) });
            }
          };
        }
      };
    },
    auth(){
      return {
        onAuthStateChanged(cb){ cb({ uid: "test" }); },
        signInAnonymously(){ return Promise.resolve(); }
      };
    },
    setConnected(v){ fb.connected = v; if(connectedCb) connectedCb({ val: () => v }); }
  };
  return fb;
}

function setPath(root, p, v){
  const parts = p.split("/");
  let node = root;
  for(let i = 0; i < parts.length - 1; i++){
    if(typeof node[parts[i]] !== "object" || node[parts[i]] === null) node[parts[i]] = {};
    node = node[parts[i]];
  }
  const last = parts[parts.length - 1];
  if(v === null) delete node[last]; else node[last] = v;
  prune(root);
}
// Firebase boş düğüm saklamaz
function prune(o){
  if(!o || typeof o !== "object") return o;
  Object.keys(o).forEach(k => {
    if(o[k] && typeof o[k] === "object"){ prune(o[k]); if(!Object.keys(o[k]).length) delete o[k]; }
  });
  return o;
}

function clone(x){ return x === undefined || x === null ? (x === undefined ? null : null) : JSON.parse(JSON.stringify(x)); }

// ---------------- Uygulamayı başlat ----------------
// opts: { now, server (app/ verisi), local (localStorage başlangıcı), connected, noFirebase, filesError (files/ yazımında hata kodu) }
function loadApp(opts){
  opts = opts || {};
  const dom = makeDom();
  const ls = new Map();
  Object.entries(opts.local || {}).forEach(([k, v]) => ls.set(k, JSON.stringify(v)));
  const alerts = [], confirms = [], downloads = [];
  const fb = makeFirebase(opts.server, { connected: opts.connected, filesError: opts.filesError });
  const timers = [];

  const sandbox = {
    console,
    document: dom.document,
    localStorage: {
      getItem: k => (ls.has(k) ? ls.get(k) : null),
      setItem: (k, v) => ls.set(k, String(v)),
      removeItem: k => ls.delete(k)
    },
    navigator: { userAgent: "node-test", standalone: false },
    location: { protocol: "file:", reload(){ sandbox.__reloaded = true; } },
    alert: m => alerts.push(String(m)),
    confirm: m => { confirms.push(String(m)); return sandbox.__confirm !== false; },
    prompt: (m, d) => (sandbox.__prompt !== undefined ? sandbox.__prompt : d),
    setTimeout: (fn, ms) => { timers.push({ fn, ms, type: "t" }); return timers.length; },
    clearTimeout: () => {},
    setInterval: (fn, ms) => { timers.push({ fn, ms, type: "i" }); return timers.length; },
    clearInterval: () => {},
    matchMedia: () => ({ matches: false }),
    addEventListener: () => {},
    innerWidth: 400, innerHeight: 800,
    Blob: function(parts, o){ this.text = parts.join(""); this.type = o && o.type; },
    URL: { createObjectURL: b => { downloads.push(b.text); return "blob:x"; }, revokeObjectURL(){} },
    FileReader: function(){
      const r = this;
      r.readAsText = f => { r.result = typeof f === "string" ? f : f.text; r.onload && r.onload(); };
      r.readAsDataURL = f => { r.result = f.dataUrl; Promise.resolve().then(() => r.onload && r.onload()); };
    },
    Image: function(){},
    __confirm: true
  };
  if(!opts.noFirebase) sandbox.firebase = fb;
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);

  // Sabit saat: Date.now ve argümansız new Date() test saatini döndürür.
  vm.runInContext(`(function(){
    var RD = Date, now = ${Number(opts.now || Date.parse("2026-11-01T12:00:00+03:00"))};
    function D(){
      if(!(this instanceof D)) return new RD(now).toString();
      var a = Array.prototype.slice.call(arguments);
      return a.length ? new (Function.prototype.bind.apply(RD, [null].concat(a)))() : new RD(now);
    }
    D.prototype = RD.prototype; D.now = function(){ return now++; }; /* her çağrıda +1 ms: kimlik çakışmasın */ D.UTC = RD.UTC; D.parse = RD.parse;
    Date = D;
    this.__setNow = function(t){ now = t; };
  })();`, sandbox);

  vm.runInContext(APP_JS, sandbox, { filename: "index.html<script>" });

  const app = {
    ctx: sandbox, dom, fb, ls, alerts, confirms, downloads, timers,
    el: id => dom.document.getElementById(id),
    html: id => { const e = dom.document.getElementById(id); return e ? e.innerHTML : null; },
    text: id => { const e = dom.document.getElementById(id); return e ? e.textContent : null; },
    data: () => sandbox.state.data,
    trip: () => sandbox.currentTrip(),
    tid: () => sandbox.state.data.activeTrip,
    setNow: t => { sandbox.__setNow(t); },
    // Promise zincirlerinin (flushQueue → set → dinleyici) bitmesini bekler
    settle: async () => { for(let i = 0; i < 20; i++) await new Promise(r => setImmediate(r)); },
    runTimeouts: () => {
      const t = timers.filter(x => x.type === "t");
      timers.splice(0, timers.length, ...timers.filter(x => x.type !== "t"));
      t.forEach(x => x.fn());
    },
    // Formdan masraf ekleme (arayüz yoluyla)
    addExpense(amt, payer, cat, desc, dateStr){
      sandbox.state.editId = null;
      sandbox.openSheet("add");
      app.el("fAmt").value = String(amt);
      app.el("fDesc").value = desc || "";
      if(dateStr) app.el("fDate").value = dateStr;
      sandbox.state.selPayer = payer;
      if(cat) sandbox.state.selCat = cat;
      sandbox.saveExpense();
      return sandbox.state.justAdded;
    }
  };
  return app;
}

// Tüm masrafların düz metni (HTML etiketleri ayıklanmış)
function strip(html){ return String(html || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim(); }

// tr-TR para biçimi (uygulamadaki fmt ile aynı)
function tl(n){ return new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 }).format(n) + " TL"; }

function ts(iso){ return Date.parse(iso); }

module.exports = { loadApp, strip, tl, ts, HTML, APP_JS, clone };
