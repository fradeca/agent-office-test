/* VitaFacile — archivio locale, backup, integrazione Garage Manager Pro */
(function () {
  "use strict";
  var VF = (window.VF = window.VF || {});
  var U = VF.util;
  var LS_KEY = "vitaFacile.v1";
  var LS_ENC = "vitaFacile.archive.v1";
  var GARAGE_KEY = "garageManagerPro.v1";
  var DB = null;
  var hydratedOnce = false, pruneTimer = null;
  var MAX_BACKUP_BYTES = 40 * 1024 * 1024;
  var BK_ITER = 150000;
  var BK_AAD = "VitaFacile:vfbackup:v1";
  var ARCHIVE_AAD = "VitaFacile:archive:v1";
  var archiveKey = null;
  var writeChain = Promise.resolve();
  var writing = false, writeQueued = false, saveFailed = false, transition = false;

  VF.sections = [
    { key: "garage", label: "Garage", icon: "car", view: "garage", desc: "Veicoli, manutenzione, scadenze auto" },
    { key: "lavoro", label: "Lavoro e stipendio", icon: "work", view: "lavoro", desc: "Buste paga, RAL, TFR, ferie" },
    { key: "fisco", label: "Fisco", icon: "tax", view: "fisco", desc: "730, CU, F24, spese detraibili" },
    { key: "documenti", label: "Documenti personali", icon: "folder", view: "documenti", desc: "Documenti, scadenze, file" },
    { key: "casa", label: "Casa", icon: "home", view: "casa", desc: "Immobili, bollette, manutenzioni" },
    { key: "finanze", label: "Finanze", icon: "wallet", view: "finanze", desc: "Movimenti, budget, abbonamenti" },
    { key: "salute", label: "Salute", icon: "heart", view: "salute", desc: "Visite, referti, farmaci, certificati" },
    { key: "famiglia", label: "Famiglia", icon: "users", view: "famiglia", desc: "Profili, attività, spese condivise" },
    { key: "acquisti", label: "Acquisti e garanzie", icon: "bag", view: "acquisti", desc: "Prodotti, scontrini, garanzie" },
    { key: "calendario", label: "Calendario e scadenze", icon: "calendar", view: "calendario", desc: "Scadenze manuali e promemoria" }
  ];
  VF.sectionMeta = function (key) {
    for (var i = 0; i < VF.sections.length; i++) if (VF.sections[i].key === key) return VF.sections[i];
    return { key: key, label: U.cap(key || "Altro"), icon: "file", view: key, desc: "" };
  };

  function isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }

  /* ---------- versione schema dati e migrazioni ---------- */
  var SCHEMA_VERSION = 2;
  var MIGRATIONS = {
    /* v2: strutture introdotte con collegamenti tra sezioni, ricorrenze e audit AI. */
    2: function (db) {
      if (!isObj(db.deadlineOverrides)) db.deadlineOverrides = {};
      if (!isObj(db.finances)) db.finances = {};
      if (!Array.isArray(db.finances.subscriptions)) db.finances.subscriptions = [];
    }
  };
  function schemaOf(db) {
    if (!isObj(db)) return SCHEMA_VERSION;
    var v = Number(db.schemaVersion);
    if (v > 0) return v;
    v = Number(db.version);
    return v > 0 ? v : 1;
  }
  function migrate(db) {
    if (!isObj(db)) return db;
    var from = schemaOf(db);
    if (from > SCHEMA_VERSION) throw new Error("Dati creati con una versione più recente di VitaFacile. Aggiorna l'app per non perdere i dati.");
    for (var v = from; v < SCHEMA_VERSION; v++) {
      var step = MIGRATIONS[v + 1];
      if (typeof step === "function") step(db);
    }
    db.schemaVersion = SCHEMA_VERSION;
    if (db.version == null) db.version = 1;
    return db;
  }

  function blankDefaults() {
    return {
      profile: { nome: "Utente", email: "", avatar: "" },
      deadlines: [], deadlineOverrides: {}, documents: [],
      work: { azienda: "", contratto: "Tempo indeterminato", ccnl: "", livello: "", ral: 0, dataAssunzione: "", dataFineContratto: "", oreSettimanali: 40, note: "" },
      payslips: [], taxDocs: [], properties: [], bills: [], maintenance: [], homeGuarantees: [], homeDocs: [],
      finances: { movements: [], subscriptions: [], loans: [], budgets: [], goals: [] },
      health: [], family: { members: [], events: [] }, purchases: [],
      settings: {
        widgets: { order: ["scadenze", "spese", "documenti", "calendario", "notifiche", "quick", "assistant"], hidden: [] },
        ai: { provider: "local", endpoint: "http://localhost:11434", model: "llama3.1", apiKey: "", consents: {}, consentConfirmed: false, history: [], audit: [] },
        notifications: { enabled: false, daysBefore: 15 }
      }
    };
  }
  function normalize(db) {
    if (!isObj(db)) db = VF.makeSeed();
    migrate(db);
    var d = blankDefaults();
    ["deadlines", "documents", "payslips", "taxDocs", "properties", "bills", "maintenance", "homeGuarantees", "homeDocs", "health", "purchases"].forEach(function (k) {
      if (!Array.isArray(db[k])) db[k] = d[k] || [];
    });
    if (!isObj(db.deadlineOverrides)) db.deadlineOverrides = {};
    if (!isObj(db.profile)) db.profile = d.profile;
    if (!isObj(db.work)) db.work = d.work; else db.work = Object.assign(d.work, db.work);
    if (!isObj(db.finances)) db.finances = d.finances;
    ["movements", "subscriptions", "loans", "budgets", "goals"].forEach(function (k) { if (!Array.isArray(db.finances[k])) db.finances[k] = []; });
    /* Ricorrenze: porta avanti i rinnovi degli abbonamenti attivi già scaduti,
       rispettando i mesi e gli anni bisestili (U.addMonthsISO limita il giorno al mese reale). */
    try {
      var today = U.todayISO();
      db.finances.subscriptions.forEach(function (s) {
        if (!s || s.attiva === false || !s.rinnovo) return;
        var step = s.cadenza === "annuale" ? 12 : s.cadenza === "semestrale" ? 6 : s.cadenza === "trimestrale" ? 3 : 1;
        var guard = 0;
        while (String(s.rinnovo) < today && guard++ < 240) s.rinnovo = U.addMonthsISO(s.rinnovo, step);
      });
    } catch (e) {}
    if (!isObj(db.family)) db.family = d.family;
    if (!Array.isArray(db.family.members)) db.family.members = [];
    if (!Array.isArray(db.family.events)) db.family.events = [];
    if (!isObj(db.settings)) db.settings = d.settings;
    if (!isObj(db.settings.widgets)) db.settings.widgets = d.settings.widgets;
    if (!Array.isArray(db.settings.widgets.order) || !db.settings.widgets.order.length) db.settings.widgets.order = d.settings.widgets.order.slice();
    if (!Array.isArray(db.settings.widgets.hidden)) db.settings.widgets.hidden = [];
    if (!isObj(db.settings.ai)) db.settings.ai = d.settings.ai;
    if (!isObj(db.settings.ai.consents)) db.settings.ai.consents = {};
    VF.sections.forEach(function (s) { if (typeof db.settings.ai.consents[s.key] !== "boolean") db.settings.ai.consents[s.key] = false; });
    if (!Array.isArray(db.settings.ai.history)) db.settings.ai.history = [];
    if (!Array.isArray(db.settings.ai.audit)) db.settings.ai.audit = [];
    if (!isObj(db.settings.notifications)) db.settings.notifications = d.settings.notifications;
    if (typeof db.settings.ai.consentConfirmed !== "boolean") db.settings.ai.consentConfirmed = false;
    return db;
  }
  function encryptedArchiveExists() {
    try { return !!localStorage.getItem(LS_ENC); } catch (e) { return false; }
  }
  function isArchiveEncrypted() { return encryptedArchiveExists(); }
  function hasArchiveKey() { return !!archiveKey; }
  function setArchiveKey(key) {
    archiveKey = key || null;
    if (VF.attachments && VF.attachments.setKey) VF.attachments.setKey(archiveKey);
  }
  function readArchiveEnvelope() {
    try {
      var raw = localStorage.getItem(LS_ENC);
      if (!raw) return null;
      var env = JSON.parse(raw);
      if (!isObj(env) || env.format !== "vfarchive" || typeof env.ct !== "string") return null;
      return env;
    } catch (e) { return null; }
  }
  function load() {
    if (encryptedArchiveExists()) {
      /* L'archivio è cifrato: i dati diventano leggibili solo dopo lo sblocco. */
      if (!archiveKey || !DB) return null;
      return DB;
    }
    var raw = null, dirty = false;
    try { raw = localStorage.getItem(LS_KEY); } catch (e) {}
    if (!raw) { DB = normalize(VF.makeSeed()); dirty = true; }
    else {
      var parsed = null;
      try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
      if (isObj(parsed) && schemaOf(parsed) > SCHEMA_VERSION) {
        throw new Error("I dati locali sono stati creati con una versione più recente di VitaFacile. Aggiorna l'app per non perderli.");
      }
      if (isObj(parsed)) {
        var before = schemaOf(parsed);
        DB = normalize(parsed);
        if (before < SCHEMA_VERSION) dirty = true;
      } else if (raw === "null" || raw === "undefined") {
        DB = normalize(VF.makeSeed()); dirty = true;
      } else {
        throw new Error("I dati locali non sono leggibili (archivio danneggiato). Non verranno sovrascritti: importa un backup o usa «Svuota dati» dalla schermata di recupero.");
      }
    }
    if (VF.sync) { try { if (VF.sync.run()) dirty = true; } catch (e) {} }
    if (dirty) save(true);
    return DB;
  }
  async function boot() {
    if (encryptedArchiveExists()) {
      if (!archiveKey) throw new Error("Archivio cifrato: inserisci il PIN per sbloccarlo.");
      await unlockArchive(archiveKey);
      return DB;
    }
    load();
    try { await hydrate(); } catch (e) {}
    return DB;
  }
  function slimDB() {
    try { return (VF.attachments && VF.attachments.available()) ? VF.attachments.slimTree(DB) : DB; }
    catch (e) { return DB; }
  }
  function slimGarage(g) {
    try { return (VF.attachments && VF.attachments.available()) ? VF.attachments.slimTree(g, { photo: true }) : g; }
    catch (e) { return g; }
  }
  function writeGaragePlain(g) {
    try {
      if (g) localStorage.setItem(GARAGE_KEY, JSON.stringify(slimGarage(g)));
      else localStorage.removeItem(GARAGE_KEY);
      return true;
    } catch (e) { return false; }
  }
  function persistLocal() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(slimDB())); return true; }
    catch (e) { return false; }
  }
  async function writeEncrypted() {
    if (!archiveKey) throw new Error("Archivio non sbloccato.");
    var payload = {
      app: "VitaFacile", version: 2, savedAt: new Date().toISOString(),
      data: slimDB(),
      garage: readGarageRaw() || null
    };
    var env = await VF.crypto.encryptJson(archiveKey, payload, ARCHIVE_AAD);
    var out = {
      app: "VitaFacile", format: "vfarchive", version: 2,
      encryption: { alg: "AES-GCM", kdf: "PBKDF2-SHA256" },
      updatedAt: payload.savedAt, iv: env.iv, ct: env.ct
    };
    localStorage.setItem(LS_ENC, JSON.stringify(out));
    try { if (VF.cloudSync && typeof VF.cloudSync.onLocalSave === "function") VF.cloudSync.onLocalSave(); } catch (e) {}
  }
  function queueEncryptedSave(silent) {
    if (!archiveKey || transition) return;
    if (writing) { writeQueued = true; return; }
    writing = true;
    writeChain = writeChain.then(function () {
      if (!archiveKey) return null;
      return writeEncrypted().then(function () {
        saveFailed = false;
      }, function (err) {
        if (!saveFailed) {
          saveFailed = true;
          try { VF.ui.toast("Salvataggio cifrato non riuscito: " + (err && err.message ? err.message : "spazio esaurito?"), "err"); } catch (e) {}
        }
      }).then(function () {
        writing = false;
        if (writeQueued) { writeQueued = false; queueEncryptedSave(true); }
      });
    });
  }
  async function flush() {
    var guard = 0;
    while ((writing || writeQueued) && guard++ < 200) {
      await writeChain;
      await new Promise(function (r) { setTimeout(r, 0); });
    }
    return true;
  }
  function pruneRefs() {
    var A = VF.attachments;
    if (!A || !A.collectIds) return [];
    var refs = A.collectIds(DB || {});
    var g = VF.garageCache || readGarageRaw();
    if (g) refs = refs.concat(A.collectIds(g, { photo: true }));
    return refs;
  }
  function schedulePrune(delay) {
    if (!hydratedOnce) return;
    var A = VF.attachments;
    if (!A || !A.prune || !A.available || !A.available()) return;
    clearTimeout(pruneTimer);
    pruneTimer = setTimeout(function () {
      try { Promise.resolve(A.prune(pruneRefs())).catch(function () {}); } catch (e) {}
    }, delay == null ? 600 : delay);
  }
  function save(silent) {
    if (VF.sync && !VF.sync._running) { try { VF.sync.run(); } catch (e) {} }
    if (transition) return false;
    if (archiveKey) { queueEncryptedSave(silent); schedulePrune(); return true; }
    try { localStorage.setItem(LS_KEY, JSON.stringify(slimDB())); schedulePrune(); return true; }
    catch (e) {
      if (!silent) VF.ui.toast("Spazio di archiviazione pieno. Esporta un backup e libera spazio.", "err");
      schedulePrune();
      return false;
    }
  }

  /* ---------- archivio cifrato ---------- */
  async function unlockArchive(key) {
    var env = readArchiveEnvelope();
    if (!env) throw new Error("Archivio cifrato non trovato.");
    var payload = await VF.crypto.decryptJson(key, env, ARCHIVE_AAD);
    DB = normalize(payload && payload.data);
    if (payload && payload.garage) {
      VF.garageCache = normalizeGarage(payload.garage);
    } else {
      VF.garageCache = null;
      try { localStorage.removeItem(GARAGE_KEY); } catch (e) {}
    }
    setArchiveKey(key);
    hydratedOnce = true;
    try { await hydrate(); } catch (e) {}
    if (VF.garageCache) writeGaragePlain(VF.garageCache);
    if (VF.sync) { try { VF.sync.run(); } catch (e) {} }
    try { maybeAutoSnapshot(); } catch (e) {}
    return DB;
  }
  async function enableArchive(key) {
    if (!key) throw new Error("Chiave di cifratura non valida.");
    await flush();
    transition = true;
    setArchiveKey(key);
    var wrote = false;
    try {
      await writeEncrypted();
      wrote = true;
      await VF.attachments.rekey(null, key);
      try { localStorage.removeItem(LS_KEY); } catch (e) {}
      transition = false;
      try { await clearSnapshots(); } catch (e) {}
      try { maybeAutoSnapshot(); } catch (e) {}
      return true;
    } catch (e) {
      try { await VF.attachments.rekey(key, null); } catch (e2) {}
      if (wrote) { try { localStorage.removeItem(LS_ENC); } catch (e3) {} }
      setArchiveKey(null);
      transition = false;
      throw e;
    }
  }
  async function disableArchive() {
    await flush();
    if (!archiveKey) throw new Error("Archivio non sbloccato.");
    var oldKey = archiveKey;
    transition = true;
    try {
      await VF.attachments.rekey(oldKey, null);
      if (!persistLocal()) throw new Error("Spazio insufficiente per riscrivere l'archivio in chiaro.");
      if (VF.garageCache) writeGaragePlain(VF.garageCache);
      try { localStorage.removeItem(LS_ENC); } catch (e) {}
      setArchiveKey(null);
      transition = false;
      try { await clearSnapshots(); } catch (e) {}
      return true;
    } catch (e) {
      try { await VF.attachments.rekey(null, oldKey); } catch (e2) {}
      setArchiveKey(oldKey);
      transition = false;
      throw e;
    }
  }
  async function rekeySnapshots(oldKey, newKey) {
    if (!newKey) { await clearSnapshots(); return 0; }
    var recs = await snapReq("readonly", function (st) {
      var o = {};
      var r = st.getAll();
      r.onsuccess = function () { o.result = r.result || []; };
      return o;
    }).catch(function () { return []; });
    recs = recs || [];
    var prepared = [];
    for (var i = 0; i < recs.length; i++) {
      var rec = recs[i];
      if (!rec || typeof rec.id !== "string" || typeof rec.iv !== "string" || typeof rec.ct !== "string") continue;
      var payload = await VF.crypto.decryptJson(oldKey, { v: 1, iv: rec.iv, ct: rec.ct }, SNAP_AAD);
      var env = await VF.crypto.encryptJson(newKey, payload, SNAP_AAD);
      prepared.push({ id: rec.id, original: rec, next: Object.assign({}, rec, { iv: env.iv, ct: env.ct }) });
    }
    if (!prepared.length) return 0;
    var written = [];
    try {
      for (var j = 0; j < prepared.length; j++) {
        await snapReq("readwrite", (function (p) { return function (st) { st.put(p.next); return {}; }; })(prepared[j]));
        written.push(prepared[j]);
      }
    } catch (e) {
      for (var k = written.length - 1; k >= 0; k--) {
        try { await snapReq("readwrite", (function (p) { return function (st) { st.put(p.original); return {}; }; })(written[k])); } catch (e2) {}
      }
      throw e;
    }
    return prepared.length;
  }
  async function rekeyArchive(oldKey, newKey) {
    if (!newKey) throw new Error("Nuova chiave non valida.");
    await flush();
    transition = true;
    var rekeyed = false, snapsRekeyed = false;
    try {
      await VF.attachments.rekey(oldKey, newKey);
      rekeyed = true;
      await rekeySnapshots(oldKey, newKey);
      snapsRekeyed = true;
      setArchiveKey(newKey);
      await writeEncrypted();
      transition = false;
      return true;
    } catch (e) {
      if (snapsRekeyed) { try { await rekeySnapshots(newKey, oldKey); } catch (e2) {} }
      if (rekeyed) { try { await VF.attachments.rekey(newKey, oldKey); } catch (e2) {} }
      setArchiveKey(oldKey);
      transition = false;
      throw e;
    }
  }
  function restoreGaragePlain() {
    return VF.garageCache ? writeGaragePlain(VF.garageCache) : false;
  }
  function forget() {
    DB = null;
    VF.garageCache = null;
    hydratedOnce = false;
    saveFailed = false;
    try { localStorage.removeItem(GARAGE_KEY); } catch (e) {}
    if (VF.attachments && VF.attachments.forget) VF.attachments.forget();
    setArchiveKey(null);
  }
  function readGarageRaw() {
    if (VF.garageCache) return VF.garageCache;
    try { var raw = localStorage.getItem(GARAGE_KEY); if (raw) return JSON.parse(raw); } catch (e) {}
    return null;
  }
  function normalizeGarage(g) {
    if (!isObj(g)) return null;
    var out = sanitize(g, 0);
    if (!isObj(out)) return null;
    ["vehicles", "interventions", "fuel", "expenses", "documents"].forEach(function (k) { if (!Array.isArray(out[k])) out[k] = []; });
    if (!isObj(out.patente)) out.patente = { numero: "", dataRilascio: "", scadenza: "", note: "" };
    ["numero", "dataRilascio", "scadenza", "note"].forEach(function (k) { if (out.patente[k] == null) out.patente[k] = ""; });
    return out;
  }

  /* ---------- sicurezza dati importati ---------- */
  function sanitize(v, depth) {
    depth = depth || 0;
    if (v === null) return null;
    if (depth > 40) return undefined;
    var t = typeof v;
    if (t === "string" || t === "boolean") return v;
    if (t === "number") return isFinite(v) ? v : 0;
    if (t !== "object") return undefined;
    if (Array.isArray(v)) {
      var arr = [];
      for (var i = 0; i < v.length && i < 20000; i++) {
        var x = sanitize(v[i], depth + 1);
        if (x !== undefined) arr.push(x);
      }
      return arr;
    }
    var out = {};
    Object.keys(v).forEach(function (k) {
      if (k === "__proto__" || k === "constructor" || k === "prototype") return;
      var y = sanitize(v[k], depth + 1);
      if (y !== undefined) out[k] = y;
    });
    return out;
  }

  /* ---------- snapshot automatici cifrati e verifica integrità ---------- */
  var SNAP_DB = "vitaFacile.snapshots", SNAP_STORE = "snapshots", SNAP_AAD = "VitaFacile:snapshot:v1";
  var SNAP_MAX = 4, snapPromise = null, snapBusy = false;
  function openSnapDB() {
    if (typeof window.indexedDB === "undefined" || window.indexedDB === null) return Promise.resolve(null);
    if (snapPromise) return snapPromise;
    snapPromise = new Promise(function (resolve) {
      var done = false;
      function finish(v) { if (!done) { done = true; resolve(v); } }
      var req;
      try { req = window.indexedDB.open(SNAP_DB, 1); } catch (e) { finish(null); return; }
      req.onupgradeneeded = function () {
        try {
          var db = req.result;
          if (!db.objectStoreNames.contains(SNAP_STORE)) db.createObjectStore(SNAP_STORE, { keyPath: "id" });
        } catch (e) {}
      };
      req.onsuccess = function () { finish(req.result); };
      req.onerror = function () { finish(null); };
      req.onblocked = function () { finish(null); };
      setTimeout(function () { finish(null); }, 6000);
    });
    return snapPromise;
  }
  function snapReq(mode, fn) {
    return openSnapDB().then(function (db) {
      if (!db) return null;
      return new Promise(function (resolve, reject) {
        var tx;
        try { tx = db.transaction(SNAP_STORE, mode); } catch (e) { reject(e); return; }
        var out;
        try { out = fn(tx.objectStore(SNAP_STORE)); } catch (e) { try { tx.abort(); } catch (e2) {} reject(e); return; }
        tx.oncomplete = function () { resolve(out && out.result !== undefined ? out.result : out); };
        tx.onerror = function () { reject(tx.error || new Error("Errore snapshot.")); };
        tx.onabort = function () { reject(tx.error || new Error("Snapshot annullato.")); };
      });
    });
  }
  function listSnapshots() {
    return snapReq("readonly", function (st) {
      var o = {};
      var r = st.getAll();
      r.onsuccess = function () {
        o.result = (r.result || []).filter(function (x) { return x && typeof x.id === "string"; }).sort(function (a, b) { return String(b.at || "").localeCompare(String(a.at || "")); }).map(function (x) {
          return { id: x.id, at: x.at || "", reason: x.reason || "", size: x.size || 0 };
        });
      };
      return o;
    }).then(function (list) { return list || []; }).catch(function () { return []; });
  }
  async function createSnapshot(reason) {
    if (!archiveKey || snapBusy) return null;
    snapBusy = true;
    try {
      var payload = { app: "VitaFacile", version: 2, savedAt: new Date().toISOString(), data: slimDB(), garage: readGarageRaw() || null };
      var env = await VF.crypto.encryptJson(archiveKey, payload, SNAP_AAD);
      var rec = {
        id: "snap-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8),
        at: payload.savedAt, reason: reason || "automatico", size: env.ct.length, iv: env.iv, ct: env.ct
      };
      var saved = await snapReq("readwrite", function (st) { st.put(rec); return {}; });
      if (saved === null) return null;
      var all = await listSnapshots();
      if (all.length > SNAP_MAX) {
        var extra = all.slice(SNAP_MAX);
        await snapReq("readwrite", function (st) { extra.forEach(function (x) { st.delete(x.id); }); return {}; }).catch(function () {});
      }
      return { id: rec.id, at: rec.at, reason: rec.reason, size: rec.size };
    } catch (e) {
      return null;
    } finally {
      snapBusy = false;
    }
  }
  async function maybeAutoSnapshot() {
    if (!archiveKey) return null;
    var list = await listSnapshots();
    var last = list[0] ? Date.parse(list[0].at || "") : 0;
    if (last && Date.now() - last < 24 * 60 * 60 * 1000) return null;
    return createSnapshot("automatico");
  }
  async function restoreSnapshot(id) {
    if (!archiveKey) throw new Error("Archivio non sbloccato.");
    var rec = await snapReq("readonly", function (st) { var o = {}; var r = st.get(id); r.onsuccess = function () { o.result = r.result || null; }; return o; });
    if (!rec || !rec.ct) throw new Error("Snapshot non trovato.");
    var payload;
    try { payload = await VF.crypto.decryptJson(archiveKey, { v: 1, iv: rec.iv, ct: rec.ct }, SNAP_AAD); }
    catch (e) { throw new Error("Snapshot danneggiato o chiave non valida."); }
    if (!payload || !isObj(payload.data)) throw new Error("Snapshot non valido.");
    await applyPayload({ db: payload.data, garage: payload.garage || null });
    return DB;
  }
  function clearSnapshots() {
    return snapReq("readwrite", function (st) { var o = {}; st.clear(); return o; }).catch(function () {});
  }
  async function verifySnapshots() {
    var res = { ok: true, total: 0, failed: 0 };
    var recs;
    try {
      recs = await snapReq("readonly", function (st) {
        var o = {};
        var r = st.getAll();
        r.onsuccess = function () { o.result = r.result || []; };
        return o;
      });
    } catch (e) { return { ok: false, total: 0, failed: 1 }; }
    recs = recs || [];
    if (recs.length && !archiveKey) return { ok: false, total: recs.length, failed: recs.length };
    for (var i = 0; i < recs.length; i++) {
      var rec = recs[i];
      res.total++;
      try {
        if (!rec || typeof rec.iv !== "string" || typeof rec.ct !== "string") throw new Error("Snapshot non valido.");
        var payload = await VF.crypto.decryptJson(archiveKey, { v: 1, iv: rec.iv, ct: rec.ct }, SNAP_AAD);
        if (!payload || !isObj(payload.data)) throw new Error("Contenuto snapshot non valido.");
      } catch (e) {
        res.ok = false; res.failed++;
      }
    }
    return res;
  }
  async function verifyArchive() {
    if (!encryptedArchiveExists()) return { ok: true, encrypted: false, message: "Archivio non cifrato: nessuna integrità crittografica da verificare." };
    var env = readArchiveEnvelope();
    if (!env) return { ok: false, encrypted: true, message: "Envelope dell'archivio non leggibile o danneggiato." };
    if (!archiveKey) return { ok: false, encrypted: true, message: "Sblocca l'archivio per verificarne l'integrità." };
    try {
      var payload = await VF.crypto.decryptJson(archiveKey, env, ARCHIVE_AAD);
      if (!payload || !isObj(payload.data)) return { ok: false, encrypted: true, message: "Contenuto dell'archivio non valido." };
    } catch (e) {
      return { ok: false, encrypted: true, message: "Integrità non valida: l'archivio cifrato è stato modificato o danneggiato." };
    }
    var att = { ok: true, total: 0, failed: 0 };
    var snap = { ok: true, total: 0, failed: 0 };
    try {
      if (VF.attachments && VF.attachments.verifyAll) att = await VF.attachments.verifyAll();
    } catch (e) { att = { ok: false, total: 0, failed: 1 }; }
    try { snap = await verifySnapshots(); } catch (e) { snap = { ok: false, total: 0, failed: 1 }; }
    var ok = !!att.ok && !!snap.ok;
    var summary = "archivio principale";
    if (att.total) summary += ", " + att.total + (att.total === 1 ? " allegato" : " allegati");
    if (snap.total) summary += ", " + snap.total + (snap.total === 1 ? " snapshot" : " snapshot");
    if (ok) {
      return {
        ok: true, encrypted: true, savedAt: env.updatedAt || "",
        attachments: att.total, snapshots: snap.total,
        message: "Integrità verificata: " + summary + " autentici (AES-GCM)."
      };
    }
    var bad = [];
    if (!att.ok) bad.push(att.failed + (att.failed === 1 ? " allegato non valido" : " allegati non validi"));
    if (!snap.ok) bad.push(snap.failed + (snap.failed === 1 ? " snapshot non valido" : " snapshot non validi"));
    return {
      ok: false, encrypted: true, savedAt: env.updatedAt || "",
      attachments: att.total, attachmentsFailed: att.failed,
      snapshots: snap.total, snapshotsFailed: snap.failed,
      message: "Integrità non valida: " + bad.join(", ") + "."
    };
  }

  /* ---------- backup: export in chiaro e cifrato ---------- */
  function b64(bytes) {
    var s = "", chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) s += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    return btoa(s);
  }
  function unb64(str) {
    var bin = atob(String(str || ""));
    var u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
  function subtle() { return window.crypto && window.crypto.subtle ? window.crypto.subtle : null; }
  async function deriveKey(password, salt, iterations) {
    var s = subtle();
    if (!s) throw new Error("La cifratura richiede una connessione sicura (HTTPS o localhost).");
    var key = await s.importKey("raw", new TextEncoder().encode(String(password)), "PBKDF2", false, ["deriveKey", "deriveBits"]);
    return s.deriveKey(
      { name: "PBKDF2", salt: salt, iterations: iterations, hash: "SHA-256" },
      key, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]
    );
  }
  function backupPayload() {
    var garage = readGarageRaw();
    var payload = {
      app: "VitaFacile", version: 1, schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(),
      data: JSON.parse(JSON.stringify(DB || {})),
      garage: garage ? JSON.parse(JSON.stringify(garage)) : null
    };
    if (payload.data && payload.data.settings && payload.data.settings.ai) payload.data.settings.ai.apiKey = "";
    return payload;
  }
  async function hydrate() {
    var A = VF.attachments;
    if (!A || typeof A.init !== "function") return DB;
    try { await A.init(); } catch (e) {}
    if (!A.available()) return DB;
    hydratedOnce = true;
    var changed = false;
    try {
      var r = await A.hydrateTree(DB);
      if (r && (r.migrated || r.hydrated)) changed = true;
    } catch (e) { if (window.console && console.warn) console.warn("VitaFacile allegati:", e); }
    var rawG = null;
    try { rawG = localStorage.getItem(GARAGE_KEY); } catch (e) {}
    if (rawG) {
      var g = null;
      try { g = normalizeGarage(JSON.parse(rawG)); } catch (e) { g = null; }
      if (g) {
        try {
          var rg = await A.hydrateTree(g, { photo: true });
          if (rg && (rg.migrated || rg.hydrated)) changed = true;
        } catch (e) {}
        VF.garageCache = g;
        try {
          var slimRaw = JSON.stringify(A.slimTree(g, { photo: true }));
          if (slimRaw !== rawG) localStorage.setItem(GARAGE_KEY, slimRaw);
        } catch (e) {}
      } else VF.garageCache = null;
    } else if (VF.garageCache) {
      try { await A.hydrateTree(VF.garageCache, { photo: true }); } catch (e) {}
    } else VF.garageCache = null;
    save(true);
    try { await A.prune(pruneRefs()); } catch (e) {}
    return DB;
  }
  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  }
  function exportBackup() {
    var payload = backupPayload();
    downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }), "vitafacile-backup-" + U.todayISO() + ".json");
    VF.ui.toast("Backup JSON esportato in chiaro: conservalo in un luogo sicuro.");
  }
  async function buildEncryptedBackup(password) {
    var s = subtle();
    if (!s) throw new Error("La cifratura richiede una connessione sicura (HTTPS o localhost).");
    if (typeof password !== "string" || password.length < 8) throw new Error("Usa una password di almeno 8 caratteri.");
    var salt = crypto.getRandomValues(new Uint8Array(16));
    var iv = crypto.getRandomValues(new Uint8Array(12));
    var key = await deriveKey(password, salt, BK_ITER);
    var plain = new TextEncoder().encode(JSON.stringify(backupPayload()));
    var ct = await s.encrypt({ name: "AES-GCM", iv: iv, additionalData: new TextEncoder().encode(BK_AAD) }, key, plain);
    var env = {
      app: "VitaFacile", format: "vfbackup", version: 1, exportedAt: new Date().toISOString(),
      encryption: { alg: "AES-GCM", kdf: "PBKDF2-SHA256", iterations: BK_ITER, salt: b64(salt), iv: b64(iv) },
      ciphertext: b64(new Uint8Array(ct))
    };
    return JSON.stringify(env);
  }
  async function exportEncryptedBackup(password) {
    var json = await buildEncryptedBackup(password);
    downloadBlob(new Blob([json], { type: "application/json" }), "vitafacile-backup-" + U.todayISO() + ".vfbackup");
  }
  function isEncryptedBackup(obj) {
    return !!obj && typeof obj === "object" && !Array.isArray(obj) && (obj.format === "vfbackup" || (!!obj.encryption && typeof obj.ciphertext === "string"));
  }
  async function decryptBackup(env, password) {
    if (!isEncryptedBackup(env)) throw new Error("Il file non è un backup cifrato VitaFacile.");
    if (env.format !== "vfbackup") throw new Error("Backup cifrato non valido.");
    if (Number(env.version) > 1) throw new Error("Backup creato con una versione più recente di VitaFacile.");
    if (!isObj(env.encryption) || env.encryption.alg !== "AES-GCM" || typeof env.ciphertext !== "string") throw new Error("Backup cifrato non valido.");
    var s = subtle();
    if (!s) throw new Error("La decifratura richiede una connessione sicura (HTTPS o localhost).");
    if (typeof password !== "string" || !password) throw new Error("Inserisci la password del backup.");
    var salt, iv, ct;
    try { salt = unb64(env.encryption.salt); iv = unb64(env.encryption.iv); ct = unb64(env.ciphertext); }
    catch (e) { throw new Error("Backup cifrato non valido."); }
    if (salt.length < 8 || iv.length !== 12 || !ct.length) throw new Error("Backup cifrato non valido.");
    var iterations = Math.min(Math.max(Number(env.encryption.iterations) || BK_ITER, 10000), 600000);
    var key = await deriveKey(password, salt, iterations);
    var pt;
    try {
      pt = await s.decrypt({ name: "AES-GCM", iv: iv, additionalData: new TextEncoder().encode(BK_AAD) }, key, ct);
    } catch (e) {
      throw new Error("Password non corretta o backup danneggiato.");
    }
    var text = new TextDecoder().decode(pt);
    try { return JSON.parse(text); } catch (e) { throw new Error("Backup cifrato non valido."); }
  }

  /* ---------- backup: lettura, validazione, anteprima, import ---------- */
  function readBackupFile(file) {
    return new Promise(function (resolve, reject) {
      if (!file) { reject(new Error("Nessun file selezionato.")); return; }
      if (file.size > MAX_BACKUP_BYTES) { reject(new Error("File troppo grande per un backup VitaFacile.")); return; }
      var r = new FileReader();
      r.onload = function () {
        var obj;
        try { obj = JSON.parse(r.result); } catch (e) { reject(new Error("Il file non è un backup JSON valido.")); return; }
        if (!obj || typeof obj !== "object" || Array.isArray(obj)) { reject(new Error("File di backup non valido.")); return; }
        resolve(obj);
      };
      r.onerror = function () { reject(new Error("Impossibile leggere il backup.")); };
      r.readAsText(file);
    });
  }
  function parsePayload(obj) {
    if (!isObj(obj)) throw new Error("File di backup non valido.");
    if (obj.app != null && obj.app !== "VitaFacile") throw new Error("Il file non è un backup di VitaFacile.");
    if (obj.version != null && Number(obj.version) > 1) throw new Error("Backup creato con una versione più recente di VitaFacile.");
    var data = obj.data != null ? obj.data : obj;
    if (!isObj(data)) throw new Error("File di backup non valido.");
    if (schemaOf(data) > SCHEMA_VERSION || (obj.schemaVersion != null && Number(obj.schemaVersion) > SCHEMA_VERSION)) {
      throw new Error("Backup creato con una versione più recente di VitaFacile.");
    }
    if (obj.data == null) {
      var known = ["deadlines", "documents", "payslips", "taxDocs", "properties", "bills", "health", "purchases", "finances", "family", "work", "profile", "settings"];
      var ok = known.some(function (k) { return Object.prototype.hasOwnProperty.call(data, k); });
      if (!ok) throw new Error("Il file non contiene dati di VitaFacile riconoscibili.");
    }
    var clean = sanitize(data, 0);
    if (!isObj(clean)) throw new Error("File di backup non valido.");
    var garage = null;
    if (obj.garage != null) {
      garage = normalizeGarage(obj.garage);
      if (!garage) throw new Error("Dati del Garage non validi nel backup.");
    }
    return { data: clean, garage: garage, exportedAt: typeof obj.exportedAt === "string" ? obj.exportedAt : "" };
  }
  function countFilesIn(root, opts) {
    opts = opts || {};
    var n = 0, seen = [];
    function walk(v, depth) {
      if (!v || typeof v !== "object" || depth > 40) return;
      if (seen.indexOf(v) >= 0) return;
      seen.push(v);
      if (Array.isArray(v)) { v.forEach(function (x) { walk(x, depth + 1); }); return; }
      if (Object.prototype.toString.call(v) !== "[object Object]") return;
      if ((typeof v.attId === "string" && v.attId) || (typeof v.dataUrl === "string" && /^data:/i.test(v.dataUrl))) n++;
      if (opts.photo && typeof v.fotoAttId === "string" && v.fotoAttId) n++;
      Object.keys(v).forEach(function (k) { if (k !== "dataUrl") walk(v[k], depth + 1); });
    }
    walk(root, 0);
    return n;
  }
  function countPayload(d, g) {
    var rows = [
      ["Scadenze", d.deadlines.length], ["Documenti", d.documents.length], ["Buste paga", d.payslips.length],
      ["Documenti fiscali", d.taxDocs.length], ["Immobili", d.properties.length], ["Bollette", d.bills.length],
      ["Manutenzioni casa", d.maintenance.length], ["Garanzie casa", d.homeGuarantees.length], ["Documenti casa", d.homeDocs.length],
      ["Movimenti", d.finances.movements.length], ["Abbonamenti", d.finances.subscriptions.length], ["Finanziamenti", d.finances.loans.length],
      ["Budget", d.finances.budgets.length], ["Obiettivi", d.finances.goals.length], ["Voci salute", d.health.length],
      ["Membri famiglia", d.family.members.length], ["Attività famiglia", d.family.events.length], ["Acquisti", d.purchases.length]
    ];
    var files = countFilesIn(d) + (g ? countFilesIn(g, { photo: true }) : 0);
    if (files > 0) rows.push(["Allegati", files]);
    if (g) {
      rows.push(
        ["Veicoli (Garage)", g.vehicles.length], ["Interventi (Garage)", g.interventions.length],
        ["Rifornimenti (Garage)", g.fuel.length], ["Spese (Garage)", g.expenses.length], ["Documenti (Garage)", g.documents.length]
      );
    }
    return rows.filter(function (x) { return x[1] > 0; }).map(function (x) { return { label: x[0], count: x[1] }; });
  }
  function inspectPayload(obj) {
    var payload = parsePayload(obj);
    var from = schemaOf(payload.data);
    var d = normalize(payload.data);
    var localKey = DB && DB.settings && DB.settings.ai && typeof DB.settings.ai.apiKey === "string" ? DB.settings.ai.apiKey : "";
    d.settings.ai.apiKey = localKey;
    var g = payload.garage;
    return { db: d, garage: g, exportedAt: payload.exportedAt, counts: countPayload(d, g), schemaFrom: from, migrated: from < SCHEMA_VERSION };
  }
  async function applyPayload(inspected) {
    if (!inspected || !isObj(inspected.db)) throw new Error("Backup non valido.");
    var nextDB = normalize(inspected.db);
    var nextGarage = inspected.garage ? normalizeGarage(inspected.garage) : null;
    var A = VF.attachments;
    await flush();
    var prevDB = DB;
    var prevGarage = readGarageRaw();
    var prevGarageClone = prevGarage ? JSON.parse(JSON.stringify(prevGarage)) : null;
    var prevGarageStored = null;
    try { prevGarageStored = localStorage.getItem(GARAGE_KEY); } catch (e) {}
    if (A && typeof A.init === "function") {
      try {
        await A.init();
        await A.ensureTreeStored(nextDB);
        await A.hydrateTree(nextDB);
        if (nextGarage) {
          await A.ensureTreeStored(nextGarage, { photo: true });
          await A.hydrateTree(nextGarage, { photo: true });
        }
      } catch (e) { if (window.console && console.warn) console.warn("VitaFacile import allegati:", e); }
    }
    DB = nextDB;
    try {
      if (nextGarage) {
        VF.garageCache = nextGarage;
        try { localStorage.setItem(GARAGE_KEY, JSON.stringify(slimGarage(nextGarage))); }
        catch (e) { throw new Error("Spazio di archiviazione insufficiente per importare il Garage."); }
      }
      var saved = save();
      await flush();
      if (archiveKey) {
        if (saveFailed) throw new Error("Salvataggio dell'archivio cifrato non riuscito: spazio di archiviazione esaurito?");
      } else if (!saved) {
        throw new Error("Spazio di archiviazione insufficiente per salvare l'archivio.");
      }
    } catch (e) {
      /* Import non riuscito: ripristina lo stato precedente senza dati parziali. */
      DB = prevDB;
      VF.garageCache = prevGarageClone;
      try {
        if (prevGarageStored != null) localStorage.setItem(GARAGE_KEY, prevGarageStored);
        else localStorage.removeItem(GARAGE_KEY);
      } catch (e2) {}
      schedulePrune(600);
      throw e;
    }
    if (nextGarage && VF.views && VF.views.reloadGarage) VF.views.reloadGarage();
    schedulePrune(600);
    return DB;
  }
  function importBackup(file, password) {
    return readBackupFile(file).then(async function (obj) {
      if (isEncryptedBackup(obj)) {
        if (!password) {
          var err = new Error("Questo backup è cifrato: serve la password.");
          err.needsPassword = true;
          throw err;
        }
        obj = await decryptBackup(obj, password);
      }
      var inspected = inspectPayload(obj);
      await applyPayload(inspected);
      return DB;
    });
  }
  function resetDemo() {
    clearTimeout(pruneTimer);
    try { clearSnapshots(); } catch (e) {}
    try { localStorage.removeItem(GARAGE_KEY); } catch (e) {}
    VF.garageCache = emptyGarage();
    DB = normalize(VF.makeSeed());
    writeGaragePlain(VF.garageCache);
    save();
    if (VF.attachments && VF.attachments.clearAll) { try { VF.attachments.clearAll(); } catch (e) {} }
    if (VF.views && VF.views.reloadGarage) VF.views.reloadGarage();
  }
  function emptyDB() {
    var d = blankDefaults();
    d.profile = { nome: "", email: "", avatar: "" };
    return normalize(d);
  }
  function emptyGarage() {
    return { vehicles: [], interventions: [], fuel: [], expenses: [], documents: [], patente: { numero: "", dataRilascio: "", scadenza: "", note: "" } };
  }
  function clearAll() {
    clearTimeout(pruneTimer);
    try {
      var remove = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && (k.indexOf("vitaFacile.") === 0 || k.indexOf("garageManagerPro.") === 0)) remove.push(k);
      }
      remove.forEach(function (key) { localStorage.removeItem(key); });
    } catch (e) {}
    VF.garageCache = null;
    DB = emptyDB();
    try { localStorage.setItem(GARAGE_KEY, JSON.stringify(emptyGarage())); } catch (e) {}
    try { localStorage.setItem(LS_KEY, JSON.stringify(DB)); } catch (e) {}
    if (VF.security && VF.security.reset) VF.security.reset();
    if (VF.views && VF.views.reloadGarage) VF.views.reloadGarage();
    var p = VF.attachments && VF.attachments.clearAll ? VF.attachments.clearAll() : Promise.resolve();
    var s = clearSnapshots();
    return Promise.all([Promise.resolve(p).catch(function () {}), Promise.resolve(s).catch(function () {})]).then(function () { return DB; });
  }
  async function receiveGarage(data) {
    if (!isObj(data)) return;
    var g = normalizeGarage(data);
    if (!g) return;
    var A = VF.attachments;
    if (A && typeof A.init === "function") {
      try { await A.init(); await A.hydrateTree(g, { photo: true }); } catch (e) {}
    }
    VF.garageCache = g;
    try { localStorage.setItem(GARAGE_KEY, JSON.stringify(slimGarage(g))); } catch (e) {}
    save(true);
  }
  function setGarageCache(data) { if (data) VF.garageCache = data; }

  /* ---------- snapshot per la sync cloud cifrata (solo dati locali correnti) ---------- */
  function cloudSnapshot() {
    var data = JSON.parse(JSON.stringify(slimDB() || {}));
    var g = readGarageRaw();
    var garage = g ? JSON.parse(JSON.stringify(slimGarage(g))) : null;
    var env = readArchiveEnvelope();
    return { data: data, garage: garage, savedAt: (env && env.updatedAt) || new Date().toISOString() };
  }
  function cloudSavedAt() {
    var env = readArchiveEnvelope();
    return env && env.updatedAt ? env.updatedAt : "";
  }

  VF.store = {
    LS_KEY: LS_KEY, LS_ENC: LS_ENC, GARAGE_KEY: GARAGE_KEY, SCHEMA_VERSION: SCHEMA_VERSION,
    load: load, boot: boot, save: save, flush: flush, get: function () { return DB; },
    hydrate: hydrate, receiveGarage: receiveGarage,
    isArchiveEncrypted: isArchiveEncrypted, hasArchiveKey: hasArchiveKey, setArchiveKey: setArchiveKey,
    unlockArchive: unlockArchive, enableArchive: enableArchive, disableArchive: disableArchive,
    rekeyArchive: rekeyArchive, forget: forget, restoreGaragePlain: restoreGaragePlain,
    exportBackup: exportBackup, exportEncryptedBackup: exportEncryptedBackup, buildEncryptedBackup: buildEncryptedBackup,
    listSnapshots: listSnapshots, createSnapshot: createSnapshot, maybeAutoSnapshot: maybeAutoSnapshot, restoreSnapshot: restoreSnapshot,
    clearSnapshots: clearSnapshots, verifyArchive: verifyArchive,
    importBackup: importBackup, resetDemo: resetDemo, clearAll: clearAll,
    readBackupFile: readBackupFile, isEncryptedBackup: isEncryptedBackup, decryptBackup: decryptBackup,
    inspectPayload: inspectPayload, applyPayload: applyPayload,
    readGarage: readGarageRaw, setGarageCache: setGarageCache,
    cloudSnapshot: cloudSnapshot, cloudSavedAt: cloudSavedAt
  };
  VF.db = function () { return DB; };
  VF.save = save;
})();
