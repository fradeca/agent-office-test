/* VitaFacile — collegamenti automatici tra sezioni (inserisci una volta, compare ovunque)
   Genera in modo idempotente documenti e movimenti derivati da Garage, Casa, Salute,
   Famiglia, Acquisti, Lavoro e Fisco. Le voci di origine restano l'unica fonte di verità. */
(function () {
  "use strict";
  var VF = (window.VF = window.VF || {});
  var U = VF.util;
  var S = { _running: false };

  function db() { return VF.db(); }
  function garage() { var g = VF.store.readGarage(); return g || null; }
  function money(v) { return Math.round(U.num(v) * 100) / 100; }
  function hasFile(x) { return !!(x && (x.attId || x.fileName || (typeof x.dataUrl === "string" && /^data:/i.test(x.dataUrl)))); }
  function attMeta(x, dataUrl) {
    x = x || {};
    return { attId: typeof x.attId === "string" ? x.attId : "", fileName: x.fileName || "", fileType: x.fileType || "", size: Number(x.size) || 0, dataUrl: dataUrl || "" };
  }
  function safeId(prefix, id) { return prefix + String(id == null ? "" : id).replace(/[^a-zA-Z0-9_-]/g, "-"); }
  function mvId(sourceKey) { return "sd-mv-" + String(sourceKey).replace(/[^a-zA-Z0-9_-]+/g, "-"); }

  function vehicleLabel(g, vid) {
    var v = ((g && g.vehicles) || []).filter(function (x) { return x.id === vid; })[0];
    if (!v) return "Veicolo";
    return [v.marca, v.nome].filter(Boolean).join(" ") || "Veicolo";
  }

  function garageDocTipo(t) {
    t = String(t || "");
    if (/assicurazione|polizza/i.test(t)) return "Polizza";
    if (/fattura|ricevuta/i.test(t)) return "Ricevuta/Fattura";
    if (/contratto/i.test(t)) return "Contratto";
    if (/certificat/i.test(t)) return "Certificato";
    return "Altro";
  }
  function homeDocTipo(t) {
    t = String(t || "");
    if (/assicurazione/i.test(t)) return "Polizza";
    if (/contratto|atto/i.test(t)) return "Contratto";
    if (/certificato/i.test(t)) return "Certificato";
    if (/ricevuta|fattura/i.test(t)) return "Ricevuta/Fattura";
    return "Altro";
  }
  function taxDocTipo(t) {
    t = String(t || "");
    if (/f24|ricevuta/i.test(t)) return "Ricevuta/Fattura";
    if (/730|certificazione|spese/i.test(t)) return "Certificato";
    if (/contratto/i.test(t)) return "Contratto";
    return "Altro";
  }
  function healthDocTipo(t) {
    t = String(t || "");
    if (/referto|esami/i.test(t)) return "Referto";
    if (/certificato|vaccinazione/i.test(t)) return "Certificato";
    return "Altro";
  }
  function purchaseCategory(cat) {
    cat = String(cat || "");
    if (/elettrodomestici|casa/i.test(cat)) return "Casa";
    if (/auto|moto/i.test(cat)) return "Trasporti";
    if (/sport|elettronica|informatica|telefonia/i.test(cat)) return "Svago";
    return "Altro";
  }
  function billCategory(tipo) {
    return /luce|gas|acqua|internet|wifi|bollett|utenze/i.test(String(tipo || "")) ? "Bollette" : "Casa";
  }
  function familyCategory(titolo) {
    var t = String(titolo || "");
    if (/spesa|aliment|supermercato|mercato|frutta|verdura/i.test(t)) return "Alimentari";
    if (/cena|ristorante|pizza|bar|cinema|teatro|svago|gita/i.test(t)) return "Svago";
    if (/scuola|libri|materiale|iscrizione|universit|tassa/i.test(t)) return "Istruzione";
    if (/bollett|luce|gas|acqua|internet/i.test(t)) return "Bollette";
    if (/abbigliamento|scarpe|vestiti/i.test(t)) return "Abbigliamento";
    if (/salute|farmac|medic|visita/i.test(t)) return "Salute";
    return "Altro";
  }
  function billLabel(b, prop) { return "Bolletta " + (b.tipo || "utenza") + (prop ? " — " + prop.nome : ""); }

  /* ============================ DOCUMENTI DERIVATI ============================ */
  function buildDesiredDocs() {
    var d = db(), out = [];
    if (!d) return out;
    var g = garage();

    if (g) {
      (g.documents || []).forEach(function (x) {
        if (!x || !x.id) return;
        var vl = vehicleLabel(g, x.vehicleId);
        out.push({
          id: safeId("sd-gdoc-", x.id), derived: true,
          sourceType: "garage-document", sourceId: x.id, sourceKey: "garage:document:" + x.id,
          sourceLabel: "Garage", sourceView: "garage",
          nome: x.titolo || ("Documento " + (x.tipo || "auto")),
          tipologia: garageDocTipo(x.tipo), dataEmissione: x.data || "", dataScadenza: x.scadenza || "",
          ente: vl, note: "Da Garage · " + (x.tipo || "Documento") + (x.importo ? " · " + U.eur(x.importo) : "") + (x.note ? " · " + x.note : ""),
          memberId: "", attId: x.attId || "", fileName: x.fileName || "", fileType: x.fileType || "", size: Number(x.size) || 0, dataUrl: "",
          createdAt: x.data || U.todayISO()
        });
      });
    }

    (d.health || []).forEach(function (h) {
      if (!h || !h.id || !hasFile(h)) return;
      out.push({
        id: safeId("sd-health-", h.id), derived: true,
        sourceType: "health", sourceId: h.id, sourceKey: "health:" + h.id,
        sourceLabel: "Salute", sourceView: "salute",
        nome: h.titolo || ("Documento " + (h.tipo || "sanitario")),
        tipologia: healthDocTipo(h.tipo), dataEmissione: h.data || "", dataScadenza: h.scadenza || "",
        ente: h.struttura || "", note: "Da Salute · " + (h.tipo || "Voce sanitaria") + (h.importo ? " · " + U.eur(h.importo) : ""),
        memberId: "", attId: h.attId || "", fileName: h.fileName || "", fileType: h.fileType || "", size: Number(h.size) || 0, dataUrl: "",
        createdAt: h.data || U.todayISO()
      });
    });

    (d.purchases || []).forEach(function (p) {
      if (!p || !p.id || !hasFile(p)) return;
      out.push({
        id: safeId("sd-purchase-", p.id), derived: true,
        sourceType: "purchase", sourceId: p.id, sourceKey: "purchase:" + p.id,
        sourceLabel: "Acquisti", sourceView: "acquisti",
        nome: "Scontrino — " + (p.nome || "prodotto"),
        tipologia: "Ricevuta/Fattura", dataEmissione: p.dataAcquisto || "", dataScadenza: p.scadenzaGaranzia || "",
        ente: p.negozio || "", note: "Da Acquisti · " + (p.marca ? p.marca + " " : "") + (p.modello || "") + (p.prezzo ? " · " + U.eur(p.prezzo) : ""),
        memberId: "", attId: p.attId || "", fileName: p.fileName || "", fileType: p.fileType || "", size: Number(p.size) || 0, dataUrl: "",
        createdAt: p.dataAcquisto || U.todayISO()
      });
    });

    (d.payslips || []).forEach(function (p) {
      if (!p || !p.id || !hasFile(p)) return;
      var key = p.anno + "-" + String(p.mese).padStart(2, "0");
      var date = U.monthDayISO(key, 31);
      out.push({
        id: safeId("sd-payslip-", p.id), derived: true,
        sourceType: "payslip", sourceId: p.id, sourceKey: "payslip:" + p.id,
        sourceLabel: "Lavoro", sourceView: "lavoro",
        nome: "Busta paga " + U.monthLabel(key, true),
        tipologia: "Busta paga", dataEmissione: date, dataScadenza: "",
        ente: (d.work && d.work.azienda) || "", note: "Da Lavoro · netto " + U.eur(p.netto) + " · lordo " + U.eur(p.lordo),
        memberId: "", attId: p.attId || "", fileName: p.fileName || "", fileType: p.fileType || "", size: Number(p.size) || 0, dataUrl: "",
        createdAt: date
      });
    });

    (d.taxDocs || []).forEach(function (x) {
      if (!x || !x.id || !hasFile(x)) return;
      out.push({
        id: safeId("sd-taxdoc-", x.id), derived: true,
        sourceType: "taxdoc", sourceId: x.id, sourceKey: "taxdoc:" + x.id,
        sourceLabel: "Fisco", sourceView: "fisco",
        nome: x.titolo || (x.tipo + " " + (x.anno || "")),
        tipologia: taxDocTipo(x.tipo), dataEmissione: x.data || "", dataScadenza: x.scadenza || "",
        ente: x.tipo || "", note: "Da Fisco · " + x.tipo + " · anno " + (x.anno || "—"),
        memberId: "", attId: x.attId || "", fileName: x.fileName || "", fileType: x.fileType || "", size: Number(x.size) || 0, dataUrl: "",
        createdAt: x.data || U.todayISO()
      });
    });

    (d.homeDocs || []).forEach(function (x) {
      if (!x || !x.id || !hasFile(x)) return;
      var prop = (d.properties || []).filter(function (p) { return p.id === x.propertyId; })[0];
      out.push({
        id: safeId("sd-homedoc-", x.id), derived: true,
        sourceType: "homedoc", sourceId: x.id, sourceKey: "homedoc:" + x.id,
        sourceLabel: "Casa", sourceView: "casa",
        nome: x.titolo || ("Documento " + (x.tipo || "casa")),
        tipologia: homeDocTipo(x.tipo), dataEmissione: x.data || "", dataScadenza: x.scadenza || "",
        ente: prop ? prop.nome : "", note: "Da Casa · " + (x.tipo || "Documento") + (x.note ? " · " + x.note : ""),
        memberId: "", attId: x.attId || "", fileName: x.fileName || "", fileType: x.fileType || "", size: Number(x.size) || 0, dataUrl: "",
        createdAt: x.data || U.todayISO()
      });
    });

    (d.bills || []).forEach(function (b) {
      if (!b || !b.id || !hasFile(b)) return;
      var prop = (d.properties || []).filter(function (p) { return p.id === b.propertyId; })[0];
      out.push({
        id: safeId("sd-bill-", b.id), derived: true,
        sourceType: "bill", sourceId: b.id, sourceKey: "bill:" + b.id,
        sourceLabel: "Casa", sourceView: "casa",
        nome: billLabel(b, prop), tipologia: "Ricevuta/Fattura",
        dataEmissione: b.data || "", dataScadenza: b.scadenza || "",
        ente: prop ? prop.nome : "", note: "Da Casa · Bolletta " + (b.periodo ? U.monthLabel(b.periodo, true) : "") + (b.pagato ? " · pagata" : " · da pagare"),
        memberId: "", attId: b.attId || "", fileName: b.fileName || "", fileType: b.fileType || "", size: Number(b.size) || 0, dataUrl: "",
        createdAt: b.data || U.todayISO()
      });
    });

    return out;
  }

  /* ============================ MOVIMENTI DERIVATI ============================ */
  function buildDesiredMovements() {
    var d = db(), out = [];
    if (!d) return out;
    function push(o) { out.push(o); }
    function mv(sourceType, sourceId, sourceKey, sourceLabel, sourceView, data, descrizione, categoria, importo, fissa, note, att) {
      var a = attMeta(att, "");
      push({
        id: mvId(sourceKey), derived: true,
        sourceType: sourceType, sourceId: sourceId, sourceKey: sourceKey,
        sourceLabel: sourceLabel, sourceView: sourceView,
        tipo: "uscita", data: data || U.todayISO(), descrizione: descrizione, categoria: categoria,
        importo: money(importo), fissa: !!fissa, metodo: "Altro", note: note,
        attId: a.attId, fileName: a.fileName, fileType: a.fileType, size: a.size, dataUrl: a.dataUrl
      });
    }

    var g = garage();
    if (g) {
      var spends = [];
      (g.interventions || []).forEach(function (x) {
        if (!x || !x.id) return;
        spends.push({ data: x.data, amount: money(x.costo) });
        var c = money(x.costo);
        if (c <= 0) return;
        mv("garage-intervention", x.id, "garage:intervention:" + x.id, "Garage", "garage", x.data,
          "Auto: " + (x.tipo ? x.tipo + " — " : "") + (x.descrizione || "Intervento"),
          "Trasporti", c, false,
          "Da Garage · " + vehicleLabel(g, x.vehicleId) + (x.officina ? " · " + x.officina : "") + (x.km ? " · " + Number(x.km).toLocaleString("it-IT") + " km" : ""),
          x);
      });
      (g.fuel || []).forEach(function (x) {
        if (!x || !x.id) return;
        spends.push({ data: x.data, amount: money(x.totale) });
        var t = money(x.totale);
        if (t <= 0) return;
        mv("garage-fuel", x.id, "garage:fuel:" + x.id, "Garage", "garage", x.data,
          "Auto: Rifornimento " + (x.litri ? x.litri + " l" : "") + (x.stazione ? " — " + x.stazione : ""),
          "Trasporti", t, false,
          "Da Garage · Carburante · " + vehicleLabel(g, x.vehicleId), x);
      });
      (g.expenses || []).forEach(function (x) {
        if (!x || !x.id) return;
        spends.push({ data: x.data, amount: money(x.importo) });
        var imp = money(x.importo);
        if (imp <= 0) return;
        mv("garage-expense", x.id, "garage:expense:" + x.id, "Garage", "garage", x.data,
          "Auto: " + (x.descrizione || x.categoria || "Spesa"),
          "Trasporti", imp, false,
          "Da Garage · " + (x.categoria || "Spesa") + " · " + vehicleLabel(g, x.vehicleId) + (x.note ? " · " + x.note : ""), x);
      });
      // Documenti del garage con importo non già registrato come intervento/spesa/rifornimento
      (g.documents || []).forEach(function (doc) {
        if (!doc || !doc.id) return;
        var imp = money(doc.importo);
        if (imp <= 0) return;
        var already = spends.some(function (s) { return s.data === doc.data && Math.abs(s.amount - imp) < 0.011; });
        if (already) return;
        mv("garage-document", doc.id, "garage:document:" + doc.id, "Garage", "garage", doc.data,
          "Auto: " + (doc.titolo || doc.tipo || "Documento"),
          "Trasporti", imp, false,
          "Da Garage · Documento " + (doc.tipo || "") + " · " + vehicleLabel(g, doc.vehicleId), doc);
      });
    }

    (d.health || []).forEach(function (h) {
      if (!h || !h.id) return;
      var imp = money(h.importo);
      if (imp <= 0) return;
      mv("health", h.id, "health:" + h.id, "Salute", "salute", h.data,
        "Salute: " + (h.titolo || h.tipo || "Spesa sanitaria"),
        "Salute", imp, false,
        "Da Salute · " + (h.tipo || "Spesa") + (h.struttura ? " · " + h.struttura : ""), h);
    });

    (d.bills || []).forEach(function (b) {
      if (!b || !b.id) return;
      var imp = money(b.importo);
      if (imp <= 0) return;
      var prop = (d.properties || []).filter(function (p) { return p.id === b.propertyId; })[0];
      mv("bill", b.id, "bill:" + b.id, "Casa", "casa", b.data,
        "Casa: " + (b.tipo || "Bolletta") + (prop ? " — " + prop.nome : "") + (b.periodo ? " · " + U.monthLabel(b.periodo, true) : ""),
        billCategory(b.tipo), imp, /condominio|tari/i.test(String(b.tipo || "")),
        "Da Casa · Bolletta " + (b.pagato ? "pagata" : "da pagare"), b);
    });

    (d.maintenance || []).forEach(function (m) {
      if (!m || !m.id) return;
      var costo = money(m.costo);
      if (costo <= 0) return;
      var prop = (d.properties || []).filter(function (p) { return p.id === m.propertyId; })[0];
      mv("maintenance", m.id, "maintenance:" + m.id, "Casa", "casa", m.data,
        "Casa: " + (m.titolo || "Manutenzione") + (prop ? " — " + prop.nome : ""),
        "Casa", costo, false,
        "Da Casa · Manutenzione" + (m.fornitore ? " · " + m.fornitore : ""), m);
    });

    (d.purchases || []).forEach(function (p) {
      if (!p || !p.id) return;
      var prezzo = money(p.prezzo);
      if (prezzo > 0) {
        mv("purchase", p.id, "purchase:" + p.id, "Acquisti", "acquisti", p.dataAcquisto,
          "Acquisti: " + (p.nome || "Prodotto") + (p.negozio ? " — " + p.negozio : ""),
          purchaseCategory(p.categoria), prezzo, false,
          "Da Acquisti · " + (p.categoria || "Prodotto") + (p.marca ? " · " + p.marca : ""), p);
      }
      (p.riparazioni || []).forEach(function (r) {
        if (!r || !r.id) return;
        var costo = money(r.costo);
        if (costo <= 0) return;
        mv("purchase-repair", p.id + ":" + r.id, "purchase-repair:" + p.id + ":" + r.id, "Acquisti", "acquisti", r.data,
          "Riparazione " + (p.nome || "prodotto") + ": " + (r.descrizione || "intervento"),
          purchaseCategory(p.categoria), costo, false,
          "Da Acquisti · Riparazione" + (p.negozio ? " · " + p.negozio : ""), p);
      });
    });

    (d.family && d.family.events || []).forEach(function (e) {
      if (!e || !e.id || e.tipo !== "Spesa condivisa") return;
      var imp = money(e.importo);
      if (imp <= 0) return;
      var member = (d.family.members || []).filter(function (m) { return m.id === e.memberId; })[0];
      mv("family-event", e.id, "family-event:" + e.id, "Famiglia", "famiglia", e.data,
        "Famiglia: " + (e.titolo || "Spesa condivisa") + (member ? " — " + member.nome : ""),
        familyCategory(e.titolo), imp, false,
        "Da Famiglia · Spesa condivisa" + (e.completato ? " · completata" : ""), e);
    });

    return out;
  }

  /* ============================ RICONCILIAZIONE ============================ */
  function reconcile(arr, desired) {
    var changed = false;
    var wanted = {};
    desired.forEach(function (d) { wanted[d.id] = true; });
    for (var i = arr.length - 1; i >= 0; i--) {
      var x = arr[i];
      if (x && x.derived && !wanted[x.id]) { arr.splice(i, 1); changed = true; }
    }
    desired.forEach(function (d) {
      var idx = -1;
      for (var j = 0; j < arr.length; j++) {
        if (arr[j] && arr[j].derived && arr[j].id === d.id) { idx = j; break; }
      }
      if (idx >= 0) {
        var old = arr[idx];
        var merged = Object.assign({}, old, d, { id: d.id, derived: true, createdAt: old.createdAt || d.createdAt });
        if (!merged.dataUrl && old.dataUrl && (old.attId === merged.attId || (!old.attId && !merged.attId))) merged.dataUrl = old.dataUrl;
        if (JSON.stringify(merged) !== JSON.stringify(old)) { arr[idx] = merged; changed = true; }
      } else {
        arr.push(d);
        changed = true;
      }
    });
    return changed;
  }

  S.run = function () {
    if (S._running) return false;
    var d = db();
    if (!d) return false;
    S._running = true;
    var changed = false;
    try {
      if (!Array.isArray(d.documents)) d.documents = [];
      if (!d.finances || !Array.isArray(d.finances.movements)) {
        if (!d.finances) d.finances = {};
        d.finances.movements = [];
      }
      if (reconcile(d.documents, buildDesiredDocs())) changed = true;
      if (reconcile(d.finances.movements, buildDesiredMovements())) changed = true;
    } catch (e) {
      if (window.console && console.warn) console.warn("VitaFacile sync:", e);
    }
    S._running = false;
    return changed;
  };

  S.attachmentFor = function (doc) {
    if (!doc) return { attId: "", fileName: "", fileType: "", size: 0, dataUrl: "" };
    if (!doc.derived) return attMeta(doc, doc.dataUrl || "");
    var d = db() || {}, src = null, g = garage();
    if (doc.sourceType === "garage-document") {
      src = ((g && g.documents) || []).filter(function (x) { return x.id === doc.sourceId; })[0] || null;
    } else if (doc.sourceType === "health") {
      src = (d.health || []).filter(function (x) { return x.id === doc.sourceId; })[0] || null;
    } else if (doc.sourceType === "purchase") {
      src = (d.purchases || []).filter(function (x) { return x.id === doc.sourceId; })[0] || null;
    } else if (doc.sourceType === "payslip") {
      src = (d.payslips || []).filter(function (x) { return x.id === doc.sourceId; })[0] || null;
    } else if (doc.sourceType === "taxdoc") {
      src = (d.taxDocs || []).filter(function (x) { return x.id === doc.sourceId; })[0] || null;
    } else if (doc.sourceType === "homedoc") {
      src = (d.homeDocs || []).filter(function (x) { return x.id === doc.sourceId; })[0] || null;
    } else if (doc.sourceType === "bill") {
      src = (d.bills || []).filter(function (x) { return x.id === doc.sourceId; })[0] || null;
    }
    if (!src) return attMeta(doc, doc.dataUrl || "");
    var fn = src.fileName || doc.fileName || "", ft = src.fileType || doc.fileType || "";
    if (!ft && fn) ft = /\.pdf$/i.test(fn) ? "application/pdf" : (/\.(jpe?g|png|webp|gif)$/i.test(fn) ? "image/*" : "");
    return {
      attId: src.attId || doc.attId || "",
      fileName: fn, fileType: ft,
      size: Number(src.size) || Number(doc.size) || 0,
      dataUrl: src.dataUrl || doc.dataUrl || ""
    };
  };

  S.linkedCounts = function () {
    var d = db() || {};
    var docs = (d.documents || []).filter(function (x) { return x.derived; });
    var moves = ((d.finances && d.finances.movements) || []).filter(function (x) { return x.derived; });
    var bySource = {};
    docs.concat(moves).forEach(function (x) { if (x.sourceLabel) bySource[x.sourceLabel] = (bySource[x.sourceLabel] || 0) + 1; });
    return { documents: docs.length, movements: moves.length, bySource: bySource };
  };

  VF.sync = S;
})();
