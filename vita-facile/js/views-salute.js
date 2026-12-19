/* VitaFacile — vista Salute */
(function () {
  "use strict";
  var VF = (window.VF = window.VF || {});
  var U = VF.util, UI = VF.ui, Ch = VF.charts, D = VF.deadlines, C = VF.calc;
  var V = VF.views;
  function db() { return VF.db(); }
  var TIPI = ["Visita", "Referto", "Esami del sangue", "Farmaco", "Prescrizione", "Vaccinazione", "Appuntamento", "Certificato", "Spesa sanitaria"];
  function iconFor(tipo) {
    if (tipo === "Farmaco") return "pill";
    if (tipo === "Appuntamento") return "calendar";
    if (tipo === "Certificato") return "shield";
    if (tipo === "Referto" || tipo === "Esami del sangue") return "file";
    return "heart";
  }
  V.salute = function () {
    var s = C.healthStats();
    var filter = V.state.healthFilter || "tutti";
    var records = s.records.filter(function (h) { return filter === "tutti" || h.tipo === filter; })
      .sort(function (a, b) { return (b.data || "") < (a.data || "") ? -1 : 1; });
    var kpis = '<div class="grid-kpi grid-4">' +
      Ch.kpi("Spese sanitarie " + s.year, U.eur0(s.spese), s.yearRecords.length + " voci registrate") +
      Ch.kpi("Detrazione stimata", U.eur0(s.detrazione), "19% oltre franchigia 129,11 €", "teal") +
      Ch.kpi("Prossimi appuntamenti", String(s.appointments.length), s.appointments[0] ? "Il primo " + U.fmtDate(s.appointments[0].data) : "Nessuno in agenda") +
      Ch.kpi("Certificati in scadenza", String(s.certificates.length), "Entro 120 giorni", s.certificates.length ? "red" : "") + "</div>";
    var actions = '<div class="action-row"><button class="btn btn-primary" onclick="VF.views.openHealthUpload()">' + UI.ico("upload") + ' Carica voce</button><button class="btn btn-ghost" onclick="VF.views.openHealthUpload({tipo:\'Appuntamento\'})">' + UI.ico("calendar") + ' Appuntamento</button><button class="btn btn-ghost" onclick="VF.views.openHealthUpload({tipo:\'Spesa sanitaria\'})">' + UI.ico("euro") + ' Spesa sanitaria</button><button class="btn btn-ghost" onclick="VF.views.explainHealth()">' + UI.ico("bot") + " Analisi salute</button></div>";
    var next = s.appointments.slice(0, 3);
    var agenda = '<section class="card"><div class="card-head"><div><h3>Prossimi appuntamenti</h3><p class="card-sub">Visite ed esami in agenda</p></div></div>' +
      (next.length ? '<div class="simple-list">' + next.map(function (h) {
        var days = U.daysUntil(h.data);
        return '<div class="simple-row"><span class="dl-ico neutral">' + UI.ico("calendar") + '</span><div class="simple-main"><strong>' + U.esc(h.titolo) + '</strong><span>' + U.fmtDate(h.data) + (h.struttura ? " · " + U.esc(h.struttura) : "") + '</span></div>' + Ch.pill(Ch.fmtDays(days), Ch.dayClass(days)) + '<div class="simple-actions"><button class="icon-btn btn-xs" onclick="VF.views.openHealthForm(\'' + h.id + '\')">' + UI.ico("edit") + "</button></div></div>";
      }).join("") + "</div>" : '<p class="small mut">Nessun appuntamento futuro.</p>') + "</section>";
    var certs = '<section class="card"><div class="card-head"><div><h3>Certificati e richiami</h3><p class="card-sub">Coperture con scadenza</p></div></div>' +
      (s.certificates.length ? '<div class="simple-list">' + s.certificates.map(function (h) {
        var days = U.daysUntil(h.scadenza);
        return '<div class="simple-row"><span class="dl-ico neutral">' + UI.ico(iconFor(h.tipo)) + '</span><div class="simple-main"><strong>' + U.esc(h.titolo) + '</strong><span>' + U.fmtDate(h.scadenza) + (h.struttura ? " · " + U.esc(h.struttura) : "") + '</span></div>' + Ch.pill(Ch.fmtDays(days), Ch.dayClass(days)) + "</div>";
      }).join("") + "</div>" : '<p class="small mut">Nessun certificato in scadenza.</p>') + "</section>";
    var toolbar = '<div class="tabs-row">' + ["tutti"].concat(TIPI).map(function (t) {
      return '<button class="tab' + (filter === t ? " active" : "") + '" onclick="VF.views.setHealthFilter(\'' + t + '\')">' + (t === "tutti" ? "Tutti" : U.esc(t)) + "</button>";
    }).join("") + "</div>";
    var rows = records.map(function (h) {
      var days = U.daysUntil(h.scadenza);
      return "<tr><td><span class=\"tag\">" + UI.ico(iconFor(h.tipo)) + " " + U.esc(h.tipo) + "</span></td><td><strong>" + U.esc(h.titolo) + "</strong>" + (h.esito ? '<span class="cell-sub">' + U.esc(h.esito) + "</span>" : "") + (h.note ? '<span class="cell-sub">' + U.esc(h.note) + "</span>" : "") + "</td><td>" + U.fmtDate(h.data) + "</td><td>" + U.esc(h.struttura || "—") + "</td><td>" + (h.importo ? U.eur(h.importo) : "—") + "</td><td>" + (h.scadenza ? U.fmtDate(h.scadenza) + " " + Ch.pill(Ch.fmtDays(days), Ch.dayClass(days)) : "—") + "</td><td class=\"td-actions\">" + (V.hasAttachment(h) ? '<button class="icon-btn btn-xs" onclick="VF.views.openHealthAttachment(\'' + h.id + '\')" title="Apri allegato">' + UI.ico("eye") + '</button><button class="icon-btn btn-xs" onclick="VF.views.downloadHealthAttachment(\'' + h.id + '\')" title="Scarica allegato">' + UI.ico("download") + "</button>" : "") + '<button class="icon-btn btn-xs" onclick="VF.views.openHealthForm(\'' + h.id + '\')" title="Modifica">' + UI.ico("edit") + '</button><button class="icon-btn btn-xs" onclick="VF.views.deleteHealth(\'' + h.id + '\')" title="Elimina">' + UI.ico("trash") + "</button></td></tr>";
    }).join("");
    var table = '<section class="card"><div class="card-head"><div><h3>Archivio sanitario</h3><p class="card-sub">' + records.length + " voci · referti, visite, farmaci e certificati</p></div><button class=\"btn btn-ghost btn-sm\" onclick=\"VF.views.openHealthUpload()\">" + UI.ico("upload") + " Carica voce</button></div>" +
      (records.length ? '<div class="table-wrap"><table><thead><tr><th>Tipo</th><th>Voce</th><th>Data</th><th>Struttura</th><th>Importo</th><th>Scadenza</th><th>Azioni</th></tr></thead><tbody>' + rows + "</tbody></table></div>" : Ch.emptyState("heart", "Nessuna voce sanitaria", "Carica un referto, una ricetta o una ricevuta: compilo i campi e salvo subito la voce.", '<button class="btn btn-primary" onclick="VF.views.openHealthUpload()">' + UI.ico("upload") + " Carica voce sanitaria</button>")) + "</section>";
    var disclaimer = '<p class="ai-disclaimer">' + UI.ico("info") + " I dati sanitari restano sul dispositivo. VitaFacile non fornisce diagnosi: per qualsiasi dubbio rivolgiti al medico.</p>";
    return kpis + actions + '<div class="grid-2">' + agenda + certs + "</div>" + toolbar + table + disclaimer;
  };
  V.setHealthFilter = function (t) { V.state.healthFilter = t; V.render(); };

  V.openHealthUpload = function (preset) {
    preset = preset || {};
    UI.openUpload({
      kind: "health",
      options: { preset: preset },
      title: "Carica voce sanitaria",
      sub: "Referto, ricetta, certificato o ricevuta: riconosco tipo, titolo, data, struttura e importo e salvo subito.",
      heading: "Carica il documento sanitario",
      icon: "heart",
      idle: "Seleziona il file: compilo tipo, titolo, data, struttura, scadenza e importo e salvo subito la voce.",
      manualFn: function () { V.openHealthForm(null, preset); },
      editFn: function (id) { V.openHealthForm(id); },
      save: function (ps, res) {
        var a = V.attFields(res.att);
        var rec = {
          id: U.uid(), tipo: ps.tipo || preset.tipo || "Visita", titolo: ps.titolo || "Voce sanitaria", data: ps.data || U.todayISO(),
          struttura: ps.struttura || "", scadenza: ps.scadenza || "", importo: ps.importo == null ? null : U.num(ps.importo),
          esito: ps.esito || "", note: ps.note || "", attId: a.attId, fileName: a.fileName, fileType: a.fileType, size: a.size, dataUrl: a.dataUrl
        };
        db().health.push(rec);
        VF.save(); V.render();
        UI.toast("Voce sanitaria \"" + rec.titolo + "\" salvata automaticamente.");
        var parts = [rec.titolo, rec.tipo];
        if (rec.struttura) parts.push(rec.struttura);
        if (rec.importo != null) parts.push(U.eur(rec.importo));
        if (rec.scadenza) parts.push("scadenza " + U.fmtDate(rec.scadenza));
        return { rec: rec, headline: "Voce sanitaria salvata automaticamente", summary: parts.join(" · ") };
      }
    });
  };
  V.openHealthForm = function (id, preset) {
    preset = preset || {};
    var existing = id ? V.findRecord(db().health, id) : null;
    var pending = !id ? UI.takeUploadFallback("health") : null;
    if (pending && pending.parsed) preset = Object.assign({}, preset, pending.parsed);
    var h = existing || Object.assign({ tipo: "Visita", titolo: "", data: U.todayISO(), struttura: "", scadenza: "", importo: "", esito: "", note: "", attId: "", fileName: "", fileType: "", size: 0, dataUrl: "" }, preset);
    if (pending && pending.att) h = Object.assign({}, h, V.attFields(pending.att));
    var attach = pending && pending.att ? pending.att : null;
    var fields = [
      { type: "section", label: "Voce sanitaria" },
      { name: "tipo", label: "Tipo", type: "select", options: TIPI, value: h.tipo },
      { name: "titolo", label: "Titolo *", value: h.titolo, required: true, full: true, placeholder: "Es. Visita cardiologica" },
      { name: "data", label: "Data", type: "date", value: h.data || U.todayISO() },
      { name: "struttura", label: "Struttura / medico", value: h.struttura || "" },
      { name: "scadenza", label: "Scadenza / richiamo", type: "date", value: h.scadenza || "" },
      { name: "importo", label: "Importo (€)", type: "number", step: "0.01", min: 0, value: h.importo },
      { type: "section", label: "Esito e note" },
      { name: "esito", label: "Esito / risultato", type: "textarea", value: h.esito || "", full: true, rows: 3 },
      { name: "note", label: "Note", type: "textarea", value: h.note || "", full: true, rows: 2 },
      { type: "section", label: "Allegato" },
      { name: "allegato", label: "Referto, ricetta o certificato", type: "file", accept: "application/pdf,image/*", full: true, currentName: h.fileName || "", hint: "Max 2,5 MB · conservato solo nel browser · carica un file per compilare i campi", onchange: "VF.ui.autoFillForm(this,'health')" }
    ];
    UI.openForm({
      title: id ? "Modifica voce sanitaria" : "Nuova voce sanitaria", sub: "Registra la voce e, se vuoi, allega il documento.", fields: fields, wide: true, submitLabel: id ? "Salva modifiche" : "Aggiungi voce",
      topHTML: '<div id="vfFormDetect" class="detect-box">' + UI.ico("spark") + " Carica un referto, una ricetta o una ricevuta: compilo i campi automaticamente. Puoi sempre correggerli prima di salvare.</div>",
      onSubmit: function (data) {
        var a = V.attachmentMeta(existing || attach, data.allegato);
        var rec = { id: id || U.uid(), tipo: data.tipo, titolo: data.titolo, data: data.data || "", struttura: data.struttura || "", scadenza: data.scadenza || "", importo: data.importo == null ? null : U.num(data.importo), esito: data.esito || "", note: data.note || "", attId: a.attId, fileName: a.fileName, fileType: a.fileType, size: a.size, dataUrl: a.dataUrl };
        if (id) { var i = db().health.findIndex(function (x) { return x.id === id; }); if (i >= 0) db().health[i] = rec; else db().health.push(rec); } else db().health.push(rec);
        VF.save(); UI.closeModal(); V.render(); UI.toast(id ? "Voce sanitaria aggiornata." : "Voce sanitaria aggiunta.");
      }
    });
  };
  V.deleteHealth = function (id) { V.deleteRecord(function () { return db().health; }, id, "questa voce sanitaria"); };
  V.openHealthAttachment = function (id) {
    var h = V.findRecord(db().health, id);
    if (h) V.openAttachment({ attId: h.attId || "", dataUrl: h.dataUrl || "", fileName: h.fileName || "", fileType: h.fileType || "", size: h.size || 0 });
  };
  V.downloadHealthAttachment = function (id) {
    var h = V.findRecord(db().health, id);
    if (h) VF.files.downloadAttachment({ attId: h.attId || "", dataUrl: h.dataUrl || "", fileName: h.fileName || "", fileType: h.fileType || "", size: h.size || 0 });
  };
  V.explainHealth = function () {
    var s = C.healthStats();
    var lines = [];
    lines.push("Spese sanitarie registrate nel " + s.year + ": " + U.eur(s.spese) + " su " + s.yearRecords.length + " voci.");
    lines.push("La detrazione IRPEF stimata sulle spese sanitarie è di circa " + U.eur(s.detrazione) + ": si applica il 19% sulla parte che supera la franchigia di 129,11 €, nei limiti di legge.");
    if (s.appointments.length) lines.push("Prossimo appuntamento: " + s.appointments[0].titolo + " il " + U.fmtDate(s.appointments[0].data) + (s.appointments[0].struttura ? " presso " + s.appointments[0].struttura : "") + ".");
    else lines.push("Non ci sono appuntamenti futuri in agenda.");
    if (s.certificates.length) lines.push("Certificati o richiami in scadenza entro 120 giorni: " + s.certificates.map(function (c) { return c.titolo + " (" + U.fmtDate(c.scadenza) + ")"; }).join(", ") + ".");
    if (s.records.some(function (h) { return h.esito; })) lines.push("Alcuni referti contengono un esito: puoi aprirli dall'archivio sanitario. Per interpretarli rivolgiti sempre al medico.");
    lines.push("Suggerimento: conserva referti e ricevute nell'archivio e verifica le scadenze dei certificati medici, ad esempio quello sportivo.");
    V.explainModal("Analisi della tua salute", lines.join("\n"), "Riassumi la mia situazione sanitaria");
  };
})();
