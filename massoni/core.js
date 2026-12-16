/* Massoni — logica pura (date, turni, cicli, giorni liberi).
   Funziona sia nel browser (window.MassoniCore) sia in Node (require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MassoniCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SHIFTS = {
    M: { code: 'M', label: 'Mattina', color: '#fbbf24', soft: 'rgba(251,191,36,.16)' },
    P: { code: 'P', label: 'Pomeriggio', color: '#38bdf8', soft: 'rgba(56,189,248,.16)' },
    N: { code: 'N', label: 'Notte', color: '#a78bfa', soft: 'rgba(167,139,250,.18)' },
    G: { code: 'G', label: 'Giornaliero', color: '#fb7185', soft: 'rgba(251,113,133,.16)' },
    R: { code: 'R', label: 'Riposo', color: '#34d399', soft: 'rgba(52,211,153,.16)' }
  };
  var SHIFT_ORDER = ['M', 'P', 'N', 'G', 'R'];
  var WEEKDAYS_SHORT = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];
  var MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno',
    'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
  var MAX_PATTERN_DAYS = 366 * 5;

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function toISO(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function fromISO(iso) {
    var p = String(iso).split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  }

  function isValidISO(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var d = fromISO(s);
    return !isNaN(d.getTime()) && toISO(d) === s;
  }

  function utcMs(iso) {
    var p = iso.split('-').map(Number);
    return Date.UTC(p[0], p[1] - 1, p[2]);
  }

  function addDays(iso, n) {
    var d = new Date(utcMs(iso) + n * 86400000);
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  }

  /* Quanti giorni da a a b (b - a), sicuro rispetto all'ora legale. */
  function daysBetween(a, b) {
    return Math.round((utcMs(b) - utcMs(a)) / 86400000);
  }

  function todayISO() { return toISO(new Date()); }

  function monthCells(year, month) {
    var first = new Date(year, month, 1);
    var offset = (first.getDay() + 6) % 7; // lunedì = 0
    var daysInMonth = new Date(year, month + 1, 0).getDate();
    var rows = Math.ceil((offset + daysInMonth) / 7);
    var cells = [];
    for (var i = 0; i < rows * 7; i++) {
      var d = new Date(year, month, 1 - offset + i);
      cells.push({ iso: toISO(d), day: d.getDate(), inMonth: d.getMonth() === month && d.getFullYear() === year });
    }
    return cells;
  }

  function addMonths(y, m, delta) {
    var d = new Date(y, m + delta, 1);
    return { y: d.getFullYear(), m: d.getMonth() };
  }

  /* ---- Cicli / pattern ---- */

  function countsFromSequence(seq) {
    var c = { M: 0, P: 0, N: 0, G: 0, R: 0 };
    (seq || []).forEach(function (s) { if (SHIFTS[s]) c[s]++; });
    return c;
  }

  function buildCycle(counts) {
    var seq = [];
    SHIFT_ORDER.forEach(function (code) {
      var n = Math.max(0, Math.floor(Number(counts && counts[code]) || 0));
      for (var i = 0; i < n; i++) seq.push(code);
    });
    return seq;
  }

  function cycleLabel(input) {
    var counts = Array.isArray(input) ? countsFromSequence(input) : (input && input.counts ? input.counts : input);
    var parts = [];
    SHIFT_ORDER.forEach(function (code) {
      var n = Number(counts && counts[code]) || 0;
      if (n > 0) parts.push(n + ' ' + SHIFTS[code].label);
    });
    return parts.join(' · ');
  }

  function cycleLengthDays(pattern) {
    return pattern && pattern.sequence ? pattern.sequence.length : 0;
  }

  function normalizePattern(p) {
    if (!p || typeof p !== 'object') return null;
    var seq = Array.isArray(p.sequence) ? p.sequence.filter(function (x) { return !!SHIFTS[x]; }) : [];
    if (!seq.length) return null;
    if (!isValidISO(p.startDate) || !isValidISO(p.endDate) || p.endDate < p.startDate) return null;
    if (daysBetween(p.startDate, p.endDate) + 1 > MAX_PATTERN_DAYS) return null;
    return {
      sequence: seq,
      counts: countsFromSequence(seq),
      startDate: p.startDate,
      endDate: p.endDate,
      generatedAt: Number(p.generatedAt) || 0
    };
  }

  function validateDates(startDate, endDate) {
    if (!isValidISO(startDate)) return 'Data di inizio non valida.';
    if (!isValidISO(endDate)) return 'Data di fine non valida.';
    if (endDate < startDate) return 'La data di fine deve essere dopo quella di inizio.';
    if (daysBetween(startDate, endDate) + 1 > MAX_PATTERN_DAYS) return 'Il ciclo può coprire al massimo 5 anni.';
    return null;
  }

  function shiftForDate(pattern, iso) {
    var p = normalizePattern(pattern);
    if (!p || iso < p.startDate || iso > p.endDate) return null;
    var idx = daysBetween(p.startDate, iso);
    return p.sequence[idx % p.sequence.length];
  }

  /* Applica il ciclo da startDate a endDate comprese; sovrascrive quei giorni,
     lascia intatti i turni fuori dal periodo. */
  function generatePatternShifts(pattern, existingShifts) {
    var out = {};
    if (existingShifts) Object.keys(existingShifts).forEach(function (k) { out[k] = existingShifts[k]; });
    var p = normalizePattern(pattern);
    if (!p) return out;
    var total = daysBetween(p.startDate, p.endDate) + 1;
    var len = p.sequence.length;
    for (var i = 0; i < total; i++) {
      out[addDays(p.startDate, i)] = p.sequence[i % len];
    }
    return out;
  }

  /* Data di fine predefinita: 31 dicembre dell'anno prossimo. */
  function defaultEndDate(today) {
    var y = Number((today || todayISO()).slice(0, 4)) + 1;
    return y + '-12-31';
  }

  function addYearsISO(iso, n) {
    var y = Number(iso.slice(0, 4)) + n;
    var md = iso.slice(4);
    var candidate = y + md;
    if (!isValidISO(candidate)) candidate = y + '-' + iso.slice(5, 7) + '-' + (iso.slice(8, 10) === '29' ? '28' : iso.slice(8, 10));
    return candidate;
  }

  /* ---- Persone / giorni ---- */

  function personShift(person, iso) {
    return (person && person.shifts && SHIFTS[person.shifts[iso]]) ? person.shifts[iso] : null;
  }

  function isFree(person, iso) {
    return personShift(person, iso) === 'R';
  }

  function personInitial(name) {
    var s = String(name || '?').trim();
    return s ? s.charAt(0).toUpperCase() : '?';
  }

  function daySummary(people, iso) {
    var free = [], working = [], missing = [], shifts = {};
    (people || []).forEach(function (p) {
      var s = personShift(p, iso);
      shifts[p.id] = s;
      if (s === 'R') free.push(p.id);
      else if (s) working.push(p.id);
      else missing.push(p.id);
    });
    return { date: iso, free: free, working: working, missing: missing, shifts: shifts, freeCount: free.length };
  }

  /* Tutti i giorni tra from e to (compresi) con almeno minFree persone libere. */
  function freeDays(people, fromISO, toISOStr, minFree) {
    var out = [];
    if (!isValidISO(fromISO) || !isValidISO(toISOStr) || toISOStr < fromISO) return out;
    var total = daysBetween(fromISO, toISOStr) + 1;
    var need = Math.max(1, Math.floor(Number(minFree) || 1));
    for (var i = 0; i < total; i++) {
      var iso = addDays(fromISO, i);
      var s = daySummary(people, iso);
      if (s.freeCount >= need) out.push(s);
    }
    return out;
  }

  function nextFreeTogether(people, fromISO, toISOStr) {
    var list = freeDays(people, fromISO, toISOStr, (people || []).length || 1);
    return list.length ? list[0] : null;
  }

  /* Ultima data con almeno un turno o fine ciclo tra tutte le persone. */
  function maxDataDate(people) {
    var max = null;
    (people || []).forEach(function (p) {
      if (p.shifts) Object.keys(p.shifts).forEach(function (k) {
        if (SHIFTS[p.shifts[k]] && (!max || k > max)) max = k;
      });
      if (p.pattern && isValidISO(p.pattern.endDate) && (!max || p.pattern.endDate > max)) max = p.pattern.endDate;
    });
    return max;
  }

  /* Copertura: true se la persona ha almeno un turno tra from e to. */
  function hasShiftsInRange(person, fromISO, toISOStr) {
    if (!person || !person.shifts) return false;
    var keys = Object.keys(person.shifts);
    for (var i = 0; i < keys.length; i++) {
      if (keys[i] >= fromISO && keys[i] <= toISOStr && SHIFTS[person.shifts[keys[i]]]) return true;
    }
    return false;
  }

  function shiftCounts(shifts, fromISO, toISOStr) {
    var c = { M: 0, P: 0, N: 0, G: 0, R: 0, total: 0 };
    if (!shifts) return c;
    Object.keys(shifts).forEach(function (k) {
      var s = shifts[k];
      if (k >= fromISO && k <= toISOStr && SHIFTS[s]) { c[s]++; c.total++; }
    });
    return c;
  }

  /* ---- Formattazione (italiano) ---- */

  function capitalize(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

  function formatDateLong(iso) {
    if (!isValidISO(iso)) return '';
    try {
      return capitalize(new Intl.DateTimeFormat('it-IT', {
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
      }).format(fromISO(iso)));
    } catch (e) {
      var d = fromISO(iso);
      return WEEKDAYS_SHORT[(d.getDay() + 6) % 7] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
    }
  }

  function formatDateShort(iso) {
    if (!isValidISO(iso)) return '';
    return iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
  }

  function formatDayMonth(iso) {
    if (!isValidISO(iso)) return '';
    return Number(iso.slice(8, 10)) + ' ' + MONTHS[Number(iso.slice(5, 7)) - 1];
  }

  function weekdayShort(iso) {
    if (!isValidISO(iso)) return '';
    return WEEKDAYS_SHORT[(fromISO(iso).getDay() + 6) % 7];
  }

  function formatMonthYear(y, m) {
    return capitalize(MONTHS[m]) + ' ' + y;
  }

  function relativeDayLabel(iso, today) {
    var t = today || todayISO();
    var diff = daysBetween(t, iso);
    if (diff === 0) return 'oggi';
    if (diff === 1) return 'domani';
    if (diff === -1) return 'ieri';
    if (diff > 1) return 'tra ' + diff + ' giorni';
    return diff + ' giorni fa';
  }

  return {
    SHIFTS: SHIFTS, SHIFT_ORDER: SHIFT_ORDER, WEEKDAYS_SHORT: WEEKDAYS_SHORT, MONTHS: MONTHS,
    MAX_PATTERN_DAYS: MAX_PATTERN_DAYS,
    pad2: pad2, toISO: toISO, fromISO: fromISO, isValidISO: isValidISO, addDays: addDays,
    daysBetween: daysBetween, todayISO: todayISO, monthCells: monthCells, addMonths: addMonths,
    countsFromSequence: countsFromSequence, buildCycle: buildCycle, cycleLabel: cycleLabel,
    cycleLengthDays: cycleLengthDays, normalizePattern: normalizePattern, validateDates: validateDates,
    shiftForDate: shiftForDate, generatePatternShifts: generatePatternShifts,
    defaultEndDate: defaultEndDate, addYearsISO: addYearsISO,
    personShift: personShift, isFree: isFree, personInitial: personInitial, daySummary: daySummary,
    freeDays: freeDays, nextFreeTogether: nextFreeTogether, maxDataDate: maxDataDate,
    hasShiftsInRange: hasShiftsInRange, shiftCounts: shiftCounts,
    capitalize: capitalize, formatDateLong: formatDateLong, formatDateShort: formatDateShort,
    formatDayMonth: formatDayMonth, weekdayShort: weekdayShort, formatMonthYear: formatMonthYear,
    relativeDayLabel: relativeDayLabel
  };
});
