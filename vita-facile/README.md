# VitaFacile

PWA in italiano che riunisce in un unico posto documenti, scadenze, auto, lavoro, fisco, casa, finanze, salute, famiglia, acquisti/garanzie, calendario e un assistente AI. È un'app **senza build step** (HTML/CSS/JS vanilla) **local-first**: salva i dati sul dispositivo con archivio cifrato AES-256-GCM tramite passphrase (schede, allegati e Garage), auto-lock, snapshot automatici cifrati, verifica di integrità e backup/ripristino JSON o cifrato `.vfbackup` con importazione validata. In più offre un **account VitaFacile unico con sync cloud cifrata end-to-end su Supabase**: con lo stesso account su telefono e PC l'archivio cifrato si sincronizza automaticamente, e Supabase non può leggere i contenuti.

## Avvio

- **Semplice**: doppio clic su `index.html` oppure su `avvia.bat`.
- **PWA / service worker / installazione**: servi la cartella con un server locale, ad esempio:

  ```powershell
  cd vita-facile
  npx serve .        # oppure: python -m http.server 8080
  ```

  Poi apri `http://localhost:8080` (o la porta indicata). Da Chrome/Edge puoi installarla come app ("Installa app"). Il service worker funziona solo su `localhost` o HTTPS e mette in cache anche il Garage per l'uso offline.

## Tour di primo accesso

La prima volta che si apre l'app su un dispositivo senza dati locali compare una schermata di benvenuto con tre scelte: **Crea account**, **Accedi** (per ritrovare su questo dispositivo i dati già salvati nel proprio account) oppure **Continua senza account**. Dopo la scelta parte l'app; al primo utilizzo viene mostrato un **tour interattivo** con popup ed evidenziazione degli elementi principali: benvenuto, Dashboard, menu delle sezioni, Lavoro e stipendio (buste paga), Documenti, Assistente AI, Profilo/account/sicurezza/backup e schermata finale. Si naviga con **Avanti/Indietro**, i puntini o le frecce della tastiera; **Esc** o **Salta** chiudono il tour. Al termine lo stato viene salvato in `localStorage` (`vitaFacile.tour.v1`) e non viene più mostrato automaticamente; si può riaprire da **Profilo e backup → Rivedi il tour** o dal pulsante **Rivedi il tour** nella barra laterale (forzare con `?tour=1`, disattivare con `?tour=0`). Il file del tour è `js/tour.js`, incluso nella cache del service worker e coperto dai test `tests/test-tour.js` e `tests/e2e-browser.js`. Nessun dato viene inviato: il tour è statico e funziona offline.

## Account VitaFacile e sync cloud cifrata (Supabase)

L'**account VitaFacile** è unico per tutti i dispositivi ed è integrato nell'app: registrandosi sul telefono l'archivio cifrato viene caricato automaticamente nel proprio account; accedendo con lo stesso account sul PC l'archivio viene ripristinato automaticamente. Non esiste un percorso separato di «sync» da configurare: account e sincronizzazione sono la stessa cosa.

