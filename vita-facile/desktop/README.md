# VitaFacile desktop (Windows)

Wrapper Electron per usare VitaFacile come app desktop Windows, con gli stessi file della PWA.

```powershell
cd vita-facile\desktop
npm install
npm start          # avvio in sviluppo
npm run dist:win   # crea dist\VitaFacile-Setup.exe e dist\VitaFacile-Portable.exe
```

`build-app.js` copia automaticamente i file web di `vita-facile/` nella cartella `app/` prima dell'avvio o della build. I dati restano salvati nel profilo locale dell'app sul PC.
