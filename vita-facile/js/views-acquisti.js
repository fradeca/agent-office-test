/* VitaFacile — vista Acquisti e garanzie */
(function () {
  "use strict";
  var VF = (window.VF = window.VF || {});
  var U = VF.util, UI = VF.ui, Ch = VF.charts, D = VF.deadlines, C = VF.calc;
  var V = VF.views;
  function db() { return VF.db(); }
  var CATS = ["Elettrodomestici", "Informatica", "Elettronica", "Casa", "Telefonia", "Auto e moto", "Sport", "Altro"];
  function warrantyPct(p) {
    var months = U.num(p.mesiGaranzia) || 24;
    if (!p.dataAcquisto || !p.scadenzaGaranzia) return 0;
    var total = U.monthsBetween(p.dataAcquisto, p.scadenzaGaranzia) || months;
    var elapsed = U.monthsBetween(p.dataAcquisto, U.todayISO());
    return U.clamp(elapsed / total * 100, 0, 100);
  }
  V.acquisti = function () {
    var s = C.purchaseStats();
    var list = db().purchases.slice().sort(function (a, b) { return U.daysUntil(a.scadenzaGaranzia) - U.daysUntil(b.scadenzaGaranzia); });
    var kpis = '<div class="grid-kpi grid-4">' +
      Ch.kpi("Prodotti registrati", String(s.count), "Con garanzia tracciata") +
      Ch.kpi("Valore complessivo", U.eur0(s.totalValue), "Prezzo di acquisto") +
      Ch.kpi("Garanzie in scadenza", String(s.expiring.length), "Entro 60 giorni", s.expiring.length ? "red" : "") +
      Ch.kpi("Spese riparazioni", U.eur0(s.repairs), "Interventi registrati", "teal") + "</div>";
    var actions = '<div class="action-row"><button class="btn btn-primary" onclick="VF.views.openPurchaseUpload()">' + UI.ico("upload") + ' Carica prodotto</button><button class="btn btn-ghost" onclick="VF.views.openRepairForm()">' + UI.ico("wrench") + ' Riparazione</button><button class="btn btn-ghost" onclick="VF.views.explainPurchases()">' + UI.ico("bot") + " Analisi garanzie</button></div>";
    var expiring = s.expiring.length ? '<section class="card"><div class="card-head"><div><h3>Garanzie in scadenza</h3><p class="card-sub">Entro 60 giorni · valuta un controllo o un\'estensione</p></div></div><div class="simple-list">' + s.expiring.map(function (p) {
      var days = U.daysUntil(p.scadenzaGaranzia);
      return '<div class="simple-row"><span class="dl-ico neutral">' + UI.ico("shield") + '</span><div class="simple-main"><strong>' + U.esc(p.nome) + '</strong><span>' + U.esc(p.marca + (p.modello ? " " + p.modello : "")) + " · acquisto " + U.fmtDate(p.dataAcquisto) + '</span></div>' + Ch.pill(Ch.fmtDays(days), Ch.dayClass(days)) + '<button class="btn btn-ghost btn-sm" onclick="VF.views.openPurchaseForm(\'' + p.id + '\')">Apri</button></div>';
    }).join("") + "</div></section>" : "";
    var cards = list.length ? '<div class="purchase-grid">' + list.map(function (p) {
      var days = U.daysUntil(p.scadenzaGaranzia), pct = warrantyPct(p);
      var expired = days != null && days < 0;
      var repairsCost = (p.riparazioni || []).reduce(function (sum, r) { return sum + U.num(r.costo); }, 0);
      return '<article class="purchase-card' + (expired ? " expired" : "") + '"><div class="purchase-top"><span class="purchase-ico">' + UI.ico(/informatica|elettronica|telefonia/i.test(p.categoria) ? "card" : /auto/i.test(p.categoria) ? "car" : "bag") + '</span><div class="purchase-title"><h3>' + U.esc(p.nome) + '</h3><span class="tag">' + U.esc(p.categoria) + "</span></div>" + (p.scadenzaGaranzia ? Ch.pill(expired ? "Garanzia scaduta" : Ch.fmtDays(days), expired ? "expired" : Ch.dayClass(days)) : "") + "</div>" +
        '<p class="purchase-brand">' + U.esc(p.marca || "") + (p.modello ? " · " + U.esc(p.modello) : "") + "</p>" +
        '<div class="purchase-meta"><div><span>Acquisto</span><strong>' + U.fmtDate(p.dataAcquisto) + '</strong></div><div><span>Prezzo</span><strong>' + U.eur(p.prezzo) + '</strong></div><div><span>Negozio</span><strong>' + U.esc(p.negozio || "—") + '</strong></div><div><span>Garanzia</span><strong>' + U.esc(p.mesiGaranzia || "—") + " mesi</strong></div></div>" +
        '<div class="warranty-bar"><div class="warranty-head"><span>Copertura</span><span>' + U.pct(pct) + '</span></div>' + Ch.progress(pct, expired ? "p-red" : pct > 80 ? "p-yellow" : "p-green") + '<p class="small mut">Scade il ' + U.fmtDate(p.scadenzaGaranzia) + "</p></div>" +
        (repairsCost ? '<p class="small mut">Riparazioni: ' + (p.riparazioni || []).length + " · " + U.eur(repairsCost) + "</p>" : "") +
        '<div class="purchase-actions"><button class="btn btn-ghost btn-sm" onclick="VF.views.openPurchaseForm(\'' + p.id + '\')">' + UI.ico("edit") + ' Modifica</button><button class="btn btn-ghost btn-sm" onclick="VF.views.openPurchaseDetail(\'' + p.id + '\')">' + UI.ico("eye") + ' Dettagli</button><button class="icon-btn btn-xs" onclick="VF.views.deletePurchase(\'' + p.id + '\')" title="Elimina">' + UI.ico("trash") + "</button></div></article>";
    }).join("") + "</div>" : Ch.emptyState("bag", "Nessun acquisto registrato", "Carica uno scontrino o una fattura: compilo i campi e salvo subito il prodotto e la garanzia.", '<button class="btn btn-primary" onclick="VF.views.openPurchaseUpload()">' + UI.ico("upload") + " Carica prodotto</button>");
    return kpis + actions + expiring + cards;
  };
  V.openPurchaseUpload = function () {
    UI.openUpload({
      kind: "purchase",
      title: "Carica prodotto",
      sub: "Scontrino o fattura: riconosco prodotto, marca, modello, categoria, data acquisto, prezzo e garanzia e salvo subito.",
      heading: "Carica scontrino o fattura",
      icon: "bag",
      idle: "Seleziona il file: compilo nome, marca, modello, categoria, data acquisto, prezzo e garanzia e salvo subito il prodotto.",
      manualFn: function () { V.openPurchaseForm(); },
      editFn: function (id) { V.openPurchaseForm(id); },
      save: function (ps, res) {
        var a = V.attFields(res.att);
        var mesi = ps.mesiGaranzia || 24;
        var scad = ps.scadenzaGaranzia || (ps.dataAcquisto ? U.addMonthsISO(ps.dataAcquisto, mesi) : "");
        var rec = {
          id: U.uid(), nome: ps.nome || "Prodotto", marca: ps.marca || "", modello: ps.modello || "", categoria: ps.categoria || "Altro",
          dataAcquisto: ps.dataAcquisto || "", prezzo: ps.prezzo == null ? null : U.num(ps.prezzo), negozio: ps.negozio || "",
          mesiGaranzia: mesi, scadenzaGaranzia: scad, manuale: ps.manuale || "", note: ps.note || "",
          attId: a.attId, fileName: a.fileName, fileType: a.fileType, size: a.size, dataUrl: a.dataUrl, riparazioni: []
        };
        db().purchases.push(rec);
        VF.save(); V.render();
        UI.toast("Prodotto \"" + rec.nome + "\" salvato automaticamente.");
        var parts = [rec.nome];
        if (rec.marca) parts.push(rec.marca);
        if (rec.prezzo != null) parts.push(U.eur(rec.prezzo));
        if (rec.scadenzaGaranzia) parts.push("garanzia fino al " + U.fmtDate(rec.scadenzaGaranzia));
        return { rec: rec, headline: "Prodotto salvato automaticamente", summary: parts.join(" · ") };
      }
    });
  };
  V.openPurchaseForm = function (id) {
    var existing = id ? V.findRecord(db().purchases, id) : null;
    var pending = !id ? UI.takeUploadFallback("purchase") : null;
    var pre = pending && pending.parsed ? pending.parsed : {};
    var p = existing || Object.assign({ nome: "", marca: "", modello: "", categoria: "Elettrodomestici", dataAcquisto: U.todayISO(), prezzo: "", negozio: "", mesiGaranzia: 24, scadenzaGaranzia: "", manuale: "", note: "", attId: "", fileName: "", fileType: "", size: 0, dataUrl: "", riparazioni: [] }, pre);
    if (pending && pending.att) p = Object.assign({}, p, V.attFields(pending.att));
    var attach = pending && pending.att ? pending.att : null;
    var fields = [
      { type: "section", label: "Prodotto" },
      { name: "nome", label: "Nome *", value: p.nome, required: true, full: true, placeholder: "Es. Lavatrice" },
      { name: "marca", label: "Marca", value: p.marca || "" },
      { name: "modello", label: "Modello", value: p.modello || "" },
      { name: "categoria", label: "Categoria", type: "select", options: CATS, value: p.categoria },
      { type: "section", label: "Acquisto e garanzia" },
      { name: "dataAcquisto", label: "Data acquisto", type: "date", value: p.dataAcquisto || "" },
      { name: "prezzo", label: "Prezzo (€)", type: "number", step: "0.01", min: 0, value: p.prezzo },
      { name: "negozio", label: "Negozio", value: p.negozio || "" },
      { name: "mesiGaranzia", label: "Garanzia (mesi)", type: "number", min: 0, value: p.mesiGaranzia || 24 },
      { name: "scadenzaGaranzia", label: "Scadenza garanzia", type: "date", value: p.scadenzaGaranzia || "" },
      { name: "manuale", label: "Manuale / supporto", value: p.manuale || "", full: true },
      { type: "section", label: "Note e allegato" },
      { name: "note", label: "Note", type: "textarea", value: p.note || "", full: true, rows: 2 },
      { name: "allegato", label: "Scontrino o fattura", type: "file", accept: "application/pdf,image/*", full: true, currentName: p.fileName || "", hint: "Max 2,5 MB · carica un file per compilare i campi", onchange: "VF.ui.autoFillForm(this,'purchase')" }
    ];
    UI.openForm({
      title: id ? "Modifica prodotto" : "Nuovo prodotto", sub: "Scontrino, garanzia e riparazioni in un'unica scheda.", fields: fields, wide: true, submitLabel: id ? "Salva modifiche" : "Aggiungi prodotto",
      topHTML: '<div id="vfFormDetect" class="detect-box">' + UI.ico("spark") + " Carica uno scontrino o una fattura: compilo i campi automaticamente. Puoi sempre correggerli prima di salvare.</div>",
      onSubmit: function (data) {
        var a = V.attachmentMeta(existing || attach, data.allegato);
        var scad = data.scadenzaGaranzia || (data.dataAcquisto && data.mesiGaranzia ? U.addMonthsISO(data.dataAcquisto, U.num(data.mesiGaranzia)) : "");
        var rec = { id: id || U.uid(), nome: data.nome, marca: data.marca || "", modello: data.modello || "", categoria: data.categoria, dataAcquisto: data.dataAcquisto || "", prezzo: data.prezzo == null ? null : U.num(data.prezzo), negozio: data.negozio || "", mesiGaranzia: data.mesiGaranzia == null ? 24 : data.mesiGaranzia, scadenzaGaranzia: scad, manuale: data.manuale || "", note: data.note || "", attId: a.attId, fileName: a.fileName, fileType: a.fileType, size: a.size, dataUrl: a.dataUrl, riparazioni: existing ? existing.riparazioni || [] : [] };
        if (id) { var i = db().purchases.findIndex(function (x) { return x.id === id; }); if (i >= 0) db().purchases[i] = rec; else db().purchases.push(rec); } else db().purchases.push(rec);
        VF.save(); UI.closeModal(); V.render(); UI.toast(id ? "Prodotto aggiornato." : "Prodotto aggiunto.");
      }
    });
  };
  V.openRepairForm = function (purchaseId) {
    var opts = db().purchases.map(function (p) { return { value: p.id, label: p.nome + (p.marca ? " · " + p.marca : "") }; });
    if (!opts.length) { UI.toast("Aggiungi prima un prodotto.", "err"); return; }
    var fields = [
      { name: "purchaseId", label: "Prodotto", type: "select", options: opts, value: purchaseId || opts[0].value },
      { name: "data", label: "Data intervento", type: "date", value: U.todayISO() },
      { name: "descrizione", label: "Descrizione *", value: "", required: true, full: true, placeholder: "Es. Sostituzione guarnizione" },
      { name: "costo", label: "Costo (€)", type: "number", step: "0.01", min: 0, value: "" }
    ];
    UI.openForm({
      title: "Nuova riparazione", sub: "Registra l'intervento e il costo sostenuto.", fields: fields, submitLabel: "Aggiungi riparazione",
      onSubmit: function (data) {
        var p = V.findRecord(db().purchases, data.purchaseId);
        if (!p) return;
        p.riparazioni = p.riparazioni || [];
        p.riparazioni.push({ id: U.uid(), data: data.data, descrizione: data.descrizione, costo: data.costo });
        VF.save(); UI.closeModal(); V.render(); UI.toast("Riparazione registrata.");
      }
    });
  };
  V.openPurchaseDetail = function (id) {
    var p = V.findRecord(db().purchases, id);
    if (!p) return;
    var days = U.daysUntil(p.scadenzaGaranzia), pct = warrantyPct(p);
    var repairs = (p.riparazioni || []).slice().sort(function (a, b) { return a.data < b.data ? 1 : -1; });
    var body = '<div class="modal-body"><div class="detail-head"><span class="dl-ico ' + (days != null && days < 0 ? "expired" : "neutral") + '">' + UI.ico("bag") + '</span><div><h3>' + U.esc(p.nome) + '</h3><p class="mut small">' + U.esc(p.marca || "") + (p.modello ? " · " + U.esc(p.modello) : "") + " · " + U.esc(p.categoria) + "</p></div></div>" +
      '<div class="detail-grid"><div><span>Acquisto</span><strong>' + U.fmtDate(p.dataAcquisto) + '</strong></div><div><span>Prezzo</span><strong>' + U.eur(p.prezzo) + '</strong></div><div><span>Negozio</span><strong>' + U.esc(p.negozio || "—") + '</strong></div><div><span>Garanzia</span><strong>' + U.esc(p.mesiGaranzia || "—") + " mesi</strong></div><div><span>Scadenza</span><strong>" + U.fmtDate(p.scadenzaGaranzia) + "</strong></div><div><span>Stato</span><strong>" + (days == null ? "—" : Ch.pill(Ch.fmtDays(days), Ch.dayClass(days))) + "</strong></div></div>" +
      '<div class="warranty-bar">' + Ch.progress(pct, days != null && days < 0 ? "p-red" : pct > 80 ? "p-yellow" : "p-green") + '<p class="small mut">Copertura trascorsa: ' + U.pct(pct) + "</p></div>" +
      (p.manuale ? '<p class="small"><strong>Manuale:</strong> ' + U.esc(p.manuale) + "</p>" : "") +
      (p.note ? '<p class="small"><strong>Note:</strong> ' + U.esc(p.note) + "</p>" : "") +
      '<h4 class="detail-sub">Riparazioni</h4>' + (repairs.length ? '<div class="simple-list">' + repairs.map(function (r) {
        return '<div class="simple-row"><span class="dl-ico neutral">' + UI.ico("wrench") + '</span><div class="simple-main"><strong>' + U.esc(r.descrizione) + '</strong><span>' + U.fmtDate(r.data) + '</span></div><strong>' + U.eur(r.costo) + "</strong></div>";
      }).join("") + "</div>" : '<p class="small mut">Nessuna riparazione registrata.</p>') + "</div>";
    var foot = '<div class="modal-foot">' + (V.hasAttachment(p) ? '<button class="btn btn-ghost" onclick="VF.views.openPurchaseAttachment(\'' + p.id + '\')">' + UI.ico("eye") + ' Scontrino</button>' : "") + '<button class="btn btn-ghost" onclick="VF.views.openRepairForm(\'' + p.id + '\')">' + UI.ico("wrench") + ' Riparazione</button><button class="btn btn-primary" onclick="VF.views.openPurchaseForm(\'' + p.id + '\')">' + UI.ico("edit") + " Modifica</button></div>";
    UI.openModal("Dettaglio prodotto", "", body, foot, { wide: true });
  };
  V.openPurchaseAttachment = function (id) {
    var p = V.findRecord(db().purchases, id);
    if (p) V.openAttachment({ attId: p.attId || "", dataUrl: p.dataUrl || "", fileName: p.fileName || "", fileType: p.fileType || "", size: p.size || 0 });
  };
  V.deletePurchase = function (id) { V.deleteRecord(function () { return db().purchases; }, id, "questo prodotto"); };
  V.explainPurchases = function () {
    var s = C.purchaseStats();
    var lines = ["Hai " + s.count + " prodotti registrati per un valore complessivo di " + U.eur(s.totalValue) + "."];
    if (s.expiring.length) lines.push("Garanzie in scadenza entro 60 giorni: " + s.expiring.map(function (p) { return p.nome + " (" + U.fmtDate(p.scadenzaGaranzia) + ", " + Ch.fmtDays(U.daysUntil(p.scadenzaGaranzia)) + ")"; }).join(", ") + ". Se un prodotto ha problemi, conviene segnalarli prima della scadenza.");
    else lines.push("Nessuna garanzia in scadenza nei prossimi 60 giorni.");
    if (s.expired.length) lines.push("Prodotti con garanzia già scaduta: " + s.expired.length + ". Per questi interventi valuta un centro assistenza o un'estensione, se ancora possibile.");
    if (s.repairs) lines.push("Hai speso " + U.eur(s.repairs) + " in riparazioni registrate. Confronta questo importo con il valore del prodotto: a volte conviene sostituirlo.");
    lines.push("Suggerimento: conserva scontrini e fatture nell'archivio e imposta un promemoria un mese prima della scadenza della garanzia.");
    V.explainModal("Analisi acquisti e garanzie", lines.join("\n"), "Quali garanzie stanno per scadere?");
  };
})();
