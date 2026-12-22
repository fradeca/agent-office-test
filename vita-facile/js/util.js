/* VitaFacile — utilities di base */
(function () {
  "use strict";
  var VF = (window.VF = window.VF || {});
  var U = {};

  U.uid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); };
  U.esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  U.num = function (v) { var n = parseFloat(v); return isNaN(n) ? 0 : n; };
  U.eur = function (v, dec) {
    return new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", minimumFractionDigits: dec == null ? 2 : dec, maximumFractionDigits: dec == null ? 2 : dec }).format(U.num(v));
  };
  U.eur0 = function (v) { return U.eur(v, 0); };
  U.pct = function (v) { return (Math.round(U.num(v) * 10) / 10).toLocaleString("it-IT") + "%"; };
  U.todayISO = function () {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  };
  U.isoFromDate = function (d) {
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  };
  U.parseISO = function (iso) { return new Date((iso || U.todayISO()) + "T12:00:00"); };
  U.addDaysISO = function (iso, days) {
    var d = U.parseISO(iso); d.setDate(d.getDate() + Number(days || 0)); return U.isoFromDate(d);
  };
  U.addMonthsISO = function (iso, months) {
    var d = U.parseISO(iso), day = d.getDate();
    d.setDate(1); d.setMonth(d.getMonth() + Number(months || 0));
    var last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, last));
    return U.isoFromDate(d);
  };
  U.addYearsISO = function (iso, years) { return U.addMonthsISO(iso, 12 * Number(years || 0)); };
  U.fmtDate = function (iso) {
    if (!iso) return "—";
    var d = U.parseISO(iso);
    if (isNaN(d.getTime())) return U.esc(iso);
    return d.toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric" });
  };
  U.fmtDateLong = function (iso) {
    if (!iso) return "—";
    var d = U.parseISO(iso);
    if (isNaN(d.getTime())) return U.esc(iso);
    return d.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  };
  U.daysUntil = function (iso) {
    if (!iso) return null;
    var a = new Date(U.todayISO() + "T12:00:00"), b = new Date(iso + "T12:00:00");
    if (isNaN(b.getTime())) return null;
    return Math.round((b - a) / 86400000);
  };
  U.monthKey = function (iso) { return String(iso || "").slice(0, 7); };
  U.currentMonthKey = function () { return U.todayISO().slice(0, 7); };
  U.monthLabel = function (key, long) {
    if (!key) return "—";
    var mm = /^(\d{4})-(\d{2})$/.exec(String(key));
    if (mm && Number(mm[2]) === 13) return long ? "Tredicesima " + mm[1] : "13a " + mm[1].slice(2);
    var d = new Date(key + "-02T12:00:00");
    if (isNaN(d.getTime())) return key;
    if (long) {
      var s = d.toLocaleDateString("it-IT", { month: "long", year: "numeric" });
      return s.charAt(0).toUpperCase() + s.slice(1);
    }
    var m = d.toLocaleDateString("it-IT", { month: "short" }).replace(".", "");
    return m + " " + String(d.getFullYear()).slice(2);
  };
  U.fmtMonthInput = function (key) { return key || U.currentMonthKey(); };
  U.shiftMonthKey = function (key, delta) {
    var d = new Date(key + "-02T12:00:00");
    d.setMonth(d.getMonth() + delta);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  };
  U.lastMonthsKeys = function (n, endKey) {
    var keys = [], end = endKey || U.currentMonthKey();
    for (var i = n - 1; i >= 0; i--) keys.push(U.shiftMonthKey(end, -i));
    return keys;
  };
  U.monthDayISO = function (monthKey, day) {
    var y = monthKey.slice(0, 4), m = monthKey.slice(5, 7);
    var last = new Date(Number(y), Number(m), 0).getDate();
    return monthKey + "-" + String(Math.min(day, last)).padStart(2, "0");
  };
  U.cap = function (s) { s = String(s || ""); return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; };
  U.norm = function (s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
  };
  U.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  U.formatBytes = function (b) {
    if (!b) return "0 KB";
    if (b < 1024 * 1024) return Math.max(1, Math.round(b / 1024)) + " KB";
    return (Math.round(b / 1024 / 1024 * 10) / 10).toLocaleString("it-IT") + " MB";
  };
  U.age = function (birthISO) {
    if (!birthISO) return null;
    var b = U.parseISO(birthISO), t = new Date();
    if (isNaN(b.getTime())) return null;
    var a = t.getFullYear() - b.getFullYear();
    var md = t.getMonth() - b.getMonth();
    if (md < 0 || (md === 0 && t.getDate() < b.getDate())) a--;
    return a;
  };
  U.monthsBetween = function (fromISO, toISO) {
    if (!fromISO) return 0;
    var a = U.parseISO(fromISO), b = U.parseISO(toISO || U.todayISO());
    return (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
  };
  U.groupBy = function (arr, fn) {
    var m = {};
    (arr || []).forEach(function (x) { var k = fn(x); if (!m[k]) m[k] = []; m[k].push(x); });
    return m;
  };
  U.sortBy = function (arr, fn, desc) {
    return (arr || []).slice().sort(function (a, b) {
      var va = fn(a), vb = fn(b);
      if (va < vb) return desc ? 1 : -1;
      if (va > vb) return desc ? -1 : 1;
      return 0;
    });
  };
  U.debounce = function (fn, wait) {
    var t; return function () { var a = arguments, c = this; clearTimeout(t); t = setTimeout(function () { fn.apply(c, a); }, wait || 200); };
  };

  VF.util = U;
})();
