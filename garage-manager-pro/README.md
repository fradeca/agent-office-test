# 🚗 Garage Manager Pro

Software personale per la gestione della **tua unica auto** — in un'unica dashboard premium, responsive (desktop, tablet, mobile), senza dipendenze e funzionante offline. In home vedi subito foto, chilometri e le scadenze principali (assicurazione, revisione, bollo, tagliando).

## ▶️ Avvio

- Doppio clic su **`avvia.bat`**, oppure apri `index.html` nel browser.
- In alternativa, da questa cartella: `python -m http.server 8000` → http://localhost:8000

Al primo avvio viene caricato un **garage demo con una Fiat Bravo grigia** (con rifornimenti, interventi, spese e documenti) per esplorare subito tutte le funzioni. I dati demo si possono sostituire con il pulsante **Demo** in basso a sinistra (dopo un backup).

## 📂 Funzioni

| Sezione | Cosa fa |
|---|---|
| **Panoramica** | In evidenza subito: foto auto, targa, km e valore + **4 tile scadenze** (Assicurazione, Revisione, Bollo, Tagliando unico con data e km insieme) con data, giorni rimanenti, barra di stato e rinnovo rapido; pulsante **Spesa diesel veloce** (solo importo, senza km/litri obbligatori); poi KPI, grafico spese, promemoria, ultimi interventi/rifornimenti |
| **La mia auto** | Scheda unica del veicolo: foto, dati tecnici, valore/deprezzamento, costo/km e tutte le scadenze (con foto personalizzabile) |
| **Manutenzione** | Storico tagliandi, olio, freni, pneumatici, batteria, revisioni e riparazioni (data, km, officina, costo). Registrando un tagliando si aggiorna automaticamente il prossimo (data +12 mesi, km +intervallo) |
| **Scadenze** | Tutte le scadenze con countdown: **assicurazione RC, revisione, bollo/tassa di circolazione, tagliando (data e km)** + documenti con scadenza. Filtri per urgenza e pulsante **Rinnova +1 anno** |
| **Rifornimenti** | Pieni con km, litri, €/litro (totale calcolato); **consumo l/100 km** calcolato tra un pieno e l'altro, grafico consumi, costo complessivo/km |
| **Spese** | Registro unificato (carburante + manutenzione automatiche + spese manuali: assicurazione, bollo, parcheggio, pedaggi, lavaggio…), donut per categoria, andamento mensile |
| **Documenti** | Archivio di libretto, polizze, fatture, garanzie, manuali — con allegato PDF/foto (fino a ~1,8 MB, conservato nel browser) o semplice riferimento, importo e scadenza (→ promemoria) |
| **Statistiche** | Per veicolo o flotta: costo totale/km, consumo medio, spesa per categoria/mese, consumo per rifornimento, confronto veicoli; aggiornamento rapido di **km attuali e valore** per monitorare il deprezzamento |

### ⏰ Notifiche e promemoria
- Campanella in alto con conteggio delle scadenze critiche (scadute o entro 15 giorni) e badge nel menu.
- Sezione **Promemoria & notifiche** in dashboard e pagina Scadenze filtrate per urgenza.
- Pulsante **Notifiche**: attiva le notifiche del browser per ricevere avvisi su assicurazione, revisione, bollo e tagliando.

### 🔧 Dati e backup
- Tutti i dati restano **solo nel tuo browser** (`localStorage`, chiave `garageManagerPro.v1`): nessun server, nessun account.
- **Esporta** scarica un backup JSON completo; **Importa** lo ripristina su un altro browser/dispositivo.
- Pensata per **una sola auto**: in alto vedi sempre la tua (chip con modello e targa); manutenzione, rifornimenti, spese, documenti e statistiche sono tutti riferiti a lei.

## 📱 iPhone (app PWA)

L'app è pubblicata come **PWA** su GitHub Pages: **https://fradeca.github.io/agent-office-test/garage-manager-pro/**

1. Apri l'URL in **Safari** sull'iPhone
2. Tocca **Condividi → Aggiungi a Home** (icona con la Bravo, nome "Garage")
3. Aprila dall'icona: si apre a schermo intero come una vera app e funziona anche **offline** dopo il primo caricamento

**Dati**: i dati sul telefono sono separati da quelli del PC (restano nel browser del telefono). Per portare la tua auto sul telefono: sul PC premi **Esporta** (backup JSON), inviatelo sul telefono (AirDrop/email/iCloud Drive) e in app premi **Importa**. Da lì in poi registra diesel/spese direttamente dal telefono.

Aggiornamenti: ad ogni nuova versione pubblicata su GitHub l'app si aggiorna da sola (service worker `sw.js`, `CACHE_VERSION`).

## 🛠️ Tecnologia
HTML/CSS/JS vanilla in tre file (`index.html`, `styles.css`, `app.js`), grafici CSS puri, icone SVG inline. Nessuna build necessaria.

**Foto veicoli**: ogni mezzo può avere una propria foto (URL o caricamento dal form veicolo); per la Fiat Bravo è predefinita la foto in `assets/fiat-bravo-grigia.jpg` — David Villarreal Fernández, CC BY-SA 2.0, via Wikimedia Commons (indicata anche sulla scheda).
