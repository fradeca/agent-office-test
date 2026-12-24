/* Test automatici VitaFacile — layout mobile: notch/status bar, safe area e aggiornamento PWA. */
"use strict";
const fs = require("fs");
const path = require("path");

const base = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(base, file), "utf8");
function assert(cond, msg) { if (!cond) throw new Error("ASSERT: " + msg); }

const css = read("styles.css");
const html = read("index.html");
const manifest = JSON.parse(read("manifest.webmanifest"));
const sw = read("sw.js");

// 1. PWA a schermo intero: il viewport copre il notch ma il CSS riserva lo spazio sicuro
assert(/<meta name="viewport" content="[^"]*width=device-width[^"]*viewport-fit=cover/.test(html), "viewport-fit=cover attivo per la PWA installata");
assert(/<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">/.test(html), "status bar iOS trasparente gestita con safe area");
assert(manifest.display === "standalone", "manifest in modalità standalone");

// 2. Variabili safe-area dichiarate con fallback 0px (desktop e browser senza notch)
["top", "right", "bottom", "left"].forEach((side) => {
  assert(css.includes("--safe-" + side + ":env(safe-area-inset-" + side + ",0px)"), "variabile safe-area " + side + " definita");
});

// 3. La barra superiore (titolo "Panoramica") non finisce più sotto orologio/notch
assert(/\.topbar\{[^}]*padding:calc\(16px \+ var\(--safe-top\)\) calc\(28px \+ var\(--safe-right\)\) 16px calc\(28px \+ var\(--safe-left\)\)/.test(css), "topbar desktop con padding safe-area");
assert(/\.topbar\{padding:calc\(13px \+ var\(--safe-top\)\) calc\(18px \+ var\(--safe-right\)\) 13px calc\(18px \+ var\(--safe-left\)\)\}/.test(css), "topbar mobile con padding safe-area superiore e laterale");
assert(!/\.topbar\{padding:13px 18px\}/.test(css), "nessuna regola mobile che annulli la safe-area della topbar");
assert(/\.topbar\{[^}]*position:sticky;top:0/.test(css), "topbar resta fissata in alto");

// 4. Sidebar, contenuti, modali, blocco e toast rispettano le safe-area
assert(/\.sidebar\{[^}]*padding:calc\(20px \+ var\(--safe-top\)\) calc\(16px \+ var\(--safe-right\)\) calc\(20px \+ var\(--safe-bottom\)\) calc\(16px \+ var\(--safe-left\)\)/.test(css), "sidebar con padding safe-area");
assert(/\.content\{padding:24px calc\(28px \+ var\(--safe-right\)\) calc\(54px \+ var\(--safe-bottom\)\) calc\(28px \+ var\(--safe-left\)\)/.test(css), "contenuti desktop con safe-area");
assert(/\.modal-overlay\{[^}]*padding:calc\(5vh \+ var\(--safe-top\)\) calc\(16px \+ var\(--safe-right\)\) calc\(5vh \+ var\(--safe-bottom\)\) calc\(16px \+ var\(--safe-left\)\)/.test(css), "modali con safe-area");
assert(/\.modal-overlay\{padding:calc\(2vh \+ var\(--safe-top\)\) calc\(10px \+ var\(--safe-right\)\) calc\(2vh \+ var\(--safe-bottom\)\) calc\(10px \+ var\(--safe-left\)\)\}/.test(css), "modali mobile con safe-area");
assert(/\.lock-screen\{[^}]*padding:calc\(24px \+ var\(--safe-top\)\) calc\(24px \+ var\(--safe-right\)\) calc\(24px \+ var\(--safe-bottom\)\) calc\(24px \+ var\(--safe-left\)\)/.test(css), "schermata di blocco con safe-area");
assert(/\.lock-screen\{[^}]*overflow-y:auto/.test(css) && /\.lock-card\{[^}]*margin:auto/.test(css), "blocco scrollabile con tastiera aperta su telefono");
assert(/\.toast-root\{[^}]*bottom:calc\(18px \+ var\(--safe-bottom\)\)/.test(css), "toast desktop con safe-area inferiore");
assert(/\.toast-root\{bottom:calc\(10px \+ var\(--safe-bottom\)\)\}/.test(css), "toast mobile con safe-area inferiore");

// 5. Mobile: contenuti, Garage e tour non finiscono sotto barra di stato o home indicator
assert(/\.content\{padding:20px calc\(18px \+ var\(--safe-right\)\) calc\(44px \+ var\(--safe-bottom\)\) calc\(18px \+ var\(--safe-left\)\)\}/.test(css), "contenuti mobile con safe-area");
assert(/\.garage-host\{height:calc\(100vh - 66px - var\(--safe-top\)\);height:calc\(100dvh - 66px - var\(--safe-top\)\)\}/.test(css), "Garage mobile tiene conto della topbar e del viewport dinamico");
assert(/\.tour-pop\.tour-pop-sheet\{[^}]*left:calc\(12px \+ var\(--safe-left\)\)!important;right:calc\(12px \+ var\(--safe-right\)\)!important;/.test(css) && /bottom:calc\(14px \+ var\(--safe-bottom\)\)!important/.test(css), "tour mobile con margini safe-area");
assert(/\.tour-pop\.centered\{[^}]*max-height:calc\(100dvh - 28px - var\(--safe-top\) - var\(--safe-bottom\)\)/.test(css), "popup tour centrato entro l'area sicura");
assert(/\.tour-pop\.tour-pop-sheet\.sheet-top\{top:calc\(12px \+ var\(--safe-top\)\)!important;bottom:auto!important\}/.test(css), "tour mobile: profilo in alto per non coprire il pulsante evidenziato in basso");
assert(/sheetTop: true/.test(read("js/tour.js")), "passo Profilo con popup in alto su mobile");

// 6. Viewport dinamico (barra indirizzi mobile) e testo leggibile senza zoom automatico
assert((css.match(/\b100dvh\b/g) || []).length >= 5, "altezze 100dvh usate per adattarsi alla barra del browser mobile");
assert(/-webkit-text-size-adjust:100%/.test(css), "testo non gonfiato in landscape iOS");
assert(/\.input,select\.input,textarea\.input\{font-size:16px;min-height:44px\}/.test(css), "input a 16px su mobile evitano lo zoom automatico iOS");

// 7. La correzione CSS arriva alle PWA già installate: cache service worker aggiornata
assert(/var CACHE = "vitafacile-v18"/.test(sw), "cache service worker incrementata per distribuire il fix mobile");
assert(sw.includes('"styles.css"') && sw.includes('"index.html"'), "CSS e HTML restano nella cache offline");

console.log("OK mobile: safe-area notch/status bar, topbar e modali, lock screen, tour, 100dvh e busta cache PWA v18");
