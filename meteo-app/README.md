# 🛡️ Meteo · Avengers Edition

App meteo in HTML/CSS/JavaScript vanilla (nessun framework, nessuna build,
nessuna chiave API). Usa i dati gratuiti di [Open-Meteo](https://open-meteo.com/).
Tema grafico ispirato agli Avengers: sfondo cosmico stellato, accenti
oro/rosso/blu, pannelli in stile HUD di JARVIS e squadra di eroi
(uno per condizione meteo: Thor per i temporali, Iron Man col sereno,
Captain Marvel col sole, Black Panther di notte, Cap nella neve…).
*Progetto fan non ufficiale, non affiliato a Marvel.*

## Funzioni

- **Condizioni attuali**: temperatura, temperatura percepita, condizione, min/max del giorno
- **Dettagli**: umidità, vento (con direzione e raffiche), precipitazioni,
  indice UV giornaliero, pressione atmosferica, alba e tramonto
- **Previsioni orarie**: prossime 24 ore con grafico delle temperature disegnato su canvas
- **Previsioni a 7 giorni**: con barre di escursione termica e probabilità di pioggia
- **Ricerca città** con suggerimenti automatici (supporto italiano)
- **Geolocalizzazione**: pulsante 📍 per il meteo della propria posizione
  (nome del luogo risolto con BigDataCloud)
- **Città preferite** (★) salvate nel browser e **città rapide** italiane
- **Unità °C / °F** commutabili (converte anche vento km/h ↔ mph), salvate nel browser
- Sfondo cosmico che cambia in base a condizione meteo e giorno/notte
- **Eroe del meteo**: badge con l'Avenger abbinato alle condizioni
  (con citazione) e membro evidenziato "IN MISSIONE ★" nella squadra;
  cliccando un eroe, JARVIS ne annuncia la specialità meteo

## Avvio

Apri semplicemente `index.html` nel browser, oppure avvia un server locale:

```powershell
# PowerShell (con Python)
cd meteo-app
python -m http.server 8000
# poi apri http://localhost:8000
```

In alternativa, con Node.js:

```powershell
npx serve meteo-app
```

> La geolocalizzazione richiede un contesto sicuro: `https://` oppure `http://localhost`.

## PWA (Progressive Web App)

L'app è anche una **PWA installabile**: servita in `https://` (o su
`http://localhost`), Chrome/Edge/Android offrono di installarla
(icona "Installa app" nella barra degli indirizzi, o voce di menu
*Installa / Aggiungi a schermata Home*). Su **iPhone** si installa solo
da **Safari**: pulsante Condividi → *Aggiungi alla schermata Home*
(l'icona è `icons/apple-touch-icon.png`, 180×180; iOS non mostra un
prompt automatico). Si avvia in finestra autonoma
(`display: standalone`) con la propria icona e funziona **offline**
per l'ultimo contenuto caricato.

- `manifest.webmanifest` — nome, colori (`#050816`), icone 192/512 px
  (+ maskable 512 px in `icons/`)
- `sw.js` — service worker: app shell in cache
  (stale-while-revalidate), navigazioni network-first con fallback
  offline su `index.html`, API Open-Meteo/BigDataCloud
  network-first con fallback in cache
- La registrazione del service worker avviene solo in contesto
  `http(s)`: aprendo `index.html` da `file://` (o in Electron) viene
  saltata, quindi la versione locale/Electron non è impattata.
  Per installarla la pagina va **servita** (server locale o hosting
  HTTPS), non aperta come file.

> Per rilasciare aggiornamenti dell'app servita, incrementa la
> versione delle cache in `sw.js` (`APP_CACHE` / `API_CACHE`, es.
> `v1` → `v2`); le cache vecchie vengono cancellate all'attivazione.
> In sviluppo, per vedere subito le modifiche: DevTools →
> *Application → Service Workers* → spunta *Bypass for network*
> oppure registra di nuovo il service worker.

## App desktop Electron (Windows)

La stessa web app è wrappata in Electron: il renderer (`index.html`,
`styles.css`, `app.js`) è **invariato** — cambiano solo il processo main
(`main.js`) e un preload minimale (`preload.js`, `contextIsolation` attivo,
`nodeIntegration` disattivo, sandbox attivo). Preferiti e unità °C/°F
(`localStorage`) restano salvati, ora nella cartella dati dell'app
(`%APPDATA%\Meteo Avengers Edition`). Il pulsante 📍 funziona tramite il
permesso `geolocation` concesso esplicitamente da `main.js`; i link esterni
(es. Open-Meteo nel footer) si aprono nel browser di Windows, non in una
nuova finestra Electron.

Prerequisiti: [Node.js](https://nodejs.org/) 18+ e npm.

```powershell
cd meteo-app
npm install

# Avvia l'app desktop in sviluppo
npm start

# Build Windows x64 -> produce in dist/
#   Meteo-Avengers-1.0.0-Setup.exe    (installer con scelta della cartella)
#   Meteo-Avengers-1.0.0-Portable.exe (versione portatile, senza installazione)
npm run dist:win

# Solo la build "unpacked" (cartella eseguibile, per un test rapido)
npm run pack:win
```

> ⚠️ Gli eseguibili non sono firmati con un certificato di codice:
> Windows SmartScreen potrebbe mostrare "editore sconosciuto" al primo
> avvio — clicca *Ulteriori informazioni → Esegui comunque*.
> Per la distribuzione pubblica servirebbe un certificato di firma
> (`win.certificateFile` / `certificateSubjectName` in `package.json`).

## Struttura

| File | Descrizione |
|---|---|
| `index.html` | Struttura della pagina (anche renderer Electron) |
| `styles.css` | Stili, tema dinamico per condizione meteo |
| `app.js` | Logica: chiamate API, rendering, grafico canvas, preferiti |
| `manifest.webmanifest` + `icons/` | Manifest e icone PWA (192/512 px e maskable) |
| `sw.js` | Service worker PWA: cache offline dell'app shell e delle API |
| `main.js` | Processo main Electron: finestra, menu, permessi, link esterni |
| `preload.js` | Preload Electron isolato (espone solo info ambiente/versione) |
| `package.json` | Script `start`/`dist:win` e configurazione electron-builder (Windows NSIS + portable) |
| `build/icon.ico` | Icona Windows dell'app |
