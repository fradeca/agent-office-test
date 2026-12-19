# agent-office-test

## 🎧 Teams Live Translator — sottotitoli italiani live

App desktop Windows in [`teams-traduttore-live/`](teams-traduttore-live/) — cattura l'audio della riunione Teams (uscita di sistema, funzione anche con le cuffie e con Teams nel browser), trascrive l'inglese con Whisper in locale, traduce in italiano in tempo reale con Argos Translate, salva la trascrizione e genera un riassunto finale con Ollama. Tutto offline. Avvio: `teams-traduttore-live/avvia.bat` (dettagli in `teams-traduttore-live/README.md`).

## 📧 Casi da email (ZORG / ZORM / RR)

App locale in [`casi-email-app/`](casi-email-app/) — carichi l'email della richiesta in `.eml` e compila i campi del caso (Request Type/Detail, Damage, Cause Code, Object Part SPARE PART (RC), Service Task Type C2–C5, descrizione strutturata, ecc.), pronti da copiare/esportare. Avvio: `casi-email-app/avvia.bat` (dettagli in `casi-email-app/README.md`).

## 🌤️ App Meteo

App per le previsioni del tempo in [`meteo-app/`](meteo-app/) — apri `meteo-app/index.html` nel browser (o installala come PWA servendola in HTTPS/localhost), oppure avviala come app desktop Electron per Windows con `npm start` in `meteo-app/` (build `.exe` con `npm run dist:win`, dettagli in `meteo-app/README.md`). Dati da Open-Meteo online oppure, in modalità "WRF locale", da una tua simulazione [WRF](https://github.com/wrf-model/WRF) convertita in JSON (`meteo-app/wrf/README.md`).

## 🚗 Garage Manager Pro

App personale per la gestione veicoli in [`garage-manager-pro/`](garage-manager-pro/) — più veicoli (auto/moto/scooter), manutenzione e riparazioni, scadenze con promemoria (assicurazione, revisione, bollo, tagliando a data e km), rifornimenti con consumo l/100 km, analisi spese, archivio documenti/fatture anche con allegati, valore/deprezzamento e statistiche costo-per-km. Dati locali nel browser con backup JSON. Avvio: `garage-manager-pro/avvia.bat` (dettagli in `garage-manager-pro/README.md`).

## 🦕 DinoPedia

App sui dinosauri in [`dinosauri-app/`](dinosauri-app/) — schede con descrizione, misure e curiosità di 13 dinosauri, filtri per era e dieta, preferiti e quiz. Apri `dinosauri-app/index.html` nel browser (dettagli in `dinosauri-app/README.md`).

## 👨‍🔧 Curriculum di Francesco Delli Carri

Sito personale scroll-driven in [`francesco-delli-carri/`](francesco-delli-carri/) — CV di Francesco Delli Carri (Technical Support Engineer): hero con foto, esperienza 2023–oggi, skills e contatti, con animazioni legate allo scorrimento. Apri `francesco-delli-carri/index.html` nel browser (dettagli in `francesco-delli-carri/README.md`).

## 🧾 Ticket Punch — da PDF e Word a tabella Excel

App locale in [`ticket-punch/`](ticket-punch/) — trascini i riassunti ticket in **PDF** o **Word `.docx`** in una griglia stile Excel e per ogni documento viene creata automaticamente una riga con i campi principali (Ticket, Cliente, Owner, Data, Oggetto, Descrizione, Stato, Note) già compilati e modificabili, con ordinamento su/giù cliccando le intestazioni (data cronologica, owner alfabetico, ecc.) e colonne ridimensionabili/adattabili come Excel; la **Descrizione** è riassunta dall'**IA locale (Ollama)** in una frase breve e corretta (con fallback automatico se Ollama non è attivo); salvataggio permanente automatico su disco (`%LOCALAPPDATA%\TicketPunch\data\rows.json`) così le righe restano anche chiudendo e riaprendo; export in **`.xlsx`** o **CSV**. App desktop: **`Ticket Punch.exe`** sul Desktop (`ticket-punch/dist/Ticket Punch.exe`), oppure `ticket-punch/avvia.bat` nel browser (dettagli in `ticket-punch/README.md`).

## 🗓️ Massoni — Turni del gruppo

App installabile (PWA) in [`massoni/`](massoni/) per il gruppo di 6 amici che lavorano su turni: ognuno inserisce i propri turni a mano o con un **ciclo automatico** (es. 2 mattine, 2 pomeriggi, 2 notti, 3 riposi fino alla data scelta), e l'app mostra il calendario del gruppo con i **giorni liberi in comune** (tutti e 6, almeno 5, almeno 4), il prossimo giorno tutti liberi e chi ha inserito i turni. Include il server locale senza dipendenze `server.js` (`avvia-server.bat`) per sincronizzare i telefoni sulla stessa Wi-Fi; su GitHub Pages funziona anche in locale sul singolo telefono. Online: https://fradeca.github.io/agent-office-test/massoni/ (dettagli in `massoni/README.md`).

## 🌟 VitaFacile — la tua vita, semplificata

PWA in italiano in [`vita-facile/`](vita-facile/) che riunisce **dashboard personalizzabile, garage, lavoro/stipendio, fisco, documenti personali, casa, finanze, salute, famiglia, acquisti/garanzie, calendario e assistente AI**. La sezione Garage riusa **Garage Manager Pro** (iframe con dati condivisi) e include la **scadenza patente** (dashboard, Scadenze, Calendario e AI). In **tutte le sezioni** (Lavoro, Fisco, Documenti, Casa, Finanze, Salute, Famiglia, Acquisti, Calendario) il flusso principale è **carica un file → compilazione automatica → salvataggio immediato con allegato**, con **«Correggi i dati»** facoltativo dopo il salvataggio e **«Inserimento manuale»** sempre disponibile; per PDF scansionati il modulo manuale si apre con il file già pronto da allegare. L'assistente AI accede solo alle sezioni autorizzate dall'utente, con motore locale e provider opzionale (Ollama/OpenAI-compatibile). **Inserimento unico e dati collegati**: spese, documenti, scadenze e redditi inseriti in una sezione compaiono automaticamente in tutte quelle pertinenti (es. spese e documenti del Garage in Finanze/Documenti/Calendario, spese sanitarie in Finanze/Fisco, bollette e manutenzioni casa in Finanze/Documenti), in sola lettura nella sezione di destinazione e senza duplicati; l'AI rispetta il consenso anche per i dati collegati. Dati solo nel browser, con blocco app tramite PIN (hash PBKDF2, auto-lock), backup JSON o cifrato `.vfbackup` (AES-GCM con password), importazione validata con anteprima, svuotamento completo dei dati, PWA offline e struttura pronta per Capacitor (Android/iOS). Avvio: `vita-facile/index.html` o `vita-facile/avvia.bat` (dettagli in `vita-facile/README.md`). **Sul telefono**: PWA su https://fradeca.github.io/agent-office-test/vita-facile/ (dopo il push su `main`) oppure APK Android dall'artifact del workflow *VitaFacile Android (APK)* (`.github/workflows/vita-facile-android.yml`); per iPhone anche IPA non firmato dal workflow *VitaFacile iOS (IPA)*.