- **Primo avvio su dispositivo pulito**: *Crea account* (email + password account + passphrase dell'archivio) crea l'archivio locale cifrato con la propria chiave di recupero e lo carica subito nel proprio account; *Accedi* (email + password account + passphrase dell'archivio) scarica automaticamente i dati dal proprio account. Chi preferisce non registrarsi sceglie *Continua senza account* e può creare/collegare l'account più tardi da *Profilo → Account VitaFacile*.
- **Dispositivi già usati**: da *Profilo → Account VitaFacile* si sceglie **Crea account** (per caricare l'archivio già presente sul dispositivo, richiedendo la passphrase che lo sblocca) oppure **Accedi** (per collegare lo stesso account). Se sul dispositivo ci sono già dati o un archivio locale diverso, prima di sostituirli l'app chiede una **conferma esplicita**; se invece l'archivio locale usa la stessa chiave del proprio account, i dati vengono sincronizzati senza sostituire nulla.
- **Conferma email**: se il progetto Supabase richiede la conferma dell'email, dopo la registrazione l'archivio locale resta creato e protetto e l'app spiega di confermare l'email; dopo la conferma basta accedere con lo stesso account. Per far sì che il link di conferma riporti alla PWA configurare in *Supabase Dashboard → Authentication → URL Configuration* la **Site URL** e le **Redirect URLs** con l'indirizzo della PWA (es. `https://fradeca.github.io/agent-office-test/vita-facile/`), altrimenti il link usa il valore predefinito del progetto.
- **Cosa vede Supabase**: solo contenuti **già cifrati sul dispositivo** con AES-256-GCM (archivio schede, Garage e allegati) e metadati minimi (`kind` = `archive`/`garage`/`attachment`, `item_id`, revisione, IV, dimensione, timestamp). Nomi di file, contenuti delle schede, buste paga e dati del Garage sono dentro il cifrato. La chiave dati dell'archivio (DEK) viene avvolta con la passphrase (PBKDF2-SHA256, 150.000 iterazioni) in un *envelope* salvato in `vf_vaults`; la chiave di cifratura dei contenuti cloud è derivata dalla DEK via HKDF-SHA256. La passphrase e la DEK non lasciano mai il dispositivo in chiaro.
- **Sincronizzazione automatica e multi-dispositivo**: dopo l'accesso o la registrazione la sync parte e si ripete da sola a ogni modifica locale, al ritorno in primo piano dell'app (cambio scheda/finestra, focus) e al ritorno online; resta possibile forzare con «Sincronizza ora» o disattivare l'automatica dal Profilo. L'accesso su un dispositivo pulito o con dati diversi conferma l'archivio e mostra una nuova chiave di recupero; la passphrase locale può essere cambiata in seguito e l'envelope cloud viene riavvolto automaticamente.
- **Conflitti**: ogni scrittura è condizionata alla revisione server; per archivio e Garage vince il salvataggio più recente (`savedAt`), gli allegati sono immutabili e vengono ripristinati/rimossi in base alle revisioni. Se un altro dispositivo ha già aggiornato l'envelope cloud con una passphrase diversa, l'envelope più recente non viene sovrascritto. In caso di errore di rete o conflitto la sync ritenta e mostra lo stato nel Profilo.
- **Cosa NON fa**: non invia dati ai server senza account attivato; *Esci* dall'account rimuove solo la sessione da quel dispositivo e **non** cancella la copia su Supabase né i dati locali cifrati; non recupera una passphrase dimenticata (la chiave di recupero locale non è salvata nel cloud). I metadati (email dell'account, tipo/dimensione/data degli elementi, indirizzo IP lato Supabase) sono visibili al fornitore; il progetto Supabase deve restare su piano gratuito/aderente alle proprie esigenze. Se l'archivio locale usa una protezione precedente senza DEK (configurazione v2), l'app chiede di aggiornare la passphrase prima di sincronizzare.
- **Configurazione progetto Supabase (una tantum, lato sviluppatore)**: il client usa solo il Project URL e la chiave **publishable/anon** in `js/cloud-config.js` (valori pubblici, protetti da RLS). Eseguire `supabase/schema.sql` in *Supabase Dashboard → SQL Editor*: crea `vf_vaults` e `vf_vault_items` con RLS attiva (`auth.uid() = user_id`), grant solo ad `authenticated` e trigger per revisione/timestamp. Non inserire mai `service_role`, `sb_secret_*` o altre chiavi segrete nel repository o nel client (il codice rifiuta una chiave segreta se configurata per errore). Il modulo è `js/cloud-sync.js` (`VF.cloudSync`), testato da `tests/test-cloud-sync.js` con un backend Supabase simulato.

## App per telefono (Android e iPhone)

**1. PWA — subito su qualsiasi telefono (consigliata per iPhone)**
Dopo il push su `main`, apri sul telefono:

`https://fradeca.github.io/agent-office-test/vita-facile/`

- **Android (Chrome)**: menu `⋮` → *Installa app* / *Aggiungi alla schermata Home*.
- **iPhone (Safari)**: *Condividi* → *Aggiungi alla schermata Home*.
L'app si apre a tutto schermo, funziona offline e salva i dati sul telefono; per ritrovarli su un altro dispositivo crea l'account VitaFacile dal telefono e poi accedi con lo stesso account sul PC (email, password e passphrase dell'archivio), oppure usa Esporta/Importa backup.

Sul telefono il layout tiene conto di notch, Dynamic Island e barra di stato (`viewport-fit=cover` + `env(safe-area-inset-*)`): la barra superiore con il titolo della sezione, il menu laterale, i modali, la schermata di blocco, i toast e il tour non vengono più coperti da orario, icone di sistema o home indicator. Le altezze usano `100dvh` quando supportato, così la barra indirizzi del browser mobile non taglia i contenuti.

**2. APK Android nativo (nessuna installazione di strumenti sul PC)**
Il workflow GitHub Actions **VitaFacile Android (APK)** (`.github/workflows/vita-facile-android.yml`) viene eseguito a ogni push su `main` che tocca `vita-facile/**`, oppure a mano da *Actions → VitaFacile Android (APK) → Run workflow*. Al termine:

- scarica l'artifact **VitaFacile-Android-APK** dalla pagina del run, oppure
- scarica `VitaFacile-Android.apk` dalla Release prerelease creata dal run manuale.

Trasferisci l'APK sul telefono e aprilo per installarlo (abilita *Installa app sconosciute* se richiesto). È un APK **debug** firmato con la chiave debug di Android: va bene per uso personale, non per il Play Store. Le build APK generate da GitHub Actions possono avere una firma debug diversa tra un run e l'altro: prima di aggiornare esporta un backup `.vfbackup` da Profilo e backup; se Android rifiuta l'aggiornamento per firma diversa, disinstalla la versione vecchia (perdendo i dati locali) e reimporta il backup nella nuova.

In locale (con Node 20 e Android Studio/JDK 21):

```bash
cd vita-facile
npm install
npm run android:add     # crea la cartella android/ (solo la prima volta)
npm run android:build   # genera android/app/build/outputs/apk/debug/app-debug.apk
```

**3. iPhone — IPA non firmato**
Il workflow **VitaFacile iOS (IPA)** (`.github/workflows/vita-facile-ios.yml`) produce `VitaFacile.ipa` non firmato (artifact `VitaFacile-iOS-IPA` o prerelease). Per installarlo su iPhone serve firmarlo con il proprio account Apple (Xcode, AltStore/SideStore o servizio di firma). Senza firma, su iPhone usa la PWA al punto 1.

## Aggiornare l'app già installata

- **PWA installata da browser (PC, Android, iPhone/iPad)** — si aggiorna da sola: apri l'app con connessione attiva, il service worker usa la rete prima e la cache come riserva, e la nuova cache `vitafacile-v20` sostituisce la precedente. Se compare l'avviso *«Nuova versione di VitaFacile disponibile: ricarica l'app per aggiornare»* ricarica (o chiudi e riapri l'app). Non serve reinstallare e i dati locali restano sul dispositivo. Dopo il primo caricamento online tornano a funzionare anche offline.
- **APK Android** — non si aggiorna dalla PWA: scarica l'APK dall'artifact o dalla prerelease del nuovo workflow, esporta prima un backup `.vfbackup` e installalo (vedi la nota sulla firma debug sopra).
- **EXE Windows** — scarica il nuovo `VitaFacile-Setup.exe`/`VitaFacile-Portable.exe` dalla nuova prerelease o dall'artifact e installa/sostituisci la versione precedente; i dati locali restano nella cartella dati dell'app, ma è consigliato esportare un backup prima.
- **IPA iOS** — l'IPA non firmato va rifirmato e reinstallato con il proprio account Apple; in alternativa usa la PWA, che si aggiorna da sola e conserva i dati.

In ogni caso le modifiche entrano nell'app pubblicata solo dopo il merge su `main` (e il completamento del deploy GitHub Pages / della build della piattaforma).

## Sezioni

| Sezione | Contenuti |
| --- | --- |
| **Dashboard** | Widget personalizzabili: scadenze urgenti, spese mensili/annuali, ultimi documenti, mini-calendario, notifiche, collegamenti rapidi, accesso diretto all'AI. |
| **Garage** | **Garage Manager Pro** integrato tramite iframe: veicoli, manutenzione, scadenze (assicurazione, revisione, bollo, tagliando, **scadenza patente**), rifornimenti, spese, documenti e statistiche. I dati sono condivisi tra le due app. La scadenza patente compare nella dashboard del Garage, nell'elenco Scadenze, nei dettagli veicolo, nel Calendario di VitaFacile e nelle risposte dell'assistente; il pulsante **Rinnova +10 anni** aggiorna la data. |
| **Lavoro e stipendio** | Profilo lavorativo, **caricamento busta paga PDF con riconoscimento automatico**: il cedolino viene letto sul dispositivo e mese, lordo, netto, contributi, trattenute, IRPEF, TFR, ferie, permessi e straordinari vengono salvati subito (con il PDF allegato); restano possibili correzioni e inserimento manuale per PDF scansionati. Inclusi andamento netto, TFR, ferie/permessi, simulatore RAL → netto, confronto cedolini, spiegazione AI. |
| **Fisco** | Documenti fiscali per anno (730, CU, F24…), riepilogo reddito/imposte/rimborsi, spese detraibili, spiegazioni. **Caricamento documento fiscale** con riconoscimento automatico di tipo, anno, reddito, imposte, rimborso, spese e scadenza: salvataggio immediato con file allegato. |
| **Documenti personali** | Archivio con ricerca e filtri, upload di PDF/immagini con **riconoscimento automatico** di tipo documento, ente, data di emissione e scadenza, salvataggio immediato con anteprima, download e correzione facoltativa. |
| **Casa** | Immobili, canone/mutuo, bollette con consumi e analisi, manutenzioni, garanzie elettrodomestici, documenti casa. Ogni voce si carica da file (bolletta, fattura/verbale, scontrino/certificato garanzia, atto/APE/contratto): i campi vengono compilati e salvati subito, con allegato. |
| **Finanze** | Entrate/uscite per mese, grafici 6 mesi, analisi automatica, budget per categoria, movimenti, abbonamenti, prestiti/rate, obiettivi di risparmio. **Caricamento ricevuta o estratto conto**: tipo, data, descrizione, categoria, importo e metodo compilati e salvati automaticamente. |
| **Salute** | Spese sanitarie e detrazione stimata, appuntamenti, referti, farmaci, certificati in scadenza, promemoria. **Caricamento referto, ricetta, certificato o ricevuta**: tipo, titolo, data, struttura, scadenza, importo ed esito compilati e salvati subito con allegato. |
| **Famiglia** | Profili dei familiari, attività e scadenze condivise, spese condivise, documenti collegati. **Caricamento comunicazione, ricevuta o promemoria**: titolo, tipo, data, ora e importo compilati e salvati automaticamente; i documenti dal profilo familiare restano collegati al familiare. |
| **Acquisti e garanzie** | Prodotti, scontrini, stato garanzia, riparazioni, valore complessivo. **Caricamento scontrino o fattura**: prodotto, marca, modello, categoria, data acquisto, prezzo, negozio e garanzia (mesi e scadenza) compilati e salvati subito con allegato. |
| **Calendario e scadenze** | Calendario mensile aggregato da tutte le sezioni con filtri, agenda del giorno, completamento e posticipi. **Caricamento documento o avviso**: titolo, categoria, data, importo, priorità e promemoria compilati e salvati subito. |

## Caricamento file e compilazione automatica

In **tutte le sezioni** il flusso principale è *prima il file, poi i dati*: si sceglie un PDF, una foto o un file di testo (elaborati solo nel browser) e `js/files.js` riconosce i campi della sezione, li compila e salva subito la scheda con il file allegato. Dopo il salvataggio compare **«Correggi i dati»** per modificare facoltativamente qualsiasi campo; **«Inserimento manuale»** resta sempre disponibile. Lo stesso vale per i moduli di modifica: caricando un file nel campo allegato i campi vengono compilati automaticamente e si può sempre correggerli prima di salvare.

- **PDF scansionati o illeggibili**: se non c'è testo leggibile l'app lo segnala, propone **«Compila manualmente»** con il modulo precompilato per quanto possibile e **il file già pronto per essere allegato** al salvataggio.
- **Modifica di una scheda esistente**: se non si sceglie un nuovo file, l'allegato attuale viene conservato (dove previsto è possibile rimuoverlo).
- I dati ricavati dal file sono sempre visibili e modificabili prima e dopo il salvataggio; le voci collegate generate da altre sezioni restano in sola lettura.
| **Assistente AI** | Motore locale deterministico + provider opzionale (Ollama o API compatibile OpenAI), autorizzazioni per sezione, analisi di PDF/immagini, storico e audit locale. |

## Collegamenti automatici tra sezioni

Inserisci un dato **una sola volta**: `js/sync.js` lo propaga in modo idempotente alle sezioni collegate, senza duplicati e senza dover ripetere l'inserimento.

| Origine | Dove compare automaticamente |
| --- | --- |
| **Garage** — interventi, rifornimenti, spese | Movimenti in **Finanze** (categoria Trasporti) |
| **Garage** — documenti con scadenza | Documenti in **Documenti personali** + scadenze nel **Calendario** (senza duplicati) |
| **Casa** — bollette e manutenzioni con costo | Movimenti in **Finanze** |
| **Casa** — bollette e documenti casa con file | Documenti in **Documenti personali** |
| **Salute** — spese sanitarie | Movimenti in **Finanze** + riepilogo e detrazione stimata in **Fisco** |
| **Famiglia** — spese condivise | Movimenti in **Finanze** |
| **Acquisti** — acquisti e riparazioni | Movimenti in **Finanze** + scontrini in **Documenti personali** |
| **Garage** — scadenza patente | Scadenza in **Calendario e scadenze** e nella dashboard (sezione Garage) |
| **Lavoro** — buste paga con file (anche caricate automaticamente da PDF) | Documenti in **Documenti personali**; reddito lordo da buste paga in **Fisco** |

Le voci generate sono **in sola lettura** nelle sezioni di destinazione e riportano il badge della sezione di origine: per modificarle o eliminarle si usa la sezione di origine, così tutti i dati restano allineati. Le scadenze restano quelle della sezione di origine (nessuna copia nel Calendario).

## Assistente AI e privacy

- L'assistente legge **solo le sezioni autorizzate** dall'utente. Al primo avvio le autorizzazioni sono tutte da confermare (`consentConfirmed: false`): finché non premi **«Confermo le autorizzazioni»** l'assistente non accede ai dati e spiega solo come funziona.
- Ogni sezione ha un interruttore dedicato; disattivandola i suoi dati non vengono più inclusi nel contesto. La revoca blocca tutto fino a nuova conferma.
- Anche i **dati collegati** rispettano il consenso della sezione di origine: ad esempio, se Garage non è autorizzato, l'assistente non cita le spese auto nemmeno quando risponde sulle Finanze o sui Documenti.
- **Motore locale** (predefinito): risposte generate sul dispositivo, nessuna richiesta di rete.
- **Ollama / API esterna** (opzionale, dalle impostazioni): viene inviato solo il contesto delle sezioni autorizzate all'endpoint scelto. Richiede consenso confermato.
- Le domande poste vengono registrate in un **audit locale** (`settings.ai.audit`) con sezioni autorizzate e provider usato.
- L'analisi file (`PDF` con testo, TXT, CSV, immagini) riconosce date e tipo di documento e permette di salvare il file nei Documenti personali o creare una scadenza.
- La lettura dei PDF avviene interamente nel browser (`js/files.js`): nessun file viene inviato a servizi esterni. Se il PDF è una scansione senza testo, l'app lo segnala e propone il modulo manuale con il file già pronto per essere allegato.
- L'assistente non fornisce diagnosi mediche né consulenza fiscale/legale definitiva.

## Dati, sicurezza e backup

- Chiavi `localStorage`: `vitaFacile.archive.v1` (envelope cifrato AES-GCM di schede e Garage), `vitaFacile.v1` (solo se l'archivio è in chiaro), `garageManagerPro.v1` (copia materializzata del Garage solo mentre l'app è sbloccata), `vitaFacile.security.v1` (configurazione v3 PBKDF2/KEK/DEK e chiave di recupero) e `vitaFacile.cloud.v1` (solo se l'account è collegato: sessione Supabase, stato sync e revisioni base; non contiene passphrase né chiavi). Gli allegati sono in IndexedDB (`vitaFacile.attachments`) e vengono cifrati con la stessa chiave AES-256-GCM; gli snapshot cifrati sono in `vitaFacile.snapshots`.
- **Cifratura dell'archivio e passphrase** (in *Profilo e impostazioni*): il modello è a chiavi separate: una **DEK** casuale AES-256-GCM cifra archivio, allegati e snapshot; una **KEK** derivata dalla passphrase con PBKDF2-SHA256 (150.000 iterazioni, salt casuale, 512 bit: verificatore + KEK) avvolge la DEK. Il cambio passphrase riavvolge solo la DEK, senza ricifrare i documenti. All'attivazione viene mostrata **una sola volta una chiave di recupero** (128 bit, 32 caratteri esadecimali) che avvolge separatamente la stessa DEK: consente di reimpostare la passphrase se dimenticata e può essere rigenerata dal profilo. La chiave di sessione vive solo in memoria, viene eliminata al blocco e dopo inattività configurabile (1/5/15/30/60 minuti) e quando l'app resta in background oltre 30 secondi. I tentativi falliti sono rallentati con blocco progressivo persistente (5 → 30 s, 10 → 5 min, 15 → 15 min) anche dopo un ricaricamento. Per le nuove configurazioni servono almeno 8 caratteri (meglio una frase); i vecchi PIN restano compatibili e vengono migrati con una chiave di recupero. Se dimentichi passphrase e chiave di recupero, i dati cifrati non sono recuperabili.
- **Backup, integrità e recupero**: da *Profilo e impostazioni* si esporta/importa un JSON in chiaro (con conferma esplicita se l'archivio è cifrato) oppure un backup cifrato `.vfbackup` (AES-GCM 256 + PBKDF2-SHA256, password minima 8 caratteri, non recuperabile se dimenticata). Con la cifratura attiva vengono creati automaticamente snapshot cifrati giornalieri (fino a 4, ripristinabili dal profilo) e si può verificare l'integrità crittografica di archivio, tutti gli allegati cifrati e tutti gli snapshot. L'API key dell'assistente AI non viene inclusa nei backup e non viene sovrascritta dall'importazione.
- **Importazione sicura e migrazioni**: controllo di dimensione/formato/versione del backup, rimozione di chiavi pericolose (`__proto__`, `constructor`, `prototype`), normalizzazione dei tipi, anteprima con conteggio delle voci e conferma esplicita prima di sostituire i dati. I dati hanno una versione di schema (`schemaVersion`) con migrazioni automatiche dai backup vecchi; un backup o dati locali creati con una versione più recente vengono rifiutati senza sovrascrivere nulla. Se la scrittura fallisce durante l'importazione (es. spazio esaurito), l'archivio in memoria e su disco viene ripristinato allo stato precedente. Dati locali danneggiati o di una versione futura non vengono sovrascritti: l'app mostra la schermata di recupero per importare un backup o ripartire in sicurezza. Gli snapshot cifrati vengono ri-cifrati automaticamente quando cambia la chiave dell'archivio e rimossi quando la cifratura viene disattivata.
- **Aggiornamenti PWA**: il service worker usa la rete prima e la cache come riserva offline per evitare di mescolare HTML nuovo e JavaScript vecchio dopo un aggiornamento; l'app controlla gli aggiornamenti al ritorno in primo piano e avvisa quando è pronta una nuova versione.
- **Svuota dati**: elimina da questo dispositivo dati VitaFacile, Garage, PIN e impostazioni (con doppia conferma e proposta di esportare prima un backup); dopo lo svuotamento l'app resta vuota e non ricarica la demo.
- **Ripristina demo** sostituisce i dati attuali con il dataset dimostrativo (scadenze con date relative a oggi, inclusa una scadenza scaduta di proposito).

## Test automatici

I test Node coprono cifratura (AES-GCM, AAD, manomissione, DEK/KEK, chiave di recupero), sicurezza (config v3, cambio passphrase senza rekey, recupero, rotazione chiave, legacy, migrazione v2→v3, throttling persistente, sostituzione archivio al ripristino e accesso dalla schermata di blocco), archivio (blocco/sblocco, allegati e snapshot cifrati, verifica integrità, rekey, migrazioni schema, backup cifrato/ripristino su dispositivo pulito, rollback import interrotto), PWA (install/activate/fetch offline, completezza asset, CSP, `postMessage` con origin), tour di primo accesso (`test-tour.js`), layout mobile/safe-area (`test-mobile.js`) e account/sync cloud cifrata (`test-cloud-sync.js` con backend Supabase simulato: registrazione con o senza conferma email, upload automatico, ripristino telefono→PC su dispositivo pulito, conferma esplicita per dati o archivi locali diversi, sync con stessa DEK, upload di un archivio esistente, link email `consumeAuthRedirect`, sync su focus/visibility, envelope PBKDF2, cifratura client-side, schema/RLS, revisioni e conflitti, allegati, cambio passphrase, refresh sessione, rifiuto di chiavi segrete).

```bash
cd vita-facile
npm install
npm test
```

Gli stessi test girano nel workflow GitHub Actions `.github/workflows/vita-facile-tests.yml`. È incluso anche un test end-to-end in Chrome headless (`npm run test:e2e`, richiede Chrome/Edge installato oppure la variabile `CHROME_PATH`) che verifica dall'interfaccia gate di primo avvio con «Crea account / Accedi / Continua senza account», sezione «Account VitaFacile» nel Profilo, attivazione cifratura, visualizzazione della chiave di recupero, blocco/sblocco, recupero, cambio passphrase, rotazione chiave, backup/import, service worker e rimozione cifratura.

## Struttura

```
vita-facile/
  index.html, styles.css, manifest.webmanifest, sw.js, icons/, avvia.bat
  package.json, .gitignore
  scripts/prepare-www.js   # asset web → www/ per Capacitor
  tests/                   # test automatici Node (npm test)
  supabase/schema.sql      # tabelle/RLS/trigger per la sync cloud cifrata (da eseguire una volta nel SQL Editor)
  garage/                 # Garage Manager Pro copiato quasi invariato
  js/
    util.js, ui.js, charts.js, crypto.js, attachments.js, files.js, seed.js, store.js, security.js, cloud-config.js, cloud-sync.js, sync.js, calc.js, deadlines.js
    views-base.js, views-dash.js, views-work.js, views-casa.js, views-finanze.js,
    views-salute.js, views-famiglia.js, views-acquisti.js, views-calendario.js
    ai.js, tour.js, app.js
  capacitor.config.json
  android/, ios/, www/     # generati (ignorati da git): npm run android:add / ios:add
```

`garage/app.js` contiene solo una piccola aggiunta rispetto all'originale: invia `postMessage({type:"vf-garage-data", data})` al parent dopo ogni salvataggio e risponde a `{type:"vf-request-garage"}`. VitaFacile ascolta il messaggio, aggiorna i widget e il calendario, esegue la sincronizzazione con `sync.js` e può richiedere i dati all'iframe.

## Diventare app Android/iOS (Capacitor)

La struttura è già pronta per essere impacchettata con [Capacitor](https://capacitorjs.com/), senza riscrivere il codice e senza build step per la PWA. Dalla cartella `vita-facile/`:

```bash
npm install
npm run prepare-www          # copia gli asset web in www/ (cartella usata da Capacitor)
npm run android:add          # crea il progetto android/ (solo la prima volta)
npm run android:build        # APK debug in android/app/build/outputs/apk/debug/app-debug.apk
# iOS (solo da macOS con Xcode/CocoaPods):
npm run ios:add
npm run ios:sync
```

`capacitor.config.json` contiene `appId: "it.vitafacile.app"`, `appName: "VitaFacile"` e `webDir: "www"`: `scripts/prepare-www.js` copia in `www/` solo i file dell'app (`index.html`, `styles.css`, `manifest.webmanifest`, `sw.js`, `js/`, `icons/`, `garage/`), escludendo `node_modules/`, `android/`, `ios/` e i file di progetto. Se modifichi i file web, ripeti `npm run prepare-www` e poi `npx cap sync android` / `npx cap sync ios` prima di ricompilare. I workflow GitHub Actions `.github/workflows/vita-facile-android.yml` e `vita-facile-ios.yml` fanno tutto da soli a ogni push su `main` (vedi *App per telefono*). Per iOS serve macOS con Xcode; l'IPA prodotto senza firma va firmato per essere installato. Il salvataggio resta locale sul dispositivo (WebView `localStorage` cifrato, più l'archivio allegati IndexedDB cifrato), con snapshot automatici cifrati, verifica di integrità e backup JSON o cifrato `.vfbackup`.

## Note

- Nessuna dipendenza esterna e nessun dato inviato a server senza che l'utente attivi la sync cloud o un provider AI: funziona offline una volta caricata (service worker) o aprendo direttamente `index.html`. Con la sync cloud attiva vengono inviati a Supabase solo contenuti cifrati sul dispositivo e metadati minimi.
- Esportazione/importazione JSON in chiaro oppure backup cifrato `.vfbackup` (AES-GCM + PBKDF2); cifratura dell'archivio e allegati, PIN, snapshot automatici, sync cloud cifrata e verifica integrità richiedono un contesto sicuro (`localhost`/HTTPS) e WebCrypto. I provider AI esterni sono opzionali e richiedono una conferma esplicita prima di inviare il contesto.
- Le notifiche browser richiedono il consenso dell'utente e un contesto sicuro (`localhost`/HTTPS).
- Progetto dimostrativo: non sostituisce servizi ufficiali, medico, commercialista o consulente finanziario.
