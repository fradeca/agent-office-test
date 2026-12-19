/* VitaFacile — piccoli componenti grafici e UI */
(function () {
  "use strict";
  var VF = (window.VF = window.VF || {});
  var U = VF.util;
  var C = {};
  C.palette = ["#f5a524", "#2dd4bf", "#38bdf8", "#a78bfa", "#fb7185", "#34d399", "#fb923c", "#facc15", "#60a5fa", "#f472b6", "#94a3b8"];

  C.fmtDays = function (days) {
    if (days == null) return "—";
    if (days < 0) return days === -1 ? "Scaduta ieri" : "Scaduta da " + Math.abs(days) + " gg";
    if (days === 0) return "Oggi";
    if (days === 1) return "Domani";
    return "Tra " + days + " gg";
  };
  C.dayClass = function (days) {
    if (days == null) return "neutral";
    if (days < 0) return "expired";
    if (days <= 7) return "urgent";
    if (days <= 30) return "warn";
    if (days <= 60) return "soon";
    return "ok";
  };
  C.pill = function (text, cls) { return '<span class="pill pill-' + (cls || "neutral") + '">' + U.esc(text) + "</span>"; };
  C.progress = function (pct, color) {
    var p = U.clamp(Math.round(pct || 0), 0, 100);
    return '<div class="progress"><div class="' + (color || (p >= 95 ? "p-red" : p >= 75 ? "p-yellow" : "p-green")) + '" style="width:' + p + '%"></div></div>';
  };
  C.barChart = function (items, opts) {
    opts = opts || {};
    items = items || [];
    var max = Math.max.apply(null, items.map(function (x) { return Math.abs(U.num(x.value)); }).concat([1]));
    var fmt = opts.fmt || U.eur0;
    return '<div class="bars">' + items.map(function (x) {
      var v = U.num(x.value), h = Math.max(2, Math.round(Math.abs(v) / max * 100));
      return '<div class="bar-col" title="' + U.esc(x.label + ": " + fmt(v)) + '">' +
        '<div class="bar-val">' + U.esc(opts.short ? (Math.round(v / 1000 * 10) / 10 + "k") : fmt(v)) + "</div>" +
        '<div class="bar-track"><div class="bar-fill ' + (x.cls || "") + '" style="height:' + h + '%"></div></div>' +
        '<div class="bar-lab">' + U.esc(x.label) + "</div></div>";
    }).join("") + "</div>";
  };
  C.dualBars = function (items, opts) {
    opts = opts || {};
    items = items || [];
    var max = 1;
    function valA(x) { return U.num(x.a != null ? x.a : x.entrate); }
    function valB(x) { return U.num(x.b != null ? x.b : x.uscite); }
    items.forEach(function (x) { max = Math.max(max, Math.abs(valA(x)), Math.abs(valB(x))); });
    return '<div class="dual-legend"><span><i class="dot in"></i>' + U.esc(opts.labelA || "Entrate") + '</span><span><i class="dot out"></i>' + U.esc(opts.labelB || "Uscite") + "</span></div>" +
      '<div class="bars dual">' + items.map(function (x) {
        var ha = Math.max(2, Math.round(valA(x) / max * 100)), hb = Math.max(2, Math.round(valB(x) / max * 100));
        return '<div class="bar-col" title="' + U.esc(x.label + ": " + (opts.labelA || "Entrate") + " " + U.eur0(valA(x)) + ", " + (opts.labelB || "Uscite") + " " + U.eur0(valB(x))) + '">' +
          '<div class="bar-pair"><div class="bar-track"><div class="bar-fill in" style="height:' + ha + '%"></div></div>' +
          '<div class="bar-track"><div class="bar-fill out" style="height:' + hb + '%"></div></div></div>' +
          '<div class="bar-lab">' + U.esc(x.label) + "</div></div>";
      }).join("") + "</div>";
  };
  C.donut = function (items, opts) {
    opts = opts || {};
    items = (items || []).filter(function (x) { return U.num(x.value) > 0; }).sort(function (a, b) { return b.value - a.value; });
    var total = items.reduce(function (s, x) { return s + U.num(x.value); }, 0);
    var stops = [], acc = 0;
    items.forEach(function (x, i) {
      var from = acc / total * 360, to = (acc + U.num(x.value)) / total * 360;
      stops.push(C.palette[i % C.palette.length] + " " + from.toFixed(1) + "deg " + to.toFixed(1) + "deg");
      acc += U.num(x.value);
    });
    var bg = stops.length ? "conic-gradient(" + stops.join(",") + ")" : "#1b2836";
    var legend = items.map(function (x, i) {
      return '<div class="legend-row"><span class="legend-dot" style="background:' + C.palette[i % C.palette.length] + '"></span><span class="legend-name">' + U.esc(x.label) + '</span><strong>' + U.esc(opts.fmt ? opts.fmt(x.value) : U.eur0(x.value)) + "</strong></div>";
    }).join("");
    return '<div class="donut-wrap"><div class="donut" style="background:' + bg + '"><div class="donut-hole"><strong>' + U.esc(opts.center || U.eur0(total)) + "</strong><span>" + U.esc(opts.centerSub || "totale") + "</span></div></div>" +
      '<div class="legend">' + (legend || '<span class="mut small">Nessun dato</span>') + "</div></div>";
  };
  C.emptyState = function (icon, title, text, btnHTML) {
    return '<div class="empty"><div class="empty-ico">' + VF.ui.ico(icon) + "</div><strong>" + U.esc(title) + "</strong><p>" + U.esc(text || "") + "</p>" + (btnHTML || "") + "</div>";
  };
  C.kpi = function (label, value, sub, cls) {
    return '<div class="kpi ' + (cls || "") + '"><div class="kpi-label">' + U.esc(label) + '</div><div class="kpi-value">' + value + '</div><div class="kpi-sub">' + (sub || "") + "</div></div>";
  };
  C.badge = function (text, cls) { return '<span class="tag ' + (cls || "") + '">' + U.esc(text) + "</span>"; };

  VF.ui.charts = C;
  VF.charts = C;
})();
