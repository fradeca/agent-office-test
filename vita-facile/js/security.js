/* VitaFacile — blocco app con PIN/password, auto-lock e impostazioni di sicurezza locale */
(function () {
  "use strict";
  var VF = (window.VF = window.VF || {});
  var U = VF.util, UI = VF.ui;
  var LS_SEC = "vitaFacile.security.v1";
  var ITER = 120000;
  var state = { locked: false, lastActivity: Date.now(), lastHidden: 0, timer: null, bound: false, onUnlock: null };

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
      if (o && o.enabled && typeof o.salt === "string" && typeof o.hash === "string") return o;
    } catch (e) {}
    return null;
  }
  function writeCfg(cfg) {
    try {
      if (cfg) localStorage.setItem(LS_SEC, JSON.stringify(cfg));
      else localStorage.removeItem(LS_SEC);
    } catch (e) {}
  }
  async function derive(pin, salt, iterations) {
    var s = subtle();
    if (!s) throw new Error("La protezione con PIN richiede una connessione sicura (HTTPS o localhost).");
    var key = await s.importKey("raw", new TextEncoder().encode(String(pin)), "PBKDF2", false, ["deriveBits"]);
    var bits = await s.deriveBits({ name: "PBKDF2", salt: salt, iterations: iterations || ITER, hash: "SHA-256" }, key, 256);
    return new Uint8Array(bits);
  }
  function checkPinFormat(pin) {
    if (typeof pin !== "string" || pin.length < 4) throw new Error("Il PIN deve contenere almeno 4 caratteri.");
    if (pin.length > 64) throw new Error("Il PIN è troppo lungo (massimo 64 caratteri).");
  }
  async function makeConfig(pin, autoLockMin) {
    if (!subtle()) throw new Error("La protezione con PIN richiede una connessione sicura (HTTPS o localhost).");
    var salt = crypto.getRandomValues(new Uint8Array(16));
    var hash = await derive(pin, salt, ITER);
    var mins = Number(autoLockMin);
    if ([1, 5, 15, 30, 60].indexOf(mins) < 0) mins = 5;
    return { enabled: true, salt: b64(salt), hash: b64(hash), iterations: ITER, autoLockMin: mins, updatedAt: new Date().toISOString() };
  }
  async function verify(pin) {
    var cfg = readCfg();
    if (!cfg) return true;
    if (typeof pin !== "string" || !pin) return false;
    var derived, known;
    try {
      derived = await derive(pin, unb64(cfg.salt), Number(cfg.iterations) || ITER);
      known = unb64(cfg.hash);
    } catch (e) { return false; }
    if (derived.length !== known.length) return false;
    var diff = 0;
    for (var i = 0; i < derived.length; i++) diff |= derived[i] ^ known[i];
    return diff === 0;
  }
  function isEnabled() { return !!readCfg(); }
  function autoLockMin() {
    var cfg = readCfg();
    var n = cfg ? Number(cfg.autoLockMin) || 5 : 5;
    return n;
  }
  function info() { return { enabled: isEnabled(), autoLockMin: autoLockMin() }; }

  /* ---------- overlay di blocco ---------- */
  function showLock() {
    var existing = document.getElementById("vfLockScreen");
    if (existing) {
      existing.hidden = false;
      var i0 = document.getElementById("vfLockPin");
      if (i0) { i0.value = ""; try { i0.focus(); } catch (e) {} }
      return;
    }
    var el = document.createElement("div");
    el.id = "vfLockScreen";
    el.className = "lock-screen";
    el.innerHTML = '<form class="lock-card" onsubmit="return VF.security.submitUnlock(event)" autocomplete="off">' +
      '<div class="lock-logo" aria-hidden="true">V</div>' +
      '<h2>VitaFacile è bloccata</h2>' +
      '<p class="small mut">Inserisci il PIN per riprendere.</p>' +
      '<input class="input" id="vfLockPin" type="password" inputmode="text" autocomplete="off" aria-label="PIN di sblocco" placeholder="PIN">' +
      '<p class="lock-err" id="vfLockErr" hidden></p>' +
      '<button type="submit" class="btn btn-primary btn-block" id="vfLockBtn">' + UI.ico("unlock") + ' Sblocca</button>' +
      '</form>';
    document.body.appendChild(el);
    document.body.classList.add("vf-locked");
    var app = document.querySelector(".app");
    if (app) { try { app.inert = true; } catch (e) {} app.setAttribute("aria-hidden", "true"); }
    var mr = document.getElementById("modalRoot");
    if (mr) mr.setAttribute("aria-hidden", "true");
    var input = document.getElementById("vfLockPin");
    if (input) setTimeout(function () { try { input.focus(); } catch (e) {} }, 30);
  }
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
  }
  function lockNow() {
    if (!isEnabled()) { UI.toast("Attiva prima il blocco con PIN.", "err"); return; }
    lock();
  }
  function submitUnlock(ev) {
    if (ev && ev.preventDefault) ev.preventDefault();
    var input = document.getElementById("vfLockPin");
    var err = document.getElementById("vfLockErr");
    var btn = document.getElementById("vfLockBtn");
    function fail(msg) {
      if (err) { err.textContent = msg; err.hidden = false; }
    }
    var pin = input ? input.value : "";
    if (!pin) { fail("Inserisci il PIN."); return false; }
    if (err) err.hidden = true;
    if (btn) { btn.disabled = true; btn.textContent = "Verifica…"; }
    verify(pin).then(function (ok) {
      if (ok) {
        state.locked = false;
        state.lastActivity = Date.now();
        hideLock();
        var cb = state.onUnlock;
        state.onUnlock = null;
        if (typeof cb === "function") { try { cb(); } catch (e) {} }
      } else {
        if (btn) { btn.disabled = false; btn.innerHTML = UI.ico("unlock") + " Sblocca"; }
        if (input) { input.value = ""; try { input.focus(); } catch (e) {} }
        fail("PIN errato. Riprova.");
      }
    }).catch(function (e) {
      if (btn) { btn.disabled = false; btn.innerHTML = UI.ico("unlock") + " Sblocca"; }
      fail(e && e.message ? e.message : "Errore di verifica.");
    });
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
    state.timer = setInterval(function () {
      if (!isEnabled() || state.locked) return;
      var mins = autoLockMin();
      if (mins > 0 && Date.now() - state.lastActivity >= mins * 60000) lock();
    }, 10000);
  }
  function init() {
    bindActivity();
    var cfg = readCfg();
    if (cfg) {
      state.locked = true;
      showLock();
    } else {
      state.locked = false;
      hideLock();
    }
    state.lastActivity = Date.now();
  }

  /* ---------- gestione PIN ---------- */
  async function enable(pin, confirmPin, autoLock) {
    if (isEnabled()) throw new Error("Il blocco app è già attivo.");
    checkPinFormat(pin);
    if (pin !== confirmPin) throw new Error("I due PIN non coincidono.");
    writeCfg(await makeConfig(pin, autoLock));
    state.locked = false;
    state.lastActivity = Date.now();
  }
  async function changePin(currentPin, newPin, confirmPin, autoLock) {
    var cfg = readCfg();
    if (!cfg) throw new Error("Il blocco app non è attivo.");
    if (!(await verify(currentPin))) throw new Error("PIN attuale errato.");
    checkPinFormat(newPin);
    if (newPin !== confirmPin) throw new Error("I due PIN non coincidono.");
    writeCfg(await makeConfig(newPin, autoLock));
    state.lastActivity = Date.now();
  }
  async function disable(currentPin) {
    var cfg = readCfg();
    if (!cfg) return;
    if (!(await verify(currentPin))) throw new Error("PIN attuale errato.");
    writeCfg(null);
    state.locked = false;
    hideLock();
  }
  function reset() {
    writeCfg(null);
    state.locked = false;
    state.onUnlock = null;
    hideLock();
  }
  function afterChange(msg) {
    UI.toast(msg);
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
  function openSetPin() {
    UI.openForm({
      title: "Attiva blocco app", sub: "PIN richiesto all'avvio e dopo inattività", wide: true, submitLabel: "Attiva PIN",
      fields: [
        { name: "newPin", label: "PIN o password (min 4 caratteri)", type: "password", value: "", full: true, required: true, placeholder: "Es. 4821" },
        { name: "confirmPin", label: "Conferma PIN", type: "password", value: "", full: true, required: true },
        autoLockField(),
        { type: "html", html: '<p class="ai-disclaimer">' + UI.ico("info") + " Il PIN blocca l'accesso all'app su questo dispositivo, ma non cifra i dati salvati nel browser. Se lo dimentichi potrai solo azzerare i dati del sito o reinstallare l'app.</p>" }
      ],
      onSubmit: async function (data) {
        await enable(data.newPin, data.confirmPin, Number(data.autoLock));
        afterChange("Blocco app attivato.");
      }
    });
  }
  function openChangePin() {
    if (!isEnabled()) { openSetPin(); return; }
    UI.openForm({
      title: "Cambia PIN", sub: "Verifica il PIN attuale e scegline uno nuovo", wide: true, submitLabel: "Aggiorna PIN",
      fields: [
        { name: "currentPin", label: "PIN attuale", type: "password", value: "", full: true, required: true },
        { name: "newPin", label: "Nuovo PIN o password (min 4 caratteri)", type: "password", value: "", full: true, required: true },
        { name: "confirmPin", label: "Conferma nuovo PIN", type: "password", value: "", full: true, required: true },
        autoLockField()
      ],
      onSubmit: async function (data) {
        await changePin(data.currentPin, data.newPin, data.confirmPin, Number(data.autoLock));
        afterChange("PIN aggiornato.");
      }
    });
  }
  function openDisablePin() {
    if (!isEnabled()) return;
    UI.openForm({
      title: "Disattiva blocco app", sub: "Inserisci il PIN attuale per confermare", wide: false, submitLabel: "Disattiva PIN",
      fields: [
        { name: "currentPin", label: "PIN attuale", type: "password", value: "", full: true, required: true },
        { type: "html", html: '<p class="ai-disclaimer">' + UI.ico("alert") + " Senza PIN l'app sarà accessibile a chiunque usi questo dispositivo.</p>" }
      ],
      onSubmit: async function (data) {
        await disable(data.currentPin);
        afterChange("Blocco app disattivato.");
      }
    });
  }

  VF.security = {
    LS_SEC: LS_SEC,
    init: init, info: info, isEnabled: isEnabled, isLocked: function () { return state.locked; },
    onUnlock: function (cb) { state.onUnlock = cb; },
    lock: lock, lockNow: lockNow, submitUnlock: submitUnlock,
    enable: enable, changePin: changePin, disable: disable, reset: reset,
    openSetPin: openSetPin, openChangePin: openChangePin, openDisablePin: openDisablePin
  };
})();
