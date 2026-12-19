/* VitaFacile — vista Finanze personali */
(function () {
  "use strict";
  var VF = (window.VF = window.VF || {});
  var U = VF.util, UI = VF.ui, Ch = VF.charts, D = VF.deadlines, C = VF.calc;
  var V = VF.views;
  function db() { return VF.db(); }
  var CATS = ["Stipendio", "Rimborso", "Extra", "Casa", "Alimentari", "Trasporti", "Bollette", "Svago", "Salute", "Abbonamenti", "Istruzione", "Abbigliamento", "Investimenti", "Altro"];

  V.finanze = function () {
    if (!V.state.finMonth) V.state.finMonth = U.currentMonthKey();
    var key = V.state.finMonth;
    var fin = C.financeMonth(key), prev = C.financeMonth(U.shiftMonthKey(key, -1));
    var year = C.financeYear(Number(key.slice(0, 4)));
    var rec = C.recurring(), budgets = C.budgetsForMonth(key);
    var budgetTot = budgets.reduce(function (s, b) { return s + b.limite; }, 0);
    var budgetSpent = budgets.reduce(function (s, b) { return s + b.speso; }, 0);
    var budgetLeft = budgetTot - budgetSpent;
    var kpis = '<div class="grid-kpi grid-5">' + Ch.kpi("Entrate mese", U.eur0(fin.entrate), U.monthLabel(key, true), "teal") + Ch.kpi("Uscite mese", U.eur0(fin.uscite), fin.count + " movimenti", "red") + Ch.kpi("Risparmio mese", U.eur0(fin.saldo), fin.entrate ? U.pct(fin.saldo / fin.entrate * 100) + " delle entrate" : "—") + Ch.kpi("Budget rimanente", U.eur0(budgetLeft), budgetTot ? "su " + U.eur0(budgetTot) + " pianificati" : "Nessun budget") + Ch.kpi("Impegni ricorrenti", U.eur0(rec.totalMonthly), "Abbonamenti + rate", "teal") + "</div>";
    var actions = '<div class="action-row"><button class="btn btn-primary" onclick="VF.views.openMovementUpload()">' + UI.ico("upload") + ' Carica movimento</button><button class="btn btn-ghost" onclick="VF.views.openBudgetForm()">' + UI.ico("target") + ' Budget</button><button class="btn btn-ghost" onclick="VF.views.openSubscriptionForm()">' + UI.ico("repeat") + ' Abbonamento</button><button class="btn btn-ghost" onclick="VF.views.openLoanForm()">' + UI.ico("card") + ' Prestito</button><button class="btn btn-ghost" onclick="VF.views.openGoalForm()">' + UI.ico("target") + " Obiettivo</button></div>";
    var toolbar = '<div class="month-toolbar"><button class="icon-btn" onclick="VF.views.setFinMonth(\'' + U.shiftMonthKey(key, -1) + '\')" title="Mese precedente">' + UI.ico("chevronLeft") + '</button><input class="input month-input" type="month" value="' + U.esc(key) + '" onchange="VF.views.setFinMonth(this.value)"><button class="icon-btn" onclick="VF.views.setFinMonth(\'' + U.shiftMonthKey(key, 1) + '\')" title="Mese successivo">' + UI.ico("chevronRight") + '</button><button class="btn btn-ghost btn-sm" onclick="VF.views.setFinMonth(\'' + U.currentMonthKey() + '\')">Oggi</button><span class="small mut">Analisi di ' + U.esc(U.monthLabel(key, true)) + "</span></div>";
    var charts = '<div class="grid-2"><section class="card"><div class="card-head"><div><h3>Entrate e uscite</h3><p class="card-sub">Ultimi 6 mesi</p></div></div><div class="chart-box">' + Ch.dualBars(C.financeMonths(6, key), { labelA: "Entrate", labelB: "Uscite" }) + "</div></section><section class=\"card\"><div class=\"card-head\"><div><h3>Spese per categoria</h3><p class=\"card-sub\">" + U.esc(U.monthLabel(key, true)) + "</p></div></div>" + Ch.donut(fin.byCat, { center: U.eur0(fin.uscite), centerSub: "uscite" }) + "</section></div>";
    var diff = fin.uscite - prev.uscite, diffPct = prev.uscite ? diff / prev.uscite * 100 : null;
    var topCat = fin.byCat[0];
    var overBudget = budgets.filter(function (b) { return b.pct > 100; });
    var analysis = '<section class="card"><div class="card-head"><div><h3>Analisi del mese</h3><p class="card-sub">Lettura automatica dei tuoi numeri</p></div></div><div class="analysis-list">' +
      '<div class="analysis-row">' + UI.ico("wallet") + "<div><strong>Bilancio</strong><span>Entrate " + U.eur(fin.entrate) + " e uscite " + U.eur(fin.uscite) + ". Saldo " + (fin.saldo >= 0 ? "positivo" : "negativo") + " di " + U.eur(Math.abs(fin.saldo)) + ".</span></div></div>" +
      '<div class="analysis-row">' + UI.ico("chart") + "<div><strong>Confronto con " + U.esc(U.monthLabel(U.shiftMonthKey(key, -1))) + "</strong><span>" + (diffPct == null ? "Nessun dato precedente." : "Le uscite sono " + (diff >= 0 ? "aumentate" : "diminuite") + " del " + U.pct(Math.abs(diffPct)) + " (" + (diff >= 0 ? "+" : "") + U.eur(diff) + ").") + "</span></div></div>" +
      '<div class="analysis-row">' + UI.ico("target") + "<div><strong>Categoria principale</strong><span>" + (topCat ? U.esc(topCat.label) + ": " + U.eur(topCat.value) + " (" + U.pct(fin.uscite ? topCat.value / fin.uscite * 100 : 0) + " delle uscite)." : "Nessuna spesa registrata.") + "</span></div></div>" +
      '<div class="analysis-row">' + UI.ico("repeat") + "<div><strong>Spese fisse</strong><span>" + U.eur(fin.fisse) + " fisse e " + U.eur(fin.variabili) + " variabili. Abbonamenti attivi: " + U.eur(rec.subMonthly) + "/mese, " + U.eur(rec.subMonthly * 12) + "/anno." + "</span></div></div>" +
      (overBudget.length ? '<div class="analysis-row warn">' + UI.ico("alert") + "<div><strong>Budget superati</strong><span>" + overBudget.map(function (b) { return b.categoria + " (" + U.pct(b.pct) + ")"; }).join(", ") + ".</span></div></div>" : '<div class="analysis-row good">' + UI.ico("check") + "<div><strong>Budget sotto controllo</strong><span>Nessun budget superato questo mese.</span></div></div>") + "</div></section>";
    var budgetsHtml = '<section class="card"><div class="card-head"><div><h3>Budget per categoria</h3><p class="card-sub">Limiti mensili e speso</p></div><button class="icon-btn btn-xs" onclick="VF.views.openBudgetForm()" title="Nuovo budget">' + UI.ico("plus") + "</button></div>" +
      (budgets.length ? '<div class="budget-list">' + budgets.map(function (b) {
        return '<div class="budget-row"><div class="budget-head"><strong>' + U.esc(b.categoria) + "</strong><span>" + U.eur(b.speso) + " / " + U.eur(b.limite) + "</span></div>" + Ch.progress(b.pct) + '<div class="budget-foot"><span class="' + (b.rimanente < 0 ? "neg" : "mut") + '">' + (b.rimanente < 0 ? "Superato di " + U.eur(Math.abs(b.rimanente)) : "Rimangono " + U.eur(b.rimanente)) + '</span><span class="small mut">' + U.pct(b.pct) + '</span><button class="icon-btn btn-xs" onclick="VF.views.openBudgetForm(\'' + b.id + '\')">' + UI.ico("edit") + '</button><button class="icon-btn btn-xs" onclick="VF.views.deleteBudget(\'' + b.id + '\')">' + UI.ico("trash") + "</button></div></div>";
      }).join("") + "</div>" : '<p class="small mut">Crea un budget per tenere sotto controllo le categorie di spesa.</p>') + "</section>";
    var mv = fin.movements.slice().sort(function (a, b) { return a.data < b.data ? 1 : -1; });
    var movements = '<section class="card"><div class="card-head"><div><h3>Movimenti</h3><p class="card-sub">' + U.esc(U.monthLabel(key, true)) + " · " + mv.length + " registrazioni</p></div><button class=\"btn btn-ghost btn-sm\" onclick=\"VF.views.openMovementUpload()\">" + UI.ico("upload") + " Carica movimento</button></div>" +
      (mv.length ? '<div class="table-wrap"><table><thead><tr><th>Data</th><th>Descrizione</th><th>Categoria</th><th>Tipo</th><th>Importo</th><th>Ricorrenza</th><th>Azioni</th></tr></thead><tbody>' + mv.map(function (m) {
        var linked = m.derived ? '<span class="link-note">' + UI.ico("repeat") + " Collegato da " + U.esc(m.sourceLabel || "altra sezione") + "</span>" : "";
        var attActions = V.hasAttachment(m) ? '<button class="icon-btn btn-xs" onclick="VF.views.openMovementAttachment(\'' + m.id + '\')" title="Apri allegato">' + UI.ico("eye") + '</button><button class="icon-btn btn-xs" onclick="VF.views.downloadMovement(\'' + m.id + '\')" title="Scarica allegato">' + UI.ico("download") + "</button>" : "";
        var actions = (m.derived ? '<button class="btn btn-ghost btn-sm" onclick="VF.views.go(\'' + U.esc(m.sourceView || "dashboard") + '\')" title="Apri la sezione di origine">' + UI.ico("arrowRight") + " Apri " + U.esc(m.sourceLabel || "origine") + "</button>" : '<button class="icon-btn btn-xs" onclick="VF.views.openMovementForm(\'' + m.id + '\')" title="Modifica">' + UI.ico("edit") + '</button><button class="icon-btn btn-xs" onclick="VF.views.deleteMovement(\'' + m.id + '\')" title="Elimina">' + UI.ico("trash") + "</button>") + attActions;
        return "<tr><td>" + U.fmtDate(m.data) + "</td><td><strong>" + U.esc(m.descrizione || "—") + "</strong>" + linked + (m.note ? '<span class="cell-sub">' + U.esc(m.note) + "</span>" : "") + (V.hasAttachment(m) ? '<div class="file-row">' + V.attachBadge(m) + "</div>" : "") + "</td><td><span class=\"tag\">" + U.esc(m.categoria) + "</span></td><td>" + (m.tipo === "entrata" ? Ch.pill("Entrata", "ok") : Ch.pill("Uscita", "neutral")) + "</td><td class=\"" + (m.tipo === "entrata" ? "pos" : "neg") + "\"><strong>" + (m.tipo === "entrata" ? "+" : "−") + U.eur(m.importo) + "</strong></td><td>" + (m.fissa ? Ch.pill("Fissa", "neutral") : '<span class="mut small">Variabile</span>') + "</td><td class=\"td-actions\">" + actions + "</td></tr>";
      }).join("") + "</tbody></table></div>" : Ch.emptyState("wallet", "Nessun movimento", "Carica una ricevuta o un estratto conto: compilo i campi e salvo subito il movimento.", '<button class="btn btn-primary" onclick="VF.views.openMovementUpload()">' + UI.ico("upload") + " Carica movimento</button>")) + "</section>";
    var subs = db().finances.subscriptions || [];
    var subsHtml = '<section class="card"><div class="card-head"><div><h3>Abbonamenti</h3><p class="card-sub">' + U.eur(rec.subMonthly) + "/mese · " + U.eur(rec.subMonthly * 12) + "/anno</p></div><button class=\"icon-btn btn-xs\" onclick=\"VF.views.openSubscriptionForm()\" title=\"Aggiungi\">" + UI.ico("plus") + "</button></div>" +
      (subs.length ? '<div class="simple-list">' + subs.map(function (s) {
        var days = U.daysUntil(s.rinnovo);
        return '<div class="simple-row ' + (s.attiva === false ? "muted-row" : "") + '"><span class="dl-ico neutral">' + UI.ico("repeat") + '</span><div class="simple-main"><strong>' + U.esc(s.nome) + '</strong><span>' + U.eur(s.importo) + " · " + U.esc(s.cadenza) + " · " + U.eur(C.subMonthly(s)) + "/mese</span></div>" + (s.attiva !== false && s.rinnovo ? Ch.pill(Ch.fmtDays(days), Ch.dayClass(days)) : Ch.pill("Sospeso", "neutral")) + '<div class="simple-actions"><button class="icon-btn btn-xs" onclick="VF.views.toggleSubscription(\'' + s.id + '\')" title="Attiva/sospendi">' + UI.ico(s.attiva === false ? "check" : "x") + '</button><button class="icon-btn btn-xs" onclick="VF.views.openSubscriptionForm(\'' + s.id + '\')">' + UI.ico("edit") + '</button><button class="icon-btn btn-xs" onclick="VF.views.deleteSubscription(\'' + s.id + '\')">' + UI.ico("trash") + "</button></div></div>";
      }).join("") + "</div>" : '<p class="small mut">Nessun abbonamento registrato.</p>') + "</section>";
    var loans = db().finances.loans || [];
    var loansHtml = '<section class="card"><div class="card-head"><div><h3>Prestiti e finanziamenti</h3><p class="card-sub">' + U.eur(rec.loanMonthly) + "/mese di rate</p></div><button class=\"icon-btn btn-xs\" onclick=\"VF.views.openLoanForm()\" title=\"Aggiungi\">" + UI.ico("plus") + "</button></div>" +
      (loans.length ? '<div class="simple-list">' + loans.map(function (l) {
        var info = C.loanInfo(l), days = U.daysUntil(l.prossimaRata);
        return '<div class="simple-row ' + (info.attivo ? "" : "muted-row") + '"><span class="dl-ico neutral">' + UI.ico("card") + '</span><div class="simple-main"><strong>' + U.esc(l.nome) + '</strong><span>Rata ' + U.eur(l.rata) + " · residuo " + U.eur(info.residuo) + " · " + info.rimanenti + " rate</span>" + Ch.progress(info.pct, "p-green") + "</div>" + (info.attivo && l.prossimaRata ? Ch.pill(Ch.fmtDays(days), Ch.dayClass(days)) : Ch.pill("Estinto", "ok")) + '<div class="simple-actions"><button class="icon-btn btn-xs" onclick="VF.views.openLoanForm(\'' + l.id + '\')">' + UI.ico("edit") + '</button><button class="icon-btn btn-xs" onclick="VF.views.deleteLoan(\'' + l.id + '\')">' + UI.ico("trash") + "</button></div></div>";
      }).join("") + "</div>" : '<p class="small mut">Nessun prestito registrato.</p>') + "</section>";
    var goals = db().finances.goals || [];
    var goalsHtml = '<section class="card"><div class="card-head"><div><h3>Obiettivi economici</h3><p class="card-sub">Risparmi e traguardi</p></div><button class="icon-btn btn-xs" onclick="VF.views.openGoalForm()" title="Aggiungi">' + UI.ico("plus") + "</button></div>" +
      (goals.length ? '<div class="goal-list">' + goals.map(function (g) {
        var pct = C.goalPct(g), days = U.daysUntil(g.scadenza);
        return '<div class="goal-row"><div class="goal-head"><strong>' + U.esc(g.nome) + '</strong><span>' + U.eur(g.salvato) + " / " + U.eur(g.target) + "</span></div>" + Ch.progress(pct) + '<div class="goal-foot"><span class="small mut">' + U.pct(pct) + (g.scadenza ? " · " + U.fmtDate(g.scadenza) : "") + (days != null ? " · " + Ch.fmtDays(days) : "") + '</span><div><button class="btn btn-ghost btn-sm" onclick="VF.views.openGoalFundForm(\'' + g.id + '\')">Aggiungi risparmio</button><button class="icon-btn btn-xs" onclick="VF.views.openGoalForm(\'' + g.id + '\')">' + UI.ico("edit") + '</button><button class="icon-btn btn-xs" onclick="VF.views.deleteGoal(\'' + g.id + '\')">' + UI.ico("trash") + "</button></div></div></div>";
      }).join("") + "</div>" : '<p class="small mut">Crea un obiettivo di risparmio per monitorare i progressi.</p>') + "</section>";
    return kpis + actions + toolbar + charts + '<div class="grid-2">' + analysis + budgetsHtml + "</div>" + movements + '<div class="grid-3">' + subsHtml + loansHtml + goalsHtml + "</div>";
  };
  V.setFinMonth = function (key) { V.state.finMonth = key || U.currentMonthKey(); V.render(); };

  V.openMovementUpload = function () {
    UI.openUpload({
      kind: "movement",
      title: "Carica movimento",
      sub: "Ricevuta, fattura o estratto conto: riconosco tipo, data, descrizione, categoria, importo e metodo e salvo subito.",
      heading: "Carica ricevuta o estratto conto",
      icon: "wallet",
      idle: "Seleziona il file: compilo tipo, data, descrizione, categoria, importo e metodo e salvo subito il movimento.",
      manualFn: function () { V.openMovementForm(); },
      editFn: function (id) { V.openMovementForm(id); },
      save: function (ps, res) {
        var a = V.attFields(res.att);
        var cat = CATS.indexOf(ps.categoria) >= 0 ? ps.categoria : "Altro";
        var rec = {
          id: U.uid(), tipo: ps.tipo === "entrata" ? "entrata" : "uscita", data: ps.data || U.todayISO(),
          descrizione: ps.descrizione || "Movimento", categoria: cat, importo: U.num(ps.importo), fissa: !!ps.fissa,
          metodo: ps.metodo || "Carta", note: ps.note || "", attId: a.attId, fileName: a.fileName, fileType: a.fileType, size: a.size, dataUrl: a.dataUrl
        };
        db().finances.movements.push(rec);
        V.state.finMonth = U.monthKey(rec.data);
        VF.save(); V.render();
        UI.toast("Movimento \"" + rec.descrizione + "\" salvato automaticamente.");
        var parts = [rec.descrizione, rec.categoria, (rec.tipo === "entrata" ? "+" : "−") + U.eur(rec.importo), U.fmtDate(rec.data)];
        return { rec: rec, headline: "Movimento salvato automaticamente", summary: parts.join(" · ") };
      }
    });
  };
  V.openMovementForm = function (id) {
    var existing = id ? V.findRecord(db().finances.movements, id) : null;
    if (existing && existing.derived) {
      UI.toast("Movimento collegato a " + (existing.sourceLabel || "un'altra sezione") + ": modificalo nella sezione di origine.", "err");
      V.go(existing.sourceView || "dashboard");
      return;
    }
    var pending = !id ? UI.takeUploadFallback("movement") : null;
    var pre = pending && pending.parsed ? pending.parsed : {};
    var m = existing || Object.assign({ tipo: "uscita", data: U.todayISO(), categoria: "Alimentari", descrizione: "", importo: "", fissa: false, metodo: "Carta", note: "", attId: "", fileName: "", fileType: "", size: 0, dataUrl: "" }, pre);
    if (CATS.indexOf(m.categoria) < 0) m = Object.assign({}, m, { categoria: "Altro" });
    if (m.tipo !== "entrata" && m.tipo !== "uscita") m = Object.assign({}, m, { tipo: "uscita" });
    var attach = pending && pending.att ? pending.att : null;
    if (attach) m = Object.assign({}, m, V.attFields(attach));
    var fields = [
      { name: "tipo", label: "Tipo *", type: "select", options: [{ value: "entrata", label: "Entrata" }, { value: "uscita", label: "Uscita" }], value: m.tipo },
      { name: "data", label: "Data *", type: "date", value: m.data, required: true },
      { name: "descrizione", label: "Descrizione *", value: m.descrizione, required: true, full: true, placeholder: "Es. Spesa supermercato" },
      { name: "categoria", label: "Categoria", type: "select", options: CATS, value: m.categoria },
      { name: "importo", label: "Importo (€) *", type: "number", step: "0.01", min: 0, value: m.importo, required: true },
      { name: "fissa", label: "Spesa fissa / ricorrente", type: "checkbox", value: !!m.fissa },
      { name: "metodo", label: "Metodo", type: "select", options: ["Carta", "Contanti", "Bonifico", "Addebito diretto", "Altro"], value: m.metodo || "Carta" },
      { name: "note", label: "Note", type: "textarea", value: m.note || "", full: true, rows: 2 },
      { name: "allegato", label: "Ricevuta o estratto conto", type: "file", accept: "application/pdf,image/*", full: true, currentName: m.fileName || "", hint: "Max 2,5 MB · carica un file per compilare i campi", onchange: "VF.ui.autoFillForm(this,'movement')" }
    ];
    UI.openForm({
      title: id ? "Modifica movimento" : "Nuovo movimento", sub: "Registra entrate e uscite per aggiornare budget e statistiche.", fields: fields, wide: true, submitLabel: id ? "Salva modifiche" : "Aggiungi movimento",
      topHTML: '<div id="vfFormDetect" class="detect-box">' + UI.ico("spark") + " Carica una ricevuta o un estratto conto: compilo i campi automaticamente. Puoi sempre correggerli prima di salvare.</div>",
      onSubmit: function (data) {
        var a = V.attachmentMeta(existing || attach, data.allegato);
        var rec = { id: id || U.uid(), tipo: data.tipo, data: data.data, descrizione: data.descrizione, categoria: data.categoria, importo: U.num(data.importo), fissa: !!data.fissa, metodo: data.metodo, note: data.note || "", attId: a.attId, fileName: a.fileName, fileType: a.fileType, size: a.size, dataUrl: a.dataUrl };
        if (id) { var i = db().finances.movements.findIndex(function (x) { return x.id === id; }); if (i >= 0) db().finances.movements[i] = rec; else db().finances.movements.push(rec); } else db().finances.movements.push(rec);
        V.state.finMonth = U.monthKey(data.data); VF.save(); UI.closeModal(); V.render(); UI.toast(id ? "Movimento aggiornato." : "Movimento aggiunto.");
      }
    });
  };
  V.deleteMovement = function (id) {
    var m = V.findRecord(db().finances.movements, id);
    if (m && m.derived) {
      UI.toast("Questo movimento arriva da " + (m.sourceLabel || "un'altra sezione") + ": eliminalo dalla sezione di origine.", "err");
      V.go(m.sourceView || "dashboard");
      return;
    }
    V.deleteRecord(function () { return db().finances.movements; }, id, "questo movimento");
  };
  V.openMovementAttachment = function (id) {
    var m = V.findRecord(db().finances.movements, id);
    if (m) V.openAttachment({ attId: m.attId || "", dataUrl: m.dataUrl || "", fileName: m.fileName || "", fileType: m.fileType || "", size: m.size || 0 });
  };
  V.downloadMovement = function (id) {
    var m = V.findRecord(db().finances.movements, id);
    if (m) VF.files.downloadAttachment({ attId: m.attId || "", dataUrl: m.dataUrl || "", fileName: m.fileName || "", fileType: m.fileType || "", size: m.size || 0 });
  };
  V.openBudgetForm = function (id) {
    var existing = id ? V.findRecord(db().finances.budgets, id) : null;
    var b = existing || { categoria: "Alimentari", limite: "" };
    var fields = [
      { name: "categoria", label: "Categoria *", type: "select", options: CATS, value: b.categoria },
      { name: "limite", label: "Limite mensile (€) *", type: "number", step: "0.01", min: 0, value: b.limite, required: true }
    ];
    UI.openForm({
      title: id ? "Modifica budget" : "Nuovo budget", sub: "Imposta un limite di spesa mensile per categoria.", fields: fields, submitLabel: id ? "Salva" : "Crea budget",
      onSubmit: function (data) {
        var rec = { id: id || U.uid(), categoria: data.categoria, limite: U.num(data.limite) };
        if (id) { var i = db().finances.budgets.findIndex(function (x) { return x.id === id; }); if (i >= 0) db().finances.budgets[i] = rec; else db().finances.budgets.push(rec); } else db().finances.budgets.push(rec);
        VF.save(); UI.closeModal(); V.render(); UI.toast("Budget salvato.");
      }
    });
  };
  V.deleteBudget = function (id) { V.deleteRecord(function () { return db().finances.budgets; }, id, "questo budget"); };
  V.openSubscriptionForm = function (id) {
    var existing = id ? V.findRecord(db().finances.subscriptions, id) : null;
    var s = existing || { nome: "", importo: "", cadenza: "mensile", rinnovo: "", categoria: "Abbonamenti", attiva: true, note: "" };
    var fields = [
      { name: "nome", label: "Nome *", value: s.nome, required: true, placeholder: "Es. Netflix" },
      { name: "importo", label: "Importo (€) *", type: "number", step: "0.01", min: 0, value: s.importo, required: true },
      { name: "cadenza", label: "Cadenza", type: "select", options: ["mensile", "trimestrale", "semestrale", "annuale"], value: s.cadenza },
      { name: "rinnovo", label: "Prossimo rinnovo", type: "date", value: s.rinnovo || "" },
      { name: "categoria", label: "Categoria", value: s.categoria || "Abbonamenti" },
      { name: "attiva", label: "Abbonamento attivo", type: "checkbox", value: s.attiva !== false },
      { name: "note", label: "Note", type: "textarea", value: s.note || "", full: true, rows: 2 }
    ];
    UI.openForm({
      title: id ? "Modifica abbonamento" : "Nuovo abbonamento", sub: "Tieni traccia dei rinnovi e del costo annuale.", fields: fields, submitLabel: id ? "Salva" : "Aggiungi abbonamento",
      onSubmit: function (data) {
        var rec = { id: id || U.uid(), nome: data.nome, importo: U.num(data.importo), cadenza: data.cadenza, rinnovo: data.rinnovo || "", categoria: data.categoria || "Abbonamenti", attiva: !!data.attiva, note: data.note || "" };
        if (id) { var i = db().finances.subscriptions.findIndex(function (x) { return x.id === id; }); if (i >= 0) db().finances.subscriptions[i] = rec; else db().finances.subscriptions.push(rec); } else db().finances.subscriptions.push(rec);
        VF.save(); UI.closeModal(); V.render(); UI.toast("Abbonamento salvato.");
      }
    });
  };
  V.toggleSubscription = function (id) { var s = V.findRecord(db().finances.subscriptions, id); if (!s) return; s.attiva = s.attiva === false; VF.save(); V.render(); };
  V.deleteSubscription = function (id) { V.deleteRecord(function () { return db().finances.subscriptions; }, id, "questo abbonamento"); };
  V.openLoanForm = function (id) {
    var existing = id ? V.findRecord(db().finances.loans, id) : null;
    var l = existing || { nome: "", importo: "", rata: "", tasso: "", durataMesi: "", dataInizio: "", prossimaRata: "", attivo: true, note: "" };
    var fields = [
      { name: "nome", label: "Nome *", value: l.nome, required: true, placeholder: "Es. Finanziamento auto" },
      { name: "importo", label: "Importo totale (€)", type: "number", step: "0.01", min: 0, value: l.importo },
      { name: "rata", label: "Rata mensile (€) *", type: "number", step: "0.01", min: 0, value: l.rata, required: true },
      { name: "tasso", label: "Tasso (TAN %)", type: "number", step: "0.01", min: 0, value: l.tasso },
      { name: "durataMesi", label: "Durata (mesi)", type: "number", min: 1, value: l.durataMesi },
      { name: "dataInizio", label: "Data inizio", type: "date", value: l.dataInizio || "" },
      { name: "prossimaRata", label: "Prossima rata", type: "date", value: l.prossimaRata || "" },
      { name: "attivo", label: "Finanziamento attivo", type: "checkbox", value: l.attivo !== false },
      { name: "note", label: "Note", type: "textarea", value: l.note || "", full: true, rows: 2 }
    ];
    UI.openForm({
      title: id ? "Modifica prestito" : "Nuovo prestito", sub: "Rate, durata e prossima scadenza.", fields: fields, submitLabel: id ? "Salva" : "Aggiungi prestito",
      onSubmit: function (data) {
        var rec = { id: id || U.uid(), nome: data.nome, importo: U.num(data.importo), rata: U.num(data.rata), tasso: U.num(data.tasso), durataMesi: U.num(data.durataMesi), dataInizio: data.dataInizio || "", prossimaRata: data.prossimaRata || "", attivo: !!data.attivo, note: data.note || "" };
        if (id) { var i = db().finances.loans.findIndex(function (x) { return x.id === id; }); if (i >= 0) db().finances.loans[i] = rec; else db().finances.loans.push(rec); } else db().finances.loans.push(rec);
        VF.save(); UI.closeModal(); V.render(); UI.toast("Prestito salvato.");
      }
    });
  };
  V.deleteLoan = function (id) { V.deleteRecord(function () { return db().finances.loans; }, id, "questo prestito"); };
  V.openGoalForm = function (id) {
    var existing = id ? V.findRecord(db().finances.goals, id) : null;
    var g = existing || { nome: "", target: "", salvato: 0, scadenza: "", note: "" };
    var fields = [
      { name: "nome", label: "Obiettivo *", value: g.nome, required: true, placeholder: "Es. Fondo emergenza" },
      { name: "target", label: "Importo obiettivo (€) *", type: "number", step: "0.01", min: 1, value: g.target, required: true },
      { name: "salvato", label: "Già risparmiato (€)", type: "number", step: "0.01", min: 0, value: g.salvato },
      { name: "scadenza", label: "Data obiettivo", type: "date", value: g.scadenza || "" },
      { name: "note", label: "Note", type: "textarea", value: g.note || "", full: true, rows: 2 }
    ];
    UI.openForm({
      title: id ? "Modifica obiettivo" : "Nuovo obiettivo", sub: "Definisci un traguardo economico e monitora i progressi.", fields: fields, submitLabel: id ? "Salva" : "Crea obiettivo",
      onSubmit: function (data) {
        var rec = { id: id || U.uid(), nome: data.nome, target: U.num(data.target), salvato: U.num(data.salvato), scadenza: data.scadenza || "", note: data.note || "" };
        if (id) { var i = db().finances.goals.findIndex(function (x) { return x.id === id; }); if (i >= 0) db().finances.goals[i] = rec; else db().finances.goals.push(rec); } else db().finances.goals.push(rec);
        VF.save(); UI.closeModal(); V.render(); UI.toast("Obiettivo salvato.");
      }
    });
  };
  V.openGoalFundForm = function (id) {
    var g = V.findRecord(db().finances.goals, id); if (!g) return;
    var fields = [{ name: "importo", label: "Importo da aggiungere (€) *", type: "number", step: "0.01", min: 0.01, value: "", required: true }];
    UI.openForm({
      title: "Aggiungi risparmio", sub: g.nome + " · " + U.eur(g.salvato) + " su " + U.eur(g.target), fields: fields, submitLabel: "Aggiungi",
      onSubmit: function (data) {
        g.salvato = U.num(g.salvato) + U.num(data.importo);
        VF.save(); UI.closeModal(); V.render(); UI.toast("Risparmio aggiunto a " + g.nome + ".");
      }
    });
  };
  V.deleteGoal = function (id) { V.deleteRecord(function () { return db().finances.goals; }, id, "questo obiettivo"); };
})();
