/* Copia i file web di VitaFacile in desktop/app/ prima del packaging Electron. */
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const desktopRoot = __dirname;
const webRoot = path.resolve(desktopRoot, "..");
const out = path.join(desktopRoot, "app");
const buildDir = path.join(desktopRoot, "build");

const WEB_ENTRIES = [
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
fs.mkdirSync(buildDir, { recursive: true });

for (const entry of WEB_ENTRIES) {
  const src = path.join(webRoot, entry);
  if (!fs.existsSync(src)) {
    console.error("VitaFacile desktop: file web mancante: " + entry);
    process.exit(1);
  }
  fs.cpSync(src, path.join(out, entry), { recursive: true });
}

const iconSrc = path.join(webRoot, "icons", "icon-512.png");
if (fs.existsSync(iconSrc)) {
  fs.copyFileSync(iconSrc, path.join(buildDir, "icon.png"));
}

console.log("VitaFacile desktop: asset web copiati in " + out);
