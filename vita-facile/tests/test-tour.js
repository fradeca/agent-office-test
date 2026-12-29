/* Test automatici VitaFacile — tour interattivo di primo accesso (onboarding). */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const base = path.resolve(__dirname, "..");
function assert(cond, msg) { if (!cond) throw new Error("ASSERT: " + msg); }
function read(file) { return fs.readFileSync(path.join(base, file), "utf8"); }

const tour = read("js/tour.js");
const index = read("index.html");
const app = read("js/app.js");
const css = read("styles.css");
const sw = read("sw.js");
const readme = read("README.md");

// 1. Sintassi valida e API pubblica
new vm.Script(tour, { filename: "tour.js" });
["VF.tour", "autoStart", "replay", "next", "prev", "go", "skip", "finish", "isSeen"].forEach((name) => {
  assert(tour.includes(name), "tour.js deve esporre " + name);
});
assert(/SEEN_KEY\s*=\s*"vitaFacile\.tour\.v1"/.test(tour), "chiave locale del tour versionata");
assert(/localStorage\.setItem\(SEEN_KEY/.test(tour) && /function readSeen/.test(tour), "stato del tour persistito in localStorage");

// 2. Passi e contenuti principali
const ids = Array.from(tour.matchAll(/\bid:\s*"([a-z]+)"/g)).map((m) => m[1]);
assert(ids.join(",") === "welcome,dashboard,nav,lavoro,documenti,assistente,profilo,fine", "passi del tour in ordine: " + ids.join(","));
[
  "Benvenuto in VitaFacile",
  "La tua Dashboard",
  "Tutte le sezioni a portata di mano",
  "Buste paga lette per te",
  "Documenti sempre in ordine",
  "Chiedi pure, in italiano",
  "Profilo, account, backup e cifratura",
  "Inizia a usare VitaFacile"
].forEach((title) => assert(tour.includes(title), "titolo passo presente: " + title));
[
  ".dash-hero",
  "#navList",
  '#navList .nav-item[data-view="lavoro"]',
  '#navList .nav-item[data-view="documenti"]',
  '#navList .nav-item[data-view="assistente"]',
  ".sidebar-profile"
].forEach((target) => assert(tour.includes("target: '" + target + "'") || tour.includes('target: "' + target + '"'), "target del tour presente: " + target));

// 3. Nessuna chiamata di rete: il tour funziona offline e non invia dati
assert(!/\b(fetch|XMLHttpRequest|WebSocket|sendBeacon)\s*\(/.test(tour), "tour.js non deve fare chiamate di rete");
assert(!/https?:\/\//.test(tour), "tour.js non deve contenere URL esterni");

// 4. Accessibilita e tastiera
assert(/role="dialog"/.test(tour) && /aria-modal="true"/.test(tour), "popup del tour con ruolo dialog modale");
assert(/aria-labelledby="vfTourTitle"/.test(tour) && /aria-describedby="vfTourText"/.test(tour), "popup collegato a titolo e testo");
assert(/ev\.key === "Escape"/.test(tour) && /ev\.key === "ArrowRight"/.test(tour) && /ev\.key === "ArrowLeft"/.test(tour), "navigazione con Escape e frecce");
assert(/function trapFocus/.test(tour), "focus intrappolato nel popup del tour");
assert(/prefers-reduced-motion/.test(css), "rispetto di prefers-reduced-motion");

// 5. Evidenziazione e mobile
assert(/tour-spot/.test(css) && /tour-pop/.test(css) && /tour-pop-sheet/.test(css), "stili spotlight e popup presenti");
assert(/function ensureSidebar/.test(tour) && /classList\.add\("open"\)/.test(tour) && /classList\.remove\("open"\)/.test(tour), "sidebar aperta e richiusa su mobile durante il tour");

// 6. Collegamento nell'app
assert(index.includes('<script src="js/tour.js"></script>'), "tour.js incluso in index.html");
assert(index.indexOf("js/tour.js") < index.indexOf("js/app.js"), "tour.js caricato prima di app.js");
assert(/VF\.tour\.replay\(\)/.test(index) && /Rivedi il tour/.test(index), "pulsante Rivedi il tour nella sidebar");
assert(/VF\.tour\.autoStart\(\)/.test(app), "avvio automatico del tour da app.js");
assert(/Rivedi il tour/.test(app) && /VF\.tour\.replay\(\)/.test(app), "Rivedi il tour disponibile anche nel profilo");
assert(/autoStart/.test(tour) && /function autoStart/.test(tour), "autoStart definito");
assert(/readSeen\(\)/.test(tour), "autoStart rispetta lo stato gia visto");

// 7. PWA: asset in cache e nuova versione cache
assert(/CACHE = "vitafacile-v20"/.test(sw), "cache service worker aggiornata a v20");
assert(/"js\/tour\.js"/.test(sw), "tour.js incluso negli ASSETS del service worker");

// 8. Documentazione
assert(/tour/i.test(readme), "README documenta il tour");

console.log("OK tour primo accesso: 8 passi, spotlight/popup, mobile, persistenza, offline, accessibilita e collegamenti UI");
