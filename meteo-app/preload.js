"use strict";

const { contextBridge } = require("electron");

// Il renderer (app.js) resta invariato: esponiamo solo informazioni
// inerti su ambiente/versione, nessun accesso a Node o al filesystem.
contextBridge.exposeInMainWorld("meteoDesktop", {
  isElectron: true,
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
  },
});
