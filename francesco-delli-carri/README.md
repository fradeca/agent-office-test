# Curriculum di Francesco Delli Carri

Sito personale scroll-driven (stile "pagina che scorre come un video"): apri
[`index.html`](index.html) nel browser, non serve alcun server.

## Struttura

- `index.html` — contenuti del CV: hero con foto, manifesto, striscia di ambiti
  (farmaceutica / robotica / linee automatizzate), esperienza lavorativa,
  skills e contatti. Ogni esperienza è una "scena" a tutto schermo: foto a
  piena pagina (stile sticky, resta ferma mentre scorri), titolo gigante del
  datore che attraversa l'immagine e testi che salgono nell'immagine.
  Foto illustrative caricate dall'esterno (hotlink): robot Skypod Exotec da
  Wikimedia Commons, macchinari/linee IMA Pharma (imagroup.com) e stabilimenti
  Philip Morris (pmi.com — scena con lo stabilimento di Bologna), con credito
  in calce a ogni scena. Nessuna foto contiene facce di altre persone: solo
  impianti, macchinari, robot e stabilimenti (l'unico volto è quello di
  Francesco). Servono connessione a Internet; per la pubblicazione definitiva
  meglio scaricarle in `assets/`. Lo stesso concept fotografico (sfondo in
  parallasse + parola gigante che attraversa l'immagine) è usato anche in
  hero, manifesto ("CHI SONO"), skills e contatti ("PARLIAMONE").
- `styles.css` — layout e animazioni; include la versione di stampa.
- `app.js` — motore di scorrimento: barra di progresso, parola gigante e foto
  dell'hero, striscia orizzontale e frase manifesto legate alla posizione di
  scroll (con smorzamento `requestAnimationFrame`). Rispetta
  `prefers-reduced-motion` e funziona anche senza JavaScript.
- Foto di Francesco: il sito cerca `assets/foto-francesco.jpg`. Finché il file
  non esiste, mostra lo stesso ritratto ritagliato via CSS dallo screenshot del
  CV (funziona aprendo il sito dalla cartella del workspace). Per generare il
  file ritagliato definitivo esegui da PowerShell
  `powershell -NoProfile -ExecutionPolicy Bypass -File .\francesco-delli-carri\crop-foto.ps1`
  (usa `System.Drawing`, nessun upload), oppure salva la foto originale con
  quello stesso nome: in entrambi i casi il sito la userà automaticamente.

## Pubblicazione (link pubblico)

Dalla root del repo, in PowerShell:

```
powershell -NoProfile -ExecutionPolicy Bypass -File .\francesco-delli-carri\pubblica-sito.ps1
```

Lo script ritaglia la foto, committa solo il sito, pusha su `main`, attiva
GitHub Pages se serve e stampa il link:
<https://fradeca.github.io/agent-office-test/francesco-delli-carri/>
(Serve `gh` già autenticato; in alternativa attiva Pages da
`Settings → Pages` del repo: branch `main`, cartella `(root)`.)

## Note sui contenuti

Dati trascritti dal CV cartaceo (screenshot Canva) di Francesco Delli Carri:
Technical Support Engineer in IMA Life (divisione farmaceutica) dal 08/2025,
prima Manutentore e Tecnico Robotico su sistemi Exotec (04/2024–08/2025, nome
del datore indicato da Francesco) e Operatore/Tecnico di linea in Philip
Morris International (03/2023–03/2024). Contatti da verificare:
telefono +39 331 726 7193, email francescodellicarri3@libero.it, Bologna.
