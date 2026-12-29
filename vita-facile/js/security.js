/* VitaFacile — blocco app con PIN/passphrase, cifratura dell'archivio locale (KEK/DEK), chiave di recupero, auto-lock */
(function () {
  "use strict";
  var VF = (window.VF = window.VF || {});
  var U = VF.util, UI = VF.ui;
  var LS_SEC = "vitaFacile.security.v1";
  var LS_THROTTLE = "vitaFacile.security.throttle.v1";
  var ITER = 150000;
  var MIN_LEN = 8;
  var DEK_AAD = "VitaFacile:dek:v1";
  var REC_AAD = "VitaFacile:recovery:v1";
  var state = {
    locked: false, lastActivity: Date.now(), lastHidden: 0, timer: null, bound: false,
    onUnlock: null, fails: 0, blockedUntil: 0, unlocking: false
  };

  function subtle() { return window.crypto && window.crypto.subtle ? window.crypto.subtle : null; }
  function b64(bytes) {
    var s = "";
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
  }
  function unb64(str) {
    var bin = atob(String(str || ""));
    var u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
  function readCfg() {
    try {
      var o = JSON.parse(localStorage.getItem(LS_SEC) || "null");
      if (o && o.enabled && typeof o.salt === "string" && (typeof o.verifier === "string" || typeof o.hash === "string")) return o;
    } catch (e) {}
    return null;
  }
  function writeCfg(cfg, strict) {
    try {
      if (cfg) localStorage.setItem(LS_SEC, JSON.stringify(cfg));
      else localStorage.removeItem(LS_SEC);
      return true;
    } catch (e) {
      if (strict) throw new Error("Impossibile salvare la configurazione di sicurezza (spazio di archiviazione esaurito?).");
      return false;
    }
  }
  function readThrottle() {
    try {
      var o = JSON.parse(localStorage.getItem(LS_THROTTLE) || "null");
      if (o && typeof o === "object") return { fails: Math.max(0, Number(o.fails) || 0), blockedUntil: Number(o.blockedUntil) || 0 };
    } catch (e) {}
    return { fails: 0, blockedUntil: 0 };
  }
  function persistThrottle() {
    try { localStorage.setItem(LS_THROTTLE, JSON.stringify({ fails: state.fails, blockedUntil: state.blockedUntil })); } catch (e) {}
  }
  function clearThrottle() {
    state.fails = 0; state.blockedUntil = 0;
    try { localStorage.removeItem(LS_THROTTLE); } catch (e) {}
  }
  function registerFailure() {
    state.fails++;
    if (state.fails >= 15) state.blockedUntil = Date.now() + 15 * 60000;
    else if (state.fails >= 10) state.blockedUntil = Date.now() + 5 * 60000;
    else if (state.fails >= 5) state.blockedUntil = Date.now() + 30000;
    persistThrottle();
  }
  function cryptoLib() {
    if (!VF.crypto || typeof VF.crypto.deriveKeys !== "function") throw new Error("Modulo di cifratura non disponibile.");
    return VF.crypto;
  }
  function applyKey(key) {
    try { VF.crypto.setSessionKey(key || null); } catch (e) {}
    try { if (VF.store && VF.store.setArchiveKey) VF.store.setArchiveKey(key || null); } catch (e) {}
  }
  /* Materiale di sessione per la sync cloud cifrata: la chiave DEK grezza e la
     passphrase restano solo in memoria finché l'app è sbloccata. La sync deriva
     da qui la chiave di cifratura cloud e l'envelope di ripristino. */
  function rememberCloudMaterial(dekRaw, pin) {
    if (!dekRaw) return;
    try { if (VF.cloudSync && VF.cloudSync.setMaterial) VF.cloudSync.setMaterial(dekRaw, pin); } catch (e) {}
  }
  function notifyCloudPassphrase(dekRaw, pin) {
    if (!dekRaw) return;
    try { if (VF.cloudSync && VF.cloudSync.onPassphraseChanged) VF.cloudSync.onPassphraseChanged(dekRaw, pin); } catch (e) {}
  }
  function clearCloudMaterial() {
    try { if (VF.cloudSync && VF.cloudSync.clearMaterial) VF.cloudSync.clearMaterial(); } catch (e) {}
  }
  function onCloudArchiveDisabled() {
    try { if (VF.cloudSync && VF.cloudSync.onArchiveDisabled) VF.cloudSync.onArchiveDisabled(); } catch (e) {}
  }
  function onCloudReset() {
    try { if (VF.cloudSync && VF.cloudSync.resetLocal) VF.cloudSync.resetLocal(); } catch (e) {}
  }
  function checkPinFormat(pin) {
    if (typeof pin !== "string" || pin.length < MIN_LEN) throw new Error("Usa almeno " + MIN_LEN + " caratteri: meglio una passphrase (es. una frase) o un PIN di almeno 8 cifre.");
    if (pin.length > 64) throw new Error("La passphrase è troppo lunga (massimo 64 caratteri).");
  }
  function autoLockValue(autoLockMin) {
    var mins = Number(autoLockMin);
    if ([1, 5, 15, 30, 60].indexOf(mins) < 0) mins = 5;
    return mins;
  }
  function isV3(cfg) { return !!(cfg && cfg.version >= 3 && cfg.dek && typeof cfg.dek.iv === "string" && typeof cfg.dek.ct === "string"); }
  function hasArchive(cfg) { return !!(cfg && cfg.version >= 2 && cfg.archive); }
  function hasRecovery(cfg) { return !!(isV3(cfg) && cfg.recovery && typeof cfg.recovery.iv === "string" && typeof cfg.recovery.ct === "string"); }

  /* Sblocca la DEK con la KEK derivata dalla passphrase (v3) oppure,
     per compatibilità, restituisce la vecchia chiave derivata direttamente (v2). */
  async function authenticate(pin) {
    var cfg = readCfg();
    if (!cfg) return { ok: true, key: null, cfg: null, legacyKey: false };
    if (typeof pin !== "string" || !pin) return { ok: false, cfg: cfg };
    var keys;
    try {
      keys = await cryptoLib().deriveKeys(pin, unb64(cfg.salt), Number(cfg.iterations) || ITER);
    } catch (e) { return { ok: false, cfg: cfg, error: e }; }
    var known = unb64(cfg.verifier || cfg.hash);
    if (!cryptoLib().constantEqual(keys.verifier, known)) return { ok: false, cfg: cfg };
    if (isV3(cfg)) {
      try {
        var dekRaw = await cryptoLib().unwrapRawKey(keys.key, cfg.dek, DEK_AAD);
        var dekKey = await cryptoLib().importRawKey(dekRaw);
        return { ok: true, key: dekKey, dekRaw: dekRaw, cfg: cfg, legacyKey: false };
      } catch (e) { return { ok: false, cfg: cfg, error: e }; }
    }
    return { ok: true, key: keys.key, dekRaw: null, cfg: cfg, legacyKey: !!hasArchive(cfg) };
  }

  async function wrapRecovery(dekRaw) {
    var code = cryptoLib().generateRecoveryKey();
    var salt = crypto.getRandomValues(new Uint8Array(16));
    var rk = await cryptoLib().deriveKeys(cryptoLib().normalizeRecovery(code), salt, ITER);
    var wrapped = await cryptoLib().wrapRawKey(rk.key, dekRaw, REC_AAD);
    return {
      code: code,
      rec: { salt: b64(salt), iterations: ITER, iv: wrapped.iv, ct: wrapped.ct }
    };
  }

  async function buildConfigV3(pin, autoLockMin, existingDekRaw, opts) {
    opts = opts || {};
    if (!subtle()) throw new Error("La cifratura richiede una connessione sicura (HTTPS o localhost).");
    var salt = crypto.getRandomValues(new Uint8Array(16));
    var keys = await cryptoLib().deriveKeys(pin, salt, ITER);
    var dekRaw = existingDekRaw || cryptoLib().generateRawKey();
    var wrapped = await cryptoLib().wrapRawKey(keys.key, dekRaw, DEK_AAD);
    var dekKey = await cryptoLib().importRawKey(dekRaw);
    var rec = opts.recovery || null;
    var recoveryCode = null;
    if (!rec) {
      var madeRec = await wrapRecovery(dekRaw);
      rec = madeRec.rec;
      recoveryCode = madeRec.code;
    }
    var cfg = {
      enabled: true, version: 3, archive: true,
      salt: b64(salt), verifier: b64(keys.verifier), iterations: ITER,
      dek: { iv: wrapped.iv, ct: wrapped.ct },
      recovery: rec,
      autoLockMin: autoLockValue(autoLockMin),
      updatedAt: new Date().toISOString()
    };
    return { cfg: cfg, key: dekKey, dekRaw: dekRaw, recoveryKey: recoveryCode };
  }

  function isEnabled() { return !!readCfg(); }
  function archiveEnabled() { return hasArchive(readCfg()); }
  function autoLockMin() {
    var cfg = readCfg();
    return cfg ? (Number(cfg.autoLockMin) || 5) : 5;
  }
  function info() {
    var cfg = readCfg();
    return {
      enabled: !!cfg, archive: hasArchive(cfg), autoLockMin: autoLockMin(),
      recovery: hasRecovery(cfg), version: cfg ? (Number(cfg.version) || 1) : 0
    };
  }

  /* ---------- overlay di blocco ---------- */
  function cloudAccountAvailable() {
    try { return !!(VF.cloudSync && VF.cloudSync.state && VF.cloudSync.state().configured); } catch (e) { return false; }
  }
  function lockBody(enc, recovery) {
    var cloud = cloudAccountAvailable();
    return '<form class="lock-card" onsubmit="return VF.security.submitUnlock(event)" autocomplete="off">' +
      '<div class="lock-logo" aria-hidden="true">V</div>' +
      '<h2>VitaFacile è bloccata</h2>' +
      '<p class="small mut">' + (enc ? "L'archivio è cifrato. Inserisci il PIN o la passphrase per decifrarlo e riprendere." : "Inserisci il PIN per riprendere.") + '</p>' +
      '<input class="input" id="vfLockPin" type="password" inputmode="text" autocomplete="off" aria-label="PIN o passphrase di sblocco" placeholder="PIN o passphrase">' +
      '<p class="lock-err" id="vfLockErr" hidden></p>' +
      '<button type="submit" class="btn btn-primary btn-block" id="vfLockBtn">' + UI.ico("unlock") + ' Sblocca</button>' +
      (recovery ? '<button type="button" class="btn btn-ghost btn-block" style="margin-top:8px" onclick="VF.security.showRecoveryUnlock()">' + UI.ico("key") + ' Usa chiave di recupero</button>' : "") +
      (cloud ? '<button type="button" class="btn btn-ghost btn-block" style="margin-top:8px" onclick="VF.cloudOpenAccount({fromLock:true})">' + UI.ico("users") + ' Accedi con account VitaFacile</button>' +
        '<p class="small mut" style="margin:8px 0 0">Hai già un account su un altro dispositivo? Accedi per scaricare i tuoi dati cifrati. I dati locali di questo dispositivo verranno sostituiti dopo conferma.</p>' : "") +
      (enc ? '<p class="small mut" style="margin:12px 0 0">' + (recovery ? "PIN dimenticato? Puoi usare la chiave di recupero salvata oppure un backup <strong>.vfbackup</strong>." : "PIN dimenticato? I dati cifrati non sono recuperabili senza PIN: usa un backup <strong>.vfbackup</strong> se ne hai uno.") + '</p>' : "") +
      '</form>';
  }
  function showLock() {
    var cfg = readCfg();
    var enc = hasArchive(cfg), rec = hasRecovery(cfg);
    var existing = document.getElementById("vfLockScreen");
    if (existing) existing.remove();
    var el = document.createElement("div");
    el.id = "vfLockScreen";
    el.className = "lock-screen";
    el.innerHTML = lockBody(enc, rec);
    document.body.appendChild(el);
    document.body.classList.add("vf-locked");
    var app = document.querySelector(".app");
    if (app) { try { app.inert = true; } catch (e) {} app.setAttribute("aria-hidden", "true"); }
    var mr = document.getElementById("modalRoot");
    if (mr) mr.setAttribute("aria-hidden", "true");
    var input = document.getElementById("vfLockPin");
    if (input) setTimeout(function () { try { input.focus(); } catch (e) {} }, 30);
  }
  function showRecoveryUnlock() {
    var existing = document.getElementById("vfLockScreen");
    if (!existing) return;
    existing.innerHTML = '<form class="lock-card" onsubmit="return VF.security.submitRecovery(event)" autocomplete="off">' +
      '<div class="lock-logo" aria-hidden="true">V</div>' +
      '<h2>Recupero archivio</h2>' +
      '<p class="small mut">Inserisci la chiave di recupero e imposta una nuova passphrase (min ' + MIN_LEN + ' caratteri). La chiave dell\'archivio resta la stessa, cambia solo come viene sbloccata.</p>' +
      '<input class="input" id="vfRecCode" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Chiave di recupero" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX">' +
      '<input class="input" id="vfRecPin" type="password" autocomplete="new-password" aria-label="Nuova passphrase" placeholder="Nuova passphrase (min ' + MIN_LEN + ' caratteri)">' +
      '<input class="input" id="vfRecPin2" type="password" autocomplete="new-password" aria-label="Conferma nuova passphrase" placeholder="Conferma nuova passphrase">' +
      '<p class="lock-err" id="vfLockErr" hidden></p>' +
      '<button type="submit" class="btn btn-primary btn-block" id="vfRecBtn">' + UI.ico("key") + ' Sblocca e reimposta passphrase</button>' +
      '<button type="button" class="btn btn-ghost btn-block" style="margin-top:8px" onclick="VF.security.showPinUnlock()">Torna al PIN</button>' +
      '</form>';
    var input = document.getElementById("vfRecCode");
    if (input) setTimeout(function () { try { input.focus(); } catch (e) {} }, 30);
  }
  function showPinUnlock() { showLock(); }
  function hideLock() {
    var el = document.getElementById("vfLockScreen");
    if (el) el.remove();
    document.body.classList.remove("vf-locked");
    var app = document.querySelector(".app");
    if (app) { try { app.inert = false; } catch (e) {} app.removeAttribute("aria-hidden"); }
    var mr = document.getElementById("modalRoot");
    if (mr) mr.removeAttribute("aria-hidden");
  }
  function lock() {
    if (!isEnabled() || state.locked) return;
    state.locked = true;
    try { if (VF.closeModal) VF.closeModal(); } catch (e) {}
    showLock();
    var done = function () {
      try { VF.crypto.clearSessionKey(); } catch (e) {}
      clearCloudMaterial();
      try { if (VF.store && VF.store.forget) VF.store.forget(); } catch (e) {}
      /* Svuota i contenuti sensibili rimasti nel DOM e nell'iframe Garage. */
      try { var c = document.getElementById("content"); if (c) c.innerHTML = ""; } catch (e) {}
      try { var gh = document.getElementById("garageHost"); if (gh) gh.innerHTML = ""; } catch (e) {}
      try { var cs = document.getElementById("chatScroll"); if (cs) cs.innerHTML = ""; } catch (e) {}
    };
    var p = VF.store && VF.store.flush ? VF.store.flush() : Promise.resolve();
    Promise.resolve(p).then(done, done);
  }
  function lockNow() {
    if (!isEnabled()) { UI.toast("Attiva prima la protezione con PIN.", "err"); return; }
    lock();
  }
  function fail(msg) {
    var err = document.getElementById("vfLockErr");
    if (err) { err.textContent = msg; err.hidden = false; }
  }
  function resetButton() {
    var btn = document.getElementById("vfLockBtn");
    if (btn) { btn.disabled = false; btn.innerHTML = UI.ico("unlock") + " Sblocca"; }
  }
  function resetRecoveryButton() {
    var btn = document.getElementById("vfRecBtn");
    if (btn) { btn.disabled = false; btn.innerHTML = UI.ico("key") + " Sblocca e reimposta passphrase"; }
  }
  function finishUnlock() {
    state.locked = false;
    state.lastActivity = Date.now();
    hideLock();
    var cb = state.onUnlock;
    if (typeof cb === "function") { try { cb(); } catch (e) {} }
  }
  function submitUnlock(ev) {
    if (ev && ev.preventDefault) ev.preventDefault();
    if (state.unlocking) return false;
    var input = document.getElementById("vfLockPin");
    var btn = document.getElementById("vfLockBtn");
    var pin = input ? input.value : "";
    if (Date.now() < state.blockedUntil) {
      fail("Troppi tentativi. Riprova tra " + Math.ceil((state.blockedUntil - Date.now()) / 1000) + " secondi.");
      return false;
    }
    if (!pin) { fail("Inserisci il PIN o la passphrase."); return false; }
    var err = document.getElementById("vfLockErr");
    if (err) err.hidden = true;
    state.unlocking = true;
    if (btn) { btn.disabled = true; btn.textContent = "Verifica…"; }
    authenticate(pin).then(function (res) {
      if (res.ok) {
        clearThrottle();
        applyKey(res.key);
        if (res.dekRaw) rememberCloudMaterial(res.dekRaw, pin);
        finishUnlock();
      } else {
        registerFailure();
        resetButton();
        if (input) { input.value = ""; try { input.focus(); } catch (e) {} }
        fail(state.blockedUntil > Date.now() ? "Troppi tentativi: attendi prima di riprovare." : "PIN o passphrase errata. Riprova.");
      }
    }).catch(function (e) {
      resetButton();
      fail(e && e.message ? e.message : "Errore di verifica.");
    }).then(function () { state.unlocking = false; });
    return false;
  }
  function submitRecovery(ev) {
    if (ev && ev.preventDefault) ev.preventDefault();
    if (state.unlocking) return false;
    var codeEl = document.getElementById("vfRecCode");
    var pinEl = document.getElementById("vfRecPin");
    var pin2El = document.getElementById("vfRecPin2");
    var code = codeEl ? codeEl.value : "";
    var pin = pinEl ? pinEl.value : "";
    var pin2 = pin2El ? pin2El.value : "";
    if (Date.now() < state.blockedUntil) {
      fail("Troppi tentativi. Riprova tra " + Math.ceil((state.blockedUntil - Date.now()) / 1000) + " secondi.");
      return false;
    }
    if (!code) { fail("Inserisci la chiave di recupero."); return false; }
    var err = document.getElementById("vfLockErr");
    if (err) err.hidden = true;
    state.unlocking = true;
    var btn = document.getElementById("vfRecBtn");
    if (btn) { btn.disabled = true; btn.textContent = "Verifica…"; }
    recoverWithKey(code, pin, pin2, autoLockMin()).then(function () {
      clearThrottle();
      finishUnlock();
    }).catch(function (e) {
      registerFailure();
      resetRecoveryButton();
      fail(e && e.message ? e.message : "Chiave di recupero non valida.");
    }).then(function () { state.unlocking = false; });
    return false;
  }

  /* ---------- auto-lock ---------- */
  function touch() { if (!state.locked) state.lastActivity = Date.now(); }
  function bindActivity() {
    if (state.bound) return;
    state.bound = true;
    ["pointerdown", "keydown", "touchstart", "wheel", "scroll"].forEach(function (ev) {
      window.addEventListener(ev, touch, { passive: true, capture: true });
    });
    document.addEventListener("visibilitychange", function () {
      if (!isEnabled()) return;
      if (document.visibilityState === "hidden") {
        state.lastHidden = Date.now();
      } else {
        var away = state.lastHidden ? Date.now() - state.lastHidden : 0;
        state.lastHidden = 0;
        if (!state.locked && away >= 30000) lock();
        else if (!state.locked) state.lastActivity = Date.now();
      }
    });
    window.addEventListener("pagehide", function () {
      if (!isEnabled() || state.locked) return;
      try { if (VF.store && VF.store.flush) VF.store.flush(); } catch (e) {}
      /* L'archivio cifrato contiene anche il Garage: rimuovi la copia in chiaro usata dall'iframe. */
      if (archiveEnabled()) { try { localStorage.removeItem("garageManagerPro.v1"); } catch (e) {} }
    });
    window.addEventListener("pageshow", function (ev) {
      if (!ev.persisted || !isEnabled() || state.locked) return;
      if (archiveEnabled() && VF.store && VF.store.restoreGaragePlain) { try { VF.store.restoreGaragePlain(); } catch (e) {} }
    });
    state.timer = setInterval(function () {
      if (!isEnabled() || state.locked) return;
      var mins = autoLockMin();
      if (mins > 0 && Date.now() - state.lastActivity >= mins * 60000) lock();
    }, 10000);
  }
  function init() {
    bindActivity();
    var th = readThrottle();
    state.fails = th.fails; state.blockedUntil = th.blockedUntil;
    var cfg = readCfg();
    if (cfg) {
      state.locked = true;
      /* Con archivio cifrato non devono restare copie in chiaro sul disco. */
      if (hasArchive(cfg)) {
        try { localStorage.removeItem("garageManagerPro.v1"); } catch (e) {}
        try { localStorage.removeItem("vitaFacile.v1"); } catch (e) {}
      }
      showLock();
    } else {
      state.locked = false;
      hideLock();
    }
    state.lastActivity = Date.now();
  }

  /* ---------- gestione PIN e chiavi ---------- */
  async function enable(pin, confirmPin, autoLock) {
    if (isEnabled()) throw new Error("La protezione è già attiva.");
    checkPinFormat(pin);
    if (pin !== confirmPin) throw new Error("Le due passphrase non coincidono.");
    var made = await buildConfigV3(pin, autoLock, null, {});
    try {
      await VF.store.enableArchive(made.key);
      writeCfg(made.cfg, true);
    } catch (e) {
      try { if (VF.store.isArchiveEncrypted && VF.store.isArchiveEncrypted()) await VF.store.disableArchive(); } catch (e2) {}
      try { applyKey(null); } catch (e3) {}
      throw new Error("Impossibile cifrare l'archivio: " + (e && e.message ? e.message : "errore sconosciuto"));
    }
    applyKey(made.key);
    rememberCloudMaterial(made.dekRaw, pin);
    state.locked = false;
    state.lastActivity = Date.now();
    return { recoveryKey: made.recoveryKey };
  }
  async function changePin(currentPin, newPin, confirmPin, autoLock) {
    var cfg = readCfg();
    if (!cfg) throw new Error("La protezione non è attiva.");
    var res = await authenticate(currentPin);
    if (!res.ok) throw new Error("PIN o passphrase attuale errata.");
    checkPinFormat(newPin);
    if (newPin !== confirmPin) throw new Error("Le due passphrase non coincidono.");
    if (hasArchive(cfg)) {
      if (isV3(cfg) && res.dekRaw) {
        /* Stessa DEK: cambia solo la KEK che la protegge, nessuna ricifratura di archivio e allegati. */
        var made = await buildConfigV3(newPin, autoLock, res.dekRaw, { recovery: cfg.recovery });
        writeCfg(made.cfg, true);
        applyKey(made.key);
        rememberCloudMaterial(made.dekRaw, newPin);
        notifyCloudPassphrase(made.dekRaw, newPin);
        state.lastActivity = Date.now();
        return { recoveryKey: null };
      }
      /* Migrazione da v2 (chiave derivata direttamente dal PIN) a v3 (KEK/DEK + recovery key). */
      var made2 = await buildConfigV3(newPin, autoLock, null, {});
      try {
        await VF.store.rekeyArchive(res.key, made2.key);
      } catch (e) {
        throw new Error("Impossibile cambiare PIN: " + (e && e.message ? e.message : "errore sconosciuto"));
      }
      try {
        writeCfg(made2.cfg, true);
      } catch (e) {
        try { await VF.store.rekeyArchive(made2.key, res.key); } catch (e2) {}
        applyKey(res.key);
        throw e;
      }
      applyKey(made2.key);
      rememberCloudMaterial(made2.dekRaw, newPin);
      notifyCloudPassphrase(made2.dekRaw, newPin);
      state.lastActivity = Date.now();
      return { recoveryKey: made2.recoveryKey };
    }
    var salt = crypto.getRandomValues(new Uint8Array(16));
    var keys = await cryptoLib().deriveKeys(newPin, salt, ITER);
    writeCfg({
      enabled: true, version: 1, archive: false,
      salt: b64(salt), verifier: b64(keys.verifier), iterations: ITER,
      autoLockMin: autoLockValue(autoLock), updatedAt: new Date().toISOString()
    });
    applyKey(null);
    state.lastActivity = Date.now();
    return { recoveryKey: null };
  }
  async function upgradeArchive(currentPin, newPin, confirmPin, autoLock) {
    var cfg = readCfg();
    if (!cfg) throw new Error("La protezione non è attiva.");
    var res = await authenticate(currentPin);
    if (!res.ok) throw new Error("PIN o passphrase attuale errata.");
    checkPinFormat(newPin);
    if (newPin !== confirmPin) throw new Error("Le due passphrase non coincidono.");
    var made = await buildConfigV3(newPin, autoLock, null, {});
    try {
      await VF.store.enableArchive(made.key);
      writeCfg(made.cfg, true);
    } catch (e) {
      try { if (VF.store.isArchiveEncrypted && VF.store.isArchiveEncrypted()) await VF.store.disableArchive(); } catch (e2) {}
      try { applyKey(null); } catch (e3) {}
      throw new Error("Impossibile cifrare l'archivio: " + (e && e.message ? e.message : "errore sconosciuto"));
    }
    applyKey(made.key);
    rememberCloudMaterial(made.dekRaw, newPin);
    state.lastActivity = Date.now();
    return { recoveryKey: made.recoveryKey };
  }
  async function disable(currentPin) {
    var cfg = readCfg();
    if (!cfg) return;
    var res = await authenticate(currentPin);
    if (!res.ok) throw new Error("PIN o passphrase attuale errata.");
    if (hasArchive(cfg)) {
      try { await VF.store.disableArchive(); }
      catch (e) { throw new Error("Impossibile rimuovere la cifratura: " + (e && e.message ? e.message : "errore sconosciuto")); }
    }
    writeCfg(null, true);
    clearThrottle();
    clearCloudMaterial();
    onCloudArchiveDisabled();
    applyKey(null);
    state.locked = false;
    hideLock();
  }
  async function recoverWithKey(recoveryCode, newPin, confirmPin, autoLock) {
    var cfg = readCfg();
    if (!cfg) throw new Error("La protezione non è attiva.");
    if (!hasRecovery(cfg)) throw new Error("Nessuna chiave di recupero disponibile per questo archivio.");
    checkPinFormat(newPin);
    if (newPin !== confirmPin) throw new Error("Le due passphrase non coincidono.");
    var norm = cryptoLib().normalizeRecovery(recoveryCode);
    if (!/^[0-9a-f]{32}$/.test(norm)) throw new Error("Chiave di recupero non valida.");
    var rec = cfg.recovery;
    var rk;
    try { rk = await cryptoLib().deriveKeys(norm, unb64(rec.salt), Number(rec.iterations) || ITER); }
    catch (e) { throw new Error("Impossibile verificare la chiave di recupero."); }
    var dekRaw;
    try { dekRaw = await cryptoLib().unwrapRawKey(rk.key, { iv: rec.iv, ct: rec.ct }, REC_AAD); }
    catch (e) { throw new Error("Chiave di recupero non valida."); }
    var made = await buildConfigV3(newPin, autoLock, dekRaw, { recovery: cfg.recovery });
    writeCfg(made.cfg, true);
    applyKey(made.key);
    rememberCloudMaterial(dekRaw, newPin);
    notifyCloudPassphrase(dekRaw, newPin);
    state.locked = false;
    state.lastActivity = Date.now();
    return { recoveryKey: null };
  }
  /* Ripristino da un archivio cloud cifrato: usa la stessa DEK (così le chiavi
     cloud restano valide) protetta dalla passphrase. Con opts.replace sostituisce
     un archivio locale esistente (solo dopo conferma esplicita nell'app). */
  async function setupRecoveredVault(dekRaw, pin, autoLock, opts) {
    opts = opts || {};
    var existed = isEnabled();
    if (existed && !opts.replace) throw new Error("Su questo dispositivo è già attivo un archivio locale: esporta un backup o svuota i dati prima di recuperare dal cloud.");
    if (!dekRaw || dekRaw.length !== 32) throw new Error("Chiave archivio cloud non valida.");
    checkPinFormat(pin);
    var made = await buildConfigV3(pin, autoLock, dekRaw, {});
    try {
      writeCfg(made.cfg, true);
    } catch (e) {
      applyKey(null);
      throw e;
    }
    if (opts.replace || !existed) {
      /* Rimuove l'eventuale archivio precedente (anche in chiaro) e gli snapshot
         cifrati con la vecchia chiave: applyPayload riscriverà l'archivio con la DEK cloud. */
      try {
        if (VF.store && VF.store.forget) VF.store.forget();
        try { localStorage.removeItem((VF.store && VF.store.LS_KEY) || "vitaFacile.v1"); } catch (e1) {}
        try { localStorage.removeItem((VF.store && VF.store.LS_ENC) || "vitaFacile.archive.v1"); } catch (e2) {}
        try { localStorage.removeItem((VF.store && VF.store.GARAGE_KEY) || "garageManagerPro.v1"); } catch (e3) {}
        if (VF.store && VF.store.clearSnapshots) { try { await VF.store.clearSnapshots(); } catch (e4) {} }
      } catch (e) {}
    }
    state.locked = false;
    applyKey(made.key);
    rememberCloudMaterial(dekRaw, pin);
    state.lastActivity = Date.now();
    hideLock();
    return { recoveryKey: made.recoveryKey, key: made.key, replaced: existed };
  }
  async function regenerateRecovery(currentPin) {
    var res = await authenticate(currentPin);
    if (!res.ok) throw new Error("PIN o passphrase attuale errata.");
    if (!isV3(res.cfg) || !res.dekRaw) throw new Error("La chiave di recupero è disponibile solo con l'archivio cifrato v3.");
    var madeRec = await wrapRecovery(res.dekRaw);
    var next = Object.assign({}, res.cfg, { recovery: madeRec.rec, updatedAt: new Date().toISOString() });
    writeCfg(next, true);
    return { recoveryKey: madeRec.code };
  }
  function reset() {
    writeCfg(null);
    clearThrottle();
    state.locked = false;
    clearCloudMaterial();
    onCloudReset();
    applyKey(null);
    hideLock();
  }
  /* Verifica una passphrase sull'archivio locale senza sbloccarlo/bloccarlo:
     usata dall'accesso account per capire se la DEK cloud coincide con quella locale. */
  async function verifyPassphrase(pin) {
    var r = await authenticate(String(pin == null ? "" : pin));
    if (!r.ok) return { ok: false, dekRaw: null };
    return { ok: true, dekRaw: r.dekRaw ? new Uint8Array(r.dekRaw) : null };
  }
  /* Riprende l'app dopo un ripristino account eseguito dalla schermata di blocco. */
  function resumeAfterRestore() {
    state.locked = false;
    state.lastActivity = Date.now();
    hideLock();
    var cb = state.onUnlock;
    if (typeof cb === "function") { try { cb(); } catch (e) {} }
  }
  /* Accesso account dalla schermata di blocco con lo stesso archivio locale:
     verifica la passphrase e applica la chiave locale (archivio + materiale cloud). */
  async function resumeWithPassphrase(pin) {
    var r = await authenticate(String(pin == null ? "" : pin));
    if (!r.ok) throw new Error("Passphrase dell'archivio errata.");
    clearThrottle();
    applyKey(r.key);
    if (r.dekRaw) rememberCloudMaterial(r.dekRaw, String(pin));
    state.unlocking = false;
    finishUnlock();
    return true;
  }
  var recoveryDone = null;
  function finishRecoveryKey() {
    var cb = recoveryDone;
    recoveryDone = null;
    try { if (VF.closeModal) VF.closeModal(); } catch (e) {}
    if (typeof cb === "function") { try { cb(); } catch (e) {} }
    else if (typeof VF.openProfile === "function") VF.openProfile();
  }
  function showRecoveryKey(code, onDone) {
    if (!code || !UI.openModal) { if (typeof onDone === "function") { try { onDone(); } catch (e) {} } return; }
    recoveryDone = typeof onDone === "function" ? onDone : null;
    var body = '<div class="modal-body">' +
      '<p class="confirm-text">Salva questa <strong>chiave di recupero</strong> in un luogo sicuro, fuori dal dispositivo. È l\'unico modo per riaprire l\'archivio se dimentichi la passphrase. Chi la possiede può accedere ai tuoi dati.</p>' +
      '<div class="recovery-code" id="vfRecoveryCode">' + U.esc(code) + '</div>' +
      '<div class="settings-actions"><button type="button" class="btn btn-ghost btn-sm" onclick="VF.security.copyRecovery()">' + UI.ico("copy") + ' Copia chiave</button></div>' +
      '<p class="small mut">Non verrà mostrata di nuovo. Puoi generarne una nuova dal profilo in qualsiasi momento.</p></div>' +
      '<div class="modal-foot"><button type="button" class="btn btn-primary" onclick="VF.security.finishRecoveryKey()">Ho salvato la chiave</button></div>';
    UI.openModal("Chiave di recupero", "Salvala ora, non verrà mostrata di nuovo", body, "", { wide: true });
  }
  function copyRecovery() {
    var el = document.getElementById("vfRecoveryCode");
    if (!el) return;
    var text = el.textContent || "";
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { UI.toast("Chiave di recupero copiata."); }, function () { UI.toast("Copia non riuscita: selezionala manualmente.", "err"); });
        return;
      }
    } catch (e) {}
    UI.toast("Copia non disponibile: seleziona la chiave manualmente.", "err");
  }
  function afterChange(msg, recoveryKey) {
    UI.toast(msg);
    if (recoveryKey) { showRecoveryKey(recoveryKey); return; }
    setTimeout(function () { if (typeof VF.openProfile === "function") VF.openProfile(); }, 90);
  }
  function autoLockField() {
    return {
      name: "autoLock", label: "Blocco automatico dopo inattività", type: "select",
      options: [
        { value: "1", label: "1 minuto" }, { value: "5", label: "5 minuti" }, { value: "15", label: "15 minuti" },
        { value: "30", label: "30 minuti" }, { value: "60", label: "60 minuti" }
      ],
      value: String(autoLockMin()), full: true
    };
  }
  function openUpgradePin() {
    UI.openForm({
      title: "Cifra l'archivio", sub: "Il PIN esistente resta valido: inseriscilo per cifrare i dati", wide: true, submitLabel: "Cifra archivio",
      fields: [
        { name: "currentPin", label: "PIN attuale", type: "password", value: "", full: true, required: true },
        { name: "newPin", label: "Nuova passphrase per l'archivio (min " + MIN_LEN + " caratteri)", type: "password", value: "", full: true, required: true },
        { name: "confirmPin", label: "Conferma passphrase", type: "password", value: "", full: true, required: true },
        autoLockField(),
        { type: "html", html: '<p class="ai-disclaimer">' + UI.ico("lock") + " L'archivio attuale verrà cifrato con AES-GCM a 256 bit e una chiave dati (DEK) protetta dalla tua passphrase. Ti verrà mostrata una chiave di recupero da conservare: senza passphrase e senza chiave di recupero i dati non sono recuperabili.</p>" }
      ],
      onSubmit: async function (data) {
        var res = await upgradeArchive(data.currentPin, data.newPin, data.confirmPin, Number(data.autoLock));
        afterChange("Archivio cifrato correttamente.", res && res.recoveryKey);
      }
    });
  }
  function openSetPin() {
    if (isEnabled() && archiveEnabled()) { openChangePin(); return; }
    if (isEnabled()) { openUpgradePin(); return; }
    UI.openForm({
      title: "Cifra l'archivio e imposta la passphrase", sub: "Protegge dati, documenti e allegati con AES-256", wide: true, submitLabel: "Cifra archivio",
      fields: [
        { name: "newPin", label: "Passphrase o PIN (min " + MIN_LEN + " caratteri)", type: "password", value: "", full: true, required: true, placeholder: "Es. una frase lunga o 8+ cifre" },
        { name: "confirmPin", label: "Conferma passphrase", type: "password", value: "", full: true, required: true },
        autoLockField(),
        { type: "html", html: '<p class="ai-disclaimer">' + UI.ico("lock") + " Con questa operazione l'intero archivio (schede, documenti, buste paga, allegati e Garage) viene cifrato sul dispositivo con AES-GCM a 256 bit. La passphrase non viene salvata: ti verrà mostrata una chiave di recupero da conservare fuori dal dispositivo. Senza entrambe i dati non sono recuperabili.</p>" }
      ],
      onSubmit: async function (data) {
        var res = await enable(data.newPin, data.confirmPin, Number(data.autoLock));
        afterChange("Archivio cifrato e protezione attivata.", res && res.recoveryKey);
      }
    });
  }
  function openChangePin() {
    if (!isEnabled()) { openSetPin(); return; }
    var v3 = isV3(readCfg());
    UI.openForm({
      title: "Cambia PIN o passphrase", sub: "Verifica la passphrase attuale e scegline una nuova", wide: true, submitLabel: "Aggiorna passphrase",
      fields: [
        { name: "currentPin", label: "PIN o passphrase attuale", type: "password", value: "", full: true, required: true },
        { name: "newPin", label: "Nuova passphrase (min " + MIN_LEN + " caratteri)", type: "password", value: "", full: true, required: true },
        { name: "confirmPin", label: "Conferma nuova passphrase", type: "password", value: "", full: true, required: true },
        autoLockField(),
        { type: "html", html: '<p class="ai-disclaimer">' + UI.ico("info") + (v3 ? " La chiave dell'archivio (DEK) resta la stessa: cambia solo la passphrase che la protegge. La chiave di recupero esistente continua a funzionare." : " Il cambio passphrase aggiornerà la protezione e creerà una chiave di recupero.") + "</p>" }
      ],
      onSubmit: async function (data) {
        var res = await changePin(data.currentPin, data.newPin, data.confirmPin, Number(data.autoLock));
        afterChange(res && res.recoveryKey ? "Passphrase aggiornata e chiave di recupero creata." : "Passphrase aggiornata.", res && res.recoveryKey);
      }
    });
  }
  function openRegenerateRecovery() {
    if (!isEnabled()) return;
    UI.openForm({
      title: "Nuova chiave di recupero", sub: "La vecchia chiave smetterà di funzionare", wide: true, submitLabel: "Genera nuova chiave",
      fields: [
        { name: "currentPin", label: "PIN o passphrase attuale", type: "password", value: "", full: true, required: true },
        { type: "html", html: '<p class="ai-disclaimer">' + UI.ico("key") + " Verrà generata una nuova chiave di recupero per l'archivio. Conservala subito fuori dal dispositivo: la precedente non sarà più valida.</p>" }
      ],
      onSubmit: async function (data) {
        var res = await regenerateRecovery(data.currentPin);
        afterChange("Nuova chiave di recupero generata.", res && res.recoveryKey);
      }
    });
  }
  function openDisablePin() {
    if (!isEnabled()) return;
    UI.openForm({
      title: "Rimuovi cifratura e PIN", sub: "Inserisci la passphrase attuale per confermare", wide: false, submitLabel: "Rimuovi protezione",
      fields: [
        { name: "currentPin", label: "PIN o passphrase attuale", type: "password", value: "", full: true, required: true },
        { type: "html", html: '<p class="ai-disclaimer">' + UI.ico("alert") + (archiveEnabled() ? " L'archivio tornerà in chiaro sul dispositivo e l'app sarà accessibile a chiunque lo usi. La sync cloud verrà scollegata su questo dispositivo (la copia cifrata su Supabase non viene cancellata). Ti consigliamo di esportare prima un backup cifrato." : " Senza PIN l'app sarà accessibile a chiunque usi questo dispositivo.") + "</p>" }
      ],
      onSubmit: async function (data) {
        await disable(data.currentPin);
        afterChange("Cifratura rimossa. Esporta un backup cifrato se vuoi conservare una copia protetta.");
      }
    });
  }

  VF.security = {
    LS_SEC: LS_SEC, LS_THROTTLE: LS_THROTTLE, MIN_LEN: MIN_LEN,
    init: init, info: info, isEnabled: isEnabled, archiveEnabled: archiveEnabled,
    isLocked: function () { return state.locked; },
    onUnlock: function (cb) { state.onUnlock = cb; },
    lock: lock, lockNow: lockNow, submitUnlock: submitUnlock, submitRecovery: submitRecovery,
    showRecoveryUnlock: showRecoveryUnlock, showPinUnlock: showPinUnlock,
    enable: enable, changePin: changePin, upgradeArchive: upgradeArchive, disable: disable, reset: reset,
    verifyPassphrase: verifyPassphrase, resumeAfterRestore: resumeAfterRestore,
    resumeWithPassphrase: resumeWithPassphrase,
    setupRecoveredVault: setupRecoveredVault,
    recoverWithKey: recoverWithKey, regenerateRecovery: regenerateRecovery,
    copyRecovery: copyRecovery, showRecoveryKey: showRecoveryKey, finishRecoveryKey: finishRecoveryKey,
    openSetPin: openSetPin, openChangePin: openChangePin, openDisablePin: openDisablePin,
    openRegenerateRecovery: openRegenerateRecovery
  };
})();
