# 🦕 DinoPedia · Il mondo dei dinosauri

App divulgativa in HTML/CSS/JavaScript vanilla (nessun framework, nessuna build,
nessuna chiave API, nessun server necessario). Presenta i dinosauri più famosi
della storia con scheda completa e descrizione, in tema giungla preistorica.

## Funzioni

- **13 schede dinosauro**: Tirannosauro, Triceratops, Brachiosauro, Stegosauro,
  Velociraptor, Spinosauro, Diplodoco, Allosauro, Ankylosauro, Iguanodonte,
  Argentinosauro, Troodonte e Plateosauro — ognuna con nome scientifico, significato del nome,
  descrizione, misure (lunghezza, altezza, peso), era, dieta, luogo e curiosità
- **Scheda dettagliata** (clic su *Scopri di più*): descrizione completa, barra
  di confronto lunghezza con l'Argentinosauro, riga "Lo sapevi?" e azioni rapide
- **Ricerca** per nome (anche scientifico), significato, descrizione o luogo
- **Filtri per era** (Triassico / Giurassico / Cretaceo) e **per dieta**
  (carnivoro / erbivoro / onnivoro), cliccabili anche dalle card della
  timeline delle ere
- **Ordinamento**: per nome, più lungo, più pesante, per era
- **Preferiti** (★) salvati nel browser, con filtro "Solo preferiti"
- **Quiz "Indovina il dinosauro!"**: descrizione + indizi e 4 opzioni,
  punteggio, feedback con curiosità; avviabile anche dalla scheda di un
  dinosauro (*Quiz su di lui*)
- Timeline delle ere geologiche (Triassico, Giurassico, Cretaceo)
- Tema responsive, accessibile (dialog nativo, `aria-live`, focus visibile,
  `prefers-reduced-motion`)

## Avvio

Apri semplicemente `index.html` nel browser, oppure avvia un server locale:

```powershell
# PowerShell (con Python)
cd dinosauri-app
python -m http.server 8000
# poi apri http://localhost:8000
```

In alternativa, con Node.js:

```powershell
npx serve dinosauri-app
```

## Struttura

| File | Descrizione |
|---|---|
| `index.html` | Struttura della pagina: hero, timeline, filtri, griglia, quiz, modale |
| `styles.css` | Stili, tema giungla/terracotta, badge per era e dieta, modale e quiz |
| `data.js` | I dati dei dinosauri (descrizioni, misure, curiosità) |
| `app.js` | Logica: rendering griglia, filtri/ricerca/ordinamento, preferiti, modale, quiz |

> Le misure sono valori indicativi "circa", basati sulle stime paleontologiche
> più recenti: per molti dinosauri si conoscono solo frammenti di scheletro.
