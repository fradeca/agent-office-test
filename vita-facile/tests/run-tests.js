/* Esegue tutti i test automatici di VitaFacile: node tests/run-tests.js */
"use strict";
const { spawnSync } = require("child_process");
const path = require("path");

const files = ["test-crypto.js", "test-security.js", "test-archive.js", "test-pwa.js", "test-mobile.js", "test-tour.js", "test-cloud-sync.js"];
let failed = 0;
for (const file of files) {
  const full = path.join(__dirname, file);
  const res = spawnSync(process.execPath, [full], { stdio: "inherit", env: process.env });
  if (res.status !== 0) { failed++; console.error("Test fallito: " + file); }
}
if (failed) process.exit(1);
console.log("Tutti i test VitaFacile sono passati (" + files.length + " suite).");
