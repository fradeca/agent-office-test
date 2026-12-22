/* Copia i soli file web di VitaFacile in www/ per Capacitor (Android/iOS).
   Uso: npm run prepare-www  (equivale a: node scripts/prepare-www.js) */
"use strict";

var fs = require("fs");
var path = require("path");

var root = path.resolve(__dirname, "..");
var out = path.join(root, "www");

// Cartelle e file dell'app web da includere nell'app nativa.
// NON includere package.json, node_modules, android/, ios/, www/ o file di build.
var WEB_ENTRIES = [
  "index.html",
  "styles.css",
  "manifest.webmanifest",
  "sw.js",
  "icons",
  "vendor",
  "js",
  "garage"
];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

var missing = [];
WEB_ENTRIES.forEach(function (entry) {
  var src = path.join(root, entry);
  if (!fs.existsSync(src)) { missing.push(entry); return; }
  fs.cpSync(src, path.join(out, entry), { recursive: true });
});

if (missing.length) {
  console.error("VitaFacile: file web mancanti: " + missing.join(", "));
  process.exit(1);
}

console.log("VitaFacile: asset web copiati in " + out);
