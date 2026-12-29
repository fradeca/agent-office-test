/* Test end-to-end in Chrome headless: passphrase + DEK/KEK, chiave di recupero,
   blocco/sblocco, cambio passphrase, backup cifrato, PWA/service worker.
   Uso: npm run test:e2e   (richiede Chrome/Edge installato, o CHROME_PATH) */
"use strict";
const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const PORT = Number(process.env.VF_E2E_PORT) || 8785;
const CDP_PORT = Number(process.env.VF_E2E_CDP_PORT) || 9345;
const MIME = { ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml" };

function findChrome() {
  const list = [];
  if (process.env.CHROME_PATH) list.push(process.env.CHROME_PATH);
  if (process.platform === "win32") {
    list.push(
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
      "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
    );
  } else if (process.platform === "darwin") {
    list.push("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium");
  } else {
    list.push("/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser");
  }
  for (const p of list) { try { if (fs.existsSync(p)) return p; } catch (e) {} }
  return "";
}

const chromePath = findChrome();
if (!chromePath) {
  console.log("SKIP test e2e: Chrome/Edge non trovato. Imposta CHROME_PATH per eseguirlo.");
  process.exit(0);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let chrome = null, server = null, ws = null, userDir = "";
function cleanup() {
  try { if (ws) ws.close(); } catch (e) {}
  try { if (chrome) chrome.kill(); } catch (e) {}
  try { if (server) server.close(); } catch (e) {}
  if (userDir) { try { setTimeout(() => { try { fs.rmSync(userDir, { recursive: true, force: true }); } catch (e) {} }, 400); } catch (e) {} }
}

(async () => {
  server = http.createServer((req, res) => {
    let u = decodeURIComponent(req.url.split("?")[0]); if (u === "/") u = "/index.html";
    const file = path.join(ROOT, u);
    if (!file.startsWith(path.resolve(ROOT)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end("nf"); return; }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-store" });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(PORT, "127.0.0.1", r));
  userDir = fs.mkdtempSync(path.join(os.tmpdir(), "vita-facile-e2e-"));
  const args = ["--headless=new", "--disable-gpu", "--no-first-run", "--remote-debugging-port=" + CDP_PORT, "--user-data-dir=" + userDir, "--window-size=1440,1000", "about:blank"];
  if (process.platform === "linux") args.unshift("--no-sandbox", "--disable-dev-shm-usage");
  chrome = spawn(chromePath, args, { stdio: "ignore" });
  let targets = null;
  for (let i = 0; i < 60; i++) {
    try { targets = await (await fetch("http://127.0.0.1:" + CDP_PORT + "/json/list")).json(); if (targets.some((t) => t.type === "page")) break; } catch (e) {}
    await sleep(250);
  }
  const page = targets && targets.find((t) => t.type === "page");
  if (!page) throw new Error("Chrome headless non ha esposto una pagina CDP.");
  const WS = globalThis.WebSocket || require("ws");
  ws = new WS(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0; const pending = {}; const events = [];
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending[msg.id]) { pending[msg.id](msg); delete pending[msg.id]; }
    else if (msg.method === "Runtime.exceptionThrown") events.push("EXC: " + ((msg.params.exceptionDetails.exception && msg.params.exceptionDetails.exception.description) || msg.params.exceptionDetails.text));
    else if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") events.push("CONSOLE: " + msg.params.args.map((a) => a.value || a.description || "").join(" "));
  };
  const send = (method, params) => new Promise((res) => { const id = ++seq; pending[id] = res; ws.send(JSON.stringify({ id, method, params: params || {} })); });
  const evalJs = async (expr, awaitPromise) => {
    const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: !!awaitPromise });
    if (r.result && r.result.exceptionDetails) return { __error: (r.result.exceptionDetails.exception && r.result.exceptionDetails.exception.description) || r.result.exceptionDetails.text };
    return r.result && r.result.result ? r.result.result.value : undefined;
  };
  const navigate = async () => { await send("Page.navigate", { url: "http://127.0.0.1:" + PORT + "/index.html" }); await sleep(1800); };
  await send("Runtime.enable"); await send("Page.enable");
  await navigate();

  const out = { errors: [] };
  const check = (cond, msg) => { if (!cond) out.errors.push(msg); };

  // 0. Gate di primo avvio: schermata account unificata, form accesso/registrazione, poi «Continua senza account»
  out.gate = await evalJs(`(async function(){
    function W(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
    var t0 = Date.now();
    while (!document.getElementById('vfAccountScreen') && Date.now() - t0 < 6000) await W(100);
    var screen = document.getElementById('vfAccountScreen');
    function btnByText(root, re) {
      return Array.prototype.slice.call((root || document).querySelectorAll('button')).filter(function(b){ return re.test(b.textContent || ''); })[0] || null;
    }
    var welcome = (screen && screen.innerText) || '';
    var hasCreate = !!btnByText(screen, /Crea account/);
    var hasLogin = !!btnByText(screen, /^\\s*Accedi\\s*$/);
    var hasSkip = !!btnByText(screen, /Continua senza account/);
    var freshBefore = localStorage.getItem('vitaFacile.v1') === null && localStorage.getItem('vitaFacile.security.v1') === null;
    var createBtn = btnByText(screen, /Crea account/);
    if (createBtn) createBtn.click();
    await W(150);
    var signupFields = ['accEmail','accPassword','accPassword2','accPassphrase','accPassphrase2','accAutoLock'].every(function(id){ return !!document.getElementById(id); });
    var signupMode = (document.getElementById('vfAccountForm') || {}).dataset ? document.getElementById('vfAccountForm').dataset.mode : '';
    // Validazione lato client: password diverse mostrano errore senza chiamare la rete
    document.getElementById('accEmail').value = 'test@example.test';
    document.getElementById('accPassword').value = 'password-account-1';
    document.getElementById('accPassword2').value = 'password-diversa';
    document.getElementById('accPassphrase').value = 'passphrase-archivio-1';
    document.getElementById('accPassphrase2').value = 'passphrase-archivio-1';
    document.getElementById('vfAccountForm').requestSubmit();
    await W(120);
    var mismatchErr = (document.getElementById('vfAccountErr') || {}).textContent || '';
    var back1 = btnByText(screen, /Indietro/);
    if (back1) back1.click();
    await W(120);
    var loginBtn = btnByText(document.getElementById('vfAccountScreen'), /^\\s*Accedi\\s*$/);
    if (loginBtn) loginBtn.click();
    await W(150);
    var loginFields = ['accEmail','accPassword','accPassphrase','accAutoLock'].every(function(id){ return !!document.getElementById(id); }) && !document.getElementById('accPassword2');
    var loginMode = (document.getElementById('vfAccountForm') || {}).dataset ? document.getElementById('vfAccountForm').dataset.mode : '';
    var back2 = btnByText(document.getElementById('vfAccountScreen'), /Indietro/);
    if (back2) back2.click();
    await W(120);
    var skipBtn = btnByText(document.getElementById('vfAccountScreen'), /Continua senza account/);
    if (skipBtn) skipBtn.click();
    t0 = Date.now();
    while (document.getElementById('vfAccountScreen') && Date.now() - t0 < 4000) await W(80);
    return {
      shown: !!screen, welcome: welcome.slice(0, 200), hasCreate: hasCreate, hasLogin: hasLogin, hasSkip: hasSkip,
      freshBefore: freshBefore, signupFields: signupFields, signupMode: signupMode,
      mismatchErr: mismatchErr, loginFields: loginFields, loginMode: loginMode,
      skipped: !document.getElementById('vfAccountScreen')
    };
  })()`, true);
  check(out.gate && out.gate.shown && out.gate.hasCreate && out.gate.hasLogin && out.gate.hasSkip && out.gate.freshBefore && out.gate.signupFields && out.gate.signupMode === 'signup' && /non coincidono/i.test(out.gate.mismatchErr) && out.gate.loginFields && out.gate.loginMode === 'login' && out.gate.skipped, "welcome account gate failed: " + JSON.stringify(out.gate));

  // 0b. Tour di primo accesso: appare da solo, si sfoglia, si chiude e non riappare
  out.tour = await evalJs(`(async function(){
    function W(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
    var t0 = Date.now();
    while (!document.getElementById('vfTourRoot') && Date.now() - t0 < 5000) await W(100);
    var root = document.getElementById('vfTourRoot');
    if (!root) return { shown: false };
    var firstTitle = (document.getElementById('vfTourTitle')||{}).textContent || '';
    var firstCount = (document.querySelector('.tour-count')||{}).textContent || '';
    var dots = document.querySelectorAll('.tour-dot').length;
    var total = (VF.tour.steps || []).length;
    var next1 = document.querySelector('#vfTourPop .tour-next');
    var hasNext = !!next1;
    if (next1) next1.click();
    await W(350);
    var title2 = (document.getElementById('vfTourTitle')||{}).textContent || '';
    var spot = document.getElementById('vfTourSpot');
    var spotVisible = !!(spot && spot.offsetWidth > 0 && spot.offsetHeight > 0);
    var next2 = document.querySelector('#vfTourPop .tour-next');
    if (next2) next2.click();
    await W(350);
    var title3 = (document.getElementById('vfTourTitle')||{}).textContent || '';
    var navSpot = (function(){
      var s = document.getElementById('vfTourSpot');
      var sb = document.getElementById('sidebar');
      if (!s || !sb) return false;
      var sr = s.getBoundingClientRect();
      var br = sb.getBoundingClientRect();
      return sr.width > 0 && sr.height > 0 && sr.left < br.right + 20 && sr.right > br.left;
    })();
    for (var i = 2; i < total - 1; i++) {
      var nb = document.querySelector('#vfTourPop .tour-next');
      if (!nb) break;
      nb.click();
      await W(160);
    }
    var lastTitle = (document.getElementById('vfTourTitle')||{}).textContent || '';
    var lastBtn = document.querySelector('#vfTourPop .tour-next');
    if (lastBtn) lastBtn.click();
    await W(300);
    return {
      shown: true, firstTitle: firstTitle, firstCount: firstCount, dots: dots, total: total, hasNext: hasNext,
      title2: title2, spotVisible: spotVisible, title3: title3, navSpot: navSpot, lastTitle: lastTitle,
      closed: !document.getElementById('vfTourRoot'), seen: VF.tour.isSeen(),
      stored: localStorage.getItem('vitaFacile.tour.v1')
    };
  })()`, true);
  check(out.tour && out.tour.shown && /Benvenuto in VitaFacile/.test(out.tour.firstTitle) && /Passo 1 di 8/.test(out.tour.firstCount) && out.tour.dots === out.tour.total && out.tour.total === 8 && out.tour.hasNext && /La tua Dashboard/.test(out.tour.title2) && out.tour.spotVisible && /Tutte le sezioni/.test(out.tour.title3) && out.tour.navSpot && /Inizia a usare VitaFacile/.test(out.tour.lastTitle) && out.tour.closed && out.tour.seen && out.tour.stored === '1', "onboarding tour failed: " + JSON.stringify(out.tour));

  // 0b. Riapertura del tour da Profilo e backup
  out.tourReplay = await evalJs(`(async function(){
    function W(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
    VF.openProfile();
    await W(200);
    var btn = Array.prototype.slice.call(document.querySelectorAll('#modalRoot button')).filter(function(b){ return /Rivedi il tour/.test(b.textContent || ''); })[0];
    var hasBtn = !!btn;
    if (btn) btn.click();
    await W(300);
    var opened = !!document.getElementById('vfTourRoot');
    var step = (document.getElementById('vfTourTitle')||{}).textContent || '';
    var modalClosed = !document.querySelector('#modalRoot .modal');
    var closeBtn = document.querySelector('#vfTourPop .tour-close');
    var skipped = !!closeBtn;
    if (closeBtn) closeBtn.click();
    await W(150);
    return { hasBtn: hasBtn, opened: opened, step: step, modalClosed: modalClosed, skipped: skipped, closed: !document.getElementById('vfTourRoot'), seen: VF.tour.isSeen() };
  })()`, true);
  check(out.tourReplay && out.tourReplay.hasBtn && out.tourReplay.opened && /Benvenuto in VitaFacile/.test(out.tourReplay.step) && out.tourReplay.modalClosed && out.tourReplay.skipped && out.tourReplay.closed && out.tourReplay.seen, "tour replay from profile failed: " + JSON.stringify(out.tourReplay));

  // 0c. Dopo il completamento non riappare al ricaricamento
  await navigate();
  out.tourNoRepeat = await evalJs(`(async function(){ await new Promise(function(r){ setTimeout(r, 900); }); return { root: !!document.getElementById('vfTourRoot'), seen: VF.tour.isSeen(), docs: VF.db() ? VF.db().documents.length : -1 }; })()`, true);
  check(out.tourNoRepeat && out.tourNoRepeat.root === false && out.tourNoRepeat.seen && out.tourNoRepeat.docs >= 0, "tour auto-repeat failed: " + JSON.stringify(out.tourNoRepeat));

  // 1. Avvio iniziale senza protezione
  const boot = await evalJs(`(function(){ return {
    lock: !!document.getElementById('vfLockScreen'),
    docs: VF.db() ? VF.db().documents.length : -1,
    sec: VF.security.info(),
    hasStore: !!(VF.store && VF.store.verifyArchive && VF.store.buildEncryptedBackup)
  }; })()`, true);
  out.boot = boot;
  check(boot && boot.hasStore && boot.lock === false && boot.docs >= 0 && boot.sec.enabled === false, "initial boot wrong: " + JSON.stringify(boot));

  // 1b. Pannello Profilo: sezione «Account VitaFacile» unificata
  out.accountBox = await evalJs(`(async function(){
    function W(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
    VF.openProfile(); await W(150);
    var box = document.getElementById('profileCloud');
    var text = box ? box.innerText : '';
    var buttons = box ? Array.prototype.slice.call(box.querySelectorAll('button')).map(function(b){ return (b.textContent || '').trim(); }) : [];
    VF.closeModal(); await W(80);
    return { hasBox: !!box, text: text.slice(0, 300), buttons: buttons };
  })()`, true);
  check(out.accountBox && out.accountBox.hasBox && /Account VitaFacile/.test(out.accountBox.text) && out.accountBox.buttons.some((b) => /Accedi/.test(b)) && out.accountBox.buttons.some((b) => /Crea account/.test(b)) && !out.accountBox.buttons.some((b) => /Recupera su nuovo dispositivo/.test(b)), "unified account profile box failed: " + JSON.stringify(out.accountBox));

  // 2. Attivazione cifratura da UI: passphrase corta rifiutata, chiave di recupero mostrata
  out.enable = await evalJs(`(async function(){
    function W(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
    VF.openProfile(); await W(120);
    VF.security.openSetPin(); await W(150);
    var form = document.querySelector('#modalRoot form');
    form.elements.newPin.value = 'corta';
    form.elements.confirmPin.value = 'corta';
    form.requestSubmit();
    await W(250);
    var shortRejected = !!document.querySelector('#modalRoot form') && VF.security.info().enabled === false;
    form = document.querySelector('#modalRoot form');
    form.elements.newPin.value = 'passphrase-forte-1';
    form.elements.confirmPin.value = 'passphrase-forte-1';
    form.elements.autoLock.value = '15';
    form.requestSubmit();
    await W(1800);
    var codeEl = document.getElementById('vfRecoveryCode');
    var code = codeEl ? codeEl.textContent.trim() : '';
    var rawSec = localStorage.getItem('vitaFacile.security.v1') || '';
    var cfg = JSON.parse(rawSec || '{}');
    var plainDb = localStorage.getItem('vitaFacile.v1');
    var encDb = localStorage.getItem('vitaFacile.archive.v1') || '';
    return {
      shortRejected: shortRejected, code: code, codeOk: /^[0-9A-F]{4}(-[0-9A-F]{4}){7}$/.test(code),
      version: cfg.version, hasDek: !!(cfg.dek && cfg.dek.iv && cfg.dek.ct),
      hasRecovery: !!(cfg.recovery && cfg.recovery.iv && cfg.recovery.ct),
      plainPinInCfg: rawSec.indexOf('passphrase-forte-1') >= 0,
      info: VF.security.info(), plainDb: plainDb, encLen: encDb.length, encHasPlain: encDb.indexOf('Mario') >= 0,
      autoLock: cfg.autoLockMin
    };
  })()`, true);
  check(out.enable && out.enable.shortRejected, "short passphrase not rejected in UI: " + JSON.stringify(out.enable));
  check(out.enable && out.enable.codeOk && out.enable.version === 3 && out.enable.hasDek && out.enable.hasRecovery, "v3 config/recovery modal wrong: " + JSON.stringify(out.enable));
  check(out.enable && out.enable.plainPinInCfg === false && out.enable.plainDb === null && out.enable.encLen > 100 && out.enable.encHasPlain === false, "archive not encrypted correctly: " + JSON.stringify(out.enable));
  check(out.enable && out.enable.info && out.enable.info.archive === true && out.enable.info.recovery === true && out.enable.autoLock === 15, "security info wrong: " + JSON.stringify(out.enable && out.enable.info));
  const recoveryCode = out.enable.code;
  delete out.enable.code;

  // 3. Blocco, passphrase errata, sblocco: dati e Garage ripristinati nella stessa sessione
  out.lockFlow = await evalJs(`(async function(){
    function W(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
    VF.closeModal(); VF.security.lockNow(); await W(300);
    var shown = !!document.getElementById('vfLockScreen');
    var garageRemoved = localStorage.getItem('garageManagerPro.v1') === null;
    var dbNull = VF.db() === null;
    document.getElementById('vfLockPin').value = 'sbagliata-123';
    document.querySelector('#vfLockScreen form').requestSubmit();
    await W(700);
    var still = !!document.getElementById('vfLockScreen');
    var err = (document.getElementById('vfLockErr')||{}).textContent || '';
    document.getElementById('vfLockPin').value = 'passphrase-forte-1';
    document.querySelector('#vfLockScreen form').requestSubmit();
    await W(1500);
    var gone = !document.getElementById('vfLockScreen');
    var docs = VF.db() ? VF.db().documents.length : -1;
    var garageRestored = localStorage.getItem('garageManagerPro.v1') !== null;
    return { shown: shown, garageRemoved: garageRemoved, dbNull: dbNull, still: still, err: err, gone: gone, docs: docs, garageRestored: garageRestored };
  })()`, true);
  check(out.lockFlow && out.lockFlow.shown && out.lockFlow.garageRemoved && out.lockFlow.dbNull && out.lockFlow.still && /errata/i.test(out.lockFlow.err) && out.lockFlow.gone && out.lockFlow.docs >= 0 && out.lockFlow.garageRestored, "lock/unlock flow failed: " + JSON.stringify(out.lockFlow));

  // 4. Ricaricamento: schermata di blocco senza contenuti, poi sblocco
  await navigate();
  out.reload = await evalJs(`(async function(){
    function W(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
    var r = { locked: !!document.getElementById('vfLockScreen'), dbNull: VF.db() === null, contentEmpty: (document.getElementById('content')||{}).innerHTML === '' };
    document.getElementById('vfLockPin').value = 'passphrase-forte-1';
    document.querySelector('#vfLockScreen form').requestSubmit();
    await W(1500);
    r.unlocked = !document.getElementById('vfLockScreen');
    r.rendered = (document.getElementById('content')||{}).innerHTML.length > 100;
    r.dbOk = !!VF.db() && VF.db().documents.length >= 0;
    return r;
  })()`, true);
  check(out.reload && out.reload.locked && out.reload.dbNull && out.reload.contentEmpty && out.reload.unlocked && out.reload.rendered && out.reload.dbOk, "reload/unlock failed: " + JSON.stringify(out.reload));

  // 5. Recupero da schermata di blocco: chiave errata rifiutata, chiave giusta reimposta passphrase
  out.recovery = await evalJs(`(async function(code){
    function W(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
    VF.security.lockNow(); await W(300);
    VF.security.showRecoveryUnlock(); await W(100);
    document.getElementById('vfRecCode').value = '0000-0000-0000-0000-0000-0000-0000-0000';
    document.getElementById('vfRecPin').value = 'recupero-pass-1';
    document.getElementById('vfRecPin2').value = 'recupero-pass-1';
    document.querySelector('#vfLockScreen form').requestSubmit();
    await W(900);
    var wrongErr = (document.getElementById('vfLockErr')||{}).textContent || '';
    var stillLocked = !!document.getElementById('vfLockScreen');
    document.getElementById('vfRecCode').value = code;
    document.getElementById('vfRecPin').value = 'recupero-pass-1';
    document.getElementById('vfRecPin2').value = 'recupero-pass-1';
    document.querySelector('#vfLockScreen form').requestSubmit();
    await W(1700);
    var unlocked = !document.getElementById('vfLockScreen');
    var docs = VF.db() ? VF.db().documents.length : -1;
    var cfg = JSON.parse(localStorage.getItem('vitaFacile.security.v1') || '{}');
    return { wrongErr: wrongErr, stillLocked: stillLocked, unlocked: unlocked, docs: docs, recSame: !!cfg.recovery, version: cfg.version };
  }(${JSON.stringify(recoveryCode)}))`, true);
  check(out.recovery && out.recovery.stillLocked && /non valida/i.test(out.recovery.wrongErr) && out.recovery.unlocked && out.recovery.docs >= 0 && out.recovery.recSame && out.recovery.version === 3, "recovery flow failed: " + JSON.stringify(out.recovery));

  // 6. Cambio passphrase: DEK riavvolta, chiave di recupero invariata, vecchia passphrase rifiutata
  out.change = await evalJs(`(async function(){
    function W(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
    var cfgBefore = JSON.parse(localStorage.getItem('vitaFacile.security.v1') || '{}');
    VF.openProfile(); await W(120);
    VF.security.openChangePin(); await W(150);
    var form = document.querySelector('#modalRoot form');
    form.elements.currentPin.value = 'recupero-pass-1';
    form.elements.newPin.value = 'passphrase-forte-2';
    form.elements.confirmPin.value = 'passphrase-forte-2';
    form.elements.autoLock.value = '15';
    form.requestSubmit();
    await W(1200);
    var cfgAfter = JSON.parse(localStorage.getItem('vitaFacile.security.v1') || '{}');
    var recoveryUnchanged = cfgBefore.recovery.ct === cfgAfter.recovery.ct && cfgBefore.recovery.iv === cfgAfter.recovery.iv;
    var dekRewrapped = cfgBefore.dek.ct !== cfgAfter.dek.ct;
    VF.closeModal(); VF.security.lockNow(); await W(300);
    document.getElementById('vfLockPin').value = 'recupero-pass-1';
    document.querySelector('#vfLockScreen form').requestSubmit();
    await W(800);
    var oldRejected = !!document.getElementById('vfLockScreen');
    document.getElementById('vfLockPin').value = 'passphrase-forte-2';
    document.querySelector('#vfLockScreen form').requestSubmit();
    await W(1500);
    var newOk = !document.getElementById('vfLockScreen');
    return { recoveryUnchanged: recoveryUnchanged, dekRewrapped: dekRewrapped, oldRejected: oldRejected, newOk: newOk, docs: VF.db() ? VF.db().documents.length : -1 };
  })()`, true);
  check(out.change && out.change.recoveryUnchanged && out.change.dekRewrapped && out.change.oldRejected && out.change.newOk && out.change.docs >= 0, "change passphrase failed: " + JSON.stringify(out.change));

  // 7. Nuova chiave di recupero: la vecchia non funziona, la nuova sì
  out.regen = await evalJs(`(async function(){
    function W(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
    VF.openProfile(); await W(120);
    VF.security.openRegenerateRecovery(); await W(150);
    var form = document.querySelector('#modalRoot form');
    form.elements.currentPin.value = 'passphrase-forte-2';
    form.requestSubmit();
    await W(1600);
    var codeEl = document.getElementById('vfRecoveryCode');
    return { code: codeEl ? codeEl.textContent.trim() : '', modal: (document.querySelector('#modalRoot .modal-head')||{innerText:''}).innerText };
  })()`, true);
  check(out.regen && /^[0-9A-F]{4}(-[0-9A-F]{4}){7}$/.test(out.regen.code) && out.regen.code !== recoveryCode, "regenerate recovery failed: " + JSON.stringify(out.regen));
  const recoveryCode2 = out.regen.code;
  delete out.regen.code;

  out.regenUse = await evalJs(`(async function(){
    var oldCode = ${JSON.stringify(recoveryCode)};
    var newCode = ${JSON.stringify(recoveryCode2)};
    function W(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
    VF.closeModal(); VF.security.lockNow(); await W(300);
    VF.security.showRecoveryUnlock(); await W(100);
    document.getElementById('vfRecCode').value = oldCode;
    document.getElementById('vfRecPin').value = 'dopo-rotazione-1';
    document.getElementById('vfRecPin2').value = 'dopo-rotazione-1';
    document.querySelector('#vfLockScreen form').requestSubmit();
    await W(900);
    var oldKeyRejected = !!document.getElementById('vfLockScreen');
    document.getElementById('vfRecCode').value = newCode;
    document.getElementById('vfRecPin').value = 'dopo-rotazione-1';
    document.getElementById('vfRecPin2').value = 'dopo-rotazione-1';
    document.querySelector('#vfLockScreen form').requestSubmit();
    await W(1700);
    return { oldKeyRejected: oldKeyRejected, unlocked: !document.getElementById('vfLockScreen'), docs: VF.db() ? VF.db().documents.length : -1 };
  })()`, true);
  check(out.regenUse && out.regenUse.oldKeyRejected && out.regenUse.unlocked && out.regenUse.docs >= 0, "new recovery key flow failed: " + JSON.stringify(out.regenUse));

  // 8. Backup cifrato e import da UI: password errata non tocca i dati, password giusta ripristina
  out.backup = await evalJs(`(async function(){
    function W(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
    VF.db().profile.nome = 'BackupV3';
    VF.db().documents.push({ id:'bk3', titolo:'DOC_BACKUP_V3', tipologia:'Altro', ente:'Test', dataEmissione:'2026-01-02', dataScadenza:'', note:'' });
    VF.save();
    var json = await VF.store.buildEncryptedBackup('PasswordBackup123');
    var env = JSON.parse(json);
    var noPlain = json.indexOf('BackupV3') < 0 && json.indexOf('DOC_BACKUP_V3') < 0;
    VF.db().profile.nome = 'DopoBackup';
    VF.db().documents = VF.db().documents.filter(function(d){ return d.id !== 'bk3'; });
    VF.save();
    VF.openProfile(); await W(120);
    var dt = new DataTransfer();
    dt.items.add(new File([json], 'backup-test.vfbackup', { type:'application/json' }));
    var inp = document.getElementById('backupFile');
    inp.files = dt.files;
    inp.dispatchEvent(new Event('change', { bubbles:true }));
    var t0 = Date.now();
    while (!document.getElementById('decBkPass') && Date.now()-t0 < 6000) await W(100);
    var pwdModal = !!document.getElementById('decBkPass');
    document.getElementById('decBkPass').value = 'sbagliatissima';
    document.getElementById('decBkForm').requestSubmit();
    await W(900);
    var stillPwd = !!document.getElementById('decBkPass');
    var unchanged = VF.db().profile.nome === 'DopoBackup';
    document.getElementById('decBkPass').value = 'PasswordBackup123';
    document.getElementById('decBkForm').requestSubmit();
    t0 = Date.now();
    while (!/Conferma importazione/.test((document.querySelector('#modalRoot .modal-head')||{innerText:''}).innerText) && Date.now()-t0 < 8000) await W(100);
    var preview = (document.querySelector('#modalRoot .modal')||{innerText:''}).innerText;
    var previewTitle = (document.querySelector('#modalRoot .modal-head')||{innerText:''}).innerText;
    VF.confirmImport(); await W(500);
    var restored = VF.db().profile.nome === 'BackupV3' && VF.db().documents.some(function(d){ return d.id === 'bk3'; });
    var enc = localStorage.getItem('vitaFacile.archive.v1') || '';
    var ver = await VF.store.verifyArchive();
    return { format: env.format, noPlain: noPlain, pwdModal: pwdModal, stillPwd: stillPwd, unchanged: unchanged, previewHasDoc: /Documenti|Scadenze|Veicoli|Buste paga/.test(preview) && /Conferma importazione/.test(previewTitle), restored: restored, encNotPlain: enc.indexOf('BackupV3') < 0, verifyOk: ver.ok };
  })()`, true);
  check(out.backup && out.backup.format === 'vfbackup' && out.backup.noPlain && out.backup.pwdModal && out.backup.stillPwd && out.backup.unchanged && out.backup.previewHasDoc && out.backup.restored && out.backup.encNotPlain && out.backup.verifyOk, "backup/import UI failed: " + JSON.stringify(out.backup));

  // 9. Service worker attivo e cache offline popolata
  out.pwa = await evalJs(`(async function(){
    function W(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
    if (!('serviceWorker' in navigator)) return { supported: false };
    var reg = await navigator.serviceWorker.ready;
    await W(500);
    var keys = await caches.keys();
    var cacheName = keys.find(function(k){ return k.indexOf('vitafacile-') === 0; });
    var hasIndex = false;
    if (cacheName) { var c = await caches.open(cacheName); hasIndex = !!(await c.match('index.html')); }
    return { supported: true, active: !!(reg.active && reg.active.state === 'activated'), cacheName: cacheName, hasIndex: hasIndex };
  })()`, true);
  check(out.pwa && out.pwa.supported && out.pwa.active && out.pwa.cacheName && out.pwa.hasIndex, "PWA service worker failed: " + JSON.stringify(out.pwa));

  // 10. Rimozione cifratura: dati in chiaro ripristinati, config rimossa
  out.disable = await evalJs(`(async function(){
    function W(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
    VF.openProfile(); await W(120);
    VF.security.openDisablePin(); await W(150);
    var form = document.querySelector('#modalRoot form');
    form.elements.currentPin.value = 'dopo-rotazione-1';
    form.requestSubmit();
    await W(1800);
    return {
      enabled: VF.security.isEnabled(), secCfg: localStorage.getItem('vitaFacile.security.v1'),
      enc: localStorage.getItem('vitaFacile.archive.v1'),
      plainDb: localStorage.getItem('vitaFacile.v1') !== null,
      profile: VF.db() ? VF.db().profile.nome : '?'
    };
  })()`, true);
  check(out.disable && out.disable.enabled === false && out.disable.secCfg === null && out.disable.enc === null && out.disable.plainDb && out.disable.profile === 'BackupV3', "disable encryption failed: " + JSON.stringify(out.disable));

  // 11. Ricaricamento finale senza blocco, dati persistiti
  await navigate();
  out.final = await evalJs(`(function(){ return { lock: !!document.getElementById('vfLockScreen'), name: VF.db() ? VF.db().profile.nome : '?', hasDoc: !!(VF.db() && VF.db().documents.some(function(d){ return d.id === 'bk3'; })) }; })()`, true);
  check(out.final && out.final.lock === false && out.final.name === 'BackupV3' && out.final.hasDoc, "final reload failed: " + JSON.stringify(out.final));

  out.consoleErrors = events;
  if (events.length) out.errors.push("console errors: " + events.length);
  console.log(JSON.stringify(out, null, 2));
  if (out.errors.length) {
    console.log("FAILURES:\n" + out.errors.join("\n"));
    cleanup();
    await sleep(500);
    process.exit(1);
  }
  console.log("ALL V3 E2E CHECKS PASSED");
  cleanup();
  await sleep(500);
  process.exit(0);
})().catch((e) => {
  console.error("TEST ERROR", e);
  cleanup();
  setTimeout(() => process.exit(1), 500);
});
