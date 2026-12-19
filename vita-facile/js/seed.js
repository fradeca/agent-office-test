/* VitaFacile — dati demo iniziali (date relative a oggi) */
(function () {
  "use strict";
  var VF = (window.VF = window.VF || {});
  var U = VF.util;
  VF.makeSeed = function () {
    var today = U.todayISO();
    var off = function (d) { return U.addDaysISO(today, d); };
    var now = new Date();
    var curYear = now.getFullYear(), lastYear = curYear - 1;
    var curMonth = U.currentMonthKey(), todayDay = now.getDate();
    function mk(offset, day) {
      var key = U.shiftMonthKey(curMonth, offset);
      if (offset === 0) day = Math.min(day, Math.max(1, todayDay));
      return U.monthDayISO(key, day);
    }
    var ymd = function (iso) { return { y: Number(iso.slice(0, 4)), m: Number(iso.slice(5, 7)) }; };

    /* --- Scadenze manuali --- */
    var deadlines = [
      { id: "dl-tari", titolo: "Rata TARI", categoria: "Casa", data: off(12), importo: 98, priorita: "alta", promemoria: 7, note: "Seconda rata 2026", completata: false },
      { id: "dl-assicasa", titolo: "Rinnovo assicurazione casa", categoria: "Casa", data: off(26), importo: 184, priorita: "media", promemoria: 15, note: "Polizza scoppio e incendio", completata: false },
      { id: "dl-derma", titolo: "Prenotare visita dermatologica", categoria: "Salute", data: off(18), importo: null, priorita: "media", promemoria: 3, note: "Impegnativa già emessa", completata: false },
      { id: "dl-assicurazione-doc", titolo: "Inviare copia patente e libretto all'assicurazione", categoria: "Documenti", data: off(-3), importo: null, priorita: "alta", promemoria: 7, note: "Richiesta dall'agenzia via email", completata: false }
    ];

    /* --- Documenti personali --- */
    var documents = [
      { id: "doc-ci", nome: "Carta d'identità", tipologia: "Carta d'identità", dataEmissione: off(-3380), dataScadenza: off(210), ente: "Comune di Torino", note: "Cartacea, in corso di validità", fileName: "", fileType: "", dataUrl: "", memberId: "", createdAt: off(-2) },
      { id: "doc-patente", nome: "Patente di guida B", tipologia: "Patente di guida", dataEmissione: off(-3300), dataScadenza: off(120), ente: "MIT - Motorizzazione Civile", note: "Rinnovo possibile da 6 mesi prima", fileName: "", fileType: "", dataUrl: "", memberId: "", createdAt: off(-8) },
      { id: "doc-ts", nome: "Tessera sanitaria", tipologia: "Tessera sanitaria", dataEmissione: off(-1500), dataScadenza: off(760), ente: "Agenzia delle Entrate", note: "", fileName: "", fileType: "", dataUrl: "", memberId: "", createdAt: off(-12) },
      { id: "doc-passaporto", nome: "Passaporto", tipologia: "Passaporto", dataEmissione: off(-900), dataScadenza: off(1500), ente: "Questura di Torino", note: "", fileName: "", fileType: "", dataUrl: "", memberId: "", createdAt: off(-20) },
      { id: "doc-residenza", nome: "Certificato di residenza", tipologia: "Certificato", dataEmissione: off(-90), dataScadenza: "", ente: "Comune di Torino", note: "Scaricato dal portale ANPR", fileName: "", fileType: "", dataUrl: "", memberId: "", createdAt: off(-4) },
      { id: "doc-luca-vacc", nome: "Libretto vaccinazioni Luca", tipologia: "Certificato", dataEmissione: off(-2600), dataScadenza: "", ente: "ASL Torino", note: "Copia digitale", fileName: "", fileType: "", dataUrl: "", memberId: "m-luc", createdAt: off(-30) },
      { id: "doc-emma-delega", nome: "Delega ritiro Emma", tipologia: "Delega", dataEmissione: off(-120), dataScadenza: off(240), ente: "Comune di Torino", note: "Per ritiro a scuola", fileName: "", fileType: "", dataUrl: "", memberId: "m-emma", createdAt: off(-6) }
    ];

    /* --- Lavoro --- */
    var work = {
      azienda: "TecnoService S.p.A.", contratto: "Tempo indeterminato", ccnl: "Metalmeccanici Industria",
      livello: "4", ral: 34500, dataAssunzione: off(-1900), dataFineContratto: "", oreSettimanali: 40,
      note: "Sede di Torino, modalità ibrida 3 giorni in ufficio."
    };
    var psDefs = [
      { lordo: 2380, contributi: 218.72, trattenute: 299.28, irpef: 252.40, netto: 1862, tfr: 9680, ferie: 22, permessi: 28, strOre: 4, strImp: 62 },
      { lordo: 2410, contributi: 221.48, trattenute: 304.52, irpef: 258.10, netto: 1884, tfr: 9858, ferie: 20, permessi: 24, strOre: 6, strImp: 93 },
      { lordo: 2395, contributi: 220.10, trattenute: 301.90, irpef: 255.20, netto: 1873, tfr: 10035, ferie: 19, permessi: 22, strOre: 5, strImp: 78 },
      { lordo: 2440, contributi: 224.24, trattenute: 307.76, irpef: 262.50, netto: 1908, tfr: 10212, ferie: 18, permessi: 20, strOre: 7, strImp: 109 }
    ];
    var psKeys = U.lastMonthsKeys(4);
    var payslips = psDefs.map(function (d, i) {
      var ym = ymd(psKeys[i]);
      return {
        id: "ps-" + psKeys[i], anno: ym.y, mese: ym.m, lordo: d.lordo, netto: d.netto, contributi: d.contributi,
        trattenute: d.trattenute, irpef: d.irpef, tfr: d.tfr, ferie: d.ferie, permessi: d.permessi,
        straordinarioOre: d.strOre, straordinarioImporto: d.strImp, note: i === 3 ? "Presente premio di risultato." : "",
        fileName: "", fileType: "", dataUrl: "",
        voci: [
          { descrizione: "Paga base e indennità", importo: d.lordo - d.strImp, tipo: "competenza" },
          { descrizione: "Straordinari", importo: d.strImp, tipo: "competenza" },
          { descrizione: "Contributi previdenziali", importo: -d.contributi, tipo: "trattenuta" },
          { descrizione: "IRPEF e addizionali", importo: -d.trattenute, tipo: "trattenuta" }
        ]
      };
    });

    /* --- Fisco --- */
    var taxDocs = [
      { id: "tx-f24-imu", anno: curYear, tipo: "Modello F24", titolo: "F24 — Acconto IMU", data: off(-5), scadenza: off(48), reddito: null, imposte: 156, rimborso: null, speseDetraibili: null, note: "Acconto prima rata IMU abitazione secondaria", fileName: "", fileType: "", dataUrl: "" },
      { id: "tx-730", anno: lastYear, tipo: "Modello 730", titolo: "Modello 730/" + lastYear, data: off(-95), scadenza: "", reddito: 34200, imposte: 7280, rimborso: 415, speseDetraibili: 0, note: "Rimborso accreditato sul conto corrente", fileName: "", fileType: "", dataUrl: "" },
      { id: "tx-cu", anno: lastYear, tipo: "Certificazione Unica (CU)", titolo: "Certificazione Unica " + lastYear, data: off(-210), scadenza: "", reddito: 34500, imposte: 7420, rimborso: null, speseDetraibili: null, note: "Redditi di lavoro dipendente", fileName: "", fileType: "", dataUrl: "" },
      { id: "tx-f24-saldo", anno: lastYear, tipo: "Modello F24", titolo: "F24 — Saldo IRPEF", data: off(-170), scadenza: "", reddito: null, imposte: 156, rimborso: null, speseDetraibili: null, note: "Pagamento saldo e primo acconto", fileName: "", fileType: "", dataUrl: "" },
      { id: "tx-spese", anno: lastYear, tipo: "Spese detraibili/deducibili", titolo: "Spese sanitarie e detraibili", data: off(-260), scadenza: "", reddito: null, imposte: null, rimborso: null, speseDetraibili: 1290, note: "Ricevute e fatture archiviate", fileName: "", fileType: "", dataUrl: "" }
    ];

    /* --- Casa --- */
    var properties = [
      { id: "prop-casa", nome: "Casa di famiglia", indirizzo: "Via Roma 24, 10121 Torino", tipologia: "Appartamento", regime: "Proprietà", canone: null, mutuo: 620, dataInizio: "2019-09-01", dataFine: "", note: "Mutuo a tasso fisso, scadenza 2038.", colore: "#f5a524" },
      { id: "prop-mono", nome: "Monolocale universitario", indirizzo: "Corso Vittorio Emanuele II 8, 10121 Torino", tipologia: "Monolocale", regime: "Affitto", canone: 480, mutuo: null, dataInizio: off(-225), dataFine: off(140), note: "Locazione transitoria rinnovabile.", colore: "#2dd4bf" }
    ];
    var bills = [];
    var luceImp = [68, 74, 61, 71], luceKwh = [255, 288, 232, 276];
    var gasImp = [76, 69, 58, 63], gasSmc = [92, 84, 68, 76];
    [-3, -2, -1, 0].forEach(function (k, i) {
      var dL = mk(k, 12), dG = mk(k, 14);
      var scL = k === 0 ? off(5) : U.addDaysISO(dL, 22);
      var scG = k === 0 ? off(12) : U.addDaysISO(dG, 22);
      bills.push({ id: "bill-luce-" + k, propertyId: "prop-casa", tipo: "Luce", data: dL, periodo: U.monthKey(dL), importo: luceImp[i], consumo: luceKwh[i], unita: "kWh", scadenza: scL, pagato: k !== 0, note: "", fileName: "", fileType: "", dataUrl: "" });
      bills.push({ id: "bill-gas-" + k, propertyId: "prop-casa", tipo: "Gas", data: dG, periodo: U.monthKey(dG), importo: gasImp[i], consumo: gasSmc[i], unita: "Smc", scadenza: scG, pagato: k !== 0, note: "", fileName: "", fileType: "", dataUrl: "" });
      var dC = mk(k, 8);
      bills.push({ id: "bill-cond-" + k, propertyId: "prop-casa", tipo: "Condominio", data: dC, periodo: U.monthKey(dC), importo: 85, consumo: null, unita: "", scadenza: k === 0 ? off(8) : U.addDaysISO(dC, 15), pagato: k !== 0, note: "Quota ordinaria", fileName: "", fileType: "", dataUrl: "" });
    });
    [-2, 0].forEach(function (k, i) {
      var dA = mk(k, 10);
      bills.push({ id: "bill-acqua-" + k, propertyId: "prop-casa", tipo: "Acqua", data: dA, periodo: U.monthKey(dA), importo: i === 0 ? 42 : 45, consumo: i === 0 ? 12 : 14, unita: "m³", scadenza: k === 0 ? off(18) : U.addDaysISO(dA, 25), pagato: k !== 0, note: "", fileName: "", fileType: "", dataUrl: "" });
    });
    [-1, 0].forEach(function (k, i) {
      var dL2 = mk(k, 11);
      bills.push({ id: "bill-mono-luce-" + k, propertyId: "prop-mono", tipo: "Luce", data: dL2, periodo: U.monthKey(dL2), importo: i === 0 ? 48 : 52, consumo: i === 0 ? 145 : 168, unita: "kWh", scadenza: k === 0 ? off(11) : U.addDaysISO(dL2, 20), pagato: k !== 0, note: "Utenza intestata al locatario", fileName: "", fileType: "", dataUrl: "" });
    });
    var maintenance = [
      { id: "mnt-caldaia", propertyId: "prop-casa", titolo: "Manutenzione caldaia", data: off(-325), prossimaScadenza: off(40), costo: 95, fornitore: "Clima Service", note: "Controllo fumi e pulizia bruciatore", completata: false },
      { id: "mnt-condiz", propertyId: "prop-casa", titolo: "Pulizia condizionatori", data: off(-200), prossimaScadenza: off(165), costo: 70, fornitore: "Clima Service", note: "", completata: false },
      { id: "mnt-rubinetto", propertyId: "prop-mono", titolo: "Sostituzione rubinetto cucina", data: off(-60), prossimaScadenza: "", costo: 85, fornitore: "Idraulica Rossi", note: "Intervento straordinario", completata: true }
    ];
    var homeGuarantees = [
      { id: "hg-lavatrice", propertyId: "prop-casa", elettrodomestico: "Lavatrice", marca: "Samsung", dataAcquisto: off(-670), scadenzaGaranzia: off(65), note: "Estensione garanzia non attiva" },
      { id: "hg-frigo", propertyId: "prop-casa", elettrodomestico: "Frigorifero", marca: "Bosch", dataAcquisto: off(-900), scadenzaGaranzia: off(300), note: "" },
      { id: "hg-forno", propertyId: "prop-mono", elettrodomestico: "Forno elettrico", marca: "Indesit", dataAcquisto: off(-400), scadenzaGaranzia: off(330), note: "" }
    ];
    var homeDocs = [
      { id: "hd-atto", propertyId: "prop-casa", titolo: "Atto di compravendita", tipo: "Atto", data: "2019-09-01", scadenza: "", note: "Copia registrata", fileName: "", fileType: "", dataUrl: "" },
      { id: "hd-plan", propertyId: "prop-casa", titolo: "Planimetria catastale", tipo: "Planimetria", data: "2019-08-20", scadenza: "", note: "", fileName: "", fileType: "", dataUrl: "" },
      { id: "hd-loc", propertyId: "prop-mono", titolo: "Contratto di locazione", tipo: "Contratto", data: off(-225), scadenza: "", note: "Scadenza tracciata nella scheda immobile", fileName: "", fileType: "", dataUrl: "" }
    ];

    /* --- Finanze --- */
    var movements = [];
    var monthKeys = U.lastMonthsKeys(6);
    var groceryA = [92, 86, 101, 78, 88, 84], groceryB = [61, 54, 66, 49, 58, 52];
    var fuel = [118, 132, 109, 124, 115, 121], leisure = [48, 62, 39, 71, 55, 46];
    monthKeys.forEach(function (key, i) {
      var ymdk = ymd(key);
      var day = function (d) { return key === curMonth ? U.monthDayISO(key, Math.min(d, todayDay)) : U.monthDayISO(key, d); };
      movements.push({ id: "mv-sal-" + key, tipo: "entrata", data: day(1), categoria: "Stipendio", descrizione: "Stipendio netto", importo: 1880, fissa: true, note: "", metodo: "Bonifico" });
      movements.push({ id: "mv-mutuo-" + key, tipo: "uscita", data: day(3), categoria: "Casa", descrizione: "Rata mutuo casa", importo: 620, fissa: true, note: "", metodo: "Addebito diretto" });
      movements.push({ id: "mv-spesa1-" + key, tipo: "uscita", data: day(6), categoria: "Alimentari", descrizione: "Spesa settimanale", importo: groceryA[i], fissa: false, note: "", metodo: "Carta" });
      movements.push({ id: "mv-spesa2-" + key, tipo: "uscita", data: day(20), categoria: "Alimentari", descrizione: "Spesa di completamento", importo: groceryB[i], fissa: false, note: "", metodo: "Carta" });
      movements.push({ id: "mv-carb-" + key, tipo: "uscita", data: day(15), categoria: "Trasporti", descrizione: "Carburante", importo: fuel[i], fissa: false, note: "", metodo: "Carta" });
      movements.push({ id: "mv-boll-" + key, tipo: "uscita", data: day(18), categoria: "Bollette", descrizione: "Bollette e utenze", importo: 165, fissa: true, note: "", metodo: "Addebito diretto" });
      movements.push({ id: "mv-svago-" + key, tipo: "uscita", data: day(22), categoria: "Svago", descrizione: "Cena e tempo libero", importo: leisure[i], fissa: false, note: "", metodo: "Carta" });
      if (i % 2 === 0) movements.push({ id: "mv-farm-" + key, tipo: "uscita", data: day(9), categoria: "Salute", descrizione: "Farmacia", importo: 26 + i * 2, fissa: false, note: "", metodo: "Carta" });
      if (i === 2) movements.push({ id: "mv-rimb-" + key, tipo: "entrata", data: day(10), categoria: "Rimborso", descrizione: "Rimborso spese trasferta", importo: 150, fissa: false, note: "", metodo: "Bonifico" });
      if (i === 4) movements.push({ id: "mv-extra-" + key, tipo: "entrata", data: day(12), categoria: "Extra", descrizione: "Consulenza tecnica", importo: 220, fissa: false, note: "", metodo: "Bonifico" });
      if (i === 1) movements.push({ id: "mv-vest-" + key, tipo: "uscita", data: day(24), categoria: "Abbigliamento", descrizione: "Scarpe e abbigliamento", importo: 74, fissa: false, note: "", metodo: "Carta" });
    });
    var subscriptions = [
      { id: "sub-netflix", nome: "Netflix", importo: 13.99, cadenza: "mensile", rinnovo: off(21), categoria: "Abbonamenti", attiva: true, note: "Piano Standard" },
      { id: "sub-spotify", nome: "Spotify Premium", importo: 10.99, cadenza: "mensile", rinnovo: off(14), categoria: "Abbonamenti", attiva: true, note: "Piano Individuale" },
      { id: "sub-palestra", nome: "Palestra", importo: 39, cadenza: "mensile", rinnovo: off(6), categoria: "Salute e sport", attiva: true, note: "Rinnovo mensile" },
      { id: "sub-prime", nome: "Amazon Prime", importo: 49.90, cadenza: "annuale", rinnovo: off(120), categoria: "Abbonamenti", attiva: true, note: "" },
      { id: "sub-icloud", nome: "iCloud+ 200 GB", importo: 2.99, cadenza: "mensile", rinnovo: off(27), categoria: "Abbonamenti", attiva: true, note: "" }
    ];
    var loans = [
      { id: "loan-auto", nome: "Finanziamento auto", importo: 11000, rata: 185, tasso: 6.5, durataMesi: 60, dataInizio: U.addMonthsISO(today, -20), prossimaRata: off(8), note: "Auto sostitutiva: nessuna", attivo: true },
      { id: "loan-pers", nome: "Prestito personale", importo: 3000, rata: 105, tasso: 8.2, durataMesi: 36, dataInizio: U.addMonthsISO(today, -13), prossimaRata: off(15), note: "Ristrutturazione bagno", attivo: true }
    ];
    var budgets = [
      { id: "bud-alimentari", categoria: "Alimentari", limite: 380 },
      { id: "bud-trasporti", categoria: "Trasporti", limite: 160 },
      { id: "bud-svago", categoria: "Svago", limite: 140 },
      { id: "bud-casa", categoria: "Casa", limite: 700 },
      { id: "bud-bollette", categoria: "Bollette", limite: 200 },
      { id: "bud-salute", categoria: "Salute", limite: 80 }
    ];
    var goals = [
      { id: "goal-emerg", nome: "Fondo emergenza", target: 5000, salvato: 2650, scadenza: off(240), note: "Almeno 3 mesi di spese" },
      { id: "goal-vacanza", nome: "Vacanza estiva", target: 1500, salvato: 620, scadenza: off(180), note: "" },
      { id: "goal-pc", nome: "Nuovo PC", target: 1200, salvato: 300, scadenza: off(300), note: "" }
    ];

    /* --- Salute --- */
    var health = [
      { id: "he-cuore", tipo: "Visita", titolo: "Visita cardiologica", data: off(-125), struttura: "Poliambulatorio San Carlo", scadenza: "", importo: 120, esito: "Esito nella norma. ECG regolare.", note: "", fileName: "", fileType: "", dataUrl: "" },
      { id: "he-referto", tipo: "Referto", titolo: "Referto emocromo e profilo lipidico", data: off(-58), struttura: "Laboratorio Analyses", scadenza: "", importo: 48, esito: "Emocromo nella norma. Colesterolo totale 185 mg/dL, glicemia 88 mg/dL.", note: "Controllo consigliato tra 12 mesi", fileName: "", fileType: "", dataUrl: "" },
      { id: "he-esami", tipo: "Esami del sangue", titolo: "Prelievo venoso", data: off(-58), struttura: "Laboratorio Analyses", scadenza: "", importo: 18, esito: "Vedi referto allegato.", note: "", fileName: "", fileType: "", dataUrl: "" },
      { id: "he-ricetta", tipo: "Prescrizione", titolo: "Ricetta elettronica — visita dermatologica", data: off(-8), struttura: "Medico di base", scadenza: "", importo: null, esito: "", note: "Codice ricetta: 1234567890", fileName: "", fileType: "", dataUrl: "" },
      { id: "he-vitd", tipo: "Farmaco", titolo: "Vitamina D 25.000 UI", data: off(-30), struttura: "", scadenza: "", importo: 12.50, esito: "", note: "1 fiala a settimana per 8 settimane", fileName: "", fileType: "", dataUrl: "" },
      { id: "he-vacc", tipo: "Vaccinazione", titolo: "Richiamo antitetanica", data: off(-350), struttura: "ASL Torino", scadenza: off(3300), importo: null, esito: "", note: "Richiamo decennale", fileName: "", fileType: "", dataUrl: "" },
      { id: "he-dent", tipo: "Appuntamento", titolo: "Igienista dentale", data: off(20), struttura: "Studio dentistico Bianchi", scadenza: "", importo: null, esito: "", note: "Portare tessera sanitaria", fileName: "", fileType: "", dataUrl: "" },
      { id: "he-cert", tipo: "Certificato", titolo: "Certificato medico sportivo", data: off(-300), struttura: "Centro medico sportivo", scadenza: off(65), importo: 55, esito: "Idoneo all'attività sportiva non agonistica.", note: "", fileName: "", fileType: "", dataUrl: "" },
      { id: "he-spesa", tipo: "Spesa sanitaria", titolo: "Farmacia — integratore e antinfiammatorio", data: off(-12), struttura: "Farmacia Centrale", scadenza: "", importo: 34.80, esito: "", note: "", fileName: "", fileType: "", dataUrl: "" },
      { id: "he-oculista", tipo: "Visita", titolo: "Visita oculistica", data: off(-20), struttura: "Centro Oculistico Torino", scadenza: "", importo: 90, esito: "Leggera miopia, nessun intervento necessario.", note: "", fileName: "", fileType: "", dataUrl: "" }
    ];

    /* --- Famiglia --- */
    var members = [
      { id: "m-fra", nome: "Francesco", cognome: "Delli Carri", relazione: "Titolare", dataNascita: "1990-05-12", cf: "DLLFNC90E12L219X", note: "", colore: "#f5a524", condivisione: true, promemoria: true },
      { id: "m-giu", nome: "Giulia", cognome: "Romano", relazione: "Partner", dataNascita: "1992-11-03", cf: "RMNGLI92S43L219K", note: "", colore: "#2dd4bf", condivisione: true, promemoria: true },
      { id: "m-luc", nome: "Luca", cognome: "Delli Carri", relazione: "Figlio", dataNascita: "2015-03-18", cf: "DLLLCU15C18L219D", note: "Frequenta la 5ª elementare", colore: "#38bdf8", condivisione: true, promemoria: true },
      { id: "m-emm", nome: "Emma", cognome: "Delli Carri", relazione: "Figlia", dataNascita: "2019-07-24", cf: "DLLMME19L64L219B", note: "Frequenta la 2ª elementare", colore: "#fb7185", condivisione: true, promemoria: true }
    ];
    var familyEvents = [
      { id: "fe-1", memberId: "m-luc", titolo: "Riunione genitori", tipo: "Scuola", data: off(5), ora: "17:30", importo: null, note: "Prof.ssa Esposito", condiviso: true, promemoria: 2, completato: false },
      { id: "fe-2", memberId: "m-luc", titolo: "Partita di calcio", tipo: "Attività", data: off(9), ora: "15:00", importo: null, note: "Portare kit gara", condiviso: true, promemoria: 1, completato: false },
      { id: "fe-3", memberId: "m-emm", titolo: "Visita pediatrica", tipo: "Appuntamento", data: off(16), ora: "10:30", importo: null, note: "Dott.ssa Ferri", condiviso: true, promemoria: 2, completato: false },
      { id: "fe-4", memberId: "m-fra", titolo: "Spesa settimanale", tipo: "Spesa condivisa", data: off(2), ora: "09:30", importo: 95, note: "", condiviso: true, promemoria: 0, completato: false },
      { id: "fe-5", memberId: "m-emm", titolo: "Colloquio scuola primaria", tipo: "Scuola", data: off(12), ora: "16:45", importo: null, note: "", condiviso: true, promemoria: 1, completato: false },
      { id: "fe-6", memberId: "m-giu", titolo: "Cena di famiglia", tipo: "Attività", data: off(7), ora: "20:00", importo: null, note: "Prenotare ristorante", condiviso: true, promemoria: 1, completato: false },
      { id: "fe-7", memberId: "m-luc", titolo: "Scadenza iscrizione centro estivo", tipo: "Scadenza", data: off(30), ora: "", importo: 140, note: "Confermare entro la data", condiviso: true, promemoria: 7, completato: false }
    ];

    /* --- Acquisti --- */
    var purchases = [
      { id: "pur-lavatrice", nome: "Lavatrice", marca: "Samsung", modello: "EcoBubble WW80T", categoria: "Elettrodomestici", dataAcquisto: off(-520), prezzo: 549, negozio: "MediaWorld", mesiGaranzia: 24, scadenzaGaranzia: U.addMonthsISO(off(-520), 24), manuale: "Manuale utente nel cassetto", note: "", fileName: "", fileType: "", dataUrl: "", riparazioni: [{ id: "rep-1", data: off(-120), descrizione: "Sostituzione guarnizione oblò", costo: 85 }] },
      { id: "pur-macbook", nome: "MacBook Air M2", marca: "Apple", modello: "MacBook Air 13 M2", categoria: "Informatica", dataAcquisto: off(-360), prezzo: 1199, negozio: "Apple Store", mesiGaranzia: 24, scadenzaGaranzia: U.addMonthsISO(off(-360), 24), manuale: "Apple Support", note: "AppleCare non attivo", fileName: "", fileType: "", dataUrl: "", riparazioni: [] },
      { id: "pur-airfryer", nome: "Friggitrice ad aria", marca: "Philips", modello: "Airfryer XL", categoria: "Casa", dataAcquisto: off(-710), prezzo: 129, negozio: "Amazon", mesiGaranzia: 24, scadenzaGaranzia: U.addMonthsISO(off(-710), 24), manuale: "", note: "Scontrino nell'app", fileName: "", fileType: "", dataUrl: "", riparazioni: [] },
      { id: "pur-roborock", nome: "Robot aspirapolvere", marca: "Roborock", modello: "Q7 Max", categoria: "Casa", dataAcquisto: off(-300), prezzo: 449, negozio: "Unieuro", mesiGaranzia: 24, scadenzaGaranzia: U.addMonthsISO(off(-300), 24), manuale: "Guida rapida", note: "", fileName: "", fileType: "", dataUrl: "", riparazioni: [] },
      { id: "pur-sony", nome: "Cuffie Sony WH-1000XM5", marca: "Sony", modello: "WH-1000XM5", categoria: "Elettronica", dataAcquisto: off(-180), prezzo: 299, negozio: "MediaWorld", mesiGaranzia: 24, scadenzaGaranzia: U.addMonthsISO(off(-180), 24), manuale: "", note: "", fileName: "", fileType: "", dataUrl: "", riparazioni: [] }
    ];

    var allSections = ["garage", "lavoro", "fisco", "documenti", "casa", "finanze", "salute", "famiglia", "acquisti", "calendario"];
    var consents = {};
    allSections.forEach(function (s) { consents[s] = true; });

    return {
      version: 1,
      profile: { nome: "Francesco", email: "", avatar: "" },
      deadlines: deadlines,
      deadlineOverrides: {},
      documents: documents,
      work: work,
      payslips: payslips,
      taxDocs: taxDocs,
      properties: properties,
      bills: bills,
      maintenance: maintenance,
      homeGuarantees: homeGuarantees,
      homeDocs: homeDocs,
      finances: { movements: movements, subscriptions: subscriptions, loans: loans, budgets: budgets, goals: goals },
      health: health,
      family: { members: members, events: familyEvents },
      purchases: purchases,
      settings: {
        widgets: { order: ["scadenze", "spese", "documenti", "calendario", "notifiche", "quick", "assistant"], hidden: [] },
        ai: {
          provider: "local", endpoint: "http://localhost:11434", model: "llama3.1", apiKey: "",
          consents: consents, consentConfirmed: false, history: [], audit: []
        },
        notifications: { enabled: false, daysBefore: 15 }
      }
    };
  };
})();
