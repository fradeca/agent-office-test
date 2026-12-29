/* VitaFacile — tour interattivo di primo accesso (onboarding con popup e spotlight)
   Mostrato automaticamente al primo avvio; quando sarà introdotto il login andrà
   mostrato solo agli utenti non autenticati. Rivedibile da Profilo e backup. */
(function () {
  "use strict";
  var VF = (window.VF = window.VF || {});
  var SEEN_KEY = "vitaFacile.tour.v1";
  var ROOT_ID = "vfTourRoot";

  var STEPS = [
    {
      id: "welcome", icon: "spark", kicker: "Benvenuto", centered: true,
      title: "Benvenuto in VitaFacile",
      text: "La tua vita quotidiana in un'unica app: documenti, scadenze, finanze, casa, salute, famiglia, acquisti e garage. I dati sono cifrati sul dispositivo; con l'account VitaFacile l'archivio cifrato si sincronizza automaticamente tra telefono e PC.",
      bullets: ["Account unico su telefono e PC, oppure continua senza account", "Funziona anche offline come app installabile", "Puoi rivedere questo tour quando vuoi"]
    },
    {
      id: "dashboard", icon: "grid", kicker: "Panoramica",
      target: ".dash-hero", placement: "bottom",
      title: "La tua Dashboard",
      text: "Qui trovi il riepilogo della tua vita: saldo e spese del mese, scadenze imminenti, documenti recenti e collegamenti rapidi. I widget si possono personalizzare dal pulsante in alto."
    },
    {
      id: "nav", icon: "list", kicker: "Navigazione", sidebar: true,
      target: "#navList", placement: "right",
      title: "Tutte le sezioni a portata di mano",
      text: "Il menu raccoglie le aree principali dell'app:",
      bullets: ["Garage e veicoli", "Lavoro e stipendio, Fisco", "Documenti personali e Calendario", "Casa, Finanze, Salute, Famiglia, Acquisti e garanzie"]
    },
    {
      id: "lavoro", icon: "work", kicker: "Lavoro e stipendio", sidebar: true,
      target: '#navList .nav-item[data-view="lavoro"]', placement: "right",
      title: "Buste paga lette per te",
      text: "Carica il PDF della busta paga TeamSystem/Akkodis: VitaFacile estrae lordo, netto, contributi, trattenute, IRPEF, TFR, ferie, permessi e straordinari. Trovi anche RAL, confronto tra mesi e anomalie."
    },
    {
      id: "documenti", icon: "folder", kicker: "Documenti e scadenze", sidebar: true,
      target: '#navList .nav-item[data-view="documenti"]', placement: "right",
      title: "Documenti sempre in ordine",
      text: "Salva documenti, referti e allegati; le scadenze importanti finiscono nel Calendario con promemoria, così non dimentichi rinnovi, visite o bollette."
    },
    {
      id: "assistente", icon: "bot", kicker: "Assistente AI", sidebar: true,
      target: '#navList .nav-item[data-view="assistente"]', placement: "right",
      title: "Chiedi pure, in italiano",
      text: "Fai domande sui tuoi dati: «secondo te è corretta questa busta paga?», spiegazioni delle voci, confronti con il mese precedente. Il motore locale funziona offline; i provider esterni sono opzionali e richiedono il tuo consenso."
    },
    {
      id: "profilo", icon: "shield", kicker: "Sicurezza e backup", sidebar: true, pad: 5, sheetTop: true,
      target: ".sidebar-profile", placement: "right",
      title: "Profilo, account, backup e cifratura",
      text: "Da qui gestisci l'<strong>account VitaFacile</strong> (stesso account su telefono e PC con sync cifrata automatica), imposti la passphrase per cifrare l'archivio (AES-256), esporti il backup <strong>.vfbackup</strong> e gestisci la chiave di recupero. Conserva backup e chiave fuori dal dispositivo: senza, i dati non sono recuperabili."
    },
    {
      id: "fine", icon: "check", kicker: "Tutto pronto", centered: true,
      title: "Inizia a usare VitaFacile",
      text: "Puoi installare l'app su PC e telefono da <strong>Profilo e backup → Installa app</strong>. Per rivedere questo tour: <strong>Profilo e backup → Rivedi il tour</strong>.",
      bullets: ["Backup cifrato: Profilo e backup → Esporta backup", "Cifratura archivio: Profilo e backup → Cifra archivio", "Assistente AI: sempre disponibile nel menu"]
    }
  ];

  var state = {
    active: false, index: 0, root: null, openerSidebar: false,
    onKey: null, onResize: null, prevFocus: null, rafId: 0
  };

  function esc(s) {
    if (VF.util && VF.util.esc) return VF.util.esc(s);
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function ico(name) {
    return (VF.ui && VF.ui.ico) ? VF.ui.ico(name) : "";
  }
  function readSeen() {
    try { return localStorage.getItem(SEEN_KEY) === "1"; } catch (e) { return false; }
  }
  function writeSeen() {
    try { localStorage.setItem(SEEN_KEY, "1"); } catch (e) {}
  }
  function queryParam(name) {
    try {
      var m = new RegExp("[?&]" + name + "=([^&]*)").exec(window.location.search || "");
      return m ? decodeURIComponent(m[1]) : null;
    } catch (e) { return null; }
  }
  function raf(fn) {
    try { return (window.requestAnimationFrame || function (f) { return setTimeout(f, 16); })(fn); }
    catch (e) { return setTimeout(fn, 16); }
  }
  function closeSidebar() {
    var sb = document.getElementById("sidebar");
    if (sb) sb.classList.remove("open");
    var sc = document.getElementById("sidebarScrim");
    if (sc) sc.classList.remove("show");
  }
  function ensureSidebar(step) {
    var sb = document.getElementById("sidebar");
    if (!sb) return;
    if (!step.sidebar) {
      if (state.openerSidebar) { closeSidebar(); state.openerSidebar = false; }
      return;
    }
    var rect = sb.getBoundingClientRect();
    var hidden = !rect.width || rect.right <= 1;
    if (!hidden) return;
    try { sb.style.transition = "none"; } catch (e) {}
    sb.classList.add("open");
    var sc = document.getElementById("sidebarScrim");
    if (sc) sc.classList.add("show");
    state.openerSidebar = true;
    void sb.offsetWidth;
    try { sb.style.transition = ""; } catch (e) {}
  }

  function position(step) {
    if (!state.active || !state.root) return;
    var pop = document.getElementById("vfTourPop");
    if (!pop) return;
    pop.style.left = ""; pop.style.top = ""; pop.style.right = ""; pop.style.bottom = ""; pop.style.width = "";
    if (!step.target) {
      state.root.classList.add("centered");
      pop.className = "tour-pop centered";
      return;
    }
    var el = null;
    try { el = document.querySelector(step.target); } catch (e) { el = null; }
    var spot = document.getElementById("vfTourSpot");
    if (!el) {
      state.root.classList.add("centered");
      pop.className = "tour-pop centered";
      if (spot) spot.style.display = "none";
      return;
    }
    state.root.classList.remove("centered");
    pop.className = "tour-pop";
    var vw = window.innerWidth || 1024, vh = window.innerHeight || 768;
    var rect = el.getBoundingClientRect();
    if (rect.height < 140 && (rect.top < 6 || rect.bottom > vh - 6)) {
      try { el.scrollIntoView({ block: "center", inline: "nearest" }); } catch (e) {}
      rect = el.getBoundingClientRect();
    }
    var pad = step.pad == null ? 6 : step.pad;
    if (spot) {
      spot.style.display = "block";
      spot.style.left = Math.max(2, rect.left - pad) + "px";
      spot.style.top = Math.max(2, rect.top - pad) + "px";
      spot.style.width = Math.max(0, rect.width + pad * 2) + "px";
      spot.style.height = Math.max(0, rect.height + pad * 2) + "px";
      spot.style.borderRadius = (step.pad != null ? 12 : 14) + "px";
    }
    if (vw <= 760) {
      pop.classList.add("tour-pop-sheet");
      if (step.sheetTop) pop.classList.add("sheet-top");
      return;
    }
    var margin = 16;
    var pw = pop.offsetWidth || 370, ph = pop.offsetHeight || 260;
    var left, top;
    if (step.sidebar) {
      left = rect.right + pad + 16;
      top = rect.top + rect.height / 2 - ph / 2;
    } else {
      left = rect.left + rect.width / 2 - pw / 2;
      if (rect.bottom + 16 + ph <= vh - margin) top = rect.bottom + pad + 14;
      else if (rect.top - pad - 14 - ph >= margin) top = rect.top - pad - 14 - ph;
      else top = vh - ph - margin;
    }
    left = Math.max(margin, Math.min(vw - pw - margin, left));
    top = Math.max(margin, Math.min(vh - ph - margin, top));
    pop.style.left = Math.round(left) + "px";
    pop.style.top = Math.round(top) + "px";
  }
  function reposition() {
    if (!state.active || state.rafId) return;
    state.rafId = raf(function () {
      state.rafId = 0;
      if (state.active) position(STEPS[state.index]);
    });
  }

  function renderStep() {
    var step = STEPS[state.index];
    var total = STEPS.length;
    var first = state.index === 0, last = state.index === total - 1;
    var root = state.root;
    if (!root) return;
    root.setAttribute("data-step", step.id);
    var spot = document.getElementById("vfTourSpot");
    if (spot) spot.style.display = "none";
    ensureSidebar(step);
    var pop = document.getElementById("vfTourPop");
    if (!pop) return;
    var dots = STEPS.map(function (s, i) {
      return '<button type="button" class="tour-dot' + (i === state.index ? " active" : "") + '" aria-label="Vai al passo ' + (i + 1) + '" aria-current="' + (i === state.index ? "step" : "false") + '" onclick="VF.tour.go(' + i + ')"></button>';
    }).join("");
    var bullets = step.bullets ? '<ul class="tour-list">' + step.bullets.map(function (b) { return "<li>" + esc(b) + "</li>"; }).join("") + "</ul>" : "";
    pop.innerHTML =
      '<div class="tour-head"><span class="tour-ico" aria-hidden="true">' + ico(step.icon || "spark") + '</span><span class="tour-kicker">' + esc(step.kicker || "") + '</span>' +
        '<button type="button" class="icon-btn tour-close" aria-label="Chiudi tour" onclick="VF.tour.skip()">' + ico("x") + '</button></div>' +
      '<h2 id="vfTourTitle">' + esc(step.title) + '</h2>' +
      '<p id="vfTourText" class="tour-text">' + step.text + '</p>' + bullets +
      '<div class="tour-progress"><span class="tour-count">Passo ' + (state.index + 1) + ' di ' + total + '</span>' +
        '<div class="tour-dots" aria-label="Avanzamento tour">' + dots + '</div></div>' +
      '<div class="tour-foot">' +
        '<button type="button" class="btn btn-ghost btn-sm tour-skip" onclick="VF.tour.skip()">' + (first ? "Salta" : "Chiudi") + '</button>' +
        '<span class="tour-nav">' +
          (first ? "" : '<button type="button" class="btn btn-ghost btn-sm tour-prev" onclick="VF.tour.prev()">' + ico("arrowLeft") + ' Indietro</button>') +
          '<button type="button" class="btn btn-primary btn-sm tour-next" onclick="VF.tour.next()">' + (last ? "Inizia" : "Avanti") + (last ? "" : ico("arrowRight")) + '</button>' +
        '</span>' +
      '</div>';
    position(step);
    reposition();
    try {
      var btn = pop.querySelector(".tour-next");
      if (btn) btn.focus({ preventScroll: true });
    } catch (e) {}
  }

  function trapFocus(ev) {
    var pop = document.getElementById("vfTourPop");
    if (!pop) return;
    var els = pop.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
    if (!els.length) return;
    var first = els[0], last = els[els.length - 1];
    if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
    else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
    else if (!pop.contains(document.activeElement)) { ev.preventDefault(); first.focus(); }
  }
  function bindGlobal() {
    state.onKey = function (ev) {
      if (!state.active) return;
      if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); skip(); }
      else if (ev.key === "ArrowRight" && !ev.altKey && !ev.ctrlKey && !ev.metaKey) { ev.preventDefault(); ev.stopPropagation(); next(); }
      else if (ev.key === "ArrowLeft" && !ev.altKey && !ev.ctrlKey && !ev.metaKey) { ev.preventDefault(); ev.stopPropagation(); prev(); }
      else if (ev.key === "Tab") trapFocus(ev);
    };
    state.onResize = function () { reposition(); };
    document.addEventListener("keydown", state.onKey, true);
    window.addEventListener("resize", state.onResize);
    window.addEventListener("scroll", state.onResize, true);
  }
  function unbindGlobal() {
    if (state.onKey) document.removeEventListener("keydown", state.onKey, true);
    if (state.onResize) {
      window.removeEventListener("resize", state.onResize);
      window.removeEventListener("scroll", state.onResize, true);
    }
    state.onKey = null; state.onResize = null;
  }

  function start(opts) {
    opts = opts || {};
    if (state.active) { go(state.index); return; }
    if (!document.body) return;
    state.active = true;
    var step = Number(opts.step) || 0;
    state.index = Math.max(0, Math.min(STEPS.length - 1, step));
    state.prevFocus = document.activeElement;
    state.openerSidebar = false;
    closeSidebar();
    var old = document.getElementById(ROOT_ID);
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var root = document.createElement("div");
    root.id = ROOT_ID;
    root.className = "tour-root";
    root.innerHTML = '<div class="tour-backdrop" aria-hidden="true"></div>' +
      '<div class="tour-spot" id="vfTourSpot" aria-hidden="true"></div>' +
      '<div class="tour-pop" id="vfTourPop" role="dialog" aria-modal="true" aria-labelledby="vfTourTitle" aria-describedby="vfTourText" tabindex="-1"></div>';
    document.body.appendChild(root);
    state.root = root;
    document.body.classList.add("tour-open");
    bindGlobal();
    renderStep();
  }
  function close() {
    if (!state.active) return;
    state.active = false;
    unbindGlobal();
    if (state.openerSidebar) { closeSidebar(); state.openerSidebar = false; }
    var sb = document.getElementById("sidebar");
    if (sb) { try { sb.style.transition = ""; } catch (e) {} }
    var root = document.getElementById(ROOT_ID);
    if (root && root.parentNode) root.parentNode.removeChild(root);
    state.root = null;
    document.body.classList.remove("tour-open");
    var prev = state.prevFocus;
    state.prevFocus = null;
    if (prev && prev.focus && document.body.contains(prev)) {
      try { prev.focus({ preventScroll: true }); } catch (e) {}
    }
  }
  function finish() { writeSeen(); close(); }
  function skip() { writeSeen(); close(); }
  function next() {
    if (!state.active) return;
    if (state.index >= STEPS.length - 1) { finish(); return; }
    state.index++;
    renderStep();
  }
  function prev() {
    if (!state.active || state.index <= 0) return;
    state.index--;
    renderStep();
  }
  function go(i) {
    if (!state.active) return;
    i = Number(i);
    if (isNaN(i)) return;
    state.index = Math.max(0, Math.min(STEPS.length - 1, i));
    renderStep();
  }
  function autoStart() {
    if (state.active) return;
    var q = queryParam("tour");
    if (q === "0") return;
    if (readSeen() && q !== "1") return;
    if (document.getElementById("vfLockScreen")) return;
    var mr = document.getElementById("modalRoot");
    if (mr && mr.children.length) return;
    setTimeout(function () {
      if (state.active) return;
      if (document.getElementById("vfLockScreen")) return;
      var m = document.getElementById("modalRoot");
      if (m && m.children.length) return;
      if (readSeen() && queryParam("tour") !== "1") return;
      start();
    }, 450);
  }
  function replay() {
    if (VF.closeModal) { try { VF.closeModal(); } catch (e) {} }
    if (state.active) close();
    start({ step: 0 });
  }
  function resetSeen() {
    try { localStorage.removeItem(SEEN_KEY); } catch (e) {}
  }

  VF.tour = {
    steps: STEPS,
    start: start, replay: replay, autoStart: autoStart,
    next: next, prev: prev, go: go, skip: skip, finish: finish, close: close,
    isSeen: readSeen, resetSeen: resetSeen, active: function () { return state.active; }
  };
})();
