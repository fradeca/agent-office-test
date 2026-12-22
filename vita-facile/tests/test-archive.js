/* Test automatici VitaFacile — archivio cifrato, allegati, snapshot, backup/ripristino, migrazioni. */
const fs = require("fs");
const path = require("path");
const { webcrypto } = require("crypto");
let fakeIdb;
try {
  fakeIdb = require("fake-indexeddb");
} catch (e) {
  console.error("Serve la dipendenza di sviluppo fake-indexeddb: esegui `npm install` in vita-facile/.");
  process.exit(1);
}
const { IDBFactory, IDBKeyRange } = fakeIdb;

global.window = global;
global.crypto = webcrypto;
global.btoa = (s) => Buffer.from(s, "binary").toString("base64");
global.atob = (s) => Buffer.from(s, "base64").toString("binary");
global.indexedDB = new IDBFactory();
global.IDBKeyRange = IDBKeyRange;
global.CustomEvent = global.CustomEvent || class { constructor(t) { this.type = t; } };
global.addEventListener = global.addEventListener || function () {};
global.dispatchEvent = global.dispatchEvent || function () {};

const store = new Map();
global.localStorage = {
  get length() { return store.size; },
  key(i) { return Array.from(store.keys())[i] || null; },
  getItem(k) { return store.has(k) ? store.get(k) : null; },
  setItem(k, v) { store.set(String(k), String(v)); },
  removeItem(k) { store.delete(k); },
  clear() { store.clear(); }
};

if (typeof global.FileReader === "undefined") {
  global.FileReader = class {
    readAsDataURL(blob) {
      blob.arrayBuffer().then((buf) => {
        this.result = "data:" + (blob.type || "application/octet-stream") + ";base64," + Buffer.from(buf).toString("base64");
        if (this.onload) this.onload();
      }).catch((e) => { if (this.onerror) this.onerror(e); });
    }
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buf) => { this.result = buf; if (this.onload) this.onload(); })
        .catch((e) => { if (this.onerror) this.onerror(e); });
    }
    readAsText(blob) {
      blob.text().then((t) => { this.result = t; if (this.onload) this.onload(); })
        .catch((e) => { if (this.onerror) this.onerror(e); });
    }
  };
}

const base = path.resolve(__dirname, "..");
function load(file) {
  const code = fs.readFileSync(path.join(base, "js", file), "utf8");
  // eslint-disable-next-line no-eval
  eval(code);
}

load("util.js");
global.VF.ui = { toast: function () {} };
global.VF.makeSeed = function () {
  return {
    profile: { nome: "Test", email: "", avatar: "" }, deadlines: [], documents: [],
    work: { azienda: "Azienda Test" }, payslips: [], taxDocs: [], properties: [], bills: [],
    maintenance: [], homeGuarantees: [], homeDocs: [],
    finances: { movements: [], subscriptions: [], loans: [], budgets: [], goals: [] },
    health: [], family: { members: [], events: [] }, purchases: [],
    settings: {
      widgets: { order: ["a"], hidden: [] },
      ai: { provider: "local", endpoint: "", model: "", apiKey: "sk-secret", consents: {}, consentConfirmed: false, history: [], audit: [] },
      notifications: { enabled: false, daysBefore: 15 }
    }
  };
};
load("crypto.js");
load("attachments.js");
load("store.js");

const C = global.VF.crypto, S = global.VF.store, A = global.VF.attachments;

function assert(cond, msg) { if (!cond) throw new Error("ASSERT: " + msg); }
async function rejects(promise, msg) {
  let rejected = false;
  try { await promise; } catch (e) { rejected = true; }
  assert(rejected, msg);
}

function idbGet(dbName, storeName, id) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(dbName, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(storeName)) db.createObjectStore(storeName, { keyPath: "id" });
    };
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(storeName, "readonly");
      const g = tx.objectStore(storeName).get(id);
      g.onsuccess = () => resolve(g.result);
      g.onerror = () => reject(g.error);
    };
    req.onerror = () => reject(req.error);
  });
}
function idbPut(dbName, storeName, rec) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(dbName, 1);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(storeName, "readwrite");
      tx.objectStore(storeName).put(rec);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    };
    req.onerror = () => reject(req.error);
  });
}
function flipB64(s) { return s.slice(0, -4) + (s.slice(-4) === "AAAA" ? "BBBB" : "AAAA"); }

