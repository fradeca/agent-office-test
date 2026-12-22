/* VitaFacile — crittografia locale: PBKDF2 + AES-GCM per archivio e allegati.
   La chiave di sessione vive solo in memoria e viene azzerata al blocco. */
(function () {
  "use strict";
  var VF = (window.VF = window.VF || {});
  var C = {};
  var sessionKey = null;

  function subtle() { return window.crypto && window.crypto.subtle ? window.crypto.subtle : null; }
  function requireSubtle() {
    var s = subtle();
    if (!s) throw new Error("La cifratura richiede una connessione sicura (HTTPS o localhost).");
    return s;
  }
  function utf8(str) { return new TextEncoder().encode(String(str)); }
  function fromUtf8(bytes) { return new TextDecoder().decode(bytes); }

  function b64(bytes) {
    var s = "", chunk = 0x8000;
    var u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    for (var i = 0; i < u8.length; i += chunk) s += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
    return btoa(s);
  }
  function unb64(str) {
    var bin = atob(String(str || ""));
    var u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
  function random(n) { return window.crypto.getRandomValues(new Uint8Array(n)); }

  C.available = function () { return !!subtle(); };
  C.b64 = b64;
  C.unb64 = unb64;
  C.random = random;

  C.deriveBits = async function (secret, salt, iterations, bits) {
    var s = requireSubtle();
    var key = await s.importKey("raw", utf8(secret), "PBKDF2", false, ["deriveBits"]);
    var out = await s.deriveBits(
      { name: "PBKDF2", salt: salt, iterations: iterations || 150000, hash: "SHA-256" },
      key, bits || 256
    );
    return new Uint8Array(out);
  };

  /* 512 bit: primi 32 = verificatore PIN, secondi 32 = chiave AES-256.
     Restano compatibili con i vecchi PIN (il verificatore è il prefisso
     identico dei 256 bit derivati con gli stessi parametri). */
  C.deriveKeys = async function (secret, salt, iterations) {
    var s = requireSubtle();
    var bits = await C.deriveBits(secret, salt, iterations, 512);
    var verifier = bits.slice(0, 32);
    var keyBytes = bits.slice(32, 64);
    var key = await s.importKey("raw", keyBytes, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    return { verifier: verifier, key: key };
  };

  C.constantEqual = function (a, b) {
    a = a || new Uint8Array(0); b = b || new Uint8Array(0);
    if (a.length !== b.length) return false;
    var diff = 0;
    for (var i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
    return diff === 0;
  };

  C.encryptBytes = async function (key, bytes, aad) {
    var s = requireSubtle();
    var iv = random(12);
    var params = { name: "AES-GCM", iv: iv };
    if (aad) params.additionalData = utf8(aad);
    var ct = await s.encrypt(params, key, bytes);
    return { iv: b64(iv), ct: b64(new Uint8Array(ct)) };
  };
  C.decryptBytes = async function (key, ivB64, ctB64, aad) {
    var s = requireSubtle();
    var params = { name: "AES-GCM", iv: unb64(ivB64) };
    if (aad) params.additionalData = utf8(aad);
    var out = await s.decrypt(params, key, unb64(ctB64));
    return new Uint8Array(out);
  };

  C.encryptJson = async function (key, obj, aad) {
    var bytes = utf8(JSON.stringify(obj));
    var enc = await C.encryptBytes(key, bytes, aad);
    return { v: 1, iv: enc.iv, ct: enc.ct };
  };
  C.decryptJson = async function (key, env, aad) {
    if (!env || typeof env.iv !== "string" || typeof env.ct !== "string") throw new Error("Dati cifrati non validi.");
    var bytes = await C.decryptBytes(key, env.iv, env.ct, aad);
    var text = fromUtf8(bytes);
    try { return JSON.parse(text); } catch (e) { throw new Error("Dati cifrati non validi."); }
  };

  C.setSessionKey = function (key) { sessionKey = key || null; };
  C.sessionKey = function () { return sessionKey; };
  C.hasSessionKey = function () { return !!sessionKey; };
  C.clearSessionKey = function () { sessionKey = null; };

  /* ---------- DEK/KEK e chiave di recupero ---------- */
  var DEK_AAD = "VitaFacile:dek:v1";
  var REC_AAD = "VitaFacile:recovery:v1";
  C.DEK_AAD = DEK_AAD;
  C.REC_AAD = REC_AAD;

  C.generateRawKey = function () { return random(32); };
  C.importRawKey = async function (raw) {
    var s = requireSubtle();
    return s.importKey("raw", raw, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  };
  C.wrapRawKey = async function (kek, raw, aad) {
    var enc = await C.encryptBytes(kek, raw, aad);
    return { iv: enc.iv, ct: enc.ct };
  };
  C.unwrapRawKey = async function (kek, env, aad) {
    if (!env || typeof env.iv !== "string" || typeof env.ct !== "string") throw new Error("Chiave cifrata non valida.");
    return C.decryptBytes(kek, env.iv, env.ct, aad);
  };

  function toHex(bytes) {
    var s = "";
    for (var i = 0; i < bytes.length; i++) s += (bytes[i] < 16 ? "0" : "") + bytes[i].toString(16);
    return s;
  }
  function fromHex(hex) {
    var out = new Uint8Array(hex.length / 2);
    for (var i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
    return out;
  }
  C.generateRecoveryKey = function () {
    var hex = toHex(random(16)).toUpperCase();
    return hex.replace(/(.{4})/g, "$1-").replace(/-$/, "");
  };
  C.normalizeRecovery = function (code) {
    var n = String(code || "").toLowerCase().replace(/[^0-9a-f]/g, "");
    return n;
  };
  C.recoveryToBytes = function (code) {
    var n = C.normalizeRecovery(code);
    if (!/^[0-9a-f]{32}$/.test(n)) throw new Error("Chiave di recupero non valida: servono 32 caratteri esadecimali.");
    return fromHex(n);
  };

  VF.crypto = C;
})();
