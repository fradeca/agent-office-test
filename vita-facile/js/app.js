/* VitaFacile — avvio, navigazione, integrazione Garage, backup e notifiche */
(function () {
  "use strict";
  var VF = (window.VF = window.VF || {});
  var U = VF.util, UI = VF.ui, D = VF.deadlines;
  var V = VF.views;

  var NAV = [{ view: "dashboard", label: "Dashboard", icon: "grid", desc: "Panoramica personalizzata" }]
    .concat(VF.sections.map(function (s) { return { view: s.view, label: s.label, icon: s.icon, desc: s.desc }; }))
    .concat([{ view: "assistente", label: "Assistente AI", icon: "bot", desc: "Domande sui tuoi dati" }]);
  var VIEWS = NAV.map(function (n) { return n.view; });

  /* ---------- PWA: installazione su PC e telefono ---------- */
  var installEvt = null;
  function isStandalone() {
    try {
      if (window.navigator.standalone === true) return true;
      if (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) return true;
      if (window.matchMedia && window.matchMedia("(display-mode: fullscreen)").matches) return true;
    } catch (e) {}
    return false;
  }
  function installPlatform() {
    var ua = navigator.userAgent || "";
    if (/iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "ios";
    if (/android/i.test(ua)) return "android";
    return "desktop";
  }
  function refreshInstallBox() {
    var host = document.getElementById("profileInstall");
    if (!host) return;
    var platform = installPlatform(), installed = isStandalone();
    var head, desc, btn = "";
    if (installed) {
      head = "App installata su questo dispositivo";
      desc = "Si apre come app a tutto schermo e funziona offline. I dati restano sul dispositivo.";
    } else if (installEvt) {
      head = "Installa VitaFacile";
      desc = "Aggiungi l'app a questo PC o telefono: icona nella barra app / schermata Home e uso offline.";
      btn = '<button type="button" class="btn btn-primary btn-sm" onclick="VF.installApp()">' + UI.ico("download") + ' Installa app</button>';
    } else {
      head = "Installa su PC e telefono";
      desc = platform === "ios"
        ? "Safari: Condividi → Aggiungi alla schermata Home. Sul PC: Chrome/Edge → Installa app."
        : platform === "android"
          ? "Chrome: menu ⋮ → Installa app / Aggiungi alla schermata Home. Sul PC: Chrome/Edge → Installa app."
          : "Chrome/Edge: icona di installazione nella barra indirizzo oppure menu → Installa VitaFacile. Poi puoi installarla anche dal telefono.";
      btn = '<button type="button" class="btn btn-ghost btn-sm" onclick="VF.openInstallHelp()">' + UI.ico("info") + ' Come installare</button>';
    }
    host.innerHTML = '<div class="storage-row"><strong>' + U.esc(head) + '</strong>' + btn + '</div>' +
      '<div class="small mut">' + U.esc(desc) + '</div>';
  }
  VF.installApp = function () {
    if (!installEvt) { VF.openInstallHelp(); return; }
    var ev = installEvt;
    installEvt = null;
    try {
      var p = ev.prompt();
      if (p && typeof p.then === "function") p.catch(function () {});
      if (ev.userChoice && typeof ev.userChoice.then === "function") {
        ev.userChoice.then(function (choice) {
          UI.toast(choice && choice.outcome === "accepted" ? "Installazione avviata: cerca VitaFacile tra le app." : "Installazione annullata.");
          refreshInstallBox();
        }).catch(function () { refreshInstallBox(); });
      } else refreshInstallBox();
    } catch (e) { refreshInstallBox(); }
  };
  VF.openInstallHelp = function () {
    var platform = installPlatform(), installed = isStandalone();
    var steps;
    if (platform === "ios") {
      steps = "<li>Apri questa pagina in <strong>Safari</strong> (su iPhone/iPad).</li><li>Tocca <strong>Condividi</strong> e scegli <strong>Aggiungi alla schermata Home</strong>.</li><li>Conferma: VitaFacile comparirà come app e funzionerà anche offline.</li>";
    } else if (platform === "android") {
      steps = "<li>Apri questa pagina in <strong>Chrome</strong> (o Edge) sul telefono.</li><li>Tocca il menu <strong>⋮</strong> e scegli <strong>Installa app</strong> oppure <strong>Aggiungi alla schermata Home</strong>.</li><li>Conferma: VitaFacile comparirà tra le app e funzionerà anche offline.</li>";
    } else {
      steps = "<li>Su questo PC apri la pagina con <strong>Chrome</strong> o <strong>Edge</strong> (serve <code>https://</code> o <code>http://localhost</code>; in locale usa <code>avvia-server.bat</code>).</li><li>Clicca l'icona di installazione nella barra dell'indirizzo oppure menu <strong>⋮</strong> → <strong>Installa VitaFacile</strong> / <strong>App</strong>.</li><li>Per il telefono apri lo stesso indirizzo e usa le istruzioni del tuo browser (Chrome: menu → Installa app; iPhone Safari: Condividi → Aggiungi alla schermata Home).</li>";
    }
    var localNote = /^file:/i.test(location.protocol)
      ? '<p class="small" style="color:var(--yellow);margin-top:10px">Stai aprendo il file direttamente: per installare come app serve un indirizzo <code>http://localhost</code> o <code>https://</code> (vedi README o <code>avvia-server.bat</code>).</p>'
      : "";
    var body = '<div class="modal-body">' +
      '<p class="confirm-text">' + (installed ? "VitaFacile è già installata su questo dispositivo." : "Installa VitaFacile come app: si apre a tutto schermo, parte dalla schermata Home/desktop e funziona anche senza connessione.") + '</p>' +
      '<ol class="install-steps">' + steps + '</ol>' +
      '<p class="small mut">I dati (schede, allegati e Garage) restano solo sul dispositivo dove usi l\'app. Per spostarli usa <strong>Esporta backup</strong> da Profilo e importalo sull\'altro dispositivo.</p>' +
      localNote + '</div>' +
      '<div class="modal-foot">' +
      (installEvt ? '<button type="button" class="btn btn-primary" onclick="VF.installApp()">' + UI.ico("download") + ' Installa ora</button>' : "") +
      '<button type="button" class="btn btn-ghost" onclick="VF.openProfile()">Indietro</button>' +
      '<button type="button" class="btn btn-ghost" onclick="VF.closeModal()">Chiudi</button></div>';
    UI.openModal("Installare VitaFacile", "PC, Android e iPhone/iPad", body, "", { wide: true });
  };
  window.addEventListener("beforeinstallprompt", function (ev) {
    try { ev.preventDefault(); } catch (e) {}
    installEvt = ev;
    refreshInstallBox();
  });
  window.addEventListener("appinstalled", function () {
    installEvt = null;
    refreshInstallBox();
    UI.toast("VitaFacile installata sul dispositivo.");
  });

  function renderNav() {
    var host = document.getElementById("navList");
    if (!host) return;
    host.innerHTML = NAV.map(function (n) {
      var badge = n.view === "calendario" ? '<span class="nav-badge" id="navDeadlineBadge" hidden></span>' : n.view === "assistente" ? '<span class="nav-badge warn" id="navAiBadge" hidden>!</span>' : "";
      return '<button type="button" class="nav-item" data-view="' + n.view + '" onclick="VF.views.go(\'' + n.view + '\')"><span class="nav-ico">' + UI.ico(n.icon) + '</span><span class="nav-label"><strong>' + U.esc(n.label) + "</strong><small>" + U.esc(n.desc) + "</small></span>" + badge + "</button>";
    }).join("");
  }

  function toggleSidebar(open) {
    var sb = document.getElementById("sidebar"), scrim = document.getElementById("sidebarScrim");
    var isOpen = sb && sb.classList.contains("open");
    var next = open == null ? !isOpen : open;
    if (sb) sb.classList.toggle("open", next);
    if (scrim) scrim.classList.toggle("show", next);
  }

  function initGarage() {
    var host = document.getElementById("garageHost");
    if (!host) return;
    var frame = document.getElementById("garageFrame");
    if (!frame) {
      frame = document.createElement("iframe");
      frame.id = "garageFrame";
      frame.title = "Garage Manager Pro";
      frame.src = "garage/index.html";
      frame.addEventListener("load", function () { requestGarage(); });
      host.appendChild(frame);
    }
  }
  function requestGarage() {
    var frame = document.getElementById("garageFrame");
    try { if (frame && frame.contentWindow) frame.contentWindow.postMessage({ type: "vf-request-garage" }, "*"); } catch (e) {}
  }
  var refreshTimer = null;
  function scheduleGarageRefresh() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(function () {
      var view = V.state.view;
      if (view === "dashboard" || view === "calendario" || view === "finanze" || view === "documenti" || view === "assistente") {
        webkitSafeRender();
      }
    }, 220);
  }
  function webkitSafeRender() {
    if (V.state.view === "assistente") { V.updateChrome(); return; }
    V.render();
  }
  window.addEventListener("message", function (ev) {
    if (!ev.data || ev.data.type !== "vf-garage-data") return;
    var frame = document.getElementById("garageFrame");
    if (frame && ev.source && ev.source !== frame.contentWindow) return;
    if (VF.store.receiveGarage) {
      VF.store.receiveGarage(ev.data.data).then(function () { scheduleGarageRefresh(); }).catch(function () { scheduleGarageRefresh(); });
    } else {
      VF.store.setGarageCache(ev.data.data);
      try { VF.save(true); } catch (e) {}
      scheduleGarageRefresh();
    }
  });

  function openProfile() {
    var p = VF.db().profile, ai = VF.db().settings.ai, notif = VF.db().settings.notifications;
    var sec = VF.security ? VF.security.info() : { enabled: false, autoLockMin: 5 };
    var secBtns = sec.enabled
      ? '<button type="button" class="btn btn-ghost" onclick="VF.security.lockNow()">' + UI.ico("lock") + ' Blocca ora</button>' +
        '<button type="button" class="btn btn-ghost" onclick="VF.security.openChangePin()">' + UI.ico("edit") + ' Cambia PIN</button>' +
        '<button type="button" class="btn btn-ghost" onclick="VF.security.openDisablePin()">' + UI.ico("unlock") + ' Disattiva</button>'
      : '<button type="button" class="btn btn-primary" onclick="VF.security.openSetPin()">' + UI.ico("lock") + ' Attiva PIN</button>';
    var body = '<form id="profileForm" onsubmit="return VF.saveProfile(event)"><div class="modal-body">' +
      '<div class="profile-head"><span class="profile-avatar">' + U.esc((p.nome || "V").charAt(0).toUpperCase()) + '</span><div><h3>' + U.esc(p.nome || "Profilo") + '</h3><p class="mut small">Tutti i dati sono salvati sul tuo dispositivo.</p></div></div>' +
      '<div class="form-grid"><div class="field full"><label for="profNome">Nome</label><input class="input" id="profNome" value="' + U.esc(p.nome || "") + '" placeholder="Il tuo nome"></div>' +
      '<div class="field full"><label for="profEmail">Email (facoltativa)</label><input class="input" id="profEmail" type="email" value="' + U.esc(p.email || "") + '" placeholder="nome@esempio.it"></div></div>' +
      '<div class="section-label">Sicurezza dispositivo</div>' +
      '<div class="settings-row"><div><strong>' + (sec.enabled ? "Blocco app attivo · " + U.esc(String(sec.autoLockMin)) + " min" : "Blocco app non attivo") + '</strong><span class="small mut">' +
        (sec.enabled ? "PIN richiesto all'avvio, dopo inattività o quando l'app resta in background." : "Imposta un PIN per impedire l'accesso all'app su questo dispositivo.") + '</span></div>' +
        '<div class="settings-actions" style="margin:0">' + secBtns + '</div></div>' +
      '<p class="small mut" style="margin:0 0 8px">Il PIN protegge l\'accesso all\'app ma non cifra l\'archivio locale: per i backup usa l\'opzione cifrata.</p>' +
      '<div class="section-label">Dati e backup</div>' +
      '<div class="settings-actions"><button type="button" class="btn btn-ghost" onclick="VF.exportBackup()">' + UI.ico("download") + ' Esporta backup</button><button type="button" class="btn btn-ghost" onclick="VF.pickBackup()">' + UI.ico("upload") + ' Importa backup</button><button type="button" class="btn btn-ghost" onclick="VF.resetDemo()">' + UI.ico("refresh") + ' Ripristina demo</button><button type="button" class="btn btn-danger" onclick="VF.openClearData()">' + UI.ico("trash") + ' Svuota dati</button></div>' +
      '<input type="file" id="backupFile" accept="application/json,.json,.vfbackup" hidden onchange="VF.importBackupFile(this)">' +
      '<p class="small mut">Il backup contiene tutti i dati di VitaFacile, gli allegati e il Garage, ma non l\'API key AI. Il backup JSON è in chiaro; il formato <strong>.vfbackup</strong> è cifrato con AES-GCM e password (se la dimentichi non è recuperabile).</p>' +
      '<div class="section-label">Spazio di archiviazione</div>' +
      '<div class="storage-box" id="profileStorage"><div class="storage-row"><strong>Calcolo spazio usato…</strong></div><div class="storage-bar"><span id="profileStorageBar" style="width:0%"></span></div><div class="small mut" id="profileStorageDetail">Gli allegati sono salvati nel dispositivo e non occupano più i dati principali dell\'app.</div></div>' +
      '<div class="section-label">Installa app su PC e telefono</div>' +
      '<div class="storage-box" id="profileInstall"></div>' +
      '<div class="section-label">Notifiche</div>' +
      '<div class="settings-row"><div><strong>Promemoria browser</strong><span class="small mut">Scadenze entro ' + U.esc(notif.daysBefore || 15) + " giorni</span></div><button type=\"button\" class=\"btn " + (notif.enabled ? "btn-ghost" : "btn-primary") + "\" onclick=\"VF.enableNotifications()\">" + UI.ico("bell") + " " + (notif.enabled ? "Attive" : "Attiva") + "</button></div>" +
      '<div class="section-label">Assistente AI</div>' +
      '<div class="settings-row"><div><strong>' + (ai.consentConfirmed ? "Accesso ai dati autorizzato" : "Autorizzazioni da confermare") + '</strong><span class="small mut">Motore: ' + U.esc(ai.provider === "local" ? "locale" : ai.provider) + "</span></div><button type=\"button\" class=\"btn btn-ghost\" onclick=\"VF.closeModal();VF.views.go('assistente')\">Gestisci</button></div>" +
      '<p class="ai-disclaimer">' + UI.ico("info") + " VitaFacile è un progetto dimostrativo. Non sostituisce servizi ufficiali, medico, commercialista o consulente finanziario.</p>" +
      '</div><div class="modal-foot"><button type="button" class="btn btn-ghost" onclick="VF.closeModal()">Chiudi</button><button type="submit" class="btn btn-primary">Salva profilo</button></div></form>';
    UI.openModal("Profilo e impostazioni", "Gestisci account locale, backup e notifiche", body, "", { wide: true });
    setTimeout(function () {
      if (VF.refreshStorageMeter) VF.refreshStorageMeter();
      refreshInstallBox();
    }, 30);
  }
  VF.openProfile = openProfile;
  VF.refreshStorageMeter = function () {
    var host = document.getElementById("profileStorage");
    if (!host || !VF.attachments || !VF.attachments.stats) return;
    VF.attachments.stats().then(function (s) {
      var box = document.getElementById("profileStorage");
      if (!box) return;
      var bar = document.getElementById("profileStorageBar");
      var detail = document.getElementById("profileStorageDetail");
      var used = (s.usage != null && s.usage > 0) ? s.usage : (s.attachmentBytes + s.localStorageBytes);
      var quota = s.quota || 0;
      var pct = quota > 0 ? Math.min(100, Math.round(used / quota * 1000) / 10) : 0;
      var low = pct >= 85 || (quota > 0 && quota - used < 5 * 1024 * 1024);
      var head = s.available
        ? s.attachments + (s.attachments === 1 ? " allegato" : " allegati") + " · " + U.formatBytes(s.attachmentBytes)
        : "Archivio allegati non disponibile";
      box.classList.toggle("warn", low);
      box.innerHTML = '<div class="storage-row"><strong>' + U.esc(head) + '</strong><span class="small mut">' +
        (quota > 0 ? U.formatBytes(used) + " usati su " + U.formatBytes(quota) + " (" + String(pct).replace(".", ",") + "%)" : U.formatBytes(used) + " usati") + '</span></div>' +
        '<div class="storage-bar"><span id="profileStorageBar" style="width:' + Math.max(pct, s.attachments || s.attachmentBytes ? 4 : 0) + '%"></span></div>' +
        '<div class="small mut" id="profileStorageDetail">' +
        (low ? '<strong>Spazio quasi esaurito:</strong> esporta un backup e libera spazio prima di caricare altri file. ' : "") +
        (s.available ? "Allegati in archivio dedicato sul dispositivo, dati dell'app leggeri (localStorage " + U.formatBytes(s.localStorageBytes) + ")." : "Archivio allegati non disponibile: i file restano nei dati dell'app.") +
        (s.persisted === true ? " Archiviazione protetta dalla pulizia automatica del browser." : "") +
        '</div>';
    }).catch(function () {});
  };
  VF.saveProfile = function (ev) {
    ev.preventDefault();
    var nome = (document.getElementById("profNome") || {}).value || "";
    var email = (document.getElementById("profEmail") || {}).value || "";
    VF.db().profile.nome = nome.trim() || "Profilo";
    VF.db().profile.email = email.trim();
    VF.save(); UI.closeModal(); V.render();
    UI.toast("Profilo salvato.");
    return false;
  };
  var pendingImport = null, pendingImportEnv = null;
  VF.exportBackup = function () {
    var body = '<div class="modal-body">' +
      '<p class="confirm-text">Il backup contiene tutti i dati di VitaFacile e del Garage, <strong>tranne l\'API key dell\'assistente AI</strong>. Scegli il formato:</p>' +
      '<div class="backup-option"><div><strong>JSON in chiaro</strong><span class="small mut">Comodo da ispezionare, ma dati personali e allegati non sono protetti. Conservalo in un luogo sicuro.</span></div>' +
        '<button type="button" class="btn btn-ghost" onclick="VF.doExportPlain()">' + UI.ico("download") + ' Esporta JSON</button></div>' +
      '<div class="backup-option"><div><strong>Backup cifrato (.vfbackup)</strong><span class="small mut">Cifrato con AES-GCM e password (minimo 8 caratteri). Se dimentichi la password il backup non è recuperabile.</span></div>' +
        '<form id="encBackupForm" onsubmit="return VF.doExportEncrypted(event)"><div class="form-grid">' +
        '<div class="field"><label for="encBkPass">Password</label><input class="input" id="encBkPass" type="password" autocomplete="new-password" required minlength="8"></div>' +
        '<div class="field"><label for="encBkPass2">Conferma password</label><input class="input" id="encBkPass2" type="password" autocomplete="new-password" required minlength="8"></div>' +
        '<div class="field full"><button type="submit" id="encBkBtn" class="btn btn-primary">' + UI.ico("lock") + ' Esporta cifrato</button></div>' +
        '</div></form></div></div>' +
      '<div class="modal-foot"><button type="button" class="btn btn-ghost" onclick="VF.openProfile()">Indietro</button><button type="button" class="btn btn-ghost" onclick="VF.closeModal()">Chiudi</button></div>';
    UI.openModal("Esporta backup", "Scegli formato e protezione", body, "", { wide: true });
  };
  VF.doExportPlain = function () {
    VF.store.exportBackup();
    UI.closeModal();
  };
  VF.doExportEncrypted = function (ev) {
    ev.preventDefault();
    var p1 = (document.getElementById("encBkPass") || {}).value || "";
    var p2 = (document.getElementById("encBkPass2") || {}).value || "";
    if (p1.length < 8) { UI.toast("Usa una password di almeno 8 caratteri.", "err"); return false; }
    if (p1 !== p2) { UI.toast("Le password non coincidono.", "err"); return false; }
    var btn = document.getElementById("encBkBtn");
    if (btn) { btn.disabled = true; btn.textContent = "Cifratura in corso…"; }
    VF.store.exportEncryptedBackup(p1).then(function () {
      UI.closeModal();
      UI.toast("Backup cifrato esportato.");
    }).catch(function (err) {
      if (btn) { btn.disabled = false; btn.innerHTML = UI.ico("lock") + " Esporta cifrato"; }
      UI.toast(err && err.message ? err.message : "Esportazione non riuscita.", "err");
    });
    return false;
  };
  VF.pickBackup = function () { var el = document.getElementById("backupFile"); if (el) el.click(); };
  VF.importBackupFile = function (input) {
    var file = input.files && input.files[0];
    input.value = "";
    if (!file) return;
    VF.store.readBackupFile(file).then(function (obj) {
      if (VF.store.isEncryptedBackup(obj)) {
        pendingImportEnv = obj;
        VF.openBackupPasswordModal();
      } else {
        VF.showImportPreview(obj);
      }
    }).catch(function (err) { UI.toast(err && err.message ? err.message : "Importazione non riuscita.", "err"); });
  };
  VF.openBackupPasswordModal = function () {
    var body = '<div class="modal-body">' +
      '<p class="confirm-text">Questo backup è cifrato. Inserisci la password usata al momento dell\'esportazione.</p>' +
      '<form id="decBkForm" onsubmit="return VF.doDecryptImport(event)"><div class="form-grid">' +
      '<div class="field full"><label for="decBkPass">Password del backup</label><input class="input" id="decBkPass" type="password" autocomplete="off" required></div>' +
      '<div class="field full"><button type="submit" id="decBkBtn" class="btn btn-primary">' + UI.ico("unlock") + ' Decifra e controlla</button></div>' +
      '</div></form></div>' +
      '<div class="modal-foot"><button type="button" class="btn btn-ghost" onclick="VF.cancelImport()">Annulla</button></div>';
    UI.openModal("Backup cifrato", "Password richiesta", body, "", {});
  };
  VF.doDecryptImport = function (ev) {
    ev.preventDefault();
    var pass = (document.getElementById("decBkPass") || {}).value || "";
    if (!pass) { UI.toast("Inserisci la password del backup.", "err"); return false; }
    if (!pendingImportEnv) { UI.toast("Seleziona di nuovo il file di backup.", "err"); return false; }
    var btn = document.getElementById("decBkBtn");
    if (btn) { btn.disabled = true; btn.textContent = "Decifratura…"; }
    VF.store.decryptBackup(pendingImportEnv, pass).then(function (obj) {
      pendingImportEnv = null;
      VF.showImportPreview(obj);
    }).catch(function (err) {
      if (btn) { btn.disabled = false; btn.innerHTML = UI.ico("unlock") + " Decifra e controlla"; }
      UI.toast(err && err.message ? err.message : "Password non corretta o backup danneggiato.", "err");
      var inp = document.getElementById("decBkPass");
      if (inp) { inp.value = ""; try { inp.focus(); } catch (e) {} }
    });
    return false;
  };
  VF.showImportPreview = function (obj) {
    var inspected;
    try { inspected = VF.store.inspectPayload(obj); }
    catch (err) { UI.toast(err && err.message ? err.message : "Backup non valido.", "err"); return; }
    pendingImport = inspected;
    var counts = inspected.counts.length
      ? inspected.counts.map(function (c) { return '<li><strong>' + U.esc(String(c.count)) + '</strong> ' + U.esc(c.label) + '</li>'; }).join("")
      : '<li>Nessun dato presente</li>';
    var when = "";
    if (inspected.exportedAt && /^\d{4}-\d{2}-\d{2}/.test(inspected.exportedAt)) {
      try { when = " (esportato il " + U.esc(U.fmtDate(inspected.exportedAt.slice(0, 10))) + ")"; } catch (e) { when = ""; }
    }
    var body = '<div class="modal-body">' +
      '<p class="confirm-text">Il backup è valido' + when + '. <strong>Verranno sostituiti tutti i dati attuali di VitaFacile' + (inspected.garage ? " e del Garage" : "") + '.</strong></p>' +
      '<div class="section-label">Contenuto del backup</div><ul class="backup-summary">' + counts + '</ul>' +
      (inspected.garage ? "" : '<p class="small mut">Il backup non contiene il Garage: quei dati non verranno modificati.</p>') +
      '<p class="small mut">L\'API key AI locale non viene modificata dall\'importazione.</p>' +
      '</div><div class="modal-foot"><button type="button" class="btn btn-ghost" onclick="VF.cancelImport()">Annulla</button><button type="button" class="btn btn-danger" onclick="VF.confirmImport()">' + UI.ico("upload") + ' Sostituisci i dati</button></div>';
    UI.openModal("Conferma importazione", "Controlla il contenuto prima di procedere", body, "", { wide: true });
  };
  VF.cancelImport = function () {
    pendingImport = null; pendingImportEnv = null;
    UI.closeModal();
  };
  VF.confirmImport = function () {
    if (!pendingImport) { UI.toast("Nessun backup da importare.", "err"); return; }
    var inspected = pendingImport;
    pendingImport = null;
    Promise.resolve().then(function () { return VF.store.applyPayload(inspected); }).then(function () {
      UI.closeModal(); V.render();
      UI.toast("Backup importato correttamente.");
    }).catch(function (err) {
      UI.toast(err && err.message ? err.message : "Importazione non riuscita.", "err");
    });
  };
  VF.openClearData = function () {
    var body = '<div class="modal-body">' +
      '<p class="confirm-text">Questa operazione elimina <strong>tutti i dati</strong> salvati su questo dispositivo: sezioni, allegati, Garage, profilo, notifiche, PIN e impostazioni AI. <strong>Non è reversibile.</strong></p>' +
      '<p class="small mut">Ti consigliamo di esportare prima un backup.</p></div>' +
      '<div class="modal-foot"><button type="button" class="btn btn-ghost" onclick="VF.openProfile()">Annulla</button><button type="button" class="btn btn-ghost" onclick="VF.exportBackup()">' + UI.ico("download") + ' Esporta backup</button><button type="button" class="btn btn-danger" onclick="VF.confirmClearData()">Continua</button></div>';
    UI.openModal("Svuotare tutti i dati?", "Azione irreversibile", body, "", {});
  };
  VF.confirmClearData = function () {
    UI.confirmModal("Sei sicuro? Tutti i dati di VitaFacile e del Garage verranno eliminati da questo dispositivo e non potranno essere recuperati senza un backup.", function () {
      var done = function () {
        UI.closeModal(); V.render();
        UI.toast("Tutti i dati sono stati eliminati.");
      };
      Promise.resolve(VF.store.clearAll()).then(done, done);
    }, "Svuota dati");
  };
  VF.resetDemo = function () {
    UI.confirmModal("Ripristinare i dati demo? Tutti i dati attuali di VitaFacile e del Garage verranno sostituiti.", function () {
      VF.store.resetDemo();
      UI.closeModal(); V.render();
      UI.toast("Dati demo ripristinati.");
    }, "Ripristina");
  };
  VF.enableNotifications = function () {
    if (!("Notification" in window)) { UI.toast("Il browser non supporta le notifiche.", "err"); return; }
    Notification.requestPermission().then(function (perm) {
      VF.db().settings.notifications.enabled = perm === "granted";
      VF.save(); V.updateChrome();
      if (perm === "granted") {
        UI.toast("Notifiche attivate.");
        try { new Notification("VitaFacile — promemoria attivi", { body: D.alerts().length + " scadenze da tenere d'occhio." }); } catch (e) {}
      } else UI.toast("Permesso notifiche non concesso.", "err");
    }).catch(function () { UI.toast("Impossibile attivare le notifiche.", "err"); });
  };
  function dailyNotify() {
    try {
      var s = VF.db().settings.notifications;
      if (!s.enabled || !("Notification" in window) || Notification.permission !== "granted") return;
      var key = "vitaFacile.lastNotify", today = U.todayISO();
      if (localStorage.getItem(key) === today) return;
      var alerts = D.alerts(s.daysBefore || 15);
      if (!alerts.length) return;
      var body = alerts.slice(0, 3).map(function (i) { return i.titolo + " — " + U.fmtDate(i.data); }).join("\n");
      new Notification("VitaFacile · " + alerts.length + " scadenze da controllare", { body: body });
      localStorage.setItem(key, today);
    } catch (e) {}
  }

  function currentViewFromHash() {
    var h = (location.hash || "").replace(/^#\/?/, "");
    return VIEWS.indexOf(h) >= 0 ? h : null;
  }
  var lowWarned = false, lowWarnTimer = null;
  function warnStorageIfLow() {
    if (!VF.attachments || !VF.attachments.stats) return;
    VF.attachments.stats().then(function (s) {
      if (!s) return;
      var used = s.usage != null ? s.usage : (s.attachmentBytes + s.localStorageBytes);
      var low = s.quota > 0 && (used / s.quota >= 0.85 || s.quota - used < 5 * 1024 * 1024);
      if (low && !lowWarned) {
        lowWarned = true;
        UI.toast("Spazio quasi esaurito (" + U.formatBytes(used) + " su " + U.formatBytes(s.quota) + "): esporta un backup e libera spazio.", "err");
      } else if (!low && lowWarned) lowWarned = false;
    }).catch(function () {});
  }
  VF.warnStorageIfLow = warnStorageIfLow;
  try {
    window.addEventListener("vf-attachment-stored", function () {
      clearTimeout(lowWarnTimer);
      lowWarnTimer = setTimeout(warnStorageIfLow, 1200);
    });
  } catch (e) {}
  function startApp() {
    VF.store.load();
    var go = function () {
      initGarage();
      renderNav();
      var v = currentViewFromHash() || "dashboard";
      V.state.view = v;
      V.render();
      requestGarage();
      dailyNotify();
      warnStorageIfLow();
      try { if (VF.attachments && VF.attachments.requestPersistent) VF.attachments.requestPersistent(); } catch (e) {}
    };
    if (VF.store.hydrate) {
      VF.store.hydrate().then(go).catch(function () { go(); });
    } else go();
    window.addEventListener("hashchange", function () {
      var next = currentViewFromHash();
      if (next && next !== V.state.view) { V.state.view = next; V.render(); }
    });
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") toggleSidebar(false);
      if (ev.altKey && /^[1-9]$/.test(ev.key)) {
        var idx = Number(ev.key) - 1;
        if (NAV[idx]) { ev.preventDefault(); V.go(NAV[idx].view); }
      }
    });
    var menuBtn = document.getElementById("menuBtn");
    if (menuBtn) menuBtn.addEventListener("click", function () { toggleSidebar(); });
    var scrim = document.getElementById("sidebarScrim");
    if (scrim) scrim.addEventListener("click", function () { toggleSidebar(false); });
    if ("serviceWorker" in navigator && /^https?:/.test(location.protocol)) {
      navigator.serviceWorker.register("sw.js").catch(function () {});
    }
  }
  function boot() {
    if (VF.security) VF.security.init();
    if (VF.security && VF.security.isLocked()) {
      VF.security.onUnlock(startApp);
      return;
    }
    startApp();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
