/* VitaFacile — Assistente AI: autorizzazioni, motore locale, provider opzionale, analisi file */
(function () {
  "use strict";
  var VF = (window.VF = window.VF || {});
  var U = VF.util, UI = VF.ui, Ch = VF.charts, D = VF.deadlines, C = VF.calc;
  var V = VF.views;
  function db() { return VF.db(); }
  function ai() { return db().settings.ai; }

  var A = {};
  A.pending = null;

  function confirmed() { return !!ai().consentConfirmed; }
  function can(scope) { return confirmed() && !!ai().consents[scope]; }
  function authorizedScopes() {
    return VF.sections.filter(function (s) { return can(s.key); }).map(function (s) { return s.key; });
  }
  function scopeLabel(key) { return VF.sectionMeta(key).label; }
  function missing(scopes) {
    var miss = scopes.filter(function (s) { return !ai().consents[s]; });
    if (miss.length) return "Per rispondere mi serve il tuo consenso per: " + miss.map(scopeLabel).join(", ") + ". Puoi attivarlo dalla colonna Autorizzazioni.";
    return null;
  }
  function gate(scopes) {
    if (!confirmed()) return "Prima di consultare i tuoi dati devo ricevere la tua autorizzazione. Nella colonna a destra trovi le sezioni disponibili: scegli quali condividere e premi «Confermo le autorizzazioni». Fino ad allora posso solo spiegarti come funziono.";
    return missing(scopes);
  }
  function fmtList(lines) { return lines.filter(Boolean).join("\n"); }
  function daysTxt(days) { return Ch.fmtDays(days); }
  function nowTime() { return new Date().toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" }); }

  /* Riconosce domande su singole voci del cedolino (es. "INCREM. ASSOG.5% cos'è"). */
  var VOCE_STOP = { "cosa": 1, "cos": 1, "che": 1, "come": 1, "significa": 1, "vuol": 1, "dire": 1, "e": 1, "ed": 1, "il": 1, "lo": 1, "la": 1, "i": 1, "gli": 1, "le": 1, "un": 1, "uno": 1, "una": 1, "di": 1, "da": 1, "in": 1, "con": 1, "su": 1, "per": 1, "tra": 1, "fra": 1, "del": 1, "dello": 1, "della": 1, "dei": 1, "degli": 1, "delle": 1, "al": 1, "allo": 1, "alla": 1, "ai": 1, "agli": 1, "alle": 1, "dal": 1, "dalla": 1, "nel": 1, "nella": 1, "nei": 1, "negli": 1, "nelle": 1, "questo": 1, "questa": 1, "questi": 1, "queste": 1, "mio": 1, "mia": 1, "miei": 1, "mie": 1, "ultimo": 1, "ultima": 1, "ultimi": 1, "ultime": 1, "mese": 1, "busta": 1, "cedolino": 1, "voce": 1, "voci": 1, "spiega": 1, "spiegami": 1, "dimmi": 1, "dammi": 1, "info": 1, "informazioni": 1, "quanto": 1, "vale": 1, "valore": 1, "importo": 1, "dove": 1, "si": 1, "trova": 1, "compare": 1, "colonna": 1, "statistiche": 1, "statistica": 1, "non": 1, "ho": 1, "capito": 1, "bene": 1, "richiesta": 1, "aiuto": 1, "mi": 1, "ti": 1, "ci": 1, "no": 1, "sul": 1, "sulla": 1, "sullo": 1, "sugli": 1, "sulle": 1, "essere": 1, "sono": 1, "perche": 1 };
  function voceTokens(s) {
    return U.norm(s).replace(/[^a-z0-9]+/g, " ").split(" ").filter(function (t) { return t.length >= 2 && !VOCE_STOP[t]; });
  }
  function voceMatch(q, voci) {
    var qt = voceTokens(q);
    if (!qt.length) return null;
    var best = null, bestScore = 0;
    (voci || []).forEach(function (v) {
      var dt = voceTokens(v && v.descrizione);
      var shared = 0, strong = false;
      qt.forEach(function (t) {
        var hit = dt.some(function (d) {
          return t === d || (t.length >= 4 && d.length >= 4 && (t.indexOf(d) === 0 || d.indexOf(t) === 0));
        });
        if (hit) { shared++; if (t.length >= 5) strong = true; }
      });
      var score = shared + (strong ? 2 : 0);
      if ((shared >= 2 || strong) && score > bestScore) { best = v; bestScore = score; }
    });
    return best;
  }
  function voceMeaning(desc) {
    var d = U.norm(desc);
    if (/increm.*assog|assog.*5/.test(d)) return "è una voce **informativa** legata all'imposta sostitutiva del 5% prevista dalla Legge 199/2025 sugli incrementi retributivi: indica la parte di retribuzione assoggettata a questa imposta agevolata. Compare nella colonna STATISTICHE, quindi non è una trattenuta né un importo extra che cambia il netto: serve per il calcolo fiscale del datore/consulente.";
    if (/increm.*mesi.*5/.test(d)) return "è una voce **informativa** che indica la quota mensile/periodo dell'incremento retributivo assoggettato all'imposta sostitutiva del 5% (Legge 199/2025). Compare nella colonna STATISTICHE: non è una trattenuta e non modifica direttamente il netto.";
    if (/ulteriore\s+detraz/.test(d)) return "è un'**ulteriore detrazione fiscale mensile** riconosciuta in busta: riduce l'IRPEF trattenuta ed è già compresa nel calcolo dell'IRPEF del cedolino. È una voce informativa/di calcolo, non una competenza tassata né una trattenuta.";
    if (/quota\s+tfr/.test(d)) return "è l'**accantonamento mensile del TFR** (trattamento di fine rapporto): non è una trattenuta e non entra nel netto mensile, ma si accumula come TFR maturato che riceverai alla fine del rapporto (salvo anticipi).";
    if (/ticket|restaurant/.test(d)) return "sono i **buoni pasto / ticket restaurant**: un benefit/voce informativa del cedolino. Di norma non è una trattenuta e non concorre al lordo tassabile entro i limiti di legge.";
    if (/trasfert/.test(d)) return "è il **rimborso/indennità di trasferta**: nel cedolino è tra le competenze e concorre al totale lordo (le eventuali quote esenti sono gestite dal datore di lavoro).";
    if (/rata\s+addiz|addiz.*regional/.test(d)) return "è la **rata mensile dell'addizionale regionale all'IRPEF**: è una trattenuta che riduce il netto.";
    if (/straord/.test(d)) return "sono le **ore di straordinario** (retribuzione maggiorata per lavoro oltre l'orario normale): sono una competenza già inclusa nel totale lordo.";
    if (/fest.*non\s+goduta|ex\s+festiv/.test(d)) return "è l'**indennità per festività non godute o lavorate**: è una competenza inclusa nel totale lordo.";
    if (/lavoro\s+ordinario/.test(d)) return "è la **retribuzione ordinaria** per le ore lavorate nel mese: è la voce principale delle competenze e concorre al totale lordo.";
    if (/quattordicesim/.test(d)) return "è la **quattordicesima mensilità**: una competenza aggiuntiva inclusa nel totale lordo.";
    if (/somma\s+art.*207/.test(d)) return "è una **somma/bonus non imponibile** prevista dalla Legge 207/2024: compare tra le competenze ma non è tassata e viene aggiunta al netto come voce extra.";
    if (/paga\s+base|indennit/.test(d)) return "è la **retribuzione base/indennità** prevista dal contratto: è una competenza che concorre al totale lordo.";
    if (/addiz.*comunal/.test(d)) return "è l'**addizionale comunale all'IRPEF**: una trattenuta che riduce il netto.";
    if (/irpef/.test(d)) return "è l'**IRPEF** (imposta sul reddito delle persone fisiche) trattenuta in busta: riduce il netto.";
    if (/contribut/.test(d)) return "sono i **contributi previdenziali** a carico del lavoratore: riducono il netto e servono per pensione e tutele.";
    if (/acconto/.test(d)) return "è un **acconto** trattenuto o versato in busta: verifica nel dettaglio se si tratta di acconto IRPEF o altra voce.";
    if (/prestito/.test(d)) return "è la **rata/rimborso di un prestito** trattenuta in busta: riduce il netto.";
    if (/sindac|covelco/.test(d)) return "è una **trattenuta associativa/sindacale** (contributo sindacale o COVELCO): riduce il netto.";
    if (/arr\.?\s*prec|arretrat/.test(d)) return "sono **arretrati/competenze di periodi precedenti** riportati nel cedolino.";
    if (/conguaglio/.test(d)) return "è un **conguaglio fiscale** (IRPEF o addizionali) calcolato in busta: può aumentare o ridurre il netto.";
    if (/premio|bonus|produttiv/.test(d)) return "è un **premio/bonus** riconosciuto in busta: se imponibile concorre al lordo.";
    if (/quota\s+tfr|tfr/.test(d)) return "è una voce relativa al **TFR**: un accantonamento, non una trattenuta e non fa parte del netto mensile.";
    return "";
  }
  function explainPayslipVoce(v, p, prev) {
    var tipoTxt = v.tipo === "trattenuta" ? "trattenuta" : (v.tipo === "info" ? "voce informativa/di calcolo" : "competenza");
    var amount = Math.abs(U.num(v.importo));
    var lines = ["**" + v.descrizione + "** — " + U.eur(amount) + " (" + tipoTxt + ")."];
    var meaning = voceMeaning(v.descrizione);
    if (meaning) lines.push("In parole semplici: " + meaning);
    else if (v.tipo === "trattenuta") lines.push("È una trattenuta: riduce il netto rispetto al lordo.");
    else if (v.tipo === "info") lines.push("È una voce informativa/di calcolo: non modifica direttamente il netto, serve a documentare il calcolo del cedolino.");
    else lines.push("È una competenza: concorre al totale lordo della busta paga.");
    if (v.tipo === "trattenuta") lines.push("Effetto sul netto: **riduce** il netto.");
    else if (v.tipo === "competenza") lines.push("Effetto sul netto: è **inclusa nel lordo** e quindi contribuisce al netto dopo contributi e trattenute.");
    else lines.push("Effetto sul netto: **nessun effetto diretto**, è già gestita nel calcolo del cedolino.");
    if (prev && prev.voci) {
      var same = prev.voci.filter(function (x) { return U.norm(x.descrizione) === U.norm(v.descrizione); })[0];
      if (same) {
        var diff = Math.round((U.num(v.importo) - U.num(same.importo)) * 100) / 100;
        lines.push("Confronto con " + U.monthLabel(prev.anno + "-" + String(prev.mese).padStart(2, "0"), true) + ": " + U.eur(Math.abs(U.num(same.importo))) + " → " + U.eur(amount) + (diff ? " (" + (diff > 0 ? "+" : "-") + U.eur(Math.abs(diff)) + ")" : " (invariata)") + ".");
      }
    }
    lines.push("Nell'ultima busta paga (" + U.monthLabel(p.anno + "-" + String(p.mese).padStart(2, "0"), true) + "): lordo " + U.eur(U.num(p.lordo)) + ", netto " + U.eur(U.num(p.netto)) + ", IRPEF " + U.eur(U.num(p.irpef)) + ".");
    lines.push("Per un parere ufficiale su calcoli o conguagli fai verificare il cedolino dal consulente del lavoro.");
    return lines;
  }

  /* I record derivati restano di proprietà della sezione di origine: l'AI può
     usarli solo se quella sezione è autorizzata, anche quando compaiono in
     Documenti o Finanze. */
  var SOURCE_SCOPE = {
    "garage-document": "garage", "garage-intervention": "garage", "garage-fuel": "garage", "garage-expense": "garage",
    "health": "salute", "purchase": "acquisti", "purchase-repair": "acquisti",
    "payslip": "lavoro", "taxdoc": "fisco", "homedoc": "casa", "bill": "casa", "maintenance": "casa",
    "family-event": "famiglia"
  };
  function allowedRecord(x) {
    if (!x || !x.derived) return true;
    var scope = SOURCE_SCOPE[x.sourceType];
    return !scope || can(scope);
  }
  function aiDocuments() { return (db().documents || []).filter(allowedRecord); }
  function aiMovements() { return ((db().finances || {}).movements || []).filter(allowedRecord); }
  function hasAttachment(x) {
    if (!x) return false;
    if (VF.views && VF.views.hasAttachment) return VF.views.hasAttachment(x);
    var a = VF.sync && VF.sync.attachmentFor ? VF.sync.attachmentFor(x) : x;
    return !!(x.attId || x.dataUrl || (a && (a.attId || a.dataUrl)));
  }

  /* ---------- contesto per il modello ---------- */
  function buildContext() {
    var ctx = { oggi: U.todayISO(), sezioni_autorizzate: authorizedScopes(), dati: {} };
    var d = db();
    if (can("lavoro")) {
      var w = C.workSummary();
      function payCtx(x) {
        return {
          mese: x.mese, anno: x.anno, lordo: x.lordo, netto: x.netto, contributi: x.contributi, trattenute: x.trattenute,
          irpef: x.irpef, tfr: x.tfr, extra_netto: x.extraNetto || 0, ferie: x.ferie, permessi: x.permessi,
          straordinario_ore: x.straordinarioOre, straordinario_importo: x.straordinarioImporto,
          azienda: x.azienda || "", voci: (x.voci || []).slice(0, 20).map(function (v) { return { descrizione: v.descrizione, importo: v.importo, tipo: v.tipo }; })
        };
      }
      ctx.dati.lavoro = {
        azienda: w.profile.azienda, contratto: w.profile.contratto, ccnl: w.profile.ccnl, livello: w.profile.livello, ral: w.profile.ral,
        ultima_busta_paga: w.latest ? payCtx(w.latest) : null,
        buste_paga_recenti: w.payslips.slice(0, 6).map(payCtx),
        analisi_ultima_busta_paga: w.latest && VF.views && VF.views.payslipReport ? VF.views.payslipReport(w.latest, true) : null,
        netto_ytd: w.ytdNetto, lordo_ytd: w.ytdLordo, contributi_ytd: w.ytdContributi, trattenute_ytd: w.ytdTrattenute
      };
    }
    if (can("finanze")) {
      var f = C.financeMonth(null, allowedRecord), y = C.financeYear(new Date().getFullYear(), allowedRecord), r = C.recurring();
      ctx.dati.finanze = { mese: f.label, entrate: f.entrate, uscite: f.uscite, saldo: f.saldo, spese_per_categoria: f.byCat.slice(0, 8), budget: C.budgetsForMonth(f.key, allowedRecord).map(function (b) { return { categoria: b.categoria, limite: b.limite, speso: b.speso, pct: Math.round(b.pct) }; }), abbonamenti_mensili: Math.round(r.subMonthly * 100) / 100, rate_mensili: r.loanMonthly, anno: { entrate: y.entrate, uscite: y.uscite }, movimenti_collegati: aiMovements().filter(function (m) { return !!m.derived; }).map(function (m) { return { descrizione: m.descrizione, importo: m.importo, data: m.data, origine: m.sourceLabel, categoria: m.categoria }; }).slice(0, 20) };
    }
    if (can("documenti")) {
      ctx.dati.documenti = aiDocuments().map(function (x) { return { nome: x.nome, tipo: x.tipologia, emissione: x.dataEmissione, scadenza: x.dataScadenza, ente: x.ente, origine: x.derived ? x.sourceLabel : "Archivio personale", collegato: !!x.derived, con_allegato: hasAttachment(x) }; });
    }
    if (can("fisco")) {
      var years = C.taxYears();
      ctx.dati.fisco = years.map(function (yy) {
        var t = C.taxSummary(yy);
        return {
          anno: yy, reddito: t.reddito, imposte_versate: t.imposteVersate, rimborsi: t.rimborsi, debiti: t.debiti, spese_detraibili: t.speseDetraibili,
          spese_sanitarie_collegate: can("salute") ? t.speseSanitarie : undefined, detrazione_sanitaria_stimata: can("salute") ? t.detrazioneSanitaria : undefined,
          reddito_lavoro_collegato: can("lavoro") ? t.redditoLavoro : undefined
        };
      });
    }
    if (can("casa")) {
      ctx.dati.casa = d.properties.map(function (p) {
        var h = C.houseSummary(p.id);
        return { nome: p.nome, indirizzo: p.indirizzo, regime: p.regime, canone_o_mutuo: h.baseMonthly, media_bollette: Math.round(h.avgMonthlyBills), bollette_anno: h.billsYear, bollette_non_pagate: h.unpaid.length, scadenza_contratto: p.dataFine };
      });
    }
    if (can("salute")) {
      var hs = C.healthStats();
      ctx.dati.salute = { spese_anno: hs.spese, detrazione_stimata: Math.round(hs.detrazione), prossimi_appuntamenti: hs.appointments.slice(0, 5).map(function (h) { return { titolo: h.titolo, data: h.data, struttura: h.struttura }; }), certificati_in_scadenza: hs.certificates.slice(0, 5).map(function (h) { return { titolo: h.titolo, scadenza: h.scadenza }; }) };
    }
    if (can("famiglia")) {
      var fs = C.familyStats();
      ctx.dati.famiglia = { membri: fs.members.map(function (m) { return { nome: m.nome, relazione: m.relazione }; }), spese_condivise_mese: fs.sharedMonth, prossime_attivita: fs.upcoming.slice(0, 6).map(function (e) { return { titolo: e.titolo, data: e.data, tipo: e.tipo }; }) };
    }
    if (can("acquisti")) {
      var ps = C.purchaseStats();
      ctx.dati.acquisti = { prodotti: ps.count, valore: ps.totalValue, garanzie_in_scadenza: ps.expiring.map(function (p) { return { nome: p.nome, scadenza: p.scadenzaGaranzia }; }), garanzie_scadute: ps.expired.length, spese_riparazioni: ps.repairs };
    }
    if (can("garage")) {
      var g = C.garageSummary();
      ctx.dati.garage = g.available ? {
        patente: g.patente && g.patente.scadenza ? { numero: g.patente.numero, data_rilascio: g.patente.dataRilascio, scadenza: g.patente.scadenza, note: g.patente.note } : null,
        veicoli: g.vehicles.map(function (v) { return { marca: v.marca, modello: v.nome, targa: v.targa, km: v.kmAttuali, assicurazione: v.scadAssicurazione, revisione: v.scadRevisione, bollo: v.scadBollo, tagliando: v.scadTagliando, prossimo_tagliando_km: v.prossimoTagliandoKm }; }),
        spesa_anno: g.annualSpend, spesa_totale: g.totalSpend, interventi: g.interventions.length,
        ultimo_intervento: g.lastIntervention ? { data: g.lastIntervention.data, tipo: g.lastIntervention.tipo, descrizione: g.lastIntervention.descrizione, officina: g.lastIntervention.officina, costo: g.lastIntervention.costo } : null,
        spese_registrate: (g.expenses || []).slice(0, 20).map(function (x) { return { data: x.data, descrizione: x.descrizione, categoria: x.categoria, importo: x.importo }; }),
        documenti_auto: (g.documents || []).map(function (x) { return { titolo: x.titolo, tipo: x.tipo, scadenza: x.scadenza, importo: x.importo || null }; })
      } : { disponibile: false };
    }
    if (can("calendario")) {
      ctx.dati.scadenze_manuali = d.deadlines.filter(function (x) { return !x.completata; }).map(function (x) { return { titolo: x.titolo, data: x.data, categoria: x.categoria, importo: x.importo }; });
    }
    ctx.dati.collegamenti = {
      documenti_automatici: aiDocuments().filter(function (x) { return !!x.derived; }).length,
      movimenti_automatici: aiMovements().filter(function (x) { return !!x.derived; }).length
    };
    return ctx;
  }

  /* ---------- motore locale ---------- */
  function localAnswer(q) {
    var n = U.norm(q);
    if (/^(ciao|salve|buongiorno|buonasera|hey)\b/.test(n)) return "Ciao! Sono l'assistente di VitaFacile. Posso aiutarti con scadenze, spese, buste paga, documenti, fisco, casa, salute, famiglia, acquisti e garage. Cosa vuoi sapere?";
    if (/come funzion|cosa (puoi|sai) fare|aiuto|help|comandi/.test(n)) {
      return "Posso aiutarti a:\n- **Scadenze**: «Cosa devo fare questa settimana?»\n- **Spese**: «Quanto ho speso questo mese?»\n- **Lavoro**: «Spiegami l'ultima busta paga»\n- **Documenti**: «Quali documenti stanno per scadere?»\n- **Fisco**: «Riassumi la mia situazione fiscale»\n- **Casa**: «Quanto spendo di bollette?»\n- **Salute**: «Riassumi le mie spese sanitarie»\n- **Garage**: «Come va l'auto?»\n- **Collegamenti**: «Quali dati sono collegati tra le sezioni?»\nUso solo le sezioni che hai autorizzato. Puoi anche allegare un PDF o una foto per riconoscere scadenze e salvare il documento.";
    }
    if (/collegat|sincron|automatic|propag|inserit.*volta|una sola volta/.test(n)) return answerLinks();
    var sim = n.match(/simul\w*.*?(\d{1,3}(?:[.\s]\d{3})+|\d{4,6})/);
    if (sim && /stipend|salari|netto|ral/.test(n)) {
      var g = gate(["lavoro"]);
      if (g) return g;
      var ral = U.num(sim[1].replace(/[.\s]/g, ""));
      var sim2 = C.netSalarySim(ral, 13);
      return fmtList([
        "Simulazione con RAL " + U.eur0(ral) + " su 13 mensilità:",
        "- Contributi stimati: **" + U.eur0(sim2.contributi) + "**",
        "- IRPEF netta: **" + U.eur0(sim2.irpefNetta) + "**",
        "- Netto annuo: **" + U.eur0(sim2.nettoAnnuo) + "**",
        "- Netto mensile: **" + U.eur0(sim2.nettoMensile) + "**",
        "È una stima semplificata: il cedolino reale dipende da CCNL, addizionali locali e conguagli."
      ]);
    }
    var latestPs = C.workSummary().latest;
    if ((latestPs && voceMatch(q, latestPs.voci)) || /busta paga|stipendio|cedolin|netto|lordo|\btfr\b|ferie|permess|contribut|\bral\b|irpef|inps|addizional|detrazion|assog|increm|tickets?|trasfert|straordin|tredicesim|13esima|quattordicesim|trattenut|imponibil|conguaglio/.test(n)) return answerWork(q);
    if (/salute|sanitari|visit|refert|farmac|certificat|vaccin|medic|dentist|oculist/.test(n)) return answerHealth();
    if (/\bauto\b|macchina|garage|motore|assicurazione|bollo|revisione|tagliando|carburante|veicol|patente/.test(n) && /cost|spes|spend|quanto|manutenz|ann[oa]|totale/.test(n)) return answerGarage();
    if (/quanto ho speso|spese|speso|budget|risparmi|saldo|finanz|abbonament|rate|prestit/.test(n)) return answerFinance();
    if (/document|passaporto|carta d.identita|tessera sanitaria|codice fiscale/.test(n)) return answerDocuments();
    if (/fisco|fiscal|tasse|730|certificazione unica|\bcu\b|f24|irpef|detra|rimbors|impost/.test(n)) return answerTax();
    if (/bollett|consum|mutuo|affitto|manutenzion|caldaia|condomin|utenze|casa/.test(n)) return answerHouse();
    if (/famiglia|figli|scuola|attivita|spesa condivisa|partner|genitori/.test(n)) return answerFamily();
    if (/garanzia|acquist|prodotto|riparazion|scontrino|lavatrice|macbook|elettrodomestic/.test(n)) return answerPurchases();
    if (/\bauto\b|macchina|garage|motore|assicurazione|bollo|revisione|tagliando|carburante|veicol|patente/.test(n)) return answerGarage();
    if (/scadenz|settimana|urgent|cosa devo fare|in arrivo|calendario|promemoria|prossim|deadline/.test(n)) return answerDeadlines();
    if (/riassunt|panoramic|situazione|come sto|tutto ok|resoconto/.test(n)) return answerOverview();
    return "Non ho capito bene la richiesta. Prova con una domanda su **scadenze**, **spese**, **busta paga**, **documenti**, **fisco**, **casa**, **salute**, **famiglia**, **acquisti** o **garage**. Ad esempio: «Cosa devo fare questa settimana?» oppure «Quanto ho speso questo mese?».";
  }

  function answerDeadlines() {
    var g = gate([]);
    if (g) return g;
    var all = D.collect({ hideCompleted: true }).filter(function (i) { return can(i.scope); });
    if (!all.length) return "Non ci sono scadenze attive nelle sezioni che hai autorizzato. Se pensi manchi qualcosa, controlla le autorizzazioni o aggiungi una scadenza dal calendario.";
    var soon = all.slice(0, 6);
    var lines = ["Ecco le scadenze più vicine nelle sezioni autorizzate:"];
    soon.forEach(function (i) {
      lines.push("- **" + i.titolo + "** — " + U.fmtDate(i.data) + " (" + daysTxt(i.days) + ")" + (i.importo ? ", " + U.eur(i.importo) : "") + " · " + i.sourceLabel);
    });
    var late = all.filter(function (i) { return i.days != null && i.days < 0; });
    if (late.length) lines.push("Attenzione: **" + late.length + "** scadenze risultano già scadute. Apri il calendario per completarle o posticiparle.");
    var week = all.filter(function (i) { return i.days != null && i.days >= 0 && i.days <= 7; }).length;
    lines.push(week ? "Nei prossimi 7 giorni hai **" + week + "** impegni." : "Nessun impegno nei prossimi 7 giorni.");
    var month = all.filter(function (i) { return i.days != null && i.days >= 0 && i.days <= 30; });
    if (month.length) {
      lines.push("Nei prossimi 30 giorni (" + month.length + "): " + month.slice(0, 6).map(function (i) { return i.titolo + " " + U.fmtDate(i.data); }).join("; ") + (month.length > 6 ? "; …" : "") + ".");
    } else lines.push("Nessuna scadenza nei prossimi 30 giorni.");
    return fmtList(lines);
  }
  function answerFinance() {
    var g = gate(["finanze"]);
    if (g) return g;
    var f = C.financeMonth(null, allowedRecord), prev = C.financeMonth(U.shiftMonthKey(f.key, -1), allowedRecord), y = C.financeYear(new Date().getFullYear(), allowedRecord);
    var rec = C.recurring(), budgets = C.budgetsForMonth(f.key, allowedRecord);
    var over = budgets.filter(function (b) { return b.pct > 100; });
    var linkedMv = aiMovements().filter(function (m) { return !!m.derived && U.monthKey(m.data) === f.key; });
    var linkedTotal = linkedMv.reduce(function (s, m) { return s + U.num(m.importo); }, 0);
    var linkedSources = {};
    linkedMv.forEach(function (m) { linkedSources[m.sourceLabel || "Altro"] = (linkedSources[m.sourceLabel || "Altro"] || 0) + U.num(m.importo); });
    var linkedTxt = linkedMv.length ? "Collegati automaticamente questo mese: **" + linkedMv.length + "** movimenti per **" + U.eur(linkedTotal) + "** (" + Object.keys(linkedSources).map(function (k) { return k + " " + U.eur(linkedSources[k]); }).join(", ") + "), già inclusi nei totali." : "";
    var lines = [
      "Nel mese di **" + f.label + "** hai registrato:",
      "- Entrate: **" + U.eur(f.entrate) + "**",
      "- Uscite: **" + U.eur(f.uscite) + "**",
      "- Saldo: **" + U.eur(f.saldo) + "**" + (f.entrate ? " (" + U.pct(f.saldo / f.entrate * 100) + " delle entrate)" : ""),
      f.byCat.length ? "La categoria più pesante è **" + f.byCat[0].label + "** con " + U.eur(f.byCat[0].value) + "." : "",
      prev.uscite ? "Rispetto al mese precedente le uscite sono " + (f.uscite >= prev.uscite ? "aumentate" : "diminuite") + " di **" + U.eur(Math.abs(f.uscite - prev.uscite)) + "**." : "",
      "Spese fisse: " + U.eur(f.fisse) + " · variabili: " + U.eur(f.variabili) + ".",
      "Impegni ricorrenti: **" + U.eur(rec.subMonthly) + "/mese** di abbonamenti e **" + U.eur(rec.loanMonthly) + "/mese** di rate.",
      over.length ? "Budget superati: " + over.map(function (b) { return b.categoria + " (" + U.pct(b.pct) + ")"; }).join(", ") + "." : "Nessun budget superato questo mese.",
      linkedTxt,
      "Nel " + y.year + " hai speso finora **" + U.eur(y.uscite) + "**."
    ];
    return fmtList(lines);
  }
  function answerPayslipCheck(p, prev) {
    function r2(v) { return Math.round(U.num(v) * 100) / 100; }
    var month = U.monthLabel(p.anno + "-" + String(p.mese).padStart(2, "0"), true);
    var lordo = U.num(p.lordo), netto = U.num(p.netto), contributi = U.num(p.contributi), trattenute = U.num(p.trattenute);
    var irpef = U.num(p.irpef), tfr = U.num(p.tfr), extra = U.num(p.extraNetto);
    var ratio = lordo > 0 ? netto / lordo * 100 : 0;
    var cRate = lordo > 0 ? contributi / lordo * 100 : 0;
    var tRate = lordo > 0 ? trattenute / lordo * 100 : 0;
    var eq = r2(lordo - contributi - trattenute + extra);
    var diff = r2(eq - netto);
    var issues = [], ok = [];
    if (!(lordo > 0) || !(netto > 0)) {
      issues.push("Lordo o netto mancanti/non validi: controlla i dati della busta paga.");
    } else {
      if (Math.abs(diff) <= Math.max(1, lordo * 0.01)) {
        ok.push("Il conto torna: " + U.eur(lordo) + " - " + U.eur(contributi) + " - " + U.eur(trattenute) + (extra ? " + " + U.eur(extra) : "") + " = " + U.eur(eq) + ", uguale al netto di " + U.eur(netto) + ".");
      } else {
        issues.push("I conti non tornano: lordo meno contributi e trattenute" + (extra ? " più " + U.eur(extra) + " di voci extra" : "") + " dà " + U.eur(eq) + ", mentre il netto è " + U.eur(netto) + " (differenza " + U.eur(Math.abs(diff)) + "). Controlla i valori estratti o eventuali voci una tantum.");
      }
      if (cRate >= 5 && cRate <= 16) ok.push("Contributi al " + U.pct(cRate) + " del lordo: in linea con la quota tipica del dipendente (circa 9,19%, varia con CCNL, fondi e apprendistato).");
      else issues.push("Contributi al " + U.pct(cRate) + " del lordo: fuori dall'intervallo abituale 5-16%, controlla la voce contributi.");
      if (tRate >= 0 && tRate <= 50) ok.push("Trattenute fiscali e altre al " + U.pct(tRate) + " del lordo" + (irpef > 0 ? ", di cui IRPEF " + U.eur(irpef) : "") + ".");
      else issues.push("Trattenute al " + U.pct(tRate) + " del lordo: superano il 50%, controlla IRPEF, addizionali e conguagli.");
      if (ratio >= 55 && ratio <= 95) ok.push("Netto pari al " + U.pct(ratio) + " del lordo: rapporto nella norma (in genere circa 65-85%).");
      else issues.push("Netto pari al " + U.pct(ratio) + " del lordo: fuori dall'intervallo abituale 65-85%, verifica importi e voci.");
      if (netto > lordo + extra + 0.01) issues.push("Il netto supera il lordo (più le eventuali voci extra): verifica i dati.");
    }
    if (extra) ok.push("Voci extra nel netto: " + (extra > 0 ? "+" : "") + U.eur(extra) + " (bonus non imponibili, arrotondamenti o conguagli già compresi nel netto).");
    if (tfr > 0) ok.push("TFR accantonato: " + U.eur(tfr) + " (non è una trattenuta e non entra nel netto mensile).");
    if (U.num(p.ferie) < 0) issues.push("Ferie residue negative (" + p.ferie + " giorni): possibile che siano state godute in anticipo o che manchi un riporto; verifica con il datore.");
    else ok.push("Ferie residue: " + p.ferie + " giorni" + (U.num(p.permessi) ? ", permessi residui " + p.permessi + " ore" : "") + ".");
    if ((U.num(p.straordinarioOre) > 0) !== (U.num(p.straordinarioImporto) > 0)) {
      issues.push("Straordinari: ore e importo non sono entrambi valorizzati (" + p.straordinarioOre + " ore / " + U.eur(p.straordinarioImporto) + ").");
    } else if (U.num(p.straordinarioOre) > 0) {
      ok.push("Straordinari: " + p.straordinarioOre + " ore per " + U.eur(p.straordinarioImporto) + ", già inclusi nel lordo.");
    }
    var voci = p.voci || [];
    var realVoci = voci.filter(function (v) {
      return v && v.descrizione && !/^Paga base e indennit|^Straordinari$|^Contributi previdenziali$|^IRPEF e addizionali$/.test(v.descrizione);
    });
    if (voci.length && realVoci.length) ok.push("Voci analitiche lette dal PDF: " + voci.length + " voci del cedolino.");
    else issues.push("Voci analitiche del cedolino non disponibili (dati letti in modo sintetico): per un controllo voce per voce ricarica il PDF originale.");
    if (prev && U.num(prev.lordo) > 0) {
      var dNet = r2(netto - U.num(prev.netto));
      var pctNet = U.num(prev.netto) ? dNet / U.num(prev.netto) * 100 : 0;
      var prevLabel = U.monthLabel(prev.anno + "-" + String(prev.mese).padStart(2, "0"), true);
      if (Math.abs(pctNet) <= 5) ok.push("Confronto con " + prevLabel + ": netto " + (dNet >= 0 ? "+" : "-") + U.eur(Math.abs(dNet)) + " (" + (dNet >= 0 ? "+" : "-") + U.pct(Math.abs(pctNet)) + "), variazione contenuta.");
      else issues.push("Confronto con " + prevLabel + ": netto " + (dNet >= 0 ? "+" : "-") + U.eur(Math.abs(dNet)) + " (" + (dNet >= 0 ? "+" : "-") + U.pct(Math.abs(pctNet)) + "), oltre il 5%: controlla straordinari, conguagli, premi o voci una tantum.");
    }
    var lines = [];
    if (!issues.length) lines.push("Sì, secondo i dati letti dal PDF la busta paga di **" + month + "** è **coerente**: i conti tornano e i valori sono nella norma.");
    else lines.push("La busta paga di **" + month + "** è **in gran parte coerente**, ma ci sono " + issues.length + " punto/i da verificare.");
    if (ok.length) { lines.push(""); lines.push("Cosa torna:"); ok.forEach(function (x) { lines.push("- " + x); }); }
    if (issues.length) { lines.push(""); lines.push("Da verificare:"); issues.forEach(function (x) { lines.push("- " + x); }); }
    lines.push("");
    lines.push("Nota: è un controllo automatico dei numeri e delle percentuali del cedolino, non una certificazione fiscale. Per un parere ufficiale fai verificare la busta paga dal consulente del lavoro.");
    return lines;
  }
  function answerWork(q) {
    var g = gate(["lavoro"]);
    if (g) return g;
    var s = C.workSummary(), p = s.latest;
    if (!p) return "Non ci sono buste paga archiviate. Puoi caricarne una dalla sezione Lavoro: resterà solo sul tuo dispositivo.";
    var n = U.norm(q || ""), month = U.monthLabel(p.anno + "-" + String(p.mese).padStart(2, "0"), true);
    var lordo = U.num(p.lordo), netto = U.num(p.netto), contributi = U.num(p.contributi), trattenute = U.num(p.trattenute);
    var irpef = U.num(p.irpef), tfr = U.num(p.tfr);
    var ratio = lordo > 0 ? netto / lordo * 100 : 0;
    var prev = s.payslips[1] || null;
    var voceQ = voceMatch(q, p.voci || []);
    if (voceQ) return fmtList(explainPayslipVoce(voceQ, p, prev));
    if (/corrett|giust|torn|quadr|anomal|error|sbagliat|verific|controll|coeren|sensat|secondo te|ti sembra|va bene|tutto ok|regolare/.test(n)) return fmtList(answerPayslipCheck(p, prev));
    var lead = [];
    if (prev && /scors|precedent|calat|aumentat|diminuit|variazion|confront|mese\s+prima|rispetto\s+a/.test(n)) {
      var dNet = Math.round((netto - U.num(prev.netto)) * 100) / 100;
      var prevMonth = U.monthLabel(prev.anno + "-" + String(prev.mese).padStart(2, "0"), true);
      var pctTxt = U.num(prev.netto) ? " (" + (dNet >= 0 ? "+" : "-") + U.pct(Math.abs(dNet / U.num(prev.netto) * 100)) + ")" : "";
      lead.push("Confronto con **" + prevMonth + "**: il netto è " + (dNet >= 0 ? "aumentato" : "diminuito") + " di **" + U.eur(Math.abs(dNet)) + "**" + pctTxt + ", passando da " + U.eur(U.num(prev.netto)) + " a " + U.eur(netto) + ".");
      var dLordo = Math.round((lordo - U.num(prev.lordo)) * 100) / 100;
      var dTratt = Math.round((trattenute - U.num(prev.trattenute)) * 100) / 100;
      var dContr = Math.round((contributi - U.num(prev.contributi)) * 100) / 100;
      lead.push("Le variazioni sono: lordo " + (dLordo >= 0 ? "+" : "-") + U.eur(Math.abs(dLordo)) + ", contributi " + (dContr >= 0 ? "+" : "-") + U.eur(Math.abs(dContr)) + ", trattenute " + (dTratt >= 0 ? "+" : "-") + U.eur(Math.abs(dTratt)) + ". Se il netto cambia molto, controlla straordinari, conguagli, premi o trattenute una tantum.");
    }
    if (/netto/.test(n)) lead.push("Il **netto** dell'ultima busta paga (" + month + ") è **" + U.eur(netto) + "**, pari al **" + U.pct(ratio) + "** del lordo di " + U.eur(lordo) + ".");
    if (/lordo|competenze/.test(n)) lead.push("Il **lordo** (totale competenze) è **" + U.eur(lordo) + "**: da qui si tolgono contributi (" + U.eur(contributi) + ") e trattenute (" + U.eur(trattenute) + ")" + (U.num(p.extraNetto) ? " e si aggiungono " + U.eur(U.num(p.extraNetto)) + " di voci extra" : "") + " per arrivare al netto di " + U.eur(netto) + ".");
    if (/contribut|inps/.test(n)) lead.push("I **contributi previdenziali** sono **" + U.eur(contributi) + "** (" + U.pct(lordo > 0 ? contributi / lordo * 100 : 0) + " del lordo): è la quota a carico del lavoratore versata all'INPS/ente previdenziale, serve per pensione e tutele e non è una tassa.");
    if (/trattenut|ritenut|irpef|tasse|fisco|addizional/.test(n)) lead.push("Le **trattenute** sono **" + U.eur(trattenute) + "** (" + U.pct(lordo > 0 ? trattenute / lordo * 100 : 0) + " del lordo)" + (irpef > 0 ? ", di cui **" + U.eur(irpef) + "** di IRPEF" : "") + ". Comprendono l'IRPEF trattenuta dal datore di lavoro ed eventuali addizionali regionali/comunali o altre ritenute.");
    if (/\btfr\b|fine\s+rapporto/.test(n)) lead.push("Il **TFR maturato** è **" + U.eur(tfr) + "**: non è incluso nel netto mensile, è la quota accantonata dal datore di lavoro e verrà corrisposta alla fine del rapporto (salvo anticipi).");
    if (/ferie|permess/.test(n)) lead.push("Hai **" + U.esc(p.ferie) + " giorni** di ferie residue e **" + U.esc(p.permessi) + " ore** di permessi residui.");
    if (/straordinari/.test(n)) lead.push(U.num(p.straordinarioOre) || U.num(p.straordinarioImporto) ? "Gli **straordinari** sono **" + U.esc(p.straordinarioOre) + " ore** per **" + U.eur(p.straordinarioImporto) + "**, già compresi nel lordo." : "Nell'ultima busta paga non risultano ore di straordinario.");
    var lines = lead.slice();
    if (VF.views && VF.views.payslipReport) {
      if (s.payslips.length > 1 && !lead.length) lines.push("Hai **" + s.payslips.length + "** buste paga archiviate; l'analisi qui sotto è sull'ultima (" + month + ").");
      if (lines.length) lines.push("");
      return fmtList(lines.concat(VF.views.payslipReport(p, true)));
    }
    var fallback = [
      "Ultima busta paga: **" + month + "**.",
      "- Lordo: **" + U.eur(lordo) + "**",
      "- Contributi: **" + U.eur(contributi) + "** (" + U.pct(lordo ? contributi / lordo * 100 : 0) + " del lordo)",
      "- Trattenute fiscali e altre: **" + U.eur(trattenute) + "**",
      "- Netto: **" + U.eur(netto) + "** (" + U.pct(ratio) + " del lordo)",
      "- TFR maturato: **" + U.eur(tfr) + "** · ferie " + p.ferie + " gg · permessi " + p.permessi + " h",
      p.straordinarioOre ? "- Straordinari: " + p.straordinarioOre + " ore per " + U.eur(p.straordinarioImporto) + "." : "",
      "In sintesi, la differenza tra lordo e netto è data da contributi e imposte. Se il netto cambia molto rispetto ai mesi precedenti, controlla straordinari, conguagli o trattenute una tantum."
    ];
    return fmtList(lead.concat(lead.length ? [""] : [], fallback));
  }
  function answerDocuments() {
    var g = gate(["documenti"]);
    if (g) return g;
    var all = aiDocuments();
    var docs = all.filter(function (x) { return !!x.dataScadenza; }).sort(function (a, b) { return U.daysUntil(a.dataScadenza) - U.daysUntil(b.dataScadenza); });
    if (!docs.length) return "Nell'archivio non ci sono documenti con una data di scadenza. Puoi aggiungerne uno dalla sezione Documenti personali.";
    var expired = docs.filter(function (x) { return U.daysUntil(x.dataScadenza) < 0; });
    var soon = docs.filter(function (x) { var d = U.daysUntil(x.dataScadenza); return d >= 0 && d <= 120; });
    var lines = [];
    if (expired.length) lines.push("Documenti **scaduti**: " + expired.map(function (x) { return x.nome + " (" + U.fmtDate(x.dataScadenza) + (x.derived ? ", da " + x.sourceLabel : "") + ")"; }).join(", ") + ".");
    if (soon.length) { lines.push("In scadenza entro 120 giorni:"); soon.forEach(function (x) { lines.push("- **" + x.nome + "** — " + U.fmtDate(x.dataScadenza) + " (" + daysTxt(U.daysUntil(x.dataScadenza)) + ")" + (x.ente ? " · " + x.ente : "") + (x.derived ? " · collegato da " + x.sourceLabel : "")); }); }
    if (!expired.length && !soon.length) lines.push("Nessun documento in scadenza nei prossimi 120 giorni. Il prossimo è **" + docs[0].nome + "** il " + U.fmtDate(docs[0].dataScadenza) + ".");
    var linked = all.filter(function (x) { return !!x.derived; }).length;
    lines.push("Totale documenti archiviati: **" + all.length + "**, di cui " + all.filter(hasAttachment).length + " con allegato" + (linked ? " e **" + linked + "** collegati automaticamente da altre sezioni" : "") + ".");
    return fmtList(lines);
  }
  function answerTax() {
    var g = gate(["fisco"]);
    if (g) return g;
    var years = C.taxYears();
    if (!years.length) return "Non ci sono documenti fiscali archiviati.";
    var y = years.indexOf(new Date().getFullYear() - 1) >= 0 ? new Date().getFullYear() - 1 : years[0];
    var t = C.taxSummary(y);
    return fmtList([
      "Riepilogo fiscale **" + y + "**:",
      "- Reddito dichiarato: **" + U.eur(t.reddito) + "**",
      "- Imposte versate (F24): **" + U.eur(t.imposteVersate) + "**",
      "- Rimborsi: **" + U.eur(t.rimborsi) + "** · debiti: **" + U.eur(t.debiti) + "**",
      "- Spese detraibili/deducibili: **" + U.eur(t.speseDetraibili) + "**",
      (can("salute") && t.speseSanitarie) ? "- Spese sanitarie collegate da Salute: **" + U.eur(t.speseSanitarie) + "** (detrazione stimata " + U.eur(t.detrazioneSanitaria) + ")." : "",
      (can("lavoro") && t.redditoLavoro) ? "- Reddito lordo dalle buste paga collegate: **" + U.eur(t.redditoLavoro) + "** su " + t.payslipsCount + " mensilità." : "",
      t.docs.length + " documenti archiviati per quest'anno d'imposta.",
      "Se le spese sanitarie sono già comprese nel documento fiscale, non sommarle due volte.",
      "Le detrazioni effettive dipendono dal tipo di spesa e dai limiti di legge: verifica sempre con il commercialista."
    ]);
  }
  function answerHouse() {
    var g = gate(["casa"]);
    if (g) return g;
    var props = db().properties;
    if (!props.length) return "Non ci sono immobili registrati.";
    var lines = [];
    props.forEach(function (p) {
      var h = C.houseSummary(p.id);
      lines.push("**" + p.nome + "** (" + p.regime + ", " + p.indirizzo + "):");
      lines.push("- " + (p.regime === "Affitto" ? "Canone" : "Mutuo") + ": **" + U.eur(h.baseMonthly) + "/mese**");
      lines.push("- Media bollette: **" + U.eur(h.avgMonthlyBills) + "/mese** · " + U.eur(h.billsYear) + " nel " + new Date().getFullYear());
      if (h.unpaid.length) lines.push("- **" + h.unpaid.length + "** bollette da pagare (" + h.unpaid.map(function (b) { return b.tipo; }).join(", ") + ").");
      if (h.consumptions.length) lines.push("- Consumi: " + h.consumptions.map(function (c) { return c.tipo + " media " + (Math.round(c.avg * 10) / 10) + " " + c.unita; }).join(", ") + ".");
      if (p.dataFine) lines.push("- Contratto in scadenza il **" + U.fmtDate(p.dataFine) + "** (" + daysTxt(U.daysUntil(p.dataFine)) + ").");
    });
    return fmtList(lines);
  }
  function answerHealth() {
    var g = gate(["salute"]);
    if (g) return g;
    var s = C.healthStats();
    var lines = [
      "Spese sanitarie del " + s.year + ": **" + U.eur(s.spese) + "** su " + s.yearRecords.length + " voci.",
      "Detrazione IRPEF stimata: **" + U.eur(s.detrazione) + "** (19% oltre la franchigia di 129,11 €).",
      s.appointments.length ? "Prossimo appuntamento: **" + s.appointments[0].titolo + "** il " + U.fmtDate(s.appointments[0].data) + (s.appointments[0].struttura ? " · " + s.appointments[0].struttura : "") + "." : "Nessun appuntamento futuro in agenda.",
      s.certificates.length ? "Certificati in scadenza: " + s.certificates.map(function (c) { return c.titolo + " (" + U.fmtDate(c.scadenza) + ")"; }).join(", ") + "." : "",
      "Ricorda: non fornisco diagnosi. Per interpretare referti ed esiti rivolgiti al medico."
    ];
    return fmtList(lines);
  }
  function answerFamily() {
    var g = gate(["famiglia"]);
    if (g) return g;
    var s = C.familyStats();
    var lines = ["La tua famiglia: " + s.members.map(function (m) { return m.nome + " (" + m.relazione + ")"; }).join(", ") + "."];
    if (s.upcoming.length) { lines.push("Prossime attività:"); s.upcoming.slice(0, 5).forEach(function (e) { var m = s.members.filter(function (x) { return x.id === e.memberId; })[0]; lines.push("- **" + e.titolo + "** — " + U.fmtDate(e.data) + (e.ora ? " ore " + e.ora : "") + (m ? " · " + m.nome : "")); }); }
    else lines.push("Nessuna attività in arrivo nei prossimi 30 giorni.");
    lines.push("Spese condivise del mese: **" + U.eur(s.sharedMonth) + "**.");
    return fmtList(lines);
  }
  function answerPurchases() {
    var g = gate(["acquisti"]);
    if (g) return g;
    var s = C.purchaseStats();
    var lines = ["Hai **" + s.count + "** prodotti registrati, per un valore di **" + U.eur(s.totalValue) + "**."];
    if (s.expiring.length) { lines.push("Garanzie in scadenza entro 60 giorni:"); s.expiring.forEach(function (p) { lines.push("- **" + p.nome + "** — " + U.fmtDate(p.scadenzaGaranzia) + " (" + daysTxt(U.daysUntil(p.scadenzaGaranzia)) + ")"); }); }
    else lines.push("Nessuna garanzia in scadenza nei prossimi 60 giorni.");
    if (s.expired.length) lines.push("Prodotti con garanzia scaduta: **" + s.expired.length + "**.");
    lines.push("Riparazioni registrate: **" + U.eur(s.repairs) + "**.");
    return fmtList(lines);
  }
  function answerGarage() {
    var g = gate(["garage"]);
    if (g) return g;
    var s = C.garageSummary();
    if (!s.available || !s.vehicles.length) return "Garage Manager Pro non ha ancora veicoli salvati. Apri la sezione Garage per aggiungerne uno: i dati restano condivisi con VitaFacile.";
    var lines = ["Nel garage hai **" + s.vehicles.length + "** " + (s.vehicles.length === 1 ? "veicolo" : "veicoli") + "."];
    s.vehicles.forEach(function (v) {
      lines.push("**" + v.marca + " " + v.nome + "**" + (v.targa ? " (" + v.targa + ")" : "") + ":");
      if (v.kmAttuali) lines.push("- Km attuali: **" + Number(v.kmAttuali).toLocaleString("it-IT") + "**" + (v.prossimoTagliandoKm ? " · prossimo tagliando a " + Number(v.prossimoTagliandoKm).toLocaleString("it-IT") + " km" : ""));
      var deadlines = [];
      if (v.scadAssicurazione) deadlines.push("assicurazione " + U.fmtDate(v.scadAssicurazione) + " (" + daysTxt(U.daysUntil(v.scadAssicurazione)) + ")");
      if (v.scadRevisione) deadlines.push("revisione " + U.fmtDate(v.scadRevisione) + " (" + daysTxt(U.daysUntil(v.scadRevisione)) + ")");
      if (v.scadBollo) deadlines.push("bollo " + U.fmtDate(v.scadBollo) + " (" + daysTxt(U.daysUntil(v.scadBollo)) + ")");
      if (v.scadTagliando) deadlines.push("tagliando " + U.fmtDate(v.scadTagliando) + " (" + daysTxt(U.daysUntil(v.scadTagliando)) + ")");
      if (deadlines.length) lines.push("- Scadenze: " + deadlines.join(" · ") + ".");
    });
    if (s.patente && s.patente.scadenza) lines.push("**Scadenza patente**: " + U.fmtDate(s.patente.scadenza) + " (" + daysTxt(U.daysUntil(s.patente.scadenza)) + ")" + (s.patente.numero ? " · n. " + s.patente.numero : "") + ".");
    if (s.lastIntervention) lines.push("Ultimo intervento: **" + (s.lastIntervention.tipo || "manutenzione") + "** del " + U.fmtDate(s.lastIntervention.data) + (s.lastIntervention.officina ? " · " + s.lastIntervention.officina : "") + " · " + U.eur(s.lastIntervention.costo) + ".");
    var exp = (s.expenses || []).slice().sort(function (a, b) { return a.data < b.data ? 1 : -1; }).slice(0, 3);
    if (exp.length) lines.push("Ultime spese registrate: " + exp.map(function (x) { return x.descrizione + " " + U.eur(x.importo) + " (" + U.fmtDate(x.data) + ")"; }).join(" · ") + ".");
    if (s.documents.length) lines.push("Documenti auto archiviati: **" + s.documents.length + "**" + (s.documents.filter(function (d) { return d.scadenza; }).length ? " · " + s.documents.filter(function (d) { return d.scadenza; }).length + " con scadenza" : "") + ".");
    lines.push("Spese auto nel " + new Date().getFullYear() + ": **" + U.eur(s.annualSpend) + "** · totale storico **" + U.eur(s.totalSpend) + "**.");
    lines.push("Le spese dell'auto sono conteggiate automaticamente anche in Finanze; i documenti compaiono in Documenti personali e le scadenze nel Calendario.");
    return fmtList(lines);
  }
  function answerLinks() {
    if (!confirmed()) return gate([]);
    var docs = aiDocuments().filter(function (x) { return !!x.derived; });
    var moves = aiMovements().filter(function (x) { return !!x.derived; });
    if (!docs.length && !moves.length) return "Non ci sono ancora dati collegati nelle sezioni autorizzate. Quando inserisci una spesa, un documento o una scadenza in una sezione, VitaFacile la riporta automaticamente nelle altre.";
    var bySource = {};
    docs.forEach(function (x) { var k = x.sourceLabel || "Altro"; bySource[k] = bySource[k] || { docs: 0, moves: 0, importo: 0 }; bySource[k].docs++; });
    moves.forEach(function (x) { var k = x.sourceLabel || "Altro"; bySource[k] = bySource[k] || { docs: 0, moves: 0, importo: 0 }; bySource[k].moves++; bySource[k].importo += U.num(x.importo); });
    var lines = ["Ecco i collegamenti attivi nelle sezioni che hai autorizzato:"];
    Object.keys(bySource).forEach(function (k) {
      var v = bySource[k], parts = [];
      if (v.docs) parts.push(v.docs + (v.docs === 1 ? " documento" : " documenti"));
      if (v.moves) parts.push(v.moves + (v.moves === 1 ? " movimento" : " movimenti") + " per " + U.eur(v.importo));
      lines.push("- **" + k + "** → " + parts.join(" · "));
    });
    lines.push("Le voci collegate sono in sola lettura nelle sezioni di destinazione: per modificarle o eliminarle usa la sezione di origine, così tutti i dati restano allineati.");
    return fmtList(lines);
  }
  function answerOverview() {
    if (!confirmed()) return gate([]);
    var lines = ["Ecco una panoramica delle sezioni che hai autorizzato:"];
    var counts = VF.sections.filter(function (s) { return can(s.key); }).map(function (s) {
      if (s.key === "garage") { var g = C.garageSummary(); var gv = (g.vehicles || []).length; return "Garage: " + gv + (gv === 1 ? " veicolo" : " veicoli"); }
      if (s.key === "lavoro") return "Lavoro: " + db().payslips.length + " buste paga";
      if (s.key === "fisco") return "Fisco: " + db().taxDocs.length + " documenti";
      if (s.key === "documenti") return "Documenti: " + aiDocuments().length;
      if (s.key === "casa") return "Casa: " + db().properties.length + " immobili, " + db().bills.filter(function (b) { return !b.pagato; }).length + " bollette aperte";
      if (s.key === "finanze") { var f = C.financeMonth(null, allowedRecord); return "Finanze: saldo mese " + U.eur(f.saldo); }
      if (s.key === "salute") { var hs = C.healthStats(); return "Salute: spese " + U.eur(hs.spese) + ", " + hs.appointments.length + " appuntamenti"; }
      if (s.key === "famiglia") { var fs = C.familyStats(); return "Famiglia: " + fs.members.length + " profili, " + fs.upcoming.length + " attività vicine"; }
      if (s.key === "acquisti") { var ps = C.purchaseStats(); return "Acquisti: " + ps.count + " prodotti, " + ps.expiring.length + " garanzie in scadenza"; }
      return "Calendario: " + db().deadlines.length + " scadenze manuali";
    });
    counts.forEach(function (c) { lines.push("- " + c); });
    var linkedDocs = aiDocuments().filter(function (x) { return !!x.derived; }).length;
    var linkedMoves = aiMovements().filter(function (x) { return !!x.derived; }).length;
    if (linkedDocs || linkedMoves) lines.push("Collegamenti automatici attivi: **" + linkedDocs + "** documenti e **" + linkedMoves + "** movimenti (in sola lettura nelle sezioni di destinazione).");
    var urgent = D.collect({ hideCompleted: true }).filter(function (i) { return can(i.scope) && i.days != null && i.days <= 15; });
    if (urgent.length) { lines.push("Entro 15 giorni:"); urgent.slice(0, 4).forEach(function (i) { lines.push("- **" + i.titolo + "** — " + U.fmtDate(i.data) + " (" + daysTxt(i.days) + ")"); }); }
    else lines.push("Nessuna scadenza urgente nelle sezioni autorizzate.");
    return fmtList(lines);
  }

  /* ---------- provider opzionale ---------- */
  async function callProvider(question) {
    var cfg = ai();
    if (cfg.provider === "local") return null;
    var ctx = buildContext();
    var system = "Sei l'assistente personale di VitaFacile, un'app italiana per gestire vita quotidiana, documenti e scadenze. Rispondi in italiano, in modo chiaro e conciso, usando elenchi quando utile. Usa esclusivamente i dati forniti nel contesto: non inventare importi, date o documenti. Se un dato non è presente o la sezione non è autorizzata, dillo esplicitamente. Non fornire diagnosi mediche né consulenza fiscale o legale definitiva: suggerisci di verificare con un professionista. Oggi è " + U.todayISO() + ". Dati autorizzati dall'utente (JSON):\n" + JSON.stringify(ctx);
    if (/busta paga|stipendio|cedolin|netto|lordo|tfr|ferie|contribut|ral/.test(U.norm(question))) {
      system += "\nLa domanda riguarda la busta paga: spiega in modo semplice ogni voce (lordo, contributi, trattenute/IRPEF, netto, TFR, ferie/permessi), calcola le percentuali sul lordo, confronta con le mensilità precedenti se presenti in buste_paga_recenti, segnala eventuali anomalie o dati mancanti. Usa i numeri esatti del contesto e non inventare voci.";
    }
    var messages = [{ role: "system", content: system }];
    var hist = cfg.history.slice(-6).filter(function (m) { return m.role === "user" || m.role === "assistant"; });
    hist.forEach(function (m) { messages.push({ role: m.role, content: m.text }); });
    messages.push({ role: "user", content: question });
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 30000);
    try {
      var url, body, headers = { "Content-Type": "application/json" };
      if (cfg.provider === "ollama") {
        url = String(cfg.endpoint || "http://localhost:11434").replace(/\/+$/, "");
        if (!/\/api\/chat$/.test(url)) url += "/api/chat";
        body = { model: cfg.model || "llama3.1", messages: messages, stream: false };
      } else {
        url = String(cfg.endpoint || "https://api.openai.com/v1").replace(/\/+$/, "");
        if (!/\/chat\/completions$/.test(url)) url += "/chat/completions";
        if (cfg.apiKey) headers.Authorization = "Bearer " + cfg.apiKey;
        body = { model: cfg.model || "gpt-4o-mini", messages: messages, temperature: 0.3, stream: false };
      }
      var res = await fetch(url, { method: "POST", headers: headers, body: JSON.stringify(body), signal: controller.signal });
      if (!res.ok) throw new Error("HTTP " + res.status);
      var json = await res.json();
      var text = cfg.provider === "ollama" ? (json.message && json.message.content) : (json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content);
      if (!text) throw new Error("Risposta vuota dal modello.");
      return String(text).trim();
    } finally { clearTimeout(timer); }
  }

  /* ---------- chat ---------- */
  function pushMessage(role, text, actions) {
    var h = ai().history;
    h.push({ id: U.uid(), role: role, text: text, at: new Date().toISOString(), time: nowTime(), actions: actions || null });
    if (h.length > 80) h.splice(0, h.length - 80);
    VF.save();
  }
  A.clearHistory = function () {
    ai().history = [];
    A.pending = null;
    VF.save();
    V.render();
    UI.toast("Nuova conversazione avviata.");
  };
  A.sendFromForm = function (ev) {
    if (ev) ev.preventDefault();
    var el = document.getElementById("aiInput");
    var q = el ? el.value.trim() : "";
    if (!q) return false;
    el.value = "";
    A.ask(q);
    return false;
  };
  var externalAck = false;
  A.confirmExternal = function () {
    var cfg = ai(), scopes = authorizedScopes();
    var names = VF.sections.filter(function (s) { return scopes.indexOf(s.key) >= 0; }).map(function (s) { return s.label; });
    var body = '<div class="modal-body">' +
      '<p class="confirm-text">Stai per inviare dati a un <strong>provider AI esterno</strong>.</p>' +
      '<ul class="backup-summary"><li><strong>Destinazione:</strong> ' + U.esc(cfg.endpoint || cfg.provider) + '</li>' +
      '<li><strong>Modello:</strong> ' + U.esc(cfg.model || "—") + '</li>' +
      '<li><strong>Sezioni inviate:</strong> ' + U.esc(names.join(", ") || "nessuna") + '</li></ul>' +
      '<p class="small mut">Il contesto autorizzato (importi, date, documenti e testi delle sezioni selezionate) lascia il dispositivo e viene inviato all\'endpoint indicato. Con il motore locale nessun dato esce dal dispositivo.</p></div>' +
      '<div class="modal-foot"><button type="button" class="btn btn-ghost" onclick="VF.closeModal()">Annulla</button>' +
      '<button type="button" class="btn btn-primary" onclick="VF.closeModal();VF.ai.allowExternal()">' + UI.ico("external") + ' Invia comunque</button></div>';
    UI.openModal("Invio a provider esterno", "Conferma destinazione dei dati", body, "", { wide: true });
  };
  A.allowExternal = function () {
    externalAck = true;
    var q = A._pendingQ;
    A._pendingQ = null;
    if (q) A.ask(q);
  };
  A.ask = function (q) {
    if (!q) return;
    if (VF.aiBusy) { UI.toast("Attendi la risposta in corso.", "err"); return; }
    var preCfg = ai();
    if (preCfg.provider !== "local" && confirmed() && !externalAck) {
      A._pendingQ = q;
      A.confirmExternal();
      return;
    }
    pushMessage("user", q);
    VF.aiBusy = true;
    V.render();
    V.scrollChatToBottom();
    var scopes = authorizedScopes();
    ai().audit.push({ at: new Date().toISOString(), question: q.slice(0, 240), scopes: scopes, provider: ai().provider });
    if (ai().audit.length > 60) ai().audit.splice(0, ai().audit.length - 60);
    VF.save();
    var local = localAnswer(q);
    var p = ai().provider !== "local" && confirmed() ? callProvider(q).then(function (text) {
      return text ? text + "\n\n— Risposta del modello " + (ai().model || "") + ". Verifica sempre i dati importanti." : local;
    }).catch(function (err) {
      return "Non riesco a contattare il modello configurato (" + (err && err.name === "AbortError" ? "timeout" : err.message) + ").\n\nRispondo con l'analisi locale:\n\n" + local;
    }) : Promise.resolve(local);
    p.then(function (text) {
      pushMessage("assistant", text);
      VF.aiBusy = false;
      V.render();
      V.scrollChatToBottom();
    });
  };
  A.scrollChatToBottom = function () { var el = document.getElementById("chatScroll"); if (el) el.scrollTop = el.scrollHeight; };
  V.scrollChatToBottom = A.scrollChatToBottom;

  A.confirmConsent = function () {
    ai().consentConfirmed = true;
    VF.save(); V.render();
    UI.toast("Autorizzazioni confermate. L'assistente può consultare le sezioni selezionate.");
  };
  A.revokeConsent = function () {
    UI.confirmModal("Revocare l'accesso ai dati? L'assistente smetterà di consultare tutte le sezioni finché non confermi di nuovo.", function () {
      ai().consentConfirmed = false;
      VF.save(); V.render();
      UI.toast("Accesso ai dati revocato.");
    }, "Revoca");
  };
  A.toggleConsent = function (key, val) {
    ai().consents[key] = !!val;
    VF.save();
    V.updateChrome();
    if (!val && ai().consentConfirmed) UI.toast("Sezione disattivata: i suoi dati non saranno più usati.", "err");
  };
  A.setAllConsents = function (val) {
    VF.sections.forEach(function (s) { ai().consents[s.key] = !!val; });
    VF.save(); V.render();
    UI.toast(val ? "Tutte le sezioni selezionate." : "Tutte le sezioni disattivate.");
  };
  A.openSettings = function () {
    var cfg = ai();
    var fields = [
      { name: "provider", label: "Motore", type: "select", options: [{ value: "local", label: "Locale (nessun dato esce dal dispositivo)" }, { value: "ollama", label: "Ollama locale" }, { value: "openai", label: "API compatibile OpenAI" }], value: cfg.provider || "local", full: true },
      { name: "endpoint", label: "Endpoint", value: cfg.endpoint || "", full: true, placeholder: "http://localhost:11434" },
      { name: "model", label: "Modello", value: cfg.model || "", placeholder: "llama3.1" },
      { name: "apiKey", label: "API key (solo per provider esterni)", type: "password", value: "", placeholder: cfg.apiKey ? "•••••••• (lascia vuoto per mantenere)" : "", full: true },
      { type: "html", html: '<p class="ai-disclaimer">' + UI.ico("info") + " Con «Locale» le risposte sono generate sul dispositivo e nessun dato viene inviato. Scegliendo Ollama o un'API esterna, il contesto autorizzato viene inviato all'endpoint indicato. Usa solo servizi di cui ti fidi.</p>" }
    ];
    UI.openForm({
      title: "Impostazioni assistente", sub: "Motore di risposta e connessione", fields: fields, wide: true, keepSecretEmpty: true, submitLabel: "Salva impostazioni",
      onSubmit: function (data) {
        cfg.provider = data.provider;
        externalAck = false;
        cfg.endpoint = data.endpoint || "";
        cfg.model = data.model || "";
        if (data.apiKey) cfg.apiKey = data.apiKey;
        if (data.provider === "local") { cfg.endpoint = cfg.endpoint || "http://localhost:11434"; cfg.model = cfg.model || "llama3.1"; }
        VF.save(); UI.closeModal(); V.render(); UI.toast("Impostazioni assistente salvate.");
      }
    });
  };
  A.testProvider = async function () {
    var cfg = ai();
    if (cfg.provider === "local") { UI.toast("Il motore locale è sempre disponibile, anche offline."); return; }
    var url = String(cfg.endpoint || "").replace(/\/+$/, "");
    if (!url) { UI.toast("Inserisci un endpoint.", "err"); return; }
    try {
      if (cfg.provider === "ollama") {
        var r = await fetch(/\/api\/tags$/.test(url) ? url : url + "/api/tags", { method: "GET" });
        if (!r.ok) throw new Error("HTTP " + r.status);
        var j = await r.json();
        UI.toast("Ollama raggiungibile: " + ((j.models || []).length) + " modelli disponibili.");
      } else {
        var h = {}; if (cfg.apiKey) h.Authorization = "Bearer " + cfg.apiKey;
        var r2 = await fetch(/\/models$/.test(url) ? url : url + "/models", { headers: h });
        if (!r2.ok) throw new Error("HTTP " + r2.status);
        UI.toast("Endpoint raggiungibile. Salva le impostazioni per usarlo.");
      }
    } catch (e) { UI.toast("Connessione non riuscita: " + e.message, "err"); }
  };

  /* ---------- analisi file ---------- */
  A.pickFile = function () { var el = document.getElementById("aiFile"); if (el) el.click(); };
  A.analyzeFile = async function (input) {
    var file = input && input.files && input.files[0];
    if (!file) return;
    input.value = "";
    if (VF.aiBusy) { UI.toast("Attendi la risposta in corso.", "err"); return; }
    VF.aiBusy = true;
    pushMessage("user", "Analizza il file: " + file.name);
    V.render(); V.scrollChatToBottom();
    try {
      var res = await VF.files.fileToAnalysis(file);
      A.pending = res;
      var lines = ["Ho analizzato **" + res.att.fileName + "** (" + U.formatBytes(res.att.size) + ")."];
      if (res.det.scadenza) lines.push("- Scadenza riconosciuta: **" + U.fmtDate(res.det.scadenza) + "** (" + daysTxt(U.daysUntil(res.det.scadenza)) + ")");
      if (res.det.dataEmissione) lines.push("- Data di emissione: **" + U.fmtDate(res.det.dataEmissione) + "**");
      if (res.guess.tipologia && res.guess.tipologia !== "Altro") lines.push("- Tipo probabile: **" + res.guess.tipologia + "**" + (res.guess.ente ? " · " + res.guess.ente : ""));
      if (res.text) lines.push("- Testo estratto: " + res.text.slice(0, 220).replace(/\s+/g, " ") + (res.text.length > 220 ? "…" : ""));
      if (!res.text) lines.push("- Il file non contiene testo estraibile (potrebbe essere una scansione): controlla i dati manualmente.");
      lines.push("Vuoi salvarlo nell'archivio documenti o creare una scadenza?");
      pushMessage("assistant", lines.join("\n"), [
        { label: "Salva nei documenti", action: "VF.ai.saveAnalyzedDoc()" },
        { label: "Crea scadenza", action: "VF.ai.saveAnalyzedDeadline()" },
        { label: "Scarta", action: "VF.ai.discardAnalyzed()" }
      ]);
    } catch (err) {
      pushMessage("assistant", "Non sono riuscito ad analizzare il file: " + (err.message || "formato non supportato") + ". Prova con un PDF con testo o un'immagine.");
    }
    VF.aiBusy = false;
    V.render(); V.scrollChatToBottom();
  };
  A.saveAnalyzedDoc = function () {
    var p = A.pending;
    if (!p) { UI.toast("Nessun file in attesa di salvataggio.", "err"); return; }
    var a = V.attFields(p.att);
    var doc = {
      id: U.uid(), nome: p.name || p.att.fileName, tipologia: p.guess.tipologia || "Altro",
      dataEmissione: p.det.dataEmissione || "", dataScadenza: p.det.scadenza || "", ente: p.guess.ente || "",
      note: "Importato dall'assistente AI", memberId: "", createdAt: U.todayISO(),
      attId: a.attId, fileName: a.fileName, fileType: a.fileType, size: a.size, dataUrl: a.dataUrl
    };
    db().documents.push(doc);
    VF.save();
    pushMessage("assistant", "Fatto: **" + doc.nome + "** è stato salvato nei Documenti personali" + (doc.dataScadenza ? ", con scadenza il " + U.fmtDate(doc.dataScadenza) : "") + ".");
    A.pending = null;
    V.render(); V.scrollChatToBottom();
    UI.toast("Documento salvato nell'archivio.");
  };
  A.saveAnalyzedDeadline = function () {
    var p = A.pending;
    if (!p) { UI.toast("Nessun file in attesa.", "err"); return; }
    if (!p.det.scadenza) { UI.toast("Non ho riconosciuto una data di scadenza: inseriscila manualmente.", "err"); return; }
    var a = V.attFields(p.att);
    var dl = { id: U.uid(), titolo: "Scadenza " + (p.name || p.att.fileName), categoria: "Documenti", data: p.det.scadenza, importo: null, priorita: "media", promemoria: 15, note: "Creata dall'assistente dal file " + p.att.fileName, completata: false, attId: a.attId, fileName: a.fileName, fileType: a.fileType, size: a.size, dataUrl: a.dataUrl };
    db().deadlines.push(dl);
    VF.save();
    pushMessage("assistant", "Ho creato la scadenza **" + dl.titolo + "** per il **" + U.fmtDate(dl.data) + "**. La trovi nel calendario.");
    A.pending = null;
    V.render(); V.scrollChatToBottom();
    UI.toast("Scadenza creata.");
  };
  A.discardAnalyzed = function () {
    A.pending = null;
    pushMessage("assistant", "Va bene, ho scartato il file. Non è stato salvato nulla.");
    V.render(); V.scrollChatToBottom();
  };

  /* ---------- vista ---------- */
  function fmtText(t) {
    var safe = U.esc(t);
    safe = safe.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    var lines = safe.split("\n");
    var out = [], list = false;
    lines.forEach(function (line) {
      var m = line.match(/^\s*[-•]\s+(.*)$/);
      if (m) {
        if (!list) { out.push('<ul class="chat-list">'); list = true; }
        out.push("<li>" + m[1] + "</li>");
      } else {
        if (list) { out.push("</ul>"); list = false; }
        out.push(line.trim() ? "<p>" + line + "</p>" : "");
      }
    });
    if (list) out.push("</ul>");
    return out.join("");
  }
  function messageHTML(m) {
    var isUser = m.role === "user";
    return '<div class="chat-msg ' + (isUser ? "user" : "bot") + '">' +
      (!isUser ? '<span class="chat-avatar">' + UI.ico("bot") + "</span>" : "") +
      '<div class="chat-bubble"><div class="chat-text">' + fmtText(m.text) + "</div>" +
      (m.actions && m.actions.length ? '<div class="chat-actions">' + m.actions.map(function (a) { return '<button type="button" class="btn btn-ghost btn-sm" onclick="' + a.action + '">' + U.esc(a.label) + "</button>"; }).join("") + "</div>" : "") +
      '<span class="chat-time">' + U.esc(m.time || "") + "</span></div></div>";
  }
  function consentCard() {
    var cfg = ai(), count = authorizedScopes().length;
    var status = cfg.consentConfirmed ? '<span class="pill pill-ok">Autorizzato</span>' : '<span class="pill pill-warn">Da confermare</span>';
    var rows = VF.sections.map(function (s) {
      return '<label class="consent-row"><input type="checkbox" ' + (cfg.consents[s.key] ? "checked" : "") + ' onchange="VF.ai.toggleConsent(\'' + s.key + '\',this.checked)"><span class="consent-ico">' + UI.ico(s.icon) + '</span><span class="consent-main"><strong>' + U.esc(s.label) + "</strong><small>" + U.esc(s.desc) + "</small></span></label>";
    }).join("");
    return '<section class="card ai-consent-card"><div class="card-head"><div><h3>Autorizzazioni</h3><p class="card-sub">' + count + " sezioni attive</p></div>" + status + "</div>" +
      '<p class="small mut">L\'assistente usa solo le sezioni che autorizzi. Puoi revocare l\'accesso in qualsiasi momento.</p>' +
      '<div class="consent-actions"><button class="btn btn-ghost btn-sm" onclick="VF.ai.setAllConsents(true)">Seleziona tutte</button><button class="btn btn-ghost btn-sm" onclick="VF.ai.setAllConsents(false)">Nessuna</button></div>' +
      '<div class="consent-list">' + rows + "</div>" +
      (cfg.consentConfirmed ? '<button class="btn btn-ghost btn-block" onclick="VF.ai.revokeConsent()">' + UI.ico("lock") + " Revoca accesso ai dati</button>" : '<button class="btn btn-primary btn-block" onclick="VF.ai.confirmConsent()">' + UI.ico("unlock") + " Confermo le autorizzazioni</button>") +
      "</section>";
  }
  V.assistente = function () {
    var cfg = ai();
    var hist = cfg.history;
    var providerLabel = cfg.provider === "local" ? "Motore locale" : cfg.provider === "ollama" ? "Ollama · " + (cfg.model || "") : "API esterna · " + (cfg.model || "");
    var msgs = hist.length ? hist.map(messageHTML).join("") : '<div class="chat-welcome"><div class="chat-welcome-ico">' + UI.ico("bot") + '</div><h3>Ciao, sono il tuo assistente VitaFacile</h3><p>Posso leggere le sezioni che autorizzi e aiutarti con scadenze, spese, buste paga, documenti, fisco, casa, salute, famiglia, acquisti e garage. I dati restano sul tuo dispositivo, salvo il provider esterno che scegli tu.</p></div>';
    var typing = VF.aiBusy ? '<div class="chat-msg bot"><span class="chat-avatar">' + UI.ico("bot") + '</span><div class="chat-bubble typing"><span></span><span></span><span></span></div></div>' : "";
    var samples = ["Cosa devo fare nei prossimi 30 giorni?", "Quanto ho speso questo mese?", "Spiegami l'ultima busta paga", "Secondo te è corretta la busta paga?", "Quanto mi costa l'auto?", "Quanto ho speso in salute quest'anno?", "Quali documenti stanno per scadere?", "Riassumi la mia situazione"];
    var banner = !cfg.consentConfirmed ? '<div class="ai-lock-banner">' + UI.ico("lock") + "<div><strong>Accesso ai dati non ancora autorizzato</strong><span>Scegli le sezioni a destra e conferma per ricevere risposte personalizzate. Fino ad allora posso spiegarti come funziono.</span></div></div>" : "";
    var externalBanner = cfg.provider !== "local" ? '<div class="ai-lock-banner" style="border-bottom-color:rgba(251,77,109,.45);background:rgba(251,77,109,.08)">' + UI.ico("external") + '<div><strong>Provider AI esterno: ' + U.esc(cfg.endpoint || cfg.provider) + '</strong><span>A ogni domanda il contesto delle sezioni autorizzate viene inviato fuori dal dispositivo. Usa solo servizi di cui ti fidi.</span></div></div>' : "";
    return '<div class="ai-layout"><section class="card chat-card"><div class="chat-head"><div class="chat-title"><span class="chat-logo">' + UI.ico("bot") + '</span><div><h3>Assistente AI</h3><p class="card-sub">' + U.esc(providerLabel) + (cfg.provider !== "local" ? " · dati inviati all'endpoint" : " · nessun dato inviato") + '</p></div></div><div class="chat-head-actions"><button class="btn btn-ghost btn-sm" onclick="VF.ai.openSettings()">' + UI.ico("settings") + ' Impostazioni</button><button class="btn btn-ghost btn-sm" onclick="VF.views.newChat()">' + UI.ico("plus") + " Nuova chat</button></div></div>" +
      banner + externalBanner + '<div class="chat-scroll" id="chatScroll">' + msgs + typing + "</div>" +
      '<div class="chat-suggest">' + samples.map(function (q) { return '<button type="button" class="chip" onclick="VF.ai.ask(' + U.esc(JSON.stringify(q)) + ')">' + U.esc(q) + "</button>"; }).join("") + "</div>" +
      '<form class="chat-form" onsubmit="return VF.ai.sendFromForm(event)"><input type="file" id="aiFile" accept="application/pdf,image/*,.txt,.csv" hidden onchange="VF.ai.analyzeFile(this)"><button type="button" class="icon-btn chat-attach" title="Allega PDF o immagine" onclick="VF.ai.pickFile()">' + UI.ico("upload") + '</button><input class="input" id="aiInput" placeholder="Scrivi una domanda sui tuoi dati…" autocomplete="off"><button class="btn btn-primary" type="submit" title="Invia">' + UI.ico("send") + " Invia</button></form>" +
      '<p class="ai-disclaimer">' + UI.ico("info") + " Le risposte sono generate sui dati salvati e possono contenere errori. Non sostituiscono medico, commercialista o consulente.</p></section>" +
      '<aside class="ai-side">' + consentCard() +
      '<section class="card"><div class="card-head"><div><h3>Privacy</h3><p class="card-sub">Come funziona</p></div></div><ul class="privacy-list"><li>' + UI.ico("lock") + " I dati restano sul tuo dispositivo; attiva la cifratura dell'archivio da Profilo per proteggerli con AES-256.</li><li>" + UI.ico("shield") + " L'assistente legge solo le sezioni autorizzate.</li><li>" + UI.ico("bot") + " Con il motore locale nessuna richiesta esce dal browser.</li><li>" + UI.ico("external") + " Con un provider esterno invii solo il contesto autorizzato all'endpoint scelto.</li></ul><button class=\"btn btn-ghost btn-block\" onclick=\"VF.ai.openSettings()\">" + UI.ico("settings") + " Configura motore</button></section>" +
      "</aside></div>";
  };

  VF.ai = A;
  VF.aiBusy = false;
})();
