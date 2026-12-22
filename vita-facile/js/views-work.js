/* VitaFacile — viste Lavoro, Fisco, Documenti personali */
(function () {
  "use strict";
  var VF = (window.VF = window.VF || {});
  var U = VF.util, UI = VF.ui, Ch = VF.charts, D = VF.deadlines, C = VF.calc;
  var V = VF.views;
  function db() { return VF.db(); }
  function pMonth(p) { return U.monthLabel(p.anno + "-" + String(p.mese).padStart(2, "0"), true); }
  function numOrNull(v) { return v === "" || v == null || isNaN(parseFloat(v)) ? null : parseFloat(v); }
  function attachFrom(data, existing, fallback) {
    var a = V.attachmentMeta(existing || fallback, data && data.allegato);
    return V.hasAttachment(a) ? a : null;
  }
  function round2(v) { return Math.round(U.num(v) * 100) / 100; }
  function buildPayslipVoci(lordo, contributi, trattenute, straordinarioImporto) {
    return [
      { descrizione: "Paga base e indennità", importo: round2(U.num(lordo) - U.num(straordinarioImporto)), tipo: "competenza" },
      { descrizione: "Straordinari", importo: U.num(straordinarioImporto), tipo: "competenza" },
      { descrizione: "Contributi previdenziali", importo: -U.num(contributi), tipo: "trattenuta" },
      { descrizione: "IRPEF e addizionali", importo: -U.num(trattenute), tipo: "trattenuta" }
    ];
  }
  function payslipPrev(p) {
    var list = db().payslips.slice().sort(function (a, b) { return (b.anno * 12 + b.mese) - (a.anno * 12 + a.mese); });
    var idx = list.findIndex(function (x) { return x.id === p.id; });
    return idx >= 0 ? (list[idx + 1] || null) : null;
  }
  function vociAmount(v) {
    var val = Math.abs(U.num(v && v.importo));
    return (U.num(v && v.importo) < 0 ? "- " : "") + U.eur(val);
  }
  function payslipReport(p, md) {
    function b(s) { return md ? "**" + s + "**" : s; }
    var lordo = U.num(p.lordo), netto = U.num(p.netto), contributi = U.num(p.contributi), trattenute = U.num(p.trattenute);
    var irpef = U.num(p.irpef), tfr = U.num(p.tfr), ratio = lordo > 0 ? netto / lordo * 100 : 0;
    var cRate = lordo > 0 ? contributi / lordo * 100 : 0, tRate = lordo > 0 ? trattenute / lordo * 100 : 0;
    var totDed = contributi + trattenute, dedRate = lordo > 0 ? totDed / lordo * 100 : 0;
    var prev = payslipPrev(p), lines = [];
    lines.push("Busta paga di " + pMonth(p) + (p.azienda ? " — " + String(p.azienda).replace(/\.+$/, "") : "") + ".");
    lines.push("");
    lines.push("Come si arriva al netto:");
    lines.push("- Lordo (totale competenze): " + b(U.eur(lordo)) + ". È il totale di paga base, indennità, straordinari e premi prima delle ritenute.");
    lines.push("- Contributi previdenziali: " + b(U.eur(contributi)) + " (" + U.pct(cRate) + " del lordo). È la quota a carico del lavoratore versata all'INPS/ente previdenziale: non è una tassa, serve per pensione e tutele.");
    lines.push("- Trattenute fiscali e altre: " + b(U.eur(trattenute)) + " (" + U.pct(tRate) + " del lordo). Comprendono l'IRPEF trattenuta dal datore di lavoro" + (irpef > 0 ? " (" + U.eur(irpef) + " di IRPEF)" : "") + " e le eventuali addizionali regionali/comunali o altre ritenute.");
    lines.push("- Netto in busta: " + b(U.eur(netto)) + ", pari al " + b(U.pct(ratio)) + " del lordo. È la cifra che arriva sul conto.");
    var extra = U.num(p.extraNetto);
    var eq = round2(lordo - contributi - trattenute + extra);
    if (lordo > 0 && Math.abs(eq - netto) <= Math.max(1, lordo * 0.02)) {
      lines.push("- Verifica dei conti: " + U.eur(lordo) + " - " + U.eur(contributi) + " - " + U.eur(trattenute) + (extra ? " + " + U.eur(extra) + " di voci extra" : "") + " = " + U.eur(eq) + ", coerente con il netto.");
    } else if (lordo > 0) {
      lines.push("- Verifica dei conti: lordo meno contributi e trattenute" + (extra ? " più " + U.eur(extra) + " di voci extra" : "") + " dà " + U.eur(eq) + ", mentre il netto registrato è " + U.eur(netto) + ": controlla i valori o eventuali voci una tantum.");
    }
    if (extra) {
      lines.push("- Voci extra nel netto: " + (extra > 0 ? "+" : "") + U.eur(extra) + " (bonus non imponibili, arrotondamenti o conguagli già compresi nel netto).");
    }
    lines.push("");
    lines.push("TFR, ferie e permessi:");
    lines.push("- TFR maturato: " + b(U.eur(tfr)) + ". Non è incluso nel netto mensile: è la quota che il datore di lavoro accantona e verrà corrisposta alla fine del rapporto (salvo anticipi).");
    lines.push("- Ferie residue: " + b(U.esc(p.ferie) + " giorni") + " · Permessi residui: " + b(U.esc(p.permessi) + " ore") + ".");
    if (U.num(p.straordinarioOre) || U.num(p.straordinarioImporto)) {
      lines.push("- Straordinari: " + U.esc(p.straordinarioOre) + " ore per " + U.eur(p.straordinarioImporto) + ", già compresi nel lordo.");
    }
    var voci = (p.voci || []).filter(function (v) { return v && v.descrizione && U.num(v.importo) !== 0; });
    if (voci.length) {
      lines.push("");
      lines.push("Voci principali del cedolino:");
      voci.slice(0, 12).forEach(function (v) {
        lines.push("- " + v.descrizione + (v.tipo === "info" ? " (informativa)" : "") + ": " + vociAmount(v));
      });
    }
    if (prev) {
      var dNet = round2(netto - U.num(prev.netto)), dLordo = round2(lordo - U.num(prev.lordo));
      var dContr = round2(contributi - U.num(prev.contributi)), dTratt = round2(trattenute - U.num(prev.trattenute));
      lines.push("");
      lines.push("Confronto con " + pMonth(prev) + ":");
      lines.push("- Netto: " + (dNet >= 0 ? "aumentato di " : "diminuito di ") + b(U.eur(Math.abs(dNet))) + (U.num(prev.netto) ? " (" + (dNet >= 0 ? "+" : "-") + U.pct(Math.abs(dNet / U.num(prev.netto) * 100)) + ")" : "") + ".");
      lines.push("- Lordo: " + (dLordo >= 0 ? "+" : "-") + U.eur(Math.abs(dLordo)) + " · Contributi: " + (dContr >= 0 ? "+" : "-") + U.eur(Math.abs(dContr)) + " · Trattenute: " + (dTratt >= 0 ? "+" : "-") + U.eur(Math.abs(dTratt)) + ".");
      if (Math.abs(dNet) > Math.max(30, U.num(prev.netto) * 0.05)) {
        lines.push("- La variazione del netto è di oltre il 5%: guarda se nel mese ci sono straordinari, conguagli, premi, ferie non godute o trattenute una tantum.");
      }
    }
    var checks = [];
    if (lordo > 0 && contributi === 0) checks.push("I contributi risultano a 0: potrebbero non essere stati letti dal PDF. Controlla il cedolino originale.");
    if (lordo > 0 && trattenute === 0) checks.push("Le trattenute risultano a 0: potrebbero non essere state lette dal PDF. Controlla il cedolino originale.");
    if (lordo > 0 && netto > lordo + 0.01) checks.push("Il netto è superiore al lordo: verifica i dati inseriti.");
    if (lordo > 0 && (ratio < 55 || ratio > 95)) checks.push("Il rapporto netto/lordo è " + U.pct(ratio) + ", fuori dall'intervallo abituale (circa 65-85%): verifica importi e voci.");
    if (lordo > 0 && cRate > 0 && (cRate < 5 || cRate > 16)) checks.push("I contributi sono il " + U.pct(cRate) + " del lordo: di solito la quota a carico del dipendente è intorno al 9,19%, ma può variare per CCNL, fondi o apprendistato.");
    if (lordo > 0 && tRate > 50) checks.push("Le trattenute superano il 50% del lordo: controlla IRPEF, addizionali e conguagli.");
    if (lordo > 0 && Math.abs(eq - netto) > Math.max(2, lordo * 0.02)) checks.push("Lordo, contributi, trattenute e netto non tornano: potrebbero esserci voci arrotondate o dati da correggere.");
    if (lordo > 0 && extra > lordo * 0.25) checks.push("Le voci extra nel netto sono pari al " + U.pct(extra / lordo * 100) + " del lordo: verifica bonus, rimborsi o conguagli nel cedolino.");
    if (checks.length) {
      lines.push("");
      lines.push("Da controllare:");
      checks.forEach(function (c) { lines.push("- " + c); });
    }
    lines.push("");
    lines.push("In sintesi: su " + U.eur(lordo) + " lordi, " + U.eur(totDed) + " (" + U.pct(dedRate) + ") se ne vanno in contributi e trattenute, quindi restano " + U.eur(netto) + ". Il TFR di " + U.eur(tfr) + " è un accantonamento separato. Per un parere ufficiale su calcoli o conguagli fai verificare il cedolino dal consulente del lavoro.");
    return lines;
  }
  V.payslipReport = payslipReport;

  /* ============================ LAVORO ============================ */
  V.lavoro = function () {
    var s = C.workSummary(), p = s.profile, latest = s.latest;
    var kpis = '<div class="grid-kpi grid-5">' + Ch.kpi("RAL", U.eur0(p.ral), U.esc(p.contratto || "")) + Ch.kpi("Netto ultimo mese", latest ? U.eur0(latest.netto) : "—", latest ? pMonth(latest) : "Nessuna busta paga") + Ch.kpi("TFR maturato", latest ? U.eur0(s.tfr) : "—", "Ultima busta paga") + Ch.kpi("Ferie residue", latest ? s.ferie + " gg" : "—", "Permessi " + (latest ? s.permessi + " h" : "—")) + Ch.kpi("Straordinari anno", U.eur0(s.ytdStraordinariImporto), s.ytdStraordinariOre + " ore", "teal") + "</div>";
    var profile = '<section class="card"><div class="card-head"><div><h3>Profilo lavorativo</h3><p class="card-sub">Contratto e inquadramento</p></div><button class="btn btn-ghost btn-sm" onclick="VF.views.openWorkProfileForm()">' + UI.ico("edit") + ' Modifica</button></div><div class="info-grid">' +
      '<div><span>Azienda</span><strong>' + U.esc(p.azienda || "—") + "</strong></div><div><span>Contratto</span><strong>" + U.esc(p.contratto || "—") + "</strong></div><div><span>CCNL</span><strong>" + U.esc(p.ccnl || "—") + "</strong></div><div><span>Livello</span><strong>" + U.esc(p.livello || "—") + "</strong></div><div><span>Data assunzione</span><strong>" + U.fmtDate(p.dataAssunzione) + "</strong></div><div><span>Ore settimanali</span><strong>" + U.esc(p.oreSettimanali || "—") + " h</strong></div>" + (p.dataFineContratto ? "<div><span>Fine contratto</span><strong>" + U.fmtDate(p.dataFineContratto) + "</strong></div>" : "") + (p.note ? '<div class="full"><span>Note</span><strong>' + U.esc(p.note) + "</strong></div>" : "") + "</div></section>";
    var insight = '<section class="card"><div class="card-head"><div><h3>Ultima busta paga</h3><p class="card-sub">' + (latest ? U.esc(pMonth(latest)) : "Nessun cedolino") + '</p></div>' + (latest ? '<button class="btn btn-ghost btn-sm" onclick="VF.views.explainPayslip(\'' + latest.id + '\')">' + UI.ico("bot") + " Spiega AI</button>" : "") + "</div>" +
      (latest ? '<div class="payslip-insight"><div class="netto-big"><span>Netto</span><strong>' + U.eur(latest.netto) + '</strong><small>su ' + U.eur(latest.lordo) + ' lordi</small></div><div class="mini-stats"><div><span>Contributi</span><strong>' + U.eur(latest.contributi) + '</strong></div><div><span>Trattenute</span><strong>' + U.eur(latest.trattenute) + '</strong></div><div><span>Ferie</span><strong>' + U.esc(s.ferie) + ' gg</strong></div><div><span>Permessi</span><strong>' + U.esc(s.permessi) + ' h</strong></div></div></div><div class="netto-bar">' + Ch.progress(latest.lordo > 0 ? latest.netto / latest.lordo * 100 : 0, "p-green") + '<span class="small mut">Netto pari al ' + U.pct(latest.lordo > 0 ? latest.netto / latest.lordo * 100 : 0) + ' del lordo</span></div>' : Ch.emptyState("work", "Nessuna busta paga", "Carica il primo cedolino per vedere l\'analisi.")) + "</section>";
    var actions = '<div class="action-row"><button class="btn btn-primary" onclick="VF.views.openPayslipUpload()">' + UI.ico("upload") + " Carica busta paga PDF</button><button class=\"btn btn-ghost\" onclick=\"VF.views.openSalarySimulator()\">" + UI.ico("chart") + " Simulatore stipendio</button><button class=\"btn btn-ghost\" onclick=\"VF.views.openComparePayslips()\">" + UI.ico("repeat") + " Confronta mensilità</button></div>";
    var ps = s.payslips;
    var chart = ps.length > 1 ? '<section class="card"><div class="card-head"><div><h3>Andamento netto</h3><p class="card-sub">Ultime mensilità</p></div></div><div class="chart-box">' + Ch.barChart(ps.slice(0, 8).reverse().map(function (x) { return { label: U.monthLabel(x.anno + "-" + String(x.mese).padStart(2, "0")), value: x.netto }; })) + "</div></section>" : "";
    var rows = ps.map(function (x) {
      return "<tr><td><strong>" + U.esc(pMonth(x)) + "</strong>" + (x.note ? '<span class="cell-sub">' + U.esc(x.note) + "</span>" : "") + "</td><td>" + U.eur(x.lordo) + "</td><td>" + U.eur(x.contributi) + "</td><td>" + U.eur(x.trattenute) + "</td><td><strong class=\"pos\">" + U.eur(x.netto) + "</strong></td><td>" + U.eur(x.tfr) + "</td><td>" + U.esc(x.ferie) + " gg / " + U.esc(x.permessi) + ' h</td><td class="td-actions"><button class="btn btn-ghost btn-sm" onclick="VF.views.explainPayslip(\'' + x.id + '\')">' + UI.ico("bot") + " Spiega</button>" + (V.hasAttachment(x) ? '<button class="icon-btn btn-xs" onclick="VF.views.openPayslipAttachment(\'' + x.id + '\')" title="Apri PDF">' + UI.ico("eye") + '</button><button class="icon-btn btn-xs" onclick="VF.views.downloadPayslip(\'' + x.id + '\')" title="Scarica PDF">' + UI.ico("download") + '</button><button class="icon-btn btn-xs" onclick="VF.views.reparsePayslip(\'' + x.id + '\')" title="Rileggi il PDF e aggiorna i dati">' + UI.ico("repeat") + "</button>" : "") + '<button class="icon-btn btn-xs" onclick="VF.views.openPayslipForm(\'' + x.id + '\')" title="Modifica">' + UI.ico("edit") + "</button>" + '<button class="icon-btn btn-xs" onclick="VF.views.deletePayslip(\'' + x.id + '\')" title="Elimina">' + UI.ico("trash") + "</button></td></tr>";
    }).join("");
    var table = '<section class="card"><div class="card-head"><div><h3>Archivio buste paga</h3><p class="card-sub">' + ps.length + " cedolini · lordo, netto, TFR, ferie e permessi</p></div></div>" +
      (ps.length ? '<div class="table-wrap"><table><thead><tr><th>Mese</th><th>Lordo</th><th>Contributi</th><th>Trattenute</th><th>Netto</th><th>TFR</th><th>Ferie / permessi</th><th>Azioni</th></tr></thead><tbody>' + rows + "</tbody></table></div>" : Ch.emptyState("work", "Archivio vuoto", "Carica una busta paga PDF: i dati vengono letti e registrati automaticamente, il file resta solo sul tuo dispositivo.", '<button class="btn btn-primary" onclick="VF.views.openPayslipUpload()">' + UI.ico("upload") + " Carica busta paga PDF</button>")) + "</section>";
    return kpis + actions + '<div class="grid-2">' + profile + insight + "</div>" + (chart ? '<div class="grid-2">' + chart + '<section class="card"><div class="card-head"><div><h3>Riepilogo anno</h3><p class="card-sub">' + new Date().getFullYear() + '</p></div></div><div class="info-grid"><div><span>Lordo YTD</span><strong>' + U.eur(s.ytdLordo) + '</strong></div><div><span>Netto YTD</span><strong>' + U.eur(s.ytdNetto) + '</strong></div><div><span>Contributi YTD</span><strong>' + U.eur(s.ytdContributi) + '</strong></div><div><span>Trattenute YTD</span><strong>' + U.eur(s.ytdTrattenute) + "</strong></div></div></section></div>" : "") + table;
  };
  V.openWorkProfileForm = function () {
    var p = db().work;
    var fields = [
      { type: "section", label: "Rapporto di lavoro" },
      { name: "azienda", label: "Azienda", value: p.azienda, full: true },
      { name: "contratto", label: "Tipologia contratto", type: "select", options: ["Tempo indeterminato", "Tempo determinato", "Apprendistato", "Stage / Tirocinio", "Partita IVA", "Altro"], value: p.contratto },
      { name: "ccnl", label: "CCNL", value: p.ccnl, placeholder: "Es. Metalmeccanici Industria" },
      { name: "livello", label: "Livello di inquadramento", value: p.livello },
      { name: "ral", label: "RAL (€)", type: "number", step: "0.01", min: 0, value: p.ral },
      { name: "oreSettimanali", label: "Ore settimanali", type: "number", min: 0, value: p.oreSettimanali },
      { name: "dataAssunzione", label: "Data assunzione", type: "date", value: p.dataAssunzione },
      { name: "dataFineContratto", label: "Fine contratto (se prevista)", type: "date", value: p.dataFineContratto || "" },
      { name: "note", label: "Note", type: "textarea", value: p.note, full: true, rows: 3 }
    ];
    UI.openForm({
      title: "Profilo lavorativo", sub: "Aggiorna contratto, RAL e inquadramento.", fields: fields, submitLabel: "Salva profilo",
      onSubmit: function (data) {
        db().work = Object.assign(db().work, data);
        VF.save(); UI.closeModal(); V.render(); UI.toast("Profilo lavorativo aggiornato.");
      }
    });
  };
  V.openPayslipUpload = function () {
    V._payslipFallback = null;
    var body = '<div class="modal-body"><div class="payslip-upload">' +
      '<div class="payslip-upload-ico">' + UI.ico("upload") + "</div>" +
      '<h3>Carica il PDF della busta paga</h3>' +
      '<p class="small mut">VitaFacile legge il cedolino direttamente sul tuo dispositivo e registra subito mese, lordo, netto, contributi, trattenute, TFR, ferie e permessi. Il PDF resta allegato alla busta paga.</p>' +
      '<input class="input input-file" id="payslipAutoFile" type="file" accept="application/pdf,.pdf" onchange="VF.views.onPayslipFile(this)" aria-label="Seleziona busta paga PDF">' +
      '<div id="payslipAutoStatus" class="detect-box">' + UI.ico("spark") + " Seleziona il PDF: salvo la busta paga appena riconosco i dati. Potrai correggere tutto dall'archivio.</div>" +
      "</div>" +
      '<p class="upload-note">' + UI.ico("info") + " Elaborazione locale nel browser. Per PDF scansionati senza testo o layout particolari puoi completare i campi manualmente.</p></div>" +
      '<div class="modal-foot"><button type="button" class="btn btn-ghost" onclick="VF.closeModal();VF.views.openPayslipForm()">' + UI.ico("edit") + ' Inserimento manuale</button><button type="button" class="btn btn-ghost" onclick="VF.closeModal()">Chiudi</button></div>';
    UI.openModal("Carica busta paga", "Dal PDF ai dati in un passaggio solo.", body, "", { wide: true, noFocus: true });
  };
  V.onPayslipFile = function (input) {
    var file = input && input.files && input.files[0];
    var status = document.getElementById("payslipAutoStatus");
    if (!file) return;
    if (status) status.innerHTML = UI.ico("clock") + " Analisi del PDF e riconoscimento dei dati in corso…";
    VF.files.analyzePayslip(file).then(function (res) {
      if (!res.ok) {
        V._payslipFallback = { att: res.att, parsed: res.parsed };
        if (status) {
          status.innerHTML = UI.ico("alert") + " " + U.esc(res.message) + " Il PDF è pronto per essere allegato: completa i dati manualmente." +
            '<div class="mt8"><button type="button" class="btn btn-primary btn-sm" onclick="VF.views.openPayslipForm()">' + UI.ico("edit") + " Compila manualmente</button></div>";
        }
        input.value = "";
        return;
      }
      var ps = res.parsed, att = V.attFields(res.att);
      var rec = {
        id: U.uid(), anno: ps.anno, mese: ps.mese, lordo: U.num(ps.lordo), netto: U.num(ps.netto),
        contributi: U.num(ps.contributi), trattenute: U.num(ps.trattenute), irpef: U.num(ps.irpef), tfr: U.num(ps.tfr), extraNetto: U.num(ps.extraNetto),
        ferie: U.num(ps.ferie), permessi: U.num(ps.permessi), straordinarioOre: U.num(ps.straordinarioOre), straordinarioImporto: U.num(ps.straordinarioImporto),
        azienda: ps.azienda || "", note: ps.note || "", attId: att.attId, fileName: att.fileName, fileType: att.fileType, size: att.size, dataUrl: att.dataUrl,
        voci: ps.voci && ps.voci.length ? ps.voci : buildPayslipVoci(ps.lordo, ps.contributi, ps.trattenute, ps.straordinarioImporto),
        origine: "pdf-auto", createdAt: new Date().toISOString()
      };
      db().payslips.push(rec);
      if (ps.azienda && !db().work.azienda) db().work.azienda = ps.azienda;
      VF.save();
      V.render();
      var monthTxt = pMonth(rec);
      var warnTxt = ps.warnings && ps.warnings.length ? '<div class="small mut mt8">' + U.esc(ps.warnings.join(" ")) + "</div>" : "";
      if (status) {
        status.innerHTML = UI.ico("check") + " <strong>Busta paga salvata automaticamente</strong> — " + U.esc(monthTxt) + ": netto " + U.eur(rec.netto) + " su lordo " + U.eur(rec.lordo) + ", contributi " + U.eur(rec.contributi) + ", trattenute " + U.eur(rec.trattenute) + (rec.tfr ? ", TFR " + U.eur(rec.tfr) : "") + "." + warnTxt +
          '<div class="mt8" style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn btn-ghost btn-sm" onclick="VF.closeModal()">' + UI.ico("check") + ' Fatto</button><button type="button" class="btn btn-ghost btn-sm" onclick="VF.views.openPayslipForm(\'' + rec.id + '\')">' + UI.ico("edit") + " Correggi i dati</button></div>";
      }
      UI.toast(ps.warnings && ps.warnings.length ? "Busta paga " + monthTxt + " salvata: controlla i dati segnalati." : "Busta paga " + monthTxt + " salvata automaticamente: netto " + U.eur(rec.netto) + ".");
      input.value = "";
    }).catch(function (err) {
      if (status) status.innerHTML = UI.ico("alert") + " " + U.esc(err && err.message ? err.message : "Impossibile analizzare il PDF.");
      input.value = "";
    });
  };
  V.openPayslipForm = function (id, prefill) {
    var existing = id ? V.findRecord(db().payslips, id) : null;
    var pending = !id ? (V._payslipFallback || null) : null;
    if (pending) V._payslipFallback = null;
    var defaults = { anno: new Date().getFullYear(), mese: new Date().getMonth() + 1, lordo: "", netto: "", contributi: "", trattenute: "", irpef: "", tfr: "", ferie: "", permessi: "", straordinarioOre: "", straordinarioImporto: "", note: "", attId: "", fileName: "", fileType: "", size: 0, dataUrl: "" };
    var fromPending = pending && pending.parsed ? {
      anno: pending.parsed.anno, mese: pending.parsed.mese,
      lordo: pending.parsed.lordo == null ? "" : pending.parsed.lordo, netto: pending.parsed.netto == null ? "" : pending.parsed.netto,
      contributi: pending.parsed.contributi != null ? pending.parsed.contributi : "",
      trattenute: pending.parsed.trattenute != null ? pending.parsed.trattenute : "",
      irpef: pending.parsed.irpef != null ? pending.parsed.irpef : "",
      tfr: pending.parsed.tfr != null ? pending.parsed.tfr : "",
      ferie: pending.parsed.ferie != null ? pending.parsed.ferie : "",
      permessi: pending.parsed.permessi != null ? pending.parsed.permessi : "",
      straordinarioOre: pending.parsed.straordinarioOre != null ? pending.parsed.straordinarioOre : "",
      straordinarioImporto: pending.parsed.straordinarioImporto != null ? pending.parsed.straordinarioImporto : "",
      note: pending.parsed.note || ""
    } : {};
    var p = existing || Object.assign({}, defaults, prefill || {}, fromPending, pending && pending.att ? V.attFields(pending.att) : {});
    var fields = [
      { type: "section", label: "Periodo" },
      { name: "mese", label: "Mese", type: "select", options: Array.from({ length: 12 }, function (_, i) { return { value: i + 1, label: new Date(2024, i, 1).toLocaleDateString("it-IT", { month: "long" }) }; }).concat([{ value: 13, label: "13a mensilità / tredicesima" }]), value: p.mese },
      { name: "anno", label: "Anno", type: "number", min: 2000, max: 2100, value: p.anno, required: true },
      { type: "section", label: "Importi (€)" },
      { name: "lordo", label: "Lordo *", type: "number", step: "0.01", min: 0, value: p.lordo, required: true },
      { name: "netto", label: "Netto *", type: "number", step: "0.01", min: 0, value: p.netto, required: true },
      { name: "contributi", label: "Contributi", type: "number", step: "0.01", min: 0, value: p.contributi },
      { name: "trattenute", label: "Trattenute (IRPEF e altro)", type: "number", step: "0.01", min: 0, value: p.trattenute },
      { name: "irpef", label: "IRPEF", type: "number", step: "0.01", min: 0, value: p.irpef },
      { name: "tfr", label: "TFR maturato", type: "number", step: "0.01", min: 0, value: p.tfr },
      { type: "section", label: "Ferie, permessi e straordinari" },
      { name: "ferie", label: "Ferie residue (giorni)", type: "number", step: "0.5", min: 0, value: p.ferie },
      { name: "permessi", label: "Permessi residui (ore)", type: "number", step: "0.5", min: 0, value: p.permessi },
      { name: "straordinarioOre", label: "Straordinari (ore)", type: "number", step: "0.5", min: 0, value: p.straordinarioOre },
      { name: "straordinarioImporto", label: "Importo straordinari (€)", type: "number", step: "0.01", min: 0, value: p.straordinarioImporto },
      { type: "section", label: "Allegato e note" },
      { name: "allegato", label: "Busta paga PDF o immagine", type: "file", accept: "application/pdf,image/*", full: true, currentName: p.fileName || "", hint: "Max 2,5 MB · conservata solo nel browser" },
      { name: "note", label: "Note", type: "textarea", value: p.note || "", full: true, rows: 2 }
    ];
    UI.openForm({
      title: id ? "Modifica busta paga" : "Nuova busta paga", sub: id ? "Correggi i dati estratti dal PDF o aggiorna l'allegato." : "Puoi inserire i dati manualmente e allegare il PDF.", fields: fields, wide: true, submitLabel: id ? "Salva modifiche" : "Aggiungi busta paga",
      onSubmit: function (data) {
        var att = attachFrom(data, existing, pending && pending.att);
        var keepVoci = existing && existing.voci && existing.voci.length &&
          U.num(existing.lordo) === U.num(data.lordo) && U.num(existing.contributi) === U.num(data.contributi) &&
          U.num(existing.trattenute) === U.num(data.trattenute) && U.num(existing.straordinarioImporto) === U.num(data.straordinarioImporto);
        var rec = {
          id: id || U.uid(), anno: data.anno, mese: data.mese, lordo: U.num(data.lordo), netto: U.num(data.netto),
          contributi: U.num(data.contributi), trattenute: U.num(data.trattenute), irpef: U.num(data.irpef), tfr: U.num(data.tfr),
          extraNetto: keepVoci && existing ? U.num(existing.extraNetto) : 0,
          ferie: U.num(data.ferie), permessi: U.num(data.permessi), straordinarioOre: U.num(data.straordinarioOre), straordinarioImporto: U.num(data.straordinarioImporto),
          azienda: existing && existing.azienda ? existing.azienda : "", note: data.note || "", attId: att ? att.attId : "", fileName: att ? att.fileName : "", fileType: att ? att.fileType : "", size: att ? att.size : 0, dataUrl: att ? att.dataUrl : "",
          voci: keepVoci ? existing.voci : buildPayslipVoci(data.lordo, data.contributi, data.trattenute, data.straordinarioImporto),
          origine: existing && existing.origine ? existing.origine : "", createdAt: existing && existing.createdAt ? existing.createdAt : new Date().toISOString()
        };
        if (id) { var i = db().payslips.findIndex(function (x) { return x.id === id; }); if (i >= 0) db().payslips[i] = rec; else db().payslips.push(rec); }
        else db().payslips.push(rec);
        VF.save(); UI.closeModal(); V.render(); UI.toast(id ? "Busta paga aggiornata." : "Busta paga aggiunta.");
      }
    });
  };
  V.deletePayslip = function (id) { V.deleteRecord(function () { return db().payslips; }, id, "questa busta paga"); };
  V.downloadPayslip = function (id) { var p = V.findRecord(db().payslips, id); if (p) VF.files.downloadAttachment({ attId: p.attId || "", dataUrl: p.dataUrl || "", fileName: p.fileName || "", fileType: p.fileType || "", size: p.size || 0 }); };
  V.openPayslipAttachment = function (id) { var p = V.findRecord(db().payslips, id); if (p) V.openAttachment({ attId: p.attId || "", dataUrl: p.dataUrl || "", fileName: p.fileName || "", fileType: p.fileType || "", size: p.size || 0 }); };
  V.explainPayslip = function (id) {
    var p = V.findRecord(db().payslips, id) || C.workSummary().latest;
    if (!p) { UI.toast("Nessuna busta paga disponibile.", "err"); return; }
    var text = payslipReport(p, false).join("\n");
    V.explainModal("Spiegazione busta paga", text, "Spiegami la busta paga di " + pMonth(p));
  };
  V.reparsePayslip = function (id) {
    var p = V.findRecord(db().payslips, id);
    if (!p) return;
    if (!V.hasAttachment(p)) { UI.toast("Nessun PDF allegato a questa busta paga.", "err"); return; }
    UI.toast("Rileggo il PDF e aggiorno i dati…");
    VF.files.resolveAttachment({ attId: p.attId || "", dataUrl: p.dataUrl || "", fileName: p.fileName || "", fileType: p.fileType || "", size: p.size || 0 }).then(function (att) {
      if (!att || !att.dataUrl) throw new Error("Allegato non trovato nell'archivio locale.");
      var parts = String(att.dataUrl).split(","), bin = atob(parts[1] || ""), arr = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      var file = new File([arr], att.fileName || p.fileName || "busta-paga.pdf", { type: att.fileType || "application/pdf" });
      return VF.files.analyzePayslip(file);
    }).then(function (res) {
      if (!res || !res.ok) { UI.toast(res && res.message ? res.message : "Non sono riuscito a leggere il PDF.", "err"); return; }
      var ps = res.parsed;
      p.anno = ps.anno; p.mese = ps.mese;
      p.lordo = U.num(ps.lordo); p.netto = U.num(ps.netto); p.contributi = U.num(ps.contributi); p.trattenute = U.num(ps.trattenute);
      p.irpef = U.num(ps.irpef); p.tfr = U.num(ps.tfr); p.extraNetto = U.num(ps.extraNetto); p.ferie = U.num(ps.ferie); p.permessi = U.num(ps.permessi);
      p.straordinarioOre = U.num(ps.straordinarioOre); p.straordinarioImporto = U.num(ps.straordinarioImporto);
      p.azienda = ps.azienda || p.azienda || ""; p.note = ps.note || p.note || "";
      p.voci = ps.voci && ps.voci.length ? ps.voci : buildPayslipVoci(ps.lordo, ps.contributi, ps.trattenute, ps.straordinarioImporto);
      p.origine = "pdf-auto"; p.updatedAt = new Date().toISOString();
      if (ps.azienda && !db().work.azienda) db().work.azienda = ps.azienda;
      VF.save(); V.render();
      UI.toast("Busta paga riletta: " + pMonth(p) + ", netto " + U.eur(p.netto) + (ps.warnings && ps.warnings.length ? " · controlla i dati segnalati." : "."));
    }).catch(function (err) {
      UI.toast(err && err.message ? err.message : "Impossibile rileggere il PDF.", "err");
    });
  };
  V.openSalarySimulator = function () {
    var body = '<div class="modal-body"><div class="form-grid"><div class="field"><label for="simRal">RAL (€)</label><input class="input" id="simRal" type="number" step="100" min="0" value="' + U.esc(db().work.ral || 30000) + '" oninput="VF.views.simulateSalary()"></div><div class="field"><label for="simMens">Mensilità</label><select class="input" id="simMens" onchange="VF.views.simulateSalary()"><option value="13" selected>13 mensilità</option><option value="14">14 mensilità</option><option value="12">12 mensilità</option></select></div></div><div id="simResult" class="sim-result"></div><p class="ai-disclaimer">' + UI.ico("info") + " Stima semplificata basata su contributi INPS 9,19%, IRPEF a scaglioni e detrazioni standard. Non sostituisce il calcolo del consulente del lavoro.</p></div><div class=\"modal-foot\"><button class=\"btn btn-ghost\" onclick=\"VF.closeModal()\">Chiudi</button><button class=\"btn btn-primary\" onclick=\"VF.views.simulateSalary()\">Calcola</button></div>";
    UI.openModal("Simulatore stipendio netto", "Inserisci la RAL per una stima del netto mensile.", body, "", { wide: true, noFocus: true });
    setTimeout(V.simulateSalary, 50);
  };
  V.simulateSalary = function () {
    var ralEl = document.getElementById("simRal"), mEl = document.getElementById("simMens"), out = document.getElementById("simResult");
    if (!ralEl || !out) return;
    var r = C.netSalarySim(ralEl.value, mEl ? mEl.value : 13);
    out.innerHTML = '<div class="sim-grid">' + Ch.kpi("RAL", U.eur0(r.ral), "Lordo annuo") + Ch.kpi("Contributi", U.eur0(r.contributi), "9,19% stimato") + Ch.kpi("IRPEF netta", U.eur0(r.irpefNetta), "Dopo detrazione") + Ch.kpi("Netto annuo", U.eur0(r.nettoAnnuo), "Stima") + Ch.kpi("Netto mensile", U.eur0(r.nettoMensile), r.mensilita + " mensilità", "teal") + Ch.kpi("Pressione fiscale", U.pct(r.pressione), "Contributi + imposte") + "</div>";
  };
  V.openComparePayslips = function () {
    var ps = C.workSummary().payslips;
    if (ps.length < 2) { UI.toast("Servono almeno due buste paga per il confronto.", "err"); return; }
    var opts = ps.map(function (p) { return '<option value="' + p.id + '">' + U.esc(pMonth(p)) + " · netto " + U.eur0(p.netto) + "</option>"; }).join("");
    var body = '<div class="modal-body"><div class="form-grid"><div class="field"><label>Prima mensilità</label><select class="input" id="cmpA">' + opts.replace('value="' + ps[1].id + '"', 'value="' + ps[1].id + '" selected') + '</select></div><div class="field"><label>Seconda mensilità</label><select class="input" id="cmpB">' + opts.replace('value="' + ps[0].id + '"', 'value="' + ps[0].id + '" selected') + '</select></div></div><div id="cmpResult" class="cmp-result"></div></div><div class="modal-foot"><button class="btn btn-ghost" onclick="VF.closeModal()">Chiudi</button><button class="btn btn-primary" onclick="VF.views.runCompare()">Confronta</button></div>';
    UI.openModal("Confronta mensilità", "Metti a confronto lordo, netto e trattenute.", body, "", { wide: true, noFocus: true });
    setTimeout(V.runCompare, 50);
  };
  V.runCompare = function () {
    var a = V.findRecord(db().payslips, (document.getElementById("cmpA") || {}).value);
    var b = V.findRecord(db().payslips, (document.getElementById("cmpB") || {}).value);
    var out = document.getElementById("cmpResult");
    if (!a || !b || !out) return;
    function row(label, fa) {
      var va = U.num(a[fa]), vb = U.num(b[fa]), diff = vb - va;
      return "<tr><td>" + label + "</td><td>" + U.eur(va) + "</td><td>" + U.eur(vb) + '</td><td class="' + (diff > 0 ? "pos" : diff < 0 ? "neg" : "") + '">' + (diff > 0 ? "+" : "") + U.eur(diff) + "</td></tr>";
    }
    out.innerHTML = '<div class="table-wrap"><table><thead><tr><th>Voce</th><th>' + U.esc(pMonth(a)) + "</th><th>" + U.esc(pMonth(b)) + "</th><th>Differenza</th></tr></thead><tbody>" +
      row("Lordo", "lordo") + row("Contributi", "contributi") + row("Trattenute", "trattenute") + row("Netto", "netto") + row("TFR maturato", "tfr") + "</tbody></table></div>" +
      '<p class="small mut">Differenza netto: <strong class="' + (b.netto - a.netto >= 0 ? "pos" : "neg") + '">' + (b.netto - a.netto >= 0 ? "+" : "") + U.eur(b.netto - a.netto) + "</strong>. Le variazioni possono dipendere da straordinari, conguagli, ferie o trattenute una tantum.</p>";
  };

  /* ============================ FISCO ============================ */
  V.fisco = function () {
    var years = C.taxYears(), cur = new Date().getFullYear();
    if (V.state.fiscoAnno == null || years.indexOf(Number(V.state.fiscoAnno)) < 0) V.state.fiscoAnno = years.indexOf(cur - 1) >= 0 ? cur - 1 : years[0];
    var year = Number(V.state.fiscoAnno), s = C.taxSummary(year);
    var tabs = years.map(function (y) { return '<button class="tab' + (Number(y) === year ? " active" : "") + '" onclick="VF.views.setFiscoYear(' + y + ')">' + y + "</button>"; }).join("");
    var kpis = '<div class="grid-kpi grid-4">' + Ch.kpi("Reddito dichiarato", U.eur0(s.reddito), "730 / Certificazione Unica") + Ch.kpi("Imposte versate", U.eur0(s.imposteVersate), "Modelli F24") + Ch.kpi("Rimborsi", U.eur0(s.rimborsi), s.debiti ? "Debiti: " + U.eur0(s.debiti) : "Nessun debito registrato") + Ch.kpi("Spese detraibili", U.eur0(s.speseDetraibili), "Detraibili e deducibili", "teal") + "</div>";
    var rows = s.docs.map(function (x) {
      return "<tr><td><span class=\"tag\">" + U.esc(x.tipo) + "</span></td><td><strong>" + U.esc(x.titolo) + "</strong>" + (x.note ? '<span class="cell-sub">' + U.esc(x.note) + "</span>" : "") + "</td><td>" + U.fmtDate(x.data) + "</td><td>" + (x.reddito ? U.eur(x.reddito) : x.imposte ? U.eur(x.imposte) : x.speseDetraibili ? U.eur(x.speseDetraibili) : "—") + "</td><td>" + (x.scadenza ? U.fmtDate(x.scadenza) + " " + Ch.pill(Ch.fmtDays(U.daysUntil(x.scadenza)), Ch.dayClass(U.daysUntil(x.scadenza))) : "—") + "</td><td class=\"td-actions\"><button class=\"btn btn-ghost btn-sm\" onclick=\"VF.views.explainTaxDoc('" + x.id + "')\">" + UI.ico("bot") + " Spiega</button>" + (V.hasAttachment(x) ? '<button class="icon-btn btn-xs" onclick="VF.views.openTaxAttachment(\'' + x.id + '\')" title="Apri">' + UI.ico("eye") + '</button><button class="icon-btn btn-xs" onclick="VF.views.downloadTaxDoc(\'' + x.id + '\')" title="Scarica">' + UI.ico("download") + "</button>" : "") + '<button class="icon-btn btn-xs" onclick="VF.views.openTaxDocForm(\'' + x.id + '\')" title="Modifica">' + UI.ico("edit") + "</button><button class=\"icon-btn btn-xs\" onclick=\"VF.views.deleteTaxDoc('" + x.id + "')\" title=\"Elimina\">" + UI.ico("trash") + "</button></td></tr>";
    }).join("");
    var linkedSummary = (s.speseSanitarie || s.redditoLavoro) ? '<div class="section-label">Collegati automaticamente da Salute e Lavoro</div><div class="info-grid"><div><span>Spese sanitarie (Salute)</span><strong>' + U.eur(s.speseSanitarie) + '</strong></div><div><span>Detrazione sanitaria stimata</span><strong>' + U.eur(s.detrazioneSanitaria) + '</strong></div><div><span>Reddito lordo da buste paga</span><strong>' + U.eur(s.redditoLavoro) + '</strong></div><div><span>Buste paga collegate</span><strong>' + s.payslipsCount + '</strong></div></div><p class="small mut">Se le spese sanitarie sono già comprese nel documento fiscale, non sommarle due volte. I dati arrivano in sola lettura da Salute e Lavoro.</p>' : '<p class="small mut">Nessuna spesa sanitaria o busta paga collegata per quest\'anno.</p>';
    var summary = '<section class="card"><div class="card-head"><div><h3>Riepilogo fiscale ' + year + '</h3><p class="card-sub">Calcolato sui documenti dell\'anno</p></div></div><div class="info-grid"><div><span>Documenti archiviati</span><strong>' + s.docs.length + '</strong></div><div><span>Modelli 730</span><strong>' + s.docs.filter(function (x) { return /730/.test(x.tipo); }).length + '</strong></div><div><span>Certificazioni Uniche</span><strong>' + s.docs.filter(function (x) { return /certificazione/i.test(x.tipo); }).length + '</strong></div><div><span>Modelli F24</span><strong>' + s.docs.filter(function (x) { return /f24/i.test(x.tipo); }).length + '</strong></div><div><span>Imposte dichiarate</span><strong>' + U.eur(s.imposteDichiarate) + '</strong></div><div><span>Saldo rimborsi/debiti</span><strong>' + U.eur(s.rimborsi - s.debiti) + '</strong></div></div>' + linkedSummary + '<p class="small mut mt14">' + UI.ico("info") + " Il riepilogo è indicativo: verifica sempre i documenti originali e il parere del commercialista.</p></section>";
    var table = '<section class="card"><div class="card-head"><div><h3>Archivio fiscale ' + year + '</h3><p class="card-sub">' + s.docs.length + " documenti</p></div><button class=\"btn btn-ghost btn-sm\" onclick=\"VF.views.openTaxUpload()\">" + UI.ico("upload") + " Carica documento</button></div>" +
      (s.docs.length ? '<div class="table-wrap"><table><thead><tr><th>Tipo</th><th>Documento</th><th>Data</th><th>Importo / reddito</th><th>Scadenza</th><th>Azioni</th></tr></thead><tbody>' + rows + "</tbody></table></div>" : Ch.emptyState("tax", "Nessun documento fiscale", "Carica 730, CU, F24 o spese detraibili: compilo i campi e salvo subito il documento.", '<button class="btn btn-primary" onclick="VF.views.openTaxUpload()">' + UI.ico("upload") + " Carica documento fiscale</button>")) + "</section>";
    return '<div class="tabs-row">' + tabs + '<button class="btn btn-primary btn-sm" onclick="VF.views.openTaxUpload()">' + UI.ico("upload") + " Carica documento</button></div>" + kpis + '<div class="grid-2">' + summary + '<section class="card"><div class="card-head"><div><h3>Scadenze fiscali</h3><p class="card-sub">Promemoria collegati</p></div></div>' + (D.upcoming(5, { scopes: ["fisco"] }).length ? D.upcoming(5, { scopes: ["fisco"] }).map(function (i) { return V.deadlineRow(i); }).join("") : '<p class="small mut">Nessuna scadenza fiscale imminente.</p>') + "</section></div>" + table;
  };
  V.setFiscoYear = function (y) { V.state.fiscoAnno = Number(y); V.render(); };
  V.openTaxUpload = function () {
    UI.openUpload({
      kind: "tax",
      title: "Carica documento fiscale",
      sub: "730, CU, F24 o spese detraibili: leggo il file, compilo i campi e salvo subito.",
      heading: "Carica il documento fiscale",
      icon: "tax",
      idle: "Seleziona il file: riconosco tipo, anno d'imposta, reddito, imposte e scadenze e salvo subito il documento.",
      manualFn: function () { V.openTaxDocForm(); },
      editFn: function (id) { V.openTaxDocForm(id); },
      save: function (ps, res) {
        var a = V.attFields(res.att);
        var rec = {
          id: U.uid(), anno: ps.anno, tipo: ps.tipo, titolo: ps.titolo, data: ps.data, scadenza: ps.scadenza || "",
          reddito: ps.reddito == null ? null : ps.reddito, imposte: ps.imposte == null ? null : ps.imposte,
          rimborso: ps.rimborso == null ? null : ps.rimborso, speseDetraibili: ps.speseDetraibili == null ? null : ps.speseDetraibili,
          note: ps.note || "", attId: a.attId, fileName: a.fileName, fileType: a.fileType, size: a.size, dataUrl: a.dataUrl,
          origine: "file-auto", createdAt: new Date().toISOString()
        };
        db().taxDocs.push(rec);
        V.state.fiscoAnno = rec.anno;
        VF.save(); V.render();
        UI.toast("Documento fiscale \"" + rec.titolo + "\" salvato automaticamente.");
        var parts = [rec.titolo, rec.tipo, "anno " + rec.anno];
        if (rec.reddito != null) parts.push("reddito " + U.eur(rec.reddito));
        if (rec.imposte != null) parts.push("imposte " + U.eur(rec.imposte));
        if (rec.rimborso != null) parts.push((rec.rimborso >= 0 ? "rimborso " : "debito ") + U.eur(Math.abs(rec.rimborso)));
        if (rec.speseDetraibili != null) parts.push("spese " + U.eur(rec.speseDetraibili));
        if (rec.scadenza) parts.push("scadenza " + U.fmtDate(rec.scadenza));
        return { rec: rec, headline: "Documento fiscale salvato automaticamente", summary: parts.join(" · ") };
      }
    });
  };
  V.openTaxDocForm = function (id) {
    var existing = id ? V.findRecord(db().taxDocs, id) : null;
    var pending = !id ? UI.takeUploadFallback("tax") : null;
    var fromPending = pending && pending.parsed ? {
      anno: pending.parsed.anno, tipo: pending.parsed.tipo, titolo: pending.parsed.titolo || "",
      data: pending.parsed.data || "", scadenza: pending.parsed.scadenza || "",
      reddito: pending.parsed.reddito == null ? "" : pending.parsed.reddito,
      imposte: pending.parsed.imposte == null ? "" : pending.parsed.imposte,
      rimborso: pending.parsed.rimborso == null ? "" : pending.parsed.rimborso,
      speseDetraibili: pending.parsed.speseDetraibili == null ? "" : pending.parsed.speseDetraibili,
      note: pending.parsed.note || ""
    } : {};
    var x = existing || Object.assign({ anno: V.state.fiscoAnno || new Date().getFullYear() - 1, tipo: "Modello 730", titolo: "", data: U.todayISO(), scadenza: "", reddito: "", imposte: "", rimborso: "", speseDetraibili: "", note: "", attId: "", fileName: "", fileType: "", size: 0, dataUrl: "" }, fromPending);
    if (pending && pending.att) x = Object.assign({}, x, V.attFields(pending.att));
    var fields = [
      { type: "section", label: "Documento fiscale" },
      { name: "anno", label: "Anno d'imposta *", type: "number", min: 2000, max: 2100, value: x.anno, required: true },
      { name: "tipo", label: "Tipo", type: "select", options: ["Modello 730", "Certificazione Unica (CU)", "Modello F24", "Spese detraibili/deducibili", "Ricevuta", "Altro"], value: x.tipo },
      { name: "titolo", label: "Titolo *", value: x.titolo, required: true, full: true, placeholder: "Es. Modello 730/2025" },
      { name: "data", label: "Data documento", type: "date", value: x.data },
      { name: "scadenza", label: "Scadenza (se prevista)", type: "date", value: x.scadenza },
      { type: "section", label: "Importi (€)" },
      { name: "reddito", label: "Reddito dichiarato", type: "number", step: "0.01", value: x.reddito },
      { name: "imposte", label: "Imposte versate/dichiarate", type: "number", step: "0.01", value: x.imposte },
      { name: "rimborso", label: "Rimborso (negativo = debito)", type: "number", step: "0.01", value: x.rimborso },
      { name: "speseDetraibili", label: "Spese detraibili / deducibili", type: "number", step: "0.01", min: 0, value: x.speseDetraibili },
      { type: "section", label: "Note e allegato" },
      { name: "note", label: "Note", type: "textarea", value: x.note || "", full: true, rows: 2 },
      { name: "allegato", label: "File PDF o immagine", type: "file", accept: "application/pdf,image/*", full: true, currentName: x.fileName || "", hint: "Max 2,5 MB · se carichi un file compilo i campi automaticamente", onchange: "VF.ui.autoFillForm(this,'tax')" }
    ];
    UI.openForm({
      title: id ? "Modifica documento fiscale" : "Nuovo documento fiscale", sub: "Archivia il documento e i dati principali dell'anno.", fields: fields, wide: true, submitLabel: id ? "Salva modifiche" : "Aggiungi documento",
      topHTML: '<div id="vfFormDetect" class="detect-box">' + UI.ico("spark") + " Carica un file (PDF, foto o testo): compilo i campi fiscali automaticamente. Puoi sempre correggerli prima di salvare.</div>",
      onSubmit: function (data) {
        var att = attachFrom(data, existing, pending && pending.att);
        var rec = { id: id || U.uid(), anno: data.anno, tipo: data.tipo, titolo: data.titolo, data: data.data, scadenza: data.scadenza || "", reddito: numOrNull(data.reddito), imposte: numOrNull(data.imposte), rimborso: numOrNull(data.rimborso), speseDetraibili: numOrNull(data.speseDetraibili), note: data.note || "", attId: att ? att.attId : "", fileName: att ? att.fileName : "", fileType: att ? att.fileType : "", size: att ? att.size : 0, dataUrl: att ? att.dataUrl : "", origine: existing && existing.origine ? existing.origine : (att ? "file-auto" : ""), createdAt: existing && existing.createdAt ? existing.createdAt : new Date().toISOString() };
        if (id) { var i = db().taxDocs.findIndex(function (y) { return y.id === id; }); if (i >= 0) db().taxDocs[i] = rec; else db().taxDocs.push(rec); } else db().taxDocs.push(rec);
        V.state.fiscoAnno = data.anno;
        VF.save(); UI.closeModal(); V.render(); UI.toast(id ? "Documento fiscale aggiornato." : "Documento fiscale aggiunto.");
      }
    });
  };
  V.deleteTaxDoc = function (id) { V.deleteRecord(function () { return db().taxDocs; }, id, "questo documento fiscale"); };
  V.downloadTaxDoc = function (id) { var x = V.findRecord(db().taxDocs, id); if (x) VF.files.downloadAttachment({ attId: x.attId || "", dataUrl: x.dataUrl || "", fileName: x.fileName || "", fileType: x.fileType || "", size: x.size || 0 }); };
  V.openTaxAttachment = function (id) { var x = V.findRecord(db().taxDocs, id); if (x) V.openAttachment({ attId: x.attId || "", dataUrl: x.dataUrl || "", fileName: x.fileName || "", fileType: x.fileType || "", size: x.size || 0 }); };
  V.explainTaxDoc = function (id) {
    var x = V.findRecord(db().taxDocs, id);
    if (!x) return;
    var text = x.titolo + " — anno d'imposta " + x.anno + ". Tipo: " + x.tipo + ".\n";
    if (x.reddito) text += "Reddito dichiarato: " + U.eur(x.reddito) + ".\n";
    if (x.imposte) text += "Imposte: " + U.eur(x.imposte) + ".\n";
    if (x.rimborso != null) text += (x.rimborso >= 0 ? "Rimborso a tuo favore: " : "Debito fiscale: ") + U.eur(Math.abs(x.rimborso)) + ".\n";
    if (x.speseDetraibili) text += "Spese detraibili/deducibili: " + U.eur(x.speseDetraibili) + ". Una detrazione del 19% sulle spese sanitarie, al netto della franchigia, potrebbe valere circa " + U.eur(Math.max(0, x.speseDetraibili - 129.11) * 0.19) + " (stima).\n";
    if (x.scadenza) text += "Scadenza collegata: " + U.fmtDate(x.scadenza) + " (" + Ch.fmtDays(U.daysUntil(x.scadenza)) + ").\n";
    text += "A cosa serve: " + (/730/i.test(x.tipo) ? "il Modello 730 è la dichiarazione dei redditi semplificata; riepiloga redditi, imposte e rimborsi." : /certificazione/i.test(x.tipo) ? "la Certificazione Unica riassume i redditi corrisposti dal datore di lavoro o dagli enti previdenziali." : /f24/i.test(x.tipo) ? "il Modello F24 documenta il pagamento di imposte, contributi e altri tributi." : /spese/i.test(x.tipo) ? "questa voce raccoglie le spese che possono ridurre le imposte o il reddito imponibile." : "questo documento fa parte del tuo archivio fiscale annuale.") + "\n";
    if (x.note) text += "Nota: " + x.note + ".\n";
    text += "Suggerimento: conserva l'originale, verifica che anno e importi coincidano con la dichiarazione e imposta un promemoria per la scadenza successiva.";
    V.explainModal("Spiegazione documento fiscale", text, "Spiegami il documento fiscale " + x.titolo);
  };

  /* ============================ DOCUMENTI ============================ */
  var DOC_TIPI = ["Carta d'identità", "Passaporto", "Patente di guida", "Tessera sanitaria", "Codice fiscale", "Certificato", "Contratto", "Delega", "Polizza", "Ricevuta/Fattura", "Busta paga", "Referto", "Altro"];
  function docIcon(t) {
    if (/identità|passaporto|patente|codice fiscale/i.test(t)) return "file";
    if (/sanitaria|referto|certificato/i.test(t)) return "heart";
    if (/contratto|polizza|delega/i.test(t)) return "shield";
    return "folder";
  }
  function docAtt(d) {
    if (!d) return V.attFields(null);
    var src = VF.sync && VF.sync.attachmentFor ? VF.sync.attachmentFor(d) : null;
    return V.attFields({
      attId: d.attId || (src && src.attId) || "",
      fileName: (src && src.fileName) || d.fileName || "",
      fileType: (src && src.fileType) || d.fileType || "",
      size: (src && src.size) || d.size || 0,
      dataUrl: (src && src.dataUrl) || d.dataUrl || ""
    });
  }
  V.documenti = function () {
    var docs = db().documents, expiring = docs.filter(function (d) { var x = U.daysUntil(d.dataScadenza); return x != null && x >= 0 && x <= 90; }).length;
    var expired = docs.filter(function (d) { var x = U.daysUntil(d.dataScadenza); return x != null && x < 0; }).length;
    var kpis = '<div class="grid-kpi grid-4">' + Ch.kpi("Documenti archiviati", String(docs.length), "Archivio personale") + Ch.kpi("In scadenza", String(expiring), "Entro 90 giorni") + Ch.kpi("Scaduti", String(expired), "Da rinnovare", expired ? "red" : "") + Ch.kpi("Con allegato", String(docs.filter(function (d) { return V.hasAttachment(docAtt(d)); }).length), "File conservati nel browser", "teal") + "</div>";
    var toolbar = '<div class="toolbar"><div class="search-box">' + UI.ico("search") + '<input class="input" id="docSearch" placeholder="Cerca per nome, tipo o ente…" value="' + U.esc(V.state.docQ) + '" oninput="VF.views.setDocSearch(this.value)"></div><select class="input" id="docTypeFilter" onchange="VF.views.setDocType(this.value)"><option value="tutti">Tutte le tipologie</option>' + DOC_TIPI.map(function (t) { return '<option value="' + U.esc(t) + '"' + (V.state.docType === t ? " selected" : "") + ">" + U.esc(t) + "</option>"; }).join("") + '</select><button class="btn btn-primary" onclick="VF.views.openDocumentUpload()">' + UI.ico("upload") + " Carica documento</button></div>";
    return kpis + toolbar + '<div id="docsList">' + V.docsListHTML() + "</div>";
  };
  V.docsListHTML = function () {
    var q = U.norm(V.state.docQ || ""), type = V.state.docType || "tutti";
    var docs = db().documents.filter(function (d) {
      if (type !== "tutti" && d.tipologia !== type) return false;
      if (!q) return true;
      return U.norm([d.nome, d.tipologia, d.ente, d.note].join(" ")).indexOf(q) >= 0;
    }).sort(function (a, b) { return (b.createdAt || b.dataEmissione || "") < (a.createdAt || a.dataEmissione || "") ? -1 : 1; });
    if (!docs.length) return Ch.emptyState("folder", "Nessun documento trovato", "Carica un documento o modifica i filtri di ricerca.", '<button class="btn btn-primary" onclick="VF.views.openDocumentUpload()">' + UI.ico("upload") + " Carica documento</button>");
    return '<div class="doc-grid">' + docs.map(function (d) {
      var days = U.daysUntil(d.dataScadenza), member = db().family.members.filter(function (m) { return m.id === d.memberId; })[0], att = docAtt(d);
      var origin = d.derived ? '<span class="tag tag-link" title="Documento generato automaticamente">' + UI.ico("repeat") + " " + U.esc(d.sourceLabel || "Collegato") + "</span>" : "";
      var actions = (V.hasAttachment(att) ? '<button class="btn btn-ghost btn-sm" onclick="VF.views.downloadDoc(\'' + d.id + '\')">' + UI.ico("download") + ' Scarica</button><button class="btn btn-ghost btn-sm" onclick="VF.views.openDocAttachment(\'' + d.id + '\')">' + UI.ico("eye") + " Apri</button>" : "") +
        (d.derived ? '<button class="btn btn-ghost btn-sm" onclick="VF.views.go(\'' + U.esc(d.sourceView || "dashboard") + '\')">' + UI.ico("arrowRight") + " Apri " + U.esc(d.sourceLabel || "origine") + "</button>" : '<button class="icon-btn btn-xs" onclick="VF.views.openDocumentForm(\'' + d.id + '\')" title="Modifica">' + UI.ico("edit") + '</button><button class="icon-btn btn-xs" onclick="VF.views.deleteDocument(\'' + d.id + '\')" title="Elimina">' + UI.ico("trash") + "</button>");
      return '<article class="doc-card"><div class="doc-card-top"><span class="doc-ico">' + UI.ico(docIcon(d.tipologia)) + '</span><div class="doc-card-title"><h3>' + U.esc(d.nome) + '</h3><span class="tag">' + U.esc(d.tipologia) + "</span> " + origin + '</div>' + (d.dataScadenza ? Ch.pill(Ch.fmtDays(days), Ch.dayClass(days)) : "") + "</div>" +
        '<div class="doc-card-body"><div class="meta-row"><span>Ente</span><strong>' + U.esc(d.ente || "—") + '</strong></div><div class="meta-row"><span>Emesso</span><strong>' + U.fmtDate(d.dataEmissione) + '</strong></div><div class="meta-row"><span>Scadenza</span><strong>' + U.fmtDate(d.dataScadenza) + '</strong></div>' + (member ? '<div class="meta-row"><span>Familiare</span><strong>' + U.esc(member.nome + " " + member.cognome) + "</strong></div>" : "") + (d.note ? '<p class="doc-note">' + U.esc(d.note) + "</p>" : "") + (V.hasAttachment(att) ? '<div class="file-row">' + V.attachBadge(att) + "</div>" : "") + "</div>" +
        '<div class="doc-card-actions">' + actions + "</div></article>";
    }).join("") + "</div>";
  };
  V.setDocSearch = function (v) { V.state.docQ = v; var el = document.getElementById("docsList"); if (el) el.innerHTML = V.docsListHTML(); };
  V.setDocType = function (v) { V.state.docType = v; var el = document.getElementById("docsList"); if (el) el.innerHTML = V.docsListHTML(); };
  V.openDocumentUpload = function (opts) {
    opts = opts || {};
    var memberId = opts.memberId || "";
    UI.openUpload({
      kind: "document",
      title: "Carica documento",
      sub: "PDF, foto o file di testo: riconosco nome, tipologia, ente, date e scadenza e salvo subito.",
      heading: "Carica il documento",
      icon: "folder",
      idle: "Seleziona il file: compilo nome, tipologia, ente, data di emissione e scadenza e salvo subito il documento.",
      manualFn: function () { V.openDocumentForm(null, { memberId: memberId }); },
      editFn: function (id) { V.openDocumentForm(id); },
      save: function (ps, res) {
        var a = V.attFields(res.att);
        var rec = {
          id: U.uid(), nome: ps.nome, tipologia: ps.tipologia || "Altro", dataEmissione: ps.dataEmissione || "", dataScadenza: ps.dataScadenza || "",
          ente: ps.ente || "", note: ps.note || "", memberId: memberId || "", createdAt: new Date().toISOString(),
          attId: a.attId, fileName: a.fileName, fileType: a.fileType, size: a.size, dataUrl: a.dataUrl
        };
        db().documents.push(rec);
        VF.save(); V.render();
        UI.toast("Documento \"" + rec.nome + "\" salvato automaticamente.");
        var parts = [rec.nome, rec.tipologia];
        if (rec.ente) parts.push(rec.ente);
        if (rec.dataScadenza) parts.push("scadenza " + U.fmtDate(rec.dataScadenza));
        return { rec: rec, headline: "Documento salvato automaticamente", summary: parts.join(" · ") };
      }
    });
  };
  V.openDocumentForm = function (id, opts) {
    opts = opts || {};
    var existing = id ? V.findRecord(db().documents, id) : null;
    if (existing && existing.derived) {
      UI.toast("Documento collegato a " + (existing.sourceLabel || "un'altra sezione") + ": modificalo nella sezione di origine.", "err");
      V.go(existing.sourceView || "dashboard");
      return;
    }
    var pending = !id ? UI.takeUploadFallback("document") : null;
    var pre = Object.assign({}, pending && pending.parsed ? pending.parsed : {}, opts.prefill || {});
    var base = existing || Object.assign({ nome: "", tipologia: "Altro", dataEmissione: "", dataScadenza: "", ente: "", note: "", memberId: opts.memberId || "", attId: "", fileName: "", fileType: "", size: 0, dataUrl: "" }, pre);
    var attach = opts.attachment || (pending && pending.att) || null;
    if (attach && !existing) base = Object.assign({}, base, V.attFields(attach));
    var memberOpts = [{ value: "", label: "Nessun familiare" }].concat(db().family.members.map(function (m) { return { value: m.id, label: m.nome + " " + m.cognome + " (" + m.relazione + ")" }; }));
    var fields = [
      { type: "section", label: "Dati documento" },
      { name: "nome", label: "Nome documento *", value: base.nome, required: true, full: true, placeholder: "Es. Carta d'identità" },
      { name: "tipologia", label: "Tipologia", type: "select", options: DOC_TIPI, value: base.tipologia || "Altro" },
      { name: "ente", label: "Ente emittente", value: base.ente || "" },
      { name: "dataEmissione", label: "Data emissione", type: "date", value: base.dataEmissione || "" },
      { name: "dataScadenza", label: "Data scadenza", type: "date", value: base.dataScadenza || "" },
      { name: "memberId", label: "Familiare collegato", type: "select", options: memberOpts, value: base.memberId || "" },
      { name: "note", label: "Note personali", type: "textarea", value: base.note || "", full: true, rows: 2 },
      { type: "section", label: "File" },
      { name: "allegato", label: "PDF o immagine", type: "file", accept: "application/pdf,image/*", full: true, currentName: base.fileName || (attach ? attach.fileName : ""), hint: "Il file resta sul tuo dispositivo · max 2,5 MB", onchange: "VF.views.onDocFileChange(this)" }
    ];
    if (existing && V.hasAttachment(existing)) fields.push({ name: "rimuoviAllegato", label: "Rimuovi l'allegato attuale", type: "checkbox", value: false, full: true });
    UI.openForm({
      title: id ? "Modifica documento" : "Carica documento", sub: "Puoi riconoscere automaticamente nome e scadenza dal file.", fields: fields, wide: true, submitLabel: id ? "Salva modifiche" : "Aggiungi documento",
      topHTML: '<div id="docDetect" class="detect-box">' + UI.ico("spark") + " Seleziona un PDF o una foto: compilo nome, tipologia, ente, data di emissione e scadenza. Puoi sempre correggere i campi prima di salvare.</div>",
      onSubmit: function (data) {
        var a = data.rimuoviAllegato ? V.attFields(null) : V.attachmentMeta(existing || attach, data.allegato);
        var rec = {
          id: id || U.uid(), nome: data.nome, tipologia: data.tipologia, dataEmissione: data.dataEmissione || "", dataScadenza: data.dataScadenza || "",
          ente: data.ente || "", note: data.note || "", memberId: data.memberId || "", createdAt: existing ? existing.createdAt || U.todayISO() : U.todayISO(),
          attId: a.attId, fileName: a.fileName, fileType: a.fileType, size: a.size, dataUrl: a.dataUrl
        };
        if (id) { var i = db().documents.findIndex(function (x) { return x.id === id; }); if (i >= 0) db().documents[i] = rec; else db().documents.push(rec); } else db().documents.push(rec);
        VF.save(); UI.closeModal(); V.render(); UI.toast(id ? "Documento aggiornato." : "Documento aggiunto all'archivio.");
      }
    });
  };
  V.onDocFileChange = function (input) {
    UI.autoFillForm(input, "document", "docDetect");
  };
  V.deleteDocument = function (id) {
    var d = V.findRecord(db().documents, id);
    if (d && d.derived) {
      UI.toast("Questo documento arriva da " + (d.sourceLabel || "un'altra sezione") + ": eliminalo dalla sezione di origine.", "err");
      V.go(d.sourceView || "dashboard");
      return;
    }
    V.deleteRecord(function () { return db().documents; }, id, "questo documento");
  };
  V.downloadDoc = function (id) { var d = V.findRecord(db().documents, id); if (d) VF.files.downloadAttachment(docAtt(d)); };
  V.openDocAttachment = function (id) { var d = V.findRecord(db().documents, id); if (d) V.openAttachment(docAtt(d)); };
})();
