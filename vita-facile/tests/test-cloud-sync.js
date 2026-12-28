/* Test automatici VitaFacile — sync cloud cifrata end-to-end (Supabase mock).
   Verifica: cifratura client-side, envelope PBKDF2, RLS/grants, revisioni,
   conflitti, allegati, ripristino su nuovo dispositivo, chiave segreta rifiutata. */
"use strict";
const fs = require("fs");
const path = require("path");
const { webcrypto } = require("crypto");

const base = path.resolve(__dirname, "..");
function read(file) { return fs.readFileSync(path.join(base, file), "utf8"); }
function assert(cond, msg) { if (!cond) throw new Error("ASSERT: " + msg); }
async function rejects(promise, msg, matcher) {
  let err = null;
  try { await promise; } catch (e) { err = e; }
  assert(!!err, msg);
  if (matcher) assert(matcher.test(String(err && err.message || "")), msg + " (messaggio: " + (err && err.message) + ")");
  return err;
}
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
function clone(v) { return JSON.parse(JSON.stringify(v)); }
function b64(s) { return Buffer.from(s, "binary").toString("base64"); }

/* ---------- 1. Verifiche statiche: file, asset, schema, sicurezza ---------- */
const html = read("index.html");
const sw = read("sw.js");
const cfgSrc = read("js/cloud-config.js");
const schemaSrc = read("supabase/schema.sql");
const syncSrc = read("js/cloud-sync.js");
const appSrc = read("js/app.js");
const storeSrc = read("js/store.js");
const secSrc = read("js/security.js");
const attSrc = read("js/attachments.js");
const cssSrc = read("styles.css");

new (require("vm").Script)(syncSrc, { filename: "cloud-sync.js" });
assert(html.indexOf('<script src="js/cloud-config.js"></script>') > 0, "cloud-config.js incluso in index.html");
assert(html.indexOf('<script src="js/cloud-sync.js"></script>') > 0, "cloud-sync.js incluso in index.html");
assert(html.indexOf("js/security.js") < html.indexOf("js/cloud-config.js"), "cloud-config dopo security.js");
assert(html.indexOf("js/cloud-config.js") < html.indexOf("js/cloud-sync.js"), "cloud-config prima di cloud-sync");
assert(html.indexOf("js/cloud-sync.js") < html.indexOf("js/sync.js"), "cloud-sync prima di sync.js");
assert(html.indexOf("js/cloud-sync.js") < html.indexOf("js/app.js"), "cloud-sync prima di app.js");
assert(sw.includes('"js/cloud-config.js"') && sw.includes('"js/cloud-sync.js"'), "asset cloud in ASSETS del service worker");
assert(/CACHE = "vitafacile-v19"/.test(sw), "cache service worker aggiornata a v19");
const cfgKeyMatch = /key\s*:\s*"([^"]+)"/.exec(cfgSrc);
const cfgUrlMatch = /url\s*:\s*"([^"]+)"/.exec(cfgSrc);
assert(!!cfgKeyMatch && !/service_role|sb_secret_/i.test(cfgKeyMatch[1]), "nessuna chiave segreta in cloud-config.js");
assert(/VF_CLOUD_CONFIG\s*=/.test(cfgSrc) && !!cfgUrlMatch, "cloud-config espone url e chiave publishable");
assert(/^https:\/\//.test(cfgUrlMatch[1]) && /^sb_publishable_|^eyJ/.test(cfgKeyMatch[1]), "cloud-config usa HTTPS e una chiave publishable/anon");

assert(/vf_vaults/.test(schemaSrc) && /vf_vault_items/.test(schemaSrc), "schema definisce vf_vaults e vf_vault_items");
assert(/alter table public\.vf_vaults enable row level security/i.test(schemaSrc) && /alter table public\.vf_vault_items enable row level security/i.test(schemaSrc), "RLS attiva su entrambe le tabelle");
assert((schemaSrc.match(/auth\.uid\(\)\) = user_id/g) || []).length >= 2, "policy RLS legata a auth.uid() = user_id");
assert(/kind in \('archive', 'garage', 'attachment'\)/.test(schemaSrc), "kind limitato a archive/garage/attachment");
assert(/check \(char_length\(ciphertext\) > 0\)/.test(schemaSrc), "ciphertext obbligatorio");
assert(/grant select, insert, update, delete on table public\.vf_vaults to authenticated/.test(schemaSrc), "grant solo ad authenticated per vaults");
assert(/grant select, insert, update, delete on table public\.vf_vault_items to authenticated/.test(schemaSrc), "grant solo ad authenticated per items");
assert(!/grant[^;]*\bto\s+anon\b/i.test(schemaSrc), "nessun grant ad anon");
assert(/rev := old\.rev \+ 1/.test(schemaSrc), "trigger incrementa rev per conflict detection");
assert(/function isSecretKey/.test(syncSrc) && /sb_publishable_|anon/.test(cfgSrc), "cloud-sync valida e rifiuta le chiavi segrete");
assert(!/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/.test(syncSrc), "cloud-sync non contiene token hardcoded");
assert(/onLocalSave\(\)/.test(storeSrc) && /cloudSnapshot/.test(storeSrc) && /cloudSavedAt/.test(storeSrc), "store aggancia onLocalSave e cloudSnapshot");
assert(/rememberCloudMaterial|setMaterial/.test(secSrc) && /setupRecoveredVault/.test(secSrc), "security aggancia materiale cloud e setupRecoveredVault");
assert(/listMeta|exportPlain|importPlain|removeRecord/.test(attSrc), "attachments espone API sync");
assert(/VF\.cloudSync/.test(appSrc) && /cloudOpenAccount/.test(appSrc) && /cloudOpenRestore/.test(appSrc), "app integra UI sync e ripristino");
assert(/\.pill-soon/.test(cssSrc) && /\.storage-box/.test(cssSrc), "stili UI coerenti disponibili");

/* ---------- 2. Ambiente browser simulato e backend Supabase mock ---------- */
global.window = global;
Object.defineProperty(global, "crypto", { value: webcrypto, configurable: true, writable: true });
global.btoa = b64;
global.atob = (s) => Buffer.from(s, "base64").toString("binary");
if (!global.TextEncoder) global.TextEncoder = require("util").TextEncoder;
if (!global.TextDecoder) global.TextDecoder = require("util").TextDecoder;

