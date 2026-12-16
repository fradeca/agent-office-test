# Massoni — Turni del gruppo

App semplice per il gruppo di amici che lavorano su turni: inserisci i turni di tutti e 6 (a mano o con un ciclo automatico, es. **2 mattine, 2 pomeriggi, 2 notti, 3 riposi**) e l'app ti dice subito **quando siete liberi in comune**.

Funziona interamente sul telefono: **niente server, niente account, niente codici**. Si installa come app (PWA) e funziona anche offline.

- **App online:** https://fradeca.github.io/agent-office-test/massoni/
- **Dati:** restano solo sul telefono dove usi l'app (puoi salvarne una copia con Esporta backup).

---

## Come si usa (3 passi)

1. Apri l'app e scrivi il tuo nome.
2. Nella scheda **Turni** inserisci i tuoi turni: tocca un giorno per scegliere **Mattina**, **Pomeriggio**, **Notte**, **Giornaliero**, **Riposo** (o rimuoverlo), oppure imposta un **Ciclo automatico** (es. 2 Mattina · 2 Pomeriggio · 2 Notte · 3 Riposo, fino alla data che vuoi) e l'app compila tutto in un tocco.
3. Per aggiungere i turni dei tuoi amici tocca **Cambia persona** in alto nella scheda Turni (oppure **Profilo → Le 6 persone**): scegli la persona, rinominala e inserisci i suoi turni o il suo ciclo. Puoi farlo tutte le volte che vuoi.

Fatto: nella scheda **Gruppo** e **Liberi** vedi i giorni liberi di tutti.

---

## Le 4 sezioni

| Sezione | Cosa mostra |
| --- | --- |
| **Turni** | Il calendario del mese della persona selezionata, con i conteggi di Mattina, Pomeriggio, Notte, Giornaliero e Riposo. Tocca un giorno per cambiarlo. Il pulsante in alto **Cambia persona** passa da un amico all'altro. La card **Ciclo automatico** genera i turni a ripetizione (scegli quanti turni di ogni tipo, data di inizio e di fine, con anteprima). |
| **Gruppo** | Il calendario di tutti: ogni giorno mostra quanti dei 6 sono liberi (`x/6`). Verde pieno = tutti liberi; evidenziati anche i giorni con almeno 4 liberi. Puoi filtrare per una singola persona. Tocca un giorno per il dettaglio di tutti e 6. |
| **Liberi** | Il **prossimo giorno in cui sono tutti liberi** e l'elenco dei giorni liberi in comune, con filtro **Tutti e 6 / Almeno 5 / Almeno 4**. In alto c'è anche il controllo di chi ha già dei turni nei prossimi 30 giorni. |
| **Profilo** | Scegli e rinomina le 6 persone, esporti/importi un backup, installi l'app sul telefono. |

### Un "giorno libero" per l'app

Una persona è **libera** in un giorno solo se quel giorno ha il turno **Riposo (R)**. Un giorno senza turni è "Non inserito" e non conta né come libero né come lavorativo: così il confronto è corretto appena hai compilato i turni di tutti.

Il ciclo automatico **sostituisce** i turni già presenti nel periodo scelto (l'app chiede conferma). Dopo puoi sempre correggere i singoli giorni a mano, e il ciclo resta salvato per essere modificato o rigenerato.

---

## Installare l'app sul telefono

- **iPhone:** apri l'indirizzo in **Safari**, tocca **Condividi** e poi **Aggiungi a Home**.
- **Android:** apri l'indirizzo in **Chrome**, tocca il menu **⋮** e scegli **Installa app** (o **Aggiungi a schermata Home**).

Dopo l'installazione l'app si apre a schermo intero come una normale app e funziona anche senza connessione.

---

## Backup e privacy

- **Esporta backup** (in Profilo) scarica un file `massoni-backup-AAAA-MM-GG.json` con tutte le 6 persone e i loro turni. **Importa backup** lo ripristina su questo o su un altro telefono (chiede conferma prima di sostituire i dati).
- I dati sono salvati solo nella memoria del browser (`localStorage`) su quel telefono. Non esistono account né servizi esterni. Se cancelli i dati del sito o cambi telefono senza backup, i dati si perdono: esporta ogni tanto una copia.
- Vuoi i turni anche sul telefono di un amico? Esporta il backup da qui e importalo là (oppure aprite l'app sullo stesso telefono).

---

## Note tecniche

- App statica (HTML/CSS/JS puro, nessuna dipendenza, nessuna build) pubblicata con GitHub Pages da questo repository.
- File: `index.html`, `styles.css`, `core.js` (logica di date, cicli e giorni liberi), `app.js` (interfaccia e salvataggio locale), `sw.js` + `manifest.webmanifest` + `icons/` (PWA offline), `test-core.js`.
- Test della logica: `npm test` (oppure `node test-core.js`).
- Per aggiornare l'app pubblicata: modifica i file, aumenta `CACHE_VERSION` in `sw.js` e fai commit/push di questa cartella.
