/* Test automatici VitaFacile — PIN/passphrase, config v3 DEK/KEK, recupero, migrazioni, throttling. */
const fs = require("fs");
const path = require("path");
const { webcrypto } = require("crypto");

global.window = global;
global.crypto = webcrypto;
global.btoa = (s) => Buffer.from(s, "binary").toString("base64");
global.atob = (s) => Buffer.from(s, "base64").toString("binary");
global.setInterval = () => 0;
global.addEventListener = global.addEventListener || function () {};
global.document = {
  getElementById() { return null; },
  createElement() { return { innerHTML: "", classList: { add() {}, remove() {} }, appendChild() {} }; },
  body: { appendChild() {}, classList: { add() {}, remove() {} } },
  querySelector() { return null; },
  addEventListener() {}
};
const store = new Map();
global.localStorage = {
  get length() { return store.size; },
  key(i) { return Array.from(store.keys())[i] || null; },
  getItem(k) { return store.has(k) ? store.get(k) : null; },
  setItem(k, v) { store.set(String(k), String(v)); },
  removeItem(k) { store.delete(k); },
  clear() { store.clear(); }
};

const base = path.resolve(__dirname, "..");
const code = fs.readFileSync(path.join(base, "js", "crypto.js"), "utf8");
// eslint-disable-next-line no-eval
eval(code);
const C = global.VF.crypto;
global.VF.ui = { ico() { return ""; }, toast() {}, openForm() {}, openModal() {}, confirmModal() {} };

const calls = [];
global.VF.store = {
  setArchiveKey(k) { calls.push(["setKey", !!k]); },
  enableArchive() { calls.push(["enable"]); return Promise.resolve(); },
  rekeyArchive() { calls.push(["rekey"]); return Promise.resolve(); },
  disableArchive() { calls.push(["disable"]); return Promise.resolve(); },
  forget() { calls.push(["forget"]); },
  clearSnapshots() { calls.push(["clearSnapshots"]); return Promise.resolve(); },
  flush() { return Promise.resolve(); }
};

const secCode = fs.readFileSync(path.join(base, "js", "security.js"), "utf8");
// eslint-disable-next-line no-eval
eval(secCode);
const S = global.VF.security;

function assert(c, m) { if (!c) throw new Error("ASSERT: " + m); }
function cfg() { return JSON.parse(localStorage.getItem("vitaFacile.security.v1") || "null"); }
async function rejects(p, m) { let r = false; try { await p; } catch (e) { r = true; } assert(r, m); }