const lsMap = new Map();
global.localStorage = {
  get length() { return lsMap.size; },
  key(i) { return Array.from(lsMap.keys())[i] || null; },
  getItem(k) { return lsMap.has(k) ? lsMap.get(k) : null; },
  setItem(k, v) { lsMap.set(String(k), String(v)); },
  removeItem(k) { lsMap.delete(k); },
  clear() { lsMap.clear(); }
};

function makeBackend() {
  const b = {
    users: new Map(), tokens: new Map(), refresh: new Map(),
    vaults: new Map(), items: new Map(), requests: [], seq: 0,
    expectedKey: "", refreshCount: 0, shortExpiryNext: false, confirmEmail: false,
    beforePatchOnce: null
  };
  b.createUser = function (email, password) {
    const id = "00000000-0000-4000-8000-" + String(++b.seq).padStart(12, "0");
    const u = { id: id, email: String(email).toLowerCase(), password: String(password) };
    b.users.set(u.email, u);
    return u;
  };
  b.issue = function (user, expiresIn) {
    const n = ++b.seq;
    const access = "access-token-" + n + "-" + Date.now();
    const refresh = "refresh-token-" + n + "-" + Date.now();
    const exp = expiresIn == null ? 3600 : expiresIn;
    b.tokens.set(access, { userId: user.id });
    b.refresh.set(refresh, { userId: user.id });
    return {
      access_token: access, refresh_token: refresh, token_type: "bearer",
      expires_in: exp, expires_at: Math.floor(Date.now() / 1000) + exp,
      user: { id: user.id, email: user.email }
    };
  };
  b.auth = function (headers) {
    const auth = (headers && (headers.Authorization || headers.authorization)) || "";
    const m = /^Bearer\s+(.+)$/i.exec(auth);
    if (!m) return null;
    const s = b.tokens.get(m[1]);
    if (!s) return null;
    const u = Array.from(b.users.values()).find((x) => x.id === s.userId);
    return u ? { user: u, token: m[1] } : null;
  };
  return b;
}
const backend = makeBackend();

function respond(status, data) {
  const text = data === undefined || data === null ? "" : (typeof data === "string" ? data : JSON.stringify(data));
  return { ok: status >= 200 && status < 300, status: status, text: async function () { return text; } };
}

async function mockFetch(url, init) {
  init = init || {};
  const u = new URL(url);
  const method = String(init.method || "GET").toUpperCase();
  const headers = init.headers || {};
  let body = null;
  if (init.body != null) {
    try { body = JSON.parse(init.body); } catch (e) { body = init.body; }
  }
  backend.requests.push({ method: method, url: String(url), path: u.pathname, search: u.search, headers: headers, body: body });
  const apikey = headers.apikey || "";
  if (!apikey) return respond(401, { message: "No API key" });
  if (apikey !== backend.expectedKey) return respond(401, { message: "Invalid API key" });
  if (String(apikey).indexOf("service_role") >= 0 || String(apikey).indexOf("sb_secret_") === 0) return respond(401, { message: "secret key rejected" });

  if (u.pathname === "/auth/v1/signup" && method === "POST") {
    const email = String(body && body.email || "").toLowerCase();
    if (backend.users.has(email)) return respond(400, { msg: "User already registered" });
    if (!body || String(body.password || "").length < 6) return respond(422, { msg: "Password should be at least 6 characters." });
    const user = backend.createUser(email, body.password);
    if (backend.confirmEmail) return respond(200, { user: { id: user.id, email: user.email }, session: null });
    const sess = backend.issue(user);
    return respond(200, Object.assign({ user: sess.user, session: sess }, sess));
  }
  if (u.pathname === "/auth/v1/token" && method === "POST") {
    const grant = u.searchParams.get("grant_type");
    if (grant === "password") {
      const email = String(body && body.email || "").toLowerCase();
      const user = backend.users.get(email);
      if (!user || user.password !== String(body.password || "")) {
        return respond(400, { error: "invalid_grant", error_description: "Invalid login credentials" });
      }
      const exp = backend.shortExpiryNext ? 5 : 3600;
      backend.shortExpiryNext = false;
      return respond(200, backend.issue(user, exp));
    }
    if (grant === "refresh_token") {
      const r = backend.refresh.get(body && body.refresh_token);
      if (!r) return respond(400, { error: "invalid_grant", error_description: "Invalid Refresh Token" });
      const user = Array.from(backend.users.values()).find((x) => x.id === r.userId);
      if (!user) return respond(400, { error: "invalid_grant", error_description: "Invalid Refresh Token" });
      backend.refresh.delete(body.refresh_token);
      backend.refreshCount++;
      return respond(200, backend.issue(user, 3600));
    }
    return respond(400, { msg: "unsupported grant" });
  }
  if (u.pathname === "/auth/v1/logout" && method === "POST") {
    const a = backend.auth(headers);
    if (a) backend.tokens.delete(a.token);
    return respond(204, null);
  }

  if (u.pathname.indexOf("/rest/v1/") === 0) {
    const a = backend.auth(headers);
    if (!a) return respond(401, { message: "JWT expired" });
    const uid = a.user.id;
    const f = {};
    u.searchParams.forEach((v, k) => {
      if (k === "select" || k === "order" || k === "on_conflict") return;
      if (String(v).indexOf("eq.") === 0) f[k] = decodeURIComponent(String(v).slice(3));
    });
    const prefer = String(headers.Prefer || headers.prefer || "");

    if (u.pathname === "/rest/v1/vf_vaults") {
      if (method === "GET") {
        if (f.user_id !== uid) return respond(200, []);
        const row = backend.vaults.get(uid);
        return respond(200, row ? [{ envelope: row.envelope, updated_at: row.updated_at }] : []);
      }
      if (method === "POST") {
        if (!body || body.user_id !== uid) return respond(403, { message: "new row violates row-level security policy for table \"vf_vaults\"" });
        const existing = backend.vaults.get(uid);
        if (existing && prefer.indexOf("resolution=merge-duplicates") < 0) return respond(409, { message: "duplicate key" });
        const row = { user_id: uid, envelope: body.envelope, updated_at: new Date().toISOString() };
        backend.vaults.set(uid, row);
        return respond(existing ? 200 : 201, [{ envelope: row.envelope, updated_at: row.updated_at }]);
      }
      return respond(405, { message: "method not allowed" });
    }

    if (u.pathname === "/rest/v1/vf_vault_items") {
      if (method === "GET") {
        const out = [];
        backend.items.forEach((row) => {
          if (row.user_id !== uid) return;
          if (f.user_id && f.user_id !== uid) return;
          if (f.kind && row.kind !== f.kind) return;
          if (f.item_id && row.item_id !== f.item_id) return;
          out.push(clone(row));
        });
        out.sort((x, y) => (x.kind + ":" + x.item_id).localeCompare(y.kind + ":" + y.item_id));
        return respond(200, out);
      }
      if (method === "POST") {
        if (!body || body.user_id !== uid) return respond(403, { message: "new row violates row-level security policy for table \"vf_vault_items\"" });
        if (["archive", "garage", "attachment"].indexOf(body.kind) < 0) return respond(400, { message: "invalid kind" });
        const key = [uid, body.kind, body.item_id].join("|");
        if (backend.items.has(key)) return respond(409, { code: "23505", message: "duplicate key value violates unique constraint" });
        const row = {
          user_id: uid, kind: body.kind, item_id: String(body.item_id), rev: 1,
          iv: body.iv, ciphertext: body.ciphertext, size: Number(body.size) || 0, updated_at: new Date().toISOString()
        };
        backend.items.set(key, row);
        return respond(201, [clone(row)]);
      }
      if (method === "PATCH") {
        const key = [uid, f.kind, f.item_id].join("|");
        const row = backend.items.get(key);
        if (backend.beforePatchOnce) {
          const hook = backend.beforePatchOnce;
          backend.beforePatchOnce = null;
          hook(row, backend);
        }
        if (!row || (f.user_id && f.user_id !== uid)) return respond(200, []);
        if (f.rev != null && Number(row.rev) !== Number(f.rev)) return respond(200, []);
        row.iv = body.iv; row.ciphertext = body.ciphertext; row.size = Number(body.size) || 0;
        row.rev = Number(row.rev) + 1; row.updated_at = new Date().toISOString();
        return respond(200, [clone(row)]);
      }
      if (method === "DELETE") {
        const key = [uid, f.kind, f.item_id].join("|");
        const row = backend.items.get(key);
        if (!row || (f.user_id && f.user_id !== uid)) return respond(200, []);
        if (f.rev != null && Number(row.rev) !== Number(f.rev)) return respond(200, []);
        backend.items.delete(key);
        return respond(200, [clone(row)]);
      }
      return respond(405, { message: "method not allowed" });
    }
    return respond(404, { message: "table not found" });
  }
  return respond(404, { message: "not found" });
}
global.fetch = mockFetch;

