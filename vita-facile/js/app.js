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
      '<p class="small mut">I dati (schede, allegati e Garage) restano sul dispositivo dove usi l\'app. Con la <strong>sync cloud cifrata</strong> (Profilo) puoi salvarne una copia protetta e ripristinarla su un altro dispositivo; in alternativa usa <strong>Esporta backup</strong>.</p>' +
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
  /* ---------- sync cloud cifrata (Supabase) ---------- */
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
    if (!VF.cloudSync) return '<div class="storage-row"><strong>Sync cloud cifrata</strong><span class="pill pill-neutral">Non disponibile</span></div>';
    var cs = VF.cloudSync.state();
    if (!cs.configured) {
      return '<div class="storage-row"><strong>Sync cloud cifrata</strong><span class="pill pill-warn">Non configurata</span></div>' +
        '<div class="small mut">Configura il Project URL e la chiave publishable del progetto Supabase in <code>js/cloud-config.js</code>.</div>';
    }
    if (!sec.archive) {
      return '<div class="storage-row"><strong>Sync cloud cifrata (Supabase)</strong><span class="pill pill-warn">Serve passphrase</span></div>' +
        '<div class="small mut">La sync cloud salva una copia cifrata di schede, allegati e Garage e la ripristina su altri dispositivi. Per usarla imposta prima una passphrase: i dati vengono cifrati sul dispositivo prima di lasciarlo.</div>' +
        '<div class="settings-actions" style="margin:8px 0 0"><button type="button" class="btn btn-primary btn-sm" onclick="VF.security.openSetPin()">' + UI.ico("lock") + ' Cifra archivio e imposta passphrase</button></div>' +
        (!sec.enabled ? '<div class="small mut">Hai già una copia cloud su un altro dispositivo? Su questo dispositivo pulito puoi usare «Recupera su nuovo dispositivo».</div>' : '<div class="small mut">Per recuperare un archivio cloud su questo dispositivo rimuovi prima il PIN locale oppure usa un dispositivo pulito.</div>');
    }
    if (!cs.signedIn) {
      return '<div class="storage-row"><strong>Sync cloud cifrata (Supabase)</strong><span class="pill pill-neutral">Non attiva</span></div>' +
        '<div class="small mut">Attiva la sync cloud cifrata per salvare automaticamente una copia di schede, allegati e Garage su Supabase e ripristinarla su un altro dispositivo. Supabase conserva solo contenuti cifrati con AES-256-GCM sul dispositivo e metadati minimi (tipo, revisione, dimensione, data): non può leggere i tuoi dati.</div>' +
        '<div class="settings-actions" style="margin:8px 0 0">' +
        '<button type="button" class="btn btn-primary btn-sm" onclick="VF.cloudOpenAccount()">' + UI.ico("key") + ' Accedi o crea account</button>' +
        (!sec.enabled ? '<button type="button" class="btn btn-ghost btn-sm" onclick="VF.cloudOpenRestore()">' + UI.ico("upload") + ' Recupera su nuovo dispositivo</button>' : '') +
        '</div>' +
        '<div class="small mut">La chiave dell\'archivio è protetta dalla tua passphrase (PBKDF2) e non viene mai inviata in chiaro. Per ripristinare su un nuovo dispositivo servono email, password dell\'account e passphrase dell\'archivio.</div>';
    }
    if (!cs.materialReady) {
      if (!cs.hasMaterial) {
        return '<div class="storage-row"><strong>Sync cloud · ' + U.esc(cs.email) + '</strong><span class="pill pill-warn">Aggiorna protezione</span></div>' +
          '<div class="small mut">L\'archivio locale usa una protezione precedente senza chiave dati dedicata (configurazione v3). Cambia la passphrase dal profilo per aggiornarla e attivare la sync cifrata: la copia cloud esistente non viene toccata finché non è pronta.</div>' +
          '<div class="settings-actions" style="margin:8px 0 0"><button type="button" class="btn btn-primary btn-sm" onclick="VF.security.openChangePin()">' + UI.ico("key") + ' Aggiorna passphrase</button>' +
          '<button type="button" class="btn btn-ghost btn-sm" onclick="VF.cloudSignOut()">Esci dall\'account</button></div>';
      }
      return '<div class="storage-row"><strong>Sync cloud · ' + U.esc(cs.email) + '</strong><span class="pill pill-soon">Preparazione…</span></div><div class="small mut">Derivazione della chiave di cifratura della sync in corso.</div>';
    }
    var pill = cs.syncing ? '<span class="pill pill-soon">Sincronizzazione…</span>' : (cs.lastError ? '<span class="pill pill-warn">Errore</span>' : (cs.lastSyncAt ? '<span class="pill pill-ok">Sincronizzata</span>' : '<span class="pill pill-neutral">In attesa</span>'));
    var status = cs.lastError
      ? '<div class="small" style="color:var(--red)">' + UI.ico("alert") + ' ' + U.esc(cs.lastError) + '</div>'
      : (cs.lastConflict ? '<div class="small mut">' + UI.ico("info") + ' ' + U.esc(cs.lastConflict) + '</div>' : '');
    return '<div class="storage-row"><strong>Sync cloud · ' + U.esc(cs.email) + '</strong>' + pill + '</div>' +
      '<div class="small mut">Ultima sincronizzazione: ' + U.esc(formatSyncTime(cs.lastSyncAt)) + (cs.autoSync ? ' · automatica attiva' : ' · automatica disattivata') + '</div>' +
      status +
      '<div class="settings-actions" style="margin:8px 0 0">' +
      '<button type="button" class="btn btn-primary btn-sm" onclick="VF.cloudSyncNow()"' + (cs.syncing ? ' disabled' : '') + '>' + UI.ico("refresh") + ' Sincronizza ora</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" onclick="VF.cloudToggleAuto()">' + UI.ico("clock") + ' Automatica: ' + (cs.autoSync ? 'sì' : 'no') + '</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" onclick="VF.cloudSignOut()">' + UI.ico("unlock") + ' Scollega</button>' +
      '</div>' +
      '<div class="small mut">Schede, allegati e Garage sono cifrati sul dispositivo (AES-256-GCM) prima dell\'invio; Supabase salva solo contenuti cifrati e metadati minimi. Per ripristinare altrove servono email, password e passphrase dell\'archivio.</div>';
  }
  VF.refreshCloudBox = function () {
    var box = document.getElementById("profileCloud");
    if (box) box.innerHTML = cloudBoxHTML();
  };
  VF.cloudSyncNow = function () {
    if (!VF.cloudSync) return;
    VF.refreshCloudBox();
    UI.toast("Sincronizzazione cloud in corso…");
    VF.cloudSync.syncNow().then(function () {
      UI.toast("Sync cloud completata.");
      VF.refreshCloudBox();
    }).catch(function (err) {
      UI.toast(err && err.message ? err.message : "Sync cloud non riuscita.", "err");
      VF.refreshCloudBox();
    });
  };
  VF.cloudToggleAuto = function () {
    if (!VF.cloudSync) return;
    var cs = VF.cloudSync.state();
    VF.cloudSync.setAutoSync(!cs.autoSync);
    UI.toast(cs.autoSync ? "Sync automatica disattivata: usa «Sincronizza ora» quando vuoi." : "Sync automatica attivata.");
    VF.refreshCloudBox();
  };
  VF.cloudSignOut = function () {
    if (!VF.cloudSync) return;
    UI.confirmModal("Scollegare questo dispositivo dalla sync cloud? La copia cifrata su Supabase non viene cancellata. Per riattivarla dovrai accedere di nuovo.", function () {
      VF.cloudSync.signOut().then(function () {
        UI.toast("Sync cloud scollegata su questo dispositivo.");
        if (VF.openProfile) VF.openProfile();
      }).catch(function () {
        UI.toast("Sync cloud scollegata su questo dispositivo.");
        if (VF.openProfile) VF.openProfile();
      });
    }, "Scollega");
  };
  VF.cloudOpenAccount = function () {
    if (!VF.cloudSync) return;
    var cs = VF.cloudSync.state();
    if (!cs.configured) { UI.toast("Sync cloud non configurata.", "err"); return; }
    var sec = VF.security ? VF.security.info() : { archive: false };
    if (!sec.archive) { UI.toast("Cifra prima l'archivio con una passphrase per attivare la sync cloud.", "err"); return; }
    UI.openForm({
      title: "Sync cloud cifrata", sub: "Accedi con email e password dell'account Supabase", wide: true, submitLabel: "Accedi",
      fields: [
        { type: "html", html: '<p class="ai-disclaimer">' + UI.ico("shield") + " I dati vengono cifrati sul dispositivo prima di essere inviati a Supabase. L'account serve solo per autenticarti e sincronizzare la copia cifrata tra i tuoi dispositivi.</p>" },
        { name: "email", label: "Email", type: "email", value: "", full: true, required: true, placeholder: "nome@esempio.it" },
        { name: "password", label: "Password account", type: "password", value: "", full: true, required: true, placeholder: "Minimo 8 caratteri" }
      ],
      bottomHTML: '<div class="small mut" style="margin-top:8px">Non hai un account? <button type="button" class="btn btn-ghost btn-sm" onclick="VF.cloudOpenRegister()">Crea account</button></div>',
      onSubmit: async function (data) {
        await VF.cloudSync.signIn(data.email, data.password);
        UI.toast("Accesso eseguito: sync cloud in avvio.");
        setTimeout(function () { if (VF.openProfile) VF.openProfile(); }, 80);
        return true;
      }
    });
  };
  VF.cloudOpenRegister = function () {
    if (!VF.cloudSync) return;
    var cs = VF.cloudSync.state();
    if (!cs.configured) { UI.toast("Sync cloud non configurata.", "err"); return; }
    var sec = VF.security ? VF.security.info() : { archive: false };
    if (!sec.archive) { UI.toast("Cifra prima l'archivio con una passphrase per attivare la sync cloud.", "err"); return; }
    UI.openForm({
      title: "Crea account per la sync cloud", sub: "Registrazione Supabase con email e password", wide: true, submitLabel: "Crea account",
      fields: [
        { type: "html", html: '<p class="ai-disclaimer">' + UI.ico("shield") + " Dopo la registrazione Supabase potrebbe chiedere di confermare l'email. Appena confermi e accedi, la sync cifrata parte automaticamente. La passphrase dell'archivio NON è la password dell'account: scegli una password diversa." + "</p>" },
        { name: "email", label: "Email", type: "email", value: "", full: true, required: true, placeholder: "nome@esempio.it" },
        { name: "password", label: "Password account (min 8 caratteri)", type: "password", value: "", full: true, required: true },
        { name: "password2", label: "Conferma password account", type: "password", value: "", full: true, required: true }
      ],
      bottomHTML: '<div class="small mut" style="margin-top:8px">Hai già un account? <button type="button" class="btn btn-ghost btn-sm" onclick="VF.cloudOpenAccount()">Accedi</button></div>',
      onSubmit: async function (data) {
        if (data.password !== data.password2) throw new Error("Le password non coincidono.");
        var res = await VF.cloudSync.signUp(data.email, data.password);
        if (res && res.needsConfirmation) UI.toast("Account creato. Controlla la tua email, conferma l'indirizzo e poi accedi per avviare la sync.");
        else UI.toast("Account creato: sync cloud cifrata attivata.");
        setTimeout(function () { if (VF.openProfile) VF.openProfile(); }, 80);
        return true;
      }
    });
  };
  VF.cloudOpenRestore = function () {
    if (!VF.cloudSync) return;
    if (!VF.cloudSync.state().configured) { UI.toast("Sync cloud non configurata.", "err"); return; }
    var sec = VF.security ? VF.security.info() : { enabled: false };
    if (sec.enabled) { UI.toast("Su questo dispositivo è già attivo un archivio locale. Per recuperare dal cloud usa un dispositivo pulito o svuota prima i dati.", "err"); return; }
    UI.openForm({
      title: "Recupera archivio dal cloud", sub: "Nuovo dispositivo: scarica e decifra la copia cifrata", wide: true, submitLabel: "Recupera archivio",
      fields: [
        { type: "html", html: '<p class="ai-disclaimer">' + UI.ico("info") + " Inserisci email e password dell'account e la passphrase con cui era protetto l'archivio. I dati vengono scaricati cifrati e decifrati solo su questo dispositivo. I dati locali attuali verranno sostituiti da quelli del cloud.</p>" },
        { name: "email", label: "Email account", type: "email", value: "", full: true, required: true, placeholder: "nome@esempio.it" },
        { name: "password", label: "Password account", type: "password", value: "", full: true, required: true },
        { name: "passphrase", label: "Passphrase dell'archivio (min " + ((VF.security && VF.security.MIN_LEN) || 8) + " caratteri)", type: "password", value: "", full: true, required: true },
        { name: "autoLock", label: "Blocco automatico dopo inattività", type: "select", options: [{ value: "1", label: "1 minuto" }, { value: "5", label: "5 minuti" }, { value: "15", label: "15 minuti" }, { value: "30", label: "30 minuti" }, { value: "60", label: "60 minuti" }], value: "5", full: true }
      ],
      onSubmit: async function (data) {
        var res = await VF.cloudSync.restoreVault({ email: data.email, password: data.password, passphrase: data.passphrase, autoLock: Number(data.autoLock) });
        try { if (VF.views && VF.views.reloadGarage) VF.views.reloadGarage(); if (VF.views && VF.views.render) VF.views.render(); } catch (e) {}
        UI.toast("Archivio ripristinato dal cloud cifrato.");
        if (res && res.recoveryKey && VF.security && VF.security.showRecoveryKey) {
          setTimeout(function () { VF.security.showRecoveryKey(res.recoveryKey); }, 60);
        } else {
          setTimeout(function () { if (VF.openProfile) VF.openProfile(); }, 80);
        }
        return true;
      }
    });
  };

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
      '<div class="profile-head"><span class="profile-avatar">' + U.esc((p.nome || "V").charAt(0).toUpperCase()) + '</span><div><h3>' + U.esc(p.nome || "Profilo") + '</h3><p class="mut small">I dati sono cifrati sul dispositivo; la sync cloud è opzionale e cifrata end-to-end.</p></div></div>' +
      '<div class="form-grid"><div class="field full"><label for="profNome">Nome</label><input class="input" id="profNome" value="' + U.esc(p.nome || "") + '" placeholder="Il tuo nome"></div>' +
      '<div class="field full"><label for="profEmail">Email (facoltativa)</label><input class="input" id="profEmail" type="email" value="' + U.esc(p.email || "") + '" placeholder="nome@esempio.it"></div></div>' +
      '<div class="section-label">Sicurezza e cifratura</div>' +
      archiveRow +
      '<div class="settings-row"><div><strong>' + (sec.enabled ? (sec.archive ? "Passphrase attiva" : "PIN attivo") + " · blocco dopo " + U.esc(String(sec.autoLockMin)) + " min" : "PIN non impostato") + '</strong><span class="small mut">' +
        (sec.enabled ? "Passphrase richiesta all'avvio, dopo inattività o quando l'app resta in background. Al blocco la chiave di cifratura viene eliminata dalla memoria; i tentativi falliti sono rallentati anche dopo un ricaricamento." : "Imposta una passphrase (min 8 caratteri) per bloccare l'app e cifrare l'archivio su questo dispositivo.") + '</span></div>' +
        '<div class="settings-actions" style="margin:0">' + secBtns + '</div></div>' +
      '<div class="section-label">Sync cloud cifrata</div>' +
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
    if (started && VF.db()) { try { V.render(); } catch (e) {} return; }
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
    var canCloud = !!(VF.cloudSync && VF.cloudSync.state().configured && (!VF.security || !VF.security.isEnabled()));
    var body = '<div class="modal-body">' +
      '<p class="confirm-text">' + U.esc(msg) + '</p>' +
      '<p class="small mut">Se hai un backup <strong>.vfbackup</strong> o JSON puoi reimportarlo. Se hai dimenticato la passphrase di sblocco, torna alla schermata di blocco e usa la <strong>chiave di recupero</strong> salvata; se hai perso anche quella, serve la password del backup (non recuperabile).' + (canCloud ? ' Se avevi attivato la <strong>sync cloud cifrata</strong>, puoi recuperare l\'archivio dal cloud con email, password e passphrase.' : '') + '</p>' +
      '<div class="settings-actions"><button type="button" class="btn btn-primary" onclick="VF.closeModal();VF.pickBackup()">' + UI.ico("upload") + ' Importa backup</button>' +
      (canCloud ? '<button type="button" class="btn btn-ghost" onclick="VF.closeModal();VF.cloudOpenRestore()">' + UI.ico("download") + ' Recupera dal cloud</button>' : '') +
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
    if (VF.security) {
      VF.security.init();
      VF.security.onUnlock(startApp);
      if (VF.security.isLocked()) return;
    }
    startApp();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
