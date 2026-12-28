/* VitaFacile — allegati su IndexedDB (blob), idratazione trasparente, spazio usato */
(function () {
  "use strict";
  var VF = (window.VF = window.VF || {});
  var DB_NAME = "vitaFacile.attachments";
  var STORE = "files";
  var DB_VER = 1;
  var MAX_IMAGE_DIM = 1500;
  var MAX_IMAGE_BYTES = 1200000;

  var dbPromise = null, failed = false, initPromise = null;
  var known = {};              /* id già presenti in IndexedDB */
  var pending = {};            /* id creati in questa sessione e non ancora salvati in una scheda */
  var mem = {};                /* id -> {dataUrl,fileName,fileType,size} */
  var loading = {};            /* id -> Promise record */
  var dataUrlToId = new Map();
  var key = null;              /* chiave AES-GCM di sessione (null = archivio in chiaro) */
  var AAD = "VitaFacile:attachment:v1";
  var failedToast = false;

  function hasIDB() { return typeof window.indexedDB !== "undefined" && window.indexedDB !== null; }
  function setKey(k) { key = k || null; }
  function hasKey() { return !!key; }
  function cryptoOK() { return !!(VF.crypto && VF.crypto.available && VF.crypto.available()); }
  function blobBytes(blob) {
    if (blob && typeof blob.arrayBuffer === "function") return blob.arrayBuffer().then(function (b) { return new Uint8Array(b); });
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(new Uint8Array(r.result)); };
      r.onerror = function () { reject(new Error("Impossibile leggere l'allegato.")); };
      r.readAsArrayBuffer(blob);
    });
  }
  async function encryptBlob(blob, k) {
    var bytes = await blobBytes(blob);
    var enc = await VF.crypto.encryptBytes(k || key, bytes, AAD);
    return { iv: enc.iv, ct: VF.crypto.unb64(enc.ct) };
  }
  async function decryptRecord(rec) {
    if (!rec || !rec.enc) return rec;
    if (!key) throw new Error("Archivio bloccato.");
    var bytes = await VF.crypto.decryptBytes(key, rec.iv, VF.crypto.b64(rec.ct), AAD);
    rec.blob = new Blob([bytes], { type: rec.fileType || "application/octet-stream" });
    return rec;
  }
  function newId() { return "att-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10); }

  function openDB() {
    if (!hasIDB() || failed) return Promise.resolve(null);
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve) {
      var done = false;
      function fail() { if (done) return; done = true; failed = true; resolve(null); }
      var req;
      try { req = window.indexedDB.open(DB_NAME, DB_VER); } catch (e) { fail(); return; }
      req.onupgradeneeded = function () {
        var db = req.result;
        try { if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" }); } catch (e) {}
      };
      req.onsuccess = function () { if (done) return; done = true; resolve(req.result); };
      req.onerror = function () { fail(); };
      req.onblocked = function () { fail(); };
      setTimeout(function () { if (!done) fail(); }, 8000);
    });
    return dbPromise;
  }

  function withStore(mode, fn) {
    return openDB().then(function (db) {
      if (!db) return null;
      return new Promise(function (resolve, reject) {
        var tx;
        try { tx = db.transaction(STORE, mode); } catch (e) { reject(e); return; }
        var st = tx.objectStore(STORE);
        var out;
        try { out = fn(st, tx); } catch (e) { try { tx.abort(); } catch (e2) {} reject(e); return; }
        tx.oncomplete = function () { resolve(out && out.result !== undefined ? out.result : out); };
        tx.onerror = function () { reject((tx.error && new Error("Impossibile leggere o salvare gli allegati.")) || new Error("Errore archivio allegati.")); };
        tx.onabort = function () { reject(tx.error || new Error("Operazione sugli allegati annullata.")); };
      });
    });
  }

  function init() {
    if (initPromise) return initPromise;
    initPromise = openDB().then(function (db) {
      if (!db) return false;
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(STORE, "readonly");
          var req = tx.objectStore(STORE).getAllKeys();
          req.onsuccess = function () {
            (req.result || []).forEach(function (id) { if (typeof id === "string") known[id] = true; });
            resolve(true);
          };
          req.onerror = function () { resolve(true); };
        } catch (e) { resolve(true); }
      });
    }).catch(function () { failed = true; return false; });
    return initPromise;
  }

  function persistent() { return hasIDB() && !failed; }

  function dataUrlParts(dataUrl) {
    var m = /^data:([^;,]*)(;base64)?,([\s\S]*)$/i.exec(String(dataUrl || ""));
    if (!m) return null;
    return { mime: (m[1] || "application/octet-stream").trim(), base64: !!m[2], body: m[3] || "" };
  }
  function dataUrlToBlob(dataUrl) {
    var p = dataUrlParts(dataUrl);
    if (!p) throw new Error("Allegato non valido.");
    if (p.base64) {
      var bin = atob(p.body.replace(/\s+/g, ""));
      var u8 = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      return new Blob([u8], { type: p.mime });
    }
    try { return new Blob([decodeURIComponent(p.body)], { type: p.mime }); }
    catch (e) { return new Blob([p.body], { type: p.mime }); }
  }
  function dataUrlSize(dataUrl) {
    var p = dataUrlParts(dataUrl);
    if (!p) return 0;
    if (!p.base64) return p.body.length;
    var len = p.body.replace(/\s+/g, "").length;
    var pad = /==$/.test(p.body) ? 2 : /=$/.test(p.body) ? 1 : 0;
    return Math.max(0, Math.round(len * 0.75) - pad);
  }
  function dataUrlMime(dataUrl) { var p = dataUrlParts(dataUrl); return p ? p.mime : ""; }
  function blobToDataUrl(blob) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(String(r.result || "")); };
      r.onerror = function () { reject(new Error("Impossibile leggere l'allegato archiviato.")); };
      r.readAsDataURL(blob);
    });
  }
  function readBlobAsDataUrl(blob) { return blobToDataUrl(blob); }

  function spaceCheck(size) {
    try {
      if (!navigator.storage || !navigator.storage.estimate) return Promise.resolve();
      return navigator.storage.estimate().then(function (est) {
        if (!est || !(est.quota > 0) || typeof est.usage !== "number") return;
        var remaining = est.quota - est.usage;
        if (size > 0 && remaining < size + 512 * 1024) {
          throw new Error("Spazio di archiviazione quasi esaurito. Esporta un backup e libera spazio prima di caricare altri file.");
        }
      }).catch(function (err) {
        if (err && /Spazio di archiviazione/.test(err.message || "")) throw err;
      });
    } catch (e) { return Promise.resolve(); }
  }

  function remember(dataUrl, attId, meta) {
    if (!dataUrl || !attId) return;
    try { dataUrlToId.set(dataUrl, attId); } catch (e) {}
    if (!mem[attId]) mem[attId] = { fileName: (meta && meta.fileName) || "allegato", fileType: (meta && meta.fileType) || dataUrlMime(dataUrl) || "application/octet-stream", size: (meta && meta.size) || dataUrlSize(dataUrl) };
    mem[attId].dataUrl = dataUrl;
  }
  function lookupDataUrl(dataUrl) {
    try { return dataUrlToId.get(dataUrl) || null; } catch (e) { return null; }
  }

  function putBlob(blob, meta) {
    meta = meta || {};
    var id = meta.attId || newId();
    var fileName = meta.fileName || (blob && blob.name) || "allegato";
    var fileType = meta.fileType || (blob && blob.type) || "application/octet-stream";
    var size = (blob && blob.size) || meta.size || 0;
    var result = { attId: id, fileName: fileName, fileType: fileType, size: size };
    if (!blob) return Promise.resolve(result);
    return init().then(function () {
      return Promise.all([openDB(), spaceCheck(size)]);
    }).then(function (arr) {
      var db = arr[0];
      if (!db) return { attId: "", fileName: fileName, fileType: fileType, size: size };
      var createdAt = new Date().toISOString();
      var prep = key
        ? encryptBlob(blob, key).then(function (enc) {
            return { id: id, fileName: fileName, fileType: fileType, size: size, enc: 1, iv: enc.iv, ct: enc.ct, createdAt: createdAt };
          })
        : Promise.resolve({ id: id, fileName: fileName, fileType: fileType, size: size, blob: blob, createdAt: createdAt });
      return prep.then(function (rec) {
        return new Promise(function (resolve, reject) {
          var tx;
          try { tx = db.transaction(STORE, "readwrite"); } catch (e) { reject(e); return; }
          tx.objectStore(STORE).put(rec);
          tx.oncomplete = function () {
            known[id] = true;
            pending[id] = Date.now();
            if (!mem[id]) mem[id] = { fileName: fileName, fileType: fileType, size: size };
            try { window.dispatchEvent(new CustomEvent("vf-attachment-stored")); } catch (e) {}
            resolve(result);
          };
          tx.onerror = function () { reject(new Error("Impossibile salvare l'allegato sul dispositivo.")); };
          tx.onabort = function () { reject(new Error("Salvataggio allegato non riuscito (spazio esaurito?).")); };
        });
      });
    }).catch(function (err) {
      if (err && /Spazio di archiviazione/.test(err.message || "")) throw err;
      if (!failedToast) {
        failedToast = true;
        try { if (VF.ui && VF.ui.toast) VF.ui.toast("Impossibile archiviare l'allegato sul dispositivo: resta collegato alla scheda. Controlla lo spazio libero.", "err"); } catch (e) {}
      }
      return { attId: "", fileName: fileName, fileType: fileType, size: size };
    });
  }

  function putDataUrl(dataUrl, meta) {
    meta = meta || {};
    if (!/^data:/i.test(String(dataUrl || ""))) return Promise.resolve({ attId: "", fileName: meta.fileName || "", fileType: meta.fileType || "", size: 0, dataUrl: dataUrl || "" });
    var id = meta.attId || newId();
    var mime = meta.fileType || dataUrlMime(dataUrl) || "application/octet-stream";
    var fileName = meta.fileName || "allegato";
    var size = meta.size || dataUrlSize(dataUrl);
    if (known[id]) {
      remember(dataUrl, id, { fileName: fileName, fileType: mime, size: size });
      return Promise.resolve({ attId: id, fileName: fileName, fileType: mime, size: size, dataUrl: dataUrl });
    }
    var blob;
    try { blob = dataUrlToBlob(dataUrl); } catch (e) { return Promise.resolve({ attId: "", fileName: fileName, fileType: mime, size: size, dataUrl: dataUrl }); }
    return putBlob(blob, { attId: id, fileName: fileName, fileType: mime, size: size }).then(function (res) {
      if (res.attId) remember(dataUrl, res.attId, res);
      return { attId: res.attId, fileName: res.fileName, fileType: res.fileType, size: res.size, dataUrl: dataUrl };
    });
  }

  function loadRecord(id) {
    if (!id) return Promise.resolve(null);
    if (loading[id]) return loading[id];
    loading[id] = init().then(function () {
      return withStore("readonly", function (st) { var o = {}; var r = st.get(id); r.onsuccess = function () { o.result = r.result || null; }; return o; });
    }).then(function (rec) {
      if (!rec) { delete loading[id]; return null; }
      if (rec.enc && !key) { delete loading[id]; return null; }
      return decryptRecord(rec).then(function (dec) { delete loading[id]; return dec; });
    }).then(function (rec) {
      if (rec && rec.id) {
        known[id] = true;
        mem[id] = { fileName: rec.fileName || (mem[id] && mem[id].fileName) || "allegato", fileType: rec.fileType || "application/octet-stream", size: rec.size || (rec.blob && rec.blob.size) || 0, dataUrl: mem[id] && mem[id].dataUrl };
      }
      return rec || null;
    }).catch(function () { delete loading[id]; return null; });
    return loading[id];
  }

  function toDataUrl(id) {
    if (!id) return Promise.resolve("");
    if (mem[id] && mem[id].dataUrl) return Promise.resolve(mem[id].dataUrl);
    return loadRecord(id).then(function (rec) {
      if (!rec || !rec.blob) return "";
      return blobToDataUrl(rec.blob).then(function (dataUrl) {
        if (mem[id]) mem[id].dataUrl = dataUrl; else mem[id] = { fileName: rec.fileName || "allegato", fileType: rec.fileType || "application/octet-stream", size: rec.size || 0, dataUrl: dataUrl };
        remember(dataUrl, id, mem[id]);
        return dataUrl;
      });
    }).catch(function () { return ""; });
  }

  function get(id) {
    if (!id) return Promise.resolve(null);
    return loadRecord(id).then(function (rec) {
      if (!rec) return null;
      if (mem[id] && mem[id].dataUrl) return Object.assign({}, rec, mem[id]);
      return toDataUrl(id).then(function (dataUrl) {
        return { id: id, fileName: rec.fileName, fileType: rec.fileType, size: rec.size || 0, blob: rec.blob, dataUrl: dataUrl };
      });
    });
  }

  function collectObjects(root) {
    var list = [], seen = [];
    function walk(v, depth) {
      if (!v || typeof v !== "object" || depth > 45) return;
      if (seen.indexOf(v) >= 0) return;
      seen.push(v);
      if (Array.isArray(v)) { for (var i = 0; i < v.length && i < 20000; i++) walk(v[i], depth + 1); return; }
      if (Object.prototype.toString.call(v) !== "[object Object]") return;
      list.push(v);
      var keys = Object.keys(v);
      for (var j = 0; j < keys.length; j++) {
        var k = keys[j];
        if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
        if (k === "blob" || k === "dataUrl" || k === "foto") continue;
        walk(v[k], depth + 1);
      }
    }
    walk(root, 0);
    return list;
  }

  async function hydrateField(obj, idKey, urlKey, opts) {
    opts = opts || {};
    var id = typeof obj[idKey] === "string" ? obj[idKey] : "";
    var url = typeof obj[urlKey] === "string" ? obj[urlKey] : "";
    var isData = /^data:/i.test(url);
    var migrated = false;
    if (id) {
      if (isData) {
        if (!known[id]) {
          var meta = { attId: id, fileName: obj.fileName || (urlKey === "foto" ? "foto-veicolo" : "allegato"), fileType: obj.fileType || dataUrlMime(url) || "application/octet-stream" };
          var res = await putDataUrl(url, meta);
          if (!res.attId) { delete obj[idKey]; return false; }
          migrated = true;
        } else {
          remember(url, id, { fileName: obj.fileName || (urlKey === "foto" ? "foto-veicolo" : "allegato"), fileType: obj.fileType || dataUrlMime(url), size: obj.size || dataUrlSize(url) });
        }
        return migrated;
      }
      var cached = mem[id] && mem[id].dataUrl;
      var dataUrl = cached || await toDataUrl(id);
      if (dataUrl) {
        obj[urlKey] = dataUrl;
        if (urlKey === "dataUrl") {
          if (!obj.fileName && mem[id] && mem[id].fileName) obj.fileName = mem[id].fileName;
          if (!obj.fileType && mem[id] && mem[id].fileType) obj.fileType = mem[id].fileType;
          if (obj.size == null && mem[id] && mem[id].size != null) obj.size = mem[id].size;
        }
      }
      return false;
    }
    if (isData && (urlKey !== "foto" || opts.photo)) {
      var newIdForAtt = newId();
      obj[idKey] = newIdForAtt;
      var stored = await putDataUrl(url, { attId: newIdForAtt, fileName: obj.fileName || (urlKey === "foto" ? "foto-veicolo" : "allegato"), fileType: obj.fileType || dataUrlMime(url), size: obj.size || dataUrlSize(url) });
      if (!stored.attId) { delete obj[idKey]; return false; }
      migrated = true;
      if (urlKey === "dataUrl") {
        if (!obj.fileType && stored.fileType) obj.fileType = stored.fileType;
        if (obj.size == null) obj.size = stored.size;
        if (!obj.fileName && stored.fileName) obj.fileName = stored.fileName;
      }
      return migrated;
    }
    return false;
  }

  async function hydrateTree(root, opts) {
    opts = opts || {};
    if (!root || typeof root !== "object") return { migrated: false, hydrated: false };
    await init();
    if (!persistent()) return { migrated: false, hydrated: false };
    var list = collectObjects(root);
    var migrated = false, hydrated = false;
    for (var i = 0; i < list.length; i++) {
      var o = list[i];
      var hadUrl = typeof o.dataUrl === "string" && /^data:/i.test(o.dataUrl);
      var hadIdNoUrl = typeof o.attId === "string" && o.attId && !hadUrl;
      var m1 = await hydrateField(o, "attId", "dataUrl", opts);
      if (m1) migrated = true;
      if (hadIdNoUrl) {
        var m1b = typeof o.dataUrl === "string" && o.dataUrl.indexOf("data:") === 0;
        if (m1b) hydrated = true;
      }
      if (opts.photo) {
        var hadFotoIdNoUrl = typeof o.fotoAttId === "string" && o.fotoAttId && !(typeof o.foto === "string" && /^data:/i.test(o.foto));
        var m2 = await hydrateField(o, "fotoAttId", "foto", opts);
        if (m2) migrated = true;
        if (hadFotoIdNoUrl && typeof o.foto === "string" && /^data:/i.test(o.foto)) hydrated = true;
      }
    }
    return { migrated: migrated, hydrated: hydrated };
  }

  async function ensureTreeStored(root, opts) {
    /* Salva in IndexedDB eventuali dataUrl non ancora archiviati, senza rimuoverli dalla copia in memoria. */
    opts = opts || {};
    if (!root || typeof root !== "object") return { migrated: false };
    await init();
    if (!persistent()) return { migrated: false };
    var list = collectObjects(root), migrated = false;
    for (var i = 0; i < list.length; i++) {
      var o = list[i];
      if (typeof o.dataUrl === "string" && /^data:/i.test(o.dataUrl) && !(o.attId && known[o.attId])) {
        if (!o.attId || !known[o.attId]) {
          var id = o.attId || newId();
          if (!o.attId) o.attId = id;
          var res = await putDataUrl(o.dataUrl, { attId: id, fileName: o.fileName || "allegato", fileType: o.fileType || dataUrlMime(o.dataUrl), size: o.size || dataUrlSize(o.dataUrl) });
          if (res.attId) migrated = true; else delete o.attId;
        }
      }
      if (opts.photo && typeof o.foto === "string" && /^data:/i.test(o.foto) && !(o.fotoAttId && known[o.fotoAttId])) {
        var fid = o.fotoAttId || newId();
        var hadFid = !!o.fotoAttId;
        if (!o.fotoAttId) o.fotoAttId = fid;
        var fres = await putDataUrl(o.foto, { attId: fid, fileName: "foto-veicolo", fileType: dataUrlMime(o.foto) || "image/jpeg", size: dataUrlSize(o.foto) });
        if (fres.attId) migrated = true; else { if (!hadFid) delete o.fotoAttId; }
      }
    }
    return { migrated: migrated };
  }

  function slimTree(root, opts) {
    opts = opts || {};
    function clone(v, depth) {
      if (v === null) return null;
      var t = typeof v;
      if (t !== "object") return v;
      if (depth > 45) return undefined;
      if (Array.isArray(v)) {
        var arr = [];
        for (var i = 0; i < v.length && i < 20000; i++) {
          var x = clone(v[i], depth + 1);
          if (x !== undefined) arr.push(x);
        }
        return arr;
      }
      if (Object.prototype.toString.call(v) !== "[object Object]") return v;
      var out = {};
      var keys = Object.keys(v);
      for (var j = 0; j < keys.length; j++) {
        var k = keys[j];
        if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
        var val = v[k];
        if (k === "dataUrl" && typeof val === "string" && /^data:/i.test(val)) {
          var id = v.attId || lookupDataUrl(val);
          if (id && known[id]) {
            out.attId = id;
            var info = mem[id];
            if (info) {
              if (!v.fileType && info.fileType) out.fileType = info.fileType;
              if (v.size == null && info.size != null) out.size = info.size;
            }
            continue;
          }
        }
        if (opts.photo && k === "foto" && typeof val === "string" && /^data:/i.test(val)) {
          var fid = v.fotoAttId || lookupDataUrl(val);
          if (fid && known[fid]) { out.fotoAttId = fid; continue; }
        }
        var c = clone(val, depth + 1);
        if (c !== undefined) out[k] = c;
      }
      return out;
    }
    return clone(root, 0);
  }

  function collectIds(root, opts) {
    opts = opts || {};
    var ids = {};
    var list = collectObjects(root);
    list.forEach(function (o) {
      if (typeof o.attId === "string" && o.attId) ids[o.attId] = true;
      if (opts.photo && typeof o.fotoAttId === "string" && o.fotoAttId) ids[o.fotoAttId] = true;
      if (opts.photo && typeof o.foto === "string" && /^data:/i.test(o.foto)) { var fid = lookupDataUrl(o.foto); if (fid) ids[fid] = true; }
      if (typeof o.dataUrl === "string" && /^data:/i.test(o.dataUrl)) { var id = lookupDataUrl(o.dataUrl); if (id) ids[id] = true; }
    });
    return Object.keys(ids);
  }

  function prune(ids) {
    if (!persistent()) return Promise.resolve(0);
    var keep = {};
    (ids || []).forEach(function (id) { keep[id] = true; });
    /* Gli allegati ora collegati a una scheda non sono più "in attesa". */
    Object.keys(keep).forEach(function (id) { delete pending[id]; });
    var now = Date.now();
    var PENDING_TTL = 30 * 60 * 1000;
    return withStore("readwrite", function (st) {
      var removed = 0, req = st.openCursor();
      var handle = {};
      req.onsuccess = function () {
        var cur = req.result;
        if (!cur) { handle.result = removed; return; }
        var id = cur.key;
        var rec = cur.value || {};
        var createdAt = Date.parse(rec.createdAt || "") || 0;
        /* Periodo di grazia per upload in corso (anche da altri contesti, es. iframe Garage). */
        var recent = createdAt && (now - createdAt < 120000);
        var waiting = pending[id] && (now - pending[id] < PENDING_TTL);
        if (!keep[id] && !recent && !waiting) {
          try {
            cur.delete();
            removed++;
            delete known[id];
            delete mem[id];
            delete loading[id];
          } catch (e) {}
        }
        cur.continue();
      };
      return handle;
    }).catch(function () { return 0; });
  }

  function allIds() {
    return withStore("readonly", function (st) {
      var o = {};
      var r = st.getAllKeys();
      r.onsuccess = function () { o.result = (r.result || []).filter(function (x) { return typeof x === "string"; }); };
      return o;
    }).then(function (ids) { return ids || []; }).catch(function () { return []; });
  }
  function rawPut(rec) {
    return withStore("readwrite", function (st) { st.put(rec); return {}; });
  }
  /* Ricifra (o decifra) tutti gli allegati passando da oldKey a newKey.
     newKey null = archivio in chiaro.
     Prima prepara tutti i record in memoria (nessuna scrittura parziale se una
     decifratura fallisce), poi li scrive e in caso di errore ripristina gli originali. */
  async function rekey(oldKey, newKey) {
    if (newKey && !cryptoOK()) throw new Error("La cifratura richiede una connessione sicura (HTTPS o localhost).");
    if (!persistent()) { key = newKey || null; return 0; }
    var ids = await allIds(), prepared = [];
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i];
      var rec = await withStore("readonly", function (st) { var o = {}; var r = st.get(id); r.onsuccess = function () { o.result = r.result || null; }; return o; });
      if (!rec) continue;
      var bytes = null;
      if (rec.enc) {
        if (!oldKey) throw new Error("Impossibile leggere un allegato cifrato senza la chiave.");
        bytes = await VF.crypto.decryptBytes(oldKey, rec.iv, VF.crypto.b64(rec.ct), AAD);
      } else if (rec.blob) {
        bytes = await blobBytes(rec.blob);
      }
      var base = { id: rec.id, fileName: rec.fileName, fileType: rec.fileType, size: rec.size, createdAt: rec.createdAt };
      if (newKey) {
        if (bytes) {
          var enc = await VF.crypto.encryptBytes(newKey, bytes, AAD);
          base.enc = 1; base.iv = enc.iv; base.ct = VF.crypto.unb64(enc.ct);
        } else if (rec.enc) {
          base.enc = 1; base.iv = rec.iv; base.ct = rec.ct;
        }
      } else if (bytes) {
        base.blob = new Blob([bytes], { type: rec.fileType || "application/octet-stream" });
      }
      prepared.push({ original: rec, next: base });
    }
    var written = [];
    try {
      for (var j = 0; j < prepared.length; j++) {
        await rawPut(prepared[j].next);
        written.push(prepared[j]);
      }
    } catch (e) {
      for (var k = written.length - 1; k >= 0; k--) {
        try { await rawPut(written[k].original); } catch (e2) {}
      }
      throw e;
    }
    key = newKey || null;
    mem = {};
    loading = {};
    dataUrlToId = new Map();
    return prepared.length;
  }
  async function verifyAll() {
    var res = { ok: true, total: 0, failed: 0, errors: [] };
    if (!persistent()) return res;
    var records;
    try {
      records = await withStore("readonly", function (st) {
        var o = {};
        var r = st.getAll();
        r.onsuccess = function () { o.result = r.result || []; };
        return o;
      });
    } catch (e) {
      res.ok = false; res.failed = 1; res.errors.push("Archivio allegati non leggibile.");
      return res;
    }
    records = records || [];
    for (var i = 0; i < records.length; i++) {
      var rec = records[i];
      res.total++;
      try {
        if (!rec || typeof rec.id !== "string") throw new Error("Record allegato non valido.");
        if (rec.enc) {
          if (!key) throw new Error("Archivio bloccato.");
          if (typeof rec.iv !== "string" || !rec.ct) throw new Error("Dati cifrati mancanti.");
          await VF.crypto.decryptBytes(key, rec.iv, VF.crypto.b64(rec.ct), AAD);
        } else if (rec.blob) {
          await blobBytes(rec.blob);
        } else {
          throw new Error("Contenuto allegato mancante.");
        }
      } catch (e) {
        res.ok = false; res.failed++;
        if (res.errors.length < 5) res.errors.push(rec && rec.id ? rec.id : "sconosciuto");
      }
    }
    return res;
  }

  /* ---------- esportazione/importazione per la sync cloud cifrata ---------- */
  function metaOfRecord(rec) {
    if (!rec || typeof rec.id !== "string") return null;
    var len = rec.ct ? (rec.ct.byteLength != null ? rec.ct.byteLength : rec.ct.length || 0) : 0;
    var sig = rec.enc
      ? "e:" + String(rec.iv || "") + ":" + len + ":" + String(rec.fileName || "") + ":" + String(rec.fileType || "")
      : "p:" + (rec.blob && rec.blob.size || rec.size || 0) + ":" + String(rec.fileName || "") + ":" + String(rec.fileType || "");
    return {
      id: rec.id, fileName: rec.fileName || "allegato", fileType: rec.fileType || "application/octet-stream",
      size: rec.size || (rec.blob && rec.blob.size) || len, createdAt: rec.createdAt || "",
      enc: !!rec.enc, iv: rec.iv || "", ctLen: len, syncSig: sig
    };
  }
  async function listMeta() {
    if (!persistent()) return [];
    await init();
    var recs = await withStore("readonly", function (st) {
      var o = {}; var r = st.getAll();
      r.onsuccess = function () { o.result = r.result || []; };
      return o;
    }).catch(function () { return []; });
    return (recs || []).map(metaOfRecord).filter(Boolean);
  }
  async function exportPlain(id) {
    if (!id || !persistent()) return null;
    await init();
    var rec = await withStore("readonly", function (st) {
      var o = {}; var r = st.get(id); r.onsuccess = function () { o.result = r.result || null; };
      return o;
    });
    if (!rec) return null;
    var bytes;
    if (rec.enc) {
      if (!key) throw new Error("Archivio bloccato.");
      bytes = await VF.crypto.decryptBytes(key, rec.iv, VF.crypto.b64(rec.ct), AAD);
    } else if (rec.blob) {
      bytes = await blobBytes(rec.blob);
    } else {
      throw new Error("Contenuto allegato mancante.");
    }
    return {
      id: rec.id, fileName: rec.fileName || "allegato", fileType: rec.fileType || "application/octet-stream",
      size: rec.size || bytes.length, createdAt: rec.createdAt || new Date().toISOString(), bytes: bytes
    };
  }
  async function importPlain(item) {
    if (!item || typeof item.id !== "string" || !item.id) throw new Error("Allegato da importare non valido.");
    await init();
    if (!persistent()) throw new Error("Archivio allegati non disponibile su questo dispositivo.");
    var bytes = item.bytes instanceof Uint8Array ? item.bytes : new Uint8Array(item.bytes || []);
    var base = {
      id: item.id, fileName: item.fileName || "allegato", fileType: item.fileType || "application/octet-stream",
      size: item.size || bytes.length, createdAt: item.createdAt || new Date().toISOString()
    };
    if (key) {
      var enc = await VF.crypto.encryptBytes(key, bytes, AAD);
      base.enc = 1; base.iv = enc.iv; base.ct = VF.crypto.unb64(enc.ct);
    } else {
      base.blob = new Blob([bytes], { type: base.fileType });
    }
    await rawPut(base);
    known[base.id] = true;
    delete loading[base.id];
    mem[base.id] = { fileName: base.fileName, fileType: base.fileType, size: base.size };
    return metaOfRecord(base);
  }
  async function removeRecord(id) {
    if (!id || !persistent()) return false;
    await init();
    await withStore("readwrite", function (st) { st.delete(id); return {}; }).catch(function () {});
    delete known[id]; delete mem[id]; delete loading[id]; delete pending[id];
    return true;
  }

  function forget() {
    mem = {}; loading = {}; dataUrlToId = new Map();
  }

  async function clearAll() {
    try { await init(); } catch (e) {}
    mem = {}; known = {}; pending = {}; loading = {}; dataUrlToId = new Map();
    try {
      await withStore("readwrite", function (st) { var o = {}; st.clear(); return o; });
    } catch (e) {}
  }

  /* Registra un allegato creato in un altro contesto della stessa origine (es. iframe Garage):
     verifica che il blob esista in IndexedDB e lo marca come noto, così il salvataggio resta leggero. */
  function adopt(att) {
    if (!att || typeof att !== "object") return Promise.resolve(att || null);
    var id = typeof att.attId === "string" ? att.attId : "";
    if (!id) return Promise.resolve(att);
    var dataUrl = typeof att.dataUrl === "string" && /^data:/i.test(att.dataUrl) ? att.dataUrl : "";
    if (dataUrl) remember(dataUrl, id, att);
    if (known[id]) return Promise.resolve(att);
    if (!persistent()) return Promise.resolve(att);
    return loadRecord(id).then(function (rec) {
      if (rec && rec.id) {
        known[id] = true;
        if (!mem[id]) mem[id] = { fileName: rec.fileName || att.fileName || "allegato", fileType: rec.fileType || att.fileType || "application/octet-stream", size: rec.size || att.size || 0 };
        if (dataUrl) mem[id].dataUrl = dataUrl;
        return att;
      }
      if (!dataUrl) return att;
      return putDataUrl(dataUrl, { attId: id, fileName: att.fileName || "allegato", fileType: att.fileType || dataUrlMime(dataUrl) || "application/octet-stream", size: att.size || dataUrlSize(dataUrl) });
    }).then(function () { return att; }).catch(function () { return att; });
  }

  async function stats() {
    var s = { attachments: 0, attachmentBytes: 0, localStorageBytes: 0, usage: null, quota: null, persisted: null, available: persistent() };
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i) || "";
        if (k.indexOf("vitaFacile.") !== 0 && k.indexOf("garageManagerPro.") !== 0) continue;
        var val = localStorage.getItem(k) || "";
        s.localStorageBytes += (k.length + val.length) * 2;
      }
    } catch (e) {}
    if (persistent()) {
      try {
        var res = await withStore("readonly", function (st) {
          var o = {};
          var req = st.openCursor();
          req.onsuccess = function () {
            var cur = req.result;
            if (!cur) { o.result = true; return; }
            var v = cur.value || {};
            s.attachments++;
            s.attachmentBytes += Number(v.size) || (v.blob && v.blob.size) || 0;
            cur.continue();
          };
          return o;
        });
      } catch (e) {}
    }
    try {
      if (navigator.storage && navigator.storage.estimate) {
        var est = await navigator.storage.estimate();
        if (est) { s.usage = est.usage; s.quota = est.quota; }
      }
      if (navigator.storage && navigator.storage.persisted) s.persisted = await navigator.storage.persisted();
    } catch (e) {}
    if (s.usage == null) s.usage = s.attachmentBytes + s.localStorageBytes;
    return s;
  }

  async function requestPersistent() {
    try {
      if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist();
    } catch (e) {}
    return false;
  }

  /* ---------- compressione immagini (condivisa anche con il Garage) ---------- */
  function loadImage(dataUrl) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error("Immagine non valida.")); };
      img.src = dataUrl;
    });
  }
  async function compressImageFile(file) {
    var name = file.name || "foto";
    var raw = await blobToDataUrl(file);
    var img;
    try { img = await loadImage(raw); }
    catch (e) {
      if (/\.(heic|heif)$/i.test(name) || /heic|heif/i.test(file.type || "")) throw new Error("Formato foto HEIC non supportato dal browser: convertila in JPG o PNG.");
      if ((file.size || 0) > 6 * 1024 * 1024) throw new Error("Immagine non leggibile o troppo grande (max 6 MB): usa JPG o PNG.");
      return { dataUrl: raw, fileType: file.type || "image/*", fileName: name, size: file.size || dataUrlSize(raw) };
    }
    var w = img.naturalWidth || img.width || 1, h = img.naturalHeight || img.height || 1;
    var scale = Math.min(1, MAX_IMAGE_DIM / Math.max(w, h));
    var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
    function draw(ww, hh, q) {
      var canvas = document.createElement("canvas");
      canvas.width = ww; canvas.height = hh;
      var ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, ww, hh);
      ctx.drawImage(img, 0, 0, ww, hh);
      return canvas.toDataURL("image/jpeg", q);
    }
    var q = 0.82, out = draw(cw, ch, q);
    var guard = 0;
    while (dataUrlSize(out) > MAX_IMAGE_BYTES && guard < 4) {
      guard++;
      cw = Math.max(1, Math.round(cw * 0.82)); ch = Math.max(1, Math.round(ch * 0.82));
      q = Math.max(0.55, q - 0.08);
      out = draw(cw, ch, q);
    }
    return { dataUrl: out, fileType: "image/jpeg", fileName: name.replace(/\.[^.]+$/, ".jpg"), size: dataUrlSize(out) };
  }

  VF.attachments = {
    DB_NAME: DB_NAME, STORE: STORE,
    init: init, available: persistent,
    setKey: setKey, hasKey: hasKey, rekey: rekey, forget: forget,
    newId: newId, putBlob: putBlob, putDataUrl: putDataUrl, get: get, toDataUrl: toDataUrl,
    remember: remember, lookupDataUrl: lookupDataUrl, adopt: adopt,
    hydrateTree: hydrateTree, ensureTreeStored: ensureTreeStored, slimTree: slimTree,
    collectIds: collectIds, prune: prune, clearAll: clearAll,
    listMeta: listMeta, exportPlain: exportPlain, importPlain: importPlain, removeRecord: removeRecord,
    stats: stats, verifyAll: verifyAll, requestPersistent: requestPersistent,
    dataUrlToBlob: dataUrlToBlob, dataUrlSize: dataUrlSize, blobToDataUrl: blobToDataUrl,
    compressImageFile: compressImageFile, loadImage: loadImage, readAsDataURL: blobToDataUrl
  };
})();