/* ---------- 3. Moduli locali e mock di store/allegati/sicurezza ---------- */
// eslint-disable-next-line no-eval
eval(read("js/crypto.js"));
const C = global.VF.crypto;
// eslint-disable-next-line no-eval
eval(cfgSrc);
const CFG = global.VF_CLOUD_CONFIG;
backend.expectedKey = CFG.key;

let local = null;
let attachments = new Map();
let securityEnabled = false;
let recoveredCalls = [];

function attMeta(r) {
  return {
    id: r.id, fileName: r.fileName, fileType: r.fileType, size: r.bytes.length, createdAt: r.createdAt,
    enc: true, iv: r.iv, ctLen: r.bytes.length,
    syncSig: "e:" + r.iv + ":" + r.bytes.length + ":" + r.fileName + ":" + r.fileType
  };
}
function installDevice(initial) {
  local = {
    data: clone(initial.data),
    garage: initial.garage ? clone(initial.garage) : null,
    savedAt: initial.savedAt || new Date().toISOString()
  };
  attachments = new Map();
  (initial.attachments || []).forEach((a) => {
    attachments.set(a.id, {
      id: a.id, fileName: a.fileName, fileType: a.fileType || "application/pdf",
      createdAt: a.createdAt || "2026-01-01T00:00:00.000Z", iv: a.iv || ("iv-" + a.id),
      bytes: Array.from(Buffer.from(a.text || "", "utf8"))
    });
  });
  securityEnabled = false;
  recoveredCalls = [];
  global.VF.store = {
    cloudSnapshot: function () {
      return { data: clone(local.data), garage: local.garage ? clone(local.garage) : null, savedAt: local.savedAt };
    },
    applyPayload: async function (inspected) {
      local.data = clone(inspected.db);
      local.garage = inspected.garage ? clone(inspected.garage) : null;
      local.savedAt = new Date().toISOString();
      return local.data;
    },
    clearAll: async function () { local.data = {}; local.garage = null; }
  };
  global.VF.attachments = {
    listMeta: async function () { return Array.from(attachments.values()).map(attMeta); },
    exportPlain: async function (id) {
      const r = attachments.get(id);
      if (!r) return null;
      return { id: r.id, fileName: r.fileName, fileType: r.fileType, size: r.bytes.length, createdAt: r.createdAt, bytes: new Uint8Array(r.bytes) };
    },
    importPlain: async function (item) {
      const r = {
        id: item.id, fileName: item.fileName, fileType: item.fileType,
        createdAt: item.createdAt || "2026-01-01T00:00:00.000Z", iv: "iv-" + item.id,
        bytes: Array.from(item.bytes || [])
      };
      attachments.set(r.id, r);
      return attMeta(r);
    },
    removeRecord: async function (id) { attachments.delete(id); return true; },
    clearAll: async function () { attachments.clear(); }
  };
  global.VF.views = { reloadGarage: function () {}, render: function () {} };
  global.VF.security = {
    MIN_LEN: 8,
    isEnabled: function () { return securityEnabled; },
    isLocked: function () { return false; },
    setupRecoveredVault: async function (dekRaw, pin, autoLock) {
      securityEnabled = true;
      recoveredCalls.push({ dek: Array.from(dekRaw), pin: pin, autoLock: autoLock });
      global.VF.cloudSync.setMaterial(dekRaw, pin);
      return { recoveryKey: "AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-0000-1111" };
    },
    reset: function () {
      securityEnabled = false;
      if (global.VF.cloudSync) { global.VF.cloudSync.clearMaterial(); global.VF.cloudSync.resetLocal(); }
    }
  };
}
const initialLocal = {
  data: {
    profile: { nome: "Mario Rossi", email: "mario.privato@example.test" },
    documents: [{ id: "doc-1", title: "Busta paga riservata", body: "STIPENDIO_SEGRETO_123" }],
    settings: { ai: { provider: "local", apiKey: "" } }
  },
  garage: {
    vehicles: [{ id: "v1", targa: "AB123CD", note: "GARAGE_PRIVATO_456" }],
    interventions: [], fuel: [], expenses: [], documents: [], patente: {}
  },
  savedAt: "2026-01-01T10:00:00.000Z",
  attachments: [{ id: "att-1", fileName: "busta-paga-mario.pdf", fileType: "application/pdf", text: "ALLEGATO_RISERVATO_987654321" }]
};
installDevice(initialLocal);
// eslint-disable-next-line no-eval
eval(syncSrc);
const CS = global.VF.cloudSync;
CS.init();
CS.markReady();

