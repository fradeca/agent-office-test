/* Test automatici VitaFacile — service worker/PWA offline, aggiornamenti, CSP e hardening postMessage. */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const base = path.resolve(__dirname, "..");
const ORIGIN = "https://example.test";
function assert(cond, msg) { if (!cond) throw new Error("ASSERT: " + msg); }

function normKey(req) {
  const raw = typeof req === "string" ? req : (req && req.url) || String(req);
  try {
    const url = new URL(raw, ORIGIN + "/vita-facile/");
    let p = url.pathname;
    const prefix = "/vita-facile/";
    if (p.indexOf(prefix) === 0) p = p.slice(prefix.length);
    else p = p.replace(/^\//, "");
    return p || "";
  } catch (e) { return raw; }
}

const cacheStore = new Map();
const calls = [];
function makeCache(name) {
  if (!cacheStore.has(name)) cacheStore.set(name, new Map());
  const map = cacheStore.get(name);
  return {
    add(req) {
      calls.push(["add", name, normKey(req), req && req.cache]);
      map.set(normKey(req), new Response("cached:" + normKey(req), { status: 200 }));
      return Promise.resolve();
    },
    put(req, res) {
      calls.push(["put", name, normKey(req)]);
      map.set(normKey(req), res);
      return Promise.resolve();
    },
    match(req) {
      const hit = map.get(normKey(req));
      return Promise.resolve(hit ? hit.clone() : undefined);
    }
  };
}
const caches = {
  open(name) { return Promise.resolve(makeCache(name)); },
  keys() { return Promise.resolve(Array.from(cacheStore.keys())); },
  delete(name) { cacheStore.delete(name); return Promise.resolve(true); },
  match(req) {
    for (const map of cacheStore.values()) {
      if (map.has(normKey(req))) return Promise.resolve(map.get(normKey(req)).clone());
    }
    return Promise.resolve(undefined);
  }
};

class FakeRequest {
  constructor(url, opts) {
    opts = opts || {};
    this.url = String(url);
    this.method = opts.method || "GET";
    this.mode = opts.mode || "cors";
    this.cache = opts.cache || "default";
  }
}

let fetchImpl = () => Promise.reject(new Error("offline"));
const fetchCalls = [];
function fakeFetch(req, opts) {
  fetchCalls.push({ url: normKey(req), opts: opts || null });
  return fetchImpl(req, opts);
}

const listeners = {};
let skipWaitingCalled = false, claimCalled = false;
const swSelf = {
  location: { origin: ORIGIN },
  addEventListener(type, fn) { listeners[type] = fn; },
  skipWaiting() { skipWaitingCalled = true; return Promise.resolve(); },
  clients: { claim() { claimCalled = true; return Promise.resolve(); } }
};

const swCode = fs.readFileSync(path.join(base, "sw.js"), "utf8");
const ctx = vm.createContext({
  self: swSelf, caches, fetch: fakeFetch, Request: FakeRequest, Response, URL, console, Promise, setTimeout
});
vm.runInContext(swCode, ctx, { filename: "sw.js" });

(async () => {
  // 1. Installazione: tutti gli asset vengono messi in cache
  assert(typeof listeners.install === "function" && typeof listeners.activate === "function" && typeof listeners.fetch === "function", "eventi service worker registrati");
  let installP = null;
  listeners.install({ waitUntil(p) { installP = p; } });
  await installP;
  assert(skipWaitingCalled, "skipWaiting chiamato all'installazione");
  const added = calls.filter((c) => c[0] === "add");
  assert(added.length >= 30, "asset dell'app messi in cache");
  assert(added.every((c) => c[3] === "reload"), "cache.add usa cache: reload per evitare file vecchi");
  const cachedNames = added.map((c) => c[2]);
  assert(cachedNames.includes("index.html") && cachedNames.includes("js/app.js") && cachedNames.includes("garage/index.html"), "asset principali in cache");
  assert(cachedNames.includes("js/crypto.js") && cachedNames.includes("vendor/pdfjs/pdf.min.js"), "cifratura e PDF.js in cache offline");
  assert(cachedNames.includes("js/tour.js"), "tour di primo accesso in cache offline");
  assert(cachedNames.includes("js/cloud-config.js") && cachedNames.includes("js/cloud-sync.js"), "moduli sync cloud in cache offline");

  // 2. Attivazione: rimuove solo le cache vecchie di VitaFacile
  cacheStore.set("vitafacile-v14", new Map());
  cacheStore.set("altra-app-v1", new Map());
  let activateP = null;
  listeners.activate({ waitUntil(p) { activateP = p; } });
  await activateP;
  assert(!cacheStore.has("vitafacile-v14"), "vecchia cache VitaFacile rimossa");
  assert(cacheStore.has("altra-app-v1"), "cache di altre app non toccata");
  assert(claimCalled, "clients.claim chiamato");

  // 3. Navigazione online: rete prima e copia in cache
  let responded = null;
  fetchImpl = () => Promise.resolve(new Response("<html>nuova</html>", { status: 200 }));
  listeners.fetch({
    request: new FakeRequest(ORIGIN + "/vita-facile/index.html", { mode: "navigate" }),
    respondWith(p) { responded = p; }
  });
  const navRes = await responded;
  assert((await navRes.text()).includes("nuova"), "navigazione online usa la rete");
  const navCache = cacheStore.get("vitafacile-v19") || Array.from(cacheStore.values()).find((m) => m.has("index.html"));
  assert(navCache && navCache.has("index.html"), "navigazione online aggiorna la cache");

  // 4. Navigazione offline: fallback alla cache e a index.html
  fetchImpl = () => Promise.reject(new Error("offline"));
  responded = null;
  listeners.fetch({
    request: new FakeRequest(ORIGIN + "/vita-facile/index.html", { mode: "navigate" }),
    respondWith(p) { responded = p; }
  });
  const offNav = await responded;
  assert(offNav && typeof offNav.text === "function", "navigazione offline dalla cache");
  responded = null;
  listeners.fetch({
    request: new FakeRequest(ORIGIN + "/vita-facile/altra-pagina", { mode: "navigate" }),
    respondWith(p) { responded = p; }
  });
  const offFallback = await responded;
  assert(offFallback && typeof offFallback.text === "function", "navigazione offline senza cache usa index.html");

  // 5. Asset online: rete con no-cache, poi aggiornamento cache
  fetchCalls.length = 0;
  fetchImpl = () => Promise.resolve(new Response("js nuovo", { status: 200 }));
  responded = null;
  listeners.fetch({
    request: new FakeRequest(ORIGIN + "/vita-facile/js/app.js", { mode: "cors" }),
    respondWith(p) { responded = p; }
  });
  const assetRes = await responded;
  assert((await assetRes.text()) === "js nuovo", "asset online dalla rete");
  assert(fetchCalls[0] && fetchCalls[0].opts && fetchCalls[0].opts.cache === "no-cache", "asset richiesto con no-cache per evitare versioni miste");
  await new Promise((r) => setTimeout(r, 10));

  // 6. Asset offline: fallback alla cache
  fetchImpl = () => Promise.reject(new Error("offline"));
  responded = null;
  listeners.fetch({
    request: new FakeRequest(ORIGIN + "/vita-facile/js/app.js", { mode: "cors" }),
    respondWith(p) { responded = p; }
  });
  const offAsset = await responded;
  assert(offAsset && typeof offAsset.text === "function", "asset offline dalla cache");

  // 7. Richieste non GET o cross-origin non intercettate
  responded = null;
  listeners.fetch({
    request: new FakeRequest(ORIGIN + "/vita-facile/api", { method: "POST" }),
    respondWith(p) { responded = p; }
  });
  assert(responded === null, "POST non intercettato dal service worker");
  responded = null;
  listeners.fetch({
    request: new FakeRequest("https://altro.example/x.js", { mode: "cors" }),
    respondWith(p) { responded = p; }
  });
  assert(responded === null, "richiesta cross-origin non intercettata");

  // 8. Elenco ASSETS completo rispetto a index.html e file presenti
  const indexHtml = fs.readFileSync(path.join(base, "index.html"), "utf8");
  const scriptSrcs = Array.from(indexHtml.matchAll(/<script\s+src="([^"]+)"/g)).map((m) => m[1]);
  const cachedSet = new Set(cachedNames);
  for (const src of scriptSrcs) assert(cachedSet.has(src), "script di index.html presente in ASSETS: " + src);
  assert(cachedSet.has("styles.css") && cachedSet.has("manifest.webmanifest"), "CSS e manifest in ASSETS");
  for (const asset of cachedNames) {
    if (!asset) continue;
    assert(fs.existsSync(path.join(base, asset)), "asset in ASSETS esiste: " + asset);
  }
  const garageHtml = fs.readFileSync(path.join(base, "garage/index.html"), "utf8");
  for (const m of garageHtml.matchAll(/<script\s+src="([^"]+)"/g)) {
    const resolved = path.posix.normalize(path.posix.join("garage", m[1]));
    assert(cachedSet.has(resolved), "script del Garage presente in ASSETS: " + resolved);
  }

  // 9. Aggiornamento PWA gestito nell'app
  const appJs = fs.readFileSync(path.join(base, "js/app.js"), "utf8");
  assert(appJs.includes("updateViaCache") && appJs.includes("controllerchange") && appJs.includes("visibilitychange"), "controllo aggiornamenti e avviso nuova versione in app.js");
  assert(/register\("sw\.js"/.test(appJs), "registrazione service worker presente");

  // 10. CSP e postMessage con origin esplicito
  for (const [file, html] of [["index.html", indexHtml], ["garage/index.html", garageHtml]]) {
    assert(/http-equiv="Content-Security-Policy"/.test(html), "CSP presente in " + file);
    assert(/object-src 'none'/.test(html) && /base-uri 'self'/.test(html), "CSP restrittiva in " + file);
    assert(/frame-src 'self' file:/.test(html), "CSP consente iframe Garage in " + file);
  }
  const garageApp = fs.readFileSync(path.join(base, "garage/app.js"), "utf8");
  assert(appJs.includes("sameOriginTarget") && appJs.includes("ev.origin !== window.location.origin"), "postMessage parent verificato");
  assert(garageApp.includes("vfTargetOrigin") && garageApp.includes("ev.origin!==window.location.origin"), "postMessage Garage verificato");
  assert(!appJs.includes('postMessage({ type: "vf-request-garage" }, "*")'), "nessun postMessage con wildcard nel parent");
  assert(!garageApp.includes('window.parent.postMessage({type:"vf-garage-data",data:slimGarage(DB)},"*")'), "nessun postMessage con wildcard nel Garage");

  console.log("OK PWA/sicurezza web: install/activate/fetch offline, asset completi, aggiornamenti, CSP, postMessage con origin");
})().catch((e) => { console.error("FAIL", e); process.exit(1); });
