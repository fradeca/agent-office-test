/* VitaFacile — dashboard personalizzabile */
(function () {
  "use strict";
  var VF = (window.VF = window.VF || {});
  var U = VF.util, UI = VF.ui, Ch = VF.charts, D = VF.deadlines, C = VF.calc;
  var V = VF.views;
  function db() { return VF.db(); }

  var WIDGETS = [
    { id: "scadenze", label: "Scadenze imminenti", icon: "calendar" },
    { id: "spese", label: "Spese mensili e annuali", icon: "wallet" },
    { id: "documenti", label: "Ultimi documenti caricati", icon: "folder" },
    { id: "calendario", label: "Calendario delle attività", icon: "calendar" },
    { id: "notifiche", label: "Notifiche e promemoria", icon: "bell" },
    { id: "quick", label: "Collegamenti rapidi", icon: "grid" },
    { id: "assistant", label: "Assistente AI", icon: "bot" }
  ];
  V.WIDGETS = WIDGETS;

  V.sectionCount = function (key) {
    var d = db();
    if (key === "garage") { var g = VF.store.readGarage(); return g && g.vehicles ? g.vehicles.length : 0; }
    if (key === "lavoro") return d.payslips.length;
    if (key === "fisco") return d.taxDocs.length;
    if (key === "documenti") return d.documents.length;
    if (key === "casa") return d.properties.length;
    if (key === "finanze") return d.finances.movements.length;
    if (key === "salute") return d.health.length;
    if (key === "famiglia") return d.family.members.length;
    if (key === "acquisti") return d.purchases.length;
    if (key === "calendario") return d.deadlines.length;
    return 0;
  };

  function widgetShell(id, title, icon, sub, body, action) {
    return '<section class="card widget w-' + id + '"><div class="widget-head"><div class="widget-title"><span class="widget-ico">' + UI.ico(icon) + '</span><div><h3>' + U.esc(title) + "</h3>" + (sub ? '<p class="card-sub">' + U.esc(sub) + "</p>" : "") + "</div></div>" + (action || "") + "</div>" + body + "</section>";
  }
  V.smartInsights = function () {
    var out = [];
    var fin = C.financeMonth(), prev = C.financeMonth(U.shiftMonthKey(fin.key, -1));
    if (fin.count || prev.count) {
      var diff = fin.uscite - prev.uscite;
      var pct = prev.uscite > 0 ? Math.round(diff / prev.uscite * 100) : null;
      out.push({
        icon: "wallet", view: "finanze", label: "Spese questo mese",
        value: U.eur(fin.uscite),
        detail: prev.uscite > 0 ? (diff > 0 ? "+" : "") + pct + "% rispetto al mese scorso" : "Nessun dato del mese precedente",
        tone: diff > 0 && pct != null && pct > 15 ? "warn" : "ok"
      });
    }
    var all = D.collect({ hideCompleted: true });
    var next30 = all.filter(function (i) { return i.days != null && i.days >= 0 && i.days <= 30; });
    if (next30.length) {
      out.push({
        icon: "calendar", view: "calendario", label: "Prossimi 30 giorni",
        value: next30.length + (next30.length === 1 ? " scadenza" : " scadenze"),
        detail: next30[0].titolo + " · " + U.fmtDate(next30[0].data),
        tone: next30[0].days <= 7 ? "warn" : "ok"
      });
    }
    var ws = C.workSummary();
    if (ws.latest) {
      var prevP = ws.payslips[1];
      var delta = prevP ? U.num(ws.latest.netto) - U.num(prevP.netto) : null;
      out.push({
        icon: "work", view: "lavoro", label: "Ultimo netto",
        value: U.eur(ws.latest.netto),
        detail: (U.monthLabel(ws.latest.anno + "-" + String(ws.latest.mese).padStart(2, "0"))) + (delta != null ? " · " + (delta >= 0 ? "+" : "") + U.eur(delta) + " sul mese prima" : ""),
        tone: delta != null && delta < -50 ? "warn" : "ok"
      });
    }
    var g = C.garageSummary();
    if (g.available) {
      out.push({
        icon: "car", view: "garage", label: "Costo auto quest'anno",
        value: U.eur(g.annualSpend),
        detail: "Storico totale " + U.eur(g.totalSpend),
        tone: "ok"
      });
    }
    var hs = C.healthStats();
    if (hs.spese > 0) {
      out.push({
        icon: "heart", view: "salute", label: "Spese salute " + hs.year,
        value: U.eur(hs.spese),
        detail: "Detrazione stimata " + U.eur(hs.detrazione),
        tone: "ok"
      });
    }
    var over = C.budgetsForMonth(fin.key).filter(function (b) { return b.limite > 0 && b.spento > b.limite; })[0];
    if (over) {
      out.push({
        icon: "alert", view: "finanze", label: "Budget superato",
        value: over.categoria,
        detail: U.eur(over.speso) + " su " + U.eur(over.limite),
        tone: "warn"
      });
    }
    return out;
  };
  V.dashboard = function () {
    var d = db(), fin = C.financeMonth(), year = C.financeYear(new Date().getFullYear());
    var urgent = D.alerts(15);
    var nextFamily = D.familyEvents().filter(function (e) { var x = U.daysUntil(e.data); return !e.completato && x != null && x >= 0; }).slice(0, 3);
    var name = (d.profile.nome || "Utente");
    var hero = '<section class="dash-hero"><div class="hero-glow"></div><div class="hero-copy"><p class="eyebrow">' + U.esc(new Date().toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", year: "numeric" })) + "</p><h2>Ciao " + U.esc(name) + " 👋</h2><p>La tua giornata, i tuoi documenti e le prossime scadenze: tutto in un unico posto.</p>" +
      '<div class="hero-chips"><button class="hero-chip" onclick="VF.views.openNotificationsModal()">' + UI.ico("bell") + " <strong>" + urgent.length + "</strong> scadenze da controllare</button>" +
      '<button class="hero-chip" onclick="VF.views.go(\'finanze\')">' + UI.ico("wallet") + " Saldo mese <strong>" + U.eur(fin.saldo) + "</strong></button>" +
      '<button class="hero-chip" onclick="VF.views.go(\'famiglia\')">' + UI.ico("users") + " Prossime attività <strong>" + nextFamily.length + "</strong></button></div></div>" +
      '<div class="hero-actions"><button class="btn btn-ghost" onclick="VF.views.openWidgetsModal()">' + UI.ico("settings") + ' Personalizza</button><button class="btn btn-primary" onclick="VF.views.openDeadlineUpload()">' + UI.ico("upload") + " Nuova scadenza</button></div></section>";
    var w = d.settings.widgets;
    var order = w.order.slice();
    WIDGETS.forEach(function (x) { if (order.indexOf(x.id) < 0) order.push(x.id); });
    var html = order.filter(function (id) { return w.hidden.indexOf(id) < 0; }).map(function (id) { return V.widget(id); }).join("");
    var insights = V.smartInsights();
    var insightHtml = insights.length ? '<div class="insight-strip">' + insights.map(function (x) {
      return '<button type="button" class="insight-card ' + (x.tone === "warn" ? "warn" : "") + '" onclick="VF.views.go(\'' + x.view + '\')"><span class="insight-ico">' + UI.ico(x.icon) + '</span><span class="insight-main"><span>' + U.esc(x.label) + '</span><strong>' + U.esc(x.value) + '</strong><small>' + U.esc(x.detail) + "</small></span></button>";
    }).join("") + "</div>" : "";
    return hero + insightHtml + '<div class="dash-grid">' + html + "</div>";
  };
  V.widget = function (id) {
    if (id === "scadenze") {
      var items = D.upcoming(5);
      return widgetShell(id, "Scadenze imminenti", "calendar", "Ordinate per urgenza", '<div class="widget-body">' + (items.length ? items.map(function (i) { return V.deadlineRow(i); }).join("") : Ch.emptyState("check", "Tutto in regola", "Non ci sono scadenze imminenti.")) + '</div><div class="widget-foot"><button class="btn btn-ghost btn-sm" onclick="VF.views.go(\'calendario\')">Vedi tutte le scadenze ' + UI.ico("arrowRight") + "</button></div>", '<button class="icon-btn btn-xs" onclick="VF.views.openDeadlineUpload()" title="Carica scadenza">' + UI.ico("upload") + "</button>");
    }
    if (id === "spese") {
      var fin = C.financeMonth(), y = C.financeYear(new Date().getFullYear()), months = C.financeMonths(4);
      var g = C.garageSummary();
      return widgetShell(id, "Spese mensili e annuali", "wallet", "Finanze + costo auto", '<div class="widget-body"><div class="mini-kpis"><div><span>Entrate mese</span><strong class="pos">' + U.eur(fin.entrate) + '</strong></div><div><span>Uscite mese</span><strong class="neg">' + U.eur(fin.uscite) + '</strong></div><div><span>Saldo mese</span><strong class="' + (fin.saldo >= 0 ? "pos" : "neg") + '">' + U.eur(fin.saldo) + '</strong></div><div><span>Uscite anno</span><strong>' + U.eur(y.uscite) + '</strong></div></div>' +
        '<div class="chart-box">' + Ch.dualBars(months, { labelA: "Entrate", labelB: "Uscite" }) + "</div>" +
        (g.available ? '<p class="small mut">Auto: <strong>' + U.eur(g.annualSpend) + "</strong> spesi quest'anno · costo totale storico " + U.eur(g.totalSpend) + "</p>" : "") + '</div><div class="widget-foot"><button class="btn btn-ghost btn-sm" onclick="VF.views.go(\'finanze\')">Apri finanze ' + UI.ico("arrowRight") + "</button></div>", '<button class="icon-btn btn-xs" onclick="VF.views.openMovementUpload()" title="Carica movimento">' + UI.ico("upload") + "</button>");
    }
    if (id === "documenti") {
      var docs = db().documents.slice().sort(function (a, b) { return (b.createdAt || b.dataEmissione || "") < (a.createdAt || a.dataEmissione || "") ? -1 : 1; }).slice(0, 4);
      var body = docs.length ? '<div class="widget-body doc-list">' + docs.map(function (doc) {
        var days = U.daysUntil(doc.dataScadenza);
        return '<button class="doc-row" onclick="VF.views.go(\'documenti\')"><span class="doc-ico">' + UI.ico("folder") + '</span><span class="doc-main"><strong>' + U.esc(doc.nome) + '</strong><span>' + U.esc(doc.tipologia) + " · " + U.fmtDate(doc.dataEmissione) + '</span></span>' + (doc.dataScadenza ? Ch.pill(Ch.fmtDays(days), Ch.dayClass(days)) : "") + "</button>";
      }).join("") + "</div>" : Ch.emptyState("folder", "Nessun documento", "Carica il primo documento per iniziare.");
      return widgetShell(id, "Ultimi documenti caricati", "folder", "Archivio personale", body, '<button class="icon-btn btn-xs" onclick="VF.views.openDocumentUpload()" title="Carica documento">' + UI.ico("upload") + "</button>");
    }
    if (id === "calendario") {
      var next = D.familyEvents().filter(function (e) { var x = U.daysUntil(e.data); return !e.completato && x != null && x >= 0; }).slice(0, 3);
      return widgetShell(id, "Calendario delle attività", "calendar", "Scadenze e impegni del mese", '<div class="widget-body"><div class="mini-cal">' + V.miniCalendar() + "</div>" +
        (next.length ? '<div class="next-events">' + next.map(function (e) { var m = db().family.members.filter(function (x) { return x.id === e.memberId; })[0]; return '<div class="next-event"><span class="dot-cat" style="background:' + U.esc(m ? m.colore : "#f5a524") + '"></span><span><strong>' + U.esc(e.titolo) + "</strong><span>" + U.fmtDate(e.data) + (e.ora ? " · " + U.esc(e.ora) : "") + " · " + U.esc(m ? m.nome : "Famiglia") + "</span></span></div>"; }).join("") + "</div>" : "") + '</div><div class="widget-foot"><button class="btn btn-ghost btn-sm" onclick="VF.views.go(\'calendario\')">Apri calendario ' + UI.ico("arrowRight") + "</button></div>", "");
    }
    if (id === "notifiche") {
      var alerts = D.alerts(15).slice(0, 4);
      return widgetShell(id, "Notifiche e promemoria", "bell", "Scadenze entro 15 giorni", '<div class="widget-body">' + (alerts.length ? alerts.map(function (i) { return V.deadlineRow(i); }).join("") : '<div class="calm-box">' + UI.ico("check") + "<div><strong>Nessuna urgenza</strong><span>Promemoria attivi per le prossime scadenze.</span></div></div>") + '</div><div class="widget-foot"><button class="btn btn-ghost btn-sm" onclick="VF.views.enableNotifications()">' + UI.ico("bell") + " Attiva notifiche</button></div>", '<span class="tag">' + alerts.length + "</span>");
    }
    if (id === "quick") {
      var links = VF.sections.map(function (s) {
        var n = V.sectionCount(s.key);
        return '<button class="quick-link" onclick="VF.views.go(\'' + s.view + '\')"><span class="quick-ico">' + UI.ico(s.icon) + '</span><span><strong>' + U.esc(s.label) + "</strong><small>" + n + (n === 1 ? " elemento" : " elementi") + "</small></span>" + UI.ico("chevronRight") + "</button>";
      }).join("") + '<button class="quick-link quick-ai" onclick="VF.views.go(\'assistente\')"><span class="quick-ico">' + UI.ico("bot") + '</span><span><strong>Assistente AI</strong><small>Chiedi sui tuoi dati</small></span>' + UI.ico("chevronRight") + "</button>";
      return widgetShell(id, "Collegamenti rapidi", "grid", "Tutte le sezioni di VitaFacile", '<div class="widget-body quick-grid">' + links + "</div>", "");
    }
    if (id === "assistant") {
      var ai = db().settings.ai, ready = ai.consentConfirmed;
      var sample = ["Cosa devo fare nei prossimi 30 giorni?", "Quanto ho speso questo mese?", "Spiegami l'ultima busta paga", "Quanto mi costa l'auto?", "Quanto ho speso in salute quest'anno?"];
      return widgetShell(id, "Assistente AI", "bot", "Il tuo assistente personale", '<div class="widget-body assistant-widget">' +
        '<div class="ai-status ' + (ready ? "on" : "off") + '">' + UI.ico(ready ? "unlock" : "lock") + "<div><strong>" + (ready ? "Accesso ai dati autorizzato" : "Autorizzazioni da confermare") + "</strong><span>" + (ready ? "L'assistente consulta solo le sezioni che hai abilitato." : "Conferma quali sezioni può consultare per iniziare.") + "</span></div></div>" +
        '<form class="dash-ai-form" onsubmit="return VF.views.dashboardAsk(event)"><input id="dashAiInput" class="input" placeholder="Chiedi qualcosa sui tuoi dati…" autocomplete="off"><button class="btn btn-primary" type="submit">' + UI.ico("send") + " Chiedi</button></form>" +
        '<div class="chips">' + sample.map(function (q) { return '<button type="button" class="chip" onclick="VF.views.askFromDashboard(' + U.esc(JSON.stringify(q)) + ')">' + U.esc(q) + "</button>"; }).join("") + "</div></div>", '<button class="btn btn-ghost btn-sm" onclick="VF.views.go(\'assistente\')">Apri chat ' + UI.ico("arrowRight") + "</button>");
    }
    return "";
  };
  V.askFromDashboard = function (q) { V.go("assistente"); if (VF.ai) VF.ai.ask(q); };
  V.dashboardAsk = function (ev) {
    ev.preventDefault();
    var el = document.getElementById("dashAiInput");
    var q = el ? el.value.trim() : "";
    if (!q) return false;
    el.value = "";
    V.askFromDashboard(q);
    return false;
  };
  V.miniCalendar = function () {
    var today = U.todayISO(), anchor = U.parseISO(today);
    var y = anchor.getFullYear(), m = anchor.getMonth();
    var first = new Date(y, m, 1), start = new Date(y, m, 1 - ((first.getDay() + 6) % 7));
    var map = {};
    D.collect().forEach(function (i) { if (i.data) { (map[i.data] = map[i.data] || []).push({ cat: i.categoria, done: i.completata }); } });
    D.familyEvents().forEach(function (e) { if (e.tipo === "Scadenza") return; (map[e.data] = map[e.data] || []).push({ cat: "Famiglia", done: e.completato }); });
    D.healthAppointments().forEach(function (h) { (map[h.data] = map[h.data] || []).push({ cat: "Salute", done: false }); });
    var cells = "";
    for (var i = 0; i < 42; i++) {
      var d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      var iso = U.isoFromDate(d);
      var inMonth = d.getMonth() === m;
      var items = map[iso] || [];
      var dots = items.slice(0, 3).map(function (x) { return '<i class="cal-dot ' + (x.cat || "").toLowerCase().replace(/[^a-z]/g, "") + (x.done ? " done" : "") + '"></i>'; }).join("");
      cells += '<button type="button" class="mini-day' + (inMonth ? "" : " out") + (iso === today ? " today" : "") + '" onclick="VF.views.openDayModal(\'' + iso + '\')"><span>' + d.getDate() + "</span>" + (dots ? '<span class="mini-dots">' + dots + "</span>" : "") + "</button>";
    }
    return '<div class="mini-week">' + ["L", "M", "M", "G", "V", "S", "D"].map(function (x) { return "<span>" + x + "</span>"; }).join("") + "</div><div class=\"mini-grid\">" + cells + "</div>";
  };

  V.openWidgetsModal = function () {
    var w = db().settings.widgets;
    var order = w.order.slice();
    WIDGETS.forEach(function (x) { if (order.indexOf(x.id) < 0) order.push(x.id); });
    var rows = order.map(function (id, idx) {
      var def = WIDGETS.filter(function (x) { return x.id === id; })[0]; if (!def) return "";
      var visible = w.hidden.indexOf(id) < 0;
      return '<div class="widget-config-row"><label class="check-label"><input type="checkbox" ' + (visible ? "checked" : "") + ' onchange="VF.views.toggleWidget(\'' + id + '\',this.checked)"><span>' + UI.ico(def.icon) + " " + U.esc(def.label) + "</span></label>" +
        '<div class="widget-config-actions"><button class="icon-btn btn-xs" ' + (idx === 0 ? "disabled" : "") + ' onclick="VF.views.moveWidget(\'' + id + '\',-1)" title="Sposta su">' + UI.ico("chevronUp") + '</button><button class="icon-btn btn-xs" ' + (idx === order.length - 1 ? "disabled" : "") + ' onclick="VF.views.moveWidget(\'' + id + '\',1)" title="Sposta giù">' + UI.ico("chevronDown") + "</button></div></div>";
    }).join("");
    UI.openModal("Personalizza dashboard", "Scegli cosa mostrare e in quale ordine.", '<div class="modal-body"><div class="widget-config">' + rows + "</div></div>" +
      '<div class="modal-foot"><button class="btn btn-ghost" onclick="VF.views.resetWidgets()">Ripristina</button><button class="btn btn-primary" onclick="VF.closeModal()">Fatto</button></div>');
  };
  V.toggleWidget = function (id, visible) {
    var w = db().settings.widgets;
    var i = w.hidden.indexOf(id);
    if (visible && i >= 0) w.hidden.splice(i, 1);
    if (!visible && i < 0) w.hidden.push(id);
    VF.save(); V.render();
  };
  V.moveWidget = function (id, dir) {
    var w = db().settings.widgets, order = w.order.slice();
    WIDGETS.forEach(function (x) { if (order.indexOf(x.id) < 0) order.push(x.id); });
    var i = order.indexOf(id), j = i + dir;
    if (i < 0 || j < 0 || j >= order.length) return;
    var tmp = order[i]; order[i] = order[j]; order[j] = tmp;
    w.order = order; VF.save(); V.render(); V.openWidgetsModal();
  };
  V.resetWidgets = function () {
    db().settings.widgets = { order: ["scadenze", "spese", "documenti", "calendario", "notifiche", "quick", "assistant"], hidden: [] };
    VF.save(); V.render(); V.openWidgetsModal();
  };
})();
