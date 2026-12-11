"use strict";

const { app, BrowserWindow, Menu, dialog, session, shell } = require("electron");
const path = require("node:path");

const INDEX_FILE = path.join(__dirname, "index.html");

let mainWindow = null;

function isHttpUrl(url) {
  try {
    const { protocol } = new URL(url);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

function buildMenu() {
  const template = [
    {
      label: "File",
      submenu: [
        {
          label: "Ricarica",
          accelerator: "Ctrl+R",
          click: (_item, window) => window?.webContents.reload(),
        },
        {
          label: "Esci",
          accelerator: process.platform === "darwin" ? "Cmd+Q" : "Alt+F4",
          click: () => app.quit(),
        },
      ],
    },
    {
      label: "Visualizza",
      submenu: [
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
        { role: "toggleDevTools" },
      ],
    },
    {
      label: "Aiuto",
      submenu: [
        {
          label: "Informazioni",
          click: () => {
            void dialog.showMessageBox(mainWindow, {
              type: "info",
              title: "Meteo · Avengers Edition",
              message: "Meteo · Avengers Edition",
              detail: `Versione ${app.getVersion()}\nDati meteo: Open-Meteo (https://open-meteo.com/)\nProgetto fan non ufficiale, non affiliato a Marvel.`,
            });
          },
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function setupPermissions() {
  const ses = session.defaultSession;
  // La web app usa navigator.geolocation per il pulsante "📍": consentiamo
  // solo quel permesso, tutto il resto resta negato.
  ses.setPermissionCheckHandler((_webContents, permission) => permission === "geolocation");
  ses.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(permission === "geolocation");
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1120,
    height: 860,
    minWidth: 760,
    minHeight: 560,
    title: "Meteo · Avengers Edition",
    icon: path.join(__dirname, "build", "icon.ico"),
    backgroundColor: "#050816",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Link esterni (es. footer -> open-meteo.com): mai una nuova finestra
  // Electron, ma il browser di default di Windows.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isHttpUrl(url)) void shell.openExternal(url);
    return { action: "deny" };
  });

  // Blocca la navigazione fuori dalla pagina locale (stesso file consentito).
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (url === mainWindow.webContents.getURL()) return;
    event.preventDefault();
    if (isHttpUrl(url)) void shell.openExternal(url);
  });

  void mainWindow.loadFile(INDEX_FILE);

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    buildMenu();
    setupPermissions();
    createWindow();

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on("window-all-closed", () => {
    // Su Windows/Linux l'app si chiude con l'ultima finestra.
    if (process.platform !== "darwin") app.quit();
  });
}
