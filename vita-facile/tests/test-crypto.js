/* Test automatici VitaFacile — primitivi crittografici, DEK/KEK, chiave di recupero. */
const fs = require("fs");
const path = require("path");
const { webcrypto } = require("crypto");

global.window = global;
global.crypto = webcrypto;
global.btoa = (s) => Buffer.from(s, "binary").toString("base64");
global.atob = (s) => Buffer.from(s, "base64").toString("binary");

const base = path.resolve(__dirname, "..");
const src = fs.readFileSync(path.join(base, "js", "crypto.js"), "utf8");
// eslint-disable-next-line no-eval
eval(src);
const C = global.VF.crypto;

(async () => {
  const salt = C.random(16);
  const pin = "4821";
  const it = 2000;

  // Compatibilità con il vecchio verificatore PBKDF2 a 256 bit
  const oldHash = await C.deriveBits(pin, salt, it, 256);
  const keys = await C.deriveKeys(pin, salt, it);
  if (!C.constantEqual(oldHash, keys.verifier)) throw new Error("verifier legacy non compatibile");

  // roundtrip JSON
  const obj = { a: 1, testo: "città € àèìòù", arr: [1, 2, 3], nested: { ok: true } };
  const env = await C.encryptJson(keys.key, obj, "VitaFacile:archive:v1");
  const dec = await C.decryptJson(keys.key, env, "VitaFacile:archive:v1");
  if (JSON.stringify(dec) !== JSON.stringify(obj)) throw new Error("roundtrip JSON fallito");

  // AAD diverso => errore
  let badAad = false;
  try { await C.decryptJson(keys.key, env, "altro"); } catch (e) { badAad = true; }
  if (!badAad) throw new Error("AAD non verificato");

  // manomissione ciphertext => errore
  const tampered = { v: 1, iv: env.iv, ct: env.ct.slice(0, -4) + (env.ct.slice(-4) === "AAAA" ? "BBBB" : "AAAA") };
  let tamperedErr = false;
  try { await C.decryptJson(keys.key, tampered, "VitaFacile:archive:v1"); } catch (e) { tamperedErr = true; }
  if (!tamperedErr) throw new Error("manomissione non rilevata");

  // chiave sbagliata => errore
  const wrong = await C.deriveKeys("9999", salt, it);
  let wrongErr = false;
  try { await C.decryptJson(wrong.key, env, "VitaFacile:archive:v1"); } catch (e) { wrongErr = true; }
  if (!wrongErr) throw new Error("chiave sbagliata accettata");

  // b64 su dati grandi
  const big = C.random(60000);
  if (!C.constantEqual(big, C.unb64(C.b64(big)))) throw new Error("b64 roundtrip fallito");

  // cifratura byte (allegati)
  const att = await C.encryptBytes(keys.key, new TextEncoder().encode("%PDF-1.4 test"), "VitaFacile:attachment:v1");
  const back = await C.decryptBytes(keys.key, att.iv, att.ct, "VitaFacile:attachment:v1");
  if (new TextDecoder().decode(back) !== "%PDF-1.4 test") throw new Error("roundtrip allegato fallito");

  // sessione
  C.setSessionKey(keys.key);
  if (!C.hasSessionKey()) throw new Error("chiave di sessione mancante");
  C.clearSessionKey();
  if (C.hasSessionKey()) throw new Error("chiave di sessione non azzerata");

  // DEK/KEK: wrap e unwrap con AAD, manomissione e chiave errata
  const dekRaw = C.generateRawKey();
  const kek = (await C.deriveKeys("passphrase-test", salt, it)).key;
  const wrapped = await C.wrapRawKey(kek, dekRaw, C.DEK_AAD);
  const unwrapped = await C.unwrapRawKey(kek, wrapped, C.DEK_AAD);
  if (!C.constantEqual(dekRaw, unwrapped)) throw new Error("unwrap DEK fallito");
  let wrongAadDek = false;
  try { await C.unwrapRawKey(kek, wrapped, "altro-aad"); } catch (e) { wrongAadDek = true; }
  if (!wrongAadDek) throw new Error("AAD DEK non verificato");
  let tamperedDek = false;
  try { await C.unwrapRawKey(kek, { iv: wrapped.iv, ct: wrapped.ct.slice(0, -4) + (wrapped.ct.slice(-4) === "AAAA" ? "BBBB" : "AAAA") }, C.DEK_AAD); } catch (e) { tamperedDek = true; }
  if (!tamperedDek) throw new Error("manomissione DEK non rilevata");
  let wrongKek = false;
  try { await C.unwrapRawKey(wrong.key, wrapped, C.DEK_AAD); } catch (e) { wrongKek = true; }
  if (!wrongKek) throw new Error("KEK sbagliata accettata");

  // Chiave di recupero: formato, normalizzazione e roundtrip
  const rec = C.generateRecoveryKey();
  if (!/^[0-9A-F]{4}(-[0-9A-F]{4}){7}$/.test(rec)) throw new Error("formato chiave di recupero non valido");
  const recBytes = C.recoveryToBytes(rec.replace(/-/g, " ").toLowerCase());
  if (recBytes.length !== 16) throw new Error("decodifica chiave di recupero fallita");
  let badRec = false;
  try { C.recoveryToBytes("non-valida"); } catch (e) { badRec = true; }
  if (!badRec) throw new Error("chiave di recupero non valida accettata");

  console.log("OK crypto: verifier legacy, JSON roundtrip, AAD, tamper, wrong key, b64, allegati, sessione, DEK/KEK, recovery key");
})().catch((e) => { console.error("FAIL", e); process.exit(1); });
