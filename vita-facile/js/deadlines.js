/* VitaFacile — motore unico delle scadenze e del calendario */
(function () {
  "use strict";
  var VF = (window.VF = window.VF || {});
  var U = VF.util;
  var D = {};
  var CAT = {
    Casa: { icon: "home", scope: "casa" }, Fisco: { icon: "tax", scope: "fisco" },
    Documenti: { icon: "folder", scope: "documenti" }, Salute: { icon: "heart", scope: "salute" },
    Famiglia: { icon: "users", scope: "famiglia" }, Lavoro: { icon: "work", scope: "lavoro" },
    Finanze: { icon: "wallet", scope: "finanze" }, Acquisti: { icon: "bag", scope: "acquisti" },
    Garage: { icon: "car", scope: "garage" }, Altro: { icon: "calendar", scope: "calendario" }
  };
  D.categories = ["Casa", "Fisco", "Documenti", "Salute", "Famiglia", "Lavoro", "Finanze", "Acquisti", "Garage", "Altro"];
  D.scopeForCategory = function (cat) { return (CAT[cat] && CAT[cat].scope) || "calendario"; };
  D.iconForCategory = function (cat) { return (CAT[cat] && CAT[cat].icon) || "calendar"; };
  D.priorityRank = { alta: 3, media: 2, bassa: 1 };
  D.status = function (days, completata) {
    if (completata) return { key: "completata", label: "Completata", pill: "ok" };
    if (days == null) return { key: "programmata", label: "Programmata", pill: "neutral" };
    if (days < 0) return { key: "scaduta", label: "Scaduta", pill: "expired" };
    if (days <= 30) return { key: "imminente", label: "Imminente", pill: days <= 7 ? "urgent" : "warn" };
    return { key: "programmata", label: "Programmata", pill: "neutral" };
  };
  D.daysLabel = function (days, completata) {
    if (completata) return "Completata";
    return VF.charts.fmtDays(days);
  };
  function baseItem(o) {
    var days = U.daysUntil(o.data);
    var st = D.status(days, o.completata);
    return Object.assign({
      id: U.uid(), scope: "calendario", source: "manuale", sourceLabel: "Calendario", sourceView: "calendario",
      titolo: "", categoria: "Altro", icon: "calendar", data: "", dataOriginale: "", importo: null,
      priorita: "media", promemoria: 7, note: "", completata: false, editable: false
    }, o, { days: days, status: st });
  }
  function applyOverride(item) {
    var ov = VF.db().deadlineOverrides[item.id];
    if (ov) {
      if (ov.done) { item.completata = true; item.doneIl = ov.doneIl || ""; }
      if (ov.postponedTo) { item.data = ov.postponedTo; item.posticipata = true; }
    }
    item.days = U.daysUntil(item.data);
    item.status = D.status(item.days, item.completata);
    return item;
  }
  function garageData() { return VF.store.readGarage(); }

  D.collect = function (opts) {
    opts = opts || {};
    var db = VF.db(), items = [];
    /* manuali */
    db.deadlines.forEach(function (x) {
      var scope = D.scopeForCategory(x.categoria);
      items.push(baseItem({
        id: x.id, source: "manuale", sourceLabel: "Calendario", sourceView: "calendario", editable: true,
        scope: scope, titolo: x.titolo, categoria: x.categoria || "Altro", icon: D.iconForCategory(x.categoria),
        data: x.data, dataOriginale: x.data, importo: x.importo, priorita: x.priorita || "media",
        promemoria: x.promemoria == null ? 7 : x.promemoria, note: x.note || "", completata: !!x.completata,
        fileName: x.fileName || "", fileType: x.fileType || "", dataUrl: x.dataUrl || "",
        manualId: x.id
      }));
    });
    /* documenti personali */
    db.documents.forEach(function (x) {
      if (!x.dataScadenza || x.derived) return;
      items.push(baseItem({ id: "doc-" + x.id, source: "documento", sourceLabel: "Documenti personali", sourceView: "documenti", scope: "documenti", titolo: "Documento: " + x.nome, categoria: "Documenti", icon: "folder", data: x.dataScadenza, importo: null, priorita: "media", note: x.tipologia + (x.ente ? " · " + x.ente : "") }));
    });
    /* lavoro */
    if (db.work && db.work.dataFineContratto) {
      items.push(baseItem({ id: "work-contract", source: "lavoro", sourceLabel: "Lavoro", sourceView: "lavoro", scope: "lavoro", titolo: "Scadenza contratto di lavoro", categoria: "Lavoro", icon: "work", data: db.work.dataFineContratto, priorita: "alta", note: db.work.azienda }));
    }
    /* fisco */
    db.taxDocs.forEach(function (x) {
      if (!x.scadenza) return;
      items.push(baseItem({ id: "tax-" + x.id, source: "fisco", sourceLabel: "Fisco", sourceView: "fisco", scope: "fisco", titolo: x.titolo, categoria: "Fisco", icon: "tax", data: x.scadenza, importo: x.imposte || null, priorita: "alta", note: x.tipo + " · " + x.anno }));
    });
    /* casa */
    db.properties.forEach(function (p) {
      if (p.dataFine) items.push(baseItem({ id: "prop-" + p.id + "-fine", source: "casa", sourceLabel: "Casa", sourceView: "casa", scope: "casa", titolo: "Scadenza contratto — " + p.nome, categoria: "Casa", icon: "home", data: p.dataFine, priorita: "alta", note: p.regime + " · " + p.indirizzo }));
    });
    db.bills.forEach(function (b) {
      if (!b.scadenza || b.pagato) return;
      var p = db.properties.filter(function (x) { return x.id === b.propertyId; })[0];
      items.push(baseItem({ id: "bill-" + b.id, source: "bolletta", sourceLabel: "Casa", sourceView: "casa", scope: "casa", titolo: "Bolletta " + b.tipo + (p ? " — " + p.nome : ""), categoria: "Casa", icon: b.tipo === "Luce" ? "bulb" : b.tipo === "Gas" ? "flame" : b.tipo === "Acqua" ? "droplet" : "home", data: b.scadenza, importo: b.importo, priorita: "media", note: "Bolletta non pagata" }));
    });
    db.maintenance.forEach(function (m) {
      if (!m.prossimaScadenza) return;
      var p = db.properties.filter(function (x) { return x.id === m.propertyId; })[0];
      items.push(baseItem({ id: "mnt-" + m.id, source: "manutenzione", sourceLabel: "Casa", sourceView: "casa", scope: "casa", titolo: "Manutenzione: " + m.titolo, categoria: "Casa", icon: "wrench", data: m.prossimaScadenza, priorita: "media", note: (p ? p.nome : "") + (m.fornitore ? " · " + m.fornitore : "") }));
    });
    db.homeGuarantees.forEach(function (g) {
      if (!g.scadenzaGaranzia) return;
      items.push(baseItem({ id: "hg-" + g.id, source: "garanzia-casa", sourceLabel: "Casa", sourceView: "casa", scope: "casa", titolo: "Garanzia " + g.elettrodomestico, categoria: "Casa", icon: "shield", data: g.scadenzaGaranzia, priorita: "bassa", note: g.marca || "" }));
    });
    db.homeDocs.forEach(function (x) {
      if (!x.scadenza) return;
      items.push(baseItem({ id: "hd-" + x.id, source: "documento-casa", sourceLabel: "Casa", sourceView: "casa", scope: "casa", titolo: "Documento casa: " + x.titolo, categoria: "Casa", icon: "file", data: x.scadenza, priorita: "media", note: x.tipo || "" }));
    });
    /* finanze */
    (db.finances.loans || []).forEach(function (l) {
      if (l.attivo === false || !l.prossimaRata) return;
      items.push(baseItem({ id: "loan-" + l.id, source: "prestito", sourceLabel: "Finanze", sourceView: "finanze", scope: "finanze", titolo: "Rata " + l.nome, categoria: "Finanze", icon: "card", data: l.prossimaRata, importo: l.rata, priorita: "alta", note: "Rata mensile" }));
    });
    (db.finances.subscriptions || []).forEach(function (s) {
      if (s.attiva === false || !s.rinnovo) return;
      items.push(baseItem({ id: "sub-" + s.id, source: "abbonamento", sourceLabel: "Finanze", sourceView: "finanze", scope: "finanze", titolo: "Rinnovo " + s.nome, categoria: "Finanze", icon: "repeat", data: s.rinnovo, importo: s.importo, priorita: "bassa", note: "Abbonamento " + s.cadenza }));
    });
    /* salute */
    db.health.forEach(function (x) {
      if (!x.scadenza) return;
      items.push(baseItem({ id: "he-" + x.id, source: "salute", sourceLabel: "Salute", sourceView: "salute", scope: "salute", titolo: x.titolo, categoria: "Salute", icon: x.tipo === "Farmaco" ? "pill" : "heart", data: x.scadenza, importo: x.importo || null, priorita: "media", note: x.tipo + (x.struttura ? " · " + x.struttura : "") }));
    });
    /* famiglia: eventi di tipo Scadenza */
    (db.family.events || []).forEach(function (e) {
      if (e.tipo !== "Scadenza" || !e.data) return;
      var m = (db.family.members || []).filter(function (x) { return x.id === e.memberId; })[0];
      items.push(baseItem({ id: "fe-" + e.id, source: "famiglia", sourceLabel: "Famiglia", sourceView: "famiglia", scope: "famiglia", titolo: e.titolo, categoria: "Famiglia", icon: "users", data: e.data, importo: e.importo, priorita: "media", promemoria: e.promemoria, note: m ? m.nome : "" }));
    });
    /* acquisti */
    db.purchases.forEach(function (x) {
      if (!x.scadenzaGaranzia) return;
      items.push(baseItem({ id: "pur-" + x.id, source: "garanzia", sourceLabel: "Acquisti", sourceView: "acquisti", scope: "acquisti", titolo: "Garanzia " + x.nome, categoria: "Acquisti", icon: "bag", data: x.scadenzaGaranzia, priorita: "bassa", note: x.marca + (x.modello ? " " + x.modello : "") }));
    });
    /* garage */
    var g = garageData();
    if (g && Array.isArray(g.vehicles)) {
      var fields = [
        { key: "assicurazione", label: "Assicurazione RC", field: "scadAssicurazione", icon: "shield" },
        { key: "revisione", label: "Revisione", field: "scadRevisione", icon: "check" },
        { key: "bollo", label: "Bollo auto", field: "scadBollo", icon: "euro" },
        { key: "tagliando", label: "Tagliando", field: "scadTagliando", icon: "wrench" }
      ];
      g.vehicles.forEach(function (v) {
        fields.forEach(function (f) {
          if (!v[f.field]) return;
          items.push(baseItem({ id: "garage-" + v.id + "-" + f.key, source: "garage", sourceLabel: "Garage Manager Pro", sourceView: "garage", scope: "garage", titolo: f.label + " — " + v.marca + " " + v.nome, categoria: "Garage", icon: f.icon, data: v[f.field], importo: f.key === "bollo" ? v.bolloImporto || null : null, priorita: f.key === "assicurazione" ? "alta" : "media", note: v.targa || "" }));
        });
      });
      (g.documents || []).forEach(function (doc) {
        if (!doc.scadenza) return;
        var v = g.vehicles.filter(function (x) { return x.id === doc.vehicleId; })[0];
        items.push(baseItem({ id: "garage-doc-" + doc.id, source: "garage", sourceLabel: "Garage Manager Pro", sourceView: "garage", scope: "garage", titolo: "Documento auto: " + doc.titolo, categoria: "Garage", icon: "file", data: doc.scadenza, priorita: "media", note: v ? v.marca + " " + v.nome : "" }));
      });
      var pt = g.patente;
      if (pt && pt.scadenza) {
        items.push(baseItem({ id: "garage-patente", source: "garage", sourceLabel: "Garage Manager Pro", sourceView: "garage", scope: "garage", titolo: "Scadenza patente di guida", categoria: "Garage", icon: "id", data: pt.scadenza, priorita: "alta", note: (pt.numero ? "Patente n. " + pt.numero : "") + (pt.note ? (pt.numero ? " · " : "") + pt.note : "") }));
      }
    }
    items = items.map(applyOverride);
    if (opts.scopes && opts.scopes.length) items = items.filter(function (i) { return opts.scopes.indexOf(i.scope) >= 0; });
    if (opts.hideCompleted) items = items.filter(function (i) { return !i.completata; });
    items.sort(function (a, b) {
      if (a.completata !== b.completata) return a.completata ? 1 : -1;
      var da = a.days == null ? 99999 : a.days, db2 = b.days == null ? 99999 : b.days;
      if (da !== db2) return da - db2;
      return (D.priorityRank[b.priorita] || 0) - (D.priorityRank[a.priorita] || 0);
    });
    return items;
  };
  D.upcoming = function (limit, opts) {
    var arr = D.collect(Object.assign({ hideCompleted: true }, opts || {}));
    return limit ? arr.slice(0, limit) : arr;
  };
  D.alerts = function (daysBefore) {
    var d = daysBefore == null ? (VF.db().settings.notifications.daysBefore || 15) : daysBefore;
    return D.collect({ hideCompleted: true }).filter(function (i) { return i.days != null && i.days <= d; });
  };
  D.urgentCount = function () { return D.alerts().length; };
  D.find = function (id) {
    var all = D.collect();
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    return null;
  };
  D.complete = function (id, done) {
    var db = VF.db(), item = D.find(id);
    if (!item) return false;
    if (item.source === "famiglia") {
      var ev = (db.family.events || []).filter(function (x) { return "fe-" + x.id === id; })[0];
      if (ev) ev.completato = !!done;
      VF.save(); return true;
    }
    if (item.editable && item.manualId) {
      var rec = db.deadlines.filter(function (x) { return x.id === item.manualId; })[0];
      if (rec) { rec.completata = !!done; if (done) rec.completatoIl = U.todayISO(); }
    } else {
      var ov = db.deadlineOverrides[id] || {};
      if (done) { ov.done = true; ov.doneIl = U.todayISO(); } else { delete ov.done; delete ov.doneIl; }
      if (Object.keys(ov).length) db.deadlineOverrides[id] = ov; else delete db.deadlineOverrides[id];
    }
    VF.save(); return true;
  };
  D.postpone = function (id, days) {
    var db = VF.db(), item = D.find(id);
    if (!item) return false;
    if (item.source === "famiglia") {
      var ev = (db.family.events || []).filter(function (x) { return "fe-" + x.id === id; })[0];
      if (ev) { ev.data = U.addDaysISO(ev.data, days); ev.completato = false; }
      VF.save(); return true;
    }
    if (item.editable && item.manualId) {
      var rec = db.deadlines.filter(function (x) { return x.id === item.manualId; })[0];
      if (rec) { rec.data = U.addDaysISO(rec.data, days); rec.completata = false; }
    } else {
      var ov = db.deadlineOverrides[id] || {};
      var from = ov.postponedTo || item.data;
      ov.postponedTo = U.addDaysISO(from, days);
      delete ov.done; delete ov.doneIl;
      db.deadlineOverrides[id] = ov;
    }
    VF.save(); return true;
  };
  D.familyEvents = function (memberId) {
    var db = VF.db();
    return (db.family.events || []).filter(function (e) { return !memberId || e.memberId === memberId; }).slice().sort(function (a, b) {
      return a.data < b.data ? -1 : a.data > b.data ? 1 : 0;
    });
  };
  D.healthAppointments = function () {
    return (VF.db().health || []).filter(function (h) { return h.tipo === "Appuntamento" && h.data; });
  };
  D.calendarItemsForDate = function (iso) {
    var out = [];
    D.collect().forEach(function (i) { if (i.data === iso) out.push(Object.assign({ kind: "deadline" }, i)); });
    D.familyEvents().forEach(function (e) {
      if (e.data !== iso) return;
      if (e.tipo === "Scadenza") return; /* già inclusa da D.collect come scadenza */
      var m = (VF.db().family.members || []).filter(function (x) { return x.id === e.memberId; })[0];
      out.push({ kind: "family", id: "ev-" + e.id, titolo: e.titolo, categoria: "Famiglia", icon: e.tipo === "Scuola" ? "grad" : e.tipo === "Spesa condivisa" ? "wallet" : "users", data: e.data, ora: e.ora || "", importo: e.importo, note: e.note || "", sourceLabel: "Famiglia" + (m ? " · " + m.nome : ""), event: e, scope: "famiglia" });
    });
    D.healthAppointments().forEach(function (h) {
      if (h.data !== iso) return;
      out.push({ kind: "health", id: "he-app-" + h.id, titolo: h.titolo, categoria: "Salute", icon: "heart", data: h.data, ora: "", importo: h.importo, note: h.note || "", sourceLabel: "Salute · " + (h.struttura || ""), record: h, scope: "salute" });
    });
    out.sort(function (a, b) { return (a.ora || "99:99") < (b.ora || "99:99") ? -1 : 1; });
    return out;
  };
  D.calendarItemsInRange = function (fromISO, toISO) {
    var map = {}, d = fromISO;
    while (d <= toISO) { map[d] = D.calendarItemsForDate(d); d = U.addDaysISO(d, 1); }
    return map;
  };
  VF.deadlines = D;
})();