const EMAIL = "mario.privato@example.test";
const ACCOUNT_PW = "PasswordAccount-1";
const PASS1 = "passphrase-forte-1";
const PASS2 = "passphrase-forte-2";
const RAW_DEK = C.random(32);
const HEX_DEK = Buffer.from(RAW_DEK).toString("hex");

function itemKey(uid, kind, itemId) { return [uid, kind, itemId].join("|"); }
function itemRows() { return Array.from(backend.items.values()); }
function countWrites() {
  return backend.requests.filter((r) => r.path.indexOf("/rest/v1/") === 0 && r.method !== "GET").length;
}
function isRest(r) { return r.path.indexOf("/rest/v1/") === 0; }

async function waitForAutoSync(timeoutMs) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const s = CS.state();
    if (s.lastSyncAt && !s.syncing && itemRows().length >= 3) return true;
    await sleep(25);
  }
  return false;
}

(async () => {
  /* ---------- 4. Registrazione: sync automatica all'iscrizione ---------- */
  CS.setMaterial(RAW_DEK, PASS1);
  CS.markReady();
  const su = await CS.signUp(EMAIL, ACCOUNT_PW);
  assert(su.ok && su.signedIn === true && su.needsConfirmation === false, "registrazione crea subito la sessione");
  assert(CS.state().signedIn && CS.state().email === EMAIL, "stato account aggiornato");
  const autoOk = await waitForAutoSync(4000);
  assert(autoOk, "sync automatica avviata dopo la registrazione (nessun sync manuale)");
  assert(!CS.state().lastError, "sync automatica senza errori: " + CS.state().lastError);
  const uid1 = CS.state().userId;
  assert(/^00000000-0000-4000-8000-/.test(uid1), "user id dal token Supabase");
  CS.setAutoSync(false);
  await sleep(30);

  /* ---------- 5. Supabase contiene solo contenuti cifrati + metadati minimi ---------- */
  assert(backend.vaults.size === 1, "envelope cloud salvato in vf_vaults");
  const env1 = backend.vaults.get(uid1).envelope;
  assert(env1 && env1.v === 1 && env1.kdf === "PBKDF2-SHA256" && env1.iterations >= 10000, "envelope con KDF PBKDF2 e iterazioni");
  assert(typeof env1.salt === "string" && typeof env1.verifier === "string" && typeof env1.keyId === "string", "envelope con salt, verifier e keyId");
  assert(env1.dek && typeof env1.dek.iv === "string" && typeof env1.dek.ct === "string", "DEK avvolta nell'envelope");
  assert(!JSON.stringify(env1).includes(HEX_DEK), "envelope non contiene la DEK in chiaro");
  assert(!JSON.stringify(env1).toLowerCase().includes("mario") && !JSON.stringify(env1).includes("STIPENDIO"), "envelope senza dati personali");
  // L'envelope si apre con la passphrase giusta e non con quella sbagliata
  const ek = await C.deriveKeys(PASS1, C.unb64(env1.salt), env1.iterations);
  assert(C.constantEqual(ek.verifier, C.unb64(env1.verifier)), "verifier envelope coerente con la passphrase");
  const unwrapped = await C.unwrapRawKey(ek.key, env1.dek, "VitaFacile:cloud-envelope:v1");
  assert(Buffer.from(unwrapped).toString("hex") === HEX_DEK, "unwrap envelope restituisce la stessa DEK");
  const badKey = await C.deriveKeys("passphrase-sbagliata", C.unb64(env1.salt), env1.iterations);
  let badUnwrap = false;
  try { await C.unwrapRawKey(badKey.key, env1.dek, "VitaFacile:cloud-envelope:v1"); } catch (e) { badUnwrap = true; }
  assert(badUnwrap, "envelope non decifrabile con passphrase errata");

  const kinds = itemRows().map((r) => r.kind + ":" + r.item_id).sort();
  assert(kinds.join(",") === "archive:main,attachment:att-1,garage:main", "caricati archivio, Garage e allegati: " + kinds.join(","));
  const markers = ["STIPENDIO_SEGRETO_123", "GARAGE_PRIVATO_456", "ALLEGATO_RISERVATO_987654321", "Mario Rossi", "Busta paga riservata", "busta-paga-mario.pdf"];
  itemRows().forEach((row) => {
    assert(row.user_id === uid1, "riga associata all'utente autenticato");
    assert(row.rev === 1 && row.size > 0 && typeof row.iv === "string" && row.iv.length >= 12, "metadati minimi presenti (rev, size, iv)");
    const encJson = JSON.stringify(row);
    markers.forEach((m) => assert(!encJson.includes(m), "riga Supabase senza plaintext: " + m));
    let bin = "";
    try { bin = Buffer.from(row.ciphertext, "base64").toString("latin1"); } catch (e) {}
    markers.forEach((m) => assert(!bin.includes(m), "ciphertext decodificato senza plaintext: " + m));
  });
  const archiveRow1 = itemRows().find((r) => r.kind === "archive");
  const attachmentRow1 = itemRows().find((r) => r.kind === "attachment" && r.item_id === "att-1");
  assert(archiveRow1 && attachmentRow1, "righe archivio e allegato presenti");

  /* ---------- 6. Header, RLS e assenza di chiavi segrete nelle richieste ---------- */
  const restReqs = backend.requests.filter(isRest);
  assert(restReqs.length > 0, "richieste REST effettuate");
  restReqs.forEach((r) => {
    assert(r.headers.apikey === CFG.key, "REST usa la chiave publishable pubblica");
    assert(/^Bearer /.test(r.headers.Authorization || ""), "REST invia il token utente");
    assert(!/service_role|sb_secret_/i.test(JSON.stringify(r.headers)), "nessuna chiave segreta negli header");
    if (r.body && r.body.user_id) assert(r.body.user_id === uid1, "body con user_id coerente con l'utente");
  });
  // Il client deve sempre filtrare per user_id; il backend mock applica RLS su auth.uid()
  restReqs.forEach((r) => {
    if (r.method === "GET" || r.method === "PATCH" || r.method === "DELETE") {
      assert(/user_id=eq\./.test(r.search), "filtro user_id presente in " + r.method + " " + r.path);
    }
  });
  assert(backend.requests.some((r) => r.path === "/auth/v1/signup"), "registrazione passata da Supabase Auth");

  /* ---------- 7. Seconda sync senza modifiche: nessuna scrittura ---------- */
  const writesBefore = countWrites();
  await CS.syncNow();
  assert(countWrites() === writesBefore, "sync senza modifiche non riscrive nulla");
  assert(!CS.state().lastError, "seconda sync senza errori");

  /* ---------- 8. Modifica locale: upload incrementale con revisione ---------- */
  const archiveRev1 = archiveRow1.rev;
  const archiveCt1 = archiveRow1.ciphertext;
  local.data.documents[0].title = "Busta paga aggiornata";
  local.savedAt = "2026-02-01T10:00:00.000Z";
  local.data.profile.nome = "Mario Rossi Aggiornato";
  await CS.syncNow();
  const archiveRow2 = itemRows().find((r) => r.kind === "archive");
  assert(archiveRow2.rev === archiveRev1 + 1, "revisione incrementata sull'aggiornamento");
  assert(archiveRow2.ciphertext !== archiveCt1, "ciphertext aggiornato");
  const lastPatch = backend.requests.slice().reverse().find((r) => r.method === "PATCH" && r.path === "/rest/v1/vf_vault_items");
  assert(lastPatch && /rev=eq\.1/.test(lastPatch.search), "update condizionato dalla revisione (rev=eq.1)");
  assert(decodeURIComponent(lastPatch.search).indexOf("kind=eq.archive") >= 0, "update mirato all'archivio");
  assert(!Buffer.from(archiveRow2.ciphertext, "base64").toString("latin1").includes("Mario Rossi Aggiornato"), "nuovo contenuto cifrato");

  /* ---------- 9. Nuovo allegato + modifica Garage ---------- */
  attachments.set("att-2", {
    id: "att-2", fileName: "documento-riservato.pdf", fileType: "application/pdf",
    createdAt: "2026-02-01T10:30:00.000Z", iv: "iv-att-2",
    bytes: Array.from(Buffer.from("NUOVO_ALLEGATO_SEGRETO_555", "utf8"))
  });
  local.garage.vehicles[0].note = "GARAGE_AGGIORNATO_777";
  local.savedAt = "2026-02-01T11:00:00.000Z";
  await CS.syncNow();
  assert(itemRows().some((r) => r.kind === "attachment" && r.item_id === "att-2"), "nuovo allegato caricato cifrato");
  const garageRow = itemRows().find((r) => r.kind === "garage");
  assert(garageRow && garageRow.rev === 2, "Garage aggiornato con nuova revisione");
  assert(!Buffer.from(garageRow.ciphertext, "base64").toString("latin1").includes("GARAGE_AGGIORNATO_777"), "Garage cifrato");

  /* ---------- 10. Cambio passphrase: envelope riavvolto con la nuova passphrase ---------- */
  const envBefore = clone(env1);
  CS.onPassphraseChanged(RAW_DEK, PASS2);
  await CS.syncNow();
  CS.setAutoSync(false);
  await sleep(120);
  const envAfter = backend.vaults.get(uid1).envelope;
  assert(envAfter.salt !== envBefore.salt && envAfter.dek.ct !== envBefore.dek.ct, "envelope riavvolto dopo cambio passphrase");
  assert(envAfter.keyId === envBefore.keyId, "keyId resta legato alla stessa DEK");
  const ek2 = await C.deriveKeys(PASS2, C.unb64(envAfter.salt), envAfter.iterations);
  const unwrapped2 = await C.unwrapRawKey(ek2.key, envAfter.dek, "VitaFacile:cloud-envelope-v1".replace("-v1", ":v1"));
  assert(Buffer.from(unwrapped2).toString("hex") === HEX_DEK, "nuova passphrase sblocca la stessa DEK");
  let oldFails = false;
  try { await C.unwrapRawKey((await C.deriveKeys(PASS1, C.unb64(envAfter.salt), envAfter.iterations)).key, envAfter.dek, "VitaFacile:cloud-envelope:v1"); } catch (e) { oldFails = true; }
  assert(oldFails, "vecchia passphrase non apre più l'envelope aggiornato");

  // Un altro dispositivo aggiorna l'envelope (stessa DEK) dopo di noi: un cambio
  // passphrase locale in sospeso NON deve sovrascrivere la copia cloud più recente.
  const envForOther = clone(backend.vaults.get(uid1).envelope);
  backend.vaults.get(uid1).updated_at = new Date(Date.now() + 5000).toISOString();
  CS.onPassphraseChanged(RAW_DEK, "passphrase-terza-9");
  await CS.syncNow();
  assert(/Envelope cloud/.test(CS.state().lastConflict), "conflitto envelope segnalato nello stato");
  assert(!JSON.parse(localStorage.getItem("vitaFacile.cloud.v1") || "{}").envelopeDirty, "envelopeDirty ripulito dopo aver mantenuto l'envelope remoto");
  await sleep(150);
  const envStillRemote = backend.vaults.get(uid1).envelope;
  assert(envStillRemote.salt === envForOther.salt && envStillRemote.dek.ct === envForOther.dek.ct, "envelope cloud più recente di un altro dispositivo non viene sovrascritto");
  // La passphrase valida per il ripristino resta quella dell'envelope cloud (PASS2)
  const checkEnv = backend.vaults.get(uid1).envelope;
  const checkKeys = await C.deriveKeys(PASS2, C.unb64(checkEnv.salt), checkEnv.iterations);
  assert(C.constantEqual(checkKeys.verifier, C.unb64(checkEnv.verifier)), "envelope cloud resta apribile con PASS2");

  /* ---------- 11. Ripristino su nuovo dispositivo pulito ---------- */
  CS.clearMaterial();
  CS.resetLocal();
  lsMap.clear();
  installDevice({ data: { documents: [{ id: "demo", title: "DEMO_LOCALE" }] }, garage: null, savedAt: "2025-01-01T00:00:00.000Z", attachments: [] });
  CS.markReady();

  // password errata / passphrase errata / dispositivo già configurato
  await rejects(CS.restoreVault({ email: EMAIL, password: "sbagliata", passphrase: PASS2, autoLock: 15 }), "password account errata rifiutata", /Email o password/);
  await rejects(CS.restoreVault({ email: EMAIL, password: ACCOUNT_PW, passphrase: "passphrase-sbagliata-9", autoLock: 15 }), "passphrase archivio errata rifiutata", /Passphrase dell'archivio errata/);
  assert(!CS.state().signedIn && recoveredCalls.length === 0, "nessuno stato creato dopo tentativi falliti");

  const restored = await CS.restoreVault({ email: EMAIL, password: ACCOUNT_PW, passphrase: PASS2, autoLock: 15 });
  CS.setAutoSync(false);
  assert(restored.ok && restored.recoveryKey, "ripristino completato con nuova chiave di recupero locale");
  assert(recoveredCalls.length === 1, "setupRecoveredVault chiamato una volta");
  assert(Buffer.from(recoveredCalls[0].dek).toString("hex") === HEX_DEK, "ripristino riusa la stessa DEK (chiavi cloud valide)");
  assert(recoveredCalls[0].pin === PASS2 && recoveredCalls[0].autoLock === 15, "passphrase e autoLock applicati al nuovo archivio");
  assert(securityEnabled, "protezione locale attivata sul nuovo dispositivo");
  assert(local.data.documents[0].title === "Busta paga aggiornata" || local.data.documents[0].title === "Busta paga riservata", "archivio ripristinato dal cloud");
  const restoredDoc = local.data.documents.find((d) => d.id === "doc-1");
  assert(restoredDoc && restoredDoc.title === "Busta paga aggiornata", "contenuto più recente ripristinato correttamente");
  assert(local.garage && local.garage.vehicles[0].note === "GARAGE_AGGIORNATO_777", "Garage ripristinato dal cloud");
  assert(attachments.has("att-1") && attachments.has("att-2"), "allegati ripristinati dal cloud");
  assert(Buffer.from(attachments.get("att-1").bytes).toString("utf8") === "ALLEGATO_RISERVATO_987654321", "contenuto allegato 1 ripristinato");
  assert(Buffer.from(attachments.get("att-2").bytes).toString("utf8") === "NUOVO_ALLEGATO_SEGRETO_555", "contenuto allegato 2 ripristinato");
  assert(CS.state().signedIn && CS.state().userId === uid1, "sessione cloud attiva anche dopo il ripristino");
  assert(CS.state().baseCount === itemRows().length, "base revisioni allineata alle righe remote");
  const writesAfterRestore = countWrites();
  await CS.syncNow();
  assert(countWrites() === writesAfterRestore, "sync dopo ripristino non riscrive dati già allineati");

  // Ripristino bloccato se il dispositivo ha già un archivio locale
  await rejects(CS.restoreVault({ email: EMAIL, password: ACCOUNT_PW, passphrase: PASS2, autoLock: 15 }), "ripristino bloccato su dispositivo già configurato", /già attivo/);

  /* ---------- 12. Conflitti: vince il salvataggio più recente ---------- */
  const uid = uid1;
  const ckey = itemKey(uid, "archive", "main");
  async function encryptArchiveRemote(payload) {
    const baseKey = await crypto.subtle.importKey("raw", RAW_DEK, "HKDF", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits(
      { name: "HKDF", hash: "SHA-256", salt: new TextEncoder().encode("VitaFacile:cloud-content:salt:v1"), info: new TextEncoder().encode("VitaFacile:cloud-content:v1") },
      baseKey, 256
    );
    const ck = await crypto.subtle.importKey("raw", new Uint8Array(bits), { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    return global.VF.crypto.encryptJson(ck, payload, "VitaFacile:cloud-item:v1:archive:main");
  }
  // Device locale modifica l'archivio (più vecchio); un altro dispositivo salva dopo (più recente)
  local.data.documents.push({ id: "doc-conflitto-locale", title: "MODIFICA_LOCALE_PERS_DOVESSE_PERDERE" });
  local.savedAt = "2026-03-01T10:00:00.000Z";
  const remoteNewerEnv = await encryptArchiveRemote({
    v: 1, savedAt: "2026-03-05T10:00:00.000Z",
    data: { profile: { nome: "Remoto" }, documents: [{ id: "doc-remoto", title: "VERSIONE_CLOUD_PIU_RECENTE" }], settings: { ai: { provider: "local" } } }
  });
  const rowBeforeConflict = backend.items.get(ckey);
  rowBeforeConflict.rev += 1;
  rowBeforeConflict.iv = remoteNewerEnv.iv;
  rowBeforeConflict.ciphertext = remoteNewerEnv.ct;
  rowBeforeConflict.size = Buffer.from(remoteNewerEnv.ct, "base64").length;
  rowBeforeConflict.updated_at = new Date().toISOString();
  const writesBeforePullConflict = countWrites();
  await CS.syncNow();
  assert(local.data.documents.some((d) => d.id === "doc-remoto" && d.title === "VERSIONE_CLOUD_PIU_RECENTE"), "conflitto: vince la versione cloud più recente");
  assert(!local.data.documents.some((d) => d.id === "doc-conflitto-locale"), "conflitto: la versione locale più vecchia viene sostituita");
  assert(countWrites() === writesBeforePullConflict, "conflitto risolto scaricando: nessuna scrittura cloud");
  assert(/Conflitto risolto/.test(CS.state().lastConflict) && /cloud/.test(CS.state().lastConflict), "conflitto registrato nello stato");

  // Ora il locale è più recente del cloud: vince locale e usa il guard sulla revisione.
  local.data.documents = [{ id: "doc-locale-piu-recente", title: "VERSIONE_LOCALE_PIU_RECENTE" }];
  local.savedAt = "2026-04-01T10:00:00.000Z";
  const remoteOlderEnv = await encryptArchiveRemote({
    v: 1, savedAt: "2026-03-20T10:00:00.000Z",
    data: { profile: { nome: "Remoto vecchio" }, documents: [{ id: "doc-remoto-vecchio", title: "VERSIONE_CLOUD_PIU_VECCHIA" }], settings: { ai: { provider: "local" } } }
  });
  const rowOlder = backend.items.get(ckey);
  rowOlder.rev += 1;
  rowOlder.iv = remoteOlderEnv.iv;
  rowOlder.ciphertext = remoteOlderEnv.ct;
  rowOlder.size = Buffer.from(remoteOlderEnv.ct, "base64").length;
  rowOlder.updated_at = new Date().toISOString();
  const revBeforePush = rowOlder.rev;
  const patchCountBefore = backend.requests.filter((r) => r.method === "PATCH" && r.path === "/rest/v1/vf_vault_items").length;
  await CS.syncNow();
  const rowAfterPush = backend.items.get(ckey);
  const revAfterPush = rowAfterPush.rev;
  assert(revAfterPush === revBeforePush + 1, "conflitto locale più recente: cloud aggiornato");
  const patches = backend.requests.filter((r) => r.method === "PATCH" && r.path === "/rest/v1/vf_vault_items");
  assert(patches.length === patchCountBefore + 1, "un solo PATCH per il conflitto risolto in locale");
  assert(decodeURIComponent(patches[patches.length - 1].search).indexOf("rev=eq." + revBeforePush) >= 0, "PATCH usa la revisione remota corrente come guard");
  assert(local.data.documents[0].title === "VERSIONE_LOCALE_PIU_RECENTE", "versione locale mantenuta");
  const decryptedAfterPush = await (async () => {
    const ck = await crypto.subtle.importKey("raw", await (async () => {
      const baseKey = await crypto.subtle.importKey("raw", RAW_DEK, "HKDF", false, ["deriveBits"]);
      return new Uint8Array(await crypto.subtle.deriveBits(
        { name: "HKDF", hash: "SHA-256", salt: new TextEncoder().encode("VitaFacile:cloud-content:salt:v1"), info: new TextEncoder().encode("VitaFacile:cloud-content:v1") },
        baseKey, 256
      ));
    })(), { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    return global.VF.crypto.decryptJson(ck, { iv: rowAfterPush.iv, ct: rowAfterPush.ciphertext }, "VitaFacile:cloud-item:v1:archive:main");
  })();
  assert(decryptedAfterPush.data.documents[0].title === "VERSIONE_LOCALE_PIU_RECENTE", "cloud contiene ora la versione locale più recente");

  /* ---------- 13. Conflitto di revisione concorrente: retry automatico ---------- */
  local.data.documents = [{ id: "doc-retry", title: "RETRY_CONCORRENZA" }];
  local.savedAt = "2026-05-01T10:00:00.000Z";
  backend.beforePatchOnce = function (row) {
    if (row) { row.rev += 1; row.updated_at = new Date().toISOString(); }
  };
  const patchBeforeRetry = backend.requests.filter((r) => r.method === "PATCH" && r.path === "/rest/v1/vf_vault_items").length;
  await CS.syncNow();
  const retryPatches = backend.requests.filter((r) => r.method === "PATCH" && r.path === "/rest/v1/vf_vault_items");
  assert(retryPatches.length >= patchBeforeRetry + 2, "revisione concorrente: il client ritenta dopo il conflitto");
  assert(!CS.state().lastError, "retry automatico completato senza errori");
  const finalRow = backend.items.get(ckey);
  assert(finalRow.rev >= revAfterPush + 2, "revisione finale aggiornata dopo il retry");

  /* ---------- 14. Eliminazione allegati locale -> cloud e cloud -> locale ---------- */
  attachments.delete("att-2");
  local.savedAt = "2026-06-01T10:00:00.000Z";
  const writesBeforeDelete = countWrites();
  await CS.syncNow();
  assert(!backend.items.has(itemKey(uid, "attachment", "att-2")), "allegato eliminato localmente rimosso dal cloud");
  const delReq = backend.requests.slice().reverse().find((r) => r.method === "DELETE" && r.path === "/rest/v1/vf_vault_items");
  assert(delReq && /item_id=eq\.att-2/.test(delReq.search) && /rev=eq\.1/.test(delReq.search), "DELETE condizionato da item_id e rev");
  assert(countWrites() === writesBeforeDelete + 1, "solo il DELETE come scrittura (più eventuale archivio)");

  // Un altro dispositivo elimina att-1 nel cloud; qui è invariato -> viene rimosso anche in locale
  backend.items.delete(itemKey(uid, "attachment", "att-1"));
  const writesBeforeRemoteDel = countWrites();
  await CS.syncNow();
  assert(!attachments.has("att-1"), "eliminazione remota allegato applicata in locale");
  assert(countWrites() >= writesBeforeRemoteDel, "sync completata dopo eliminazione remota");

  /* ---------- 15. Account diverso / vault mismatch non sovrascrive ---------- */
  CS.clearMaterial();
  CS.resetLocal();
  lsMap.clear();
  installDevice({ data: { documents: [{ id: "x", title: "ALTRO_DISPOSITIVO" }] }, garage: null, savedAt: "2026-06-02T10:00:00.000Z", attachments: [] });
  CS.markReady();
  const otherDek = C.random(32);
  CS.setMaterial(otherDek, "passphrase-altra-1");
  await CS.syncNow().catch(() => {});
  await CS.signIn(EMAIL, ACCOUNT_PW);
  CS.setAutoSync(false);
  const envSnapshot = clone(backend.vaults.get(uid).envelope);
  const itemsSnapshot = clone(itemRows());
  const writesBeforeMismatch = countWrites();
  const mismatchErr = await rejects(CS.syncNow(), "vault di altro archivio rifiutato", /chiave diversa|archivio diverso|archivio cloud/i);
  assert(mismatchErr && mismatchErr.code === "VAULT_MISMATCH", "errore VAULT_MISMATCH esplicito");
  assert(JSON.stringify(backend.vaults.get(uid).envelope) === JSON.stringify(envSnapshot), "envelope cloud esistente non sovrascritto");
  assert(JSON.stringify(itemRows()) === JSON.stringify(itemsSnapshot), "dati cloud esistenti non sovrascritti");
  assert(countWrites() === writesBeforeMismatch, "nessuna scrittura cloud dopo mismatch");
  await CS.signOut({ localOnly: true });

  /* ---------- 16. Chiave segreta (service_role) rifiutata lato client ---------- */
  const origCfg = global.VF_CLOUD_CONFIG;
  const reqCountBeforeSecret = backend.requests.length;
  global.VF_CLOUD_CONFIG = { url: origCfg.url, key: "sb_secret_test_non_consentita" };
  assert(CS.state().configured === false, "configurazione con chiave segreta non valida");
  const secretErr = await rejects(CS.signIn(EMAIL, ACCOUNT_PW), "signIn rifiuta chiave segreta", /service_role|segreta/i);
  assert(secretErr && backend.requests.length === reqCountBeforeSecret, "nessuna richiesta di rete con chiave segreta");
  await rejects(CS.syncNow(), "sync rifiutata con chiave segreta", /service_role|segreta/i);
  const fakeJwt = "eyJhbGciOiJIUzI1NiJ9." + Buffer.from(JSON.stringify({ role: "service_role" })).toString("base64url") + ".firma";
  assert(CS.isSecretKey(fakeJwt) === true, "JWT con ruolo service_role riconosciuto come segreto");
  assert(CS.isSecretKey(origCfg.key) === false, "chiave publishable accettata");
  global.VF_CLOUD_CONFIG = origCfg;

  /* ---------- 17. clearMaterial blocca la sync; signOut e onArchiveDisabled scollegano ---------- */
  await CS.signIn(EMAIL, ACCOUNT_PW);
  CS.setAutoSync(false);
  CS.clearMaterial();
  await rejects(CS.syncNow(), "sync bloccata senza materiale in memoria", /Sblocca l'archivio/);

  // Ri-collega il dispositivo pulito con un nuovo account per testare signOut/refresh
  const email2 = "nuovo.account@example.test";
  const su2 = await CS.signUp(email2, "PasswordNuova-2");
  assert(su2.signedIn, "secondo account registrato");
  CS.setAutoSync(false);
  CS.setMaterial(otherDek, "passphrase-altra-1");
  CS.markReady();
  // Il secondo account non ha vault: la sync crea un nuovo envelope per la sua DEK
  await CS.syncNow();
  const uid2 = CS.state().userId;
  assert(backend.vaults.has(uid2), "nuovo vault creato per il secondo account");
  const itemsUser2 = itemRows().filter((r) => r.user_id === uid2);
  assert(itemsUser2.some((r) => r.kind === "archive"), "dati caricati sul secondo account");
  const vaultsBeforeSignOut = backend.vaults.size;
  const itemsBeforeSignOut = backend.items.size;
  await CS.signOut();
  assert(!CS.state().signedIn && !(JSON.parse(localStorage.getItem("vitaFacile.cloud.v1") || "{}").session), "signOut rimuove sessione locale");
  assert(backend.requests.some((r) => r.path === "/auth/v1/logout" && r.method === "POST"), "logout remoto richiesto");
  assert(backend.vaults.size === vaultsBeforeSignOut && backend.items.size === itemsBeforeSignOut, "logout non cancella i dati cloud");

  // onArchiveDisabled scollega il dispositivo ma NON cancella la copia su Supabase
  assert(CS.state().signedIn === false, "disconnesso dopo signOut");
  await CS.signIn(email2, "PasswordNuova-2");
  CS.setAutoSync(false);
  const itemsBeforeDisable = backend.items.size;
  CS.onArchiveDisabled();
  await sleep(30);
  assert(!CS.state().signedIn, "onArchiveDisabled scollega la sync");
  assert(backend.items.size === itemsBeforeDisable, "onArchiveDisabled non cancella la copia cloud");

  /* ---------- 18. Refresh automatico della sessione scaduta ---------- */
  backend.shortExpiryNext = true;
  const refreshBefore = backend.refreshCount;
  const si2 = await CS.signIn(email2, "PasswordNuova-2");
  assert(si2.signedIn, "nuovo accesso per test refresh");
  CS.setAutoSync(false);
  CS.setMaterial(otherDek, "passphrase-altra-1");
  CS.markReady();
  await CS.syncNow();
  assert(backend.refreshCount === refreshBefore + 1, "sessione scaduta rinnovata automaticamente con refresh_token");
  assert(!CS.state().lastError, "sync riuscita dopo refresh sessione");
  await CS.signOut({ localOnly: true });
  CS.clearMaterial();

  /* ---------- 19. Nessun dato in chiaro nell'intero archivio cloud mock ---------- */
  const allCloud = JSON.stringify({ vaults: Array.from(backend.vaults.values()), items: itemRows() });
  markers.concat(["NUOVO_ALLEGATO_SEGRETO_555", "GARAGE_AGGIORNATO_777", "VERSIONE_LOCALE_PIU_RECENTE", "RETRY_CONCORRENZA", "nuovo.account@example.test"]).forEach((m) => {
    assert(!allCloud.includes(m), "dato sensibile assente dal cloud: " + m);
  });
  itemRows().forEach((row) => {
    assert(["archive", "garage", "attachment"].indexOf(row.kind) >= 0, "solo kind ammessi nel cloud");
    assert(typeof row.ciphertext === "string" && row.ciphertext.length > 20, "contenuto cifrato presente");
    assert(typeof row.iv === "string" && row.iv.length >= 12, "IV presente");
  });

  console.log("OK sync cloud cifrata: envelope PBKDF2, cifratura client-side, RLS/schema, rev/conflitti, allegati, ripristino, refresh sessione, chiave segreta rifiutata");
})().catch((e) => {
  console.error("FAIL", e);
  process.exit(1);
});
