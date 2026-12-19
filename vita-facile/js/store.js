/* VitaFacile — archivio locale, backup, integrazione Garage Manager Pro */
(function () {
  "use strict";
  var VF = (window.VF = window.VF || {});
  var U = VF.util;
  var LS_KEY = "vitaFacile.v1";
  var GARAGE_KEY = "garageManagerPro.v1";
  var DB = null;
  var hydratedOnce = false, pruneTimer = null;
  var MAX_BACKUP_BYTES = 40 * 1024 * 1024;
  var BK_ITER = 150000;
  var BK_AAD = "VitaFacile:vfbackup:v1";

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

  function blankDefaults() {
    return {
      profile: { nome: "Francesco", email: "", avatar: "" },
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
    var d = blankDefaults();
    ["deadlines", "documents", "payslips", "taxDocs", "properties", "bills", "maintenance", "homeGuarantees", "homeDocs", "health", "purchases"].forEach(function (k) {
      if (!Array.isArray(db[k])) db[k] = d[k] || [];
    });
    if (!isObj(db.deadlineOverrides)) db.deadlineOverrides = {};
    if (!isObj(db.profile)) db.profile = d.profile;
    if (!isObj(db.work)) db.work = d.work; else db.work = Object.assign(d.work, db.work);
    if (!isObj(db.finances)) db.finances = d.finances;
    ["movements", "subscriptions", "loans", "budgets", "goals"].forEach(function (k) { if (!Array.isArray(db.finances[k])) db.finances[k] = []; });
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
  function load() {
    var raw = null, dirty = false;
    try { raw = localStorage.getItem(LS_KEY); } catch (e) {}
    if (!raw) { DB = normalize(VF.makeSeed()); dirty = true; }
    else {
      try { DB = normalize(JSON.parse(raw)); } catch (e) { DB = normalize(VF.makeSeed()); dirty = true; }
    }
    if (VF.sync) { try { if (VF.sync.run()) dirty = true; } catch (e) {} }
    if (dirty) save(true);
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
  function persistLocal() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(slimDB())); return true; }
    catch (e) { return false; }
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
    try { localStorage.setItem(LS_KEY, JSON.stringify(slimDB())); schedulePrune(); return true; }
    catch (e) {
      if (!silent) VF.ui.toast("Spazio di archiviazione pieno. Esporta un backup e libera spazio.", "err");
      schedulePrune();
      return false;
    }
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
      app: "VitaFacile", version: 1, exportedAt: new Date().toISOString(),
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
    if (changed) save(true);
    else persistLocal();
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
    var d = normalize(payload.data);
    var localKey = DB && DB.settings && DB.settings.ai && typeof DB.settings.ai.apiKey === "string" ? DB.settings.ai.apiKey : "";
    d.settings.ai.apiKey = localKey;
    var g = payload.garage;
    return { db: d, garage: g, exportedAt: payload.exportedAt, counts: countPayload(d, g) };
  }
  async function applyPayload(inspected) {
    if (!inspected || !isObj(inspected.db)) throw new Error("Backup non valido.");
    var nextDB = normalize(inspected.db);
    var nextGarage = inspected.garage ? normalizeGarage(inspected.garage) : null;
    var A = VF.attachments;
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
    if (nextGarage) {
      VF.garageCache = nextGarage;
      try { localStorage.setItem(GARAGE_KEY, JSON.stringify(slimGarage(nextGarage))); }
      catch (e) { throw new Error("Spazio di archiviazione insufficiente per importare il Garage."); }
    }
    save();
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
    try { localStorage.removeItem(GARAGE_KEY); } catch (e) {}
    VF.garageCache = null;
    DB = normalize(VF.makeSeed());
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
    return Promise.resolve(p).then(function () { return DB; }, function () { return DB; });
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

  VF.store = {
    LS_KEY: LS_KEY, GARAGE_KEY: GARAGE_KEY,
    load: load, save: save, get: function () { return DB; },
    hydrate: hydrate, receiveGarage: receiveGarage,
    exportBackup: exportBackup, exportEncryptedBackup: exportEncryptedBackup, buildEncryptedBackup: buildEncryptedBackup,
    importBackup: importBackup, resetDemo: resetDemo, clearAll: clearAll,
    readBackupFile: readBackupFile, isEncryptedBackup: isEncryptedBackup, decryptBackup: decryptBackup,
    inspectPayload: inspectPayload, applyPayload: applyPayload,
    readGarage: readGarageRaw, setGarageCache: setGarageCache
  };
  VF.db = function () { return DB; };
  VF.save = save;
})();
