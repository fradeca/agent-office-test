/* Massoni — app del gruppo (UI, salvataggio locale, sincronizzazione). */
(function () {
  'use strict';

  const C = window.MassoniCore;
  const viewEl = document.getElementById('view');
  if (!C) {
    viewEl.innerHTML = '<div class="empty"><strong>Errore di caricamento</strong>Il file core.js non è stato caricato.</div>';
    return;
  }

  /* ================= Costanti ================= */

  const STORE_KEY = 'massoni.v1';
  const APP_VERSION = '1.1.0';

  const PEOPLE_DEFAULT = [
    { id: 'p1', name: 'Persona 1', color: '#fb7185' },
    { id: 'p2', name: 'Persona 2', color: '#38bdf8' },
    { id: 'p3', name: 'Persona 3', color: '#a78bfa' },
    { id: 'p4', name: 'Persona 4', color: '#34d399' },
    { id: 'p5', name: 'Persona 5', color: '#fbbf24' },
    { id: 'p6', name: 'Persona 6', color: '#f472b6' }
  ];
  const PERSON_IDS = PEOPLE_DEFAULT.map((p) => p.id);
  const SHIFT_ICON = { M: 'sun', P: 'sunset', N: 'moon', G: 'briefcase', R: 'coffee' };

  const PRESETS = [
    { label: '2 M · 2 P · 2 N · 3 R', counts: { M: 2, P: 2, N: 2, R: 3 } },
    { label: '2 M · 2 P · 2 N · 2 R', counts: { M: 2, P: 2, N: 2, R: 2 } },
    { label: '2 M · 2 P · 2 N · 4 R', counts: { M: 2, P: 2, N: 2, R: 4 } },
    { label: '1 M · 1 P · 1 N · 3 R', counts: { M: 1, P: 1, N: 1, R: 3 } },
    { label: '5 G · 2 R', counts: { G: 5, R: 2 } }
  ];

  const SVG_OPEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  const ICONS = {
    chevL: SVG_OPEN + '<path d="m15 18-6-6 6-6"/></svg>',
    chevR: SVG_OPEN + '<path d="m9 18 6-6-6-6"/></svg>',
    x: SVG_OPEN + '<path d="M18 6 6 18M6 6l12 12"/></svg>',
    sun: SVG_OPEN + '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>',
    sunset: SVG_OPEN + '<path d="M12 2v4M4.93 6.93l1.41 1.41M19.07 6.93l-1.41 1.41M3 17h18M6 21h12"/><path d="M7 17a5 5 0 0 1 10 0"/></svg>',
    moon: SVG_OPEN + '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>',
    briefcase: SVG_OPEN + '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/></svg>',
    coffee: SVG_OPEN + '<path d="M10 2v2M14 2v2M6 2v2"/><path d="M16 8a1 1 0 0 1 1 1v7a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h11Z"/><path d="M17 10h1a3 3 0 1 1 0 6h-1"/></svg>',
    repeat: SVG_OPEN + '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>',
    sparkles: SVG_OPEN + '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/><path d="M5 3v4M3 5h4"/></svg>',
    refresh: SVG_OPEN + '<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>',
    trash: SVG_OPEN + '<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>',
    download: SVG_OPEN + '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>',
    upload: SVG_OPEN + '<path d="M12 15V3M7 8l5-5 5 5M5 21h14"/></svg>',
    copy: SVG_OPEN + '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    smartphone: SVG_OPEN + '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/></svg>',
    calendar: SVG_OPEN + '<rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>'
  };
  function svg(name, cls) {
    const s = ICONS[name] || '';
    return cls ? s.replace('<svg ', '<svg class="' + cls + '" ') : s;
  }

  /* ================= Stato ================= */

  function freshState() {
    return {
      v: 1,
      me: null,
      people: PEOPLE_DEFAULT.map((p) => ({ id: p.id, name: p.name, color: p.color, shifts: {}, pattern: null, updatedAt: 0 })),
      settings: { syncUrl: '', syncOn: true, lastSyncAt: 0 }
    };
  }

  function placeholderName(id) {
    return 'Persona ' + (PERSON_IDS.indexOf(id) + 1);
  }

  function cleanName(s) {
    return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, '').trim().replace(/\s+/g, ' ').slice(0, 40);
  }

  function normalizePerson(raw, fallback) {
    const out = {
      id: fallback.id,
      name: cleanName(raw && raw.name) || fallback.name,
      color: raw && /^#[0-9a-fA-F]{6}$/.test(String(raw.color || '')) ? String(raw.color).toLowerCase() : fallback.color,
      shifts: {},
      pattern: null,
      updatedAt: Math.max(0, Math.floor(Number(raw && raw.updatedAt) || 0))
    };
    if (raw && raw.shifts && typeof raw.shifts === 'object') {
      Object.keys(raw.shifts).forEach((k) => {
        if (C.isValidISO(k) && C.SHIFTS[raw.shifts[k]]) out.shifts[k] = raw.shifts[k];
      });
    }
    out.pattern = raw && raw.pattern ? C.normalizePattern(raw.pattern) : null;
    return out;
  }

  function loadState() {
    const base = freshState();
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (!raw || typeof raw !== 'object') return base;
      if (PERSON_IDS.indexOf(raw.me) !== -1) base.me = raw.me;
      if (Array.isArray(raw.people)) {
        raw.people.forEach((rp) => {
          const def = base.people.find((p) => p.id === (rp && rp.id));
          if (def) Object.assign(def, normalizePerson(rp, def));
        });
      }
      if (raw.settings && typeof raw.settings === 'object') {
        base.settings.syncUrl = typeof raw.settings.syncUrl === 'string' ? raw.settings.syncUrl.slice(0, 300) : '';
        base.settings.syncOn = raw.settings.syncOn !== false;
        base.settings.lastSyncAt = Number(raw.settings.lastSyncAt) || 0;
      }
    } catch (e) {
      console.warn('Stato locale non leggibile:', e);
    }
    return base;
  }

  let state = loadState();

  function saveState() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
    catch (e) { toast('Impossibile salvare sul telefono (memoria piena?)'); }
  }

  const now = new Date();
  const rt = {
    tab: 'turni',
    turni: { y: now.getFullYear(), m: now.getMonth() },
    gruppo: { y: now.getFullYear(), m: now.getMonth() },
    gruppoFilter: 'all',
    liberiFilter: 6,
    sameOriginApi: false,
    syncing: false,
    syncError: null,
    pendingSync: false,
    initializing: false,
    patternDraft: null,
    onboard: { step: 'pick', id: null },
    installPrompt: null
  };

  /* ================= Helper ================= */

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function getMe() { return state.people.find((p) => p.id === state.me) || null; }
  function getPerson(id) { return state.people.find((p) => p.id === id) || null; }
  function firstName(name) { return (String(name || '').trim().split(/\s+/)[0]) || 'Tu'; }

  function avatarHtml(person, size) {
    const sz = size || 30;
    return '<span class="avatar" style="--c:' + esc(person.color) + ';width:' + sz + 'px;height:' + sz + 'px;font-size:' + Math.round(sz * 0.42) + 'px">' + esc(C.personInitial(person.name)) + '</span>';
  }

  let toastTimer = null;
  function toast(msg) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function fmtDateTime(ts) {
    try {
      return new Intl.DateTimeFormat('it-IT', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(ts));
    } catch (e) { return new Date(ts).toLocaleString(); }
  }

  function nextTs(person) { return Math.max(Date.now(), (person.updatedAt || 0) + 1); }

  /* ================= API / sincronizzazione ================= */

  function normalizeUrl(u) { return String(u || '').trim().replace(/\/+$/, ''); }

  /* Base API: stringa vuota = stesso server dell'app; URL = server indicato; null = nessun server. */
  function apiBase() {
    const custom = normalizeUrl(state.settings.syncUrl);
    if (custom) return custom;
    if (rt.sameOriginApi) return '';
    return null;
  }

  function syncActive() { return !!state.settings.syncOn && apiBase() !== null; }

  async function fetchJson(url, opts, timeoutMs) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs || 6000) : null;
    try {
      const res = await fetch(url, Object.assign({ cache: 'no-store' }, opts || {}, ctrl ? { signal: ctrl.signal } : {}));
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function detectSameOriginApi() {
    if (!/^https?:$/.test(location.protocol)) return false;
    try {
      const j = await fetchJson('./api/health', {}, 1800);
      if (j && j.ok && j.app === 'massoni') { rt.sameOriginApi = true; return true; }
    } catch (e) { /* non è il server di Massoni */ }
    return false;
  }

  let pushTimer = null;
  function scheduleSync(delay) {
    if (!syncActive()) return;
    if (delay > 0) {
      clearTimeout(pushTimer);
      pushTimer = setTimeout(() => { syncNow(); }, delay);
      return;
    }
    syncNow();
  }

  async function syncNow() {
    const base = apiBase();
    if (!state.settings.syncOn || base === null) { updateChrome(); return; }
    if (rt.syncing) { rt.pendingSync = true; return; }
    rt.syncing = true;
    rt.syncError = null;
    updateChrome();
    let changed = false;
    try {
      const j = await fetchJson(base + '/api/state', {}, 7000);
      const remote = (j && j.people) || {};
      for (const p of state.people) {
        const r = remote[p.id];
        const localTs = p.updatedAt || 0;
        const remoteTs = r ? (Number(r.updatedAt) || 0) : -1;
        if (r && remoteTs > localTs) {
          Object.assign(p, normalizePerson(r, { id: p.id, name: placeholderName(p.id), color: p.color }));
          changed = true;
        } else if (localTs > remoteTs && localTs > 0) {
          const saved = await fetchJson(base + '/api/people/' + p.id, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(p)
          }, 7000);
          if (saved && saved.person && (Number(saved.person.updatedAt) || 0) > (p.updatedAt || 0)) {
            Object.assign(p, normalizePerson(saved.person, { id: p.id, name: p.name, color: p.color }));
            changed = true;
          }
        }
      }
      state.settings.lastSyncAt = Date.now();
      rt.syncError = null;
    } catch (e) {
      rt.syncError = e && e.name === 'AbortError' ? 'timeout' : (e && e.message ? e.message : 'errore di rete');
    } finally {
      rt.syncing = false;
      saveState();
      updateChrome();
      if (changed) safeRender();
      else if (rt.tab === 'profilo' && !rt.initializing) render();
      if (rt.pendingSync) { rt.pendingSync = false; scheduleSync(60); }
    }
  }

  function touchPerson(p) {
    p.updatedAt = nextTs(p);
    saveState();
    scheduleSync(700);
  }

  function safeRender() {
    if (rt.initializing) return;
    const ae = document.activeElement;
    if (ae && ae.tagName === 'INPUT' && ae.closest && ae.closest('#view, #onboarding')) return;
    renderAll();
  }

  function startPolling() {
    setInterval(() => {
      if (syncActive() && document.visibilityState === 'visible' && !rt.syncing) syncNow();
    }, 15000);
  }

  /* ================= Chrome (header, tab, dot sync) ================= */

  function updateChrome() {
    const me = getMe();
    const chip = $('#meChip');
    if (me) {
      chip.innerHTML = avatarHtml(me, 30) + '<span>' + esc(firstName(me.name)) + '</span>';
      chip.hidden = false;
    } else {
      chip.hidden = true;
    }
    const active = syncActive();
    const sub = $('#brandSub');
    if (active) sub.textContent = rt.syncing ? 'Sincronizzo…' : rt.syncError ? 'Sincronizzazione non raggiungibile' : 'Sincronizzato con il gruppo';
    else sub.textContent = 'Turni del gruppo';
    const dot = $('#syncDot');
    dot.className = 'sync-dot ' + (!active ? 'off' : rt.syncing ? 'busy' : rt.syncError ? 'err' : 'ok');
    dot.title = !active ? 'Solo su questo telefono' : rt.syncing ? 'Sincronizzazione in corso' : rt.syncError ? 'Errore: ' + rt.syncError : 'Collegato al gruppo';
  }

  /* ==== PARTE 2 ==== */

  /* ================= Rendering viste ================= */

  function monthNavHtml(kind, y, m) {
    return '<div class="month-nav">' +
      '<button class="icon-btn" type="button" data-action="month-prev" data-kind="' + kind + '" aria-label="Mese precedente">' + svg('chevL') + '</button>' +
      '<div class="month-title">' + esc(C.formatMonthYear(y, m)) + '</div>' +
      '<button class="icon-btn" type="button" data-action="month-next" data-kind="' + kind + '" aria-label="Mese successivo">' + svg('chevR') + '</button>' +
      '<button class="chip-btn" type="button" data-action="month-today" data-kind="' + kind + '">Oggi</button>' +
    '</div>';
  }

  function calHeadHtml() {
    return '<div class="cal-head">' + C.WEEKDAYS_SHORT.map((w) => '<span>' + w + '</span>').join('') + '</div>';
  }

  function renderTurni() {
    const me = getMe();
    if (!me) return '';
    const y = rt.turni.y, m = rt.turni.m;
    const today = C.todayISO();
    const cells = C.monthCells(y, m);
    const firstISO = y + '-' + C.pad2(m + 1) + '-01';
    const lastISO = y + '-' + C.pad2(m + 1) + '-' + C.pad2(new Date(y, m + 1, 0).getDate());
    const cnt = C.shiftCounts(me.shifts, firstISO, lastISO);

    const calHtml = cells.map((c) => {
      const s = C.personShift(me, c.iso);
      const cls = 'day' + (c.inMonth ? '' : ' out') + (c.iso === today ? ' today' : '') + (s ? ' has-shift' : '');
      const label = C.formatDateLong(c.iso) + (s ? ' — ' + C.SHIFTS[s].label : ' — nessun turno');
      return '<button class="' + cls + '" type="button" data-action="edit-day" data-date="' + c.iso + '" aria-label="' + esc(label) + '">' +
        '<span class="day-num">' + c.day + '</span>' +
        (s ? '<span class="shift-pill s-' + s + '">' + s + '</span>' : '<span class="day-empty"></span>') +
      '</button>';
    }).join('');

    const countsHtml = '<div class="counts-strip">' + C.SHIFT_ORDER.map((code) => {
      const sh = C.SHIFTS[code];
      return '<span class="count-chip" style="--c:' + sh.color + '"><b>' + cnt[code] + '</b>' + sh.label + '</span>';
    }).join('') + '</div>';

    const pat = me.pattern;
    let patternHtml;
    if (pat) {
      patternHtml = '<section class="card pattern-card">' +
        '<div class="pattern-top"><div class="pattern-ico">' + svg('repeat') + '</div><div>' +
          '<div class="pattern-title">Ciclo automatico attivo</div>' +
          '<div class="pattern-desc">' + esc(C.cycleLabel(pat)) + '</div>' +
          '<div class="pattern-dates">Ciclo di ' + C.cycleLengthDays(pat) + ' giorni · dal ' + C.formatDateShort(pat.startDate) + ' al ' + C.formatDateShort(pat.endDate) + '</div>' +
        '</div></div>' +
        '<div class="pattern-actions"><button class="btn btn-primary btn-sm" type="button" data-action="open-pattern">' + svg('repeat') + 'Modifica ciclo</button></div>' +
        '<p class="pattern-note">Tocca un giorno per cambiare il turno a mano: la modifica resta valida fino alla prossima rigenerazione del ciclo.</p>' +
      '</section>';
    } else {
      patternHtml = '<section class="card cta-card">' +
        '<div class="pattern-top"><div class="pattern-ico">' + svg('repeat') + '</div><div>' +
          '<div class="pattern-title">Turni a ciclo? Compilali in un tocco</div>' +
          '<div class="pattern-desc">Es. 2 mattine, 2 pomeriggi, 2 notti, 3 riposi (o anche il turno giornaliero): l\'app riempie il calendario fino alla data che scegli.</div>' +
        '</div></div>' +
        '<div class="pattern-actions"><button class="btn btn-primary btn-sm" type="button" data-action="open-pattern">' + svg('repeat') + 'Imposta ciclo automatico</button></div>' +
      '</section>';
    }

    return monthNavHtml('turni', y, m) +
      '<section class="card">' + calHeadHtml() + '<div class="cal-grid">' + calHtml + '</div>' + countsHtml + '</section>' +
      patternHtml;
  }

  function renderGruppo() {
    const y = rt.gruppo.y, m = rt.gruppo.m;
    const today = C.todayISO();
    let filter = rt.gruppoFilter;
    let fp = filter !== 'all' ? getPerson(filter) : null;
    if (filter !== 'all' && !fp) { filter = 'all'; rt.gruppoFilter = 'all'; }

    const cells = C.monthCells(y, m);
    const firstISO = y + '-' + C.pad2(m + 1) + '-01';
    const lastISO = y + '-' + C.pad2(m + 1) + '-' + C.pad2(new Date(y, m + 1, 0).getDate());
    const total = state.people.length;

    const chips = '<div class="person-chips">' +
      '<button class="pchip all' + (filter === 'all' ? ' active' : '') + '" type="button" data-action="gruppo-filter" data-id="all">Tutti</button>' +
      state.people.map((p) => '<button class="pchip' + (filter === p.id ? ' active' : '') + '" type="button" data-action="gruppo-filter" data-id="' + p.id + '">' +
        avatarHtml(p, 24) + '<span>' + esc(firstName(p.name)) + '</span></button>').join('') +
    '</div>';

    let calHtml;
    if (filter === 'all') {
      calHtml = cells.map((c) => {
        const sum = C.daySummary(state.people, c.iso);
        const fc = sum.freeCount;
        let cls = 'day g-day' + (c.inMonth ? '' : ' out') + (c.iso === today ? ' today' : '');
        if (fc === total) cls += ' free-all';
        else if (fc >= 4) cls += ' free-many';
        else if (fc >= 1) cls += ' free-some';
        return '<button class="' + cls + '" type="button" data-action="day-detail" data-date="' + c.iso + '" aria-label="' + esc(C.formatDateLong(c.iso) + ' — ' + fc + ' liberi su ' + total) + '">' +
          '<span class="day-num">' + c.day + '</span>' +
          (fc > 0 ? '<span class="free-count">' + fc + '<small>/' + total + '</small></span>' : '<span class="free-count zero">–</span>') +
        '</button>';
      }).join('');
    } else {
      calHtml = cells.map((c) => {
        const s = C.personShift(fp, c.iso);
        const cls = 'day' + (c.inMonth ? '' : ' out') + (c.iso === today ? ' today' : '') + (s ? ' has-person' : '');
        return '<button class="' + cls + '" type="button" data-action="day-detail" data-date="' + c.iso + '" aria-label="' + esc(C.formatDateLong(c.iso) + ' — ' + fp.name + ': ' + (s ? C.SHIFTS[s].label : 'nessun turno')) + '">' +
          '<span class="day-num">' + c.day + '</span>' +
          (s ? '<span class="shift-pill s-' + s + '">' + s + '</span>' : '<span class="day-empty"></span>') +
        '</button>';
      }).join('');
    }

    const allFreeMonth = C.freeDays(state.people, firstISO, lastISO, total).length;
    const fourPlusMonth = C.freeDays(state.people, firstISO, lastISO, 4).length;
    const stats = '<div class="month-stats">' +
      '<span><b>' + allFreeMonth + '</b> ' + (allFreeMonth === 1 ? 'giorno' : 'giorni') + ' con tutti liberi</span>' +
      '<span><b>' + fourPlusMonth + '</b> con almeno 4 liberi</span>' +
    '</div>';
    const legend = filter === 'all'
      ? 'I numeri indicano quanti amici sono liberi (Riposo) quel giorno. Tocca un giorno per vedere chi lavora e chi riposa.'
      : 'Turni di ' + esc(fp.name) + (fp.id === state.me ? ' (tu)' : '') + '. Tocca un giorno per il dettaglio di tutti.';

    return chips +
      monthNavHtml('gruppo', y, m) +
      '<section class="card">' + calHeadHtml() + '<div class="cal-grid">' + calHtml + '</div>' + stats +
      '<p class="month-legend">' + legend + '</p></section>';
  }

  function renderLiberi() {
    const today = C.todayISO();
    const total = state.people.length;
    const maxDate = C.maxDataDate(state.people);
    const rangeEnd = maxDate && maxDate >= today ? maxDate : null;
    const minFree = rt.liberiFilter;
    const list = rangeEnd ? C.freeDays(state.people, today, rangeEnd, minFree) : [];
    const nextAll = rangeEnd ? C.nextFreeTogether(state.people, today, rangeEnd) : null;

    let hero;
    if (nextAll) {
      hero = '<section class="hero-free">' +
        '<div class="hero-label">' + svg('sparkles') + 'Prossimo giorno tutti liberi</div>' +
        '<div class="hero-date">' + esc(C.formatDateLong(nextAll.date)) + '</div>' +
        '<div class="hero-sub">' + esc(C.relativeDayLabel(nextAll.date, today)) + ' · ' + esc(C.formatDateShort(nextAll.date)) + '</div>' +
      '</section>';
    } else {
      hero = '<section class="hero-none">' +
        '<div class="hero-label" style="color:#c4b5fd">' + svg('sparkles') + 'Prossimo giorno tutti liberi</div>' +
        '<div class="pattern-title" style="margin-top:8px">' + (rangeEnd ? 'Nessun giorno con tutti e ' + total + ' liberi in programma' : 'Ancora nessun turno inserito') + '</div>' +
        '<p class="hint" style="margin-top:6px">' + (rangeEnd
          ? 'Controlla che ognuno abbia inserito i turni e il proprio ciclo automatico.'
          : 'Chiedi agli amici di compilare i loro turni: qui vedrai i giorni liberi in comune.') + '</p>' +
      '</section>';
    }

    const covEnd = C.addDays(today, 30);
    const missingNames = [];
    const covHtml = '<section class="card">' +
      '<div class="card-head" style="margin-bottom:6px"><h2>Turni inseriti</h2><span class="hint">prossimi 30 giorni</span></div>' +
      '<div class="cov-list">' + state.people.map((p) => {
        const ok = C.hasShiftsInRange(p, today, covEnd);
        if (!ok) missingNames.push(p.name);
        return '<span class="cov-chip' + (ok ? '' : ' missing') + '">' + avatarHtml(p, 22) + esc(firstName(p.name)) + '</span>';
      }).join('') + '</div>' +
      '<p class="hint" style="margin-top:9px">' + (missingNames.length ? 'Turni mancanti: ' + esc(missingNames.join(', ')) : 'Tutti hanno inserito i turni!') + '</p>' +
    '</section>';

    const filters = '<div class="segmented">' + [[6, 'Tutti e 6'], [5, 'Almeno 5'], [4, 'Almeno 4']].map((f) =>
      '<button class="seg-btn' + (minFree === f[0] ? ' active' : '') + '" type="button" data-action="liberi-filter" data-min="' + f[0] + '">' + f[1] + '</button>'
    ).join('') + '</div>';

    let listHtml;
    if (!rangeEnd) {
      listHtml = '<div class="empty"><strong>Nessun turno in calendario</strong>Quando gli amici inseriranno i turni, qui troverai i giorni liberi in comune.</div>';
    } else if (!list.length) {
      listHtml = '<div class="empty"><strong>Nessun giorno trovato</strong>Nessun giorno con almeno ' + minFree + ' liberi da oggi al ' + esc(C.formatDateShort(rangeEnd)) + '. Prova con un filtro più basso.</div>';
    } else {
      let rows = '';
      let lastYm = '';
      const shown = Math.min(list.length, 80);
      for (let i = 0; i < shown; i++) {
        const s = list[i];
        const ym = s.date.slice(0, 7);
        if (ym !== lastYm) {
          lastYm = ym;
          rows += '<div class="month-sep">' + esc(C.formatMonthYear(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1)) + '</div>';
        }
        const freePersons = s.free.map(getPerson).filter(Boolean);
        const all = s.freeCount === total;
        rows += '<button class="free-row" type="button" data-action="day-detail" data-date="' + s.date + '">' +
          '<span class="free-date"><span class="fd-day">' + Number(s.date.slice(8, 10)) + '</span><span class="fd-mon">' + esc(C.weekdayShort(s.date)) + ' ' + esc(C.MONTHS[Number(s.date.slice(5, 7)) - 1].slice(0, 3)) + '</span></span>' +
          '<span class="free-people">' +
            '<span class="avatar-stack">' + freePersons.map((p) => avatarHtml(p, 25)).join('') + '</span>' +
            '<span class="free-meta' + (all ? ' all' : '') + '" style="display:block">' + (all ? 'Tutti liberi 🎉' : s.freeCount + ' di ' + total + ' liberi') + '</span>' +
          '</span>' + svg('chevR', 'chev') +
        '</button>';
      }
      if (list.length > shown) rows += '<p class="hint center" style="padding:8px 0">…e altri ' + (list.length - shown) + ' giorni. Scegli un filtro più selettivo per vederli prima.</p>';
      listHtml = '<div class="free-list">' + rows + '</div>';
    }

    const countLine = rangeEnd
      ? '<p class="hint" style="margin:0 4px -4px">' + list.length + ' ' + (list.length === 1 ? 'giorno trovato' : 'giorni trovati') + ' da oggi al ' + esc(C.formatDateShort(rangeEnd)) + '.</p>'
      : '';

    return hero + covHtml + filters + countLine + listHtml;
  }

  function renderProfilo() {
    const me = getMe();
    if (!me) return '';

    const custom = normalizeUrl(state.settings.syncUrl);
    const active = syncActive();
    const statusCls = !active ? '' : rt.syncing ? 'busy' : rt.syncError ? 'err' : 'ok';
    const statusTxt = !active ? 'Solo su questo telefono' : rt.syncing ? 'Sincronizzo…' : rt.syncError ? 'Non raggiungibile' : 'Collegato';
    const lastSync = state.settings.lastSyncAt ? 'Ultimo aggiornamento: ' + fmtDateTime(state.settings.lastSyncAt) : '';

    const profileHtml = '<section class="card">' +
      '<div class="card-head"><h2>Il tuo profilo</h2></div>' +
      '<div class="profile-row">' + avatarHtml(me, 56) +
        '<div><strong>' + esc(me.name) + '</strong><p>I turni che modifichi sono i tuoi.</p></div></div>' +
      '<label class="field-label" for="nameInput">Il tuo nome</label>' +
      '<div class="inline-form"><input id="nameInput" class="input" maxlength="40" value="' + esc(me.name) + '" placeholder="Nome" autocapitalize="words" autocomplete="off">' +
        '<button class="btn btn-primary btn-sm" type="button" data-action="save-name">Salva</button></div>' +
      '<p class="hint" style="margin-bottom:10px">Con questo nome ti vedono gli amici nel confronto dei turni.</p>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-action="change-profile">Cambia profilo</button>' +
    '</section>';

    let syncHtml = '<section class="card">' +
      '<div class="card-head"><h2>Sincronizzazione gruppo</h2><span class="status-pill ' + statusCls + '"><span class="dot"></span>' + statusTxt + '</span></div>' +
      '<div class="sync-status">' + (lastSync ? '<span>' + esc(lastSync) + '</span>' : '') +
        (rt.syncError && active ? '<span>Errore: ' + esc(rt.syncError) + '</span>' : '') + '</div>';

    if (custom) {
      syncHtml += '<label class="toggle-row"><span>Sincronizza con il gruppo</span><span class="switch"><input type="checkbox" id="syncToggle"' + (state.settings.syncOn ? ' checked' : '') + '><i></i></span></label>' +
        '<p class="hint" style="margin-bottom:10px">Server: <b style="color:#e2e8f0">' + esc(custom) + '</b></p>' +
        '<div class="btn-row">' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="sync-now">' + svg('refresh') + 'Sincronizza ora</button>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="sync-disconnect">Scollega</button>' +
        '</div>';
    } else if (rt.sameOriginApi) {
      syncHtml += '<label class="toggle-row"><span>Sincronizza con il gruppo</span><span class="switch"><input type="checkbox" id="syncToggle"' + (state.settings.syncOn ? ' checked' : '') + '><i></i></span></label>' +
        '<p class="hint">Stai usando l\'app dal server del gruppo: ogni modifica viene inviata agli amici e i loro turni arrivano qui automaticamente.</p>' +
        '<div class="btn-row" style="margin-top:10px"><button class="btn btn-ghost btn-sm" type="button" data-action="sync-now">' + svg('refresh') + 'Sincronizza ora</button></div>' +
        '<div class="invite-box" id="inviteBox"><h3>Invita gli amici</h3><p>Devono aprire questo indirizzo dal telefono, sulla stessa Wi-Fi del PC:</p>' +
        '<div id="inviteList"><p class="hint">Cerco gli indirizzi…</p></div></div>';
    } else {
      syncHtml += '<p class="hint" style="margin-bottom:10px">Per vedere i turni di tutti, collegate l\'app a un server del gruppo. Il modo più semplice: un amico avvia <b style="color:#e2e8f0">avvia-server.bat</b> sul PC e voi aprite dal telefono l\'indirizzo che compare nella finestra (es. <b style="color:#e2e8f0">http://192.168.1.10:8787</b>): l\'app si collega da sola.</p>' +
        '<label class="field-label" for="syncUrlInput">Oppure inserisci qui l\'indirizzo del server</label>' +
        '<div class="inline-form"><input class="input" id="syncUrlInput" type="url" inputmode="url" placeholder="http://192.168.1.10:8787" value="' + esc(state.settings.syncUrl) + '" autocapitalize="off" autocomplete="off" spellcheck="false">' +
          '<button class="btn btn-primary btn-sm" type="button" data-action="sync-connect">Collega</button></div>' +
        '<p class="hint">Senza server i dati restano solo su questo telefono (puoi comunque esportare e importare un backup).</p>';
    }
    syncHtml += '</section>';

    let standalone = false;
    try { standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true; } catch (e) { /* ignora */ }
    const installHtml = '<section class="card">' +
      '<div class="card-head"><h2>Installa sul telefono</h2>' + svg('smartphone', 'chev') + '</div>' +
      (standalone
        ? '<p class="hint">Stai già usando Massoni come app installata. Perfetto!</p>'
        : (rt.installPrompt
          ? '<button class="btn btn-primary btn-block" type="button" data-action="install">' + svg('download') + 'Installa Massoni sul telefono</button><p class="hint" style="margin-top:9px">Aggiunge l\'icona di Massoni alla schermata Home e la apre a schermo intero.</p>'
          : '<ul class="install-steps">' +
              '<li><b>iPhone:</b> apri l\'app in <b>Safari</b>, tocca <b>Condividi</b> e poi <b>Aggiungi a Home</b>.</li>' +
              '<li><b>Android:</b> apri l\'app in <b>Chrome</b>, tocca il menu <b>⋮</b> e scegli <b>Installa app</b> (o <b>Aggiungi a schermata Home</b>).</li>' +
            '</ul>')) +
    '</section>';

    const backupHtml = '<section class="card">' +
      '<div class="card-head"><h2>Backup</h2></div>' +
      '<p class="hint" style="margin-bottom:10px">Salva una copia dei turni di questo telefono o ripristinala su un altro dispositivo.</p>' +
      '<div class="btn-row">' +
        '<button class="btn btn-ghost btn-sm" type="button" data-action="export">' + svg('download') + 'Esporta backup</button>' +
        '<button class="btn btn-ghost btn-sm" type="button" data-action="import">' + svg('upload') + 'Importa backup</button>' +
      '</div>' +
    '</section>';

    const about = '<p class="about">Massoni v' + APP_VERSION + ' · I tuoi turni restano sul tuo telefono.<br>Se collegato, il server del gruppo conserva solo nomi e turni delle 6 persone.</p>';

    return profileHtml + syncHtml + installHtml + backupHtml + about;
  }

  /* ================= Rendering principale ================= */

  function render() {
    const me = getMe();
    let html = '';
    if (me) {
      if (rt.tab === 'turni') html = renderTurni();
      else if (rt.tab === 'gruppo') html = renderGruppo();
      else if (rt.tab === 'liberi') html = renderLiberi();
      else if (rt.tab === 'profilo') html = renderProfilo();
      else html = renderTurni();
    }
    viewEl.innerHTML = html;
    $$('#tabbar .tab').forEach((b) => {
      const active = b.getAttribute('data-tab') === rt.tab;
      b.classList.toggle('active', active);
      if (active) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    updateChrome();
    if (rt.tab === 'profilo' && rt.sameOriginApi && me) fillInviteInfo();
  }

  function renderAll() {
    render();
    if (!state.me) {
      const ae = document.activeElement;
      if (ae && ae.id === 'obNameInput') { /* non interrompere chi sta scrivendo */ }
      else renderOnboarding(false);
    } else {
      hideOnboarding();
    }
  }

  /* ================= Onboarding ================= */

  function renderOnboarding(focusInput) {
    const el = $('#onboarding');
    el.hidden = false;
    const step = rt.onboard.step;

    if (step === 'pick') {
      el.innerHTML = '<div class="ob-wrap">' +
        '<div class="ob-logo" aria-hidden="true">M</div>' +
        '<h1>Massoni</h1>' +
        '<p class="ob-tag">I turni del gruppo, finalmente chiari.</p>' +
        '<h2 class="ob-q">Chi sei?</h2>' +
        '<p class="ob-hint">Scegli il tuo posto tra i 6 amici. Ogni persona ha il suo colore.</p>' +
        '<div class="ob-grid">' + state.people.map((p) => {
          const taken = (p.updatedAt || 0) > 0;
          return '<button class="ob-person' + (taken ? ' taken' : '') + '" type="button" data-action="ob-pick" data-id="' + p.id + '" style="--c:' + esc(p.color) + '">' +
            avatarHtml(p, 52) + '<strong>' + esc(p.name) + '</strong>' +
            '<span class="ob-status">' + (taken ? 'Profilo attivo' : 'Profilo libero') + '</span></button>';
        }).join('') + '</div>' +
        '<p class="ob-foot">' + (syncActive()
          ? 'Collegato al server del gruppo: i turni sono condivisi con gli amici. Scegli un profilo libero se sei nuovo.'
          : 'Modalità locale: i turni restano su questo telefono. Per condividerli con gli amici collegati al server del gruppo (Profilo → Sincronizzazione).') + '</p>' +
      '</div>';
      return;
    }

    const p = getPerson(rt.onboard.id) || state.people[0];
    const taken = (p.updatedAt || 0) > 0;
    const current = taken ? p.name : '';
    el.innerHTML = '<div class="ob-wrap">' +
      '<button class="ob-back" type="button" data-action="ob-back">‹ Indietro</button>' +
      avatarHtml(p, 72) +
      '<h1 class="ob-name-title">Ciao!</h1>' +
      '<p class="ob-tag">Come ti chiami? Gli amici vedranno questo nome.</p>' +
      '<form class="ob-form" id="obNameForm" autocomplete="off">' +
        '<input id="obNameInput" class="input input-lg" maxlength="40" placeholder="Il tuo nome" value="' + esc(current) + '" autocapitalize="words" enterkeyhint="done">' +
        '<button class="btn btn-primary btn-lg" type="submit">Entra nel gruppo</button>' +
      '</form>' +
      '<p class="ob-foot">' + (taken
        ? 'Questo profilo è già attivo (' + esc(p.name) + '). Se non sei tu, torna indietro e scegli un profilo libero.'
        : 'Profilo libero: lo stai occupando tu.') + '</p>' +
    '</div>';
    if (focusInput) setTimeout(() => { const i = $('#obNameInput'); if (i) i.focus(); }, 80);
  }

  function hideOnboarding() {
    const el = $('#onboarding');
    if (!el.hidden) { el.hidden = true; el.innerHTML = ''; }
  }

  /* ==== PARTE 3 ==== */

  /* ================= Sheet (pannelli dal basso) ================= */

  function openSheet(html) {
    $('#sheetRoot').innerHTML = '<div class="sheet-overlay" data-action="sheet-overlay"><div class="sheet" role="dialog" aria-modal="true">' + html + '</div></div>';
  }

  function closeSheet() {
    $('#sheetRoot').innerHTML = '';
    rt.patternDraft = null;
  }

  /* --- Dettaglio giorno (gruppo) --- */
  function openDayDetail(iso) {
    const sum = C.daySummary(state.people, iso);
    const total = state.people.length;
    const all = sum.freeCount === total;
    const rows = state.people.map((p) => {
      const s = sum.shifts[p.id];
      const badge = s
        ? '<span class="shift-badge" style="--c:' + C.SHIFTS[s].color + ';--soft:' + C.SHIFTS[s].soft + '">' + svg(SHIFT_ICON[s], 'mini') + C.SHIFTS[s].label + '</span>'
        : '<span class="shift-badge none">Non inserito</span>';
      return '<div class="detail-row' + (p.id === state.me ? ' me' : '') + '">' + avatarHtml(p, 38) +
        '<div class="detail-name">' + esc(p.name) + (p.id === state.me ? ' <span class="you">(tu)</span>' : '') + '</div>' + badge + '</div>';
    }).join('');

    const sub = all ? 'Tutti liberi 🎉' : sum.freeCount + ' liberi su ' + total + ' · ' + sum.working.length + ' al lavoro' + (sum.missing.length ? ' · ' + sum.missing.length + ' senza turno' : '');
    const html = '<div class="sheet-handle"></div>' +
      '<div class="sheet-head"><div><h3>' + esc(C.formatDateLong(iso)) + '</h3><p>' + sub + '</p></div>' +
      '<button class="icon-btn" type="button" data-action="sheet-close" aria-label="Chiudi">' + svg('x') + '</button></div>' +
      (all ? '<div class="allfree-banner">' + svg('sparkles') + 'Giorno libero per tutti: organizzate qualcosa!</div>' : '') +
      '<div class="detail-list">' + rows + '</div>' +
      (state.me ? '<button class="btn btn-primary btn-block" type="button" data-action="quick-edit" data-date="' + iso + '">' + svg('calendar') + 'Modifica il mio turno</button>' : '');
    openSheet(html);
  }

  /* --- Modifica turno del giorno (i miei turni) --- */
  function openDayEdit(iso) {
    const me = getMe();
    if (!me) return;
    const cur = C.personShift(me, iso);
    const html = '<div class="sheet-handle"></div>' +
      '<div class="sheet-head"><div><h3>' + esc(C.formatDateLong(iso)) + '</h3><p>Turno di ' + esc(me.name) + (cur ? ' · ora: ' + C.SHIFTS[cur].label : ' · nessun turno') + '</p></div>' +
      '<button class="icon-btn" type="button" data-action="sheet-close" aria-label="Chiudi">' + svg('x') + '</button></div>' +
      '<div class="shift-grid">' + C.SHIFT_ORDER.map((code) => {
        const s = C.SHIFTS[code];
        return '<button class="shift-opt' + (cur === code ? ' active' : '') + '" type="button" data-action="set-shift" data-date="' + iso + '" data-code="' + code + '" style="--c:' + s.color + ';--soft:' + s.soft + '">' +
          svg(SHIFT_ICON[code], 'shift-ico') + '<span class="shift-opt-name">' + s.label + '</span><span class="shift-opt-code">' + code + '</span></button>';
      }).join('') + '</div>' +
      (cur ? '<button class="btn btn-ghost btn-block" type="button" data-action="clear-shift" data-date="' + iso + '">' + svg('trash') + 'Rimuovi turno</button>' : '') +
      '<p class="hint center" style="margin-top:10px">Tocca un turno per assegnarlo a ' + esc(firstName(me.name)) + '.</p>';
    openSheet(html);
  }

  function setShiftForMe(iso, code) {
    const me = getMe();
    if (!me) return;
    if (code && C.SHIFTS[code]) me.shifts[iso] = code;
    else delete me.shifts[iso];
    touchPerson(me);
    closeSheet();
    renderAll();
    const when = C.formatDateShort(iso).slice(0, 5);
    toast(code ? C.SHIFTS[code].label + ' · ' + when : 'Turno rimosso · ' + when);
  }

  /* --- Editor ciclo automatico --- */
  function patternEditorHtml(d) {
    const today = C.todayISO();
    const endNext = C.defaultEndDate(today);
    const endYear = today.slice(0, 4) + '-12-31';
    const me = getMe();
    return '<div class="sheet-handle"></div>' +
      '<div class="sheet-head"><div><h3>Ciclo automatico</h3><p>Scegli la sequenza di turni che si ripete e il periodo.</p></div>' +
      '<button class="icon-btn" type="button" data-action="sheet-close" aria-label="Chiudi">' + svg('x') + '</button></div>' +
      '<div class="preset-row">' + PRESETS.map((p, i) => '<button class="preset-btn" type="button" data-action="pat-preset" data-preset="' + i + '">' + p.label + '</button>').join('') + '</div>' +
      '<div class="pat-rows">' + C.SHIFT_ORDER.map((code) => {
        const s = C.SHIFTS[code];
        return '<div class="pat-row">' +
          '<span class="pat-dot" style="--c:' + s.color + ';--soft:' + s.soft + '">' + code + '</span>' +
          '<span class="pat-name">' + s.label + '</span>' +
          '<button class="step-btn" type="button" data-action="pat-dec" data-code="' + code + '" aria-label="Diminuisci ' + s.label + '">−</button>' +
          '<span class="pat-count" id="patCount' + code + '">' + (d.counts[code] || 0) + '</span>' +
          '<button class="step-btn" type="button" data-action="pat-inc" data-code="' + code + '" aria-label="Aumenta ' + s.label + '">+</button>' +
        '</div>';
      }).join('') + '</div>' +
      '<div class="pat-summary" id="patSummary"></div>' +
      '<div class="date-grid">' +
        '<label class="date-field">Dal<input class="input" type="date" id="patStart" value="' + esc(d.startDate) + '" min="2020-01-01" max="2100-12-31"></label>' +
        '<label class="date-field">Fino al<input class="input" type="date" id="patEnd" value="' + esc(d.endDate) + '" min="2020-01-01" max="2100-12-31"></label>' +
      '</div>' +
      '<div class="quick-row">' +
        '<button class="chip-btn" type="button" data-action="pat-end" data-end="' + endNext + '">Fine anno prossimo (' + C.formatDateShort(endNext) + ')</button>' +
        '<button class="chip-btn" type="button" data-action="pat-end" data-end="' + C.addYearsISO(today, 1) + '">Tra 1 anno</button>' +
        (endYear !== endNext && endYear >= d.startDate ? '<button class="chip-btn" type="button" data-action="pat-end" data-end="' + endYear + '">Fine di quest\'anno</button>' : '') +
      '</div>' +
      '<div class="pat-preview-wrap"><div class="pat-preview-label">Anteprima delle prime due settimane</div><div class="pat-preview" id="patPreview"></div></div>' +
      '<p class="hint error" id="patError" hidden style="margin-bottom:10px"></p>' +
      '<div class="pat-actions">' +
        '<button class="btn btn-primary btn-lg btn-block" type="button" id="patGenerate" data-action="pat-generate">' + svg('repeat') + '<span id="patGenerateLabel">Genera turni</span></button>' +
        '<p class="hint center">Generando il ciclo i turni già presenti nel periodo vengono sostituiti. Dopo potrai sempre correggere i singoli giorni a mano.</p>' +
        (me && me.pattern ? '<button class="btn btn-danger btn-sm btn-block" type="button" data-action="pat-remove">' + svg('trash') + 'Rimuovi ciclo (i turni restano)</button>' : '') +
      '</div>';
  }

  function openPatternEditor() {
    const me = getMe();
    if (!me) return;
    const today = C.todayISO();
    const ex = me.pattern;
    rt.patternDraft = ex
      ? { counts: { M: ex.counts.M || 0, P: ex.counts.P || 0, N: ex.counts.N || 0, G: ex.counts.G || 0, R: ex.counts.R || 0 }, startDate: ex.startDate, endDate: ex.endDate }
      : { counts: { M: 2, P: 2, N: 2, G: 0, R: 3 }, startDate: today, endDate: C.defaultEndDate(today) };
    openSheet(patternEditorHtml(rt.patternDraft));
    updatePatternUi();
  }

  function updatePatternUi() {
    const d = rt.patternDraft;
    if (!d) return;
    const seq = C.buildCycle(d.counts);
    const len = seq.length;

    C.SHIFT_ORDER.forEach((code) => {
      const el = document.getElementById('patCount' + code);
      if (el) el.textContent = d.counts[code] || 0;
    });
    $$('#sheetRoot .preset-btn').forEach((btn) => {
      const p = PRESETS[Number(btn.getAttribute('data-preset'))];
      const active = !!p && C.SHIFT_ORDER.every((c) => (p.counts[c] || 0) === (d.counts[c] || 0));
      btn.classList.toggle('active', active);
    });

    const summary = document.getElementById('patSummary');
    if (summary) summary.textContent = len
      ? 'Ciclo di ' + len + (len === 1 ? ' giorno' : ' giorni') + ': ' + C.cycleLabel(d.counts)
      : 'Aggiungi almeno un turno al ciclo.';

    let err = '';
    if (!len) err = 'Il ciclo deve contenere almeno un turno.';
    else err = C.validateDates(d.startDate, d.endDate) || '';
    const errEl = document.getElementById('patError');
    if (errEl) { errEl.hidden = !err; errEl.textContent = err; }

    const btn = document.getElementById('patGenerate');
    if (btn) btn.disabled = !!err;

    const lbl = document.getElementById('patGenerateLabel');
    if (lbl) {
      const me = getMe();
      const n = !err ? C.daysBetween(d.startDate, d.endDate) + 1 : 0;
      lbl.textContent = (me && me.pattern ? 'Rigenera turni' : 'Genera turni') + (n ? ' (' + n + ' giorni)' : '');
    }

    const pv = document.getElementById('patPreview');
    if (!pv) return;
    if (err) {
      pv.innerHTML = '<div class="hint" style="grid-column:1/-1">Sistema i dati qui sopra per vedere l\'anteprima.</div>';
      return;
    }
    const total = C.daysBetween(d.startDate, d.endDate) + 1;
    const nShow = Math.min(total, 14);
    let html = '';
    for (let i = 0; i < nShow; i++) {
      const iso = C.addDays(d.startDate, i);
      const code = seq[i % len];
      html += '<span class="pv-chip"><small>' + esc(C.weekdayShort(iso)) + ' ' + Number(iso.slice(8, 10)) + '</small><b class="s-' + code + '">' + code + '</b></span>';
    }
    pv.innerHTML = html;
  }

  function applyPattern() {
    const me = getMe();
    const d = rt.patternDraft;
    if (!me || !d) return;
    const seq = C.buildCycle(d.counts);
    if (!seq.length) { toast('Aggiungi almeno un turno al ciclo'); return; }
    const err = C.validateDates(d.startDate, d.endDate);
    if (err) { toast(err); return; }

    const existingInRange = Object.keys(me.shifts).filter((k) => k >= d.startDate && k <= d.endDate && C.SHIFTS[me.shifts[k]]).length;
    const doIt = () => {
      const pattern = { sequence: seq, startDate: d.startDate, endDate: d.endDate, generatedAt: Date.now() };
      me.shifts = C.generatePatternShifts(pattern, me.shifts);
      me.pattern = C.normalizePattern(pattern);
      touchPerson(me);
      closeSheet();
      const today = C.todayISO();
      if (today >= d.startDate && today <= d.endDate) {
        rt.turni = { y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 };
      } else {
        rt.turni = { y: Number(d.startDate.slice(0, 4)), m: Number(d.startDate.slice(5, 7)) - 1 };
      }
      rt.tab = 'turni';
      renderAll();
      const total = C.daysBetween(d.startDate, d.endDate) + 1;
      toast('Ciclo generato: ' + total + ' giorni compilati');
    };
    if (existingInRange > 0) {
      if (!window.confirm('Nel periodo scelto ci sono già ' + existingInRange + ' giorni compilati: verranno sovrascritti dal ciclo. Continuare?')) return;
    }
    doIt();
  }

  function removePattern() {
    const me = getMe();
    if (!me || !me.pattern) return;
    if (!window.confirm('Rimuovere il ciclo automatico? I turni già generati restano nel calendario.')) return;
    me.pattern = null;
    touchPerson(me);
    closeSheet();
    renderAll();
    toast('Ciclo rimosso: i turni restano nel calendario');
  }

  /* ================= Azioni profilo / sync / backup ================= */

  function saveName() {
    const me = getMe();
    const inp = $('#nameInput');
    if (!me || !inp) return;
    const name = cleanName(inp.value);
    if (!name) { toast('Il nome non può essere vuoto'); inp.focus(); return; }
    if (name === me.name) { toast('Il nome è già questo'); return; }
    me.name = name;
    touchPerson(me);
    render();
    toast('Nome salvato');
  }

  function changeProfile() {
    if (!window.confirm('Cambiare profilo? I turni restano salvati.')) return;
    state.me = null;
    saveState();
    rt.onboard = { step: 'pick', id: null };
    renderAll();
    window.scrollTo(0, 0);
  }

  async function connectSync() {
    const inp = $('#syncUrlInput');
    if (!inp) return;
    let url = normalizeUrl(inp.value);
    if (!url) { toast('Inserisci l\'indirizzo del server'); inp.focus(); return; }
    if (!/^https?:\/\//i.test(url)) url = 'http://' + url;
    if (location.protocol === 'https:' && /^http:\/\//i.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(url)) {
      toast('Pagina HTTPS: il server deve essere HTTPS. Apri direttamente ' + url + ' dal telefono.');
      return;
    }
    toast('Controllo il server…');
    try {
      const j = await fetchJson(url + '/api/health', {}, 5000);
      if (!j || j.app !== 'massoni') throw new Error('non è Massoni');
    } catch (e) {
      toast('Server non raggiungibile: controlla l\'indirizzo e che siate sulla stessa Wi-Fi');
      return;
    }
    state.settings.syncUrl = url;
    state.settings.syncOn = true;
    saveState();
    render();
    await syncNow();
    if (rt.syncError) toast('Collegato, ma la sincronizzazione non è riuscita');
    else { render(); toast('Collegato al gruppo!'); }
  }

  function disconnectSync() {
    state.settings.syncUrl = '';
    state.settings.syncOn = true;
    rt.syncError = null;
    saveState();
    updateChrome();
    render();
    toast('Server scollegato: i dati restano su questo telefono');
  }

  function onSyncToggle(checked) {
    state.settings.syncOn = !!checked;
    saveState();
    updateChrome();
    if (state.settings.syncOn) { render(); syncNow(); }
    else { rt.syncError = null; render(); toast('Sincronizzazione disattivata su questo telefono'); }
  }

  let inviteFilling = false;
  async function fillInviteInfo() {
    if (!rt.sameOriginApi || inviteFilling) return;
    if (!document.getElementById('inviteList')) return;
    inviteFilling = true;
    try {
      const j = await fetchJson('./api/info', {}, 3000);
      const el = document.getElementById('inviteList');
      if (!el) return;
      const urls = (j && j.urls) || [];
      el.innerHTML = urls.length
        ? urls.map((u) => '<button class="copy-row" type="button" data-action="copy-url" data-url="' + esc(u) + '"><span>' + esc(u) + '</span>' + svg('copy') + '</button>').join('')
        : '<p class="hint">Nessun indirizzo di rete trovato: collega il PC alla Wi-Fi.</p>';
    } catch (e) {
      const el2 = document.getElementById('inviteList');
      if (el2) el2.innerHTML = '<p class="hint">Indirizzo non disponibile qui: usa quello mostrato nella finestra del server.</p>';
    } finally {
      inviteFilling = false;
    }
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast('Indirizzo copiato: ' + text);
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); toast('Indirizzo copiato: ' + text); }
      catch (err) { toast(text); }
      ta.remove();
    }
  }

  function exportBackup() {
    const data = {
      app: 'massoni-backup', version: 1, exportedAt: new Date().toISOString(),
      me: state.me, people: state.people,
      settings: { syncUrl: state.settings.syncUrl }
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'massoni-backup-' + C.todayISO() + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('Backup esportato');
  }

  function importBackupFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      let raw;
      try { raw = JSON.parse(String(reader.result)); } catch (e) { toast('File non valido: non è un backup di Massoni'); return; }
      const arr = raw && Array.isArray(raw.people) ? raw.people : (raw && raw.people && typeof raw.people === 'object' ? Object.values(raw.people) : null);
      if (!arr) { toast('File non valido: non è un backup di Massoni'); return; }
      const base = freshState();
      arr.forEach((rp) => {
        const def = rp && base.people.find((p) => p.id === rp.id);
        if (def) Object.assign(def, normalizePerson(rp, def));
      });
      const anyData = base.people.some((p) => (p.updatedAt || 0) > 0 || Object.keys(p.shifts).length > 0);
      if (!anyData) { toast('Il backup è vuoto'); return; }
      if (!window.confirm('Sostituire i dati di questo telefono con il backup? I turni attuali verranno rimpiazzati.')) return;
      state.people = base.people;
      if (PERSON_IDS.indexOf(raw.me) !== -1) state.me = raw.me;
      saveState();
      renderAll();
      scheduleSync(300);
      toast('Backup importato');
    };
    reader.onerror = () => toast('Impossibile leggere il file');
    reader.readAsText(file);
  }

  async function promptInstall() {
    if (!rt.installPrompt) return;
    rt.installPrompt.prompt();
    try { await rt.installPrompt.userChoice; } catch (e) { /* ignora */ }
    rt.installPrompt = null;
    render();
  }

  /* ================= Onboarding: azioni ================= */

  function finishOnboarding(rawName) {
    const p = getPerson(rt.onboard.id);
    if (!p) return;
    const name = cleanName(rawName);
    if (!name) {
      toast('Scrivi il tuo nome per entrare');
      const inp = $('#obNameInput');
      if (inp) inp.focus();
      return;
    }
    p.name = name;
    p.updatedAt = nextTs(p);
    state.me = p.id;
    saveState();
    scheduleSync(150);
    rt.onboard = { step: 'pick', id: null };
    rt.tab = 'turni';
    renderAll();
    toast('Benvenuto nel gruppo, ' + firstName(p.name) + '!');
  }

  /* ================= Eventi ================= */

  function onViewClick(e) {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const action = el.getAttribute('data-action');
    if (action === 'month-prev' || action === 'month-next') {
      const kind = el.getAttribute('data-kind');
      const cur = rt[kind];
      if (!cur) return;
      const nx = C.addMonths(cur.y, cur.m, action === 'month-prev' ? -1 : 1);
      cur.y = nx.y; cur.m = nx.m;
      render();
    } else if (action === 'month-today') {
      const kind = el.getAttribute('data-kind');
      if (!rt[kind]) return;
      const d = new Date();
      rt[kind].y = d.getFullYear(); rt[kind].m = d.getMonth();
      render();
    } else if (action === 'edit-day') {
      openDayEdit(el.getAttribute('data-date'));
    } else if (action === 'day-detail') {
      openDayDetail(el.getAttribute('data-date'));
    } else if (action === 'open-pattern') {
      openPatternEditor();
    } else if (action === 'gruppo-filter') {
      rt.gruppoFilter = el.getAttribute('data-id') || 'all';
      render();
    } else if (action === 'liberi-filter') {
      rt.liberiFilter = Number(el.getAttribute('data-min')) || 6;
      render();
    } else if (action === 'save-name') {
      saveName();
    } else if (action === 'change-profile') {
      changeProfile();
    } else if (action === 'sync-connect') {
      connectSync();
    } else if (action === 'sync-now') {
      syncNow().then(() => { toast(rt.syncError ? 'Sincronizzazione non riuscita' : 'Sincronizzato'); });
    } else if (action === 'sync-disconnect') {
      disconnectSync();
    } else if (action === 'copy-url') {
      copyText(el.getAttribute('data-url'));
    } else if (action === 'export') {
      exportBackup();
    } else if (action === 'import') {
      const fi = $('#importFile');
      if (fi) fi.click();
    } else if (action === 'install') {
      promptInstall();
    }
  }

  function onViewChange(e) {
    if (e.target && e.target.id === 'syncToggle') onSyncToggle(e.target.checked);
  }

  function onViewKeydown(e) {
    if (e.key !== 'Enter' || !e.target) return;
    if (e.target.id === 'nameInput') { e.preventDefault(); saveName(); }
    else if (e.target.id === 'syncUrlInput') { e.preventDefault(); connectSync(); }
  }

  function onSheetClick(e) {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const action = el.getAttribute('data-action');
    if (action === 'sheet-overlay') { if (e.target === el) closeSheet(); return; }
    if (action === 'sheet-close') { closeSheet(); return; }
    if (action === 'set-shift') { setShiftForMe(el.getAttribute('data-date'), el.getAttribute('data-code')); return; }
    if (action === 'clear-shift') { setShiftForMe(el.getAttribute('data-date'), null); return; }
    if (action === 'quick-edit') { const d = el.getAttribute('data-date'); closeSheet(); openDayEdit(d); return; }
    if (!rt.patternDraft) return;
    if (action === 'pat-inc' || action === 'pat-dec') {
      const code = el.getAttribute('data-code');
      if (!C.SHIFTS[code]) return;
      const delta = action === 'pat-inc' ? 1 : -1;
      rt.patternDraft.counts[code] = Math.max(0, Math.min(15, (rt.patternDraft.counts[code] || 0) + delta));
      updatePatternUi();
    } else if (action === 'pat-preset') {
      const p = PRESETS[Number(el.getAttribute('data-preset'))];
      if (!p) return;
      rt.patternDraft.counts = { M: p.counts.M || 0, P: p.counts.P || 0, N: p.counts.N || 0, G: p.counts.G || 0, R: p.counts.R || 0 };
      updatePatternUi();
    } else if (action === 'pat-end') {
      const end = el.getAttribute('data-end');
      if (!C.isValidISO(end)) return;
      rt.patternDraft.endDate = end;
      const inp = document.getElementById('patEnd');
      if (inp) inp.value = end;
      updatePatternUi();
    } else if (action === 'pat-generate') {
      applyPattern();
    } else if (action === 'pat-remove') {
      removePattern();
    }
  }

  function onSheetInput(e) {
    const t = e.target;
    if (!t || !rt.patternDraft) return;
    if (t.id === 'patStart') { rt.patternDraft.startDate = t.value; updatePatternUi(); }
    else if (t.id === 'patEnd') { rt.patternDraft.endDate = t.value; updatePatternUi(); }
  }

  function onObClick(e) {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const action = el.getAttribute('data-action');
    if (action === 'ob-pick') {
      rt.onboard.id = el.getAttribute('data-id');
      rt.onboard.step = 'name';
      renderOnboarding(true);
    } else if (action === 'ob-back') {
      rt.onboard.step = 'pick';
      rt.onboard.id = null;
      renderOnboarding(false);
    }
  }

  function onObSubmit(e) {
    if (!e.target || e.target.id !== 'obNameForm') return;
    e.preventDefault();
    const inp = $('#obNameInput');
    finishOnboarding(inp ? inp.value : '');
  }

  function bindEvents() {
    $('#tabbar').addEventListener('click', (e) => {
      const btn = e.target.closest('.tab');
      if (!btn) return;
      const tab = btn.getAttribute('data-tab');
      if (tab === rt.tab) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
      rt.tab = tab;
      render();
      window.scrollTo(0, 0);
    });
    $('#meChip').addEventListener('click', () => {
      rt.tab = 'profilo';
      render();
      window.scrollTo(0, 0);
    });
    viewEl.addEventListener('click', onViewClick);
    viewEl.addEventListener('change', onViewChange);
    viewEl.addEventListener('keydown', onViewKeydown);

    const sheetRoot = $('#sheetRoot');
    sheetRoot.addEventListener('click', onSheetClick);
    sheetRoot.addEventListener('input', onSheetInput);
    sheetRoot.addEventListener('change', onSheetInput);

    const ob = $('#onboarding');
    ob.addEventListener('click', onObClick);
    ob.addEventListener('submit', onObSubmit);

    $('#importFile').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (f) importBackupFile(f);
    });

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      rt.installPrompt = e;
      if (rt.tab === 'profilo') render();
    });
    window.addEventListener('appinstalled', () => {
      rt.installPrompt = null;
      toast('Massoni installata sul telefono');
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && syncActive() && !rt.initializing) syncNow();
    });
    window.addEventListener('online', () => { if (syncActive() && !rt.initializing) syncNow(); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && $('#sheetRoot').innerHTML) closeSheet();
    });
  }

  /* ================= Avvio ================= */

  async function init() {
    bindEvents();
    rt.initializing = true;
    if (/^https?:$/.test(location.protocol)) {
      await detectSameOriginApi();
      if (syncActive()) await syncNow();
    }
    rt.initializing = false;
    renderAll();
    startPolling();
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register('./sw.js').catch(() => { /* offline non disponibile */ });
    }
  }

  init();
})();
