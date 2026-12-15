/* Prepara la cartella www/ per Capacitor copiando i file dell'app
   (la stessa cartella serve anche la versione PWA/GitHub Pages). */
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const www = path.join(root, "www");
fs.mkdirSync(www, { recursive: true });
for (const f of ["index.html", "styles.css", "app.js", "manifest.webmanifest", "sw.js"]) {
  fs.copyFileSync(path.join(root, f), path.join(www, f));
}
for (const d of ["assets", "icons"]) {
  fs.cpSync(path.join(root, d), path.join(www, d), { recursive: true });
}
console.log("www preparata:", fs.readdirSync(www).join(", "));