(async () => {
  const salt = C.random(16);
  const oldKeys = await C.deriveKeys("1234", salt, 1000);
  const key = oldKeys.key;

  // 1. Dati in chiaro con allegato
  S.load();
  global.VF.db().profile.nome = "Francesco";
  global.VF.db().documents.push({ id: "d1", titolo: "Documento", attId: "att-1", fileName: "doc.pdf", fileType: "application/pdf" });
  const dataUrl = "data:application/pdf;base64," + Buffer.from("%PDF-1.4 contenuto riservato").toString("base64");
  await A.putDataUrl(dataUrl, { attId: "att-1", fileName: "doc.pdf", fileType: "application/pdf" });
  S.save();
  assert(store.has("vitaFacile.v1"), "plaintext DB presente");
  assert(!store.has("vitaFacile.archive.v1"), "nessun archivio cifrato all'inizio");

  // 2. Cifra archivio
  await S.enableArchive(key);
  assert(!store.has("vitaFacile.v1"), "plaintext DB rimosso");
  assert(store.has("vitaFacile.archive.v1"), "envelope cifrato scritto");
  assert(!store.get("vitaFacile.archive.v1").includes("Francesco"), "nessun dato in chiaro nell'envelope");

  // Verifica record allegato cifrato in IndexedDB
  const rawRec = await new Promise((resolve, reject) => {
    const req = indexedDB.open("vitaFacile.attachments", 1);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction("files", "readonly");
      const g = tx.objectStore("files").get("att-1");
      g.onsuccess = () => resolve(g.result);
      g.onerror = () => reject(g.error);
    };
    req.onerror = () => reject(req.error);
  });
  assert(rawRec && rawRec.enc === 1 && !rawRec.blob && rawRec.ct, "allegato cifrato in IDB");
  assert(Buffer.from(rawRec.ct).toString("utf8").indexOf("contenuto riservato") < 0, "contenuto allegato non in chiaro");

  // 3. Blocco: chiave in memoria azzerata, DB dimenticato
  S.forget();
  assert(S.get() === null, "DB dimenticato al blocco");
  assert(!store.has("garageManagerPro.v1"), "garage in chiaro rimosso al blocco");
  const lockedRead = await A.toDataUrl("att-1");
  assert(lockedRead === "", "allegato non leggibile da bloccato");

  // 4. Sblocco con chiave derivata dal PIN
  const k2 = await C.deriveKeys("1234", salt, 1000);
  S.setArchiveKey(k2.key);
  await S.boot();
  assert(S.get().profile.nome === "Francesco", "dati ripristinati dopo sblocco");
  const unlockedUrl = await A.toDataUrl("att-1");
  assert(unlockedUrl === dataUrl, "allegato decifrato correttamente");

  // 5. Modifica + salvataggio cifrato asincrono
  S.get().profile.nome = "Francesco 2";
  S.save();
  await S.flush();
  S.forget();
  S.setArchiveKey(k2.key);
  await S.boot();
  assert(S.get().profile.nome === "Francesco 2", "salvataggio cifrato persistito");

  // 5b. Snapshot cifrato automatico + integrità + ripristino
  const snap = await S.createSnapshot("test");
  assert(snap && snap.id, "snapshot creato");
  const snapList = await S.listSnapshots();
  assert(snapList.some(function (x) { return x.id === snap.id; }), "snapshot elencato");
  const ver = await S.verifyArchive();
  assert(ver.ok === true && ver.encrypted === true, "verifica integrità ok");
  assert(ver.attachments === 1 && ver.snapshots >= 1, "verifica include allegati e snapshot");

  // 5c. Manomissione allegato cifrato in IndexedDB
  const origAtt = await idbGet("vitaFacile.attachments", "files", "att-1");
  const badAttRec = Object.assign({}, origAtt);
  badAttRec.ct = new Uint8Array(origAtt.ct);
  badAttRec.ct[badAttRec.ct.length - 1] ^= 0xff;
  await idbPut("vitaFacile.attachments", "files", badAttRec);
  const badAttVer = await S.verifyArchive();
  assert(badAttVer.ok === false && badAttVer.attachmentsFailed === 1, "manomissione allegato rilevata");
  const attCheck = await A.verifyAll();
  assert(attCheck.ok === false && attCheck.failed === 1 && attCheck.total === 1, "verifyAll allegati rileva record manomesso");
  await idbPut("vitaFacile.attachments", "files", origAtt);
  assert((await S.verifyArchive()).ok === true, "integrità ok dopo ripristino allegato");

  // 5d. Manomissione snapshot cifrato
  const origSnap = await idbGet("vitaFacile.snapshots", "snapshots", snap.id);
  const badSnap = Object.assign({}, origSnap, { ct: flipB64(origSnap.ct) });
  await idbPut("vitaFacile.snapshots", "snapshots", badSnap);
  const badSnapVer = await S.verifyArchive();
  assert(badSnapVer.ok === false && badSnapVer.snapshotsFailed === 1, "manomissione snapshot rilevata");
  await idbPut("vitaFacile.snapshots", "snapshots", origSnap);
  assert((await S.verifyArchive()).ok === true, "integrità ok dopo ripristino snapshot");

  S.get().profile.nome = "Modificato dopo snapshot";
  S.save(); await S.flush();
  await S.restoreSnapshot(snap.id);
  await S.flush();
  assert(S.get().profile.nome === "Francesco 2", "snapshot ripristinato");
  // manomissione envelope: integrità non valida
  const originalEnvRaw = store.get("vitaFacile.archive.v1");
  const envRaw = JSON.parse(originalEnvRaw);
  envRaw.ct = envRaw.ct.slice(0, -4) + (envRaw.ct.slice(-4) === "AAAA" ? "BBBB" : "AAAA");
  store.set("vitaFacile.archive.v1", JSON.stringify(envRaw));
  const badVer = await S.verifyArchive();
  assert(badVer.ok === false, "manomissione rilevata da verifica integrità");
  // ripristina envelope valido
  store.set("vitaFacile.archive.v1", originalEnvRaw);
  const verAgain = await S.verifyArchive();
  assert(verAgain.ok === true, "integrità ok dopo ripristino envelope");

  // 6. Cambio PIN/chiave (rekey)
  const k3 = await C.deriveKeys("9876", salt, 1000);
  await S.rekeyArchive(k2.key, k3.key);
  S.forget();
  S.setArchiveKey(k3.key);
  await S.boot();
  assert(S.get().profile.nome === "Francesco 2", "dati leggibili con nuova chiave");
  const url3 = await A.toDataUrl("att-1");
  assert(url3 === dataUrl, "allegato leggibile con nuova chiave");
  assert((await S.verifyArchive()).ok === true, "snapshot e allegati ri-cifrati dopo rekey");

  // Vecchia chiave non deve più decifrare l'envelope
  S.forget();
  S.setArchiveKey(k2.key);
  let oldKeyFails = false;
  try { await S.boot(); } catch (e) { oldKeyFails = true; }
  assert(oldKeyFails, "vecchia chiave rifiutata dopo rekey");

  // 7. Rimozione cifratura
  S.setArchiveKey(k3.key);
  await S.boot();
  await S.disableArchive();
  assert(store.has("vitaFacile.v1"), "DB in chiaro riscritto");
  assert(!store.has("vitaFacile.archive.v1"), "envelope rimosso");
  const rawRec2 = await new Promise((resolve, reject) => {
    const req = indexedDB.open("vitaFacile.attachments", 1);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction("files", "readonly");
      const g = tx.objectStore("files").get("att-1");
      g.onsuccess = () => resolve(g.result);
      g.onerror = () => reject(g.error);
    };
    req.onerror = () => reject(req.error);
  });
  assert(rawRec2 && rawRec2.blob && !rawRec2.enc, "allegato tornato in chiaro");
  const url4 = await A.toDataUrl("att-1");
  assert(url4 === dataUrl, "allegato leggibile in chiaro");

  // 8. Migrazione schema dati versionata
  S.forget();
  localStorage.setItem(S.LS_KEY, JSON.stringify({ version: 1, profile: { nome: "Vecchio" }, deadlines: [] }));
  S.load();
  assert(S.get().schemaVersion === S.SCHEMA_VERSION, "dati v1 migrati allo schema corrente");
  assert(Array.isArray(S.get().documents) && S.get().finances && Array.isArray(S.get().finances.subscriptions), "campi mancanti aggiunti dalla migrazione");
  const migratedRaw = JSON.parse(localStorage.getItem(S.LS_KEY));
  assert(migratedRaw.schemaVersion === S.SCHEMA_VERSION, "schema aggiornato persistito");

  // Schema futuro rifiutato senza sovrascrivere i dati
  S.forget();
  const futureRaw = JSON.stringify({ schemaVersion: 99, profile: { nome: "Futuro" }, deadlines: [] });
  localStorage.setItem(S.LS_KEY, futureRaw);
  let futureRejected = false;
  try { S.load(); } catch (e) { futureRejected = /versione più recente/i.test(e.message); }
  assert(futureRejected, "schema locale futuro rifiutato");
  assert(localStorage.getItem(S.LS_KEY) === futureRaw, "dati schema futuro non sovrascritti");

  // Dati locali danneggiati: errore esplicito, nessuna sovrascrittura silenziosa
  S.forget();
  const corruptRaw = "{dati non validi";
  localStorage.setItem(S.LS_KEY, corruptRaw);
  let corruptRejected = false;
  try { S.load(); } catch (e) { corruptRejected = /non sono leggibili/i.test(e.message); }
  assert(corruptRejected, "dati locali danneggiati segnalati");
  assert(localStorage.getItem(S.LS_KEY) === corruptRaw, "dati locali danneggiati non sovrascritti");
  S.forget();
  localStorage.removeItem(S.LS_KEY);
  S.load();

  // 9. Backup cifrato: export, password errata, manomissione, ripristino su dispositivo pulito
  S.forget();
  localStorage.removeItem(S.LS_KEY);
  S.load();
  S.get().profile.nome = "Backup Test";
  const bkDataUrl = "data:application/pdf;base64," + Buffer.from("%PDF-1.4 backup segreto").toString("base64");
  S.get().documents.push({ id: "d-bk", titolo: "Documento backup", attId: "att-bk", fileName: "bk.pdf", fileType: "application/pdf", dataUrl: bkDataUrl });
  await A.putDataUrl(bkDataUrl, { attId: "att-bk", fileName: "bk.pdf", fileType: "application/pdf" });
  S.get().settings.ai.apiKey = "sk-locale-segreta";
  S.setGarageCache({ vehicles: [{ id: "v-bk", marca: "Fiat", nome: "Panda" }], interventions: [], fuel: [], expenses: [], documents: [], patente: { numero: "", dataRilascio: "", scadenza: "", note: "" } });
  S.save(); await S.flush();

  const backupJson = await S.buildEncryptedBackup("password-backup-1");
  const bkEnv = JSON.parse(backupJson);
  assert(bkEnv.format === "vfbackup" && bkEnv.encryption && bkEnv.ciphertext, "backup cifrato valido");
  assert(!backupJson.includes("Backup Test") && !backupJson.includes("backup segreto"), "backup cifrato non espone dati");
  await rejects(S.decryptBackup(bkEnv, "password-sbagliata"), "password backup errata rifiutata");
  const badEnv = JSON.parse(backupJson);
  badEnv.ciphertext = flipB64(badEnv.ciphertext);
  await rejects(S.decryptBackup(badEnv, "password-backup-1"), "backup cifrato manomesso rifiutato");

  S.forget();
  localStorage.clear();
  await A.clearAll();
  S.load();
  assert(S.get().profile.nome !== "Backup Test", "dispositivo pulito");
  await rejects(S.importBackup(new Blob([backupJson], { type: "application/json" }), "sbagliata"), "import con password errata rifiutato");
  assert(S.get().profile.nome !== "Backup Test", "stato invariato dopo import fallito");
  await S.importBackup(new Blob([backupJson], { type: "application/json" }), "password-backup-1");
  assert(S.get().profile.nome === "Backup Test", "backup ripristinato su dispositivo pulito");
  assert(S.get().documents.some(function (d) { return d.id === "d-bk" && d.attId === "att-bk"; }), "documento con allegato ripristinato");
  assert((await A.toDataUrl("att-bk")) === bkDataUrl, "allegato ripristinato e leggibile");
  assert(S.readGarage() && S.readGarage().vehicles.some(function (v) { return v.id === "v-bk"; }), "garage ripristinato");
  assert(S.get().settings.ai.apiKey === "sk-secret", "API key locale preservata all'import");

  // Backup vecchio (senza schemaVersion) migrato automaticamente
  const oldBackup = { app: "VitaFacile", version: 1, exportedAt: "2024-01-01T00:00:00.000Z", data: { version: 1, profile: { nome: "Da backup vecchio" }, deadlines: [] } };
  const inspectedOld = S.inspectPayload(oldBackup);
  assert(inspectedOld.migrated === true && inspectedOld.db.schemaVersion === S.SCHEMA_VERSION, "backup vecchio rilevato e migrato");
  await S.applyPayload(inspectedOld);
  assert(S.get().profile.nome === "Da backup vecchio" && S.get().schemaVersion === S.SCHEMA_VERSION, "backup vecchio importato con schema aggiornato");
  assert(S.get().settings.ai.apiKey === "sk-secret", "API key preservata dopo migrazione backup");

  // Backup con schema futuro rifiutato
  let futureBk = false;
  try { S.inspectPayload({ app: "VitaFacile", version: 1, schemaVersion: 99, data: { profile: { nome: "X" } } }); } catch (e) { futureBk = /versione più recente/i.test(e.message); }
  assert(futureBk, "backup con schema futuro rifiutato");

  // 10. Import interrotto in chiaro: rollback completo
  const beforeDB = S.get().profile.nome;
  const beforeRaw = localStorage.getItem(S.LS_KEY);
  const inspectedBroken = S.inspectPayload({ app: "VitaFacile", version: 1, data: { profile: { nome: "Import interrotto" }, deadlines: [] } });
  const origSetItem = localStorage.setItem.bind(localStorage);
  localStorage.setItem = function (k, v) { if (k === S.LS_KEY) throw new Error("QuotaExceededError"); return origSetItem(k, v); };
  let failedImport = false;
  try { await S.applyPayload(inspectedBroken); } catch (e) { failedImport = /Spazio di archiviazione/.test(e.message); }
  localStorage.setItem = origSetItem;
  assert(failedImport, "import in chiaro fallito per spazio esaurito");
  assert(S.get().profile.nome === beforeDB, "dati in memoria ripristinati dopo import fallito");
  assert(localStorage.getItem(S.LS_KEY) === beforeRaw, "dati su disco invariati dopo import fallito");

  // 11. Import in archivio cifrato: rollback su errore e import valido
  const encKey = (await C.deriveKeys("pin-test", salt, 1000)).key;
  await S.enableArchive(encKey);
  assert(store.has(S.LS_ENC), "archivio cifrato attivo");
  const beforeEncDB = S.get().profile.nome;
  const inspectedEnc = S.inspectPayload({ app: "VitaFacile", version: 1, data: { profile: { nome: "Import cifrato" }, deadlines: [] } });
  const origSet2 = localStorage.setItem.bind(localStorage);
  localStorage.setItem = function (k, v) { if (k === S.LS_ENC) throw new Error("QuotaExceededError"); return origSet2(k, v); };
  let encImportFailed = false;
  try { await S.applyPayload(inspectedEnc); } catch (e) { encImportFailed = true; }
  localStorage.setItem = origSet2;
  assert(encImportFailed, "import in archivio cifrato fallito per spazio esaurito");
  assert(S.get().profile.nome === beforeEncDB, "dati cifrati ripristinati dopo errore");
  S.save(); await S.flush();
  const inspectedOk = S.inspectPayload({ app: "VitaFacile", version: 1, data: { profile: { nome: "Import cifrato ok" }, deadlines: [] } });
  await S.applyPayload(inspectedOk);
  assert(S.get().profile.nome === "Import cifrato ok", "import cifrato riuscito");
  assert(!localStorage.getItem(S.LS_ENC).includes("Import cifrato ok"), "import cifrato non in chiaro");
  assert((await S.verifyArchive()).ok === true, "integrità valida dopo import cifrato");

  console.log("OK archivio: cifratura, allegati, blocco, sblocco, salvataggio, snapshot, integrità allegati/snapshot, rekey, rimozione cifratura, migrazioni, backup cifrato e ripristino, rollback import");
})().catch((e) => { console.error("FAIL", e); process.exit(1); });
