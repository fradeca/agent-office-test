/* VitaFacile — calcoli condivisi da viste e assistente AI */
(function () {
  "use strict";
  var VF = (window.VF = window.VF || {});
  var U = VF.util;
  var C = {};

  C.financeMonth = function (key, filter) {
    key = key || U.currentMonthKey();
    var db = VF.db();
    var mv = (db.finances.movements || []).filter(function (m) { return U.monthKey(m.data) === key; }).filter(function (m) { return !filter || filter(m); });
    var entrate = 0, uscite = 0, fisse = 0, variabili = 0, byCat = {};
    mv.forEach(function (m) {
      var v = U.num(m.importo);
      if (m.tipo === "entrata") entrate += v;
      else {
        uscite += v;
        if (m.fissa) fisse += v; else variabili += v;
        byCat[m.categoria || "Altro"] = (byCat[m.categoria || "Altro"] || 0) + v;
      }
    });
    var cats = Object.keys(byCat).map(function (k) { return { label: k, value: byCat[k] }; }).sort(function (a, b) { return b.value - a.value; });
    return { key: key, label: U.monthLabel(key, true), entrate: entrate, uscite: uscite, saldo: entrate - uscite, fisse: fisse, variabili: variabili, byCat: cats, count: mv.length, movements: mv };
  };
  C.financeMonths = function (n, endKey) {
    return U.lastMonthsKeys(n || 6, endKey).map(function (k) {
      var s = C.financeMonth(k);
      return { key: k, label: U.monthLabel(k), entrate: s.entrate, uscite: s.uscite, saldo: s.saldo };
    });
  };
  C.financeYear = function (year, filter) {
    year = year || new Date().getFullYear();
    var mv = (VF.db().finances.movements || []).filter(function (m) { return String(m.data).slice(0, 4) === String(year); }).filter(function (m) { return !filter || filter(m); });
    var entrate = 0, uscite = 0;
    mv.forEach(function (m) { if (m.tipo === "entrata") entrate += U.num(m.importo); else uscite += U.num(m.importo); });
    return { year: year, entrate: entrate, uscite: uscite, saldo: entrate - uscite, count: mv.length };
  };
  C.subMonthly = function (s) {
    var v = U.num(s.importo);
    if (s.cadenza === "annuale") return v / 12;
    if (s.cadenza === "semestrale") return v / 6;
    if (s.cadenza === "trimestrale") return v / 3;
    return v;
  };
  C.recurring = function () {
    var db = VF.db(), subs = (db.finances.subscriptions || []).filter(function (s) { return s.attiva !== false; });
    var loans = (db.finances.loans || []).filter(function (l) { return l.attivo !== false; });
    var subMonthly = subs.reduce(function (s, x) { return s + C.subMonthly(x); }, 0);
    var loanMonthly = loans.reduce(function (s, x) { return s + U.num(x.rata); }, 0);
    var houseMonthly = (db.properties || []).reduce(function (s, p) { return s + U.num(p.canone || p.mutuo || 0); }, 0);
    return { subMonthly: subMonthly, loanMonthly: loanMonthly, houseMonthly: houseMonthly, totalMonthly: subMonthly + loanMonthly, totalAnnual: (subMonthly + loanMonthly) * 12 };
  };
  C.budgetsForMonth = function (key, filter) {
    var s = C.financeMonth(key, filter);
    return (VF.db().finances.budgets || []).map(function (b) {
      var spent = 0;
      s.movements.forEach(function (m) { if (m.tipo === "uscita" && (m.categoria || "Altro") === b.categoria) spent += U.num(m.importo); });
      return { id: b.id, categoria: b.categoria, limite: U.num(b.limite), speso: spent, rimanente: U.num(b.limite) - spent, pct: U.num(b.limite) > 0 ? spent / U.num(b.limite) * 100 : 0 };
    }).sort(function (a, b) { return b.pct - a.pct; });
  };
  C.loanInfo = function (l) {
    var elapsed = Math.max(0, U.monthsBetween(l.dataInizio, U.todayISO()));
    var durata = U.num(l.durataMesi) || 0;
    var rimanenti = Math.max(0, durata - elapsed);
    var residuo = rimanenti * U.num(l.rata);
    return { ratePagate: Math.min(elapsed, durata), rimanenti: rimanenti, residuo: residuo, fine: l.dataInizio ? U.addMonthsISO(l.dataInizio, durata) : "", attivo: l.attivo !== false && rimanenti > 0, pct: durata ? Math.min(100, elapsed / durata * 100) : 0 };
  };
  C.goalPct = function (g) { return U.num(g.target) > 0 ? Math.min(100, U.num(g.salvato) / U.num(g.target) * 100) : 0; };

  C.workSummary = function () {
    var db = VF.db();
    var ps = (db.payslips || []).slice().sort(function (a, b) { return (a.anno * 12 + a.mese) < (b.anno * 12 + b.mese) ? 1 : -1; });
    var latest = ps[0] || null;
    var year = new Date().getFullYear();
    var ytd = ps.filter(function (p) { return p.anno === year; });
    var sum = function (arr, f) { return arr.reduce(function (s, x) { return s + U.num(x[f]); }, 0); };
    return {
      profile: db.work || {}, payslips: ps, latest: latest, count: ps.length,
      ytdLordo: sum(ytd, "lordo"), ytdNetto: sum(ytd, "netto"), ytdContributi: sum(ytd, "contributi"),
      ytdTrattenute: sum(ytd, "trattenute"), ytdStraordinariOre: sum(ytd, "straordinarioOre"), ytdStraordinariImporto: sum(ytd, "straordinarioImporto"),
      avgNetto: ps.length ? sum(ps, "netto") / ps.length : 0,
      tfr: latest ? latest.tfr : 0, ferie: latest ? latest.ferie : 0, permessi: latest ? latest.permessi : 0
    };
  };
  C.netSalarySim = function (ral, mensilita) {
    ral = U.num(ral); mensilita = U.num(mensilita) || 13;
    var contributi = ral * 0.0919;
    var imponibile = Math.max(0, ral - contributi);
    var b1 = Math.min(imponibile, 28000) * 0.23;
    var b2 = Math.min(Math.max(imponibile - 28000, 0), 22000) * 0.35;
    var b3 = Math.max(imponibile - 50000, 0) * 0.43;
    var irpefLorda = b1 + b2 + b3;
    var detrazione = 0;
    if (imponibile <= 15000) detrazione = 1955;
    else if (imponibile <= 28000) detrazione = 1910 + 1190 * (28000 - imponibile) / 13000;
    else if (imponibile <= 50000) detrazione = 1910 * (50000 - imponibile) / 22000;
    var irpefNetta = Math.max(0, irpefLorda - detrazione);
    var addizionali = imponibile * 0.017;
    var nettoAnnuo = Math.max(0, imponibile - irpefNetta - addizionali);
    var nettoMensile = nettoAnnuo / mensilita;
    return {
      ral: ral, mensilita: mensilita, contributi: contributi, imponibile: imponibile, irpefLorda: irpefLorda,
      detrazione: detrazione, irpefNetta: irpefNetta, addizionali: addizionali, nettoAnnuo: nettoAnnuo,
      nettoMensile: nettoMensile, pressione: ral > 0 ? (contributi + irpefNetta + addizionali) / ral * 100 : 0
    };
  };
  C.taxSummary = function (year) {
    var db = VF.db(), docs = (db.taxDocs || []).filter(function (x) { return Number(x.anno) === Number(year); });
    var sum = function (f) { return docs.reduce(function (s, x) { return s + U.num(x[f]); }, 0); };
    var d730 = docs.filter(function (x) { return /730/.test(x.tipo); })[0];
    var cu = docs.filter(function (x) { return /certificazione unica|\bcu\b/i.test(x.tipo); })[0];
    var reddito = (d730 && U.num(d730.reddito)) || (cu && U.num(cu.reddito)) || 0;
    var imposteDichiarate = (d730 && U.num(d730.imposte)) || (cu && U.num(cu.imposte)) || 0;
    var imposteVersate = docs.filter(function (x) { return /f24/i.test(x.tipo); }).reduce(function (s, x) { return s + U.num(x.imposte); }, 0);
    var rimborsi = docs.reduce(function (s, x) { return s + Math.max(0, U.num(x.rimborso)); }, 0);
    var debiti = docs.reduce(function (s, x) { return s + Math.abs(Math.min(0, U.num(x.rimborso))); }, 0);
    var health = (db.health || []).filter(function (h) { return String(h.data).slice(0, 4) === String(year) && U.num(h.importo) > 0; });
    var speseSanitarie = health.reduce(function (s, h) { return s + U.num(h.importo); }, 0);
    var payslips = (db.payslips || []).filter(function (p) { return Number(p.anno) === Number(year); });
    var redditoLavoro = payslips.reduce(function (s, p) { return s + U.num(p.lordo); }, 0);
    return {
      year: Number(year), docs: docs, reddito: reddito, imposteDichiarate: imposteDichiarate, imposteVersate: imposteVersate,
      rimborsi: rimborsi, debiti: debiti, speseDetraibili: sum("speseDetraibili"),
      speseSanitarie: speseSanitarie, detrazioneSanitaria: Math.max(0, speseSanitarie - 129.11) * 0.19,
      redditoLavoro: redditoLavoro, payslipsCount: payslips.length, healthRecords: health
    };
  };
  C.taxYears = function () {
    var years = {};
    (VF.db().taxDocs || []).forEach(function (x) { years[x.anno] = true; });
    (VF.db().health || []).forEach(function (h) { if (h.data) years[String(h.data).slice(0, 4)] = true; });
    (VF.db().payslips || []).forEach(function (p) { if (p.anno) years[p.anno] = true; });
    years[new Date().getFullYear()] = true;
    return Object.keys(years).map(Number).sort(function (a, b) { return b - a; });
  };

  C.consumptionStats = function (propertyId) {
    var db = VF.db();
    var bills = (db.bills || []).filter(function (b) { return b.propertyId === propertyId && U.num(b.consumo) > 0; });
    var groups = U.groupBy(bills, function (b) { return b.tipo; });
    return Object.keys(groups).map(function (tipo) {
      var list = groups[tipo].slice().sort(function (a, b) { return a.data < b.data ? -1 : 1; });
      var last = list[list.length - 1], prev = list[list.length - 2];
      var avg = list.reduce(function (s, b) { return s + U.num(b.consumo); }, 0) / list.length;
      var avgCost = list.reduce(function (s, b) { return s + U.num(b.importo); }, 0) / list.length;
      return {
        tipo: tipo, unita: (last && last.unita) || "", count: list.length, avg: avg, avgCost: avgCost,
        last: last, prev: prev, trend: prev && U.num(prev.consumo) > 0 ? (U.num(last.consumo) - U.num(prev.consumo)) / U.num(prev.consumo) * 100 : null,
        bills: list
      };
    }).sort(function (a, b) { return a.tipo < b.tipo ? -1 : 1; });
  };
  C.houseSummary = function (propertyId) {
    var db = VF.db();
    var p = (db.properties || []).filter(function (x) { return x.id === propertyId; })[0];
    var bills = (db.bills || []).filter(function (b) { return b.propertyId === propertyId; });
    var months = {};
    bills.forEach(function (b) { months[U.monthKey(b.data)] = true; });
    var monthCount = Math.max(1, Object.keys(months).length);
    var totalBills = bills.reduce(function (s, b) { return s + U.num(b.importo); }, 0);
    var year = new Date().getFullYear();
    var billsYear = bills.filter(function (b) { return String(b.data).slice(0, 4) === String(year); }).reduce(function (s, b) { return s + U.num(b.importo); }, 0);
    return {
      property: p, bills: bills, monthsCount: monthCount, totalBills: totalBills, avgMonthlyBills: totalBills / monthCount, billsYear: billsYear,
      unpaid: bills.filter(function (b) { return !b.pagato; }),
      maintenance: (db.maintenance || []).filter(function (m) { return m.propertyId === propertyId; }),
      guarantees: (db.homeGuarantees || []).filter(function (g) { return g.propertyId === propertyId; }),
      docs: (db.homeDocs || []).filter(function (d) { return d.propertyId === propertyId; }),
      consumptions: C.consumptionStats(propertyId),
      baseMonthly: p ? U.num(p.canone || p.mutuo || 0) : 0
    };
  };

  C.healthStats = function () {
    var year = new Date().getFullYear(), db = VF.db();
    var records = db.health || [];
    var yearRecords = records.filter(function (h) { return String(h.data).slice(0, 4) === String(year); });
    var spese = yearRecords.reduce(function (s, h) { return s + (U.num(h.importo) > 0 ? U.num(h.importo) : 0); }, 0);
    var detrazione = Math.max(0, spese - 129.11) * 0.19;
    var appointments = records.filter(function (h) { return h.tipo === "Appuntamento" && h.data && U.daysUntil(h.data) >= 0; }).sort(function (a, b) { return a.data < b.data ? -1 : 1; });
    var certs = records.filter(function (h) { return h.scadenza && U.daysUntil(h.scadenza) != null && U.daysUntil(h.scadenza) <= 120; }).sort(function (a, b) { return U.daysUntil(a.scadenza) - U.daysUntil(b.scadenza); });
    return { records: records, yearRecords: yearRecords, spese: spese, detrazione: detrazione, appointments: appointments, certificates: certs, year: year };
  };
  C.familyStats = function () {
    var db = VF.db(), members = db.family.members || [], events = db.family.events || [];
    var month = U.currentMonthKey();
    var sharedMonth = events.filter(function (e) { return e.tipo === "Spesa condivisa" && U.monthKey(e.data) === month; }).reduce(function (s, e) { return s + U.num(e.importo); }, 0);
    var upcoming = events.filter(function (e) { var d = U.daysUntil(e.data); return !e.completato && d != null && d >= 0 && d <= 30; });
    return { members: members, events: events, sharedMonth: sharedMonth, upcoming: upcoming, docs: (db.documents || []).filter(function (d) { return !!d.memberId; }) };
  };
  C.purchaseStats = function () {
    var list = VF.db().purchases || [];
    var now = new Date().getFullYear();
    return {
      count: list.length,
      totalValue: list.reduce(function (s, p) { return s + U.num(p.prezzo); }, 0),
      expiring: list.filter(function (p) { var d = U.daysUntil(p.scadenzaGaranzia); return d != null && d >= 0 && d <= 60; }).sort(function (a, b) { return U.daysUntil(a.scadenzaGaranzia) - U.daysUntil(b.scadenzaGaranzia); }),
      expired: list.filter(function (p) { var d = U.daysUntil(p.scadenzaGaranzia); return d != null && d < 0; }),
      repairs: list.reduce(function (s, p) { return s + (p.riparazioni || []).reduce(function (a, r) { return a + U.num(r.costo); }, 0); }, 0),
      yearPurchases: list.filter(function (p) { return String(p.dataAcquisto).slice(0, 4) === String(now); }).reduce(function (s, p) { return s + U.num(p.prezzo); }, 0)
    };
  };
  C.garageSummary = function () {
    var g = VF.store.readGarage();
    if (!g) return { available: false, patente: null, vehicles: [], totalSpend: 0, annualSpend: 0, interventions: [], fuel: [], documents: [] };
    var year = new Date().getFullYear();
    var interventions = g.interventions || [], fuel = g.fuel || [], expenses = g.expenses || [];
    var totalSpend = interventions.reduce(function (s, x) { return s + U.num(x.costo); }, 0) + fuel.reduce(function (s, x) { return s + U.num(x.totale); }, 0) + expenses.reduce(function (s, x) { return s + U.num(x.importo); }, 0);
    var annualSpend = interventions.filter(function (x) { return String(x.data).slice(0, 4) === String(year); }).reduce(function (s, x) { return s + U.num(x.costo); }, 0) +
      fuel.filter(function (x) { return String(x.data).slice(0, 4) === String(year); }).reduce(function (s, x) { return s + U.num(x.totale); }, 0) +
      expenses.filter(function (x) { return String(x.data).slice(0, 4) === String(year); }).reduce(function (s, x) { return s + U.num(x.importo); }, 0);
    var lastIntervention = interventions.slice().sort(function (a, b) { return a.data < b.data ? 1 : -1; })[0] || null;
    return { available: true, patente: g.patente || null, vehicles: g.vehicles || [], totalSpend: totalSpend, annualSpend: annualSpend, interventions: interventions, fuel: fuel, expenses: expenses, documents: g.documents || [], lastIntervention: lastIntervention };
  };
  VF.calc = C;
})();
