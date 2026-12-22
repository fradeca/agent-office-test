/* VitaFacile — vista Calendario e scadenze */
(function () {
  "use strict";
  var VF = (window.VF = window.VF || {});
  var U = VF.util, UI = VF.ui, Ch = VF.charts, D = VF.deadlines, C = VF.calc;
  var V = VF.views;
  function db() { return VF.db(); }
  var CAT_COLORS = { Casa: "#f5a524", Fisco: "#fb7185", Documenti: "#38bdf8", Salute: "#34d399", Famiglia: "#a78bfa", Lavoro: "#facc15", Finanze: "#2dd4bf", Acquisti: "#fb923c", Garage: "#60a5fa", Altro: "#94a3b8" };
  function colorFor(cat) { return CAT_COLORS[cat] || "#94a3b8"; }

  function allCalendarItems() {
    var out = [];
    D.collect().forEach(function (i) { if (i.data) out.push(Object.assign({ kind: "deadline" }, i)); });
    D.familyEvents().forEach(function (e) {
      if (e.tipo === "Scadenza") return; /* già inclusa da D.collect */
      var m = db().family.members.filter(function (x) { return x.id === e.memberId; })[0];
      out.push({ kind: "family", id: "ev-" + e.id, titolo: e.titolo, categoria: "Famiglia", data: e.data, ora: e.ora || "", importo: e.importo, note: e.note || "", completata: !!e.completato, eventId: e.id, memberName: m ? m.nome : "" });
    });
    D.healthAppointments().forEach(function (h) {
      out.push({ kind: "health", id: "he-app-" + h.id, titolo: h.titolo, categoria: "Salute", data: h.data, ora: "", importo: h.importo, note: h.note || "", completata: false, recordId: h.id });
    });
    return out;
  }

  V.calendario = function () {
    var anchor = V.state.calDate || U.todayISO();
    var d = U.parseISO(anchor), y = d.getFullYear(), m = d.getMonth();
    var first = new Date(y, m, 1);
    var start = new Date(y, m, 1 - ((first.getDay() + 6) % 7));
    var today = U.todayISO();
    var cat = V.state.calCat || "tutte";
    var showDone = !!V.state.calShowDone;
    var items = allCalendarItems().filter(function (i) {
      if (!showDone && i.completata) return false;
      if (cat !== "tutte" && i.categoria !== cat) return false;
      return true;
    });
    var map = {};
    items.forEach(function (i) { (map[i.data] = map[i.data] || []).push(i); });
    var monthKey = y + "-" + String(m + 1).padStart(2, "0");
    var monthItems = items.filter(function (i) { return U.monthKey(i.data) === monthKey; }).sort(function (a, b) { return a.data < b.data ? -1 : a.data > b.data ? 1 : 0; });
    var kpis = '<div class="grid-kpi grid-4">' +
      Ch.kpi("Scadenze attive", String(D.collect({ hideCompleted: true }).length), "In tutte le sezioni") +
      Ch.kpi("Questo mese", String(monthItems.length), U.monthLabel(monthKey, true)) +
      Ch.kpi("Entro 7 giorni", String(D.alerts(7).length), "Da non dimenticare", D.alerts(7).length ? "red" : "") +
      Ch.kpi("Scadute", String(D.collect({ hideCompleted: true }).filter(function (i) { return i.days != null && i.days < 0; }).length), "Ancora aperte", "red") + "</div>";
    var actions = '<div class="action-row"><button class="btn btn-primary" onclick="VF.views.openDeadlineUpload()">' + UI.ico("plus") + ' Nuova scadenza</button><button class="btn btn-ghost" onclick="VF.views.go(\'dashboard\')">' + UI.ico("grid") + ' Dashboard</button><button class="btn btn-ghost" onclick="VF.views.openNotificationsModal()">' + UI.ico("bell") + " Notifiche</button></div>";
    var cells = "";
    for (var i = 0; i < 42; i++) {
      var day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      var iso = U.isoFromDate(day);
      var inMonth = day.getMonth() === m;
      var dayItems = map[iso] || [];
      var dots = dayItems.slice(0, 4).map(function (x) { return '<i class="cal-dot" style="background:' + colorFor(x.categoria) + (x.completata ? ";opacity:.35" : "") + '"></i>'; }).join("");
      cells += '<button type="button" class="cal-cell' + (inMonth ? "" : " out") + (iso === today ? " today" : "") + '" onclick="VF.views.openDayModal(\'' + iso + '\')"><span class="cal-num">' + day.getDate() + "</span>" +
        (dayItems.length ? '<span class="cal-count">' + dayItems.length + "</span>" : "") +
        '<span class="cal-dots">' + dots + "</span>" +
        (dayItems.length ? '<span class="cal-mini-list">' + dayItems.slice(0, 2).map(function (x) { return '<span class="cal-mini">' + U.esc(x.titolo) + "</span>"; }).join("") + "</span>" : "") + "</button>";
    }
    var grid = '<section class="card cal-card"><div class="card-head"><div><h3>' + U.esc(U.monthLabel(monthKey, true)) + '</h3><p class="card-sub">' + monthItems.length + " attività nel mese</p></div><div class=\"cal-nav\"><button class=\"icon-btn\" onclick=\"VF.views.calMove(-1)\" title=\"Mese precedente\">" + UI.ico("chevronLeft") + '</button><button class="btn btn-ghost btn-sm" onclick="VF.views.calToday()">Oggi</button><button class="icon-btn" onclick="VF.views.calMove(1)" title="Mese successivo">' + UI.ico("chevronRight") + "</button></div></div>" +
      '<div class="cal-week">' + ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"].map(function (x) { return "<span>" + x + "</span>"; }).join("") + "</div>" +
      '<div class="cal-grid">' + cells + "</div></section>";
    var filters = '<div class="tabs-row"><button class="tab' + (cat === "tutte" ? " active" : "") + '" onclick="VF.views.setCalCat(\'tutte\')">Tutte</button>' +
      D.categories.map(function (c) { return '<button class="tab' + (cat === c ? " active" : "") + '" onclick="VF.views.setCalCat(\'' + c + '\')">' + U.esc(c) + "</button>"; }).join("") +
      '<span class="spacer"></span><label class="check-label inline"><input type="checkbox" ' + (showDone ? "checked" : "") + ' onchange="VF.views.toggleCalDone(this.checked)"><span>Mostra completate</span></label></div>';
    var legend = '<div class="cal-legend">' + Object.keys(CAT_COLORS).map(function (c) { return '<span><i class="cal-dot" style="background:' + CAT_COLORS[c] + '"></i>' + c + "</span>"; }).join("") + "</div>";
    var monthList = monthItems.length ? '<div class="month-list">' + monthItems.map(function (i) {
      return V.calendarRow(i);
    }).join("") + "</div>" : Ch.emptyState("calendar", "Nessuna attività nel mese", "Cambia mese o aggiungi una nuova scadenza.", '<button class="btn btn-primary" onclick="VF.views.openDeadlineUpload()">' + UI.ico("plus") + " Nuova scadenza</button>");
    var upcoming = D.upcoming(8).filter(function (i) { return cat === "tutte" || i.categoria === cat; });
    var upcomingBox = '<section class="card"><div class="card-head"><div><h3>Prossime scadenze</h3><p class="card-sub">In ordine di urgenza</p></div><button class="btn btn-ghost btn-sm" onclick="VF.views.go(\'dashboard\')">Dashboard ' + UI.ico("arrowRight") + "</button></div>" +
      (upcoming.length ? upcoming.map(function (i) { return V.deadlineRow(i); }).join("") : '<p class="small mut">Nessuna scadenza attiva.</p>') + "</section>";
    var all = '<section class="card"><div class="card-head"><div><h3>Agenda del mese</h3><p class="card-sub">' + U.esc(U.monthLabel(monthKey, true)) + "</p></div></div>" + monthList + "</section>";
    return kpis + actions + filters + '<div class="cal-layout"><div>' + grid + legend + "</div>" + upcomingBox + "</div>" + all;
  };
  V.calendarRow = function (i) {
    var days = U.daysUntil(i.data);
    var cls = i.kind === "deadline" ? (i.completata ? "done" : i.status.key) : "";
    var pill = i.completata ? Ch.pill("Completata", "ok") : Ch.pill(Ch.fmtDays(days), Ch.dayClass(days));
    var onclick = i.kind === "deadline" ? "VF.views.openDeadlineModal('" + i.id + "')" : i.kind === "family" ? "VF.views.go('famiglia')" : "VF.views.go('salute')";
    return '<button type="button" class="month-row ' + cls + '" onclick="' + onclick + '"><span class="month-date"><strong>' + U.parseISO(i.data).getDate() + "</strong><span>" + U.parseISO(i.data).toLocaleDateString("it-IT", { month: "short" }).replace(".", "") + "</span></span>" +
      '<span class="month-main"><strong>' + U.esc(i.titolo) + '</strong><span><i class="cal-dot" style="background:' + colorFor(i.categoria) + '"></i>' + U.esc(i.categoria) + (i.ora ? " · ore " + U.esc(i.ora) : "") + (i.importo ? " · " + U.eur(i.importo) : "") + (i.kind === "deadline" ? " · " + U.esc(i.sourceLabel) : "") + "</span></span>" +
      '<span class="month-right">' + pill + (i.priorita === "alta" && !i.completata ? '<span class="prio-dot"></span>' : "") + "</span></button>";
  };
  V.calMove = function (delta) {
    var d = U.parseISO(V.state.calDate || U.todayISO());
    d.setMonth(d.getMonth() + delta);
    V.state.calDate = U.isoFromDate(d);
    V.render();
  };
  V.calToday = function () { V.state.calDate = U.todayISO(); V.render(); };
  V.setCalCat = function (c) { V.state.calCat = c; V.render(); };
  V.toggleCalDone = function (v) { V.state.calShowDone = v; V.render(); };
})();
