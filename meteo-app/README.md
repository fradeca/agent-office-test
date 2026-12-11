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

## Struttura

| File | Descrizione |
|---|---|
| `index.html` | Struttura della pagina |
| `styles.css` | Stili, tema dinamico per condizione meteo |
| `app.js` | Logica: chiamate API, rendering, grafico canvas, preferiti |
