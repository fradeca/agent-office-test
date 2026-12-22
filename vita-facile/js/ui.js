/* VitaFacile — icone, modali, toast, campi form */
(function () {
  "use strict";
  var VF = (window.VF = window.VF || {});
  var U = VF.util;
  var P = {
    grid: '<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>',
    car: '<path d="M4 16l1.6-5.1A2 2 0 0 1 7.5 9.5h9a2 2 0 0 1 1.9 1.4L20 16"/><path d="M3 16h18v4h-2.6"/><path d="M3 16v4h2.6"/><circle cx="7.5" cy="20" r="1.6"/><circle cx="16.5" cy="20" r="1.6"/><path d="M9.1 20h5.8"/>',
    work: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/><path d="M3 12h18"/><path d="M10 12v2h4v-2"/>',
    tax: '<path d="M6 2.5h12v19H6z"/><path d="M9 7h6M9 11h6M9 15h4"/><path d="M15.5 16.5l3 3M18.5 16.5l-3 3"/>',
    folder: '<path d="M3 5a1 1 0 0 1 1-1h5l2 2.5h9a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>',
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>',
    wallet: '<path d="M3 7a2 2 0 0 1 2-2h13v3"/><path d="M3 7v10a2 2 0 0 0 2 2h16a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2z"/><circle cx="16.5" cy="14" r="1.3"/>',
    heart: '<path d="M12 21s-7.5-4.6-9.6-9.1C1 8.6 3 5 6.6 5c2 0 3.7 1.1 5.4 3 1.7-1.9 3.4-3 5.4-3C21 5 23 8.6 21.6 11.9 19.5 16.4 12 21 12 21z"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.6"/><path d="M15.5 14.5a5 5 0 0 1 6 4.9"/>',
    bag: '<path d="M5 8h14l1 12H4z"/><path d="M8.5 8V6a3.5 3.5 0 0 1 7 0v2"/>',
    calendar: '<rect x="3" y="4.5" width="18" height="17" rx="2"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/><circle cx="12" cy="15" r="2.2"/>',
    bot: '<rect x="4" y="7" width="16" height="12" rx="4"/><path d="M12 3v4M9 12.5v.1M15 12.5v.1M9.5 16h5"/><circle cx="12" cy="3" r="1"/>',
    bell: '<path d="M18 9a6 6 0 1 0-12 0c0 6-2.5 7-2.5 7h17S18 15 18 9z"/><path d="M10 20a2.2 2.2 0 0 0 4 0"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4.2 1L5 14.8z"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13.5h9L17.5 7"/><path d="M10 11v5M14 11v5"/>',
    x: '<path d="M5 5l14 14M19 5L5 19"/>',
    check: '<path d="M4 12.5l5 5L20 6.5"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
    download: '<path d="M12 3v12M6.5 10.5L12 16l5.5-5.5"/><path d="M4 19h16"/>',
    upload: '<path d="M12 16V4M6.5 9.5L12 4l5.5 5.5"/><path d="M4 19h16"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    alert: '<path d="M12 3.5L22 20H2z"/><path d="M12 10v4.5M12 17.4v.1"/>',
    euro: '<circle cx="12" cy="12" r="9"/><path d="M14.5 8.5a3.6 3.6 0 1 0 0 7c-.5 0-1-.1-1.4-.4M8 10.5h6M8 13.5h6"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/><path d="M2 20h20"/>',
    file: '<path d="M6 2.5h8L19 8v13.5H6z"/><path d="M14 2.5V8h5"/><path d="M9 13h6M9 17h6"/>',
    shield: '<path d="M12 3l7 2.6v5.6c0 4.8-3 8.4-7 10-4-1.6-7-5.2-7-10V5.6z"/><path d="M9 12l2 2 4-4.5"/>',
    wrench: '<path d="M14.7 6.3a4.4 4.4 0 0 0-5.9 5.9L3 18l3 3 5.8-5.8a4.4 4.4 0 0 0 5.9-5.9L14 13l-3-3 3.7-3.7z"/>',
    fuel: '<path d="M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16"/><path d="M2.5 21h15"/><path d="M15 9l3.2 3.2c.6.6.8 1 .8 1.8V19a2 2 0 0 0 4 0v-4.2c0-.8-.3-1.5-.8-2L19 9.5"/><rect x="6.5" y="6" width="5" height="4" rx="1"/>',
    arrowRight: '<path d="M4 12h16M14 6l6 6-6 6"/>',
    arrowLeft: '<path d="M20 12H4M10 6l-6 6 6 6"/>',
    chevronLeft: '<path d="M15 5l-7 7 7 7"/>',
    chevronRight: '<path d="M9 5l7 7-7 7"/>',
    chevronUp: '<path d="M5 15l7-7 7 7"/>',
    chevronDown: '<path d="M5 9l7 7 7-7"/>',
    settings: '<path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h10M18 18h2"/><circle cx="16" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="16" cy="18" r="2"/>',
    send: '<path d="M21 3L10.5 13.5"/><path d="M21 3l-6.5 18-4-7.5L3 9.5z"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
    unlock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 7.5-2"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M14 9l2 2"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    eye: '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.6"/>',
    filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
    camera: '<path d="M4 8h3l1.5-2.5h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
    pill: '<path d="M8.5 4.5l11 11a4 4 0 0 1-5.7 5.7l-11-11a4 4 0 0 1 5.7-5.7z"/><path d="M7 15l6.5-6.5"/>',
    grad: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11.5V17c3 2.2 9 2.2 12 0v-5.5"/><path d="M22 9v6"/>',
    refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 3v5h-5"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.1"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.3"/>',
    repeat: '<path d="M4 12a6 6 0 0 1 6-6h10M17 3l3 3-3 3"/><path d="M20 12a6 6 0 0 1-6 6H4M7 21l-3-3 3-3"/>',
    card: '<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M2.5 10h19M6 15h4"/>',
    bulb: '<path d="M9 18h6M10 21h4"/><path d="M8.5 14.5a6 6 0 1 1 7 0c-.8.7-1.2 1.4-1.3 2.5H9.8c-.1-1.1-.5-1.8-1.3-2.5z"/>',
    droplet: '<path d="M12 2.5s6.5 7 6.5 12a6.5 6.5 0 0 1-13 0c0-5 6.5-12 6.5-12z"/>',
    flame: '<path d="M12 22a7 7 0 0 0 7-7c0-5-4-6.5-4.5-11C12 6 9 8 9 11c-1-.8-1.8-2-2-3.5C5.5 9.5 5 12 5 15a7 7 0 0 0 7 7z"/>',
    undo: '<path d="M9 7H4V2"/><path d="M4 7a8 8 0 1 1 2.3 8.5"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>',
    save: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/>',
    spark: '<path d="M12 2l2.2 6.3L21 10l-6.8 1.7L12 18l-2.2-6.3L3 10l6.8-1.7z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>'
  };
  function ico(name, cls) {
    return '<svg class="' + (cls || "") + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (P[name] || P.file) + "</svg>";
  }

  function toast(msg, type) {
    var root = document.getElementById("toastRoot");
    if (!root) return;
    while (root.children.length >= 3) root.removeChild(root.firstChild);
    var el = document.createElement("div");
    el.className = "toast" + (type ? " " + type : "");
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(function () {
      el.style.opacity = "0"; el.style.transition = "opacity .3s";
      setTimeout(function () { el.remove(); }, 320);
    }, 3400);
  }

  var modalOpts = {};
  function openModal(title, sub, bodyHTML, footHTML, opts) {
    opts = opts || {};
    modalOpts = opts;
    var root = document.getElementById("modalRoot");
    root.innerHTML =
      '<div class="modal-overlay" onclick="if(event.target===this)VF.closeModal()">' +
      '<div class="modal' + (opts.wide ? " modal-wide" : "") + '" role="dialog" aria-modal="true" aria-label="' + U.esc(title) + '">' +
      '<div class="modal-head"><div><h2>' + U.esc(title) + "</h2>" + (sub ? "<p>" + U.esc(sub) + "</p>" : "") + "</div>" +
      '<button type="button" class="icon-btn" onclick="VF.closeModal()" aria-label="Chiudi">' + ico("x") + "</button></div>" +
      bodyHTML + (footHTML || "") + "</div></div>";
    var f = root.querySelector(".modal input:not([type=hidden]):not([type=file]),.modal select,.modal textarea");
    if (f && !opts.noFocus) setTimeout(function () { try { f.focus(); } catch (e) {} }, 40);
  }
  function closeModal() {
    if (modalOpts && typeof modalOpts.onClose === "function") { var cb = modalOpts.onClose; modalOpts = {}; try { cb(); } catch (e) {} }
    var root = document.getElementById("modalRoot");
    if (root) root.innerHTML = "";
  }
  document.addEventListener("keydown", function (ev) { if (ev.key === "Escape") closeModal(); });

  var confirmCb = null;
  function confirmModal(message, cb, label) {
    confirmCb = cb;
    openModal("Conferma azione", "", '<div class="modal-body"><p class="confirm-text">' + U.esc(message) + "</p></div>",
      '<div class="modal-foot"><button type="button" class="btn btn-ghost" onclick="VF.closeModal()">Annulla</button>' +
      '<button type="button" class="btn btn-danger" onclick="VF.doConfirm()">' + U.esc(label || "Conferma") + "</button></div>");
  }
  function doConfirm() { var cb = confirmCb; confirmCb = null; closeModal(); if (cb) cb(); }

  function selectOptions(list, sel) {
    return (list || []).map(function (o) {
      var v = typeof o === "object" ? o.value : o;
      var l = typeof o === "object" ? o.label : o;
      return '<option value="' + U.esc(v) + '"' + (String(sel == null ? "" : sel) === String(v) ? " selected" : "") + ">" + U.esc(l) + "</option>";
    }).join("");
  }

  function fieldHTML(f) {
    if (!f) return "";
    if (f.type === "section") return '<div class="form-section">' + U.esc(f.label) + "</div>";
    if (f.type === "html") return f.html || "";
    var id = "ff-" + f.name;
    var val = f.value == null ? "" : f.value;
    var full = f.full ? " full" : "";
    var extra = f.full ? " full" : "";
    var hint = f.hint ? ' <span class="hint">' + U.esc(f.hint) + "</span>" : "";
    var attrs = "";
    if (f.required) attrs += " required";
    if (f.min != null) attrs += ' min="' + U.esc(f.min) + '"';
    if (f.max != null) attrs += ' max="' + U.esc(f.max) + '"';
    if (f.step != null) attrs += ' step="' + U.esc(f.step) + '"';
    if (f.placeholder) attrs += ' placeholder="' + U.esc(f.placeholder) + '"';
    if (f.accept) attrs += ' accept="' + U.esc(f.accept) + '"';
    if (f.disabled) attrs += " disabled";
    if (f.oninput) attrs += ' oninput="' + f.oninput + '"';
    if (f.onchange) attrs += ' onchange="' + f.onchange + '"';
    var input;
    if (f.type === "checkbox") {
      return '<div class="field field-check' + extra + '"><label class="check-label"><input type="checkbox" id="' + id + '" name="' + U.esc(f.name) + '"' + (f.value ? " checked" : "") + attrs + '><span>' + U.esc(f.label || "") + "</span></label>" + (f.hint ? '<span class="hint">' + U.esc(f.hint) + "</span>" : "") + "</div>";
    }
    if (f.type === "textarea") {
      input = '<textarea class="input" id="' + id + '" name="' + U.esc(f.name) + '" rows="' + (f.rows || 3) + '"' + attrs + ">" + U.esc(val) + "</textarea>";
    } else if (f.type === "select") {
      input = '<select class="input" id="' + id + '" name="' + U.esc(f.name) + '"' + attrs + ">" + selectOptions(f.options, val) + "</select>";
    } else if (f.type === "file") {
      input = '<input class="input input-file" id="' + id + '" name="' + U.esc(f.name) + '" type="file"' + attrs + ">" +
        (f.currentName ? '<span class="file-current">Allegato attuale: ' + U.esc(f.currentName) + "</span>" : "") +
        (f.previewHTML || "");
    } else if (f.type === "static") {
      input = '<div class="static-value">' + (f.html || U.esc(val)) + "</div>";
    } else {
      input = '<input class="input" id="' + id + '" name="' + U.esc(f.name) + '" type="' + U.esc(f.type || "text") + '" value="' + U.esc(val) + '"' + attrs + ">";
    }
    return '<div class="field' + full + '"><label for="' + id + '">' + U.esc(f.label || "") + hint + "</label>" + input + (f.help ? '<span class="hint field-help">' + U.esc(f.help) + "</span>" : "") + "</div>";
  }
  function fieldsHTML(fields) {
    return (fields || []).map(fieldHTML).join("");
  }
  function setFieldValues(map) {
    Object.keys(map || {}).forEach(function (name) {
      var v = map[name];
      if (v == null || v === "") return;
      var el = document.getElementById("ff-" + name);
      if (!el) return;
      if (el.tagName === "SELECT") {
        var ok = Array.prototype.some.call(el.options, function (o) { return String(o.value) === String(v); });
        if (ok) el.value = String(v);
        return;
      }
      if (el.type === "checkbox") { el.checked = !!v; return; }
      if (el.type === "file") return;
      el.value = String(v);
    });
  }
  var uploadCfg = null, uploadFallbacks = {};
  function uploadStatus(id, html) {
    var el = document.getElementById(id);
    if (el) el.innerHTML = html;
  }
  function openUpload(cfg) {
    cfg = cfg || {};
    uploadCfg = cfg;
    if (cfg.kind) delete uploadFallbacks[cfg.kind];
    var inputId = cfg.inputId || "vfUploadInput";
    var statusId = cfg.statusId || "vfUploadStatus";
    cfg._inputId = inputId;
    cfg._statusId = statusId;
    var body = '<div class="modal-body"><div class="payslip-upload">' +
      '<div class="payslip-upload-ico">' + ico(cfg.icon || "upload") + "</div>" +
      "<h3>" + U.esc(cfg.heading || "Carica un file") + "</h3>" +
      '<p class="small mut">' + U.esc(cfg.intro || "VitaFacile legge il file sul tuo dispositivo, compila tutti i campi e salva subito. Potrai modificare i dati in qualsiasi momento.") + "</p>" +
      '<input class="input input-file" id="' + U.esc(inputId) + '" type="file" accept="' + U.esc(cfg.accept || "application/pdf,image/*,.txt,.csv,.md") + '" onchange="VF.ui.onUploadFile(this)" aria-label="' + U.esc(cfg.heading || "Seleziona file") + '">' +
      '<div id="' + U.esc(statusId) + '" class="detect-box">' + ico("spark") + " " + U.esc(cfg.idle || "Seleziona il file: compilo i campi e salvo subito. Potrai correggere tutto dopo.") + "</div>" +
      "</div>" +
      '<p class="upload-note">' + ico("info") + " " + U.esc(cfg.note || "Elaborazione locale nel browser. Accetta PDF, immagini e file di testo. Per PDF scansionati o foto senza testo i dati vengono dedotti dal nome del file: potrai completarli manualmente.") + "</p></div>";
    var foot = '<div class="modal-foot"><button type="button" class="btn btn-ghost" onclick="VF.ui.manualUpload()">' + ico("edit") + " " + U.esc(cfg.manualLabel || "Inserimento manuale") + '</button><button type="button" class="btn btn-ghost" onclick="VF.closeModal()">Chiudi</button></div>';
    openModal(cfg.title || "Carica file", cfg.sub || "", body, foot, { wide: true, noFocus: true });
  }
  function manualUpload() {
    var cfg = uploadCfg;
    closeModal();
    if (cfg && typeof cfg.manualFn === "function") cfg.manualFn();
  }
  function uploadFallback(kind) { return uploadFallbacks[kind] || null; }
  function takeUploadFallback(kind) {
    var f = uploadFallbacks[kind] || null;
    if (f) delete uploadFallbacks[kind];
    return f;
  }
  async function onUploadFile(input) {
    var cfg = uploadCfg;
    if (!cfg) return;
    var file = input && input.files && input.files[0];
    var statusId = cfg._statusId || "vfUploadStatus";
    if (!file) return;
    uploadStatus(statusId, ico("clock") + " Analisi del file e riconoscimento dei dati in corso…");
    try {
      var res = await VF.files.analyzeDocument(file, cfg.kind, cfg.options || {});
      if (!res.ok) {
        uploadFallbacks[cfg.kind] = { att: res.att, parsed: res.parsed || {}, text: res.text || "", kind: cfg.kind };
        uploadStatus(statusId, ico("alert") + " " + U.esc(res.message || "Non sono riuscito a leggere tutti i dati dal file.") + " Il file è pronto: completa i dati manualmente." +
          '<div class="mt8"><button type="button" class="btn btn-primary btn-sm" onclick="VF.ui.manualUpload()">' + ico("edit") + " Compila manualmente</button></div>");
        input.value = "";
        return;
      }
      var out = cfg.save ? cfg.save(res.parsed, res) : null;
      if (out && out.rec) {
        var editBtn = typeof cfg.editFn === "function" ? '<button type="button" class="btn btn-ghost btn-sm" onclick="VF.ui.editUploaded(\'' + U.esc(out.rec.id) + '\')">' + ico("edit") + " Correggi i dati</button>" : "";
        var warnings = (res.warnings && res.warnings.length ? res.warnings : []).concat(out.warnings || []);
        uploadStatus(statusId, ico("check") + " <strong>" + U.esc(out.headline || "Salvato automaticamente") + "</strong>" + (out.summary ? " — " + U.esc(out.summary) : "") + "." +
          (warnings.length ? '<div class="small mut mt8">' + U.esc(warnings.join(" ")) + "</div>" : "") +
          '<div class="mt8" style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn btn-ghost btn-sm" onclick="VF.closeModal()">' + ico("check") + ' Fatto</button>' + editBtn + "</div>");
      } else {
        uploadStatus(statusId, ico("alert") + " Salvataggio non riuscito.");
      }
      input.value = "";
    } catch (err) {
      uploadStatus(statusId, ico("alert") + " " + U.esc(err && err.message ? err.message : "Impossibile analizzare il file."));
      input.value = "";
    }
  }
  function editUploaded(id) {
    var cfg = uploadCfg;
    closeModal();
    if (cfg && typeof cfg.editFn === "function") cfg.editFn(id);
  }
  function fileSig(file) {
    return [file && file.name || "", file && file.size || 0, file && file.lastModified || 0, file && file.type || ""].join("|");
  }
  function autoFillForm(input, kind, boxId) {
    var file = input && input.files && input.files[0];
    if (!file) return;
    var box = document.getElementById(boxId || "vfFormDetect");
    function show(html) { if (box) box.innerHTML = html; }
    show(ico("clock") + " Analisi del file in corso…");
    /* Elabora il file una sola volta: al salvataggio del form si riusa lo stesso allegato. */
    var sig = fileSig(file);
    var attPromise = VF.files.processAttachment(file);
    input._vfAttSig = sig;
    input._vfAtt = null;
    input._vfAttPromise = attPromise;
    attPromise.then(function (att) {
      if (input._vfAttSig === sig) input._vfAtt = att;
    }, function () {
      /* La promise rifiutata non deve restare riutilizzabile: al prossimo salvataggio si riprova. */
      if (input._vfAttPromise === attPromise) input._vfAttPromise = null;
    });
    VF.files.analyzeDocument(file, kind, {}, attPromise).then(function (res) {
      if (res.ok !== false) setFieldValues(res.parsed || {});
      var parts = ["File analizzato: <strong>" + U.esc(res.att.fileName) + "</strong> (" + U.formatBytes(res.att.size) + ")."];
      if (res.ok !== false) parts.push("Campi compilati automaticamente: controllali e salva, oppure correggili prima di salvare.");
      if (!res.text && /pdf/i.test(res.att.fileType)) parts.push("Il PDF sembra una scansione senza testo: controlla e completa i dati.");
      if (res.warnings && res.warnings.length) parts.push(res.warnings.join(" "));
      if (res.message && !res.ok) parts.push(res.message + " Il file verrà comunque allegato al salvataggio.");
      show(ico(res.ok ? "check" : "alert") + " " + parts.join(" "));
    }).catch(function (err) {
      show(ico("alert") + " " + U.esc(err && err.message ? err.message : "Impossibile analizzare il file."));
    });
  }

  var forms = {}, formSeq = 0;
  function openForm(opts) {
    var formId = "vfForm_" + (++formSeq);
    forms[formId] = opts;
    var body = (opts.intro ? '<div class="modal-body"><p class="form-intro">' + opts.intro + "</p></div>" : "") +
      '<form id="' + formId + '" onsubmit="return VF.ui.submitForm(event,\'' + formId + '\')"><div class="modal-body">' +
      (opts.topHTML || "") + '<div class="form-grid">' + fieldsHTML(opts.fields) + "</div>" + (opts.bottomHTML || "") + "</div>" +
      '<div class="modal-foot"><button type="button" class="btn btn-ghost" onclick="VF.closeModal()">Annulla</button>' +
      '<button type="submit" class="btn btn-primary" id="' + formId + '_btn">' + U.esc(opts.submitLabel || "Salva") + "</button></div></form>";
    openModal(opts.title, opts.sub || "", body, "", { wide: !!opts.wide, className: opts.className });
  }
  async function submitForm(ev, formId) {
    ev.preventDefault();
    var opts = forms[formId];
    if (!opts) return false;
    var form = document.getElementById(formId);
    if (!form) return false;
    var btn = document.getElementById(formId + "_btn");
    if (btn) { btn.disabled = true; btn.textContent = "Salvataggio..."; }
    try {
      var data = {};
      var fields = opts.fields || [];
      for (var i = 0; i < fields.length; i++) {
        var f = fields[i];
        if (!f || f.type === "section" || f.type === "html" || f.type === "static") continue;
        var el = form.elements[f.name];
        if (!el) continue;
        if (f.type === "checkbox") data[f.name] = !!el.checked;
        else if (f.type === "file") {
          var file = el.files && el.files[0];
          if (file) {
            var sig = fileSig(file);
            if (el._vfAttSig === sig && (el._vfAtt || el._vfAttPromise)) {
              try {
                data[f.name] = el._vfAtt || await el._vfAttPromise;
              } catch (attErr) {
                el._vfAtt = null;
                el._vfAttPromise = null;
                throw attErr;
              }
            } else {
              data[f.name] = await VF.files.processAttachment(file);
            }
          }
        } else if (f.type === "number") {
          data[f.name] = el.value === "" ? null : parseFloat(el.value);
        } else {
          data[f.name] = typeof el.value === "string" ? el.value.trim() : el.value;
          if (f.type === "password" && data[f.name] === "" && opts.keepSecretEmpty) delete data[f.name];
        }
      }
      var res = await opts.onSubmit(data, form);
      if (res !== false) {
        delete forms[formId];
        /* Se onSubmit ha aperto un altro modale (es. chiave di recupero), non chiuderlo. */
        if (document.getElementById(formId)) closeModal();
      }
    } catch (err) {
      if (btn) { btn.disabled = false; btn.textContent = opts.submitLabel || "Salva"; }
      toast(err && err.message ? err.message : "Errore durante il salvataggio.", "err");
    }
    return false;
  }

  VF.ui = {
    P: P, ico: ico,
    toast: toast, openModal: openModal, closeModal: closeModal,
    confirmModal: confirmModal, doConfirm: doConfirm,
    selectOptions: selectOptions, fieldHTML: fieldHTML, fieldsHTML: fieldsHTML,
    setFieldValues: setFieldValues, openUpload: openUpload, onUploadFile: onUploadFile,
    manualUpload: manualUpload, editUploaded: editUploaded, autoFillForm: autoFillForm,
    uploadFallback: uploadFallback, takeUploadFallback: takeUploadFallback,
    openForm: openForm, submitForm: submitForm
  };
  VF.closeModal = closeModal;
  VF.doConfirm = doConfirm;
  VF.ico = ico;
})();
