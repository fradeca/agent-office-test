# Massoni — Turni del gruppo

App per il gruppo di amici che lavorano su turni: ognuno inserisce i propri turni (a mano o con un ciclo automatico, es. **2 mattine, 2 pomeriggi, 2 notti, 3 riposi**) e l'app confronta i calendari per far vedere **i giorni liberi in comune**. Turni disponibili: **Mattina, Pomeriggio, Notte, Giornaliero, Riposo**.

App installabile sul telefono (PWA), funziona offline e i dati restano sul dispositivo finché non la si collega al server del gruppo.

- **App online (GitHub Pages):** https://fradeca.github.io/agent-office-test/massoni/
- **Server locale (opzionale, per sincronizzare tra più telefoni):** `node server.js` → `http://<ip-del-pc>:8787`

---

## Cosa fa

| Sezione | Cosa permette di fare |
| --- | --- |
| **Turni** | Calendario mensile del tuo profilo. Tocca un giorno per assegnare **Mattina (M)**, **Pomeriggio (P)**, **Notte (N)**, **Giornaliero (G)**, **Riposo (R)** o rimuovere il turno. In cima vedi i conteggi del mese. Con **Ciclo automatico** scegli la sequenza (es. 2 M, 2 P, 2 N, 3 R oppure 5 Giornaliero + 2 Riposo), la data di inizio e di fine (default: oggi → 31/12 dell'anno prossimo) e l'app compila tutti i giorni in un tocco. |
| **Gruppo** | Calendario condiviso: ogni giorno mostra quanti dei 6 amici sono liberi (`x/6`). Verde pieno = tutti liberi, evidenziati i giorni con almeno 4 liberi. Filtra per singola persona per vederne i turni. Tocca un giorno per il dettaglio di tutti e 6, con il pulsante per correggere il tuo turno. |
| **Liberi** | Il **prossimo giorno in cui sono tutti liberi**, la lista dei giorni liberi in comune da oggi in avanti con filtri **Tutti e 6 / Almeno 5 / Almeno 4**, e il controllo di chi ha già inserito i turni nei prossimi 30 giorni. |
| **Profilo** | Cambia il tuo nome, scegli il tuo profilo tra i 6 (segnaposto "Persona 1…6" finché ognuno non occupa il suo), collega/scollega la sincronizzazione, invita gli amici, esporta/importa un backup, installa l'app sul telefono. |

### Come Funziona un "giorno libero"

Per l'app una persona è **libera** in un giorno solo se quel giorno ha esplicitamente il turno **Riposo (R)**. Un giorno senza alcun turno è "Non inserito" e non conta né come libero né come lavorativo: così il confronto è affidabile appena tutti hanno compilato i propri turni.

Il ciclo automatico **sovrascrive** i turni già presenti nel periodo scelto (previo avviso); dopo la generazione puoi comunque correggere i singoli giorni a mano, e il ciclo resterà memorizzato per essere modificato o rigenerato.

---

## Uso su GitHub Pages (senza server)

Aprendo l'indirizzo Pages ogni telefono salva i propri dati in locale (`localStorage`), quindi:

- funziona offline e si installa come app (Safari → Condividi → Aggiungi a Home; Chrome → menu ⋮ → Installa app);
- i turni **non** sono condivisi tra telefoni diversi: ogni dispositivo vede solo i propri dati (più quelli eventualmente importati da un backup);
- per condividere i turni in tempo reale serve il server locale descritto sotto.

> Nota: una pagina HTTPS (GitHub Pages) non può chiamare un server `http://` non cifrato in rete locale, per questo il modo semplice per usare il gruppo con la sincronizzazione è che tutti aprano l'indirizzo del server del PC (sotto).

---

## Server del gruppo (sincronizzazione tra i 6 amici)

Serve **Node.js 18+**. Nessuna dipendenza da installare.

### Avvio su Windows

1. Doppio clic su **`avvia-server.bat`** (oppure `npm start` in questa cartella).
2. La finestra mostra gli indirizzi da usare:

   ```
   Su questo PC:   http://localhost:8787
   Dai telefoni (stessa Wi-Fi del PC):
     http://192.168.1.10:8787
   ```

3. La prima volta Windows può chiedere l'autorizzazione del firewall: consentire sulla rete privata (oppure lanciare una volta **`apri-firewall.bat`** come amministratore per aprire la porta 8787).
4. Lascia la finestra aperta mentre usate l'app. Per spegnere: chiudi la finestra o `Ctrl+C`.

I dati del gruppo vengono salvati in `data/massoni-data.json` (ignorata da git).

### Come si collegano gli amici

1. Ogni amico apre **dal telefono** l'indirizzo del server mostrato nella finestra (es. `http://192.168.1.10:8787`), sulla stessa Wi-Fi di casa.
2. L'app riconosce il server e si collega da sola: **sceglie il proprio profilo tra i 6** (quelli "attivi" sono dei compagni, quelli "liberi" sono da occupare), scrive il nome e inizia a inserire i turni.
3. Da lì ogni modifica viene inviata al server (dopo circa 1 secondo) e ripresa dagli altri telefoni (controllo automatico ogni 15 secondi e quando l'app torna in primo piano). Se due dispositivi modificano lo stesso profilo, vince la modifica più recente.
4. In **Profilo → Sincronizzazione gruppo** c'è anche l'elenco degli indirizzi da copiare e inviare su WhatsApp.

Se un amico ha già aperto la versione su GitHub Pages, può comunque andare in **Profilo → Sincronizzazione gruppo**, inserire l'indirizzo del server e toccare **Collega**: se state usando l'app da un indirizzo HTTPS e il server è in HTTP locale, l'app ti suggerisce di aprire direttamente l'indirizzo del server. L'app installata dall'indirizzo del server funziona anche come PWA.

### Se un amico è fuori casa

Il server è raggiungibile solo dalla stessa rete del PC. Da fuori casa si può esporre tramite un tunnel (es. Cloudflare Tunnel, Tailscale Funnel) che fornisca un indirizzo **HTTPS**, da inserire in Profilo → Sincronizzazione gruppo. In alternativa c'è sempre il backup manuale via JSON.

### Opzioni server

| Variabile | Default | Significato |
| --- | --- | --- |
| `PORT` | `8787` | Porta HTTP |
| `HOST` | `0.0.0.0` | Interfaccia di ascolto |

### API (usata dall'app)

| Metodo | Percorso | Descrizione |
| --- | --- | --- |
| GET | `/api/health` | `{ ok: true, app: "massoni", ... }` — usata per il rilevamento automatico |
| GET | `/api/info` | Elenco degli indirizzi LAN del server (per l'elenco inviti) |
| GET | `/api/state` | Tutti i profili salvati |
| PUT | `/api/people/:id` | Salva il profilo (`p1`…`p6`); un record con `updatedAt` più vecchio di quello già presente viene ignorato |

Il server valida e ripulisce i dati in ingresso (solo date `AAAA-MM-GG` valide e turni `M/P/N/G/R`, nome max 40 caratteri, colore esadecimale), non serve alcun file statico esterno e non espone la cartella `data/`.

---

## Backup, privacy, note tecniche

- **Backup:** Profilo → Esporta backup scarica `massoni-backup-AAAA-MM-GG.json` (tutti i profili di quel dispositivo + il tuo `me`). Importa backup ripristina un file esportato (chiede conferma).
- **Privacy:** senza server nulla esce dal telefono; con il server, sul PC restano solo nomi, colori e turni delle 6 persone. Nessun account, nessun tracciamento, nessun servizio esterno.
- **Offline:** un service worker (`sw.js`) mette in cache l'app; le modifiche fatte offline si sincronizzano appena torna la connessione al server.
- **Struttura:** `index.html` (shell), `styles.css` (tema scuro mobile-first), `core.js` (logica pura: date, cicli, giorni liberi, formattazione italiana), `app.js` (UI, stato locale, sync), `sw.js` + `manifest.webmanifest` + `icons/` (PWA), `server.js` (server HTTP senza dipendenze), `test-core.js`.
- **Test:** `npm test` esegue i test della logica (date, cicli, giorni liberi). I file `.bat` sono solo per Windows.

---

## Pubblicazione

L'app è statica in questa cartella ed è pubblicata tramite GitHub Pages da `main`. Per aggiornarla: modifica i file qui, aumenta `CACHE_VERSION` in `sw.js` e fai commit/push della cartella `massoni/`.

Indirizzo: **https://fradeca.github.io/agent-office-test/massoni/**
