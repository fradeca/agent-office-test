/* VitaFacile — sync cloud cifrata end-to-end con Supabase.
   Sicurezza:
   * il contenuto (archivio, Garage, allegati) viene cifrato sul dispositivo con
     AES-256-GCM usando una chiave derivata via HKDF dalla DEK locale;
   * la DEK viene avvolta in un envelope protetto dalla passphrase (PBKDF2) e
     salvata in vf_vaults: Supabase non vede mai dati o chiavi in chiaro;
   * lato client si usa solo la chiave publishable/anon (mai service_role);
   * passphrase e DEK restano solo in memoria finché l'app è sbloccata. */
(function () {
  "use strict";
  var VF = (window.VF = window.VF || {});
  var STATE_KEY = "vitaFacile.cloud.v1";
  var ENV_AAD = "VitaFacile:cloud-envelope:v1";
  var CONTENT_INFO = "VitaFacile:cloud-content:v1";
  var CONTENT_SALT = "VitaFacile:cloud-content:salt:v1";
  var ENV_ITER = 150000;
  var SYNC_DEBOUNCE = 2500;
  var SESSION_MARGIN_SEC = 20;

  var state = defaultState();
  var loaded = false;
  var listeners = [];
  var ready = false;
  var material = null;
  var materialPromise = null;
  var materialGen = 0;
  var pendingEnvelope = false;
  var vaultReady = null;
  var syncTimer = null;
  var activeSync = null;
  var pendingSync = false;
  var pendingOpts = null;
  var applyingRemote = false;
  var syncingFlag = false;
  var overrideSession = null;
  var refreshInFlight = null;
  var netBound = false;
  var pollTimer = null;

  function defaultState() {
    return { v: 1, session: null, autoSync: true, base: {}, lastSyncAt: "", lastError: "", lastConflict: "", envelopeDirty: false, envelopeAt: "" };
  }
  function loadState() {
    if (loaded) return;
    loaded = true;
    try {
      var o = JSON.parse(localStorage.getItem(STATE_KEY) || "null");
      if (o && typeof o === "object") {
        state = {
          v: 1,
          session: o.session && typeof o.session === "object" && o.session.access_token ? o.session : null,
          autoSync: o.autoSync !== false,
          base: o.base && typeof o.base === "object" ? o.base : {},
          lastSyncAt: typeof o.lastSyncAt === "string" ? o.lastSyncAt : "",
          lastError: typeof o.lastError === "string" ? o.lastError : "",
          lastConflict: typeof o.lastConflict === "string" ? o.lastConflict : "",
          envelopeDirty: !!o.envelopeDirty,
          envelopeAt: typeof o.envelopeAt === "string" ? o.envelopeAt : ""
        };
      }
    } catch (e) { state = defaultState(); }
  }
  function persist() {
    try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch (e) {}
  }

  /* ---------- configurazione pubblica (solo anon/publishable) ---------- */
  function isSecretKey(k) {
    var s = String(k || "");
    if (/^sb_secret_/i.test(s) || /service_role/i.test(s)) return true;
    if (/^eyJ/.test(s)) {
      try {
        var p = s.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
        while (p.length % 4) p += "=";
        var j = JSON.parse(atob(p));
        if (j && (j.role === "service_role" || j.role === "supabase_admin")) return true;
      } catch (e) {}
    }
    return false;
  }
  function rawConfig() {
    var c = window.VF_CLOUD_CONFIG || {};
    return { url: String(c.url || "").trim().replace(/\/+$/, ""), key: String(c.key || "").trim() };
  }
  function validConfig() {
    var c = rawConfig();
    if (!c.url || !c.key || isSecretKey(c.key)) return null;
    if (!/^https:\/\//i.test(c.url) && !/^http:\/\/localhost(?::\d+)?(?:\/|$)/i.test(c.url)) return null;
    return c;
  }
  function requireConfig() {
    var c = validConfig();
    if (!c) {
      if (isSecretKey(rawConfig().key)) throw new Error("Configurazione cloud non valida: una chiave segreta (service_role) non può essere usata nel client.");
      throw new Error("Sync cloud non configurata.");
    }
    return c;
  }

  /* ---------- utilità ---------- */
  function subtle() { return window.crypto && window.crypto.subtle ? window.crypto.subtle : null; }
  function requireSubtle() {
    if (!subtle()) throw new Error("La sync cifrata richiede una connessione sicura (HTTPS o localhost).");
    return subtle();
  }
  function utf8(s) { return new TextEncoder().encode(String(s)); }
  function toHex(bytes) {
    var s = "";
    for (var i = 0; i < bytes.length; i++) s += (bytes[i] < 16 ? "0" : "") + bytes[i].toString(16);
    return s;
  }
  function q(v) { return encodeURIComponent(String(v)); }
  function keyOf(kind, itemId) { return kind + ":" + itemId; }
  function aadFor(kind, itemId) { return "VitaFacile:cloud-item:v1:" + kind + ":" + itemId; }
  function stableStringify(v) {
    if (v === null || typeof v !== "object") return JSON.stringify(v);
    if (Array.isArray(v)) return "[" + v.map(stableStringify).join(",") + "]";
    var keys = Object.keys(v).sort();
    return "{" + keys.map(function (k) { return JSON.stringify(k) + ":" + stableStringify(v[k]); }).join(",") + "}";
  }
  async function sha256Hex(str) {
    var buf = await requireSubtle().digest("SHA-256", utf8(str));
    return toHex(new Uint8Array(buf));
  }
  function b64Size(str) {
    var s = String(str || "");
    if (!s) return 0;
    var pad = s.slice(-2) === "==" ? 2 : (s.slice(-1) === "=" ? 1 : 0);
    return Math.max(0, Math.floor(s.length * 3 / 4) - pad);
  }
  function sameBytes(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    var diff = 0;
    for (var i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
    return diff === 0;
  }
  function conflictError() { var e = new Error("CONFLICT"); e.code = "CONFLICT"; return e; }
  function lockedError() { var e = new Error("Archivio bloccato: sync interrotta."); e.code = "LOCKED"; return e; }
  function vaultMismatchError() {
    var e = new Error("Questo account contiene già un archivio cloud protetto da una chiave diversa. Non è stato sovrascritto: per recuperarlo usa l'accesso da un dispositivo pulito, oppure usa l'archivio che ha creato la copia cloud.");
    e.code = "VAULT_MISMATCH";
    return e;
  }
  function localDataError() {
    var e = new Error("Su questo dispositivo sono già presenti dati o un archivio locale. Accedendo con questo account verranno sostituiti dai dati salvati nel tuo account. Conferma per continuare.");
    e.code = "LOCAL_DATA_EXISTS";
    return e;
  }
  function storeAvailable() {
    return !(VF.store && typeof VF.store.get === "function" && !VF.store.get());
  }
  function hasPlainLocalData() {
    try {
      if (localStorage.getItem("vitaFacile.v1") !== null) return true;
      if (localStorage.getItem("vitaFacile.archive.v1") !== null) return true;
    } catch (e) {}
    return false;
  }
  function appUrl() {
    try {
      if (typeof location === "undefined" || !/^https?:$/.test(location.protocol)) return "";
      var p = String(location.pathname || "/").replace(/index\.html$/i, "");
      return location.origin + p;
    } catch (e) { return ""; }
  }
  function checkMaterial(gen) {
    if (!material || gen !== materialGen || !material.contentKey) throw lockedError();
  }
  function attSig(meta) { return String(meta && meta.syncSig || "") + "|" + String(meta && meta.iv || ""); }
  function recordConflict(kind, winner) {
    state.lastConflict = "Conflitto risolto su " + kind + ": usata la versione " + (winner === "locale" ? "locale" : "cloud") + " più recente.";
    persist();
  }
  function notify() {
    var snap = snapshot();
    listeners.slice().forEach(function (cb) { try { cb(snap); } catch (e) {} });
  }
  function on(listener) {
    if (typeof listener !== "function") return function () {};
    listeners.push(listener);
    return function () { listeners = listeners.filter(function (x) { return x !== listener; }); };
  }

  /* ---------- snapshot per la UI ---------- */
  function snapshot() {
    var s = state.session;
    return {
      configured: !!validConfig(),
      signedIn: !!s,
      userId: s && s.user ? s.user.id : "",
      email: s && s.user ? (s.user.email || "") : "",
      autoSync: !!state.autoSync,
      syncing: syncingFlag || !!activeSync,
      ready: !!ready,
      hasMaterial: !!(material && material.dekRaw),
      materialReady: !!(material && material.contentKey),
      materialPending: !!(material && !material.contentKey),
      envelopeDirty: !!state.envelopeDirty,
      envelopeAt: state.envelopeAt || "",
      lastSyncAt: state.lastSyncAt || "",
      lastError: state.lastError || "",
      lastConflict: state.lastConflict || "",
      baseCount: Object.keys(state.base || {}).length
    };
  }

  /* ---------- envelope chiave cloud (PBKDF2 + AES-GCM) ---------- */
  function validateEnvelope(env) {
    if (!env || typeof env !== "object" || env.v !== 1) throw new Error("Envelope cloud non valido.");
    if (typeof env.salt !== "string" || typeof env.verifier !== "string" || !env.dek || typeof env.dek.iv !== "string" || typeof env.dek.ct !== "string") throw new Error("Envelope cloud non valido.");
    var it = Number(env.iterations);
    if (!isFinite(it) || it < 10000 || it > 2000000) throw new Error("Parametri envelope cloud non validi.");
    if (env.keyId != null && typeof env.keyId !== "string") throw new Error("Envelope cloud non valido.");
  }
  async function keyIdFor(dekRaw) {
    return sha256Hex("VitaFacile:cloud-key-id:v1:" + toHex(dekRaw));
  }
  async function buildEnvelope(dekRaw, pin) {
    var salt = VF.crypto.random(16);
    var keys = await VF.crypto.deriveKeys(pin, salt, ENV_ITER);
    var wrapped = await VF.crypto.wrapRawKey(keys.key, dekRaw, ENV_AAD);
    return {
      v: 1, alg: "AES-256-GCM", kdf: "PBKDF2-SHA256", iterations: ENV_ITER,
      salt: VF.crypto.b64(salt), verifier: VF.crypto.b64(keys.verifier),
      dek: { iv: wrapped.iv, ct: wrapped.ct },
      keyId: await keyIdFor(dekRaw),
      updatedAt: new Date().toISOString()
    };
  }
  async function unwrapEnvelope(env, pin) {
    validateEnvelope(env);
    var keys = await VF.crypto.deriveKeys(String(pin), VF.crypto.unb64(env.salt), Number(env.iterations));
    var known = VF.crypto.unb64(env.verifier);
    if (!VF.crypto.constantEqual(keys.verifier, known)) throw new Error("Passphrase dell'archivio errata.");
    var dekRaw;
    try { dekRaw = await VF.crypto.unwrapRawKey(keys.key, env.dek, ENV_AAD); }
    catch (e) { throw new Error("Passphrase dell'archivio errata."); }
    if (!dekRaw || dekRaw.length !== 32) throw new Error("Chiave cloud non valida.");
    var kid = await keyIdFor(dekRaw);
    if (env.keyId && env.keyId !== kid) throw new Error("Envelope cloud non valido.");
    return dekRaw;
  }
  async function deriveContentKey(dekRaw) {
    var s = requireSubtle();
    var base = await s.importKey("raw", dekRaw, "HKDF", false, ["deriveBits"]);
    var bits = await s.deriveBits(
      { name: "HKDF", hash: "SHA-256", salt: utf8(CONTENT_SALT), info: utf8(CONTENT_INFO) },
      base, 256
    );
    return s.importKey("raw", new Uint8Array(bits), { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }

  /* ---------- materiale di sessione (solo in memoria) ---------- */
  function wipeMaterial() {
    if (material && material.dekRaw) { try { material.dekRaw.fill(0); } catch (e) {} }
    material = null;
  }
  function setMaterialInternal(dekRaw, pin, opts) {
    opts = opts || {};
    if (!dekRaw || dekRaw.length !== 32 || !pin) return;
    var copy = new Uint8Array(dekRaw);
    var gen = ++materialGen;
    wipeMaterial();
    material = { dekRaw: copy, pin: String(pin), contentKey: null, keyId: "", gen: gen };
    if (!ready && VF.security && typeof VF.security.isLocked === "function" && !VF.security.isLocked()) ready = true;
    if (opts.forceEnvelope) { pendingEnvelope = true; state.envelopeDirty = true; persist(); }
    materialPromise = (async function () {
      try {
        var kid = await keyIdFor(copy);
        var ck = await deriveContentKey(copy);
        if (gen !== materialGen || !material) return;
        material.keyId = kid;
        material.contentKey = ck;
        notify();
        if (ready && state.session) {
          var force = !!state.envelopeDirty || pendingEnvelope;
          if (state.autoSync || force) scheduleSync(force ? 80 : 450, force);
        }
      } catch (e) {
        if (gen === materialGen && material) material.error = e && e.message ? e.message : "Chiave di sync non disponibile.";
        notify();
      }
    })();
    notify();
  }
  function setMaterial(dekRaw, pin) { setMaterialInternal(dekRaw, pin, {}); }
  function onPassphraseChanged(dekRaw, pin) {
    if (!dekRaw || !pin) return;
    state.envelopeDirty = true;
    pendingEnvelope = true;
    persist();
    if (material && material.dekRaw && sameBytes(material.dekRaw, dekRaw)) {
      material.pin = String(pin);
    } else {
      setMaterialInternal(dekRaw, pin, { forceEnvelope: true });
    }
    notify();
    if (ready && state.session) scheduleSync(80, true);
  }
  function clearMaterial() {
    materialGen++;
    wipeMaterial();
    materialPromise = null;
    pendingEnvelope = false;
    vaultReady = null;
    ready = false;
    clearSyncTimer();
    pendingSync = false;
    notify();
  }
  function clearSyncTimer() {
    if (syncTimer) { clearTimeout(syncTimer); syncTimer = null; }
  }
  function markReady() {
    ready = true;
    var force = !!state.envelopeDirty || pendingEnvelope;
    if (state.session && material && storeAvailable()) {
      if (force) scheduleSync(80, true);
      else if (state.autoSync) scheduleSync(350);
    }
  }
  async function ensureMaterialReady() {
    if (!material) throw new Error("Sblocca l'archivio con la passphrase per usare la sync cloud cifrata.");
    if (materialPromise) { try { await materialPromise; } catch (e) {} }
    if (!material || !material.contentKey) throw new Error("Chiave di sync non ancora pronta: riprova tra un istante.");
    return material;
  }

  /* ---------- rete: auth Supabase e REST PostgREST ---------- */
  async function doFetch(url, init) {
    try { return await fetch(url, init); }
    catch (e) {
      var err = new Error("Connessione a Supabase non riuscita. Controlla la connessione e riprova.");
      err.network = true;
      err.cause = e;
      throw err;
    }
  }
  async function readBody(res) {
    var text = "";
    try { text = await res.text(); } catch (e) { text = ""; }
    if (!text) return null;
    try { return JSON.parse(text); } catch (e) { return text; }
  }
  function responseMessage(data) {
    if (!data) return "";
    if (typeof data === "string") return data;
    return data.msg || data.message || data.error_description || data.error || data.hint || "";
  }
  async function authRequest(path, method, body, token) {
    var c = requireConfig();
    var headers = { apikey: c.key, "Content-Type": "application/json" };
    if (token) headers.Authorization = "Bearer " + token;
    var init = { method: method || "POST", headers: headers };
    if (body !== undefined) init.body = JSON.stringify(body);
    var res = await doFetch(c.url + path, init);
    var data = await readBody(res);
    if (!res.ok) {
      var err = new Error(responseMessage(data) || ("Errore di autenticazione (" + res.status + ")."));
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }
  function friendlyAuthError(e) {
    if (!e) return new Error("Accesso non riuscito.");
    if (e.network) return e;
    var raw = String(e.message || "").toLowerCase();
    var msg = e.message || "Accesso non riuscito.";
    if (raw.indexOf("invalid login credentials") >= 0 || raw.indexOf("invalid_grant") >= 0) msg = "Email o password non corretti.";
    else if (raw.indexOf("email not confirmed") >= 0) msg = "Devi prima confermare l'email: controlla la casella di posta e poi accedi.";
    else if (raw.indexOf("already registered") >= 0 || raw.indexOf("user already exists") >= 0) msg = "Esiste già un account con questa email: accedi invece di registrarti.";
    else if (raw.indexOf("password") >= 0 && (raw.indexOf("6") >= 0 || raw.indexOf("short") >= 0)) msg = "La password è troppo corta: usa almeno 8 caratteri.";
    else if (raw.indexOf("rate limit") >= 0 || e.status === 429) msg = "Troppi tentativi ravvicinati: riprova tra qualche minuto.";
    else if (e.status === 422) msg = "Controlla email e password inserite.";
    var out = new Error(msg);
    out.status = e.status;
    out.network = e.network;
    return out;
  }
  function decodeJwtPayload(token) {
    try {
      var p = String(token || "").split(".")[1];
      if (!p) return null;
      p = p.replace(/-/g, "+").replace(/_/g, "/");
      while (p.length % 4) p += "=";
      return JSON.parse(atob(p));
    } catch (e) { return null; }
  }
  function sessionFrom(data, fallbackEmail) {
    if (!data || !data.access_token) return null;
    var u = data.user || {};
    var uid = u.id || "";
    var email = u.email || fallbackEmail || "";
    if (!uid) {
      var j = decodeJwtPayload(data.access_token);
      if (j) { uid = j.sub || ""; if (!email) email = j.email || ""; }
    }
    return {
      access_token: String(data.access_token),
      refresh_token: String(data.refresh_token || ""),
      expires_at: Number(data.expires_at) || (Math.floor(Date.now() / 1000) + (Number(data.expires_in) || 3600)),
      user: { id: String(uid), email: String(email) }
    };
  }
  function currentSession() { return overrideSession || state.session; }
  function currentUser() { var s = currentSession(); return s && s.user ? s.user : null; }
  function clearSessionLocal() {
    state.session = null;
    state.base = {};
    state.lastSyncAt = "";
    state.lastError = "";
    state.lastConflict = "";
    state.envelopeAt = "";
    vaultReady = null;
    persist();
    notify();
  }
  function validateEmail(email) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "")); }

  async function refreshSession() {
    if (overrideSession) return overrideSession;
    if (refreshInFlight) return refreshInFlight;
    refreshInFlight = (async function () {
      try {
        var s = state.session;
        if (!s || !s.refresh_token) { var e0 = new Error("Sessione scaduta: accedi di nuovo."); e0.status = 401; throw e0; }
        var data = await authRequest("/auth/v1/token?grant_type=refresh_token", "POST", { refresh_token: s.refresh_token });
        var next = sessionFrom(data, s.user && s.user.email);
        if (!next) throw new Error("Sessione non valida.");
        if (s.user && s.user.id) { next.user.id = s.user.id; if (!next.user.email && s.user.email) next.user.email = s.user.email; }
        state.session = next;
        persist();
        notify();
        return next;
      } catch (e) {
        if (e && (e.status === 400 || e.status === 401) && !overrideSession) clearSessionLocal();
        throw e;
      } finally { refreshInFlight = null; }
    })();
    return refreshInFlight;
  }
  async function ensureFreshSession() {
    if (overrideSession) return overrideSession;
    var s = state.session;
    if (!s || !s.access_token) throw new Error("Accedi o registrati per usare la sync cloud.");
    if (s.expires_at && Number(s.expires_at) <= Math.floor(Date.now() / 1000) + SESSION_MARGIN_SEC && s.refresh_token) {
      try { s = await refreshSession(); } catch (e) { throw friendlyAuthError(e); }
    }
    return s;
  }
  async function apiRequest(path, opts) {
    opts = opts || {};
    var c = requireConfig();
    var sess = await ensureFreshSession();
    var tried = false;
    while (true) {
      var headers = { apikey: c.key, Authorization: "Bearer " + sess.access_token, Accept: "application/json" };
      if (opts.body !== undefined) headers["Content-Type"] = "application/json";
      if (opts.prefer) headers.Prefer = opts.prefer;
      var init = { method: opts.method || "GET", headers: headers };
      if (opts.body !== undefined) init.body = JSON.stringify(opts.body);
      var res = await doFetch(c.url + path, init);
      var data = await readBody(res);
      if (res.status === 401 && !tried && !overrideSession && state.session && state.session.refresh_token) {
        tried = true;
        try { sess = await refreshSession(); } catch (e) { throw friendlyAuthError(e); }
        continue;
      }
      if (res.status === 401) {
        if (!overrideSession) clearSessionLocal();
        var ae = new Error("Sessione cloud scaduta: accedi di nuovo.");
        ae.status = 401;
        throw ae;
      }
      if (!res.ok) {
        var msg = responseMessage(data) || ("Errore cloud (" + res.status + ").");
        if (res.status === 403) msg = "Accesso negato dal database (RLS): " + msg;
        var err = new Error(msg);
        err.status = res.status;
        err.data = data;
        if (res.status === 409) err.code = "CONFLICT";
        throw err;
      }
      return data;
    }
  }
  async function logoutRemote(sess) {
    var c = validConfig();
    if (!c || !sess || !sess.access_token) return;
    try {
      await doFetch(c.url + "/auth/v1/logout", { method: "POST", headers: { apikey: c.key, Authorization: "Bearer " + sess.access_token } });
    } catch (e) {}
  }

  /* ---------- autenticazione account ---------- */
  async function signUp(email, password) {
    requireConfig();
    email = String(email || "").trim();
    password = String(password || "");
    if (!validateEmail(email)) throw new Error("Inserisci un indirizzo email valido.");
    if (password.length < 8) throw new Error("La password dell'account deve avere almeno 8 caratteri.");
    var redirect = appUrl();
    var signupPath = "/auth/v1/signup" + (redirect ? "?redirect_to=" + q(redirect) : "");
    var data;
    try { data = await authRequest(signupPath, "POST", { email: email, password: password }); }
    catch (e) { throw friendlyAuthError(e); }
    var sess = sessionFrom(data, email);
    if (!sess) {
      var u = data && (data.user || data);
      return { ok: true, signedIn: false, needsConfirmation: true, email: email, user: u && u.id ? { id: String(u.id), email: String(u.email || email) } : null };
    }
    setSession(sess);
    return { ok: true, signedIn: true, needsConfirmation: false, user: sess.user };
  }
  async function signIn(email, password) {
    requireConfig();
    email = String(email || "").trim();
    if (!validateEmail(email)) throw new Error("Inserisci un indirizzo email valido.");
    if (!password) throw new Error("Inserisci la password dell'account.");
    var data;
    try { data = await authRequest("/auth/v1/token?grant_type=password", "POST", { email: email, password: String(password) }); }
    catch (e) { throw friendlyAuthError(e); }
    var sess = sessionFrom(data, email);
    if (!sess || !sess.user.id) throw new Error("Accesso non riuscito.");
    setSession(sess);
    return snapshot();
  }
  function setSession(sess) {
    var prevId = state.session && state.session.user && state.session.user.id;
    if (prevId && prevId !== sess.user.id) {
      state.base = {};
      state.lastSyncAt = "";
      state.lastConflict = "";
      state.envelopeAt = "";
    }
    state.session = sess;
    state.lastError = "";
    vaultReady = null;
    persist();
    notify();
    if (ready && material) {
      var force = !!state.envelopeDirty || pendingEnvelope;
      if (state.autoSync || force) scheduleSync(force ? 80 : 120, force);
    }
  }
  async function signOut(opts) {
    opts = opts || {};
    loadState();
    var s = state.session;
    clearSyncTimer();
    pendingSync = false;
    state.session = null;
    state.base = {};
    state.lastSyncAt = "";
    state.lastError = "";
    state.lastConflict = "";
    state.envelopeAt = "";
    vaultReady = null;
    persist();
    notify();
    if (s && !opts.localOnly) await logoutRemote(s);
  }

  /* ---------- account unificato: registrazione/accesso con archivio cifrato ---------- */
  function securityInfo() {
    try {
      if (VF.security && typeof VF.security.info === "function") return VF.security.info();
    } catch (e) {}
    var on = !!(VF.security && typeof VF.security.isEnabled === "function" && VF.security.isEnabled());
    return { enabled: on, archive: on };
  }
  async function ensureStoreForEncryption() {
    if (!VF.store || typeof VF.store.boot !== "function" || typeof VF.store.get !== "function") return;
    if (VF.store.get()) return;
    await VF.store.boot();
  }
  function clearAuthHash() {
    try {
      if (typeof history !== "undefined" && history.replaceState) history.replaceState(null, "", location.pathname + location.search);
      else if (typeof location !== "undefined") location.hash = "";
    } catch (e) { try { if (typeof location !== "undefined") location.hash = ""; } catch (e2) {} }
  }
  async function activateLocalAccount(sess, dekRaw, passphrase, forceEnvelope) {
    overrideSession = null;
    if (forceEnvelope) {
      state.envelopeDirty = true;
      pendingEnvelope = true;
    }
    if (!material || !material.dekRaw || !sameBytes(material.dekRaw, dekRaw)) {
      setMaterial(dekRaw, passphrase);
    } else {
      material.pin = String(passphrase);
    }
    state.autoSync = true;
    setSession(sess);
    state.lastError = "";
    state.lastConflict = "";
    persist();
    markReady();
    var syncErr = null;
    if (storeAvailable()) {
      try { await syncNow(); }
      catch (e) { syncErr = e && e.message ? e.message : "Sync non riuscita."; }
    }
    return syncErr;
  }
  async function accountSignUp(params) {
    params = params || {};
    loadState();
    requireConfig();
    var email = String(params.email || "").trim();
    var password = String(params.password || "");
    var passphrase = String(params.passphrase || "");
    var autoLock = Number(params.autoLock) || 5;
    var minLen = VF.security && VF.security.MIN_LEN ? VF.security.MIN_LEN : 8;
    if (!validateEmail(email)) throw new Error("Inserisci un indirizzo email valido.");
    if (password.length < 8) throw new Error("La password dell'account deve avere almeno 8 caratteri.");
    var sec = securityInfo();
    if (sec.enabled && !sec.archive) throw new Error("Hai un PIN locale senza cifratura dell'archivio: aggiorna prima la protezione dal Profilo.");
    var needPass = !sec.archive;
    var checkedLocal = null;
    if (sec.archive) {
      if (passphrase.length < minLen) throw new Error("Inserisci la passphrase dell'archivio (minimo " + minLen + " caratteri).");
      checkedLocal = await VF.security.verifyPassphrase(passphrase);
      if (!checkedLocal.ok || !checkedLocal.dekRaw) throw new Error("La passphrase non corrisponde all'archivio locale di questo dispositivo.");
    } else if (passphrase.length < minLen) {
      throw new Error("Scegli una passphrase per cifrare l'archivio (minimo " + minLen + " caratteri).");
    }
    var res = await signUp(email, password);
    var recoveryKey = null;
    if (needPass) {
      var made;
      try {
        await ensureStoreForEncryption();
        made = await VF.security.enable(passphrase, passphrase, autoLock);
      } catch (e) {
        if (res && res.signedIn) { try { await signOut({ localOnly: true }); } catch (e2) {} }
        throw e;
      }
      recoveryKey = made && made.recoveryKey ? made.recoveryKey : null;
    } else {
      if (!checkedLocal || !checkedLocal.dekRaw) throw new Error("Passphrase dell'archivio non verificata.");
      if (!material || !material.dekRaw || !sameBytes(material.dekRaw, checkedLocal.dekRaw)) setMaterial(checkedLocal.dekRaw, passphrase);
    }
    var out = Object.assign({}, res, { recoveryKey: recoveryKey });
    if (res && res.signedIn) {
      state.autoSync = true;
      persist();
      markReady();
      if (storeAvailable()) {
        try { await syncNow(); }
        catch (e) { out.syncError = e && e.message ? e.message : "Sync non riuscita."; }
      }
    }
    return out;
  }
  async function accountLogin(params) {
    params = params || {};
    loadState();
    requireConfig();
    var email = String(params.email || "").trim();
    var password = String(params.password || "");
    var passphrase = String(params.passphrase || "");
    var autoLock = Number(params.autoLock) || 5;
    var replaceLocal = !!params.replaceLocal;
    var minLen = VF.security && VF.security.MIN_LEN ? VF.security.MIN_LEN : 8;
    if (!validateEmail(email)) throw new Error("Inserisci un indirizzo email valido.");
    if (!password) throw new Error("Inserisci la password dell'account.");
    if (passphrase.length < minLen) throw new Error("Inserisci la passphrase dell'archivio (minimo " + minLen + " caratteri).");
    var data;
    try { data = await authRequest("/auth/v1/token?grant_type=password", "POST", { email: email, password: password }); }
    catch (e) { throw friendlyAuthError(e); }
    var sess = sessionFrom(data, email);
    if (!sess || !sess.user.id) throw new Error("Accesso non riuscito.");
    var uid = sess.user.id;
    overrideSession = sess;
    try {
      var vault = await fetchVault(uid);
      var sec = securityInfo();
      if (vault && vault.envelope) {
        validateEnvelope(vault.envelope);
        var dekRaw = null, unwrapErr = null;
        try { dekRaw = await unwrapEnvelope(vault.envelope, passphrase); }
        catch (e) { unwrapErr = e; }
        var localCheck = null;
        if (sec.archive && VF.security && typeof VF.security.verifyPassphrase === "function") {
          localCheck = await VF.security.verifyPassphrase(passphrase);
        }
        var sameLocal = false;
        var forceEnvelope = false;
        if (dekRaw) {
          if (localCheck && localCheck.ok && localCheck.dekRaw && sameBytes(localCheck.dekRaw, dekRaw)) sameLocal = true;
        } else {
          /* L'archivio locale potrebbe essere stato riprotetto con una nuova passphrase
             mentre l'envelope cloud usa ancora quella precedente: stessa DEK => riavvolgi. */
          if (localCheck && localCheck.ok && localCheck.dekRaw && localCheck.dekRaw.length === 32) {
            var localKid = await keyIdFor(localCheck.dekRaw);
            if (vault.envelope.keyId && vault.envelope.keyId === localKid) {
              dekRaw = localCheck.dekRaw;
              sameLocal = true;
              forceEnvelope = true;
            }
          }
          if (!sameLocal) throw unwrapErr || new Error("Passphrase dell'archivio errata.");
        }
        if (sameLocal) {
          var sameErr = await activateLocalAccount(sess, dekRaw, passphrase, forceEnvelope);
          var sameOut = { ok: true, signedIn: true, restored: false, uploaded: false, rewrapped: forceEnvelope, user: sess.user };
          if (sameErr) sameOut.syncError = sameErr;
          return sameOut;
        }
        if (sec.enabled && !sec.archive) throw new Error("Hai un PIN locale senza cifratura dell'archivio: aggiorna prima la protezione dal Profilo.");
        var hasLocal = !!sec.archive || hasPlainLocalData();
        if (hasLocal && !replaceLocal) throw localDataError();
        return await restoreFromCloud(sess, uid, vault, dekRaw, passphrase, autoLock, { replaceLocal: true });
      }
      if (sec.enabled && !sec.archive) throw new Error("Hai un PIN locale senza cifratura dell'archivio: aggiorna prima la protezione dal Profilo.");
      if (sec.archive) {
        var loc = await VF.security.verifyPassphrase(passphrase);
        if (!loc.ok || !loc.dekRaw) throw new Error("La passphrase non corrisponde all'archivio locale di questo dispositivo.");
        overrideSession = null;
        if (!material || !material.dekRaw || !sameBytes(material.dekRaw, loc.dekRaw)) setMaterial(loc.dekRaw, passphrase);
        state.autoSync = true;
        state.base = {};
        state.lastSyncAt = "";
        state.lastConflict = "";
        state.lastError = "";
        state.envelopeDirty = false;
        pendingEnvelope = false;
        state.envelopeAt = "";
        vaultReady = null;
        setSession(sess);
        markReady();
        var upErr = null;
        if (storeAvailable()) {
          try { await syncNow(); }
          catch (e) { upErr = e && e.message ? e.message : "Sync non riuscita."; }
        }
        var upOut = { ok: true, signedIn: true, restored: false, uploaded: true, user: sess.user };
        if (upErr) upOut.syncError = upErr;
        return upOut;
      }
      if (hasPlainLocalData()) {
        await ensureStoreForEncryption();
        var madeUp = await VF.security.enable(passphrase, passphrase, autoLock);
        overrideSession = null;
        state.autoSync = true;
        state.base = {};
        state.lastSyncAt = "";
        state.lastConflict = "";
        state.lastError = "";
        state.envelopeDirty = false;
        pendingEnvelope = false;
        state.envelopeAt = "";
        vaultReady = null;
        setSession(sess);
        markReady();
        var upPlainErr = null;
        if (storeAvailable()) {
          try { await syncNow(); }
          catch (e) { upPlainErr = e && e.message ? e.message : "Sync non riuscita."; }
        }
        var plainOut = { ok: true, signedIn: true, restored: false, uploaded: true, recoveryKey: madeUp && madeUp.recoveryKey ? madeUp.recoveryKey : null, user: sess.user };
        if (upPlainErr) plainOut.syncError = upPlainErr;
        return plainOut;
      }
      throw new Error("Nessun archivio nel tuo account. Se hai creato l'account su un altro dispositivo, accedi prima lì e sincronizza i dati; poi riprova su questo dispositivo.");
    } catch (e) {
      overrideSession = null;
      throw e;
    }
  }
  function consumeAuthRedirect() {
    try {
      loadState();
      if (typeof location === "undefined" || !location.hash) return null;
      var raw = String(location.hash || "").replace(/^#/, "");
      if (!raw) return null;
      var params = {};
      raw.split("&").forEach(function (part) {
        var i = part.indexOf("=");
        if (i < 0) return;
        var k = decodeURIComponent(part.slice(0, i).replace(/\+/g, " "));
        var v = decodeURIComponent(part.slice(i + 1).replace(/\+/g, " "));
        params[k] = v;
      });
      var at = params.access_token;
      if (!at) {
        var errText = params.error_description || params.error || "";
        if (errText) { clearAuthHash(); return { ok: false, error: String(errText) }; }
        return null;
      }
      var payload = decodeJwtPayload(at) || {};
      if (!payload.sub) return null;
      var sess = {
        access_token: String(at),
        refresh_token: String(params.refresh_token || ""),
        expires_at: Math.floor(Date.now() / 1000) + (Number(params.expires_in) || 3600),
        user: { id: String(payload.sub), email: String(payload.email || "") }
      };
      state.session = sess;
      state.base = {};
      state.lastSyncAt = "";
      state.lastError = "";
      state.lastConflict = "";
      state.envelopeAt = "";
      vaultReady = null;
      persist();
      notify();
      clearAuthHash();
      if (ready && material && storeAvailable() && state.autoSync) scheduleSync(150);
      var snap = snapshot();
      snap.ok = true;
      return snap;
    } catch (e) { return null; }
  }

  /* ---------- envelope remoto (vf_vaults) ---------- */
  async function fetchVault(uid) {
    var rows = await apiRequest("/rest/v1/vf_vaults?user_id=eq." + q(uid) + "&select=envelope,updated_at", { method: "GET" });
    return rows && rows.length ? rows[0] : null;
  }
  async function upsertVault(uid, envelope) {
    var rows = await apiRequest("/rest/v1/vf_vaults?on_conflict=user_id", {
      method: "POST",
      prefer: "resolution=merge-duplicates,return=representation",
      body: { user_id: uid, envelope: envelope }
    });
    return Array.isArray(rows) ? rows[0] : rows;
  }
  async function envelopeMatchesPassphrase(env, mat) {
    try {
      var dek = await unwrapEnvelope(env, mat.pin);
      return !!dek && dek.length === mat.dekRaw.length && sameBytes(dek, mat.dekRaw);
    } catch (e) { return false; }
  }
  function keepRemoteEnvelope(cacheKey, remoteAt) {
    state.envelopeDirty = false;
    pendingEnvelope = false;
    vaultReady = cacheKey;
    if (remoteAt) state.envelopeAt = remoteAt;
    state.lastConflict = "Envelope cloud aggiornato su un altro dispositivo: la copia cloud mantiene la passphrase più recente.";
    persist();
  }
  async function ensureVault(uid, mat) {
    var cacheKey = uid + ":" + mat.keyId;
    var dirty = !!state.envelopeDirty || !!pendingEnvelope;
    if (!dirty && vaultReady === cacheKey) return;
    var existing = await fetchVault(uid);
    if (existing && existing.envelope) {
      var env = existing.envelope;
      if (!env || typeof env !== "object" || typeof env.keyId !== "string" || env.keyId !== mat.keyId) throw vaultMismatchError();
      validateEnvelope(env);
      var remoteAt = existing.updated_at || "";
      if (!dirty) {
        vaultReady = cacheKey;
        pendingEnvelope = false;
        if (remoteAt) state.envelopeAt = remoteAt;
        persist();
        return;
      }
      var baseAt = state.envelopeAt || "";
      var changedElsewhere = !baseAt || !remoteAt || baseAt !== remoteAt;
      if (changedElsewhere) {
        /* Se l'envelope remoto è già stato riavvolto con la nostra passphrase
           (es. retry dopo un crash) lo adottiamo; se usa una passphrase diversa
           non sovrascriviamo la copia cloud più recente di un altro dispositivo. */
        if (await envelopeMatchesPassphrase(env, mat)) {
          state.envelopeDirty = false;
          pendingEnvelope = false;
          vaultReady = cacheKey;
          if (remoteAt) state.envelopeAt = remoteAt;
          persist();
          return;
        }
        keepRemoteEnvelope(cacheKey, remoteAt);
        return;
      }
      var fresh = await buildEnvelope(mat.dekRaw, mat.pin);
      var up = await upsertVault(uid, fresh);
      state.envelopeDirty = false;
      pendingEnvelope = false;
      vaultReady = cacheKey;
      state.envelopeAt = (up && up.updated_at) || remoteAt || new Date().toISOString();
      persist();
      return;
    }
    var made = await buildEnvelope(mat.dekRaw, mat.pin);
    var createdRow = null;
    try { createdRow = await upsertVault(uid, made); }
    catch (e) {
      if (e && (e.status === 409 || e.code === "CONFLICT")) {
        var again = await fetchVault(uid);
        if (!again || !again.envelope || again.envelope.keyId !== mat.keyId) throw vaultMismatchError();
        validateEnvelope(again.envelope);
        var againAt = again.updated_at || "";
        if (!(await envelopeMatchesPassphrase(again.envelope, mat))) {
          keepRemoteEnvelope(cacheKey, againAt);
          return;
        }
        state.envelopeAt = againAt || state.envelopeAt;
      } else throw e;
    }
    if (createdRow && createdRow.updated_at) state.envelopeAt = createdRow.updated_at;
    state.envelopeDirty = false;
    pendingEnvelope = false;
    vaultReady = cacheKey;
    persist();
  }

  /* ---------- elementi cifrati (vf_vault_items) ---------- */
  async function fetchRemoteMeta(uid) {
    var rows = await apiRequest(
      "/rest/v1/vf_vault_items?user_id=eq." + q(uid) + "&select=kind,item_id,rev,size,updated_at&order=kind.asc,item_id.asc",
      { method: "GET" }
    );
    var map = {};
    (rows || []).forEach(function (r) {
      if (!r || !r.kind || !r.item_id) return;
      map[keyOf(r.kind, r.item_id)] = {
        kind: r.kind, itemId: r.item_id, rev: Number(r.rev) || 1,
        size: Number(r.size) || 0, updatedAt: r.updated_at || ""
      };
    });
    return map;
  }
  async function fetchItemRow(uid, kind, itemId) {
    var rows = await apiRequest(
      "/rest/v1/vf_vault_items?user_id=eq." + q(uid) + "&kind=eq." + q(kind) + "&item_id=eq." + q(itemId) +
      "&select=kind,item_id,rev,iv,ciphertext,size,updated_at",
      { method: "GET" }
    );
    return rows && rows.length ? rows[0] : null;
  }
  async function pushItem(uid, kind, itemId, env, baseRev) {
    var row = null;
    if (baseRev != null && baseRev !== "") {
      var patch = await apiRequest(
        "/rest/v1/vf_vault_items?user_id=eq." + q(uid) + "&kind=eq." + q(kind) + "&item_id=eq." + q(itemId) + "&rev=eq." + q(baseRev),
        {
          method: "PATCH",
          prefer: "return=representation",
          body: { iv: env.iv, ciphertext: env.ct, size: b64Size(env.ct) }
        }
      );
      row = Array.isArray(patch) ? patch[0] : patch;
      if (!row) throw conflictError();
    } else {
      try {
        var post = await apiRequest("/rest/v1/vf_vault_items", {
          method: "POST",
          prefer: "return=representation",
          body: { user_id: uid, kind: kind, item_id: itemId, iv: env.iv, ciphertext: env.ct, size: b64Size(env.ct) }
        });
        row = Array.isArray(post) ? post[0] : post;
      } catch (e) {
        if (e && e.status === 409) throw conflictError();
        throw e;
      }
      if (!row) throw new Error("Risposta cloud non valida.");
    }
    return { rev: Number(row.rev) || (baseRev ? Number(baseRev) + 1 : 1), updatedAt: row.updated_at || "" };
  }
  async function deleteItem(uid, kind, itemId, baseRev) {
    var url = "/rest/v1/vf_vault_items?user_id=eq." + q(uid) + "&kind=eq." + q(kind) + "&item_id=eq." + q(itemId);
    if (baseRev != null && baseRev !== "") url += "&rev=eq." + q(baseRev);
    var rows = await apiRequest(url, { method: "DELETE", prefer: "return=representation" });
    if (baseRev != null && baseRev !== "" && (!rows || !rows.length)) throw conflictError();
  }
  function setBase(key, rev, sig) {
    state.base[key] = { rev: Number(rev) || 1, sig: String(sig || "") };
    persist();
  }
  function delBase(key) {
    if (state.base && Object.prototype.hasOwnProperty.call(state.base, key)) {
      delete state.base[key];
      persist();
    }
  }
  async function decryptRow(kind, itemId, row, key) {
    if (!row || typeof row.iv !== "string" || typeof row.ciphertext !== "string") throw new Error("Dato cloud non valido.");
    try {
      return await VF.crypto.decryptJson(key, { iv: row.iv, ct: row.ciphertext }, aadFor(kind, itemId));
    } catch (e) {
      throw new Error("Impossibile decifrare i dati cloud. Verifica di usare lo stesso archivio e la stessa passphrase.");
    }
  }

  /* ---------- archivio e Garage ---------- */
  async function pushStructured(uid, kind, itemId, local, snapshot, mat, baseRev) {
    var payload;
    if (kind === "archive") {
      payload = { v: 1, savedAt: local.savedAt || new Date().toISOString(), data: snapshot.data || {} };
    } else {
      if (!snapshot.garage) throw new Error("Dati Garage locali non disponibili.");
      payload = { v: 1, savedAt: local.savedAt || new Date().toISOString(), garage: snapshot.garage };
    }
    var env = await VF.crypto.encryptJson(mat.contentKey, payload, aadFor(kind, itemId));
    return pushItem(uid, kind, itemId, env, baseRev);
  }
  async function pullStructured(uid, kind, itemId, mat) {
    var row = await fetchItemRow(uid, kind, itemId);
    if (!row) return null;
    var payload = await decryptRow(kind, itemId, row, mat.contentKey);
    if (!payload || payload.v !== 1) throw new Error("Dati cloud non validi.");
    if (kind === "archive") {
      if (!payload.data || typeof payload.data !== "object") throw new Error("Archivio cloud non valido.");
      return { row: row, data: payload.data, savedAt: payload.savedAt || "", sig: await sha256Hex(stableStringify(payload.data)) };
    }
    if (!payload.garage || typeof payload.garage !== "object") throw new Error("Garage cloud non valido.");
    return { row: row, garage: payload.garage, savedAt: payload.savedAt || "", sig: await sha256Hex(stableStringify(payload.garage)) };
  }
  async function reconcileStructured(uid, gen, remoteMeta, snapshot, mat) {
    var base = state.base;
    var aSig = await sha256Hex(stableStringify(snapshot.data || {}));
    var gSig = snapshot.garage ? await sha256Hex(stableStringify(snapshot.garage)) : "";
    var local = {};
    local["archive:main"] = { kind: "archive", itemId: "main", sig: aSig, savedAt: snapshot.savedAt || "" };
    if (snapshot.garage) local["garage:main"] = { kind: "garage", itemId: "main", sig: gSig, savedAt: snapshot.savedAt || "" };
    var keySet = {};
    Object.keys(local).forEach(function (k) { keySet[k] = 1; });
    Object.keys(remoteMeta).forEach(function (k) { var kd = remoteMeta[k].kind; if (kd === "archive" || kd === "garage") keySet[k] = 1; });
    Object.keys(base).forEach(function (k) { if (k.indexOf("archive:") === 0 || k.indexOf("garage:") === 0) keySet[k] = 1; });
    var keys = Object.keys(keySet);
    var pulled = { archive: null, garage: null };
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      var kind = key.indexOf("archive:") === 0 ? "archive" : "garage";
      var itemId = key.slice(kind.length + 1);
      var l = local[key] || null, r = remoteMeta[key] || null, b = base[key] || null;
      checkMaterial(gen);
      if (l && r) {
        var remoteChanged = !b || Number(b.rev) !== Number(r.rev);
        var localChanged = !b || b.sig !== l.sig;
        if (!remoteChanged) {
          if (localChanged) {
            var up = await pushStructured(uid, kind, itemId, l, snapshot, mat, b.rev);
            setBase(key, up.rev, l.sig);
          } else if (Number(b.rev) !== Number(r.rev)) setBase(key, r.rev, l.sig);
        } else if (!localChanged) {
          var pr = await pullStructured(uid, kind, itemId, mat);
          if (!pr) throw conflictError();
          pulled[kind] = { rev: Number(pr.row.rev), data: pr.data, garage: pr.garage };
          setBase(key, pr.row.rev, pr.sig);
        } else {
          var remotePull = await pullStructured(uid, kind, itemId, mat);
          if (!remotePull) throw conflictError();
          var localTs = Date.parse(l.savedAt || "") || 0;
          var remoteTs = Date.parse(remotePull.savedAt || "") || Date.parse(remotePull.row.updated_at || r.updatedAt || "") || 0;
          if (localTs > remoteTs) {
            var up2 = await pushStructured(uid, kind, itemId, l, snapshot, mat, r.rev);
            setBase(key, up2.rev, l.sig);
            recordConflict(kind, "locale");
          } else {
            pulled[kind] = { rev: Number(remotePull.row.rev), data: remotePull.data, garage: remotePull.garage };
            setBase(key, remotePull.row.rev, remotePull.sig);
            recordConflict(kind, "cloud");
          }
        }
      } else if (l && !r) {
        var up3 = await pushStructured(uid, kind, itemId, l, snapshot, mat, null);
        setBase(key, up3.rev, l.sig);
      } else if (!l && r) {
        var pr2 = await pullStructured(uid, kind, itemId, mat);
        if (!pr2) throw conflictError();
        pulled[kind] = { rev: Number(pr2.row.rev), data: pr2.data, garage: pr2.garage };
        setBase(key, pr2.row.rev, pr2.sig);
      } else if (b) delBase(key);
    }
    if (pulled.archive || pulled.garage) {
      checkMaterial(gen);
      var currentSnap = VF.store.cloudSnapshot();
      var finalData = pulled.archive ? pulled.archive.data : currentSnap.data;
      var finalGarage = pulled.garage ? pulled.garage.garage : (currentSnap.garage || null);
      if (pulled.garage && (!finalGarage || typeof finalGarage !== "object")) throw new Error("Dati Garage cloud non validi.");
      applyingRemote = true;
      try { await VF.store.applyPayload({ db: finalData, garage: finalGarage }); }
      finally { applyingRemote = false; }
      var post = VF.store.cloudSnapshot();
      if (pulled.archive) setBase("archive:main", pulled.archive.rev, await sha256Hex(stableStringify(post.data || {})));
      if (pulled.garage) setBase("garage:main", pulled.garage.rev, post.garage ? await sha256Hex(stableStringify(post.garage)) : "");
      try { if (VF.views && VF.views.reloadGarage) VF.views.reloadGarage(); } catch (e) {}
      try { if (VF.views && VF.views.render) VF.views.render(); } catch (e) {}
    }
  }

  /* ---------- allegati ---------- */
  async function pushAttachment(uid, itemId, local, mat, baseRev) {
    if (!VF.attachments || typeof VF.attachments.exportPlain !== "function") throw new Error("Archivio allegati non disponibile.");
    var plain = await VF.attachments.exportPlain(itemId);
    if (!plain) throw new Error("Allegato locale non trovato: " + (local && local.meta && local.meta.fileName ? local.meta.fileName : itemId) + ".");
    var payload = {
      v: 1, id: itemId, fileName: plain.fileName, fileType: plain.fileType,
      size: plain.size, createdAt: plain.createdAt, bytes: VF.crypto.b64(plain.bytes)
    };
    var env = await VF.crypto.encryptJson(mat.contentKey, payload, aadFor("attachment", itemId));
    return pushItem(uid, "attachment", itemId, env, baseRev);
  }
  async function downloadAttachment(uid, itemId, mat) {
    var row = await fetchItemRow(uid, "attachment", itemId);
    if (!row) return null;
    var payload = await decryptRow("attachment", itemId, row, mat.contentKey);
    if (!payload || payload.v !== 1 || typeof payload.bytes !== "string") throw new Error("Allegato cloud non valido.");
    if (!VF.attachments || typeof VF.attachments.importPlain !== "function") throw new Error("Archivio allegati non disponibile su questo dispositivo.");
    var bytes = VF.crypto.unb64(payload.bytes);
    var meta = await VF.attachments.importPlain({
      id: itemId, fileName: payload.fileName || "allegato", fileType: payload.fileType || "application/octet-stream",
      size: Number(payload.size) || bytes.length, createdAt: payload.createdAt || "", bytes: bytes
    });
    return { rev: Number(row.rev), sig: attSig(meta) };
  }
  async function reconcileAttachments(uid, gen, remoteMeta, attMetas, mat) {
    var base = state.base;
    var local = {};
    (attMetas || []).forEach(function (m) {
      if (m && m.id) local[keyOf("attachment", m.id)] = { kind: "attachment", itemId: m.id, sig: attSig(m), meta: m };
    });
    var keySet = {};
    Object.keys(local).forEach(function (k) { keySet[k] = 1; });
    Object.keys(remoteMeta).forEach(function (k) { if (remoteMeta[k].kind === "attachment") keySet[k] = 1; });
    Object.keys(base).forEach(function (k) { if (k.indexOf("attachment:") === 0) keySet[k] = 1; });
    var keys = Object.keys(keySet);
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      var itemId = key.slice("attachment:".length);
      var l = local[key] || null, r = remoteMeta[key] || null, b = base[key] || null;
      checkMaterial(gen);
      if (l && r) {
        var remoteChanged = !b || Number(b.rev) !== Number(r.rev);
        var localChanged = !b || b.sig !== l.sig;
        if (!remoteChanged) {
          if (localChanged) {
            var up = await pushAttachment(uid, itemId, l, mat, b.rev);
            setBase(key, up.rev, l.sig);
          } else if (Number(b.rev) !== Number(r.rev)) setBase(key, r.rev, l.sig);
        } else if (!localChanged) {
          var dl = await downloadAttachment(uid, itemId, mat);
          if (!dl) throw conflictError();
          setBase(key, dl.rev, dl.sig);
        } else {
          var dl2 = await downloadAttachment(uid, itemId, mat);
          if (!dl2) throw conflictError();
          setBase(key, dl2.rev, dl2.sig);
          recordConflict("attachment", "cloud");
        }
      } else if (l && !r) {
        if (!b) {
          var up2 = await pushAttachment(uid, itemId, l, mat, null);
          setBase(key, up2.rev, l.sig);
        } else if (b.sig === l.sig) {
          if (VF.attachments && VF.attachments.removeRecord) await VF.attachments.removeRecord(itemId);
          delBase(key);
        } else {
          var up3 = await pushAttachment(uid, itemId, l, mat, null);
          setBase(key, up3.rev, l.sig);
        }
      } else if (!l && r) {
        if (!b) {
          var dl3 = await downloadAttachment(uid, itemId, mat);
          if (!dl3) throw conflictError();
          setBase(key, dl3.rev, dl3.sig);
        } else if (Number(b.rev) === Number(r.rev)) {
          await deleteItem(uid, "attachment", itemId, b.rev);
          delBase(key);
        } else {
          var dl4 = await downloadAttachment(uid, itemId, mat);
          if (!dl4) throw conflictError();
          setBase(key, dl4.rev, dl4.sig);
        }
      } else if (b) delBase(key);
    }
  }

  /* ---------- ciclo di sincronizzazione ---------- */
  async function runSyncPass() {
    requireConfig();
    var sess = await ensureFreshSession();
    if (!sess.user || !sess.user.id) throw new Error("Sessione cloud non valida: accedi di nuovo.");
    var uid = sess.user.id;
    var mat = await ensureMaterialReady();
    var gen = materialGen;
    if (VF.store && typeof VF.store.get === "function" && !VF.store.get()) throw new Error("Archivio locale non ancora pronto: riprova tra un istante.");
    await ensureVault(uid, mat);
    checkMaterial(gen);
    var remoteMeta = await fetchRemoteMeta(uid);
    checkMaterial(gen);
    var snapshot = VF.store.cloudSnapshot();
    var attMetas = [];
    if (VF.attachments && typeof VF.attachments.listMeta === "function") {
      try { attMetas = await VF.attachments.listMeta(); } catch (e) { attMetas = []; }
    }
    checkMaterial(gen);
    await reconcileAttachments(uid, gen, remoteMeta, attMetas, mat);
    checkMaterial(gen);
    await reconcileStructured(uid, gen, remoteMeta, snapshot, mat);
  }
  async function runWithConflictRetry() {
    var last = null;
    for (var i = 0; i < 3; i++) {
      try { return await runSyncPass(); }
      catch (e) {
        if (e && e.code === "CONFLICT") {
          last = e;
          await new Promise(function (r) { setTimeout(r, 70 * (i + 1)); });
          continue;
        }
        throw e;
      }
    }
    throw last || conflictError();
  }
  function scheduleSync(delay, force) {
    loadState();
    if (!ready || !material) return;
    if (!state.session) return;
    if (!storeAvailable()) return;
    if (!state.autoSync && !force) return;
    clearSyncTimer();
    syncTimer = setTimeout(function () {
      syncTimer = null;
      if (!ready || !material || !state.session) return;
      if (!storeAvailable()) return;
      if (!state.autoSync && !force) return;
      syncNow({}).catch(function () {});
    }, Math.max(0, delay == null ? SYNC_DEBOUNCE : delay));
  }
  function syncNow(opts) {
    loadState();
    opts = opts || {};
    if (!validConfig()) {
      try { requireConfig(); } catch (e) { return Promise.reject(e); }
    }
    if (!state.session) return Promise.reject(new Error("Accedi o registrati per attivare la sync cloud."));
    if (!material) return Promise.reject(new Error("Sblocca l'archivio con la passphrase per usare la sync cloud cifrata."));
    if (!storeAvailable()) return Promise.reject(new Error("Archivio locale non ancora pronto: riprova tra un istante."));
    if (activeSync) {
      pendingSync = true;
      pendingOpts = Object.assign({}, pendingOpts || {}, opts);
      return activeSync;
    }
    var runOpts = Object.assign({}, opts);
    syncingFlag = true;
    state.lastConflict = "";
    notify();
    activeSync = (async function () {
      var result = null;
      try {
        do {
          pendingSync = false;
          pendingOpts = null;
          result = await runWithConflictRetry();
          runOpts = pendingOpts ? Object.assign({}, pendingOpts) : {};
        } while (pendingSync && state.session && material);
        state.lastSyncAt = new Date().toISOString();
        state.lastError = "";
        persist();
        return { ok: true, lastSyncAt: state.lastSyncAt };
      } catch (e) {
        var err = e;
        if (err && err.code === "CONFLICT") err = new Error("I dati sono cambiati su un altro dispositivo durante la sincronizzazione. Riprova.");
        if (!err || err.code !== "LOCKED") {
          state.lastError = err && err.message ? err.message : "Sync non riuscita.";
          persist();
        }
        throw err;
      } finally {
        activeSync = null;
        syncingFlag = false;
        notify();
        if (pendingSync && state.session && material) { pendingSync = false; scheduleSync(0); }
      }
    })();
    return activeSync;
  }
  function onLocalSave() {
    if (applyingRemote) return;
    if (!state.session || !material || !state.autoSync) return;
    scheduleSync(SYNC_DEBOUNCE);
  }

  /* ---------- ripristino archivio cloud (dispositivo pulito o sostituzione confermata) ---------- */
  async function restoreFromCloud(sess, uid, vault, dekRaw, passphrase, autoLock, opts) {
    opts = opts || {};
    if (!vault || !vault.envelope) throw new Error("Nessun archivio cloud trovato per questo account. Attiva prima la sync dal dispositivo principale.");
    if (!VF.security || typeof VF.security.setupRecoveredVault !== "function") throw new Error("Modulo di sicurezza non disponibile.");
    overrideSession = sess;
    var created = false;
    try {
      var tempKey = await deriveContentKey(dekRaw);
      var remoteMeta = await fetchRemoteMeta(uid);
      var keys = Object.keys(remoteMeta);
      var archiveData = null, garageData = null, attItems = [], revs = {};
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i], m = remoteMeta[k];
        var row = await fetchItemRow(uid, m.kind, m.itemId);
        if (!row) continue;
        revs[k] = Number(row.rev) || m.rev;
        var payload = await decryptRow(m.kind, m.itemId, row, tempKey);
        if (m.kind === "archive") {
          if (!payload || payload.v !== 1 || !payload.data || typeof payload.data !== "object") throw new Error("Archivio cloud non valido.");
          archiveData = payload.data;
        } else if (m.kind === "garage") {
          if (payload && payload.garage && typeof payload.garage === "object") garageData = payload.garage;
        } else if (m.kind === "attachment") {
          if (!payload || payload.v !== 1 || typeof payload.bytes !== "string") throw new Error("Allegato cloud non valido.");
          var bytes = VF.crypto.unb64(payload.bytes);
          attItems.push({
            id: m.itemId, fileName: payload.fileName || "allegato", fileType: payload.fileType || "application/octet-stream",
            size: Number(payload.size) || bytes.length, createdAt: payload.createdAt || "", bytes: bytes
          });
        }
      }
      if (!archiveData) throw new Error("Nessun archivio trovato nel cloud per questo account.");
      var made;
      try {
        made = await VF.security.setupRecoveredVault(dekRaw, passphrase, autoLock, { replace: !!opts.replaceLocal });
        created = true;
        if (VF.attachments && typeof VF.attachments.clearAll === "function") {
          try { await VF.attachments.clearAll(); } catch (e0) {}
        }
        for (var a = 0; a < attItems.length; a++) await VF.attachments.importPlain(attItems[a]);
        if (!garageData) {
          VF.garageCache = null;
          try { localStorage.removeItem((VF.store && VF.store.GARAGE_KEY) || "garageManagerPro.v1"); } catch (e1) {}
        }
        await VF.store.applyPayload({ db: archiveData, garage: garageData });
      } catch (e) {
        if (created) {
          try { if (VF.attachments && VF.attachments.clearAll) await VF.attachments.clearAll(); } catch (e2) {}
          try { if (VF.store && VF.store.forget) VF.store.forget(); } catch (e2) {}
          try { VF.security.reset(); } catch (e2) {}
          try { localStorage.removeItem((VF.store && VF.store.LS_KEY) || "vitaFacile.v1"); } catch (e2) {}
          try { localStorage.removeItem((VF.store && VF.store.LS_ENC) || "vitaFacile.archive.v1"); } catch (e2) {}
          try { localStorage.removeItem("vitaFacile.security.v1"); } catch (e2) {}
          try { localStorage.removeItem((VF.store && VF.store.GARAGE_KEY) || "garageManagerPro.v1"); } catch (e2) {}
        }
        throw e;
      }
      var postSnap = VF.store.cloudSnapshot();
      var sigA = await sha256Hex(stableStringify(postSnap.data || {}));
      var sigG = postSnap.garage ? await sha256Hex(stableStringify(postSnap.garage)) : "";
      var attMetas = [];
      if (VF.attachments && typeof VF.attachments.listMeta === "function") attMetas = await VF.attachments.listMeta();
      var attMap = {};
      (attMetas || []).forEach(function (x) { if (x && x.id) attMap[keyOf("attachment", x.id)] = x; });
      var newBase = {};
      keys.forEach(function (key) {
        var mm = remoteMeta[key];
        var rev = revs[key] || mm.rev;
        if (mm.kind === "archive") newBase[key] = { rev: rev, sig: sigA };
        else if (mm.kind === "garage") newBase[key] = { rev: rev, sig: sigG };
        else if (mm.kind === "attachment" && attMap[key]) newBase[key] = { rev: rev, sig: attSig(attMap[key]) };
      });
      overrideSession = null;
      state.session = sess;
      state.base = newBase;
      state.lastSyncAt = new Date().toISOString();
      state.lastError = "";
      state.lastConflict = "";
      state.envelopeDirty = false;
      pendingEnvelope = false;
      state.envelopeAt = vault.updated_at || "";
      vaultReady = uid + ":" + (await keyIdFor(dekRaw));
      state.autoSync = true;
      persist();
      try { if (VF.views && VF.views.reloadGarage) VF.views.reloadGarage(); } catch (e) {}
      try { if (VF.views && VF.views.render) VF.views.render(); } catch (e) {}
      notify();
      if (state.autoSync && material) scheduleSync(200);
      return { ok: true, signedIn: true, restored: true, uploaded: false, recoveryKey: made && made.recoveryKey ? made.recoveryKey : null, user: sess.user };
    } catch (e) {
      overrideSession = null;
      throw e;
    }
  }
  async function restoreVault(params) {
    params = params || {};
    loadState();
    requireConfig();
    var email = String(params.email || "").trim();
    var password = String(params.password || "");
    var passphrase = String(params.passphrase || "");
    var autoLock = Number(params.autoLock) || 5;
    if (!validateEmail(email)) throw new Error("Inserisci un indirizzo email valido.");
    if (!password) throw new Error("Inserisci la password dell'account.");
    var minLen = VF.security && VF.security.MIN_LEN ? VF.security.MIN_LEN : 8;
    if (passphrase.length < minLen) throw new Error("Inserisci la passphrase dell'archivio (minimo " + minLen + " caratteri).");
    if (VF.security && typeof VF.security.isEnabled === "function" && VF.security.isEnabled()) {
      throw new Error("Su questo dispositivo è già attivo un archivio locale. Per recuperare dal cloud usa un dispositivo pulito o svuota prima i dati locali.");
    }
    var data;
    try { data = await authRequest("/auth/v1/token?grant_type=password", "POST", { email: email, password: password }); }
    catch (e) { throw friendlyAuthError(e); }
    var sess = sessionFrom(data, email);
    if (!sess || !sess.user.id) throw new Error("Accesso non riuscito.");
    var uid = sess.user.id;
    overrideSession = sess;
    try {
      var vault = await fetchVault(uid);
      if (!vault || !vault.envelope) throw new Error("Nessun archivio cloud trovato per questo account. Attiva prima la sync dal dispositivo principale.");
      var dekRaw = await unwrapEnvelope(vault.envelope, passphrase);
      return await restoreFromCloud(sess, uid, vault, dekRaw, passphrase, autoLock, { replaceLocal: false });
    } catch (e) {
      overrideSession = null;
      throw e;
    }
  }

  /* ---------- hook di sicurezza e reset ---------- */
  function onArchiveDisabled() {
    var s = state.session;
    clearSyncTimer();
    pendingSync = false;
    state.session = null;
    state.base = {};
    state.lastSyncAt = "";
    state.lastError = "";
    state.lastConflict = "";
    state.envelopeDirty = false;
    state.envelopeAt = "";
    vaultReady = null;
    pendingEnvelope = false;
    persist();
    notify();
    if (s) logoutRemote(s).catch(function () {});
  }
  function resetLocal() {
    materialGen++;
    wipeMaterial();
    materialPromise = null;
    clearSyncTimer();
    syncingFlag = false;
    pendingSync = false;
    pendingOpts = null;
    pendingEnvelope = false;
    vaultReady = null;
    ready = false;
    state = defaultState();
    overrideSession = null;
    try { localStorage.removeItem(STATE_KEY); } catch (e) {}
    notify();
  }
  function setAutoSync(on) {
    loadState();
    state.autoSync = !!on;
    if (!state.autoSync) clearSyncTimer();
    persist();
    notify();
    if (state.autoSync && state.session && material) scheduleSync(80);
  }
  function presenceSync(delay) {
    if (!state.session || !material) return;
    var force = !!state.envelopeDirty || pendingEnvelope;
    if (state.autoSync || force) scheduleSync(delay == null ? 800 : delay, force);
  }
  function bindNetwork() {
    if (netBound || typeof window.addEventListener !== "function") return;
    netBound = true;
    window.addEventListener("online", function () { presenceSync(1200); });
    window.addEventListener("focus", function () { presenceSync(900); });
    window.addEventListener("pageshow", function () { presenceSync(900); });
    if (typeof document !== "undefined" && document && typeof document.addEventListener === "function") {
      document.addEventListener("visibilitychange", function () {
        if (document.visibilityState === "visible") presenceSync(700);
      });
    }
  }
  function init() {
    loadState();
    bindNetwork();
  }

  VF.cloudSync = {
    STATE_KEY: STATE_KEY,
    init: init,
    markReady: markReady,
    state: snapshot,
    onChange: on,
    isSecretKey: isSecretKey,
    setMaterial: setMaterial,
    onPassphraseChanged: onPassphraseChanged,
    clearMaterial: clearMaterial,
    onArchiveDisabled: onArchiveDisabled,
    resetLocal: resetLocal,
    onLocalSave: onLocalSave,
    signUp: signUp,
    signIn: signIn,
    signOut: signOut,
    restoreVault: restoreVault,
    accountSignUp: accountSignUp,
    accountLogin: accountLogin,
    consumeAuthRedirect: consumeAuthRedirect,
    syncNow: syncNow,
    setAutoSync: setAutoSync
  };

  loadState();
})();
