/* VitaFacile — vista Casa */
(function () {
  "use strict";
  var VF = (window.VF = window.VF || {});
  var U = VF.util, UI = VF.ui, Ch = VF.charts, D = VF.deadlines, C = VF.calc;
  var V = VF.views;
  function db() { return VF.db(); }
  function utilityIcon(t) {
    if (/luce|elettr/i.test(t)) return "bulb";
    if (/gas/i.test(t)) return "flame";
    if (/acqua/i.test(t)) return "droplet";
    if (/condomin/i.test(t)) return "home";
    if (/internet|wifi/i.test(t)) return "external";
    return "file";
  }
  V.casa = function () {
    var props = db().properties;
    if (!props.length) return Ch.emptyState("home", "Nessun immobile registrato", "Aggiungi casa, appartamento o box per gestire bollette, manutenzioni e contratti.", '<button class="btn btn-primary" onclick="VF.views.openPropertyForm()">' + UI.ico("plus") + " Aggiungi immobile</button>");
    if (!V.state.casaProp || !props.some(function (p) { return p.id === V.state.casaProp; })) V.state.casaProp = props[0].id;
    var p = props.filter(function (x) { return x.id === V.state.casaProp; })[0];
    var s = C.houseSummary(p.id);
    var daysFine = U.daysUntil(p.dataFine);
    var tabs = '<div class="tabs-row">' + props.map(function (x) { return '<button class="tab' + (x.id === p.id ? " active" : "") + '" onclick="VF.views.setCasaProp(\'' + x.id + '\')">' + UI.ico("home") + " " + U.esc(x.nome) + "</button>"; }).join("") + '<button class="btn btn-ghost btn-sm" onclick="VF.views.openPropertyForm()">' + UI.ico("plus") + " Immobile</button></div>";
    var hero = '<section class="card property-hero" style="--prop:' + U.esc(p.colore || "#f5a524") + '"><div class="property-copy"><div class="row-between"><div><p class="eyebrow">' + U.esc(p.tipologia || "Immobile") + ' · ' + U.esc(p.regime) + '</p><h2>' + U.esc(p.nome) + '</h2><p class="mut">' + U.esc(p.indirizzo) + '</p></div><div class="property-actions"><button class="btn btn-ghost btn-sm" onclick="VF.views.openPropertyForm(\'' + p.id + '\')">' + UI.ico("edit") + ' Modifica</button><button class="btn btn-ghost btn-sm" onclick="VF.views.deleteProperty(\'' + p.id + '\')">' + UI.ico("trash") + "</button></div></div>" +
      '<div class="property-kpis"><div><span>' + (p.regime === "Affitto" ? "Canone mensile" : "Rata mutuo") + '</span><strong>' + U.eur0(s.baseMonthly) + '</strong></div><div><span>Media bollette</span><strong>' + U.eur0(s.avgMonthlyBills) + '</strong></div><div><span>Bollette anno</span><strong>' + U.eur0(s.billsYear) + '</strong></div><div><span>Manutenzioni</span><strong>' + s.maintenance.length + '</strong></div>' + (p.dataFine ? '<div><span>Scadenza contratto</span><strong>' + U.fmtDate(p.dataFine) + '</strong>' + Ch.pill(Ch.fmtDays(daysFine), Ch.dayClass(daysFine)) + "</div>" : "") + '</div><div class="action-row compact"><button class="btn btn-primary btn-sm" onclick="VF.views.openBillUpload()">' + UI.ico("upload") + ' Bolletta</button><button class="btn btn-ghost btn-sm" onclick="VF.views.openMaintenanceUpload()">' + UI.ico("wrench") + ' Manutenzione</button><button class="btn btn-ghost btn-sm" onclick="VF.views.openHomeGuaranteeUpload()">' + UI.ico("shield") + ' Garanzia</button><button class="btn btn-ghost btn-sm" onclick="VF.views.openHomeDocUpload()">' + UI.ico("folder") + " Documento</button></div></div></section>";
    var consumption = '<section class="card"><div class="card-head"><div><h3>Consumi e utenze</h3><p class="card-sub">Analisi delle bollette registrate</p></div></div>' + (s.consumptions.length ? '<div class="consumption-grid">' + s.consumptions.map(function (c) {
      var trend = c.trend == null ? "" : '<span class="trend ' + (c.trend > 0 ? "neg" : "pos") + '">' + UI.ico(c.trend > 0 ? "chevronUp" : "chevronDown") + " " + U.pct(Math.abs(c.trend)) + "</span>";
      return '<div class="consumption-card"><div class="consumption-head"><span class="dl-ico neutral">' + UI.ico(utilityIcon(c.tipo)) + '</span><div><strong>' + U.esc(c.tipo) + '</strong><span>' + c.count + " bollette</span></div>" + trend + '</div><div class="consumption-values"><div><span>Media consumo</span><strong>' + (Math.round(c.avg * 10) / 10).toLocaleString("it-IT") + " " + U.esc(c.unita) + '</strong></div><div><span>Media costo</span><strong>' + U.eur(c.avgCost) + '</strong></div></div><div class="chart-mini">' + Ch.barChart(c.bills.slice(-4).map(function (b) { return { label: U.monthLabel(b.periodo || U.monthKey(b.data)), value: b.importo }; }), { short: true }) + "</div></div>";
    }).join("") + "</div>" : '<p class="small mut">Registra le bollette con i consumi per vedere l\'analisi.</p>') + "</section>";
    var bills = s.bills.slice().sort(function (a, b) { return a.data < b.data ? 1 : -1; });
    var billsTable = '<section class="card"><div class="card-head"><div><h3>Bollette e spese della casa</h3><p class="card-sub">' + bills.filter(function (b) { return !b.pagato; }).length + ' non pagate · ' + bills.length + ' totali</p></div><button class="btn btn-ghost btn-sm" onclick="VF.views.openBillUpload()">' + UI.ico("upload") + " Carica bolletta</button></div>" +
      (bills.length ? '<div class="table-wrap"><table><thead><tr><th>Tipo</th><th>Periodo</th><th>Importo</th><th>Consumo</th><th>Scadenza</th><th>Stato</th><th>Azioni</th></tr></thead><tbody>' + bills.map(function (b) {
        var days = U.daysUntil(b.scadenza);
        return "<tr><td><span class=\"tag\">" + U.esc(b.tipo) + "</span></td><td>" + U.esc(U.monthLabel(b.periodo || U.monthKey(b.data))) + "</td><td><strong>" + U.eur(b.importo) + "</strong></td><td>" + (b.consumo ? U.esc(b.consumo) + " " + U.esc(b.unita || "") : "—") + "</td><td>" + U.fmtDate(b.scadenza) + (b.scadenza && !b.pagato ? " " + Ch.pill(Ch.fmtDays(days), Ch.dayClass(days)) : "") + "</td><td>" + (b.pagato ? Ch.pill("Pagata", "ok") : Ch.pill("Da pagare", days != null && days < 0 ? "expired" : "warn")) + "</td><td class=\"td-actions\">" + (!b.pagato ? '<button class="btn btn-ghost btn-sm" onclick="VF.views.toggleBillPaid(\'' + b.id + '\')">Segna pagata</button>' : '<button class="btn btn-ghost btn-sm" onclick="VF.views.toggleBillPaid(\'' + b.id + '\')">Riapri</button>') + (V.hasAttachment(b) ? '<button class="icon-btn btn-xs" onclick="VF.views.openHomeAttachment(\'bill\',\'' + b.id + '\')" title="Apri">' + UI.ico("eye") + "</button>" : "") + '<button class="icon-btn btn-xs" onclick="VF.views.openBillForm(\'' + b.id + '\')" title="Modifica">' + UI.ico("edit") + '</button><button class="icon-btn btn-xs" onclick="VF.views.deleteBill(\'' + b.id + '\')" title="Elimina">' + UI.ico("trash") + "</button></td></tr>";
      }).join("") + "</tbody></table></div>" : Ch.emptyState("file", "Nessuna bolletta", "Aggiungi bollette di luce, gas, acqua e condominio.", '<button class="btn btn-primary" onclick="VF.views.openBillUpload()">' + UI.ico("upload") + " Carica bolletta</button>")) + "</section>";
    var maintenance = '<section class="card"><div class="card-head"><div><h3>Manutenzioni periodiche</h3><p class="card-sub">Caldaia, condizionatori, impianti</p></div><button class="icon-btn btn-xs" onclick="VF.views.openMaintenanceUpload()" title="Carica manutenzione">' + UI.ico("plus") + "</button></div>" +
      (s.maintenance.length ? '<div class="simple-list">' + s.maintenance.map(function (m) {
        var days = U.daysUntil(m.prossimaScadenza);
        return '<div class="simple-row"><span class="dl-ico neutral">' + UI.ico("wrench") + '</span><div class="simple-main"><strong>' + U.esc(m.titolo) + '</strong><span>Ultima: ' + U.fmtDate(m.data) + (m.fornitore ? " · " + U.esc(m.fornitore) : "") + "</span></div>" + (m.prossimaScadenza ? Ch.pill(Ch.fmtDays(days), Ch.dayClass(days)) : "") + '<div class="simple-actions">' + (V.hasAttachment(m) ? '<button class="icon-btn btn-xs" onclick="VF.views.openHomeAttachment(\'maintenance\',\'' + m.id + '\')" title="Apri allegato">' + UI.ico("eye") + "</button>" : "") + '<button class="btn btn-ghost btn-sm" onclick="VF.views.markMaintenanceDone(\'' + m.id + '\')">Eseguita</button><button class="icon-btn btn-xs" onclick="VF.views.openMaintenanceForm(\'' + m.id + '\')">' + UI.ico("edit") + '</button><button class="icon-btn btn-xs" onclick="VF.views.deleteMaintenance(\'' + m.id + '\')">' + UI.ico("trash") + "</button></div></div>";
      }).join("") + "</div>" : '<p class="small mut">Nessuna manutenzione registrata.</p>') + "</section>";
    var guarantees = '<section class="card"><div class="card-head"><div><h3>Garanzie elettrodomestici</h3><p class="card-sub">Scadenze e coperture</p></div><button class="icon-btn btn-xs" onclick="VF.views.openHomeGuaranteeUpload()" title="Carica garanzia">' + UI.ico("plus") + "</button></div>" +
      (s.guarantees.length ? '<div class="simple-list">' + s.guarantees.map(function (g) {
        var days = U.daysUntil(g.scadenzaGaranzia);
        return '<div class="simple-row"><span class="dl-ico neutral">' + UI.ico("shield") + '</span><div class="simple-main"><strong>' + U.esc(g.elettrodomestico) + '</strong><span>' + U.esc(g.marca || "") + " · acquisto " + U.fmtDate(g.dataAcquisto) + '</span></div>' + Ch.pill(Ch.fmtDays(days), Ch.dayClass(days)) + '<div class="simple-actions">' + (V.hasAttachment(g) ? '<button class="icon-btn btn-xs" onclick="VF.views.openHomeAttachment(\'guarantee\',\'' + g.id + '\')" title="Apri allegato">' + UI.ico("eye") + "</button>" : "") + '<button class="icon-btn btn-xs" onclick="VF.views.openHomeGuaranteeForm(\'' + g.id + '\')">' + UI.ico("edit") + '</button><button class="icon-btn btn-xs" onclick="VF.views.deleteHomeGuarantee(\'' + g.id + '\')">' + UI.ico("trash") + "</button></div></div>";
      }).join("") + "</div>" : '<p class="small mut">Nessuna garanzia registrata.</p>') + "</section>";
    var homeDocs = '<section class="card"><div class="card-head"><div><h3>Documentazione immobiliare</h3><p class="card-sub">Atti, contratti, planimetrie</p></div><button class="icon-btn btn-xs" onclick="VF.views.openHomeDocUpload()" title="Carica documento">' + UI.ico("plus") + "</button></div>" +
      (s.docs.length ? '<div class="simple-list">' + s.docs.map(function (x) {
        return '<div class="simple-row"><span class="dl-ico neutral">' + UI.ico("file") + '</span><div class="simple-main"><strong>' + U.esc(x.titolo) + '</strong><span>' + U.esc(x.tipo) + " · " + U.fmtDate(x.data) + (x.scadenza ? " · scade " + U.fmtDate(x.scadenza) : "") + '</span></div><div class="simple-actions">' + (V.hasAttachment(x) ? '<button class="icon-btn btn-xs" onclick="VF.views.openHomeAttachment(\'doc\',\'' + x.id + '\')" title="Apri">' + UI.ico("eye") + "</button>" : "") + '<button class="icon-btn btn-xs" onclick="VF.views.openHomeDocForm(\'' + x.id + '\')">' + UI.ico("edit") + '</button><button class="icon-btn btn-xs" onclick="VF.views.deleteHomeDoc(\'' + x.id + '\')">' + UI.ico("trash") + "</button></div></div>";
      }).join("") + "</div>" : '<p class="small mut">Nessun documento immobiliare.</p>') + "</section>";
    return tabs + hero + consumption + billsTable + '<div class="grid-2">' + maintenance + guarantees + "</div>" + homeDocs;
  };
  V.setCasaProp = function (id) { V.state.casaProp = id; V.render(); };
  V.openPropertyForm = function (id) {
    var existing = id ? V.findRecord(db().properties, id) : null;
    var p = existing || { nome: "", indirizzo: "", tipologia: "Appartamento", regime: "Proprietà", canone: "", mutuo: "", dataInizio: "", dataFine: "", note: "", colore: "#f5a524" };
    var fields = [
      { name: "nome", label: "Nome immobile *", value: p.nome, required: true, placeholder: "Es. Casa di famiglia" },
      { name: "indirizzo", label: "Indirizzo *", value: p.indirizzo, required: true, full: true },
      { name: "tipologia", label: "Tipologia", type: "select", options: ["Appartamento", "Casa indipendente", "Monolocale", "Box / Garage", "Ufficio", "Altro"], value: p.tipologia },
      { name: "regime", label: "Regime", type: "select", options: ["Proprietà", "Affitto", "Comodato"], value: p.regime },
      { name: "canone", label: "Canone mensile (€)", type: "number", step: "0.01", min: 0, value: p.canone == null ? "" : p.canone },
      { name: "mutuo", label: "Rata mutuo (€)", type: "number", step: "0.01", min: 0, value: p.mutuo == null ? "" : p.mutuo },
      { name: "dataInizio", label: "Inizio contratto / mutuo", type: "date", value: p.dataInizio || "" },
      { name: "dataFine", label: "Scadenza contratto", type: "date", value: p.dataFine || "" },
      { name: "note", label: "Note", type: "textarea", value: p.note || "", full: true, rows: 2 }
    ];
    UI.openForm({
      title: id ? "Modifica immobile" : "Nuovo immobile", sub: "Dati dell'immobile, canone o mutuo e scadenza contratto.", fields: fields, submitLabel: id ? "Salva modifiche" : "Aggiungi immobile",
      onSubmit: function (data) {
        var rec = { id: id || U.uid(), nome: data.nome, indirizzo: data.indirizzo, tipologia: data.tipologia, regime: data.regime, canone: data.canone || null, mutuo: data.mutuo || null, dataInizio: data.dataInizio || "", dataFine: data.dataFine || "", note: data.note || "", colore: existing ? existing.colore : (data.regime === "Affitto" ? "#2dd4bf" : "#f5a524") };
        if (id) { var i = db().properties.findIndex(function (x) { return x.id === id; }); if (i >= 0) db().properties[i] = rec; else db().properties.push(rec); } else db().properties.push(rec);
        V.state.casaProp = rec.id; VF.save(); UI.closeModal(); V.render(); UI.toast(id ? "Immobile aggiornato." : "Immobile aggiunto.");
      }
    });
  };
  V.deleteProperty = function (id) {
    UI.confirmModal("Eliminare questo immobile e tutte le bollette, manutenzioni, garanzie e documenti collegati?", function () {
      db().properties = db().properties.filter(function (x) { return x.id !== id; });
      db().bills = db().bills.filter(function (x) { return x.propertyId !== id; });
      db().maintenance = db().maintenance.filter(function (x) { return x.propertyId !== id; });
      db().homeGuarantees = db().homeGuarantees.filter(function (x) { return x.propertyId !== id; });
      db().homeDocs = db().homeDocs.filter(function (x) { return x.propertyId !== id; });
      V.state.casaProp = ""; VF.save(); V.render(); UI.toast("Immobile eliminato.");
    }, "Elimina");
  };
  V.openBillUpload = function () {
    UI.openUpload({
      kind: "bill",
      title: "Carica bolletta",
      sub: "Luce, gas, acqua, internet o condominio: leggo importo, periodo, consumo e scadenza e salvo subito.",
      heading: "Carica la bolletta",
      icon: "file",
      idle: "Seleziona il file: compilo tipo, periodo, importo, consumo, unità e scadenza e salvo subito la bolletta.",
      manualFn: function () { V.openBillForm(); },
      editFn: function (id) { V.openBillForm(id); },
      save: function (ps, res) {
        var a = V.attFields(res.att);
        var rec = {
          id: U.uid(), propertyId: V.state.casaProp || (db().properties[0] || {}).id || "",
          tipo: ps.tipo || "Altro", periodo: ps.periodo || U.monthKey(ps.data || U.todayISO()), data: ps.data || U.todayISO(),
          importo: U.num(ps.importo), consumo: ps.consumo == null ? null : U.num(ps.consumo), unita: ps.unita || "",
          scadenza: ps.scadenza || "", pagato: false, note: ps.note || "",
          attId: a.attId, fileName: a.fileName, fileType: a.fileType, size: a.size, dataUrl: a.dataUrl
        };
        db().bills.push(rec);
        VF.save(); V.render();
        UI.toast("Bolletta " + rec.tipo + " salvata automaticamente.");
        var parts = [rec.tipo, U.eur(rec.importo)];
        if (rec.periodo) parts.push(U.monthLabel(rec.periodo));
        if (rec.consumo != null) parts.push(rec.consumo + (rec.unita ? " " + rec.unita : ""));
        if (rec.scadenza) parts.push("scadenza " + U.fmtDate(rec.scadenza));
        return { rec: rec, headline: "Bolletta salvata automaticamente", summary: parts.join(" · ") };
      }
    });
  };
  V.openBillForm = function (id) {
    var existing = id ? V.findRecord(db().bills, id) : null;
    var pending = !id ? UI.takeUploadFallback("bill") : null;
    var pre = pending && pending.parsed ? pending.parsed : {};
    var b = existing || Object.assign({ propertyId: V.state.casaProp, tipo: "Luce", periodo: U.currentMonthKey(), data: U.todayISO(), importo: "", consumo: "", unita: "kWh", scadenza: "", pagato: false, note: "", attId: "", fileName: "", fileType: "", size: 0, dataUrl: "" }, pre);
    if (pending && pending.att) b = Object.assign({}, b, V.attFields(pending.att));
    var attach = pending && pending.att ? pending.att : null;
    var propOpts = db().properties.map(function (p) { return { value: p.id, label: p.nome }; });
    var fields = [
      { name: "propertyId", label: "Immobile", type: "select", options: propOpts, value: b.propertyId },
      { name: "tipo", label: "Tipo", type: "select", options: ["Luce", "Gas", "Acqua", "Condominio", "Internet", "TARI", "Altro"], value: b.tipo },
      { name: "periodo", label: "Periodo", type: "month", value: b.periodo || U.currentMonthKey() },
      { name: "data", label: "Data bolletta", type: "date", value: b.data || U.todayISO() },
      { name: "importo", label: "Importo (€) *", type: "number", step: "0.01", min: 0, value: b.importo, required: true },
      { name: "consumo", label: "Consumo", type: "number", step: "0.01", min: 0, value: b.consumo },
      { name: "unita", label: "Unità di misura", value: b.unita || "", placeholder: "kWh, Smc, m³…" },
      { name: "scadenza", label: "Scadenza pagamento", type: "date", value: b.scadenza || "" },
      { name: "pagato", label: "Bolletta già pagata", type: "checkbox", value: !!b.pagato },
      { name: "note", label: "Note", type: "textarea", value: b.note || "", full: true, rows: 2 },
      { name: "allegato", label: "Bolletta PDF o immagine", type: "file", accept: "application/pdf,image/*", full: true, currentName: b.fileName || "", hint: "Max 2,5 MB · carica un file per compilare i campi", onchange: "VF.ui.autoFillForm(this,'bill')" }
    ];
    UI.openForm({
      title: id ? "Modifica bolletta" : "Nuova bolletta", sub: "Registra importo, consumo e scadenza.", fields: fields, wide: true, submitLabel: id ? "Salva modifiche" : "Aggiungi bolletta",
      topHTML: '<div id="vfFormDetect" class="detect-box">' + UI.ico("spark") + " Carica un PDF o una foto della bolletta: compilo i campi automaticamente. Puoi sempre correggerli prima di salvare.</div>",
      onSubmit: function (data) {
        var a = V.attachmentMeta(existing || attach, data.allegato);
        var rec = { id: id || U.uid(), propertyId: data.propertyId, tipo: data.tipo, periodo: data.periodo, data: data.data, importo: U.num(data.importo), consumo: data.consumo == null ? null : U.num(data.consumo), unita: data.unita || "", scadenza: data.scadenza || "", pagato: !!data.pagato, note: data.note || "", attId: a.attId, fileName: a.fileName, fileType: a.fileType, size: a.size, dataUrl: a.dataUrl };
        if (id) { var i = db().bills.findIndex(function (x) { return x.id === id; }); if (i >= 0) db().bills[i] = rec; else db().bills.push(rec); } else db().bills.push(rec);
        V.state.casaProp = data.propertyId; VF.save(); UI.closeModal(); V.render(); UI.toast(id ? "Bolletta aggiornata." : "Bolletta aggiunta.");
      }
    });
  };
  V.toggleBillPaid = function (id) { var b = V.findRecord(db().bills, id); if (!b) return; b.pagato = !b.pagato; VF.save(); V.render(); UI.toast(b.pagato ? "Bolletta segnata come pagata." : "Bolletta riaperta."); };
  V.deleteBill = function (id) { V.deleteRecord(function () { return db().bills; }, id, "questa bolletta"); };
  V.openMaintenanceUpload = function () {
    UI.openUpload({
      kind: "maintenance",
      title: "Carica manutenzione",
      sub: "Fattura o verbale di intervento: riconosco titolo, data, prossima scadenza, costo e fornitore e salvo subito.",
      heading: "Carica la manutenzione",
      icon: "wrench",
      idle: "Seleziona il file: compilo titolo, data, prossima scadenza, costo e fornitore e salvo subito l'intervento.",
      manualFn: function () { V.openMaintenanceForm(); },
      editFn: function (id) { V.openMaintenanceForm(id); },
      save: function (ps, res) {
        var a = V.attFields(res.att);
        var rec = {
          id: U.uid(), propertyId: V.state.casaProp || (db().properties[0] || {}).id || "",
          titolo: ps.titolo || "Manutenzione", data: ps.data || U.todayISO(), prossimaScadenza: ps.prossimaScadenza || "",
          costo: ps.costo == null ? null : U.num(ps.costo), fornitore: ps.fornitore || "", note: ps.note || "",
          attId: a.attId, fileName: a.fileName, fileType: a.fileType, size: a.size, dataUrl: a.dataUrl
        };
        db().maintenance.push(rec);
        VF.save(); V.render();
        UI.toast("Manutenzione \"" + rec.titolo + "\" salvata automaticamente.");
        var parts = [rec.titolo, "data " + U.fmtDate(rec.data)];
        if (rec.prossimaScadenza) parts.push("prossima " + U.fmtDate(rec.prossimaScadenza));
        if (rec.costo != null) parts.push(U.eur(rec.costo));
        if (rec.fornitore) parts.push(rec.fornitore);
        return { rec: rec, headline: "Manutenzione salvata automaticamente", summary: parts.join(" · ") };
      }
    });
  };
  V.openMaintenanceForm = function (id) {
    var existing = id ? V.findRecord(db().maintenance, id) : null;
    var pending = !id ? UI.takeUploadFallback("maintenance") : null;
    var pre = pending && pending.parsed ? pending.parsed : {};
    var m = existing || Object.assign({ propertyId: V.state.casaProp, titolo: "", data: U.todayISO(), prossimaScadenza: "", costo: "", fornitore: "", note: "", attId: "", fileName: "", fileType: "", size: 0, dataUrl: "" }, pre);
    if (pending && pending.att) m = Object.assign({}, m, V.attFields(pending.att));
    var attach = pending && pending.att ? pending.att : null;
    var propOpts = db().properties.map(function (p) { return { value: p.id, label: p.nome }; });
    var fields = [
      { name: "propertyId", label: "Immobile", type: "select", options: propOpts, value: m.propertyId },
      { name: "titolo", label: "Manutenzione *", value: m.titolo, required: true, placeholder: "Es. Manutenzione caldaia" },
      { name: "data", label: "Data ultima esecuzione", type: "date", value: m.data || U.todayISO() },
      { name: "prossimaScadenza", label: "Prossima scadenza", type: "date", value: m.prossimaScadenza || "" },
      { name: "costo", label: "Costo (€)", type: "number", step: "0.01", min: 0, value: m.costo },
      { name: "fornitore", label: "Fornitore / tecnico", value: m.fornitore || "" },
      { name: "note", label: "Note", type: "textarea", value: m.note || "", full: true, rows: 2 },
      { name: "allegato", label: "Fattura o verbale", type: "file", accept: "application/pdf,image/*", full: true, currentName: m.fileName || "", hint: "Max 2,5 MB · carica un file per compilare i campi", onchange: "VF.ui.autoFillForm(this,'maintenance')" }
    ];
    UI.openForm({
      title: id ? "Modifica manutenzione" : "Nuova manutenzione", sub: "Registra l'intervento e la prossima scadenza.", fields: fields, submitLabel: id ? "Salva modifiche" : "Aggiungi manutenzione",
      topHTML: '<div id="vfFormDetect" class="detect-box">' + UI.ico("spark") + " Carica una fattura o un verbale: compilo i campi automaticamente. Puoi sempre correggerli prima di salvare.</div>",
      onSubmit: function (data) {
        var a = V.attachmentMeta(existing || attach, data.allegato);
        var rec = { id: id || U.uid(), propertyId: data.propertyId, titolo: data.titolo, data: data.data, prossimaScadenza: data.prossimaScadenza || "", costo: data.costo == null ? null : U.num(data.costo), fornitore: data.fornitore || "", note: data.note || "", attId: a.attId, fileName: a.fileName, fileType: a.fileType, size: a.size, dataUrl: a.dataUrl };
        if (id) { var i = db().maintenance.findIndex(function (x) { return x.id === id; }); if (i >= 0) db().maintenance[i] = rec; else db().maintenance.push(rec); } else db().maintenance.push(rec);
        V.state.casaProp = data.propertyId; VF.save(); UI.closeModal(); V.render(); UI.toast(id ? "Manutenzione aggiornata." : "Manutenzione aggiunta.");
      }
    });
  };
  V.markMaintenanceDone = function (id) {
    var m = V.findRecord(db().maintenance, id); if (!m) return;
    var interval = m.prossimaScadenza ? Math.max(1, U.monthsBetween(m.data, m.prossimaScadenza)) : 12;
    m.data = U.todayISO(); m.prossimaScadenza = U.addMonthsISO(m.data, interval);
    VF.save(); V.render(); UI.toast("Manutenzione registrata. Prossima scadenza: " + U.fmtDate(m.prossimaScadenza) + ".");
  };
  V.deleteMaintenance = function (id) { V.deleteRecord(function () { return db().maintenance; }, id, "questa manutenzione"); };
  V.openHomeGuaranteeUpload = function () {
    UI.openUpload({
      kind: "guarantee",
      title: "Carica garanzia",
      sub: "Scontrino, manuale o certificato: riconosco elettrodomestico, marca, acquisto e scadenza garanzia e salvo subito.",
      heading: "Carica la garanzia",
      icon: "shield",
      idle: "Seleziona il file: compilo elettrodomestico, marca, data acquisto, mesi e scadenza garanzia e salvo subito.",
      manualFn: function () { V.openHomeGuaranteeForm(); },
      editFn: function (id) { V.openHomeGuaranteeForm(id); },
      save: function (ps, res) {
        var a = V.attFields(res.att);
        var mesi = ps.mesiGaranzia || 24;
        var scad = ps.scadenzaGaranzia || (ps.dataAcquisto ? U.addMonthsISO(ps.dataAcquisto, mesi) : "");
        var rec = {
          id: U.uid(), propertyId: V.state.casaProp || (db().properties[0] || {}).id || "",
          elettrodomestico: ps.elettrodomestico || "Elettrodomestico", marca: ps.marca || "", dataAcquisto: ps.dataAcquisto || "",
          mesiGaranzia: mesi, scadenzaGaranzia: scad, note: ps.note || "",
          attId: a.attId, fileName: a.fileName, fileType: a.fileType, size: a.size, dataUrl: a.dataUrl
        };
        db().homeGuarantees.push(rec);
        VF.save(); V.render();
        UI.toast("Garanzia per " + rec.elettrodomestico + " salvata automaticamente.");
        var parts = [rec.elettrodomestico];
        if (rec.marca) parts.push(rec.marca);
        if (rec.dataAcquisto) parts.push("acquisto " + U.fmtDate(rec.dataAcquisto));
        if (rec.scadenzaGaranzia) parts.push("scadenza " + U.fmtDate(rec.scadenzaGaranzia));
        return { rec: rec, headline: "Garanzia salvata automaticamente", summary: parts.join(" · ") };
      }
    });
  };
  V.openHomeGuaranteeForm = function (id) {
    var existing = id ? V.findRecord(db().homeGuarantees, id) : null;
    var pending = !id ? UI.takeUploadFallback("guarantee") : null;
    var pre = pending && pending.parsed ? pending.parsed : {};
    var g = existing || Object.assign({ propertyId: V.state.casaProp, elettrodomestico: "", marca: "", dataAcquisto: "", mesiGaranzia: 24, scadenzaGaranzia: "", note: "", attId: "", fileName: "", fileType: "", size: 0, dataUrl: "" }, pre);
    if (pending && pending.att) g = Object.assign({}, g, V.attFields(pending.att));
    var attach = pending && pending.att ? pending.att : null;
    var propOpts = db().properties.map(function (p) { return { value: p.id, label: p.nome }; });
    var fields = [
      { name: "propertyId", label: "Immobile", type: "select", options: propOpts, value: g.propertyId },
      { name: "elettrodomestico", label: "Elettrodomestico *", value: g.elettrodomestico, required: true, placeholder: "Es. Lavatrice" },
      { name: "marca", label: "Marca", value: g.marca || "" },
      { name: "dataAcquisto", label: "Data acquisto", type: "date", value: g.dataAcquisto || "" },
      { name: "mesiGaranzia", label: "Garanzia (mesi)", type: "number", min: 0, value: g.mesiGaranzia == null ? 24 : g.mesiGaranzia },
      { name: "scadenzaGaranzia", label: "Scadenza garanzia", type: "date", value: g.scadenzaGaranzia || "" },
      { name: "note", label: "Note", type: "textarea", value: g.note || "", full: true, rows: 2 },
      { name: "allegato", label: "Scontrino o certificato", type: "file", accept: "application/pdf,image/*", full: true, currentName: g.fileName || "", hint: "Max 2,5 MB · carica un file per compilare i campi", onchange: "VF.ui.autoFillForm(this,'guarantee')" }
    ];
    UI.openForm({
      title: id ? "Modifica garanzia" : "Nuova garanzia", sub: "Tieni sotto controllo la copertura degli elettrodomestici.", fields: fields, submitLabel: id ? "Salva modifiche" : "Aggiungi garanzia",
      topHTML: '<div id="vfFormDetect" class="detect-box">' + UI.ico("spark") + " Carica uno scontrino o un certificato: compilo i campi automaticamente. Puoi sempre correggerli prima di salvare.</div>",
      onSubmit: function (data) {
        var a = V.attachmentMeta(existing || attach, data.allegato);
        var scad = data.scadenzaGaranzia || (data.dataAcquisto && data.mesiGaranzia ? U.addMonthsISO(data.dataAcquisto, U.num(data.mesiGaranzia)) : "");
        var rec = { id: id || U.uid(), propertyId: data.propertyId, elettrodomestico: data.elettrodomestico, marca: data.marca || "", dataAcquisto: data.dataAcquisto || "", mesiGaranzia: data.mesiGaranzia == null ? 24 : data.mesiGaranzia, scadenzaGaranzia: scad, note: data.note || "", attId: a.attId, fileName: a.fileName, fileType: a.fileType, size: a.size, dataUrl: a.dataUrl };
        if (id) { var i = db().homeGuarantees.findIndex(function (x) { return x.id === id; }); if (i >= 0) db().homeGuarantees[i] = rec; else db().homeGuarantees.push(rec); } else db().homeGuarantees.push(rec);
        V.state.casaProp = data.propertyId; VF.save(); UI.closeModal(); V.render(); UI.toast(id ? "Garanzia aggiornata." : "Garanzia aggiunta.");
      }
    });
  };
  V.deleteHomeGuarantee = function (id) { V.deleteRecord(function () { return db().homeGuarantees; }, id, "questa garanzia"); };
  V.openHomeDocUpload = function () {
    UI.openUpload({
      kind: "homedoc",
      title: "Carica documento casa",
      sub: "Atto, contratto, planimetria, APE o assicurazione: riconosco tipo, titolo, data e scadenza e salvo subito.",
      heading: "Carica il documento immobiliare",
      icon: "folder",
      idle: "Seleziona il file: compilo tipo, titolo, data, scadenza e note e salvo subito il documento.",
      manualFn: function () { V.openHomeDocForm(); },
      editFn: function (id) { V.openHomeDocForm(id); },
      save: function (ps, res) {
        var a = V.attFields(res.att);
        var rec = {
          id: U.uid(), propertyId: V.state.casaProp || (db().properties[0] || {}).id || "",
          titolo: ps.titolo || "Documento casa", tipo: ps.tipo || "Altro", data: ps.data || U.todayISO(), scadenza: ps.scadenza || "",
          note: ps.note || "", attId: a.attId, fileName: a.fileName, fileType: a.fileType, size: a.size, dataUrl: a.dataUrl
        };
        db().homeDocs.push(rec);
        VF.save(); V.render();
        UI.toast("Documento casa \"" + rec.titolo + "\" salvato automaticamente.");
        var parts = [rec.titolo, rec.tipo];
        if (rec.scadenza) parts.push("scadenza " + U.fmtDate(rec.scadenza));
        return { rec: rec, headline: "Documento casa salvato automaticamente", summary: parts.join(" · ") };
      }
    });
  };
  V.openHomeDocForm = function (id) {
    var existing = id ? V.findRecord(db().homeDocs, id) : null;
    var pending = !id ? UI.takeUploadFallback("homedoc") : null;
    var pre = pending && pending.parsed ? pending.parsed : {};
    var x = existing || Object.assign({ propertyId: V.state.casaProp, titolo: "", tipo: "Atto", data: U.todayISO(), scadenza: "", note: "", attId: "", fileName: "", fileType: "", size: 0, dataUrl: "" }, pre);
    if (pending && pending.att) x = Object.assign({}, x, V.attFields(pending.att));
    var attach = pending && pending.att ? pending.att : null;
    var propOpts = db().properties.map(function (p) { return { value: p.id, label: p.nome }; });
    var fields = [
      { name: "propertyId", label: "Immobile", type: "select", options: propOpts, value: x.propertyId },
      { name: "titolo", label: "Titolo *", value: x.titolo, required: true, placeholder: "Es. Atto di compravendita" },
      { name: "tipo", label: "Tipo", type: "select", options: ["Atto", "Contratto", "Planimetria", "Certificato", "APE", "Assicurazione", "Altro"], value: x.tipo },
      { name: "data", label: "Data documento", type: "date", value: x.data || "" },
      { name: "scadenza", label: "Scadenza", type: "date", value: x.scadenza || "" },
      { name: "note", label: "Note", type: "textarea", value: x.note || "", full: true, rows: 2 },
      { name: "allegato", label: "File PDF o immagine", type: "file", accept: "application/pdf,image/*", full: true, currentName: x.fileName || "", hint: "Max 2,5 MB · carica un file per compilare i campi", onchange: "VF.ui.autoFillForm(this,'homedoc')" }
    ];
    UI.openForm({
      title: id ? "Modifica documento casa" : "Nuovo documento casa", sub: "Atti, contratti e planimetrie dell'immobile.", fields: fields, wide: true, submitLabel: id ? "Salva modifiche" : "Aggiungi documento",
      topHTML: '<div id="vfFormDetect" class="detect-box">' + UI.ico("spark") + " Carica un PDF o una foto: compilo i campi automaticamente. Puoi sempre correggerli prima di salvare.</div>",
      onSubmit: function (data) {
        var a = V.attachmentMeta(existing || attach, data.allegato);
        var rec = { id: id || U.uid(), propertyId: data.propertyId, titolo: data.titolo, tipo: data.tipo, data: data.data || "", scadenza: data.scadenza || "", note: data.note || "", attId: a.attId, fileName: a.fileName, fileType: a.fileType, size: a.size, dataUrl: a.dataUrl };
        if (id) { var i = db().homeDocs.findIndex(function (y) { return y.id === id; }); if (i >= 0) db().homeDocs[i] = rec; else db().homeDocs.push(rec); } else db().homeDocs.push(rec);
        V.state.casaProp = data.propertyId; VF.save(); UI.closeModal(); V.render(); UI.toast(id ? "Documento casa aggiornato." : "Documento casa aggiunto.");
      }
    });
  };
  V.deleteHomeDoc = function (id) { V.deleteRecord(function () { return db().homeDocs; }, id, "questo documento casa"); };
  V.openHomeAttachment = function (type, id) {
    var rec = type === "bill" ? V.findRecord(db().bills, id) : type === "maintenance" ? V.findRecord(db().maintenance, id) : type === "guarantee" ? V.findRecord(db().homeGuarantees, id) : V.findRecord(db().homeDocs, id);
    if (rec) V.openAttachment({ attId: rec.attId || "", dataUrl: rec.dataUrl || "", fileName: rec.fileName || "", fileType: rec.fileType || "", size: rec.size || 0 });
  };
})();
