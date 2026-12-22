/* VitaFacile — viste: infrastruttura, scadenze, notifiche, calendario giorno */
(function () {
  "use strict";
  var VF = (window.VF = window.VF || {});
  var U = VF.util, UI = VF.ui, Ch = VF.charts, D = VF.deadlines, C = VF.calc;
  var V = (VF.views = VF.views || {});
  V.state = V.state || { view: "dashboard", docQ: "", docType: "tutti", fiscoAnno: null, casaProp: "", finMonth: "", healthFilter: "tutti", famMember: "", famShowAll: false, calMode: "mese", calDate: U.todayISO(), calCat: "tutte", calShowDone: false };
  function db() { return VF.db(); }
  V.db = db;

  var TITLES = {
    dashboard: ["Panoramica", "La tua vita quotidiana, in un unico posto"],
    garage: ["Garage", "Garage Manager Pro integrato in VitaFacile"],
    lavoro: ["Lavoro e stipendio", "Buste paga, RAL, TFR, ferie e simulazioni"],
    fisco: ["Fisco e dichiarazione dei redditi", "730, CU, F24 e spese detraibili, anno per anno"],
    documenti: ["Documenti personali", "Archivio digitale con scadenze e riconoscimento automatico"],
    casa: ["Casa", "Immobili, bollette, consumi, manutenzioni e garanzie"],
    finanze: ["Finanze personali", "Entrate, uscite, budget, abbonamenti e obiettivi"],
    salute: ["Salute", "Visite, referti, farmaci, certificati e spese sanitarie"],
    famiglia: ["Famiglia", "Profili, attività condivise, scuola e appuntamenti"],
    acquisti: ["Acquisti e garanzie", "Prodotti, scontrini, garanzie e riparazioni"],
    calendario: ["Calendario e scadenze", "Tutte le scadenze e le attività in un unico calendario"],
    assistente: ["Assistente AI", "Domande sui tuoi dati, con autorizzazioni sotto controllo"]
  };
  var TOP_ACTIONS = {
    dashboard: { label: "+ Scadenza", action: "VF.views.openDeadlineUpload()" },
    lavoro: { label: "+ Busta paga", action: "VF.views.openPayslipUpload()" },
    fisco: { label: "+ Documento fiscale", action: "VF.views.openTaxUpload()" },
    documenti: { label: "+ Documento", action: "VF.views.openDocumentUpload()" },
    casa: { label: "+ Bolletta", action: "VF.views.openBillUpload()" },
    finanze: { label: "+ Movimento", action: "VF.views.openMovementUpload()" },
    salute: { label: "+ Voce sanitaria", action: "VF.views.openHealthUpload()" },
    famiglia: { label: "+ Attività", action: "VF.views.openFamilyEventUpload()" },
    acquisti: { label: "+ Prodotto", action: "VF.views.openPurchaseUpload()" },
    calendario: { label: "+ Scadenza", action: "VF.views.openDeadlineUpload()" },
    assistente: { label: "+ Nuova chat", action: "VF.views.newChat()" },
    garage: { label: "Apri Garage", action: "VF.views.openGarageWindow()" }
  };

  V.go = function (view) {
    V.state.view = view;
    var sidebar = document.getElementById("sidebar");
    if (sidebar) sidebar.classList.remove("open");
    var scrim = document.getElementById("sidebarScrim");
    if (scrim) scrim.classList.remove("show");
    V.render();
    try { history.replaceState(null, "", "#" + view); } catch (e) {}
  };
  V.render = function () {
    if (!db()) {
      if (VF.openRecovery) { try { VF.openRecovery(new Error("L'archivio non è disponibile. Sblocca l'app o importa un backup.")); } catch (e) {} }
      return;
    }
    var view = V.state.view || "dashboard";
    var content = document.getElementById("content");
    var host = document.getElementById("garageHost");
    if (view === "garage") {
      if (content) content.hidden = true;
      if (host) host.hidden = false;
    } else {
      if (host) host.hidden = true;
      if (content) {
        content.hidden = false;
        var fn = V[view] || V.dashboard;
        content.innerHTML = fn.call(V);
        content.setAttribute("tabindex", "-1");
      }
    }
    V.updateChrome();
    if (view === "assistente" && V.scrollChatToBottom) setTimeout(V.scrollChatToBottom, 40);
    if (view === "assistente") {
      var inp = document.getElementById("aiInput");
      if (inp && !VF.aiBusy) setTimeout(function () { try { inp.focus(); } catch (e) {} }, 80);
    }
  };
  V.updateChrome = function () {
    var view = V.state.view || "dashboard";
    var t = TITLES[view] || ["VitaFacile", ""];
    var titleEl = document.getElementById("pageTitle"), subEl = document.getElementById("pageSub");
    if (titleEl) titleEl.textContent = t[0];
    if (subEl) subEl.textContent = t[1];
    document.title = "VitaFacile · " + t[0];
    document.querySelectorAll(".nav-item[data-view]").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-view") === view);
    });
    var action = TOP_ACTIONS[view];
    var top = document.getElementById("topbarAction");
    if (top) top.innerHTML = action ? '<button class="btn btn-primary" onclick="' + action.action + '">' + U.esc(action.label) + "</button>" : "";
    var alerts = D.alerts();
    var bell = document.getElementById("bellBadge");
    if (bell) { bell.hidden = !alerts.length; bell.textContent = alerts.length; }
    var navBadge = document.getElementById("navDeadlineBadge");
    if (navBadge) { navBadge.hidden = !alerts.length; navBadge.textContent = alerts.length; }
    var aiBadge = document.getElementById("navAiBadge");
    if (aiBadge) aiBadge.hidden = !!db().settings.ai.consentConfirmed;
    var foot = document.getElementById("footSummary");
    if (foot) foot.textContent = D.collect({ hideCompleted: true }).length + " scadenze attive · " + db().documents.length + " documenti";
    var prof = document.getElementById("profileChip");
    if (prof) prof.textContent = db().profile.nome || "Profilo";
  };
  V.openGarageWindow = function () { window.open("garage/index.html", "_blank"); };
  V.reloadGarage = function () {
    var f = document.getElementById("garageFrame");
    if (f) f.src = "garage/index.html?v=" + Date.now();
  };
  /* ---------- allegati: metadati, riferimenti sicuri per gli onclick, risoluzione ---------- */
  var atts = {}, attQueue = [], attSeq = 0;
  V.attFields = function (att) {
    att = att || {};
    var dataUrl = typeof att.dataUrl === "string" && /^data:/i.test(att.dataUrl) ? att.dataUrl : "";
    var size = Number(att.size);
    if (!isFinite(size) || size < 0) size = 0;
    if (!size && dataUrl && VF.attachments && VF.attachments.dataUrlSize) {
      try { size = VF.attachments.dataUrlSize(dataUrl); } catch (e) {}
    }
    return {
      attId: typeof att.attId === "string" ? att.attId : "",
      fileName: att.fileName || (att.attId ? "allegato" : ""),
      fileType: att.fileType || "",
      size: size,
      dataUrl: dataUrl
    };
  };
  V.hasAttachment = function (rec) {
    if (!rec) return false;
    if (typeof rec.attId === "string" && rec.attId) return true;
    return typeof rec.dataUrl === "string" && /^data:/i.test(rec.dataUrl);
  };
  /* Conserva i metadati dell'allegato esistente quando il form non riceve un nuovo file. */
  V.attachmentMeta = function (existing, incoming) {
    if (V.hasAttachment(incoming)) return V.attFields(incoming);
    if (V.hasAttachment(existing)) return V.attFields(existing);
    return V.attFields(null);
  };
  V.attRef = function (att) {
    var a = V.attFields(att);
    if (!V.hasAttachment(a)) return "";
    var token = "a" + (++attSeq).toString(36);
    atts[token] = a;
    attQueue.push(token);
    if (attQueue.length > 200) { var old = attQueue.shift(); delete atts[old]; }
    return token;
  };
  V.resolveAttachment = function (ref) {
    if (typeof ref === "string") {
      if (atts[ref]) return V.attFields(atts[ref]);
      return V.attFields({ attId: ref });
    }
    return V.attFields(ref);
  };
  V.attachBadge = function (att) {
    if (!att || !(att.fileName || (typeof att.attId === "string" && att.attId))) return "";
    var label = att.fileName || "Allegato";
    var type = /pdf/i.test(att.fileType || "") || /\.pdf$/i.test(label) ? "PDF" : (/^image\//i.test(att.fileType || "") || /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(label) ? "IMG" : "FILE");
    return '<span class="file-tag">' + UI.ico("file") + U.esc(type) + " · " + U.esc(label) + "</span>";
  };
  V.fileActions = function (att) {
    if (!V.hasAttachment(att)) return "";
    var token = V.attRef(att);
    if (!token) return "";
    return '<button type="button" class="btn btn-ghost btn-sm" onclick="VF.files.downloadAttachment(VF.views.resolveAttachment(\'' + token + '\'))" title="Scarica allegato">' + UI.ico("download") + " Scarica</button>";
  };
  V.fileButton = function (att) {
    if (!V.hasAttachment(att)) return "";
    var token = V.attRef(att);
    if (!token) return "";
    return '<button type="button" class="icon-btn btn-xs" title="Apri allegato" onclick="VF.views.openAttachment(\'' + token + '\')">' + UI.ico("eye") + "</button>";
  };
  V.openAttachment = function (ref) {
    var att = V.resolveAttachment(ref);
    if (!V.hasAttachment(att)) { UI.toast("Nessun allegato.", "err"); return; }
    function show(a) {
      if (!a || !a.dataUrl) { UI.toast("Allegato non trovato nell'archivio locale.", "err"); return; }
      var fileName = a.fileName || "Allegato";
      var isImg = /^data:image\//i.test(a.dataUrl) || /^image\//i.test(a.fileType || "");
      var isPdf = /^data:application\/pdf/i.test(a.dataUrl) || /pdf/i.test(a.fileType || "") || /\.pdf$/i.test(fileName);
      var media;
      if (isImg) media = '<img src="' + U.esc(a.dataUrl) + '" alt="' + U.esc(fileName) + '">';
      else if (isPdf) media = '<iframe src="' + U.esc(a.dataUrl) + '" title="' + U.esc(fileName) + '"></iframe>';
      else media = '<p class="small mut">Anteprima non disponibile per questo tipo di file. Usa Scarica per aprirlo sul dispositivo.</p>';
      var token = V.attRef(a);
      var body = '<div class="modal-body"><div class="attachment-view">' + media + "</div></div>" +
        '<div class="modal-foot"><button class="btn btn-ghost" onclick="VF.closeModal()">Chiudi</button><button class="btn btn-primary" onclick="VF.files.downloadAttachment(VF.views.resolveAttachment(\'' + token + '\'))">' + UI.ico("download") + " Scarica</button></div>";
      UI.openModal(fileName, "", body, "", { wide: true, noFocus: true });
    }
    if (att.dataUrl) { show(att); return; }
    if (VF.files && VF.files.resolveAttachment) {
      VF.files.resolveAttachment(att).then(function (rec) { if (rec) show(rec); else UI.toast("Allegato non trovato nell'archivio locale.", "err"); }, function () { UI.toast("Impossibile aprire l'allegato.", "err"); });
    } else UI.toast("Allegato non trovato nell'archivio locale.", "err");
  };
  V.findRecord = function (arr, id) { for (var i = 0; i < (arr || []).length; i++) if (arr[i].id === id) return arr[i]; return null; };
  V.deleteRecord = function (getArr, id, name, msg, after) {
    UI.confirmModal(msg || ("Eliminare \"" + name + "\"? L'operazione non può essere annullata."), function () {
      var arr = getArr();
      var idx = arr.findIndex(function (x) { return x.id === id; });
      if (idx >= 0) arr.splice(idx, 1);
      VF.save();
      if (after) after();
      V.render();
      UI.toast("Elemento eliminato.");
    }, "Elimina");
  };

  /* ---------- scadenze ---------- */
  V.deadlineRow = function (item, opts) {
    opts = opts || {};
    var cls = item.completata ? "done" : item.status.key;
    return '<button type="button" class="dl-row ' + cls + '" onclick="VF.views.openDeadlineModal(\'' + item.id + '\')">' +
      '<span class="dl-ico ' + item.status.pill + '">' + UI.ico(item.icon || D.iconForCategory(item.categoria)) + "</span>" +
      '<span class="dl-main"><strong>' + U.esc(item.titolo) + '</strong><span>' + U.esc(item.categoria) + " · " + U.fmtDate(item.data) + (item.importo ? " · " + U.eur(item.importo) : "") + "</span></span>" +
      '<span class="dl-right">' + Ch.pill(item.completata ? "Completata" : Ch.fmtDays(item.days), item.completata ? "ok" : item.status.pill) + (item.priorita === "alta" && !item.completata ? '<span class="prio-dot" title="Priorità alta"></span>' : "") + "</span></button>";
  };
  V.openDeadlineModal = function (id) {
    var item = D.find(id);
    if (!item) { UI.toast("Scadenza non trovata.", "err"); return; }
    var body = '<div class="modal-body"><div class="detail-head"><span class="dl-ico ' + item.status.pill + '">' + UI.ico(item.icon || D.iconForCategory(item.categoria)) + '</span><div><h3>' + U.esc(item.titolo) + '</h3><p class="mut small">' + U.esc(item.sourceLabel) + " · " + U.esc(item.categoria) + "</p></div></div>" +
      '<div class="detail-grid"><div><span>Data</span><strong>' + U.fmtDate(item.data) + "</strong></div><div><span>Stato</span><strong>" + Ch.pill(item.completata ? "Completata" : item.status.label, item.status.pill) + '</strong></div><div><span>Giorni</span><strong>' + U.esc(Ch.fmtDays(item.days)) + "</strong></div><div><span>Priorità</span><strong>" + U.esc(U.cap(item.priorita || "media")) + "</strong></div>" +
      (item.importo ? "<div><span>Importo</span><strong>" + U.eur(item.importo) + "</strong></div>" : "") +
      (item.promemoria ? "<div><span>Promemoria</span><strong>" + U.esc(item.promemoria) + " giorni prima</strong></div>" : "") +
      (item.note ? '<div class="full"><span>Note</span><strong class="note-text">' + U.esc(item.note) + "</strong></div>" : "") + "</div>" +
      (V.hasAttachment(item) ? '<div class="file-row">' + V.attachBadge(item) + V.fileButton(item) + V.fileActions(item) + "</div>" : "") + "</div>";
    var foot = '<div class="modal-foot">' +
      (!item.completata ? '<button class="btn btn-teal" onclick="VF.views.setDeadlineDone(\'' + item.id + '\',true)">' + UI.ico("check") + " Completa</button>" : '<button class="btn btn-ghost" onclick="VF.views.setDeadlineDone(\'' + item.id + '\',false)">' + UI.ico("undo") + " Ripristina</button>") +
      '<button class="btn btn-ghost" onclick="VF.views.postponeDeadline(\'' + item.id + '\',7)">+7 gg</button>' +
      '<button class="btn btn-ghost" onclick="VF.views.postponeDeadline(\'' + item.id + '\',30)">+30 gg</button>' +
      (item.editable ? '<button class="btn btn-ghost" onclick="VF.views.openDeadlineForm(\'' + item.manualId + '\')">' + UI.ico("edit") + " Modifica</button>" : '<button class="btn btn-ghost" onclick="VF.views.go(\'' + item.sourceView + '\');VF.closeModal()">' + UI.ico("arrowRight") + " Apri sezione</button>") +
      (item.editable ? '<button class="btn btn-danger" onclick="VF.views.deleteDeadline(\'' + item.manualId + '\')">' + UI.ico("trash") + "</button>" : "") +
      "</div>";
    UI.openModal("Dettaglio scadenza", "", body, foot);
  };
  V.setDeadlineDone = function (id, done) {
    if (D.complete(id, done)) { UI.closeModal(); V.render(); UI.toast(done ? "Scadenza completata." : "Scadenza ripristinata."); }
  };
  V.postponeDeadline = function (id, days) {
    if (D.postpone(id, days)) { UI.closeModal(); V.render(); UI.toast("Scadenza posticipata di " + days + " giorni."); }
  };
  V.deleteDeadline = function (id) {
    V.deleteRecord(function () { return db().deadlines; }, id, "questa scadenza", "Eliminare questa scadenza manuale?", function () { UI.closeModal(); });
  };
  V.openDeadlineUpload = function (preset) {
    preset = preset || {};
    UI.openUpload({
      kind: "deadline",
      title: "Carica scadenza",
      sub: "Bolletta, bollo, multa, contratto o avviso: riconosco titolo, categoria, data, importo e priorità e salvo subito.",
      heading: "Carica il documento della scadenza",
      icon: "calendar",
      idle: "Seleziona il file: compilo titolo, categoria, data, importo e promemoria e salvo subito la scadenza.",
      manualFn: function () { V.openDeadlineForm(null, preset); },
      editFn: function (id) { V.openDeadlineForm(id); },
      save: function (ps, res) {
        var att = res.att, a = V.attFields(att);
        var cat = D.categories.indexOf(ps.categoria) >= 0 ? ps.categoria : "Altro";
        var rec = {
          id: U.uid(), titolo: ps.titolo || "Scadenza", categoria: cat, data: ps.data || preset.data || U.todayISO(),
          importo: ps.importo == null ? null : U.num(ps.importo), priorita: ps.priorita || "media",
          promemoria: ps.promemoria == null ? 15 : ps.promemoria, note: ps.note || "", completata: false,
          attId: a.attId, fileName: a.fileName, fileType: a.fileType, size: a.size, dataUrl: a.dataUrl
        };
        db().deadlines.push(rec);
        VF.save(); V.render();
        UI.toast("Scadenza \"" + rec.titolo + "\" salvata automaticamente.");
        var parts = [rec.titolo, rec.categoria, U.fmtDate(rec.data)];
        if (rec.importo != null) parts.push(U.eur(rec.importo));
        if (rec.priorita === "alta") parts.push("priorità alta");
        return { rec: rec, headline: "Scadenza salvata automaticamente", summary: parts.join(" · ") };
      }
    });
  };
  V.openDeadlineForm = function (id, preset) {
    preset = preset || {};
    var existing = id ? V.findRecord(db().deadlines, id) : null;
    var pending = !id ? UI.takeUploadFallback("deadline") : null;
    var parsed = pending && pending.parsed ? pending.parsed : null;
    var defaults = { titolo: "", categoria: "Casa", data: U.todayISO(), importo: null, priorita: "media", promemoria: 15, note: "", completata: false, attId: "", fileName: "", fileType: "", size: 0, dataUrl: "" };
    var rec = existing || Object.assign({}, defaults, preset, parsed || {});
    if (D.categories.indexOf(rec.categoria) < 0) rec = Object.assign({}, rec, { categoria: "Altro" });
    var attach = pending && pending.att ? pending.att : null;
    if (attach) rec = Object.assign({}, rec, V.attFields(attach));
    var fields = [
      { name: "titolo", label: "Titolo *", value: rec.titolo, required: true, full: true, placeholder: "Es. Rinnovo assicurazione casa" },
      { name: "categoria", label: "Categoria", type: "select", options: D.categories, value: rec.categoria },
      { name: "data", label: "Data *", type: "date", value: rec.data || U.todayISO(), required: true },
      { name: "importo", label: "Importo (€)", type: "number", step: "0.01", min: 0, value: rec.importo == null ? "" : rec.importo },
      { name: "priorita", label: "Priorità", type: "select", options: [{ value: "alta", label: "Alta" }, { value: "media", label: "Media" }, { value: "bassa", label: "Bassa" }], value: rec.priorita || "media" },
      { name: "promemoria", label: "Promemoria (giorni prima)", type: "number", min: 0, value: rec.promemoria == null ? 15 : rec.promemoria },
      { name: "note", label: "Note", type: "textarea", value: rec.note || "", full: true, rows: 3 },
      { name: "allegato", label: "Documento o avviso", type: "file", accept: "application/pdf,image/*", full: true, currentName: rec.fileName || "", hint: "Max 2,5 MB · carica un file per compilare i campi", onchange: "VF.ui.autoFillForm(this,'deadline')" }
    ];
    UI.openForm({
      title: id ? "Modifica scadenza" : "Nuova scadenza", sub: "La scadenza comparirà nel calendario e nella dashboard.", fields: fields,
      submitLabel: id ? "Salva modifiche" : "Aggiungi scadenza",
      topHTML: '<div id="vfFormDetect" class="detect-box">' + UI.ico("spark") + " Carica un documento o un avviso: compilo i campi automaticamente. Puoi sempre correggerli prima di salvare.</div>",
      onSubmit: function (data) {
        var a = V.attachmentMeta(existing || attach, data.allegato);
        var r = {
          id: id || U.uid(), titolo: data.titolo, categoria: data.categoria || "Altro", data: data.data,
          importo: data.importo == null ? null : U.num(data.importo), priorita: data.priorita || "media", promemoria: data.promemoria == null ? 15 : data.promemoria,
          note: data.note || "", completata: existing ? !!existing.completata : false, completatoIl: existing ? existing.completatoIl || "" : "",
          attId: a.attId, fileName: a.fileName, fileType: a.fileType, size: a.size, dataUrl: a.dataUrl
        };
        if (id) { var idx = db().deadlines.findIndex(function (x) { return x.id === id; }); if (idx >= 0) db().deadlines[idx] = r; else db().deadlines.push(r); }
        else db().deadlines.push(r);
        VF.save(); UI.closeModal(); V.render(); UI.toast(id ? "Scadenza aggiornata." : "Scadenza aggiunta.");
      }
    });
  };

  /* ---------- notifiche ---------- */
  V.openNotificationsModal = function () {
    var alerts = D.alerts();
    var body = '<div class="modal-body">' + (alerts.length ? '<div class="notif-list">' + alerts.map(function (i) {
      return '<button type="button" class="notif-row ' + i.status.key + '" onclick="VF.views.openDeadlineModal(\'' + i.id + '\')">' + '<span class="dl-ico ' + i.status.pill + '">' + UI.ico(i.icon) + '</span><span class="dl-main"><strong>' + U.esc(i.titolo) + '</strong><span>' + U.esc(i.categoria) + " · " + U.fmtDate(i.data) + '</span></span><span class="dl-right">' + Ch.pill(Ch.fmtDays(i.days), i.status.pill) + "</span></button>";
    }).join("") + "</div>" : Ch.emptyState("bell", "Nessuna notifica urgente", "Le scadenze entro " + (db().settings.notifications.daysBefore || 15) + " giorni compariranno qui.")) + "</div>" +
      '<div class="modal-foot"><button class="btn btn-ghost" onclick="VF.closeModal()">Chiudi</button><button class="btn btn-primary" onclick="VF.views.enableNotifications()">' + UI.ico("bell") + " Attiva notifiche browser</button></div>";
    UI.openModal("Notifiche e promemoria", "Scadenze critiche, imminenti e scadute", body, "", { wide: true });
  };
  V.enableNotifications = function () {
    if (!("Notification" in window)) { UI.toast("Il browser non supporta le notifiche.", "err"); return; }
    Notification.requestPermission().then(function (p) {
      db().settings.notifications.enabled = p === "granted";
      VF.save(); V.updateChrome();
      if (p === "granted") {
        UI.toast("Notifiche attivate.");
        try { new Notification("VitaFacile — promemoria attivi", { body: D.alerts().length + " scadenze da tenere d'occhio." }); } catch (e) {}
      } else UI.toast("Permesso notifiche non concesso.", "err");
    }).catch(function () { UI.toast("Impossibile attivare le notifiche.", "err"); });
  };

  /* ---------- calendario: giorno ---------- */
  V.openDayModal = function (iso) {
    var items = D.calendarItemsForDate(iso);
    var body = '<div class="modal-body"><p class="day-modal-date">' + U.esc(U.fmtDateLong(iso)) + "</p>" +
      (items.length ? '<div class="day-list">' + items.map(function (i) {
        if (i.kind === "deadline") {
          return '<div class="day-item"><span class="dl-ico ' + i.status.pill + '">' + UI.ico(i.icon) + '</span><div class="day-item-main"><strong>' + U.esc(i.titolo) + '</strong><span>' + U.esc(i.sourceLabel) + (i.importo ? " · " + U.eur(i.importo) : "") + '</span></div><div class="day-item-actions"><button class="btn btn-ghost btn-sm" onclick="VF.views.openDeadlineModal(\'' + i.id + '\')">Apri</button>' + (!i.completata ? '<button class="btn btn-teal btn-sm" onclick="VF.views.setDeadlineDone(\'' + i.id + '\',true)">' + UI.ico("check") + "</button>" : "") + "</div></div>";
        }
        var view = i.kind === "family" ? "famiglia" : "salute";
        return '<div class="day-item"><span class="dl-ico neutral">' + UI.ico(i.icon) + '</span><div class="day-item-main"><strong>' + U.esc(i.titolo) + '</strong><span>' + U.esc(i.sourceLabel) + (i.ora ? " · ore " + U.esc(i.ora) : "") + (i.importo ? " · " + U.eur(i.importo) : "") + '</span></div><div class="day-item-actions"><button class="btn btn-ghost btn-sm" onclick="VF.views.go(\'' + view + '\');VF.closeModal()">Apri</button></div></div>';
      }).join("") + "</div>" : '<p class="mut small">Nessuna attività in questa giornata.</p>') + "</div>" +
      '<div class="modal-foot"><button class="btn btn-ghost" onclick="VF.closeModal()">Chiudi</button><button class="btn btn-primary" onclick="VF.views.openDeadlineUpload({data:\'' + iso + '\'})">' + UI.ico("upload") + " Carica scadenza in questo giorno</button></div>";
    UI.openModal("Agenda del giorno", "", body, "", { wide: true });
  };

  /* ---------- condivisione ---------- */
  V.explainModal = function (title, text, askQuery) {
    var body = '<div class="modal-body"><div class="ai-explain">' + text.split("\n").map(function (line) {
      var t = line.trim();
      if (!t) return "";
      return "<p>" + U.esc(t).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>") + "</p>";
    }).join("") + '</div><p class="ai-disclaimer">' + UI.ico("info") + " Spiegazione generata sui dati salvati. Non sostituisce il parere di un professionista.</p></div>" +
      '<div class="modal-foot"><button class="btn btn-ghost" onclick="VF.closeModal()">Chiudi</button>' + (askQuery ? '<button class="btn btn-primary" onclick="VF.views.askFromModal(' + U.esc(JSON.stringify(askQuery)) + ')">' + UI.ico("bot") + " Chiedi all'Assistente</button>" : "") + "</div>";
    UI.openModal(title, "Lettura guidata dei tuoi dati", body, "", { wide: true });
  };
  V.askFromModal = function (q) { UI.closeModal(); V.go("assistente"); if (VF.ai) VF.ai.ask(q); };
  V.newChat = function () { if (VF.ai) VF.ai.clearHistory(); V.render(); };
})();
