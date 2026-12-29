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
      '<p class="small mut">I dati (schede, allegati e Garage) sono cifrati sul dispositivo. Con l\'<strong>account VitaFacile</strong> (Profilo) l\'archivio cifrato si sincronizza automaticamente tra telefono e PC: accedi con lo stesso account su ogni dispositivo per ritrovare i tuoi dati. In alternativa usa <strong>Esporta backup</strong>.</p>' +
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
  function sameOriginTarget() {
    try {
      var o = window.location.origin;
      return (o && o !== "null") ? o : "*";
    } catch (e) { return "*"; }
  }
  function requestGarage() {
    var frame = document.getElementById("garageFrame");
    try { if (frame && frame.contentWindow) frame.contentWindow.postMessage({ type: "vf-request-garage" }, sameOriginTarget()); } catch (e) {}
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
    try { if (window.location.origin !== "null" && ev.origin !== window.location.origin) return; } catch (e) { return; }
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

  function backupStatusHTML() {
    var at = VF.db() && VF.db().settings ? VF.db().settings.lastBackupAt : "";
    if (!at) return '<div class="storage-box warn"><div class="storage-row"><strong>Nessun backup esportato</strong><span class="pill pill-warn">Da fare</span></div><div class="small mut">Se perdi il dispositivo o cancelli i dati del browser non potrai recuperarli. Esporta un backup cifrato e conservalo fuori dal dispositivo.</div></div>';
    var days = null;
    try { days = Math.floor((Date.now() - Date.parse(at)) / 86400000); } catch (e) {}
    if (days != null && isNaN(days)) days = null;
    var stale = days != null && days >= 30;
    return '<div class="storage-box' + (stale ? ' warn' : '') + '"><div class="storage-row"><strong>Ultimo backup: ' + U.esc(U.fmtDate(String(at).slice(0, 10))) + '</strong>' + (stale ? '<span class="pill pill-warn">Da aggiornare</span>' : '<span class="pill pill-ok">Recente</span>') + '</div><div class="small mut">' + (days != null ? (days <= 0 ? "Esportato oggi." : "Esportato " + days + " giorni fa.") : "") + ' Conserva il backup fuori dal dispositivo.</div></div>';
  }
  VF.markBackup = function () {
    try {
      var d = VF.db();
      if (d && d.settings) { d.settings.lastBackupAt = new Date().toISOString(); VF.save(true); }
    } catch (e) {}
  };
  VF.refreshSnapshots = function () {
    var box = document.getElementById("profileSnapshots");
    if (!box || !VF.store.listSnapshots) return;
    var enc = !!(VF.security && VF.security.info().archive);
    if (!enc) {
      box.innerHTML = '<div class="storage-row"><strong>Snapshot automatici cifrati</strong><span class="pill pill-warn">Solo con PIN</span></div><div class="small mut">Attiva la cifratura dell\'archivio per salvare copie automatiche cifrate sul dispositivo (ultimi 4 giorni).</div>';
      return;
    }
    VF.store.listSnapshots().then(function (list) {
      var b = document.getElementById("profileSnapshots");
      if (!b) return;
      var rows = list.map(function (x) {
        return '<div class="storage-row" style="margin-top:6px"><span class="small"><strong>' + U.esc(U.fmtDate(String(x.at || "").slice(0, 10))) + '</strong> · ' + U.esc(x.reason || "automatico") + ' · ' + U.formatBytes(x.size || 0) + '</span><button type="button" class="btn btn-ghost btn-sm" onclick="VF.restoreSnapshotNow(\'' + U.esc(x.id) + '\')">Ripristina</button></div>';
      }).join("");
      b.innerHTML = '<div class="storage-row"><strong>Snapshot automatici cifrati</strong><span class="pill pill-ok">' + list.length + ' / 4</span></div>' +
        '<div class="small mut">Copia cifrata di schede e Garage creata automaticamente ogni giorno mentre l\'archivio è sbloccato. Gli allegati restano nell\'archivio dedicato.</div>' +
        (rows || '<div class="small mut" style="margin-top:6px">Nessuno snapshot ancora creato.</div>') +
        '<div class="settings-actions" style="margin:8px 0 0"><button type="button" class="btn btn-ghost btn-sm" onclick="VF.createSnapshotNow()">' + UI.ico("shield") + ' Crea snapshot ora</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" onclick="VF.verifyIntegrity()">' + UI.ico("check") + ' Verifica integrità</button></div>' +
        '<div class="small mut" id="profileIntegrity" style="margin-top:6px"></div>';
    }).catch(function () {});
  };
  VF.createSnapshotNow = function () {
    if (!VF.security || !VF.security.info().archive) { UI.toast("Attiva prima la cifratura dell'archivio.", "err"); return; }
    VF.store.createSnapshot("manuale").then(function (s) {
      if (!s) { UI.toast("Impossibile creare lo snapshot.", "err"); return; }
      UI.toast("Snapshot cifrato creato.");
      VF.refreshSnapshots();
    });
  };
  VF.verifyIntegrity = function () {
    VF.store.verifyArchive().then(function (res) {
      var el = document.getElementById("profileIntegrity");
      if (el) el.innerHTML = (res.ok ? '<span class="pill pill-ok">OK</span> ' : '<span class="pill pill-warn">Attenzione</span> ') + U.esc(res.message);
      UI.toast(res.ok ? "Integrità archivio verificata." : res.message, res.ok ? "" : "err");
    });
  };
  VF.restoreSnapshotNow = function (id) {
    UI.confirmModal("Ripristinare questo snapshot? I dati attuali di schede e Garage verranno sostituiti con quelli dello snapshot. Gli allegati restano invariati. L'operazione non è annullabile.", function () {
      VF.store.restoreSnapshot(id).then(function () {
        UI.closeModal();
        UI.toast("Snapshot ripristinato.");
        if (VF.views && VF.views.reloadGarage) VF.views.reloadGarage();
        try { VF.render(); } catch (e) {}
      }).catch(function (err) {
        UI.toast(err && err.message ? err.message : "Ripristino non riuscito.", "err");
      });
    }, "Ripristina snapshot");
  };
  /* ---------- account unificato VitaFacile (registrazione/accesso + sync cifrata) ---------- */
  function formatSyncTime(iso) {
    if (!iso) return "Mai";
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return "Mai";
      var pad = function (n) { return n < 10 ? "0" + n : "" + n; };
      return pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + "/" + d.getFullYear() + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
    } catch (e) { return "Mai"; }
  }
  function cloudBoxHTML() {
    var sec = VF.security ? VF.security.info() : { enabled: false, archive: false };
    if (!VF.cloudSync) return '<div class="storage-row"><strong>Account VitaFacile</strong><span class="pill pill-neutral">Non disponibile</span></div>';
    var cs = VF.cloudSync.state();
    if (!cs.configured) {
      return '<div class="storage-row"><strong>Account VitaFacile</strong><span class="pill pill-warn">Non configurato</span></div>' +
        '<div class="small mut">Configura il Project URL e la chiave publishable del progetto Supabase in <code>js/cloud-config.js</code>.</div>';
    }
    if (!cs.signedIn) {
      var intro = !sec.archive
        ? "Crea un account VitaFacile per cifrare l'archivio e ritrovare automaticamente gli stessi dati su telefono e PC. Se hai già creato l'account su un altro dispositivo, accedi: l'archivio cifrato verrà scaricato qui."
        : "Accedi al tuo account VitaFacile per collegare questo dispositivo: l'archivio cifrato verrà sincronizzato automaticamente con telefono e PC. Creando un account da qui, l'archivio già presente su questo dispositivo viene cifrato e caricato.";
      return '<div class="storage-row"><strong>Account VitaFacile</strong><span class="pill pill-neutral">Non connesso</span></div>' +
        '<div class="small mut">' + U.esc(intro) + '</div>' +
        '<div class="settings-actions" style="margin:8px 0 0">' +
        '<button type="button" class="btn btn-primary btn-sm" onclick="VF.cloudOpenAccount({mode:\'login\'})">' + UI.ico("key") + ' Accedi</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" onclick="VF.cloudOpenAccount({mode:\'signup\'})">' + UI.ico("users") + ' Crea account</button>' +
        '</div>' +
        '<div class="small mut">Supabase conserva solo contenuti cifrati (AES-256-GCM sul dispositivo) e metadati minimi (tipo, revisione, dimensione, data): non può leggere i tuoi dati. La passphrase dell\'archivio non viene mai inviata.</div>';
    }
    if (!cs.materialReady) {
      if (!cs.hasMaterial) {
        return '<div class="storage-row"><strong>Account VitaFacile · ' + U.esc(cs.email) + '</strong><span class="pill pill-warn">Aggiorna protezione</span></div>' +
          '<div class="small mut">L\'archivio locale usa una protezione precedente senza chiave dati dedicata (configurazione v3). Cambia la passphrase dal profilo per aggiornarla e attivare la sync cifrata: la copia cloud esistente non viene toccata finché non è pronta.</div>' +
          '<div class="settings-actions" style="margin:8px 0 0"><button type="button" class="btn btn-primary btn-sm" onclick="VF.security.openChangePin()">' + UI.ico("key") + ' Aggiorna passphrase</button>' +
          '<button type="button" class="btn btn-ghost btn-sm" onclick="VF.cloudSignOut()">Esci dall\'account</button></div>';
      }
      return '<div class="storage-row"><strong>Account VitaFacile · ' + U.esc(cs.email) + '</strong><span class="pill pill-soon">Preparazione…</span></div><div class="small mut">Derivazione della chiave di cifratura della sync in corso.</div>';
    }
    var pill = cs.syncing ? '<span class="pill pill-soon">Sincronizzazione…</span>' : (cs.lastError ? '<span class="pill pill-warn">Errore</span>' : (cs.lastSyncAt ? '<span class="pill pill-ok">Sincronizzato</span>' : '<span class="pill pill-neutral">In attesa</span>'));
    var status = cs.lastError
      ? '<div class="small" style="color:var(--red)">' + UI.ico("alert") + ' ' + U.esc(cs.lastError) + '</div>'
      : (cs.lastConflict ? '<div class="small mut">' + UI.ico("info") + ' ' + U.esc(cs.lastConflict) + '</div>' : '');
    return '<div class="storage-row"><strong>Account VitaFacile · ' + U.esc(cs.email) + '</strong>' + pill + '</div>' +
      '<div class="small mut">Ultima sincronizzazione: ' + U.esc(formatSyncTime(cs.lastSyncAt)) + (cs.autoSync ? ' · automatica attiva' : ' · automatica disattivata') + '</div>' +
      status +
      '<div class="settings-actions" style="margin:8px 0 0">' +
      '<button type="button" class="btn btn-primary btn-sm" onclick="VF.cloudSyncNow()"' + (cs.syncing ? ' disabled' : '') + '>' + UI.ico("refresh") + ' Sincronizza ora</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" onclick="VF.cloudToggleAuto()">' + UI.ico("clock") + ' Automatica: ' + (cs.autoSync ? 'sì' : 'no') + '</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" onclick="VF.cloudSignOut()">' + UI.ico("unlock") + ' Esci</button>' +
      '</div>' +
      '<div class="small mut">Schede, allegati e Garage sono cifrati sul dispositivo (AES-256-GCM) prima dell\'invio; Supabase salva solo contenuti cifrati e metadati minimi. Accedendo con lo stesso account su un altro dispositivo ritrovi automaticamente questi dati.</div>';
  }
  VF.refreshCloudBox = function () {
    var box = document.getElementById("profileCloud");
    if (box) box.innerHTML = cloudBoxHTML();
  };
  VF.cloudSyncNow = function () {
    if (!VF.cloudSync) return;
    VF.refreshCloudBox();
    UI.toast("Sincronizzazione in corso…");
    VF.cloudSync.syncNow().then(function () {
      UI.toast("Sincronizzazione completata.");
      VF.refreshCloudBox();
    }).catch(function (err) {
      UI.toast(err && err.message ? err.message : "Sincronizzazione non riuscita.", "err");
      VF.refreshCloudBox();
    });
  };
  VF.cloudToggleAuto = function () {
    if (!VF.cloudSync) return;
    var cs = VF.cloudSync.state();
    VF.cloudSync.setAutoSync(!cs.autoSync);
    UI.toast(cs.autoSync ? "Sincronizzazione automatica disattivata: usa «Sincronizza ora» quando vuoi." : "Sincronizzazione automatica attivata.");
    VF.refreshCloudBox();
  };
  VF.cloudSignOut = function () {
    if (!VF.cloudSync) return;
    UI.confirmModal("Uscire dall'account su questo dispositivo? I dati locali restano cifrati qui e la copia cifrata nel tuo account non viene cancellata. Per rientrare ti serviranno email, password e passphrase dell'archivio.", function () {
      var done = function () {
        UI.toast("Uscito dall'account su questo dispositivo.");
        if (VF.openProfile) VF.openProfile();
      };
      VF.cloudSync.signOut().then(done, done);
    }, "Esci dall'account");
  };

  /* ---------- schermata account (primo avvio, profilo, blocco) ---------- */
  var accountCtx = { from: "gate", view: "welcome" };
  var pendingLogin = null;
  function isFreshDevice() {
    try {
      return localStorage.getItem("vitaFacile.v1") === null &&
        localStorage.getItem("vitaFacile.archive.v1") === null &&
        localStorage.getItem("vitaFacile.security.v1") === null;
    } catch (e) { return false; }
  }
  function removeAccountScreen() {
    var el = document.getElementById("vfAccountScreen");
    if (el) el.remove();
    if (!document.getElementById("vfLockScreen")) document.body.classList.remove("vf-locked");
  }
  function setAccountErr(msg) {
    var el = document.getElementById("vfAccountErr");
    if (el) { el.textContent = msg || ""; el.hidden = !msg; }
  }
  function accountBusy(busy, label) {
    var btn = document.getElementById("vfAccountBtn");
    if (!btn) return;
    btn.disabled = !!busy;
    btn.textContent = busy ? (label || "Attendere…") : (accountCtx.view === "signup" ? "Crea account e sincronizza" : "Accedi");
  }
  function accountFieldsHTML(mode) {
    var sec = VF.security ? VF.security.info() : { archive: false };
    var minLen = (VF.security && VF.security.MIN_LEN) || 8;
    var autoOpts = [["1", "1 minuto"], ["5", "5 minuti"], ["15", "15 minuti"], ["30", "30 minuti"], ["60", "60 minuti"]].map(function (o) {
      return '<option value="' + o[0] + '"' + (o[0] === "5" ? " selected" : "") + ">" + o[1] + "</option>";
    }).join("");
    var html = '<div class="field"><label for="accEmail">Email</label><input class="input" id="accEmail" type="email" autocomplete="email" required placeholder="nome@esempio.it"></div>' +
      '<div class="field"><label for="accPassword">Password dell\'account' + (mode === "signup" ? " (min 8 caratteri)" : "") + '</label><input class="input" id="accPassword" type="password" autocomplete="' + (mode === "signup" ? "new-password" : "current-password") + '" required placeholder="' + (mode === "signup" ? "Almeno 8 caratteri" : "Password account") + '"></div>';
    if (mode === "signup") {
      html += '<div class="field"><label for="accPassword2">Conferma password account</label><input class="input" id="accPassword2" type="password" autocomplete="new-password" required></div>';
    }
    if (mode === "signup" && !sec.archive) {
      html += '<div class="field"><label for="accPassphrase">Passphrase dell\'archivio (min ' + minLen + ' caratteri)</label><input class="input" id="accPassphrase" type="password" autocomplete="new-password" required placeholder="Es. una frase lunga o 8+ cifre"></div>' +
        '<div class="field"><label for="accPassphrase2">Conferma passphrase dell\'archivio</label><input class="input" id="accPassphrase2" type="password" autocomplete="new-password" required></div>' +
        '<div class="field"><label for="accAutoLock">Blocco automatico dopo inattività</label><select class="input" id="accAutoLock">' + autoOpts + '</select></div>';
    } else if (mode === "signup" && sec.archive) {
      html += '<div class="field"><label for="accPassphrase">Passphrase dell\'archivio locale (min ' + minLen + ' caratteri)</label><input class="input" id="accPassphrase" type="password" autocomplete="current-password" required placeholder="Quella che usi per sbloccare l\'app"></div>';
    } else {
      html += '<div class="field"><label for="accPassphrase">Passphrase dell\'archivio (min ' + minLen + ' caratteri)</label><input class="input" id="accPassphrase" type="password" autocomplete="current-password" required placeholder="Quella scelta alla registrazione"></div>' +
        '<div class="field"><label for="accAutoLock">Blocco automatico (se il dispositivo è nuovo)</label><select class="input" id="accAutoLock">' + autoOpts + '</select></div>';
    }
    return html;
  }
  function renderAccountView() {
    var host = document.getElementById("vfAccountScreen");
    if (!host) return;
    var mode = accountCtx.view, from = accountCtx.from;
    var sec = VF.security ? VF.security.info() : { archive: false };
    var html = "";
    if (mode === "welcome") {
      html = '<div class="welcome-card">' +
        '<div class="lock-logo" aria-hidden="true">V</div>' +
        '<h2>VitaFacile</h2>' +
        '<p class="small mut">Crea il tuo account VitaFacile: l\'archivio cifrato viene salvato nel tuo account e lo ritrovi automaticamente su ogni dispositivo, telefono e PC. Su questo dispositivo non ci sono ancora dati.</p>' +
        '<div class="welcome-actions">' +
        '<button type="button" class="btn btn-primary btn-block" onclick="VF.accountGo(\'signup\')">' + UI.ico("users") + ' Crea account</button>' +
        '<button type="button" class="btn btn-ghost btn-block" onclick="VF.accountGo(\'login\')">' + UI.ico("key") + ' Accedi</button>' +
        '<button type="button" class="btn btn-ghost btn-block" onclick="VF.accountSkip()">Continua senza account</button>' +
        '</div>' +
        '<p class="small mut" style="margin-top:14px">Con l\'account i dati sono cifrati sul dispositivo (AES-256-GCM) prima di essere salvati nel tuo account; nessuno può leggerli, nemmeno il servizio cloud. Senza account restano solo su questo dispositivo.</p>' +
        '</div>';
    } else if (mode === "signup") {
      html = '<div class="welcome-card">' +
        '<div class="lock-logo" aria-hidden="true">V</div>' +
        '<h2>Crea account VitaFacile</h2>' +
        '<p class="small mut">' + (sec.archive ? "L'account verrà collegato all'archivio cifrato già presente su questo dispositivo e caricato automaticamente per telefono e PC." : "Scegli email e password per l'account e una passphrase per cifrare l'archivio. Password account e passphrase sono diverse: la passphrase non lascia mai il dispositivo.") + '</p>' +
        '<form id="vfAccountForm" data-mode="signup" onsubmit="return VF.accountSubmit(event)" autocomplete="off">' +
        '<div class="welcome-fields">' + accountFieldsHTML("signup") + '</div>' +
        '<p class="welcome-err" id="vfAccountErr" hidden></p>' +
        '<button type="submit" class="btn btn-primary btn-block" id="vfAccountBtn">Crea account e sincronizza</button>' +
        '</form>' +
        '<div class="welcome-links">' +
        (from !== "lock" ? '<button type="button" class="btn btn-ghost btn-sm" onclick="VF.accountGo(\'login\')">Hai già un account? Accedi</button>' : '') +
        '<button type="button" class="btn btn-ghost btn-sm" onclick="VF.accountCancel()">' + (from === "gate" ? "Indietro" : "Annulla") + '</button>' +
        '</div></div>';
    } else {
      html = '<div class="welcome-card">' +
        '<div class="lock-logo" aria-hidden="true">V</div>' +
        '<h2>Accedi al tuo account</h2>' +
        '<p class="small mut">' + (sec.archive ? "Inserisci email e password dell'account e la passphrase che sblocca il tuo archivio cifrato. Se questo dispositivo è nuovo, l'archivio verrà ripristinato automaticamente; se contiene dati diversi ti chiederemo conferma prima di sostituirli." : "Inserisci email, password dell'account e passphrase dell'archivio. Se hai già usato l'account su un altro dispositivo, ritroverai qui i tuoi dati cifrati.") + '</p>' +
        '<form id="vfAccountForm" data-mode="login" onsubmit="return VF.accountSubmit(event)" autocomplete="off">' +
        '<div class="welcome-fields">' + accountFieldsHTML("login") + '</div>' +
        '<p class="welcome-err" id="vfAccountErr" hidden></p>' +
        '<button type="submit" class="btn btn-primary btn-block" id="vfAccountBtn">Accedi</button>' +
        '</form>' +
        '<div class="welcome-links">' +
        (from !== "lock" ? '<button type="button" class="btn btn-ghost btn-sm" onclick="VF.accountGo(\'signup\')">Non hai un account? Crea account</button>' : '') +
        '<button type="button" class="btn btn-ghost btn-sm" onclick="VF.accountCancel()">' + (from === "gate" ? "Indietro" : "Annulla") + '</button>' +
        '</div></div>';
    }
    host.innerHTML = html;
    var first = host.querySelector("input");
    if (first) setTimeout(function () { try { first.focus(); } catch (e) {} }, 40);
  }
  function openAccountScreen(from, view) {
    accountCtx = { from: from || "profile", view: view || (from === "lock" ? "login" : "welcome") };
    var el = document.getElementById("vfAccountScreen");
    if (!el) {
      el = document.createElement("div");
      el.id = "vfAccountScreen";
      el.className = "lock-screen welcome-screen";
      document.body.appendChild(el);
    }
    document.body.classList.add("vf-locked");
    renderAccountView();
  }
  VF.accountGo = function (view) {
    accountCtx.view = view;
    renderAccountView();
  };
  VF.accountCancel = function () {
    pendingLogin = null;
    var from = accountCtx.from;
    removeAccountScreen();
    if (from === "gate") {
      openAccountScreen("gate", "welcome");
    } else if (from === "lock") {
      /* resta visibile la schermata di blocco */
    }
  };
  VF.accountSkip = function () {
    removeAccountScreen();
    startApp();
  };
  VF.accountSubmit = function (ev) {
    if (ev && ev.preventDefault) ev.preventDefault();
    var mode = accountCtx.view, from = accountCtx.from;
    var sec = VF.security ? VF.security.info() : { archive: false };
    var minLen = (VF.security && VF.security.MIN_LEN) || 8;
    var val = function (id) { var el = document.getElementById(id); return el ? el.value : ""; };
    var data = {
      email: val("accEmail").trim(),
      password: val("accPassword"),
      passphrase: val("accPassphrase"),
      autoLock: Number(val("accAutoLock")) || 5
    };
    try {
      if (!VF.cloudSync || !VF.cloudSync.state().configured) throw new Error("Account VitaFacile non configurato in questa copia dell'app.");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) throw new Error("Inserisci un indirizzo email valido.");
      if (!data.password) throw new Error("Inserisci la password dell'account.");
      if (mode === "signup") {
        if (data.password.length < 8) throw new Error("La password dell'account deve avere almeno 8 caratteri.");
        if (data.password !== val("accPassword2")) throw new Error("Le due password dell'account non coincidono.");
        if (data.passphrase.length < minLen) throw new Error("Scegli una passphrase dell'archivio di almeno " + minLen + " caratteri.");
        if (!sec.archive && data.passphrase !== val("accPassphrase2")) throw new Error("Le due passphrase dell'archivio non coincidono.");
      } else {
        if (data.passphrase.length < minLen) throw new Error("Inserisci la passphrase dell'archivio (minimo " + minLen + " caratteri).");
      }
    } catch (e) {
      setAccountErr(e && e.message ? e.message : "Controlla i dati inseriti.");
      return false;
    }
    setAccountErr("");
    accountBusy(true, mode === "signup" ? "Creazione account…" : "Accesso…");
    var work = mode === "signup"
      ? VF.cloudSync.accountSignUp(data).then(function (res) { return finishSignupSuccess(res, data, from); })
      : VF.cloudSync.accountLogin({ email: data.email, password: data.password, passphrase: data.passphrase, autoLock: data.autoLock, replaceLocal: false })
          .then(function (res) { return finishLoginSuccess(res, data, from); });
    Promise.resolve(work).then(function () {
      accountBusy(false);
    }).catch(function (err) {
      accountBusy(false);
      if (err && err.code === "LOCAL_DATA_EXISTS") {
        pendingLogin = { data: data, from: from };
        UI.confirmModal("Su questo dispositivo sono già presenti dati o un archivio locale diverso. Accedendo con il tuo account verranno sostituiti dai dati cifrati salvati nel tuo account. L'operazione non è annullabile: se ti servono, esporta prima un backup locale.", function () {
          UI.closeModal();
          var p = pendingLogin;
          pendingLogin = null;
          if (!p) return;
          setAccountErr("");
          accountBusy(true, "Sostituzione in corso…");
          VF.cloudSync.accountLogin({ email: p.data.email, password: p.data.password, passphrase: p.data.passphrase, autoLock: p.data.autoLock, replaceLocal: true })
            .then(function (res) { return finishLoginSuccess(res, p.data, p.from); })
            .then(function () { accountBusy(false); })
            .catch(function (e2) { accountBusy(false); setAccountErr(e2 && e2.message ? e2.message : "Accesso non riuscito."); });
        }, "Sostituisci e accedi");
        return;
      }
      setAccountErr(err && err.message ? err.message : "Operazione non riuscita.");
    });
    return false;
  };
  function showAccountConfirmModal(email) {
    var body = '<div class="modal-body">' +
      '<p class="confirm-text"><strong>Account creato.</strong> Abbiamo inviato un\'email di conferma a <strong>' + U.esc(email || "") + '</strong>. Apri il link nell\'email, poi accedi nell\'app con lo stesso account: l\'archivio cifrato creato qui verrà caricato automaticamente e sarà disponibile anche su telefono e PC.</p>' +
      '<p class="small mut">Fino alla conferma puoi continuare a usare VitaFacile su questo dispositivo: i dati restano cifrati localmente. Se non trovi l\'email, controlla anche la posta indesiderata.</p>' +
      '</div><div class="modal-foot"><button type="button" class="btn btn-primary" onclick="VF.closeModal()">Ho capito</button></div>';
    UI.openModal("Conferma la tua email", "Ultimo passaggio per attivare l'account", body, "", {});
  }
  function afterAccountProfile(from) {
    if (from === "profile" && typeof VF.openProfile === "function") {
      try { VF.openProfile(); } catch (e) {}
    }
  }
  async function finishSignupSuccess(res, data, from) {
    removeAccountScreen();
    if (from === "lock") {
      try { if (VF.security && VF.security.resumeWithPassphrase) await VF.security.resumeWithPassphrase(data.passphrase); } catch (e) {}
    } else if (started) {
      try { if (VF.views && VF.views.render) VF.views.render(); } catch (e) {}
      try { VF.refreshCloudBox(); } catch (e) {}
    } else {
      startApp();
    }
    if (res && res.syncError) UI.toast("Account creato, sincronizzazione in sospeso: " + res.syncError, "err");
    else if (res && res.signedIn) UI.toast("Account creato: archivio cifrato e sincronizzazione attivi.");
    var after = function () {
      if (res && res.needsConfirmation) { showAccountConfirmModal(data.email); return; }
      afterAccountProfile(from);
    };
    if (res && res.recoveryKey && VF.security && VF.security.showRecoveryKey) VF.security.showRecoveryKey(res.recoveryKey, after);
    else after();
  }
  async function finishLoginSuccess(res, data, from) {
    removeAccountScreen();
    if (from === "lock") {
      if (res && res.restored) {
        try { if (VF.security && VF.security.resumeAfterRestore) VF.security.resumeAfterRestore(); } catch (e) {}
      } else {
        try {
          if (VF.security && VF.security.resumeWithPassphrase) await VF.security.resumeWithPassphrase(data.passphrase);
          else if (VF.security && VF.security.resumeAfterRestore) VF.security.resumeAfterRestore();
        } catch (e) {
          UI.toast(e && e.message ? e.message : "Sblocco non riuscito.", "err");
          return;
        }
      }
    } else if (started) {
      try { if (VF.views && VF.views.reloadGarage) VF.views.reloadGarage(); } catch (e) {}
      try { if (VF.views && VF.views.render) VF.views.render(); } catch (e) {}
      try { VF.refreshCloudBox(); } catch (e) {}
    } else {
      startApp();
    }
    if (res && res.syncError) UI.toast("Accesso riuscito, sincronizzazione in sospeso: " + res.syncError, "err");
    else if (res && res.restored) UI.toast("Accesso eseguito: archivio ripristinato dal tuo account.");
    else if (res && res.uploaded) UI.toast("Accesso eseguito: archivio caricato nel tuo account.");
    else UI.toast("Accesso eseguito: sincronizzazione attiva.");
    var afterRecovery = function () { afterAccountProfile(from); };
    if (res && res.recoveryKey && VF.security && VF.security.showRecoveryKey) VF.security.showRecoveryKey(res.recoveryKey, afterRecovery);
    else afterRecovery();
  }
  VF.cloudOpenAccount = function (opts) {
    opts = opts || {};
    if (!VF.cloudSync) return;
    if (!VF.cloudSync.state().configured) { UI.toast("Account VitaFacile non configurato.", "err"); return; }
    openAccountScreen(opts.fromLock ? "lock" : "profile", opts.mode || (opts.fromLock ? "login" : "login"));
  };
  VF.cloudOpenRegister = function () { VF.cloudOpenAccount({ mode: "signup" }); };
  VF.cloudOpenRestore = function () { VF.cloudOpenAccount({ mode: "login" }); };

  function openProfile() {
    if (!VF.db()) { openRecovery(new Error("L'archivio non è disponibile. Sblocca l'app o importa un backup.")); return; }
    var p = VF.db().profile, ai = VF.db().settings.ai, notif = VF.db().settings.notifications;
    var sec = VF.security ? VF.security.info() : { enabled: false, archive: false, autoLockMin: 5 };
    var secBtns = sec.enabled
      ? '<button type="button" class="btn btn-ghost" onclick="VF.security.lockNow()">' + UI.ico("lock") + ' Blocca ora</button>' +
        '<button type="button" class="btn btn-ghost" onclick="VF.security.openChangePin()">' + UI.ico("edit") + ' Cambia PIN/passphrase</button>' +
        (sec.archive && sec.recovery ? '<button type="button" class="btn btn-ghost" onclick="VF.security.openRegenerateRecovery()">' + UI.ico("key") + ' Nuova chiave di recupero</button>' : "") +
        '<button type="button" class="btn btn-ghost" onclick="VF.security.openDisablePin()">' + UI.ico("unlock") + ' ' + (sec.archive ? "Rimuovi cifratura" : "Disattiva") + '</button>'
      : '<button type="button" class="btn btn-primary" onclick="VF.security.openSetPin()">' + UI.ico("lock") + ' Cifra archivio e imposta passphrase</button>';
    var archiveRow = sec.archive
      ? '<div class="storage-box"><div class="storage-row"><strong>Archivio cifrato</strong><span class="pill pill-ok">AES-256-GCM</span>' + (sec.recovery ? '<span class="pill pill-ok">Recupero attivo</span>' : '<span class="pill pill-warn">Senza chiave di recupero</span>') + '</div><div class="small mut">Schede, documenti, buste paga, allegati e dati del Garage sono cifrati sul dispositivo con una chiave dati (DEK) protetta dalla passphrase (KEK). La chiave resta solo in memoria mentre l\'app è sbloccata e viene eliminata al blocco o alla chiusura. La chiave di recupero permette di riaprire l\'archivio se dimentichi la passphrase.</div></div>'
      : '<div class="storage-box warn"><div class="storage-row"><strong>Archivio non cifrato</strong><span class="pill pill-warn">Da proteggere</span></div><div class="small mut">I dati sono leggibili da chi accede al profilo del browser o ai file del dispositivo. Attiva la cifratura per proteggere schede, documenti e allegati.</div><div class="settings-actions" style="margin:8px 0 0"><button type="button" class="btn btn-primary btn-sm" onclick="VF.security.openSetPin()">' + UI.ico("lock") + ' Cifra archivio</button></div></div>';
    var body = '<form id="profileForm" onsubmit="return VF.saveProfile(event)"><div class="modal-body">' +
      '<div class="profile-head"><span class="profile-avatar">' + U.esc((p.nome || "V").charAt(0).toUpperCase()) + '</span><div><h3>' + U.esc(p.nome || "Profilo") + '</h3><p class="mut small">I dati sono cifrati sul dispositivo; con l\'account VitaFacile si sincronizzano cifrati tra telefono e PC.</p></div></div>' +
      '<div class="form-grid"><div class="field full"><label for="profNome">Nome</label><input class="input" id="profNome" value="' + U.esc(p.nome || "") + '" placeholder="Il tuo nome"></div>' +
      '<div class="field full"><label for="profEmail">Email (facoltativa)</label><input class="input" id="profEmail" type="email" value="' + U.esc(p.email || "") + '" placeholder="nome@esempio.it"></div></div>' +
      '<div class="section-label">Sicurezza e cifratura</div>' +
      archiveRow +
      '<div class="settings-row"><div><strong>' + (sec.enabled ? (sec.archive ? "Passphrase attiva" : "PIN attivo") + " · blocco dopo " + U.esc(String(sec.autoLockMin)) + " min" : "PIN non impostato") + '</strong><span class="small mut">' +
        (sec.enabled ? "Passphrase richiesta all'avvio, dopo inattività o quando l'app resta in background. Al blocco la chiave di cifratura viene eliminata dalla memoria; i tentativi falliti sono rallentati anche dopo un ricaricamento." : "Imposta una passphrase (min 8 caratteri) per bloccare l'app e cifrare l'archivio su questo dispositivo.") + '</span></div>' +
        '<div class="settings-actions" style="margin:0">' + secBtns + '</div></div>' +
      '<div class="section-label">Account VitaFacile</div>' +
      '<div class="storage-box" id="profileCloud">' + cloudBoxHTML() + '</div>' +
      '<div class="section-label">Dati e backup</div>' +
      '<div class="settings-actions"><button type="button" class="btn btn-ghost" onclick="VF.exportBackup()">' + UI.ico("download") + ' Esporta backup</button><button type="button" class="btn btn-ghost" onclick="VF.pickBackup()">' + UI.ico("upload") + ' Importa backup</button><button type="button" class="btn btn-ghost" onclick="VF.resetDemo()">' + UI.ico("refresh") + ' Ripristina demo</button><button type="button" class="btn btn-danger" onclick="VF.openClearData()">' + UI.ico("trash") + ' Svuota dati</button></div>' +
      '<input type="file" id="backupFile" accept="application/json,.json,.vfbackup" hidden onchange="VF.importBackupFile(this)">' +
      '<p class="small mut">Il backup contiene tutti i dati di VitaFacile, gli allegati e il Garage, ma non l\'API key AI. ' + (sec.archive ? 'L\'archivio locale è cifrato: per una copia protetta usa il formato <strong>.vfbackup</strong> (AES-GCM + password). Il JSON in chiaro esporta i dati non cifrati.' : 'Il formato <strong>.vfbackup</strong> è cifrato con AES-GCM e password; il JSON è in chiaro.') + ' Se dimentichi la password del backup non è recuperabile.</p>' +
      backupStatusHTML() +
      '<div class="storage-box" id="profileSnapshots"><div class="storage-row"><strong>Snapshot automatici cifrati</strong><span class="small mut">Caricamento…</span></div></div>' +
      '<div class="section-label">Spazio di archiviazione</div>' +
      '<div class="storage-box" id="profileStorage"><div class="storage-row"><strong>Calcolo spazio usato…</strong></div><div class="storage-bar"><span id="profileStorageBar" style="width:0%"></span></div><div class="small mut" id="profileStorageDetail">Gli allegati sono salvati nel dispositivo e non occupano più i dati principali dell\'app.</div></div>' +
      '<div class="section-label">Installa app su PC e telefono</div>' +
      '<div class="storage-box" id="profileInstall"></div>' +
      '<div class="section-label">Notifiche</div>' +
      '<div class="settings-row"><div><strong>Promemoria browser</strong><span class="small mut">Scadenze entro ' + U.esc(notif.daysBefore || 15) + " giorni</span></div><button type=\"button\" class=\"btn " + (notif.enabled ? "btn-ghost" : "btn-primary") + "\" onclick=\"VF.enableNotifications()\">" + UI.ico("bell") + " " + (notif.enabled ? "Attive" : "Attiva") + "</button></div>" +
      '<div class="section-label">Guida</div>' +
      '<div class="settings-row"><div><strong>Tour dell\'app</strong><span class="small mut">Rivedi i passaggi principali: dashboard, sezioni, buste paga, documenti, AI, sicurezza e backup.</span></div><button type="button" class="btn btn-ghost" onclick="VF.closeModal();VF.tour.replay()">' + UI.ico("spark") + ' Rivedi il tour</button></div>' +
      '<div class="section-label">Assistente AI</div>' +
      '<div class="settings-row"><div><strong>' + (ai.consentConfirmed ? "Accesso ai dati autorizzato" : "Autorizzazioni da confermare") + '</strong><span class="small mut">Motore: ' + U.esc(ai.provider === "local" ? "locale (nessun dato esce dal dispositivo)" : ai.provider === "ollama" ? "Ollama locale" : "provider esterno · dati inviati a " + (ai.endpoint || "endpoint configurato")) + "</span></div><button type=\"button\" class=\"btn btn-ghost\" onclick=\"VF.closeModal();VF.views.go('assistente')\">Gestisci</button></div>" +
      (ai.provider !== "local" ? '<div class="storage-box warn"><div class="storage-row"><strong>Provider AI esterno attivo</strong><span class="pill pill-warn">Dati in uscita</span></div><div class="small mut">Quando invii una domanda, il contesto delle sezioni autorizzate viene inviato a <strong>' + U.esc(ai.endpoint || (ai.provider === "ollama" ? "Ollama" : "API esterna")) + '</strong>. Usa solo servizi di cui ti fidi o torna al motore locale.</div></div>' : "") +
      '<p class="ai-disclaimer">' + UI.ico("info") + " VitaFacile è un progetto dimostrativo. Non sostituisce servizi ufficiali, medico, commercialista o consulente finanziario.</p>" +
      '</div><div class="modal-foot"><button type="button" class="btn btn-ghost" onclick="VF.closeModal()">Chiudi</button><button type="submit" class="btn btn-primary">Salva profilo</button></div></form>';
    UI.openModal("Profilo e impostazioni", "Gestisci account locale, backup e notifiche", body, "", { wide: true });
    setTimeout(function () {
      if (VF.refreshStorageMeter) VF.refreshStorageMeter();
      if (VF.refreshSnapshots) VF.refreshSnapshots();
      if (VF.refreshCloudBox) VF.refreshCloudBox();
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
    var encArchive = !!(VF.security && VF.security.info().archive);
    var body = '<div class="modal-body">' +
      '<p class="confirm-text">Il backup contiene tutti i dati di VitaFacile, gli allegati e il Garage, <strong>tranne l\'API key dell\'assistente AI</strong>. ' + (encArchive ? 'L\'archivio locale è cifrato: usa il backup cifrato per mantenere la protezione.' : 'Scegli il formato:') + '</p>' +
      '<div class="backup-option"><div><strong>Backup cifrato (.vfbackup) — consigliato</strong><span class="small mut">Cifrato con AES-GCM e password (minimo 8 caratteri). Se dimentichi la password il backup non è recuperabile.</span></div>' +
        '<form id="encBackupForm" onsubmit="return VF.doExportEncrypted(event)"><div class="form-grid">' +
        '<div class="field"><label for="encBkPass">Password</label><input class="input" id="encBkPass" type="password" autocomplete="new-password" required minlength="8"></div>' +
        '<div class="field"><label for="encBkPass2">Conferma password</label><input class="input" id="encBkPass2" type="password" autocomplete="new-password" required minlength="8"></div>' +
        '<div class="field full"><button type="submit" id="encBkBtn" class="btn btn-primary">' + UI.ico("lock") + ' Esporta cifrato</button></div>' +
        '</div></form></div>' +
      '<div class="backup-option"><div><strong>JSON in chiaro</strong><span class="small mut">Comodo da ispezionare, ma dati personali e allegati non sono protetti: chiunque legga il file può vedere tutto. Conservalo in un luogo sicuro.</span></div>' +
        '<button type="button" class="btn btn-ghost" onclick="VF.doExportPlain()">' + UI.ico("download") + ' Esporta JSON</button></div></div>' +
      '<div class="modal-foot"><button type="button" class="btn btn-ghost" onclick="VF.openProfile()">Indietro</button><button type="button" class="btn btn-ghost" onclick="VF.closeModal()">Chiudi</button></div>';
    UI.openModal("Esporta backup", "Scegli formato e protezione", body, "", { wide: true });
  };
  VF.doExportPlain = function () {
    var encArchive = !!(VF.security && VF.security.info().archive);
    if (encArchive) {
      UI.confirmModal("Esportare un backup JSON in chiaro? Il file conterrà dati personali e allegati non cifrati, leggibili da chiunque. Per una copia protetta usa il backup .vfbackup.", function () {
        VF.store.exportBackup();
        VF.markBackup();
        UI.closeModal();
      }, "Esporta in chiaro");
      return;
    }
    VF.store.exportBackup();
    VF.markBackup();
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
      VF.markBackup();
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
      (inspected.migrated ? '<p class="small mut">Il backup usa un formato precedente: i dati verranno aggiornati automaticamente all\'importazione.</p>' : '') +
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
  var started = false, listenersBound = false;
  function bindShell() {
    if (listenersBound) return;
    listenersBound = true;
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
      var hadController = !!navigator.serviceWorker.controller;
      var reloadingForUpdate = false;
      navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(function (reg) {
        try { reg.update().catch(function () {}); } catch (e) {}
        document.addEventListener("visibilitychange", function () {
          if (document.visibilityState === "visible") { try { reg.update().catch(function () {}); } catch (e) {} }
        });
      }).catch(function () {});
      navigator.serviceWorker.addEventListener("controllerchange", function () {
        if (!hadController || reloadingForUpdate) return;
        reloadingForUpdate = true;
        UI.toast("Nuova versione di VitaFacile disponibile: ricarica l'app per aggiornare.");
      });
    }
  }
  function startApp() {
    if (started && VF.db()) {
      try { initGarage(); renderNav(); } catch (e) {}
      try { V.render(); } catch (e) {}
      try { requestGarage(); } catch (e) {}
      try { if (VF.cloudSync && VF.cloudSync.markReady) VF.cloudSync.markReady(); } catch (e) {}
      return;
    }
    started = true;
    bindShell();
    var go = function () {
      initGarage();
      renderNav();
      var v = currentViewFromHash() || "dashboard";
      V.state.view = v;
      V.render();
      requestGarage();
      dailyNotify();
      warnStorageIfLow();
      try { if (VF.tour && VF.tour.autoStart) VF.tour.autoStart(); } catch (e) {}
      try { if (VF.attachments && VF.attachments.requestPersistent) VF.attachments.requestPersistent(); } catch (e) {}
      try { if (VF.cloudSync && VF.cloudSync.markReady) VF.cloudSync.markReady(); } catch (e) {}
    };
    var p = VF.store.boot ? VF.store.boot() : Promise.resolve(VF.store.load());
    Promise.resolve(p).then(go).catch(function (err) {
      started = false;
      openRecovery(err);
    });
  }
  function openRecovery(err) {
    var msg = err && err.message ? err.message : "Impossibile aprire l'archivio locale.";
    var canCloud = !!(VF.cloudSync && VF.cloudSync.state().configured);
    var body = '<div class="modal-body">' +
      '<p class="confirm-text">' + U.esc(msg) + '</p>' +
      '<p class="small mut">Se hai un backup <strong>.vfbackup</strong> o JSON puoi reimportarlo. Se hai dimenticato la passphrase di sblocco, torna alla schermata di blocco e usa la <strong>chiave di recupero</strong> salvata; se hai perso anche quella, serve la password del backup (non recuperabile).' + (canCloud ? ' Se avevi creato l\'<strong>account VitaFacile</strong>, puoi accedere con email, password e passphrase: l\'archivio cifrato verrà ripristinato dal tuo account (sui dati locali già presenti ti verrà chiesta conferma prima di sostituirli).' : '') + '</p>' +
      '<div class="settings-actions"><button type="button" class="btn btn-primary" onclick="VF.closeModal();VF.pickBackup()">' + UI.ico("upload") + ' Importa backup</button>' +
      (canCloud ? '<button type="button" class="btn btn-ghost" onclick="VF.closeModal();VF.cloudOpenAccount({mode:\'login\'})">' + UI.ico("download") + ' Accedi al tuo account</button>' : '') +
      '<button type="button" class="btn btn-danger" onclick="VF.closeModal();VF.hardReset()">' + UI.ico("trash") + ' Svuota dati e riparti</button></div>' +
      '<input type="file" id="backupFile" accept="application/json,.json,.vfbackup" hidden onchange="VF.importBackupFile(this)">' +
      '</div><div class="modal-foot"><button type="button" class="btn btn-ghost" onclick="location.reload()">Ricarica</button></div>';
    UI.openModal("Archivio non accessibile", "Recupero dati", body, "", { wide: true });
  }
  VF.openRecovery = openRecovery;
  VF.hardReset = function () {
    UI.confirmModal("Eliminare tutti i dati locali (archivio cifrato, allegati, Garage, PIN)? L'operazione è irreversibile e non è possibile annullarla.", function () {
      Promise.resolve(VF.store.clearAll()).then(function () {
        if (VF.security && VF.security.reset) VF.security.reset();
        location.reload();
      }, function () { location.reload(); });
    }, "Svuota dati");
  };
  function boot() {
    if (VF.cloudSync && VF.cloudSync.init) VF.cloudSync.init();
    if (VF.cloudSync && VF.cloudSync.onChange) {
      VF.cloudSync.onChange(function () {
        if (typeof VF.refreshCloudBox === "function") VF.refreshCloudBox();
      });
    }
    var authRes = null;
    try { if (VF.cloudSync && VF.cloudSync.consumeAuthRedirect) authRes = VF.cloudSync.consumeAuthRedirect(); } catch (e) {}
    if (VF.security) {
      VF.security.init();
      VF.security.onUnlock(startApp);
      if (VF.security.isLocked()) {
        if (authRes && authRes.ok === false) UI.toast("Conferma accesso non riuscita: " + authRes.error, "err");
        return;
      }
    }
    if (authRes && authRes.ok === false) UI.toast("Conferma accesso non riuscita: " + authRes.error, "err");
    if (isFreshDevice()) {
      openAccountScreen("gate", "welcome");
      if (authRes && authRes.ok) UI.toast("Email confermata: accedi con il tuo account per scaricare i dati cifrati.");
      return;
    }
    startApp();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
