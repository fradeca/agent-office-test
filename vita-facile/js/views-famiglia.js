/* VitaFacile — vista Famiglia */
(function () {
  "use strict";
  var VF = (window.VF = window.VF || {});
  var U = VF.util, UI = VF.ui, Ch = VF.charts, D = VF.deadlines, C = VF.calc;
  var V = VF.views;
  function db() { return VF.db(); }
  var EVENT_TIPI = ["Scuola", "Attività", "Appuntamento", "Spesa condivisa", "Scadenza", "Altro"];
  function initials(m) { return ((m.nome || "?").charAt(0) + (m.cognome || "").charAt(0)).toUpperCase(); }
  function eventIcon(tipo) {
    if (tipo === "Scuola") return "grad";
    if (tipo === "Spesa condivisa") return "wallet";
    if (tipo === "Appuntamento") return "calendar";
    if (tipo === "Scadenza") return "clock";
    return "users";
  }
  V.famiglia = function () {
    var s = C.familyStats();
    var filter = V.state.famMember || "";
    var showAll = !!V.state.famShowAll;
    var members = s.members;
    var events = D.familyEvents(filter || null).filter(function (e) {
      if (showAll) return true;
      var d = U.daysUntil(e.data);
      return !e.completato && d != null && d >= 0;
    });
    var kpis = '<div class="grid-kpi grid-4">' +
      Ch.kpi("Familiari", String(members.length), "Profili collegati") +
      Ch.kpi("Attività condivise", String(s.events.length), "Totali registrate") +
      Ch.kpi("Spese condivise mese", U.eur0(s.sharedMonth), U.monthLabel(U.currentMonthKey(), true), "teal") +
      Ch.kpi("Prossimi 30 giorni", String(s.upcoming.length), "Impegni in arrivo") + "</div>";
    var actions = '<div class="action-row"><button class="btn btn-primary" onclick="VF.views.openMemberForm()">' + UI.ico("plus") + ' Familiare</button><button class="btn btn-ghost" onclick="VF.views.openFamilyEventUpload()">' + UI.ico("upload") + ' Carica attività</button><button class="btn btn-ghost" onclick="VF.views.openFamilyEventUpload({tipo:\'Spesa condivisa\'})">' + UI.ico("wallet") + " Spesa condivisa</button></div>";
    var cards = members.length ? '<div class="member-grid">' + members.map(function (m) {
      var age = U.age(m.dataNascita);
      var next = D.familyEvents(m.id).filter(function (e) { var d = U.daysUntil(e.data); return !e.completato && d != null && d >= 0; })[0];
      var docs = db().documents.filter(function (d) { return d.memberId === m.id; }).length;
      return '<article class="member-card" style="--member:' + U.esc(m.colore || "#f5a524") + '"><div class="member-top"><span class="avatar" style="background:' + U.esc(m.colore || "#f5a524") + '">' + U.esc(initials(m)) + '</span><div class="member-id"><h3>' + U.esc(m.nome + " " + m.cognome) + '</h3><span class="tag">' + U.esc(m.relazione) + "</span></div>" +
        '<div class="member-actions"><button class="icon-btn btn-xs" onclick="VF.views.openMemberForm(\'' + m.id + '\')" title="Modifica">' + UI.ico("edit") + '</button><button class="icon-btn btn-xs" onclick="VF.views.deleteMember(\'' + m.id + '\')" title="Elimina">' + UI.ico("trash") + "</button></div></div>" +
        '<div class="member-meta">' + (age != null ? "<div><span>Età</span><strong>" + age + " anni</strong></div>" : "") + '<div><span>Nato/a</span><strong>' + U.fmtDate(m.dataNascita) + "</strong></div>" + '<div><span>Documenti</span><strong>' + docs + "</strong></div>" + '<div><span>Attività</span><strong>' + D.familyEvents(m.id).length + "</strong></div></div>" +
        (m.cf ? '<p class="cf-line"><span>Codice fiscale</span><strong>' + U.esc(m.cf) + "</strong></p>" : "") +
        (next ? '<div class="member-next"><span class="dot-cat" style="background:' + U.esc(m.colore || "#f5a524") + '"></span><span><strong>' + U.esc(next.titolo) + "</strong><span>" + U.fmtDate(next.data) + (next.ora ? " · " + U.esc(next.ora) : "") + "</span></span>" + Ch.pill(Ch.fmtDays(U.daysUntil(next.data)), Ch.dayClass(U.daysUntil(next.data))) + "</div>" : '<p class="small mut">Nessun impegno in arrivo.</p>') +
        (m.note ? '<p class="member-note">' + U.esc(m.note) + "</p>" : "") +
        '<div class="member-foot"><button class="btn btn-ghost btn-sm" onclick="VF.views.openFamilyEventUpload({memberId:\'' + m.id + '\'})">' + UI.ico("upload") + ' Attività</button><button class="btn btn-ghost btn-sm" onclick="VF.views.openDocumentUpload({memberId:\'' + m.id + '\'})">' + UI.ico("upload") + " Documento</button></div></article>";
    }).join("") + "</div>" : Ch.emptyState("users", "Nessun familiare", "Aggiungi i profili della tua famiglia per condividere attività e documenti.", '<button class="btn btn-primary" onclick="VF.views.openMemberForm()">' + UI.ico("plus") + " Aggiungi familiare</button>");
    var toolbar = '<div class="tabs-row"><button class="tab' + (!filter ? " active" : "") + '" onclick="VF.views.setFamMember(\'\')">Tutti</button>' +
      members.map(function (m) { return '<button class="tab' + (filter === m.id ? " active" : "") + '" onclick="VF.views.setFamMember(\'' + m.id + '\')">' + U.esc(m.nome) + "</button>"; }).join("") +
      '<span class="spacer"></span><label class="check-label inline"><input type="checkbox" ' + (showAll ? "checked" : "") + ' onchange="VF.views.toggleFamAll(this.checked)"><span>Mostra anche passate</span></label></div>';
    var evList = events.length ? '<div class="timeline">' + events.map(function (e) {
      var m = members.filter(function (x) { return x.id === e.memberId; })[0];
      var days = U.daysUntil(e.data);
      return '<div class="timeline-row' + (e.completato ? " done" : "") + '"><span class="timeline-dot" style="background:' + U.esc(m ? m.colore : "#f5a524") + '"></span><div class="timeline-card"><div class="timeline-head"><div><span class="tag">' + U.esc(e.tipo) + "</span><h3>" + U.esc(e.titolo) + "</h3><p class=\"small mut\">" + U.fmtDate(e.data) + (e.ora ? " · ore " + U.esc(e.ora) : "") + (m ? " · " + U.esc(m.nome) : "") + (e.importo ? " · " + U.eur(e.importo) : "") + "</p></div>" +
        '<div class="timeline-right">' + (e.completato ? Ch.pill("Completata", "ok") : Ch.pill(Ch.fmtDays(days), Ch.dayClass(days))) + '<div class="inline-actions">' + (!e.completato ? '<button class="icon-btn btn-xs" onclick="VF.views.completeFamilyEvent(\'' + e.id + '\',true)" title="Completa">' + UI.ico("check") + "</button>" : '<button class="icon-btn btn-xs" onclick="VF.views.completeFamilyEvent(\'' + e.id + '\',false)" title="Ripristina">' + UI.ico("undo") + "</button>") + '<button class="icon-btn btn-xs" onclick="VF.views.openFamilyEventForm(\'' + e.id + '\')" title="Modifica">' + UI.ico("edit") + '</button><button class="icon-btn btn-xs" onclick="VF.views.deleteFamilyEvent(\'' + e.id + '\')" title="Elimina">' + UI.ico("trash") + "</button></div></div></div>" +
        (e.note ? '<p class="small">' + U.esc(e.note) + "</p>" : "") + (e.promemoria ? '<p class="small mut">' + UI.ico("bell") + " Promemoria " + U.esc(e.promemoria) + " giorni prima</p>" : "") +
        (V.hasAttachment(e) ? '<div class="file-row">' + V.attachBadge(e) + V.fileButton(e) + V.fileActions(e) + "</div>" : "") + "</div></div>";
    }).join("") + "</div>" : Ch.emptyState("calendar", showAll ? "Nessuna attività" : "Nessun impegno in arrivo", "Carica una comunicazione, una ricevuta o un promemoria: compilo i campi e salvo subito l'attività.", '<button class="btn btn-primary" onclick="VF.views.openFamilyEventUpload()">' + UI.ico("upload") + " Carica attività</button>");
    var shared = s.events.filter(function (e) { return e.tipo === "Spesa condivisa" && U.monthKey(e.data) === U.currentMonthKey(); });
    var sharedBox = '<section class="card"><div class="card-head"><div><h3>Spese condivise del mese</h3><p class="card-sub">' + U.eur(s.sharedMonth) + " in " + shared.length + " voci</p></div><button class=\"icon-btn btn-xs\" onclick=\"VF.views.openFamilyEventUpload({tipo:'Spesa condivisa'})\" title=\"Carica spesa\">" + UI.ico("plus") + "</button></div>" +
      (shared.length ? '<div class="simple-list">' + shared.map(function (e) {
        var m = members.filter(function (x) { return x.id === e.memberId; })[0];
        return '<div class="simple-row"><span class="dl-ico neutral">' + UI.ico("wallet") + '</span><div class="simple-main"><strong>' + U.esc(e.titolo) + '</strong><span>' + U.fmtDate(e.data) + (m ? " · " + U.esc(m.nome) : "") + '</span></div><strong>' + U.eur(e.importo) + "</strong></div>";
      }).join("") + "</div>" : '<p class="small mut">Nessuna spesa condivisa registrata questo mese.</p>') + "</section>";
    var docs = s.docs;
    var docsBox = '<section class="card"><div class="card-head"><div><h3>Documenti dei familiari</h3><p class="card-sub">' + docs.length + " documenti collegati</p></div></div>" +
      (docs.length ? '<div class="simple-list">' + docs.slice(0, 6).map(function (d) {
        var m = members.filter(function (x) { return x.id === d.memberId; })[0];
        return '<div class="simple-row"><span class="dl-ico neutral">' + UI.ico("folder") + '</span><div class="simple-main"><strong>' + U.esc(d.nome) + '</strong><span>' + U.esc(d.tipologia) + (m ? " · " + U.esc(m.nome) : "") + '</span></div><button class="btn btn-ghost btn-sm" onclick="VF.views.go(\'documenti\')">Apri</button></div>';
      }).join("") + "</div>" : '<p class="small mut">Nessun documento collegato ai familiari.</p>') + "</section>";
    return kpis + actions + cards + '<div class="grid-2">' + sharedBox + docsBox + "</div>" + toolbar + evList;
  };
  V.setFamMember = function (id) { V.state.famMember = id; V.render(); };
  V.toggleFamAll = function (v) { V.state.famShowAll = v; V.render(); };
  V.completeFamilyEvent = function (id, done) {
    var e = V.findRecord(db().family.events, id);
    if (!e) return;
    e.completato = !!done;
    VF.save(); V.render(); UI.toast(done ? "Attività completata." : "Attività ripristinata.");
  };
  V.openMemberForm = function (id) {
    var existing = id ? V.findRecord(db().family.members, id) : null;
    var m = existing || { nome: "", cognome: "", relazione: "Familiare", dataNascita: "", cf: "", note: "", colore: "#38bdf8", condivisione: true, promemoria: true };
    var fields = [
      { name: "nome", label: "Nome *", value: m.nome, required: true },
      { name: "cognome", label: "Cognome *", value: m.cognome, required: true },
      { name: "relazione", label: "Relazione", type: "select", options: ["Titolare", "Partner", "Figlio", "Figlia", "Genitore", "Fratello/Sorella", "Familiare"], value: m.relazione },
      { name: "dataNascita", label: "Data di nascita", type: "date", value: m.dataNascita || "" },
      { name: "cf", label: "Codice fiscale", value: m.cf || "", placeholder: "Facoltativo" },
      { name: "colore", label: "Colore", type: "color", value: m.colore || "#38bdf8" },
      { name: "note", label: "Note", type: "textarea", value: m.note || "", full: true, rows: 2 },
      { name: "condivisione", label: "Condividi attività e promemoria", type: "checkbox", value: m.condivisione !== false },
      { name: "promemoria", label: "Ricevi promemoria per le sue attività", type: "checkbox", value: m.promemoria !== false }
    ];
    UI.openForm({
      title: id ? "Modifica familiare" : "Nuovo familiare", sub: "Crea un profilo per organizzare attività e documenti.", fields: fields, submitLabel: id ? "Salva modifiche" : "Aggiungi familiare",
      onSubmit: function (data) {
        var rec = { id: id || U.uid(), nome: data.nome, cognome: data.cognome, relazione: data.relazione, dataNascita: data.dataNascita || "", cf: data.cf || "", note: data.note || "", colore: data.colore || "#38bdf8", condivisione: !!data.condivisione, promemoria: !!data.promemoria };
        if (id) { var i = db().family.members.findIndex(function (x) { return x.id === id; }); if (i >= 0) db().family.members[i] = rec; else db().family.members.push(rec); } else db().family.members.push(rec);
        VF.save(); UI.closeModal(); V.render(); UI.toast(id ? "Familiare aggiornato." : "Familiare aggiunto.");
      }
    });
  };
  V.deleteMember = function (id) {
    UI.confirmModal("Eliminare questo familiare? Le attività collegate resteranno ma senza profilo.", function () {
      db().family.members = db().family.members.filter(function (x) { return x.id !== id; });
      VF.save(); V.state.famMember = ""; V.render(); UI.toast("Familiare eliminato.");
    }, "Elimina");
  };
  V.openFamilyEventUpload = function (preset) {
    preset = preset || {};
    UI.openUpload({
      kind: "family",
      options: { preset: preset },
      title: "Carica attività",
      sub: "Comunicazione, ricevuta o promemoria: riconosco titolo, tipo, data, ora e importo e salvo subito l'attività.",
      heading: "Carica il documento della famiglia",
      icon: "users",
      idle: "Seleziona il file: compilo titolo, tipo, data, ora e importo e salvo subito l'attività.",
      manualFn: function () { V.openFamilyEventForm(null, preset); },
      editFn: function (id) { V.openFamilyEventForm(id); },
      save: function (ps, res) {
        var a = V.attFields(res.att);
        var members = db().family.members || [];
        var memberId = ps.memberId || preset.memberId || V.state.famMember || (members[0] || {}).id || "";
        var rec = {
          id: U.uid(), memberId: memberId, titolo: ps.titolo || "Attività", tipo: ps.tipo || preset.tipo || "Attività",
          data: ps.data || U.todayISO(), ora: ps.ora || "", importo: ps.importo == null ? null : U.num(ps.importo),
          note: ps.note || "", condiviso: true, promemoria: ps.promemoria == null ? 1 : ps.promemoria, completato: false,
          attId: a.attId, fileName: a.fileName, fileType: a.fileType, size: a.size, dataUrl: a.dataUrl
        };
        db().family.events.push(rec);
        VF.save(); V.render();
        UI.toast("Attività \"" + rec.titolo + "\" salvata automaticamente.");
        var member = members.filter(function (m) { return m.id === rec.memberId; })[0];
        var parts = [rec.titolo, rec.tipo, U.fmtDate(rec.data) + (rec.ora ? " ore " + rec.ora : "")];
        if (member) parts.push(member.nome);
        if (rec.importo != null) parts.push(U.eur(rec.importo));
        return { rec: rec, headline: "Attività salvata automaticamente", summary: parts.join(" · ") };
      }
    });
  };
  V.openFamilyEventForm = function (id, preset) {
    preset = preset || {};
    var existing = id ? V.findRecord(db().family.events, id) : null;
    var pending = !id ? UI.takeUploadFallback("family") : null;
    var parsed = pending && pending.parsed ? pending.parsed : null;
    var defaults = { memberId: V.state.famMember || (db().family.members[0] || {}).id || "", titolo: "", tipo: "Attività", data: U.todayISO(), ora: "", importo: "", note: "", condiviso: true, promemoria: 1, completato: false, attId: "", fileName: "", fileType: "", size: 0, dataUrl: "" };
    var e = existing || Object.assign({}, defaults, preset, parsed || {});
    if (!e.memberId) e.memberId = preset.memberId || defaults.memberId;
    var attach = pending && pending.att ? pending.att : null;
    if (attach) e = Object.assign({}, e, V.attFields(attach));
    var memberOpts = db().family.members.map(function (m) { return { value: m.id, label: m.nome + " " + m.cognome }; });
    var fields = [
      { name: "titolo", label: "Titolo *", value: e.titolo, required: true, full: true, placeholder: "Es. Riunione genitori" },
      { name: "memberId", label: "Familiare", type: "select", options: memberOpts, value: e.memberId },
      { name: "tipo", label: "Tipo", type: "select", options: EVENT_TIPI, value: e.tipo },
      { name: "data", label: "Data *", type: "date", value: e.data || U.todayISO(), required: true },
      { name: "ora", label: "Ora", type: "time", value: e.ora || "" },
      { name: "importo", label: "Importo (€)", type: "number", step: "0.01", min: 0, value: e.importo },
      { name: "promemoria", label: "Promemoria (giorni prima)", type: "number", min: 0, value: e.promemoria == null ? 1 : e.promemoria },
      { name: "note", label: "Note", type: "textarea", value: e.note || "", full: true, rows: 2 },
      { name: "condiviso", label: "Condividi con la famiglia", type: "checkbox", value: e.condiviso !== false },
      { name: "completato", label: "Attività già completata", type: "checkbox", value: !!e.completato },
      { type: "section", label: "Allegato" },
      { name: "allegato", label: "Comunicazione, ricevuta o promemoria", type: "file", accept: "application/pdf,image/*", full: true, currentName: e.fileName || "", hint: "Max 2,5 MB · carica un file per compilare i campi", onchange: "VF.ui.autoFillForm(this,'family')" }
    ];
    UI.openForm({
      title: id ? "Modifica attività" : "Nuova attività", sub: "Scuola, sport, appuntamenti e spese condivise.", fields: fields, submitLabel: id ? "Salva modifiche" : "Aggiungi attività",
      topHTML: '<div id="vfFormDetect" class="detect-box">' + UI.ico("spark") + " Carica una comunicazione o una ricevuta: compilo i campi automaticamente. Puoi sempre correggerli prima di salvare.</div>",
      onSubmit: function (data) {
        var a = V.attachmentMeta(existing || attach, data.allegato);
        var rec = { id: id || U.uid(), memberId: data.memberId, titolo: data.titolo, tipo: data.tipo, data: data.data, ora: data.ora || "", importo: data.importo == null ? null : U.num(data.importo), note: data.note || "", condiviso: !!data.condiviso, promemoria: data.promemoria == null ? 1 : data.promemoria, completato: !!data.completato, attId: a.attId, fileName: a.fileName, fileType: a.fileType, size: a.size, dataUrl: a.dataUrl };
        if (id) { var i = db().family.events.findIndex(function (x) { return x.id === id; }); if (i >= 0) db().family.events[i] = rec; else db().family.events.push(rec); } else db().family.events.push(rec);
        VF.save(); UI.closeModal(); V.render(); UI.toast(id ? "Attività aggiornata." : "Attività aggiunta.");
      }
    });
  };
  V.deleteFamilyEvent = function (id) { V.deleteRecord(function () { return db().family.events; }, id, "questa attività"); };
})();