(async () => {
  // 0. Passphrase troppo corta rifiutata per nuove configurazioni
  await rejects(S.enable("1234", "1234", 5), "passphrase corta rifiutata");

  // 1. Abilitazione cifratura con DEK/KEK + chiave di recupero
  const res1 = await S.enable("passphrase-forte-1", "passphrase-forte-1", 5);
  const c1 = cfg();
  assert(c1 && c1.version === 3 && c1.archive === true, "config v3 con archivio");
  assert(c1.dek && typeof c1.dek.iv === "string" && typeof c1.dek.ct === "string", "DEK avvolta dalla KEK");
  assert(c1.recovery && typeof c1.recovery.iv === "string" && typeof c1.recovery.ct === "string", "DEK avvolta dalla chiave di recupero");
  assert(typeof res1.recoveryKey === "string" && /^[0-9A-F-]{39}$/.test(res1.recoveryKey), "chiave di recupero mostrata una volta");
  assert(calls.some((x) => x[0] === "enable"), "enableArchive chiamato");
  assert(calls.some((x) => x[0] === "setKey" && x[1] === true), "chiave applicata");
  assert(S.info().archive === true && S.info().recovery === true, "info archivio e recupero");

  // 2. Verifica passphrase contro il verificatore
  const k1 = await C.deriveKeys("passphrase-forte-1", C.unb64(c1.salt), c1.iterations);
  assert(C.constantEqual(k1.verifier, C.unb64(c1.verifier)), "verifier coerente con la passphrase");
  assert(!C.constantEqual((await C.deriveKeys("sbagliata-123", C.unb64(c1.salt), c1.iterations)).verifier, C.unb64(c1.verifier)), "passphrase errata rifiutata");

  // 2b. Lock e sblocco ripetuti nella stessa sessione: il callback di avvio resta attivo
  var unlockCount = 0;
  S.onUnlock(function () { unlockCount++; });
  var lockElems = {
    vfLockPin: { value: "passphrase-forte-1", focus: function () {} },
    vfLockBtn: { disabled: false, innerHTML: "", textContent: "" },
    vfLockErr: { hidden: true, textContent: "" }
  };
  document.getElementById = function (id) { return lockElems[id] || null; };
  S.lockNow();
  await new Promise(function (r) { setTimeout(r, 30); });
  for (var round = 0; round < 2; round++) {
    lockElems.vfLockPin.value = "passphrase-forte-1";
    S.submitUnlock({ preventDefault: function () {} });
    var t0 = Date.now();
    while (unlockCount < round + 1 && Date.now() - t0 < 3000) await new Promise(function (r) { setTimeout(r, 20); });
    assert(unlockCount === round + 1, "callback di sblocco chiamato al giro " + round);
    if (round === 0) { S.lockNow(); await new Promise(function (r) { setTimeout(r, 30); }); }
  }
  document.getElementById = function () { return null; };

  // 3. Cambio passphrase su v3: la DEK resta la stessa, nessun rekey
  calls.length = 0;
  const dekBefore = c1.dek.ct;
  await S.changePin("passphrase-forte-1", "passphrase-forte-2", "passphrase-forte-2", 15);
  assert(!calls.some((x) => x[0] === "rekey"), "nessun rekey su v3");
  const c2 = cfg();
  assert(c2.version === 3 && c2.autoLockMin === 15 && c2.salt !== c1.salt, "nuovo salt e autoLock");
  assert(c2.dek.ct !== dekBefore, "DEK riavvolta con la nuova KEK");
  assert(c2.recovery.iv === c1.recovery.iv && c2.recovery.ct === c1.recovery.ct, "chiave di recupero invariata");
  const k2 = await C.deriveKeys("passphrase-forte-2", C.unb64(c2.salt), c2.iterations);
  assert(C.constantEqual(k2.verifier, C.unb64(c2.verifier)), "nuova passphrase valida");
  await rejects(S.changePin("passphrase-forte-1", "nuova-passphrase-3", "nuova-passphrase-3", 15), "vecchia passphrase rifiutata");

  // 4. Recupero con chiave di recupero: reimposta la passphrase sulla stessa DEK
  await rejects(S.recoverWithKey("0000-0000-0000-0000-0000-0000-0000-0000", "recupero-pass-1", "recupero-pass-1", 5), "chiave di recupero errata rifiutata");
  calls.length = 0;
  await S.recoverWithKey(res1.recoveryKey, "recupero-pass-1", "recupero-pass-1", 15);
  const c3 = cfg();
  assert(c3.version === 3 && c3.autoLockMin === 15, "recupero aggiorna config");
  assert(c3.dek.ct !== c2.dek.ct && c3.recovery.ct === c2.recovery.ct, "recupero riavvolge la DEK mantenendo la stessa recovery");
  assert(calls.some((x) => x[0] === "setKey" && x[1] === true), "chiave applicata dopo recupero");
  await rejects(S.recoverWithKey(res1.recoveryKey, "corta", "corta", 10), "nuova passphrase corta rifiutata in recupero");

  // 4b. Rigenerazione chiave di recupero: la vecchia non funziona più
  const regen = await S.regenerateRecovery("recupero-pass-1");
  assert(regen && regen.recoveryKey && regen.recoveryKey !== res1.recoveryKey, "nuova chiave di recupero generata");
  await rejects(S.recoverWithKey(res1.recoveryKey, "dopo-rotazione-1", "dopo-rotazione-1", 5), "vecchia chiave di recupero non valida dopo rotazione");
  await S.recoverWithKey(regen.recoveryKey, "dopo-rotazione-1", "dopo-rotazione-1", 5);
  const c4 = cfg();
  assert(C.constantEqual((await C.deriveKeys("dopo-rotazione-1", C.unb64(c4.salt), c4.iterations)).verifier, C.unb64(c4.verifier)), "nuova passphrase da recupero valida");

  // 5. Rimozione cifratura
  calls.length = 0;
  await S.disable("dopo-rotazione-1");
  assert(calls.some((x) => x[0] === "disable"), "disableArchive chiamato");
  assert(cfg() === null, "config rimossa");
  assert(S.info().enabled === false, "protezione disattivata");

  // 6. Compatibilità con vecchio PIN (solo hash PBKDF2, min 4)
  const salt = C.random(16);
  const hash = await C.deriveBits("1111", salt, 1000, 256);
  localStorage.setItem("vitaFacile.security.v1", JSON.stringify({
    enabled: true, salt: C.b64(salt), hash: C.b64(hash), iterations: 1000, autoLockMin: 5
  }));
  assert(S.isEnabled() === true, "legacy PIN riconosciuto");
  assert(S.info().archive === false, "legacy senza archivio cifrato");
  calls.length = 0;
  await S.changePin("1111", "legacy-pass-2", "legacy-pass-2", 5);
  const c5 = cfg();
  assert(c5.archive === false && c5.version === 1, "legacy resta legacy al cambio PIN");
  assert(!calls.some((x) => x[0] === "rekey"), "nessun rekey su legacy");

  // 7. Upgrade legacy => archivio cifrato v3 con DEK e recovery
  calls.length = 0;
  const up = await S.upgradeArchive("legacy-pass-2", "upgrade-pass-3", "upgrade-pass-3", 15);
  assert(calls.some((x) => x[0] === "enable"), "enableArchive su upgrade");
  const c6 = cfg();
  assert(c6.version === 3 && c6.archive === true && c6.dek && c6.recovery, "upgrade a v3 cifrato con recovery");
  assert(up && up.recoveryKey, "chiave di recupero su upgrade");

  // 8. Migrazione da v2 (chiave derivata direttamente dal PIN) a v3
  localStorage.clear();
  const s2 = C.random(16);
  const keys2 = await C.deriveKeys("vecchio-pin-v2", s2, 1000);
  localStorage.setItem("vitaFacile.security.v1", JSON.stringify({
    enabled: true, version: 2, archive: true,
    salt: C.b64(s2), verifier: C.b64(keys2.verifier), iterations: 1000, autoLockMin: 5
  }));
  calls.length = 0;
  const mig = await S.changePin("vecchio-pin-v2", "migrato-pass-4", "migrato-pass-4", 5);
  assert(calls.some((x) => x[0] === "rekey"), "rekey da v2 a v3");
  const c7 = cfg();
  assert(c7.version === 3 && c7.dek && c7.recovery && mig && mig.recoveryKey, "migrazione a v3 con nuova recovery");

  // 9. Throttling persistente: 5 tentativi di recupero falliti bloccano anche dopo reload
  const elems = {
    vfRecCode: { value: "non-valida" }, vfRecPin: { value: "nuova-pass-9" }, vfRecPin2: { value: "nuova-pass-9" },
    vfRecBtn: { disabled: false, innerHTML: "" }, vfLockErr: { hidden: true, textContent: "" }
  };
  document.getElementById = (id) => elems[id] || null;
  for (let i = 0; i < 5; i++) {
    elems.vfRecCode.value = "non-valida";
    S.submitRecovery({ preventDefault() {} });
    await new Promise((r) => setTimeout(r, 25));
  }
  const th = JSON.parse(localStorage.getItem(S.LS_THROTTLE) || "null");
  assert(th && th.fails >= 5 && th.blockedUntil > Date.now(), "throttling persistito dopo 5 tentativi");
  elems.vfLockErr.textContent = "";
  S.submitRecovery({ preventDefault() {} });
  assert(/Troppi tentativi/.test(elems.vfLockErr.textContent), "tentativo bloccato durante il periodo di attesa");

  // 10. Ripristino cloud: sostituzione archivio locale solo con opts.replace esplicito
  const newDek = C.random(32);
  await rejects(S.setupRecoveredVault(newDek, "nuova-frase-10", 15), "ripristino rifiutato se esiste già un archivio locale senza replace");
  localStorage.setItem("vitaFacile.v1", JSON.stringify({ demo: true }));
  localStorage.setItem("vitaFacile.archive.v1", JSON.stringify({ old: true }));
  localStorage.setItem("garageManagerPro.v1", JSON.stringify({ vecchio: true }));
  calls.length = 0;
  const rec = await S.setupRecoveredVault(newDek, "nuova-frase-10", 15, { replace: true });
  assert(rec && rec.recoveryKey && rec.replaced === true, "ripristino con replace restituisce recovery key e segnala sostituzione");
  assert(calls.some((x) => x[0] === "forget") && calls.some((x) => x[0] === "clearSnapshots"), "replace rimuove archivio precedente e snapshot");
  assert(localStorage.getItem("vitaFacile.v1") === null && localStorage.getItem("vitaFacile.archive.v1") === null && localStorage.getItem("garageManagerPro.v1") === null, "replace elimina copie locali e archivio precedenti");
  const vp = await S.verifyPassphrase("nuova-frase-10");
  assert(vp.ok && Buffer.from(vp.dekRaw).toString("hex") === Buffer.from(newDek).toString("hex"), "verifyPassphrase restituisce la nuova DEK senza sbloccare");
  const vpBad = await S.verifyPassphrase("sbagliata-10");
  assert(!vpBad.ok && vpBad.dekRaw === null, "verifyPassphrase rifiuta passphrase errata");

  // 11. resumeWithPassphrase: accesso account dalla schermata di blocco
  unlockCount = 0;
  await S.resumeWithPassphrase("nuova-frase-10");
  assert(unlockCount === 1 && S.isLocked() === false, "resumeWithPassphrase sblocca e invoca il callback di avvio");
  await rejects(S.resumeWithPassphrase("sbagliata-10"), "resumeWithPassphrase rifiuta passphrase errata");

  console.log("OK sicurezza: v3 DEK/KEK, recovery key, rotazione, cambio passphrase senza rekey, disable, legacy, upgrade, migrazione v2, throttling persistente, replace ripristino e resumeWithPassphrase");
})().catch((e) => { console.error("FAIL", e); process.exit(1); });
