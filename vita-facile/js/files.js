/* VitaFacile — allegati, compressione immagini, estrazione testo PDF, riconoscimento date */
(function () {
  "use strict";
  var VF = (window.VF = window.VF || {});
  var U = VF.util;

  function readAsDataURL(blob) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(r.result); };
      r.onerror = function () { reject(new Error("Impossibile leggere il file.")); };
      r.readAsDataURL(blob);
    });
  }
  function dataUrlSize(dataUrl) {
    if (!dataUrl) return 0;
    var i = dataUrl.indexOf(",");
    return Math.round((dataUrl.length - i - 1) * 0.75);
  }
  function loadImage(dataUrl) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error("Immagine non valida.")); };
      img.src = dataUrl;
    });
  }
  async function compressImage(file) {
    var raw = await readAsDataURL(file);
    var img = await loadImage(raw);
    var maxDim = 1400, w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    var scale = Math.min(1, maxDim / Math.max(w, h));
    var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
    var canvas = document.createElement("canvas");
    canvas.width = cw; canvas.height = ch;
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(img, 0, 0, cw, ch);
    var q = 0.8, out = canvas.toDataURL("image/jpeg", q);
    if (dataUrlSize(out) > 850000) {
      scale = Math.min(1, 1100 / Math.max(cw, ch));
      canvas.width = Math.round(cw * scale); canvas.height = Math.round(ch * scale);
      ctx = canvas.getContext("2d"); ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      out = canvas.toDataURL("image/jpeg", 0.65);
    }
    return out;
  }

  async function processAttachment(file) {
    if (!file) return null;
    var name = file.name || "allegato";
    var type = file.type || "";
    var A = VF.attachments;
    var att;
    if (/^image\//i.test(type) || /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(name)) {
      if (file.size > 25 * 1024 * 1024) throw new Error("Foto troppo grande (max 25 MB): ridimensionala o scattala di nuovo.");
      var imgRes = A && A.compressImageFile ? await A.compressImageFile(file) : { dataUrl: await compressImage(file), fileType: "image/jpeg", fileName: name.replace(/\.[^.]+$/, ".jpg"), size: 0 };
      att = { fileName: imgRes.fileName, fileType: imgRes.fileType, dataUrl: imgRes.dataUrl, size: imgRes.size || dataUrlSize(imgRes.dataUrl) };
    } else if (/pdf/i.test(type) || /\.pdf$/i.test(name)) {
      if (file.size > 15 * 1024 * 1024) throw new Error("PDF troppo grande (max 15 MB). Comprimi il PDF o caricalo senza allegato.");
      var d = await readAsDataURL(file);
      att = { fileName: name, fileType: "application/pdf", dataUrl: d, size: file.size };
    } else {
      if (file.size > 5 * 1024 * 1024) throw new Error("File troppo grande (max 5 MB).");
      var d2 = await readAsDataURL(file);
      att = { fileName: name, fileType: type || "application/octet-stream", dataUrl: d2, size: file.size };
    }
    if (A && A.putDataUrl) {
      var stored = await A.putDataUrl(att.dataUrl, { fileName: att.fileName, fileType: att.fileType, size: att.size });
      if (stored && stored.attId) att.attId = stored.attId;
    }
    return att;
  }

  function bytesToLatin1(u8) {
    var s = "", chunk = 0x8000;
    for (var i = 0; i < u8.length; i += chunk) {
      s += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
    }
    return s;
  }
  async function inflateBytes(u8) {
    if (typeof DecompressionStream === "undefined") return null;
    try {
      var stream = new Blob([u8]).stream().pipeThrough(new DecompressionStream("deflate"));
      var buf = await new Response(stream).arrayBuffer();
      return new Uint8Array(buf);
    } catch (e) { return null; }
  }
  function decodePdfString(s) {
    return s.replace(/\\(n|r|t|b|f|\(|\)|\\)/g, function (_, c) {
      return { n: "\n", r: "\r", t: "\t", b: "", f: "", "(": "(", ")": ")", "\\": "\\" }[c];
    }).replace(/\\([0-7]{1,3})/g, function (_, o) { return String.fromCharCode(parseInt(o, 8)); });
  }
  function decodeHexPdf(hex) {
    hex = String(hex || "").replace(/[^0-9A-Fa-f]/g, "");
    if (hex.length < 2) return "";
    if (hex.length % 2) hex = hex.slice(0, -1);
    var out = "";
    if (/^feff/i.test(hex)) {
      for (var i = 4; i + 3 < hex.length; i += 4) {
        var cu = parseInt(hex.slice(i, i + 4), 16);
        if (cu >= 32 && cu !== 0xfeff && cu < 0xfffe) out += String.fromCharCode(cu);
      }
      return out;
    }
    for (var j = 0; j < hex.length; j += 2) {
      var code = parseInt(hex.slice(j, j + 2), 16);
      if (code === 9 || code === 10 || code === 13 || code >= 32) out += String.fromCharCode(code);
    }
    return out;
  }
  function extractStringsFromContent(s) {
    var out = "";
    var re = /\b(?:Td|TD|ET|Tm|BT)\b|T\*|\(((?:\\.|[^\\()])*)\)|<([0-9A-Fa-f\s]{2,})>/g, m;
    while ((m = re.exec(s))) {
      if (m[1] == null && m[2] == null) {
        if (out && !/\n$/.test(out)) out += "\n";
        continue;
      }
      var t = m[1] != null ? decodePdfString(m[1]) : decodeHexPdf(m[2]);
      if (t) out += t;
    }
    return out.split(/\n+/).map(function (line) { return line.replace(/[ \t]+/g, " ").trim(); }).filter(Boolean).join("\n");
  }
  /* ---------- estrazione testo PDF con pdf.js (layout fedele) ---------- */
  function pdfItemsToRows(items) {
    var rows = [];
    (items || []).forEach(function (it) {
      if (!it || typeof it.str !== "string") return;
      var str = it.str.replace(/\u00a0/g, " ");
      if (!str) return;
      var tr = it.transform || [1, 0, 0, 1, 0, 0];
      var x = Number(tr[4]) || 0, y = Number(tr[5]) || 0;
      var h = Math.abs(Number(tr[3])) || Number(it.height) || 10;
      var rot = Math.abs(Number(tr[1]) || 0) > 0.01 || Math.abs(Number(tr[2]) || 0) > 0.01;
      var row = null;
      for (var i = 0; i < rows.length; i++) {
        if (Math.abs(rows[i].y - y) <= Math.max(1.5, Math.min(rows[i].h, h) * 0.4)) { row = rows[i]; break; }
      }
      if (!row) { row = { y: y, h: h, items: [] }; rows.push(row); }
      row.items.push({ x: x, w: Number(it.width) || 0, h: h, str: str, rot: rot });
    });
    rows.sort(function (a, b) { return b.y - a.y; });
    rows.forEach(function (row) { row.items.sort(function (a, b) { return a.x - b.x; }); });
    return rows;
  }
  function pdfRowsToText(rows) {
    return rows.map(function (row) {
      var line = "", lastEnd = null;
      row.items.forEach(function (it) {
        if (line) {
          var gap = it.x - lastEnd;
          var spaceGap = Math.max(0.8, it.h * 0.18);
          if (gap > spaceGap * 3) line += "   ";
          else if (gap > spaceGap && !/\s$/.test(line) && !/^\s/.test(it.str)) line += " ";
        }
        line += it.str;
        lastEnd = it.x + (it.w || 0);
      });
      return line.replace(/[ \t]+/g, " ").trim();
    }).filter(Boolean).join("\n");
  }
  function pdfItemsToText(items) { return pdfRowsToText(pdfItemsToRows(items)); }
  async function extractPdfLayoutWithPdfJs(file) {
    try {
      var lib = window.pdfjsLib;
      if (!lib || typeof lib.getDocument !== "function") return { text: "", pages: [] };
      if (lib.GlobalWorkerOptions && !lib.GlobalWorkerOptions.workerSrc) {
        try { lib.GlobalWorkerOptions.workerSrc = new URL("vendor/pdfjs/pdf.worker.min.js", document.baseURI).href; } catch (e0) {}
      }
      var buf = await file.arrayBuffer();
      if (buf.byteLength > 20 * 1024 * 1024) return { text: "", pages: [] };
      var task = lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, useSystemFonts: true });
      var pdf = await task.promise;
      var out = [], layoutPages = [], count = Math.min(pdf.numPages || 1, 12);
      for (var p = 1; p <= count; p++) {
        var page = await pdf.getPage(p);
        var vp = page.getViewport ? page.getViewport({ scale: 1 }) : { width: 0, height: 0 };
        var tc = await page.getTextContent();
        var rows = pdfItemsToRows(tc.items || []);
        layoutPages.push({ width: Number(vp.width) || 0, height: Number(vp.height) || 0, rows: rows });
        var txt = pdfRowsToText(rows);
        if (txt) out.push(txt);
        if (page.cleanup) page.cleanup();
      }
      if (pdf.destroy) pdf.destroy();
      return {
        text: out.join("\n").replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, 30000),
        pages: layoutPages
      };
    } catch (e) { return { text: "", pages: [] }; }
  }
  async function extractPdfTextWithPdfJs(file) { return (await extractPdfLayoutWithPdfJs(file)).text; }
  async function extractPdfTextLegacy(file) {
    try {
      var buf = await file.arrayBuffer();
      var u8 = new Uint8Array(buf);
      if (u8.length > 20 * 1024 * 1024) return "";
      var raw = bytesToLatin1(u8);
      var texts = [], pos = 0, count = 0;
      while (count < 180) {
        var si = raw.indexOf("stream", pos);
        if (si < 0) break;
        var start = si + 6;
        if (raw[start] === "\r") start++;
        if (raw[start] === "\n") start++;
        var ei = raw.indexOf("endstream", start);
        if (ei < 0) break;
        pos = ei + 9; count++;
        var dict = raw.slice(Math.max(0, si - 1200), si);
        var end = ei;
        while (end > start && (u8[end - 1] === 10 || u8[end - 1] === 13)) end--;
        var chunk = u8.subarray(start, end);
        if (chunk.length === 0 || chunk.length > 4 * 1024 * 1024) continue;
        var content = "";
        if (/\/FlateDecode/.test(dict)) {
          var inf = await inflateBytes(chunk);
          if (!inf) continue;
          content = bytesToLatin1(inf);
        } else if (/\/Filter/.test(dict)) {
          continue;
        } else {
          content = bytesToLatin1(chunk);
        }
        if (/BT|Tj|TJ/.test(content)) {
          var t = extractStringsFromContent(content);
          if (t) texts.push(t);
        }
      }
      return texts.join("\n").replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, 24000);
    } catch (e) { return ""; }
  }
  async function extractPdfWithLayout(file) {
    var modern = await extractPdfLayoutWithPdfJs(file);
    if (modern.text && modern.text.replace(/\s+/g, "").length >= 24) return modern;
    var legacy = await extractPdfTextLegacy(file);
    if (legacy && legacy.replace(/\s+/g, "").length > 0) return { text: legacy, pages: [] };
    return modern;
  }
  async function extractPdfText(file) {
    return (await extractPdfWithLayout(file)).text || "";
  }

  function toISO(y, m, d) {
    y = Number(y); m = Number(m); d = Number(d);
    if (y < 100) y += 2000;
    if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return "";
    var dt = new Date(y, m - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return "";
    return y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0");
  }
  var SCAD_KW = /(scadenz|scade|scad\.|valido fino|valida fino|validita|expires|expiry|exp\.|rinnovo|rinnova|entro il|termine|revisione|assicurazione|garanzia|contratto|abbonamento|pagamento|versamento|richiamo)/i;
  var EMIT_KW = /(rilasciat|emess|data emissione|emissione|sottoscritt|stipulat|fattura datata|data documento|data bolletta|data fattura|data acquisto|data visita|data esame|data referto|data:|emesso il|emessa il|fattura del|scontrino del|ricevuta del|decorrenza)/i;
  function detectDateInfo(text) {
    text = String(text || "");
    var dates = [], seen = {};
    function add(iso, index, raw) {
      if (!iso) return;
      var key = iso + "|" + Math.floor(index / 120);
      if (seen[key]) return; seen[key] = true;
      var ctx = text.slice(Math.max(0, index - 110), Math.min(text.length, index + 110));
      var before = text.slice(Math.max(0, index - 90), index);
      var after = text.slice(index, Math.min(text.length, index + 90));
      var sScad = 0, sEmit = 0;
      if (SCAD_KW.test(after)) sScad += 3; else if (SCAD_KW.test(before)) sScad += 2;
      if (EMIT_KW.test(before)) sEmit += 3; else if (EMIT_KW.test(after)) sEmit += 1;
      dates.push({ iso: iso, raw: raw, index: index, scadScore: sScad, emitScore: sEmit, context: ctx.trim() });
    }
    var re1 = /\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})\b/g, m;
    while ((m = re1.exec(text))) add(toISO(m[3], m[2], m[1]), m.index, m[0]);
    var re2 = /\b(20\d{2})[-\/.](\d{1,2})[-\/.](\d{1,2})\b/g;
    while ((m = re2.exec(text))) add(toISO(m[1], m[2], m[3]), m.index, m[0]);
    var re3 = /\b(\d{1,2})\s+(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre|gen|feb|mar|apr|mag|giu|lug|ago|set|sett|ott|nov|dic)\s+((?:19|20)\d{2})\b/gi;
    while ((m = re3.exec(text))) add(toISO(m[3], monthFromToken(m[2]), m[1]), m.index, m[0]);
    var today = U.todayISO();
    var scadCands = dates.filter(function (x) { return x.scadScore >= 2 && x.iso >= U.addDaysISO(today, -90); })
      .sort(function (a, b) { return (b.scadScore - a.scadScore) || (a.iso < b.iso ? 1 : -1); });
    var emitCands = dates.filter(function (x) { return x.emitScore >= 2 && x.iso <= today; })
      .sort(function (a, b) { return b.emitScore - a.emitScore; });
    var future = dates.filter(function (x) { return x.iso >= today; }).sort(function (a, b) { return a.iso < b.iso ? -1 : 1; });
    var scadenza = scadCands[0] ? scadCands[0].iso : null;
    if (!scadenza && future.length && /scad|valido|garanzia|rinnovo|entro/i.test(text)) scadenza = future[future.length - 1].iso;
    var dataEmissione = emitCands[0] ? emitCands[0].iso : null;
    if (dataEmissione && dataEmissione === scadenza) dataEmissione = null;
    return { scadenza: scadenza, dataEmissione: dataEmissione, dates: dates };
  }
  function guessDocumentInfo(text, fileName) {
    var s = U.norm(String(text || "") + " " + String(fileName || ""));
    var tip = "Altro", ente = "";
    if (/carta d.identita|ci n|identita/.test(s)) { tip = "Carta d'identità"; ente = "Comune"; }
    else if (/passaporto/.test(s)) { tip = "Passaporto"; ente = "Questura"; }
    else if (/patente/.test(s)) { tip = "Patente di guida"; ente = "MIT"; }
    else if (/tessera sanitaria|codice fiscale/.test(s)) { tip = /codice fiscale/.test(s) && !/tessera/.test(s) ? "Codice fiscale" : "Tessera sanitaria"; ente = "Agenzia delle Entrate"; }
    else if (/busta paga|cedolino/.test(s)) { tip = "Busta paga"; }
    else if (/730|dichiarazione dei redditi/.test(s)) { tip = "Modello 730"; ente = "Agenzia delle Entrate"; }
    else if (/certificazione unica|\bcu\b/.test(s)) { tip = "Certificazione Unica (CU)"; ente = "Agenzia delle Entrate"; }
    else if (/f24/.test(s)) { tip = "Modello F24"; ente = "Agenzia delle Entrate"; }
    else if (/bollett|luce|gas|acqua|condomin/.test(s)) { tip = "Bolletta"; }
    else if (/contratto/.test(s)) { tip = "Contratto"; }
    else if (/certificat/.test(s)) { tip = "Certificato"; }
    else if (/referto|esame|analisi/.test(s)) { tip = "Referto"; }
    else if (/scontrino|fattura|ricevuta/.test(s)) { tip = "Ricevuta / Fattura"; }
    else if (/assicurazion|polizza/.test(s)) { tip = "Polizza"; }
    return { tipologia: tip, ente: ente };
  }
  function nameFromFile(fileName) {
    return String(fileName || "Documento").replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  }
  function attachmentError(msg) { if (VF.ui && VF.ui.toast) VF.ui.toast(msg, "err"); }
  function resolveAttachment(attOrId) {
    var att = attOrId;
    if (typeof att === "string") att = { attId: att };
    if (!att || typeof att !== "object") return Promise.resolve(null);
    if (typeof att.dataUrl === "string" && /^data:/i.test(att.dataUrl)) return Promise.resolve(att);
    var A = VF.attachments;
    if (att.attId && A && typeof A.get === "function") {
      return Promise.resolve(A.get(att.attId)).then(function (rec) {
        if (!rec) return null;
        return {
          attId: att.attId,
          fileName: att.fileName || rec.fileName || "allegato",
          fileType: att.fileType || rec.fileType || "",
          size: Number(att.size) || Number(rec.size) || 0,
          dataUrl: rec.dataUrl || ""
        };
      }).catch(function () { return null; });
    }
    return Promise.resolve(null);
  }
  function triggerDownload(att) {
    var a = document.createElement("a");
    a.href = att.dataUrl;
    a.download = att.fileName || "documento";
    document.body.appendChild(a); a.click(); a.remove();
  }
  function downloadAttachment(att) {
    if (att && typeof att === "object" && typeof att.dataUrl === "string" && /^data:/i.test(att.dataUrl)) {
      triggerDownload(att);
      return true;
    }
    var hasId = (att && typeof att === "object" && att.attId) || (typeof att === "string" && att);
    if (!hasId) { attachmentError("Nessun file allegato."); return false; }
    return resolveAttachment(att).then(function (rec) {
      if (!rec || !rec.dataUrl) { attachmentError("Allegato non trovato nell'archivio locale."); return false; }
      triggerDownload(rec);
      return true;
    }).catch(function () { attachmentError("Impossibile scaricare l'allegato."); return false; });
  }
  async function fileToAnalysis(file) {
    var att = await processAttachment(file);
    var text = "";
    if (/pdf/i.test(att.fileType)) {
      try { text = await extractPdfText(file); } catch (e) { text = ""; }
    } else if (/^text\//i.test(file.type) || /\.(txt|csv|md)$/i.test(file.name || "")) {
      try { text = (await file.text()).slice(0, 12000); } catch (e) { text = ""; }
    }
    var det = detectDateInfo(text + "\n" + (file.name || ""));
    var guess = guessDocumentInfo(text, file.name || "");
    return { att: att, text: text, det: det, guess: guess, name: nameFromFile(file.name) };
  }

  /* ---------- riconoscimento automatico busta paga ---------- */
  var MESI_IT = { gennaio: 1, febbraio: 2, marzo: 3, aprile: 4, maggio: 5, giugno: 6, luglio: 7, agosto: 8, settembre: 9, ottobre: 10, novembre: 11, dicembre: 12, gen: 1, feb: 2, mar: 3, apr: 4, mag: 5, giu: 6, lug: 7, ago: 8, set: 9, sett: 9, ott: 10, nov: 11, dic: 12 };
  var MESI_LABEL = ["", "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
  var AMT_TOKEN = "-?\\d{1,3}(?:\\.\\d{3})*,\\d{2}|-?\\d+,\\d{2}|-?\\d+\\.\\d{1,2}";
  function round2(n) { return Math.round(U.num(n) * 100) / 100; }
  function parseItAmount(tok) {
    tok = String(tok == null ? "" : tok).trim().replace(/\s+/g, "");
    if (!tok) return null;
    var neg = tok.charAt(0) === "-";
    if (neg) tok = tok.slice(1);
    var n = null;
    if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(tok)) n = parseFloat(tok.replace(/\./g, "").replace(",", "."));
    else if (/^\d+,\d{1,2}$/.test(tok)) n = parseFloat(tok.replace(",", "."));
    else if (/^\d+\.\d{1,2}$/.test(tok)) n = parseFloat(tok);
    else if (/^\d{1,3}(\.\d{3})+$/.test(tok)) n = parseFloat(tok.replace(/\./g, ""));
    if (n == null || isNaN(n)) return null;
    return neg ? -n : n;
  }
  function numIt(s) {
    s = String(s == null ? "" : s).trim().replace(/\s+/g, "");
    if (!s) return null;
    if (s.indexOf(",") >= 0) s = s.replace(/\./g, "").replace(",", ".");
    var n = parseFloat(s);
    return isNaN(n) ? null : n;
  }
  function findAmountAfter(text, patterns, maxGap) {
    maxGap = maxGap || 110;
    var amtRe = new RegExp(AMT_TOKEN, "g");
    for (var i = 0; i < patterns.length; i++) {
      var re = new RegExp(patterns[i], "gi"), m;
      while ((m = re.exec(text))) {
        var start = m.index + m[0].length;
        var win = text.slice(start, start + maxGap);
        var am;
        amtRe.lastIndex = 0;
        while ((am = amtRe.exec(win))) {
          var after = win.slice(am.index + am[0].length).replace(/^\s+/, "").charAt(0);
          if (after === "%" || after === "‰") break;
          var v = parseItAmount(am[0]);
          if (v != null) return v;
        }
        if (m[0].length === 0) re.lastIndex++;
      }
    }
    return null;
  }
  function findNumberAfter(text, patterns, maxGap) {
    maxGap = maxGap || 26;
    for (var i = 0; i < patterns.length; i++) {
      var re = new RegExp(patterns[i], "gi"), m;
      while ((m = re.exec(text))) {
        var win = text.slice(m.index + m[0].length, m.index + m[0].length + maxGap);
        var nm = /(\d{1,3}(?:[.,]\d{1,2})?)/.exec(win);
        if (nm) {
          var v = numIt(nm[1]);
          if (v != null && v < 10000) return v;
        }
        if (m[0].length === 0) re.lastIndex++;
      }
    }
    return null;
  }
  function monthFromToken(tok) {
    var t = String(tok || "").toLowerCase().replace(/[^a-z]/g, "");
    if (MESI_IT[t]) return MESI_IT[t];
    for (var k in MESI_IT) if (t.indexOf(k) === 0 && t.length >= 3) return MESI_IT[k];
    return null;
  }
  function extractPeriod(text, fileName) {
    var src = String(text || "");
    var monthsRe = "(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre|gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic)";
    var labelRe = "(?:mese|periodo|competenza|cedolino|paga|busta|retribuzione)";
    function ok(mm, yy) { return mm && mm >= 1 && mm <= 12 && yy && yy >= 2000 && yy <= 2100 ? { mese: mm, anno: yy } : null; }
    function fromMonthName(str, labelled) {
      var re = new RegExp((labelled ? labelRe + "[^\\n]{0,32}?" : "") + "(?:^|[^a-z])" + monthsRe + "\\s*['’\\/\\-\\.]?\\s*((?:19|20)\\d{2})(?!\\d)", "i");
      var m = re.exec(str);
      return m ? ok(monthFromToken(m[1]), parseInt(m[2], 10)) : null;
    }
    function fromNumeric(str, labelled) {
      if (labelled) {
        var rl = new RegExp(labelRe + "[^\\n]{0,28}?(?:(0?[1-9]|1[0-2])[\\/\\-\\.]((?:19|20)\\d{2})|((?:19|20)\\d{2})[\\/\\-\\.](0?[1-9]|1[0-2]))", "i");
        var ml = rl.exec(str);
        if (ml) {
          var mm1 = ml[1] ? parseInt(ml[1], 10) : parseInt(ml[4], 10);
          var yy1 = ml[2] ? parseInt(ml[2], 10) : parseInt(ml[3], 10);
          var r = ok(mm1, yy1); if (r) return r;
        }
      }
      var r1 = /(?:^|[^\d\/.\-])(0?[1-9]|1[0-2])[\/\-.]((?:19|20)\d{2})(?!\d)/.exec(str);
      if (r1) { var a = ok(parseInt(r1[1], 10), parseInt(r1[2], 10)); if (a) return a; }
      var r2 = /(?:^|[^\d\/.\-])((?:19|20)\d{2})[\/\-.](0?[1-9]|1[0-2])(?!\d)/.exec(str);
      if (r2) { var b = ok(parseInt(r2[2], 10), parseInt(r2[1], 10)); if (b) return b; }
      return null;
    }
    var p = fromMonthName(src, true) || fromNumeric(src, true) || fromMonthName(src, false) || fromNumeric(src, false);
    if (!p && fileName) {
      var fn = String(fileName).replace(/[_\.]+/g, " ").replace(/(\d{1,2})\s+((?:19|20)\d{2})/, "$1-$2").replace(/\s+/g, "-");
      p = fromMonthName(fn, false) || fromNumeric(fn, false);
    }
    return p;
  }
  function extractAzienda(text) {
    var raw = String(text || "");
    var m = /(?:azienda|datore\s+di\s+lavoro|ragione\s+sociale)\s*[:\-]\s*([^\n]{3,80})/i.exec(raw);
    if (m) {
      var cand = m[1].split(/\s{3,}/)[0].replace(/[|;].*$/, "").trim();
      if (cand && cand.length >= 2 && !/^\d/.test(cand)) return cand.slice(0, 70);
    }
    var lines = raw.split(/\n+/).map(function (l) { return l.replace(/\s+/g, " ").trim(); }).filter(Boolean);
    var corpRe = /(?:^|[^a-z])(?:s\.?r\.?l\.?s?|s\.?p\.?a\.?|s\.?n\.?c\.?|s\.?a\.?s\.?|s\.?c\.?a\.?r\.?l\.?|s\.?r\.?l\.?|societ[àa]|cooperativa)(?:[^a-z]|$)/i;
    for (var i = 0; i < Math.min(lines.length, 12); i++) {
      var line = lines[i];
      if (line.length >= 4 && line.length <= 70 && corpRe.test(line) && !/\d{2,}[,.]\d{2}/.test(line)) return line;
    }
    return "";
  }
  function splitPayslipLines(text) {
    return String(text || "").replace(/\r/g, "\n").replace(/\u00a0/g, " ")
      .split(/\n+/).map(function (l) { return l.replace(/\s+/g, " ").trim(); })
      .filter(Boolean);
  }
  function stripAmountNoise(s) {
    s = String(s || "");
    s = s.replace(/\b\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}\b/g, " ");
    s = s.replace(/\b(?:19|20)\d{2}[\/.\-]\d{1,2}[\/.\-]\d{1,2}\b/g, " ");
    s = s.replace(/\d+(?:[.,]\d+)?\s*%/g, " ");
    return s;
  }
  function amountsFromString(s) {
    s = stripAmountNoise(s);
    var re = new RegExp("(?:^|[^\\d.,])(" + AMT_TOKEN + ")(?![\\d.,])", "g"), m, out = [];
    while ((m = re.exec(s))) { var v = parseItAmount(m[1]); if (v != null) out.push(v); }
    return out;
  }
  function parseLooseNumber(tok) {
    var v = parseItAmount(tok);
    if (v != null) return v;
    var s = String(tok || "").replace(/\s+/g, "").replace(/\./g, "").replace(",", ".");
    var n = parseFloat(s);
    return isNaN(n) ? null : n;
  }
  var NUM_LOOSE = "-?\\d{1,3}(?:\\.\\d{3})*,\\d{1,2}|-?\\d+,\\d{1,2}|-?\\d+\\.\\d{1,2}|-?\\d{1,3}(?:\\.\\d{3})+|-?\\d{1,3}";
  function numbersFromString(s) {
    s = stripAmountNoise(s);
    var re = new RegExp("(?:^|[^\\d.,])(" + NUM_LOOSE + ")(?![\\d.,])", "g"), m, out = [];
    while ((m = re.exec(s))) { var v = parseLooseNumber(m[1]); if (v != null) out.push(v); }
    return out;
  }
  function onlyNumericLine(line) { return /^[\s\d.,€\-+()]+$/.test(String(line || "")); }
  function findAmountInLines(lines, patterns, skipRe) {
    for (var p = 0; p < patterns.length; p++) {
      var re = new RegExp(patterns[p], "i");
      for (var i = 0; i < lines.length; i++) {
        var line = lines[i];
        if (skipRe && skipRe.test(line)) continue;
        var m = re.exec(line);
        if (!m) continue;
        var after = line.slice(m.index + m[0].length);
        var nextLabel = /\b(?:netto|lordo|contributi|trattenute|ritenute|irpef|tfr|ferie|permessi|totale)\b/i.exec(after);
        if (nextLabel && nextLabel.index >= 0) after = after.slice(0, nextLabel.index);
        var amts = amountsFromString(after);
        if (!amts.length && i + 1 < lines.length && onlyNumericLine(lines[i + 1]) && !(skipRe && skipRe.test(lines[i + 1]))) amts = amountsFromString(lines[i + 1]);
        if (amts.length) return amts[amts.length - 1];
      }
    }
    return null;
  }
  function findNumberInLines(lines, patterns, opts) {
    opts = opts || {};
    for (var p = 0; p < patterns.length; p++) {
      var re = new RegExp(patterns[p], "i");
      for (var i = 0; i < lines.length; i++) {
        var line = lines[i];
        if (opts.skip && opts.skip.test(line)) continue;
        var m = re.exec(line);
        if (!m) continue;
        var after = line.slice(m.index + m[0].length);
        var nums = numbersFromString(after);
        if (!nums.length && i + 1 < lines.length && onlyNumericLine(lines[i + 1])) nums = numbersFromString(lines[i + 1]);
        nums = nums.filter(function (v) { return v != null && v >= 0 && v <= (opts.max || 400); });
        if (nums.length) return opts.pickLast ? nums[nums.length - 1] : nums[0];
      }
    }
    return null;
  }
  function extractPayslipPeriod(raw, fileName) {
    var lines = splitPayslipLines(raw);
    function ok(mm, yy) { return mm && mm >= 1 && mm <= 12 && yy && yy >= 2000 && yy <= 2100 ? { mese: mm, anno: yy } : null; }
    var monthsRe = "(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre|gen|feb|mar|apr|mag|giu|lug|ago|set|sett|ott|nov|dic)";
    var labelRe = /(?:periodo(?:\s+di\s+(?:paga|competenza))?|mese(?:\s+di\s+competenza)?|competenza|cedolino|busta\s+paga|paga\s+del\s+mese|retribuzione)/i;
    function scanLine(line, needLabel) {
      if (/presenze\s+mese|mese\s*\/\s*anno/i.test(line)) return null;
      if (needLabel && !labelRe.test(line)) return null;
      var mn = new RegExp("(?:^|[^a-z])" + monthsRe + "\\s*['’\\/\\-.]?\\s*((?:19|20)\\d{2})(?!\\d)", "i").exec(line);
      if (mn) { var r = ok(monthFromToken(mn[1]), parseInt(mn[2], 10)); if (r) return r; }
      var my = /(?:^|[^\d\/.\-])(0?[1-9]|1[0-2])[\/\-.]((?:19|20)\d{2})(?!\d)/.exec(line);
      if (my) { var r2 = ok(parseInt(my[1], 10), parseInt(my[2], 10)); if (r2) return r2; }
      var ym = /(?:^|[^\d\/.\-])((?:19|20)\d{2})[\/\-.](0?[1-9]|1[0-2])(?!\d)/.exec(line);
      if (ym) { var r3 = ok(parseInt(ym[2], 10), parseInt(ym[1], 10)); if (r3) return r3; }
      var dmy = /(\d{1,2})[\/.\-](\d{1,2})[\/.\-]((?:19|20)\d{2})/.exec(line);
      if (dmy) { var r4 = ok(parseInt(dmy[2], 10), parseInt(dmy[3], 10)); if (r4) return r4; }
      return null;
    }
    for (var i = 0; i < lines.length; i++) { var a = scanLine(lines[i], true); if (a) return a; }
    if (fileName) {
      var fn = String(fileName).replace(/[_\.]+/g, " ");
      var f1 = scanLine(fn, false); if (f1) return f1;
      var f2 = /(?:^|[^\d])(0?[1-9]|1[0-2])[\s\-_.]?((?:19|20)\d{2})(?!\d)/.exec(fn);
      if (f2) { var r5 = ok(parseInt(f2[1], 10), parseInt(f2[2], 10)); if (r5) return r5; }
    }
    for (var j = 0; j < lines.length; j++) { var b = scanLine(lines[j], false); if (b) return b; }
    return extractPeriod(raw, fileName);
  }
  function extractPayslipVoci(lines) {
    var out = [], seen = {};
    var voceRe = /(paga\s+base|retribuzione\s+base|minimo\s+tabellare|scatti|superminimo|indennit[aà]|straordinari[oa]?|festiv[oi]|notturn[oi]|premio|bonus|una\s+tantum|provvig|trasferta|rimborso|contribut|inps|irpef|addizional|detrazion|tfr|ferie|permess|\brol\b|conguaglio|acconto|anticip|trattenut|ritenut)/i;
    for (var li = 0; li < lines.length; li++) {
      var line = lines[li];
      if (!voceRe.test(line)) continue;
      if (/^tot(?:ale|\.)\b/i.test(line)) continue;
      if (/c\/ditta|a\s+carico\s+(?:azienda|datore)|contributi\s+azienda|imponibile/i.test(line)) continue;
      var firstAmtRe = new RegExp(AMT_TOKEN);
      var am = firstAmtRe.exec(line);
      var amts = am ? amountsFromString(line) : [];
      var desc = "";
      if (am && amts.length) {
        desc = line.slice(0, am.index).replace(/[\s:.\-]+$/g, "").replace(/^\d{1,4}\s+/, "").trim();
      } else if (li + 1 < lines.length && onlyNumericLine(lines[li + 1])) {
        amts = amountsFromString(lines[li + 1]);
        desc = line.replace(/[\s:.\-]+$/g, "").replace(/^\d{1,4}\s+/, "").trim();
      }
      if (!amts.length) continue;
      var amt = amts[amts.length - 1];
      if (!desc || desc.length < 2 || desc.length > 60) continue;
      var key = desc.toLowerCase() + "|" + amt;
      if (seen[key]) continue; seen[key] = 1;
      var tipo = "competenza";
      if (/contribut|inps|irpef|addizional|trattenut|ritenut/i.test(desc)) tipo = "trattenuta";
      if (/tfr|ferie|permess|\brol\b/i.test(desc)) tipo = "info";
      out.push({ descrizione: desc, importo: tipo === "trattenuta" ? -Math.abs(amt) : Math.abs(amt), tipo: tipo });
    }
    return out.slice(0, 30);
  }
  function tsNorm(s) { return String(s || "").replace(/\s+/g, " ").trim().toUpperCase(); }
  function tsAmount(s) { return parseItAmount(String(s || "").replace(/\s+/g, "")); }
  /* Cedolini TeamSystem ("Mod. Cedolino TS"): etichette e valori sono su righe
     diverse e allineati per colonna, quindi vanno letti con le coordinate x/y. */
  function parseTeamSystemLayout(pages, text, fileName) {
    var items = [];
    (pages || []).forEach(function (pg) {
      (pg.rows || []).forEach(function (row) {
        (row.items || []).forEach(function (it) {
          if (it.rot || !it.str || !String(it.str).trim()) return;
          items.push({ x: it.x, y: row.y, w: it.w || 0, str: it.str });
        });
      });
    });
    if (!items.length) return null;
    var allLabels = items.map(function (it) { return tsNorm(it.str); });
    var isTS = allLabels.indexOf("NETTO BUSTA") >= 0 && allLabels.indexOf("TOTALE LORDO") >= 0 &&
      allLabels.some(function (s) { return /^TOT\.?\s*CONTR\.?\s*SOC\.?$/.test(s); });
    if (!isTS) return null;
    items.sort(function (a, b) { return (b.y - a.y) || (a.x - b.x); });
    function labelsRight(y, x) {
      return items.filter(function (it) { return it.x < 410 && Math.abs(it.y - y) <= 5 && it.x > x + 0.5; })
        .sort(function (a, b) { return a.x - b.x; });
    }
    function valueFor(re) {
      var label = null;
      for (var i = 0; i < items.length; i++) {
        if (items[i].x < 410 && re.test(tsNorm(items[i].str))) { label = items[i]; break; }
      }
      if (!label) return null;
      var right = labelsRight(label.y, label.x);
      var nextX = right.length ? right[0].x : 410;
      var minX = label.x - 5, maxX = nextX - 2;
      if (maxX <= minX) maxX = Math.min(410, minX + 50);
      var lowerY = -Infinity;
      items.forEach(function (it) {
        if (it.x >= 410 || it === label) return;
        if (tsAmount(it.str) != null) return;
        if (Math.abs(it.x - label.x) <= 20 && it.y < label.y - 1 && it.y > lowerY) lowerY = it.y;
      });
      var cands = items.filter(function (it) {
        if (it.y >= label.y - 1 || it.y < label.y - 50) return false;
        if (it.y <= lowerY + 1) return false;
        if (it.x < minX || it.x >= maxX) return false;
        return tsAmount(it.str) != null;
      }).sort(function (a, b) { return b.y - a.y; });
      return cands.length ? tsAmount(cands[0].str) : null;
    }
    var monthNames = { GENNAIO: 1, FEBBRAIO: 2, MARZO: 3, APRILE: 4, MAGGIO: 5, GIUGNO: 6, LUGLIO: 7, AGOSTO: 8, SETTEMBRE: 9, OTTOBRE: 10, NOVEMBRE: 11, DICEMBRE: 12, "13A MENS.": 13, "13A MENS": 13, "13A MENSILITA'": 13, "13A MENSILITA": 13, TREDICESIMA: 13, "TREDICESIMA MENSILITA'": 13, "TREDICESIMA MENSILITA": 13 };
    var period = null;
    for (var mi = 0; mi < items.length && !period; mi++) {
      var mon = monthNames[tsNorm(items[mi].str)];
      if (!mon) continue;
      for (var yi = 0; yi < items.length; yi++) {
        var yy = items[yi];
        if (Math.abs(yy.y - items[mi].y) <= 2 && yy.x > items[mi].x && yy.x < items[mi].x + 90 && /^(?:19|20)\d{2}$/.test(yy.str.trim())) {
          period = { mese: mon, anno: parseInt(yy.str.trim(), 10) };
          break;
        }
      }
    }
    if (!period) period = extractPayslipPeriod(text, fileName);
    var warnings = [];
    var now = new Date(), mese, anno;
    if (period) { mese = period.mese; anno = period.anno; }
    else {
      mese = now.getMonth() + 1; anno = now.getFullYear();
      warnings.push("Periodo non riconosciuto: impostato " + (MESI_LABEL[mese] || "13a mensilità") + " " + anno + ".");
    }
    var lordo = valueFor(/^TOTALE LORDO$/);
    var contributi = valueFor(/^TOT\.?\s*CONTR\.?\s*SOC\.?$/);
    var irpef = valueFor(/^TOT\.?\s*TRAT\.?\s*IRPEF$/);
    var totTratt = valueFor(/^TOT\.?\s*TRATTENUTE$/);
    var netto = valueFor(/^NETTO BUSTA$/);
    var tfr = valueFor(/^TFR MESE$/);
    var ferie = valueFor(/^FERIE RES\.?$/);
    var permessi = valueFor(/^PERM\.?\s*RES\.?$/);
    var arrAttuale = valueFor(/^ARR\.?\s*ATTUALE$/);
    if (irpef == null) irpef = valueFor(/^IRPEF ERARIO$/);
    var trattenute = null;
    if (totTratt != null) {
      /* In TeamSystem TOT. TRATTENUTE comprende contributi, IRPEF e altre ritenute:
         lo separiamo per non contare due volte i contributi. */
      if (contributi != null && totTratt >= contributi - 0.01) trattenute = round2(totTratt - contributi);
      else trattenute = round2(totTratt);
    }
    lordo = lordo != null ? Math.abs(lordo) : null;
    netto = netto != null ? Math.abs(netto) : null;
    contributi = contributi != null ? Math.abs(contributi) : null;
    irpef = irpef != null ? Math.abs(irpef) : null;
    trattenute = trattenute != null ? Math.abs(trattenute) : null;
    tfr = tfr != null ? Math.abs(tfr) : null;
    if (lordo == null && netto == null) return null;
    if (contributi == null) { contributi = 0; warnings.push("Contributi non riconosciuti: impostati a 0, controlla la busta paga."); }
    if (trattenute == null) { trattenute = 0; if (!irpef) warnings.push("Trattenute non riconosciute: impostate a 0, controlla la busta paga."); }
    if (irpef == null) irpef = 0;
    if (tfr == null) tfr = 0;
    if (lordo != null && netto != null && netto > lordo + 0.01) warnings.push("Il netto rilevato supera il lordo: verifica i valori nel PDF.");
    var headerY = null, bottomY = null;
    items.forEach(function (it) {
      var n = tsNorm(it.str);
      if (n === "DESCRIZIONE" && it.x < 200 && (headerY == null || it.y > headerY)) headerY = it.y;
      if (n === "TOTALE LORDO" && it.x < 410) bottomY = it.y;
    });
    var trattX = null, statX = null;
    items.forEach(function (it) {
      if (headerY == null || Math.abs(it.y - headerY) > 2) return;
      var n = tsNorm(it.str);
      if (n === "TRATTENUTE") trattX = it.x;
      else if (n === "STATISTICHE") statX = it.x;
    });
    if (trattX == null) trattX = 299;
    if (statX == null) statX = 357;
    function colOf(it) {
      var re = it.x + (it.w || 0);
      if (re < trattX - 1) return "comp";
      if (re < statX - 1) return "tratt";
      return "stat";
    }
    var tableRows = [];
    if (headerY != null) {
      var groups = [];
      items.forEach(function (it) {
        if (it.x >= 410) return;
        if (it.y >= headerY - 2) return;
        if (bottomY != null && it.y <= bottomY + 8) return;
        var g = null;
        for (var gi = 0; gi < groups.length; gi++) if (Math.abs(groups[gi].y - it.y) <= 2) { g = groups[gi]; break; }
        if (!g) { g = { y: it.y, items: [] }; groups.push(g); }
        g.items.push(it);
      });
      groups.sort(function (a, b) { return b.y - a.y; });
      groups.forEach(function (g) { g.items.sort(function (a, b) { return a.x - b.x; }); tableRows.push(g); });
    }
    function rowDesc(row) {
      return row.items.filter(function (it) {
        return it.x >= 40 && it.x < 150 && !/^\s*\d+(?:[.,]\d+)?%\s*$/.test(it.str);
      }).map(function (it) { return it.str; }).join(" ").replace(/\s+/g, " ").trim();
    }
    function rowAmounts(row) {
      var cands = row.items.filter(function (it) {
        if (it.x < 240 || it.x >= 410) return false;
        if (it.str.indexOf("%") >= 0) return false;
        return tsAmount(it.str) != null;
      });
      cands = cands.filter(function (c) {
        var prev = row.items.filter(function (it) { return it.x < c.x && c.x - it.x < 28; }).sort(function (a, b) { return b.x - a.x; })[0];
        return !(prev && /^Res\s*:/i.test(prev.str));
      });
      return cands.map(function (it) { return { amt: tsAmount(it.str), col: colOf(it), str: it.str, x: it.x }; });
    }
    function rowAmount(row, preferComp) {
      var list = rowAmounts(row);
      if (!list.length) return null;
      if (preferComp) {
        var c = list.filter(function (v) { return v.col === "comp"; })[0];
        if (c) return c.amt;
      }
      return list[0].amt;
    }
    var strOre = null, strImp = null;
    tableRows.forEach(function (row) {
      var desc = rowDesc(row);
      if (!/STRAORD/i.test(desc)) return;
      if (strImp == null) { var amt = rowAmount(row, true); if (amt != null) strImp = Math.abs(amt); }
      if (strOre == null) {
        var qty = row.items.filter(function (it) { return it.x >= 150 && it.x < 189; })[0];
        if (qty) { var qv = tsAmount(qty.str); if (qv != null && qv >= 0 && qv <= 120) strOre = qv; }
      }
    });
    if (strOre == null && strImp != null) {
      var oreM = /straord[^\n]{0,80}?(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:ore|ora|h\b)/i.exec(String(text || "").replace(/\bfino\s+\d+(?:[.,]\d+)?\s*h\b/ig, " "));
      if (oreM) { var ov = numIt(oreM[1]); if (ov != null && ov <= 120) strOre = ov; }
    }
    var voci = [], seenVoci = {}, bonus = 0;
    tableRows.forEach(function (row) {
      var desc = rowDesc(row);
      if (!desc || desc.length < 2 || desc.length > 70) return;
      if (/^(COMPETENZE|TRATTENUTE|STATISTICHE|DESCRIZIONE|CODICE)$/i.test(desc)) return;
      var list = rowAmounts(row);
      if (!list.length) return;
      var pick = list[0];
      var amt = pick.amt;
      var tipo = pick.col === "tratt" ? "trattenuta" : (pick.col === "stat" ? "info" : "competenza");
      if (/TFR|QUOTA\s+TFR|FERIE|PERMESS|\bROL\b/i.test(desc)) tipo = "info";
      else if (/ULTERIORE\s+DETRAZ|INCREM\.?\s*ASSOG|INCREM\.?\s*MESI/i.test(desc)) tipo = "info";
      else if (/ADDIZ|TRATTENUT|RITENUT|IRPEF|CONTRIBUT|INPS|RATA\s+ADDIZ|ACCONTO|TRATT\.|COVELCO/i.test(desc)) tipo = "trattenuta";
      if (/^SOMMA\s+ART\.?\s*1\s+C\.?\s*4\s+L\.?\s*207\s*\/\s*24/i.test(desc) && pick.col === "comp") bonus += Math.abs(amt);
      var key = desc.toLowerCase() + "|" + amt;
      if (seenVoci[key]) return; seenVoci[key] = 1;
      voci.push({ descrizione: desc, importo: tipo === "trattenuta" ? -Math.abs(amt) : Math.abs(amt), tipo: tipo });
    });
    var extraNetto = round2(bonus + (arrAttuale != null ? arrAttuale : 0));
    if (lordo != null && netto != null && contributi != null && trattenute != null) {
      var diffEq = round2(lordo - contributi - trattenute + extraNetto - netto);
      if (Math.abs(diffEq) > Math.max(2, lordo * 0.02)) warnings.push("Lordo, contributi, trattenute e netto non tornano esattamente: controlla i valori estratti.");
    }
    var azienda = extractAzienda(text || "");
    return {
      mese: mese, anno: anno, lordo: lordo == null ? null : round2(lordo), netto: netto == null ? null : round2(netto),
      contributi: round2(contributi), trattenute: round2(trattenute), irpef: round2(irpef), tfr: round2(tfr),
      extraNetto: extraNetto,
      ferie: ferie == null ? 0 : ferie, permessi: permessi == null ? 0 : permessi,
      straordinarioOre: strOre == null ? 0 : strOre, straordinarioImporto: strImp == null ? 0 : round2(strImp),
      azienda: azienda, note: azienda || "", warnings: warnings, periodRecognized: !!period, voci: voci.slice(0, 30)
    };
  }
  function parsePayslipText(text, fileName, pages) {
    if (pages && pages.length) {
      var ts = parseTeamSystemLayout(pages, text, fileName);
      if (ts) return ts;
    }
    var raw = String(text || "").replace(/\r/g, "\n").replace(/\u00a0/g, " ");
    var lines = splitPayslipLines(raw);
    var flat = lines.join(" ");
    var warnings = [];
    var period = extractPayslipPeriod(raw, fileName);
    var now = new Date(), mese, anno;
    if (period) { mese = period.mese; anno = period.anno; }
    else {
      mese = now.getMonth() + 1; anno = now.getFullYear();
      warnings.push("Periodo non riconosciuto: impostato " + MESI_LABEL[mese] + " " + anno + ".");
    }
    function amountBy(patterns, skipRe) {
      var v = findAmountInLines(lines, patterns, skipRe);
      if (v == null) v = findAmountAfter(flat, patterns);
      return v;
    }
    var netto = amountBy(["netto\\s+(?:a\\s+pagare|in\\s+busta|busta|paga|spettante|mensile|dipendente|del\\s+mese|da\\s+pagare|totale|arrotondato)", "totale\\s+netto", "importo\\s+netto", "netto\\s*[:=]", "\\bnetto\\b"]);
    var lordo = amountBy(["totale\\s+competenze", "totale\\s+spettanze", "totale\\s+lordo", "totale\\s+retribuzione", "retribuzione\\s+lorda", "lordo\\s+(?:busta|paga|mensile|spettante|totale|retribuzione)", "competenze\\s+totali", "\\blordo\\b"]);
    var contributi = amountBy(["totale\\s+contributi", "contributi\\s+(?:previdenziali|inps|a\\s+carico|sociali|dipendente)", "oneri\\s+sociali", "ritenute?\\s+previdenziali", "\\bcontributi\\b", "\\binps\\b"], /c\/ditta|a\s+carico\s+(?:azienda|datore)|contributi\s+azienda/i);
    var irpef = amountBy(["ritenuta\\s+irpef", "imposta\\s+irpef", "irpef\\s+(?:netta|lorda|trattenuta|dipendente|mesile|mensile)?", "\\birpef\\b"], /imponibile/i);
    var trattenute = amountBy(["totale\\s+(?:delle\\s+)?trattenute", "totale\\s+(?:delle\\s+)?ritenute", "trattenute\\s+totali", "ritenute\\s+totali", "trattenute\\s+(?:fiscali|irpef|e\\s+altro)", "ritenute\\s+(?:fiscali|totali)", "\\btrattenute\\b", "\\britenute\\b"]);
    var tfr = amountBy(["tfr\\s+(?:maturato|quota|anno|mensile|azienda|netto|accantonato|lordo)", "quota\\s+tfr", "trattamento\\s+(?:di\\s+)?fine\\s+rapporto", "fondo\\s+tfr", "\\btfr\\b"]);
    netto = netto != null ? Math.abs(netto) : null;
    lordo = lordo != null ? Math.abs(lordo) : null;
    contributi = contributi != null ? Math.abs(contributi) : null;
    trattenute = trattenute != null ? Math.abs(trattenute) : null;
    irpef = irpef != null ? Math.abs(irpef) : null;
    tfr = tfr != null ? Math.abs(tfr) : null;

    if (trattenute == null && lordo != null && netto != null) {
      var derivedT = round2(lordo - (contributi || 0) - netto);
      if (derivedT >= -0.05) trattenute = Math.max(0, derivedT);
    }
    if (contributi == null && lordo != null && netto != null && trattenute != null) {
      var derivedC = round2(lordo - netto - trattenute);
      if (derivedC >= -0.05) contributi = Math.max(0, derivedC);
    }
    if (netto == null && lordo != null) {
      netto = round2(Math.max(0, lordo - (contributi || 0) - (trattenute || 0)));
      warnings.push("Netto non trovato: calcolato da lordo, contributi e trattenute.");
    }
    if (lordo == null && netto != null) {
      lordo = round2(netto + (contributi || 0) + (trattenute || 0));
      warnings.push("Lordo non trovato: ricostruito da netto, contributi e trattenute.");
    }
    if (lordo == null && netto == null) return null;
    if (contributi == null) { contributi = 0; warnings.push("Contributi non riconosciuti: impostati a 0, controlla la busta paga."); }
    if (trattenute == null) { trattenute = 0; if (!irpef) warnings.push("Trattenute non riconosciute: impostate a 0, controlla la busta paga."); }
    if (irpef == null) irpef = 0;
    if (tfr == null) tfr = 0;
    if (lordo != null && netto != null && netto > lordo + 0.01) warnings.push("Il netto rilevato supera il lordo: verifica i valori nel PDF.");
    if (lordo != null && netto != null && contributi != null && trattenute != null) {
      var diffEq = round2(lordo - contributi - trattenute - netto);
      if (Math.abs(diffEq) > Math.max(2, lordo * 0.02)) warnings.push("Lordo, contributi, trattenute e netto non tornano esattamente: controlla i valori estratti.");
    }

    var ferieExplicit = ["ferie\\s+(?:residu\\w*|rimanent\\w*|da\\s+godere)", "(?:residu\\w*|rimanenz\\w*|saldo)\\s+(?:ferie|giorni\\s+ferie)", "ferie[^\\n]{0,30}?(?:residu\\w*|rimanent\\w*)"];
    var ferie = findNumberInLines(lines, ferieExplicit, { max: 365 });
    if (ferie == null) ferie = findNumberInLines(lines, ["\\bferie\\b"], { max: 365, pickLast: true });
    if (ferie == null) ferie = findNumberAfter(flat, ["ferie\\s+(?:residu\\w*|residuo|rimanent\\w*|spettant\\w*|da\\s+godere)", "(?:residu\\w*|saldo|rimanenz\\w*)\\s+(?:ferie|giorni\\s+ferie)", "\\bferie\\b"], 26);
    var permessiExplicit = ["permess[oi]\\s+(?:residu\\w*|rimanent\\w*)", "(?:residu\\w*|rimanenz\\w*|saldo)\\s+(?:permess[oi]|ore\\s+permess[oi])", "permess[oi][^\\n]{0,30}?(?:residu\\w*|rimanent\\w*)"];
    var permessi = findNumberInLines(lines, permessiExplicit, { max: 500 });
    if (permessi == null) permessi = findNumberInLines(lines, ["\\bpermess[oi]\\b", "ore\\s+permess[oi]"], { max: 500, pickLast: true });
    if (permessi == null) permessi = findNumberAfter(flat, ["permess[oi]\\s+(?:residu\\w*|rimanent\\w*|spettant\\w*)", "(?:residu\\w*|saldo|rimanenz\\w*)\\s+(?:permess[oi]|ore\\s+permess[oi])", "\\bpermess[oi]\\b"], 26);

    var strOre = null, strImp = null;
    var strLines = lines.filter(function (l) { return /straordinari[oa]?|straord\./i.test(l); });
    strLines.forEach(function (line) {
      if (strOre == null) {
        var lineForOre = line.replace(/\bfino\s+\d+(?:[.,]\d+)?\s*h\b/ig, " ");
        var om = /(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:ore|ora|h\b)/i.exec(lineForOre) || /ore\s*[:=]?\s*(\d{1,3}(?:[.,]\d{1,2})?)/i.exec(lineForOre);
        if (om) { var ov = numIt(om[1]); if (ov != null && ov <= 120) strOre = ov; }
      }
      if (strImp == null) {
        var am = amountsFromString(line);
        if (am.length >= 2 && am[0] <= 120 && am[1] !== am[0]) {
          if (strOre == null) strOre = am[0];
          strImp = Math.abs(am[1]);
        } else if (am.length) {
          strImp = Math.abs(am[am.length - 1]);
          if (strOre == null && am.length === 1) {
            var before = line.slice(0, line.search(new RegExp(AMT_TOKEN)));
            var nums = numbersFromString(before).filter(function (v) { return v > 0 && v <= 120; });
            if (nums.length) strOre = nums[nums.length - 1];
          }
        }
      }
    });
    if (strOre == null) {
      var oreBefore = /ore\s+(?:di\s+)?straordinari[oa]?[^\d]{0,14}?(\d{1,3}(?:[.,]\d{1,2})?)/i.exec(flat);
      if (oreBefore) { var ov2 = numIt(oreBefore[1]); if (ov2 != null && ov2 <= 120) strOre = ov2; }
    }
    if (strImp == null && strOre != null) {
      var am2 = findAmountAfter(flat, ["straordinari[oa]?"]);
      if (am2 != null) strImp = Math.abs(am2);
    }

    var azienda = extractAzienda(raw);
    var voci = extractPayslipVoci(lines);
    return {
      mese: mese, anno: anno, lordo: lordo == null ? null : round2(lordo), netto: netto == null ? null : round2(netto),
      contributi: round2(contributi), trattenute: round2(trattenute), irpef: round2(irpef), tfr: round2(tfr),
      ferie: ferie == null ? 0 : ferie, permessi: permessi == null ? 0 : permessi,
      straordinarioOre: strOre == null ? 0 : strOre, straordinarioImporto: strImp == null ? 0 : round2(strImp),
      azienda: azienda, note: azienda || "", warnings: warnings, periodRecognized: !!period, voci: voci
    };
  }
  async function analyzePayslip(file) {
    if (!file) throw new Error("Seleziona un PDF.");
    var isPdf = /pdf/i.test(file.type || "") || /\.pdf$/i.test(file.name || "");
    if (!isPdf) throw new Error("Carica la busta paga in formato PDF (per foto o altri formati usa l'inserimento manuale).");
    var att = await processAttachment(file);
    var extracted = await extractPdfWithLayout(file);
    var text = extracted.text || "";
    if (!text || text.replace(/\s+/g, "").length < 24) {
      return { ok: false, att: att, text: text || "", parsed: null, reason: "no-text", message: "Il PDF non contiene testo selezionabile (probabile scansione o immagine). Scarica il cedolino originale in PDF dall'azienda/INPS oppure inserisci i dati manualmente." };
    }
    var parsed = parsePayslipText(text, file.name || "", extracted.pages || []);
    if (!parsed || (parsed.lordo == null && parsed.netto == null)) {
      return { ok: false, att: att, text: text, parsed: parsed || null, reason: "no-data", message: "Ho letto il testo del PDF ma non ho trovato lordo e netto con etichette riconoscibili. Controlla il cedolino o compila i campi manualmente." };
    }
    return { ok: true, att: att, text: text, parsed: parsed };
  }

  /* ============================ ANALISI DOCUMENTI PER TUTTE LE SEZIONI ============================ */
  function spacedName(fileName) {
    return String(fileName || "").replace(/\.[^.]+$/, "").replace(/[_\-]+/g, " ").replace(/\s+/g, " ").trim();
  }
  function cleanTitle(fileName) {
    var s = spacedName(fileName);
    if (!s) return "";
    s = s.replace(/\b(ape|f24|cu|imu|tari|irpef|iva|inps|asl|spid|cin|iban|piva|pec)\b/gi, function (m) { return m.toUpperCase(); });
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  function prettifyLabel(s) {
    s = String(s || "").replace(/\s+/g, " ").trim();
    if (!s) return "";
    if (s === s.toUpperCase() && /[A-ZÀ-Ù]/.test(s)) {
      s = s.toLowerCase().replace(/(^|[\s\(\[\/—–-])([a-zàèéìòù])/g, function (_, a, b) { return a + b.toUpperCase(); });
    }
    return s;
  }
  function flatText(text) { return String(text || "").replace(/\r/g, " ").replace(/\s+/g, " ").trim(); }
  function sourceOf(text, fileName) { return String(text || "") + "\n" + spacedName(fileName) + "\n"; }
  function isGenericFileTitle(t) {
    return /^(img|image|photo|foto|scan|scansione|file|documento|doc|pdf|nuovo|new|whatsapp)[\s\d\-_]*$/i.test(String(t || "").trim());
  }
  function findLabelValue(text, labels, maxLen) {
    maxLen = maxLen || 80;
    var list = labels.join("|");
    var lines = String(text || "").split(/\n+/);
    var re = new RegExp("^\\s*(?:" + list + ")\\s*[:\\-–—]\\s*(.+?)\\s*$", "i");
    for (var i = 0; i < lines.length; i++) {
      var m = re.exec(lines[i]);
      if (m) { var v = m[1].replace(/\s{2,}/g, " ").trim(); if (v && v.length <= maxLen) return v; }
    }
    var flat = flatText(text);
    var re2 = new RegExp("(?:^|[\\s;|])(" + list + ")\\s*[:\\-–—]\\s*([^;|\\n]{2," + maxLen + "})", "i");
    var m2 = re2.exec(flat);
    if (m2) return m2[2].replace(/\s{2,}/g, " ").trim();
    return "";
  }
  var GENERIC_LINES = /^(scontrino|fattura|ricevuta|bolletta|documento|pagina\s*\d|pag\.?\s*\d|totale|subtotale|iva|importo|data|euro|€|www\.|tel\.?\b|p\.?\s*iva|partita iva|iban|intestatario|cliente|descrizione|quantit[àa]|prezzo|unit[àa])\b/i;
  function meaningfulLines(text) {
    return String(text || "").split(/\n+/).map(function (l) { return l.replace(/\s+/g, " ").trim(); }).filter(function (l) {
      if (l.length < 3 || !/[a-zàèéìòù]/i.test(l)) return false;
      return !GENERIC_LINES.test(l);
    });
  }
  function absNum(v) { return v == null ? null : Math.abs(v); }
  function largestAmount(text) {
    var flat = flatText(text), re = new RegExp(AMT_TOKEN, "g"), m, best = null;
    while ((m = re.exec(flat))) {
      var after = flat.slice(m.index + m[0].length);
      if (/^\s*[%‰]/.test(after)) continue;
      if (/^\s*(?:kwh|smc|m3|m³|mc|kg|litri|km|ore|h\b|giorni|mesi|pezzi|pz)\b/i.test(after)) continue;
      var v = parseItAmount(m[0]);
      if (v != null && (best == null || Math.abs(v) > Math.abs(best))) best = v;
    }
    return best;
  }
  function pickAmount(flat, patterns) {
    var v = findAmountAfter(flat, patterns);
    if (v == null) v = largestAmount(flat);
    return absNum(v);
  }
  function extractAnyDate(text, labels) {
    var flat = flatText(text);
    var list = (labels && labels.length ? labels : ["data"]).join("|");
    var tail = "\\s*(?::|\\-|–|—|il|del|entro\\s+il|entro)?\\s*";
    var re = new RegExp("(?:^|[^a-z])(" + list + ")" + tail + "(\\d{1,2})[\\/\\-.](\\d{1,2})[\\/\\-.](\\d{4}|\\d{2})\\b", "i");
    var m = re.exec(flat);
    if (m) { var a = toISO(m[4], m[3], m[2]); if (a) return a; }
    var re2 = new RegExp("(?:^|[^a-z])(" + list + ")" + tail + "((?:19|20)\\d{2})[\\/\\-.](\\d{1,2})[\\/\\-.](\\d{1,2})\\b", "i");
    var m2 = re2.exec(flat);
    if (m2) { var b = toISO(m2[2], m2[3], m2[4]); if (b) return b; }
    var re3 = new RegExp("(?:^|[^a-z])(" + list + ")" + tail + "(\\d{1,2})\\s+(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre|gen|feb|mar|apr|mag|giu|lug|ago|set|sett|ott|nov|dic)\\s+((?:19|20)\\d{2})\\b", "i");
    var m3 = re3.exec(flat);
    if (m3) { var c = toISO(m3[4], monthFromToken(m3[3]), m3[2]); if (c) return c; }
    return "";
  }
  var EMIT_LABELS = ["data\\s+(?:di\\s+)?emissione", "data\\s+documento", "data\\s+bolletta", "data\\s+fattura", "data\\s+acquisto", "data\\s+visita", "data\\s+esame", "data\\s+referto", "data\\s+intervento", "data\\s+operazione", "data\\s+contabile", "data\\s+valuta", "data\\s+transazione", "data\\s+registrazione", "data\\s+pagamento", "emessa\\s+il", "emesso\\s+il", "fattura\\s+datata", "fattura\\s+del", "scontrino\\s+del", "ricevuta\\s+del", "emissione", "\\bdata\\b"];
  var SCAD_LABELS = ["prossima\\s+scadenza", "prossimo\\s+intervento", "data\\s+scadenza", "scadenza", "scade", "scad\\.", "valido\\s+fino", "valida\\s+fino", "entro\\s+il", "termine", "rinnovo", "richiamo", "pagamento", "versamento", "consegna"];
  function extractEmissionDate(text) { return extractAnyDate(text, EMIT_LABELS); }
  function extractScadenzaDate(text) { return extractAnyDate(text, SCAD_LABELS); }
  function extractTime(text) {
    var flat = flatText(text);
    var m = /(?:ore|ora|h\.?)\s*(\d{1,2})[:.](\d{2})\b/i.exec(flat) || /\b([01]?\d|2[0-3]):([0-5]\d)\b/.exec(flat);
    if (!m) return "";
    var hh = parseInt(m[1], 10), mm = parseInt(m[2], 10);
    if (hh > 23 || mm > 59) return "";
    return String(hh).padStart(2, "0") + ":" + String(mm).padStart(2, "0");
  }
  function firstPastDate(det) {
    var past = (det.dates || []).filter(function (d) { return d.iso <= U.todayISO(); }).sort(function (a, b) { return (a.index || 0) - (b.index || 0); });
    return past.length ? past[0].iso : "";
  }
  function extractTaxYear(text, fileName) {
    var src = String(text || "") + " " + spacedName(fileName);
    var m = /anno\s*(?:d(?:i|el)?\s*['’]?\s*)?(?:imposta|fiscale|di\s+riferimento|di\s+competenza|reddito)?[^\d]{0,16}((?:19|20)\d{2})/i.exec(src);
    if (m) return parseInt(m[1], 10);
    var m2 = /(?:modello\s*)?(?:730|red|cu|f24)\s*[\/\-]?\s*((?:19|20)\d{2})\b/i.exec(src);
    if (m2) return parseInt(m2[1], 10);
    var m3 = /(?:dichiarazione(?:\s+dei)?\s+redditi|redditi)\s*(?:anno\s*)?((?:19|20)\d{2})/i.exec(src);
    if (m3) return parseInt(m3[1], 10);
    var years = src.match(/\b(?:19|20)\d{2}\b/g) || [], cur = new Date().getFullYear(), best = null;
    years.forEach(function (y) { y = parseInt(y, 10); if (y >= 1990 && y <= cur + 1 && (best == null || y > best)) best = y; });
    return best;
  }
  var PRODUCT_RULES = [
    ["Robot aspirapolvere", "Casa", /robot\s+aspirapolvere|roomba|roborock/],
    ["Aspirapolvere", "Elettrodomestici", /aspirapolvere|scopa\s+elettrica/],
    ["Lavatrice", "Elettrodomestici", /lavatrice|lavatric/],
    ["Lavastoviglie", "Elettrodomestici", /lavastoviglie/],
    ["Frigorifero", "Elettrodomestici", /frigorifero|frigo\b|fridge/],
    ["Forno", "Elettrodomestici", /forno\b|forno\s+elettrico/],
    ["Condizionatore", "Elettrodomestici", /condizionator|climatizzator/],
    ["Friggitrice ad aria", "Casa", /friggitrice|airfryer|air\s+fryer/],
    ["Macchina del caffè", "Casa", /macchina\s+(?:del\s+)?caff|espresso|nespresso|bimby/],
    ["Televisore", "Elettronica", /televisore|\btv\b|smart\s+tv/],
    ["Cuffie", "Elettronica", /cuffie|auricolari|headphone/],
    ["Smartphone", "Telefonia", /smartphone|iphone|galaxy|telefono/],
    ["Tablet", "Informatica", /tablet|ipad/],
    ["Computer portatile", "Informatica", /notebook|portatile|laptop|macbook|computer/],
    ["Monitor", "Informatica", /monitor\b|schermo/],
    ["Bicicletta", "Sport", /bicicletta|bici\b|e-bike|ebike/],
    ["Monopattino", "Sport", /monopattino|scooter/],
    ["Pneumatici", "Auto e moto", /pneumatic|gomme|tires/],
    ["Zaino", "Sport", /zaino|valigia/]
  ];
  var BRAND_RE = /\b(samsung|apple|philips|bosch|lg|sony|dyson|roborock|xiaomi|huawei|honor|oppo|realme|motorola|hp|dell|lenovo|asus|acer|msi|indesit|whirlpool|electrolux|zanussi|candy|haier|hisense|tcl|garmin|jbl|bose|marshall|nintendo|playstation|xbox|tefal|delonghi|de'?longhi|nespresso|gaggia|bialetti|iberna|smeg|beko|ariston|miele|siemens|aeg|decathlon|nike|adidas|puma)\b/i;
  function stripCorp(s) {
    return String(s || "").replace(/\s+(?:s\.?r\.?l\.?s?|s\.?p\.?a\.?|s\.?a\.?s\.?|s\.?n\.?c\.?|s\.?a\.?|srl|spa|sas|snc)\b\.?/gi, "").replace(/[.,;]+$/, "").trim();
  }
  function guessMerchant(text, fileName) {
    var lines = meaningfulLines(text);
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i];
      if (/\b(s\.?r\.?l\.?|s\.?p\.?a\.?|supermercato|market|store|mediaworld|unieuro|euronics|trony|expert|esselunga|coop|conad|carrefour|lidl|eurospin|pam|bennet|iper|ikea|decathlon|zalando)\b/i.test(l) && l.length <= 50) return prettifyLabel(stripCorp(l));
    }
    var fn = spacedName(fileName);
    var known = /(mediaworld|unieuro|euronics|trony|expert|amazon|ikea|decathlon|apple\s+store|esselunga|coop|conad|carrefour|lidl|eurospin|pam|bennet|iper|zalando|enel|eni|acea|a2a|hera|iren|tim|vodafone|windtre|fastweb)/i.exec(fn);
    if (known) return prettifyLabel(known[1]);
    return "";
  }
  function parseGenericText(text, fileName) {
    var src = sourceOf(text, fileName);
    var det = detectDateInfo(src);
    var guess = guessDocumentInfo(text, fileName);
    var canonical = { "Carta d'identità": "Carta d'identità", "Passaporto": "Passaporto", "Patente di guida": "Patente di guida", "Tessera sanitaria": "Tessera sanitaria", "Codice fiscale": "Codice fiscale", "Busta paga": "Busta paga", "Modello 730": "Modello 730", "Certificazione Unica (CU)": "Certificazione Unica", "Modello F24": "Modello F24", "Bolletta": "Bolletta", "Contratto": "Contratto", "Certificato": "Certificato", "Referto": "Referto", "Ricevuta / Fattura": "Ricevuta/Fattura", "Polizza": "Polizza" };
    var tipMap = { "Ricevuta / Fattura": "Ricevuta/Fattura", "Bolletta": "Ricevuta/Fattura", "Modello 730": "Certificato", "Certificazione Unica (CU)": "Certificato", "Modello F24": "Ricevuta/Fattura" };
    var tip = tipMap[guess.tipologia] || guess.tipologia;
    var docs = ["Carta d'identità", "Passaporto", "Patente di guida", "Tessera sanitaria", "Codice fiscale", "Certificato", "Contratto", "Delega", "Polizza", "Ricevuta/Fattura", "Busta paga", "Referto", "Altro"];
    if (docs.indexOf(tip) < 0) tip = "Altro";
    var explicit = findLabelValue(text, ["titolo", "nome\\s+documento", "documento", "oggetto"], 70);
    var fnTitle = cleanTitle(fileName);
    var title = explicit ? prettifyLabel(explicit) : "";
    if (!title) {
      if (isGenericFileTitle(fnTitle)) title = canonical[guess.tipologia] || "Documento";
      else if (guess.tipologia !== "Altro") {
        title = /bolletta|contratto|polizza|ricevuta|fattura|delega|referto|certificat|patente|carta|passaport|tesser/i.test(fnTitle) ? fnTitle : (canonical[guess.tipologia] || fnTitle);
      } else title = fnTitle || "Documento";
    }
    var ente = guess.ente || findLabelValue(text, ["ente(?:\\s+emittente)?", "rilasciato\\s+da", "emesso\\s+da", "autorit[àa]"], 60) || "";
    var dataEmissione = det.dataEmissione || "";
    var dataScadenza = det.scadenza || "";
    var note = findLabelValue(text, ["note"], 160);
    var ok = String(text || "").trim().length >= 12 || guess.tipologia !== "Altro" || !!det.scadenza || !isGenericFileTitle(fnTitle);
    return { nome: title, tipologia: tip, ente: ente, dataEmissione: dataEmissione, dataScadenza: dataScadenza, note: note || "", ok: ok, message: ok ? "" : "Non sono riuscito a riconoscere il documento dal file.", warnings: [] };
  }
  function taxTitle(tipo, anno, text, fileName) {
    var explicit = findLabelValue(text, ["titolo", "oggetto", "descrizione"], 70);
    var fl = meaningfulLines(text).filter(function (l) { return /(730|certificazione|f24|modello|redditi|ricevuta|spese|detraibili)/i.test(l) && l.length <= 64; })[0];
    if (tipo === "Modello 730") return "Modello 730" + (anno ? "/" + anno : "");
    if (tipo === "Certificazione Unica (CU)") return "Certificazione Unica" + (anno ? " " + anno : "");
    if (tipo === "Modello F24") {
      if (fl && /f24/i.test(fl) && fl.replace(/modello\s*f24[\s\/\-]*\d*/i, "").trim().length > 3) return prettifyLabel(fl);
      return "Modello F24" + (anno ? " " + anno : "");
    }
    if (explicit) return prettifyLabel(explicit);
    if (fl) return prettifyLabel(fl);
    var fn = cleanTitle(fileName);
    if (fn && !isGenericFileTitle(fn)) return fn;
    return tipo + (anno ? " " + anno : "");
  }
  function parseTaxDocText(text, fileName) {
    var src = sourceOf(text, fileName), norm = U.norm(src);
    var flat = flatText(text), fflat = flatText(text + " " + spacedName(fileName));
    var det = detectDateInfo(src);
    var tipo = "Altro", confident = false;
    if (/modello\s*730|\b730\b/.test(norm)) { tipo = "Modello 730"; confident = true; }
    else if (/certificazione\s+unica|\bcu\b|c\.\s*u\./.test(norm)) { tipo = "Certificazione Unica (CU)"; confident = true; }
    else if (/f24/.test(norm)) { tipo = "Modello F24"; confident = true; }
    else if (/spese\s+(?:detraibili|deducibili|sanitarie|mediche)|oneri\s+detraibili|detrazion/.test(norm)) { tipo = "Spese detraibili/deducibili"; confident = true; }
    else if (/ricevuta|quietanza|versamento/.test(norm)) { tipo = "Ricevuta"; confident = true; }
    var year = extractTaxYear(text, fileName);
    var isF24 = tipo === "Modello F24";
    var data = extractEmissionDate(text) || det.dataEmissione || firstPastDate(det) || U.todayISO();
    var anno = year || Number(data.slice(0, 4)) || (new Date().getFullYear() - 1);
    var reddito = absNum(findAmountAfter(flat, ["reddito\\s+(?:complessivo|lordo|imponibile|dichiarato|totale|da\\s+lavoro|di\\s+lavoro|percepito)", "totale\\s+redditi", "redditi\\s+(?:complessivi|totali|da\\s+lavoro|di\\s+lavoro)", "imponibile\\s+(?:fiscale|irpef)", "\\breddito\\b"]));
    var imposte, rimb, deb, rimborso;
    if (isF24) {
      imposte = absNum(findAmountAfter(flat, ["saldo\\s+a\\s+debito", "importo\\s+(?:a\\s+debito|da\\s+versare|dovuto|da\\s+pagare)", "totale\\s+(?:da\\s+versare|dovuto|a\\s+debito|f24)", "totale\\s*[:=]", "\\bimporto\\b"]));
      rimb = absNum(findAmountAfter(flat, ["rimborso\\s+(?:irpef|spettante|d\\s*imposta|a\\s+favore)?", "saldo\\s+a\\s+credito", "credito\\s+(?:irpef|d\\s*imposta|spettante)?", "a\\s+credito"]));
      rimborso = rimb;
    } else {
      imposte = absNum(findAmountAfter(flat, ["imposta\\s+(?:netta|lorda|dovuta|versata|sostitutiva|a\\s+debito)", "irpef\\s+(?:netta|lorda|dovuta|versata|trattenuta)?", "imposte\\s+(?:versate|dichiarate|totali|nette|lorde)", "totale\\s+imposte", "\\bimposte\\b", "\\birpef\\b"]));
      rimb = absNum(findAmountAfter(flat, ["rimborso\\s+(?:irpef|spettante|d\\s*imposta|a\\s+favore)?", "saldo\\s+a\\s+credito", "credito\\s+(?:irpef|d\\s*imposta|spettante)?", "a\\s+credito"]));
      deb = absNum(findAmountAfter(flat, ["saldo\\s+a\\s+debito", "debito\\s+(?:irpef|d\\s*imposta|fiscale|residuo)?", "importo\\s+a\\s+debito", "a\\s+debito", "da\\s+versare"]));
      rimborso = rimb != null ? rimb : deb != null ? -deb : null;
    }
    var spese = absNum(findAmountAfter(flat, ["spese\\s+(?:detraibili|deducibili|sanitarie|mediche)", "oneri\\s+(?:detraibili|deducibili)", "totale\\s+spese", "detrazioni?", "spese"]));
    var scadenza = extractScadenzaDate(text) || det.scadenza || "";
    var titolo = taxTitle(tipo, anno, text, fileName);
    var note = findLabelValue(text, ["note"], 160);
    var ok = confident || String(text || "").trim().length >= 24;
    return { anno: anno, tipo: tipo, titolo: titolo, data: data, scadenza: scadenza, reddito: reddito, imposte: imposte, rimborso: rimborso, speseDetraibili: spese, note: note || "",
      ok: ok, confident: confident, message: ok ? "" : "Non sono riuscito a riconoscere il documento fiscale dal file (né dal nome).", warnings: ok && tipo === "Altro" ? ["Tipo di documento fiscale non riconosciuto: controlla il campo Tipo."] : [] };
  }
  function extractConsumo(text, tipo) {
    var flat = flatText(text);
    var defUnit = tipo === "Luce" ? "kWh" : tipo === "Gas" ? "Smc" : tipo === "Acqua" ? "m³" : "";
    var m = /(\d{1,4}(?:[.,]\d{1,2})?)\s*(kwh|smc|m³|m3|mc)\b/i.exec(flat);
    if (m) {
      var v = numIt(m[1]);
      if (v != null && v < 100000) return { consumo: v, unita: /kwh/i.test(m[2]) ? "kWh" : /smc/i.test(m[2]) ? "Smc" : "m³" };
    }
    var km = /(?:consum[oi]|energia\s+consumata|utilizzo|prelievo|quantit[àa])[^\d]{0,24}(\d{1,4}(?:[.,]\d{1,2})?)/i.exec(flat);
    if (km) { var v2 = numIt(km[1]); if (v2 != null && v2 < 100000) return { consumo: v2, unita: defUnit }; }
    return { consumo: null, unita: defUnit };
  }
  function parseBillText(text, fileName) {
    var src = sourceOf(text, fileName), norm = U.norm(src);
    var flat = flatText(text);
    var det = detectDateInfo(src);
    var tipo = "Altro", confident = false;
    if (/luce|elettric|energia/.test(norm)) { tipo = "Luce"; confident = true; }
    else if (/gas|metano/.test(norm)) { tipo = "Gas"; confident = true; }
    else if (/acqua|idric|depurat/.test(norm)) { tipo = "Acqua"; confident = true; }
    else if (/condomin/.test(norm)) { tipo = "Condominio"; confident = true; }
    else if (/internet|wifi|fibra|adsl|telefon|\btim\b|vodafone|fastweb|iliad|wind|tiscali/.test(norm)) { tipo = "Internet"; confident = true; }
    else if (/tari|rifiut|nettezza|igiene\s+urbana/.test(norm)) { tipo = "TARI"; confident = true; }
    var period = extractPeriod(text, fileName);
    var data = extractEmissionDate(text) || det.dataEmissione || firstPastDate(det) || "";
    if (!data && period) data = period.anno + "-" + String(period.mese).padStart(2, "0") + "-01";
    if (!data) data = U.todayISO();
    var periodo = period ? period.anno + "-" + String(period.mese).padStart(2, "0") : U.monthKey(data);
    var importo = pickAmount(flat, ["totale\\s+(?:da\\s+pagare|bolletta|fattura|dovuto|euro|importo|complessivo|a\\s+pagare)", "importo\\s+(?:totale|da\\s+pagare|bolletta|fattura|dovuto|addebitato)", "totale\\s*[:=]", "totale\\s+(?:euro|€)", "\\btotale\\b", "\\bimporto\\b"]);
    var q = extractConsumo(text, tipo);
    var scadenza = extractScadenzaDate(text) || det.scadenza || "";
    var ok = importo != null && (String(text || "").trim().length >= 10 || confident);
    var warnings = [];
    if (ok && tipo === "Altro") warnings.push("Tipo utenza non riconosciuto: controlla il campo Tipo.");
    return { propertyId: "", tipo: tipo, periodo: periodo, data: data, importo: importo, consumo: q.consumo, unita: q.unita || "", scadenza: scadenza, pagato: false, note: "",
      ok: ok, confident: confident, message: ok ? "" : "Non sono riuscito a riconoscere l'importo della bolletta.", warnings: warnings };
  }
  function parseReceiptText(text, fileName) {
    var src = sourceOf(text, fileName), norm = U.norm(src);
    var flat = flatText(text);
    var det = detectDateInfo(src);
    var prodRule = null;
    for (var i = 0; i < PRODUCT_RULES.length; i++) if (PRODUCT_RULES[i][2].test(norm)) { prodRule = PRODUCT_RULES[i]; break; }
    var nome = findLabelValue(text, ["prodotto", "articolo", "descrizione", "bene"], 70);
    if (nome) nome = prettifyLabel(nome);
    if (!nome && prodRule) nome = prodRule[0];
    if (!nome) {
      var cand = meaningfulLines(text).filter(function (l) { return l.length <= 60 && /(lavatrice|lavastoviglie|frigorifero|forno|condizionatore|televisore|notebook|computer|tablet|smartphone|cuffie|monitor|bici|scooter|zaino|prodotto|articolo|modello|elettrodomestico|aspirapolvere|friggitrice|tv)\b/i.test(l); })[0];
      if (cand) nome = prettifyLabel(cand);
    }
    if (!nome) nome = isGenericFileTitle(cleanTitle(fileName)) ? (prodRule ? prodRule[0] : "Prodotto") : cleanTitle(fileName);
    var marca = findLabelValue(text, ["marca", "produttore"], 40);
    if (!marca) { var bm = BRAND_RE.exec(flat + " " + spacedName(fileName)); if (bm) marca = prettifyLabel(bm[1]); }
    else marca = prettifyLabel(marca);
    var modello = findLabelValue(text, ["modello", "codice\\s+modello", "codice\\s+articolo"], 40);
    if (modello) modello = prettifyLabel(modello);
    var categoria = prodRule ? prodRule[1] : "Altro";
    var dataAcquisto = extractEmissionDate(text) || det.dataEmissione || firstPastDate(det) || U.todayISO();
    var prezzo = pickAmount(flat, ["totale\\s+(?:da\\s+pagare|corrispettivo|scontrino|fattura|euro|importo|complessivo|a\\s+pagare)", "importo\\s+(?:totale|pagato|dovuto)", "totale\\s*[:=]", "\\btotale\\b", "\\bprezzo\\b"]);
    var negozio = findLabelValue(text, ["negozio", "esercente", "fornitore", "venditore", "insegna"], 50);
    negozio = negozio ? prettifyLabel(negozio) : guessMerchant(text, fileName);
    var mesi = null;
    var gm = /garanzia[^\d]{0,24}(\d{1,2})\s*(?:mesi|mese)\b/i.exec(flat) || /(\d{1,2})\s*mesi\s+di\s+garanzia/i.exec(flat);
    if (gm) { var mm = parseInt(gm[1], 10); if (mm >= 1 && mm <= 120) mesi = mm; }
    var scad = extractAnyDate(text, ["scadenza\\s+garanzia", "garanzia\\s+fino\\s+al", "valido\\s+fino", "valid[ao]\\s+fino\\s+al", "scadenza", "scade"]) || det.scadenza || "";
    if (mesi == null) mesi = scad ? Math.max(1, U.monthsBetween(dataAcquisto, scad)) : 24;
    if (!scad && dataAcquisto) scad = U.addMonthsISO(dataAcquisto, mesi);
    var note = findLabelValue(text, ["note"], 120);
    var ok = prezzo != null && (String(text || "").trim().length >= 10 || !!prodRule);
    var warnings = [];
    if (ok && categoria === "Altro") warnings.push("Categoria prodotto non riconosciuta: scegli quella più adatta.");
    return { nome: nome || "Prodotto", marca: marca || "", modello: modello || "", categoria: categoria, dataAcquisto: dataAcquisto, prezzo: prezzo, negozio: negozio || "", mesiGaranzia: mesi, scadenzaGaranzia: scad, manuale: "", note: note || "",
      ok: ok, message: ok ? "" : "Non sono riuscito a riconoscere il prezzo dello scontrino.", warnings: warnings };
  }
  var MOVE_CAT_RULES = [
    ["Stipendio", /stipendio|salario|busta\s+paga|cedolino|emolument|pensione/],
    ["Rimborso", /rimborso|storno|riaccredit|controrimborso|cashback/],
    ["Salute", /farmacia|farmac|medico|visita|dentist|ospedale|analisi|referto|ticket\s+sanitario|parafarmacia|ottica/],
    ["Abbonamenti", /abbonament|netflix|spotify|disney|prime\s+video|dazn|\bnow\b|palestra|icloud|google\s+one|youtube\s+premium|canone/],
    ["Bollette", /bollett|enel|eni\s+gas|acea|a2a|hera|iren|illumia|luce\b|\bgas\b|acqua\b|internet|fibra|wifi|telefon|\btim\b|vodafone|win(d|dtre)|fastweb|iliad|utenze/],
    ["Trasporti", /carburante|benzina|gasolio|diesel|fuel|\beni\b|\bq8\b|\bip\b|tamoil|autostrad|pedaggio|telepass|treno|trenitalia|italo|\bbus\b|metro|taxi|uber|parcheggio|trasport|officina|gomme|pneumatici|rifornimento/],
    ["Casa", /affitto|locazione|mutuo|condominio|manutenzion|arredo|casaling|bricolage|ferramenta/],
    ["Istruzione", /scuola|libri|universit[àa]|tassa\s+scolastica|iscrizion|mensa|corso\b|ripetizion|materiale\s+scolastico/],
    ["Abbigliamento", /abbigliamento|scarpe|vestiti|zara|h&m|uniqlo|zalando|calzedonia|\bovs\b|sartoria/],
    ["Investimenti", /investiment|\bpac\b|\betf\b|azion|obbligazion|deposito\s+titoli|fineco|directa|trade\s+republic/],
    ["Alimentari", /supermercato|alimentar|spesa\b|esselunga|\bcoop\b|conad|carrefour|lidl|eurospin|\bpam\b|bennet|mercato|panetteria|macelleria|frutta|verdura|ristorante|pizzeria|\bbar\b|caffetteria|delivery|glovo|just\s+eat|farmacia\s+no/],
    ["Extra", /extra|consulenza|bonus|vincita|premio\s+produzione|regalo/],
    ["Svago", /cinema|teatro|concerto|svago|tempo\s+libero|gioco|videogioco|steam|hobby|sport|partita/]
  ];
  function guessMovementCategory(s) {
    for (var i = 0; i < MOVE_CAT_RULES.length; i++) if (MOVE_CAT_RULES[i][1].test(s)) return MOVE_CAT_RULES[i][0];
    return "Altro";
  }
  function parseMovementText(text, fileName) {
    var src = sourceOf(text, fileName), norm = U.norm(src), flat = flatText(text);
    var det = detectDateInfo(src);
    var desc = findLabelValue(text, ["descrizione", "causale", "oggetto", "operazione", "beneficiario", "esercente", "merchant", "fornitore"], 70);
    if (desc) desc = prettifyLabel(desc);
    if (!desc) {
      var lines = meaningfulLines(text);
      desc = lines.filter(function (l) { return l.length <= 60 && !/(banca|iban|conto|saldo|valuta|data|importo|totale|commissioni|divisa|euro|pagina|estratto)/i.test(l); })[0] || "";
      if (desc) desc = prettifyLabel(desc);
    }
    if (!desc) desc = isGenericFileTitle(cleanTitle(fileName)) ? "Movimento" : cleanTitle(fileName);
    var ent = /(entrata|accredit\w*|stipendio|rimborso|incasso|bonifico\s+(?:ricevuto|in\s+entrata|a\s+vostro\s+favore)|a\s+vostro\s+credito|versamento)/gi;
    var usc = /(uscita|addebit\w*|pagamento|pagato|acquisto|spesa|prelievo|bonifico\s+(?:effettuato|in\s+uscita|a\s+debito)|a\s+vostro\s+debito|\bcanone\b)/gi;
    var sEnt = (norm.match(ent) || []).length, sUsc = (norm.match(usc) || []).length;
    var tipo = "uscita";
    if (sEnt > sUsc) tipo = "entrata";
    else if (sEnt === sUsc && /stipendio|rimborso|accredit|entrata/i.test(norm)) tipo = "entrata";
    var importo = pickAmount(flat, ["importo\\s+(?:totale|operazione|transazione|addebitato|accreditato|pagato|della\\s+transazione|euro|in\\s+euro|€)", "totale\\s+(?:operazione|transazione|da\\s+pagare|pagato|addebitato|accreditato|euro|€)", "importo\\s*[:=]", "totale\\s*[:=]", "\\bimporto\\b", "\\btotale\\b"]);
    var data = extractEmissionDate(text) || det.dataEmissione || firstPastDate(det) || U.todayISO();
    var categoria = guessMovementCategory(norm + " " + U.norm(desc));
    var metodo = "Altro";
    if (/bonifico|sepa/i.test(norm)) metodo = "Bonifico";
    else if (/contant|prelievo|\batm\b/i.test(norm)) metodo = "Contanti";
    else if (/addebito\s+diretto|\bsdd\b|domiciliazion|\brid\b/i.test(norm)) metodo = "Addebito diretto";
    else if (/carta|visa|mastercard|maestro|bancomat|contactless|\bpos\b|apple\s+pay|google\s+pay|\bdebit\b|\bcredit\b/i.test(norm)) metodo = "Carta";
    var fissa = /(stipendio|affitto|locazione|mutuo|rata|canone|abbonamento|bolletta|utenze)/i.test(desc + " " + norm);
    var note = findLabelValue(text, ["note"], 140);
    var ok = importo != null;
    var warnings = [];
    if (ok && categoria === "Altro") warnings.push("Categoria non riconosciuta: scegli quella corretta.");
    return { tipo: tipo, data: data, descrizione: desc || "Movimento", categoria: categoria, importo: importo, fissa: fissa, metodo: metodo, note: note || "",
      ok: ok, message: ok ? "" : "Non sono riuscito a riconoscere l'importo del movimento.", warnings: warnings };
  }
  function parseHealthText(text, fileName, opts) {
    opts = opts || {};
    var src = sourceOf(text, fileName), norm = U.norm(src), flat = flatText(text);
    var det = detectDateInfo(src);
    var tipo = "Visita", confident = false;
    if (/certificat|idoneit/.test(norm)) { tipo = "Certificato"; confident = true; }
    else if (/vaccin/.test(norm)) { tipo = "Vaccinazione"; confident = true; }
    else if (/esami\s+del\s+sangue|emocromo|emogramma|prelievo\s+venoso|profilo\s+lipidico|glicemia/.test(norm)) { tipo = "Esami del sangue"; confident = true; }
    else if (/referto|radiograf|ecograf|risonanz|\btac\b|analisi\s+clinic/.test(norm)) { tipo = "Referto"; confident = true; }
    else if (/spesa\s+sanitaria|ticket|scontrino|ricevuta|fattura/.test(norm)) { tipo = "Spesa sanitaria"; confident = true; }
    else if (/prescrizion|ricetta|impegnativa|promemoria\s+elettronico/.test(norm)) { tipo = "Prescrizione"; confident = true; }
    else if (/farmaco|medicinal|farmacia|parafarmacia/.test(norm)) { tipo = "Farmaco"; confident = false; }
    else if (/appuntament|prenotazion/.test(norm)) { tipo = "Appuntamento"; confident = true; }
    else if (/visita|ambulator|poliambulator|controllo|medico|dentist|oculist|cardiolog|pediatr/.test(norm)) { tipo = "Visita"; confident = true; }
    if (!confident && opts.preset && opts.preset.tipo) { tipo = opts.preset.tipo; confident = true; }
    var titolo = findLabelValue(text, ["titolo", "prestazione", "esame", "visita", "referto", "farmaco", "certificato"], 72);
    if (titolo) titolo = prettifyLabel(titolo);
    if (!titolo) {
      var cand = meaningfulLines(text).filter(function (l) { return l.length <= 72 && /(visita|referto|esame|analisi|prestazione|vaccin|certificat|farmaco|ricetta|prescrizion|appuntament|controllo|ecograf|radiograf|emocromo|profilo|terapia|integratore)/i.test(l); })[0];
      if (cand) titolo = prettifyLabel(cand);
    }
    if (!titolo) {
      var fnTitle = cleanTitle(fileName);
      if (fnTitle && !isGenericFileTitle(fnTitle)) titolo = fnTitle;
      else titolo = tipo;
    }
    var struttura = findLabelValue(text, ["struttura", "ospedale", "clinica", "poliambulatorio", "studio", "laboratorio", "centro", "medico", "dottore", "struttura\\s+sanitaria"], 70);
    if (struttura) struttura = prettifyLabel(struttura);
    if (!struttura) {
      var sl = meaningfulLines(text).filter(function (l) { return /(ospedale|clinica|poliambulatorio|laboratorio|studio|centro|asl|farmacia|ambulatorio|presidio|irccs|poliambulator)/i.test(l) && l.length <= 70; })[0];
      if (sl) struttura = prettifyLabel(stripCorp(sl));
    }
    var data = extractEmissionDate(text) || det.dataEmissione || firstPastDate(det) || U.todayISO();
    var scadenza = extractScadenzaDate(text) || det.scadenza || "";
    var importo = pickAmount(flat, ["importo\\s+(?:totale|dovuto|pagato|prestazione|visita|esame)", "totale\\s+(?:da\\s+pagare|pagato|fattura|scontrino|ticket|euro|importo)", "totale\\s*[:=]", "\\bimporto\\b", "\\btotale\\b", "\\bcosto\\b", "\\bonorario\\b", "\\bticket\\b"]);
    var esito = findLabelValue(text, ["esito", "risultato", "conclusioni", "conclusione", "diagnosi"], 220);
    if (!esito) {
      var em = /(?:esito|risultato|conclusioni?|diagnosi)\s*[:\-–—]\s*([^\n]{4,220})/i.exec(String(text || ""));
      if (em) esito = em[1].trim();
    }
    var note = findLabelValue(text, ["note", "prescrizioni", "consigli"], 160);
    var ok = String(text || "").trim().length >= 12 || confident;
    return { tipo: tipo, titolo: titolo, data: data, struttura: struttura || "", scadenza: scadenza, importo: importo, esito: esito || "", note: note || "",
      ok: ok, confident: confident, message: ok ? "" : "Non sono riuscito a riconoscere la voce sanitaria dal file.", warnings: [] };
  }
  function parseFamilyEventText(text, fileName, opts) {
    opts = opts || {};
    var src = sourceOf(text, fileName), norm = U.norm(src), flat = flatText(text);
    var det = detectDateInfo(src);
    var importo = pickAmount(flat, ["totale\\s+(?:da\\s+pagare|spesa|scontrino|fattura|euro|importo|complessivo)", "importo\\s+(?:totale|spesa|dovuto|pagato)", "totale\\s*[:=]", "\\bimporto\\b", "\\btotale\\b", "\\bspesa\\b"]);
    var tipo = "Attività", confident = false;
    if (/(spesa|scontrino|ricevuta|fattura|ticket)/.test(norm) && importo != null) { tipo = "Spesa condivisa"; confident = true; }
    else if (/scuol|compit|gita|colloqui|riunion|verific|interrogazion|elementar|liceo|materna|asilo|universit|iscrizion/.test(norm)) { tipo = "Scuola"; confident = true; }
    else if (/scadenz|rinnov|tassa|bollett|entro\s+il|termine/.test(norm)) { tipo = "Scadenza"; confident = true; }
    else if (/appuntament|visita|medico|pediatr|dentist|dottore|ospedale|controllo|oculist/.test(norm)) { tipo = "Appuntamento"; confident = true; }
    else if (/attivit|sport|calcio|partita|palestra|corso|danza|musica|piscina|tennis|allenament/.test(norm)) { tipo = "Attività"; confident = true; }
    if (!confident && opts.preset && opts.preset.tipo) { tipo = opts.preset.tipo; confident = true; }
    var titolo = findLabelValue(text, ["titolo", "evento", "attività", "attivita", "oggetto"], 70);
    if (titolo) titolo = prettifyLabel(titolo);
    if (!titolo) {
      var cand = meaningfulLines(text).filter(function (l) { return l.length <= 70 && /(riunione|colloqui|gita|compiti|verifica|partita|allenamento|visita|cena|festa|compleanno|iscrizione|scadenza|appuntamento|attività|attivita|spesa|scuola|asilo|centro\s+estivo|spettacolo|recita|saggio)/i.test(l); })[0];
      if (cand) titolo = prettifyLabel(cand);
    }
    if (!titolo) { var fn = cleanTitle(fileName); titolo = fn && !isGenericFileTitle(fn) ? fn : tipo; }
    var data = extractAnyDate(text, ["data", "quando", "giorno", "evento", "appuntamento", "scadenza", "entro\\s+il"]) || det.dataEmissione || ((det.dates[0] || {}).iso) || U.todayISO();
    var ora = extractTime(text);
    var note = findLabelValue(text, ["note", "luogo", "dove", "classe"], 160);
    var ok = String(text || "").trim().length >= 8 || confident || (det.dates || []).length > 0 || !isGenericFileTitle(cleanTitle(fileName));
    return { memberId: "", titolo: titolo, tipo: tipo, data: data, ora: ora, importo: importo, note: note || "", condiviso: true, promemoria: 1, completato: false,
      ok: ok, confident: confident, message: ok ? "" : "Non sono riuscito a riconoscere l'attività dal file.", warnings: [] };
  }
  function parseHomeDocText(text, fileName) {
    var src = sourceOf(text, fileName), norm = U.norm(src);
    var det = detectDateInfo(src);
    var tipo = "Altro", confident = false;
    if (/planimetr/.test(norm)) { tipo = "Planimetria"; confident = true; }
    else if (/\bape\b|attestato\s+(?:di\s+)?prestazione\s+energetic|prestazione\s+energetic/.test(norm)) { tipo = "APE"; confident = true; }
    else if (/assicurazion|polizza/.test(norm)) { tipo = "Assicurazione"; confident = true; }
    else if (/certificat|conformit|agibilit|abitabilit/.test(norm)) { tipo = "Certificato"; confident = true; }
    else if (/contratt|locazion|affitt|comodat/.test(norm)) { tipo = "Contratto"; confident = true; }
    else if (/\batto\b|\brogito\b|compravendita|donazione|successione|catastal/.test(norm)) { tipo = "Atto"; confident = true; }
    var titolo = findLabelValue(text, ["titolo", "oggetto", "documento"], 70);
    if (titolo) titolo = prettifyLabel(titolo);
    if (!titolo) {
      var fn = cleanTitle(fileName);
      if (fn && !isGenericFileTitle(fn)) titolo = fn;
      else titolo = tipo === "Altro" ? "Documento casa" : tipo;
    }
    var data = extractEmissionDate(text) || det.dataEmissione || firstPastDate(det) || U.todayISO();
    var scadenza = extractScadenzaDate(text) || det.scadenza || "";
    var note = findLabelValue(text, ["note"], 160);
    var ok = String(text || "").trim().length >= 12 || confident;
    return { tipo: tipo, titolo: titolo, data: data, scadenza: scadenza, note: note || "", ok: ok, confident: confident, message: ok ? "" : "Non sono riuscito a riconoscere il documento casa dal file.", warnings: [] };
  }
  function parseMaintenanceText(text, fileName) {
    var src = sourceOf(text, fileName), norm = U.norm(src), flat = flatText(text);
    var det = detectDateInfo(src);
    var titolo = findLabelValue(text, ["titolo", "intervento", "manutenzione", "oggetto", "descrizione"], 70);
    if (titolo) titolo = prettifyLabel(titolo);
    if (!titolo) {
      if (/caldaia|fumi|bruciator/.test(norm)) titolo = "Manutenzione caldaia";
      else if (/condizionator|climatizzator/.test(norm)) titolo = "Manutenzione condizionatori";
      else if (/ascensor/.test(norm)) titolo = "Manutenzione ascensore";
      else if (/impianto\s+elettric|elettricist/.test(norm)) titolo = "Verifica impianto elettrico";
      else if (/idraulic|rubinett|perdita|scarico/.test(norm)) titolo = "Intervento idraulico";
      else {
        var fn = cleanTitle(fileName);
        titolo = fn && !isGenericFileTitle(fn) ? fn : "Manutenzione";
      }
    }
    var data = extractEmissionDate(text) || det.dataEmissione || firstPastDate(det) || U.todayISO();
    var prossima = extractAnyDate(text, ["prossima\\s+scadenza", "prossimo\\s+intervento", "richiamo", "scadenza", "entro\\s+il"]) || det.scadenza || "";
    var costo = pickAmount(flat, ["totale\\s+(?:intervento|fattura|prestazione|euro|importo|da\\s+pagare)", "importo\\s+(?:totale|intervento|fattura|dovuto|pagato)", "totale\\s*[:=]", "\\bcosto\\b", "\\bimporto\\b", "\\btotale\\b"]);
    var fornitore = findLabelValue(text, ["fornitore", "tecnico", "ditta", "manutentore", "esecutore", "professionista"], 60);
    if (fornitore) fornitore = prettifyLabel(stripCorp(fornitore));
    if (!fornitore) {
      var fl = meaningfulLines(text).filter(function (l) { return /(service|assistenza|impianti|idraulica|elettric|clima|manutenzion|s\.?r\.?l\.?|s\.?p\.?a\.?)/i.test(l) && l.length <= 60; })[0];
      if (fl) fornitore = prettifyLabel(stripCorp(fl));
    }
    var note = findLabelValue(text, ["note", "lavori", "dettagli"], 200);
    var ok = String(text || "").trim().length >= 12 || /(caldaia|condizionator|ascensor|impianto|idraulic|rubinett|manutenzion)/.test(norm);
    return { titolo: titolo, data: data, prossimaScadenza: prossima || "", costo: costo, fornitore: fornitore || "", note: note || "",
      ok: ok, message: ok ? "" : "Non sono riuscito a riconoscere l'intervento di manutenzione.", warnings: [] };
  }
  function parseGuaranteeText(text, fileName) {
    var src = sourceOf(text, fileName), norm = U.norm(src), flat = flatText(text);
    var det = detectDateInfo(src);
    var prod = null;
    for (var i = 0; i < PRODUCT_RULES.length; i++) if (PRODUCT_RULES[i][2].test(norm)) { prod = PRODUCT_RULES[i]; break; }
    var elettro = findLabelValue(text, ["prodotto", "elettrodomestico", "articolo", "bene", "descrizione"], 60);
    if (elettro) elettro = prettifyLabel(elettro);
    else if (prod) elettro = prod[0];
    else {
      var fn = cleanTitle(fileName);
      elettro = fn && !isGenericFileTitle(fn) ? fn : "Elettrodomestico";
    }
    var marca = findLabelValue(text, ["marca", "produttore"], 40);
    if (marca) marca = prettifyLabel(marca);
    if (!marca) { var bm = BRAND_RE.exec(flat + " " + spacedName(fileName)); if (bm) marca = prettifyLabel(bm[1]); }
    var dataAcquisto = extractEmissionDate(text) || det.dataEmissione || firstPastDate(det) || "";
    var gm = /garanzia[^\d]{0,24}(\d{1,2})\s*(?:mesi|mese)\b/i.exec(flat);
    var mesi = gm ? parseInt(gm[1], 10) : 24;
    if (!(mesi >= 1 && mesi <= 120)) mesi = 24;
    var scad = extractAnyDate(text, ["scadenza\\s+garanzia", "garanzia\\s+fino\\s+al", "valido\\s+fino", "valid[ao]\\s+fino\\s+al", "scadenza", "scade"]) || det.scadenza || "";
    if (!scad && dataAcquisto) scad = U.addMonthsISO(dataAcquisto, mesi);
    if (!dataAcquisto && scad) dataAcquisto = U.addMonthsISO(scad, -mesi);
    var note = findLabelValue(text, ["note"], 120);
    var ok = String(text || "").trim().length >= 12 || !!prod || /garanzia|elettrodomestic|assistenza/.test(norm);
    return { elettrodomestico: elettro, marca: marca || "", dataAcquisto: dataAcquisto, scadenzaGaranzia: scad, mesiGaranzia: mesi, note: note || "",
      ok: ok, message: ok ? "" : "Non sono riuscito a riconoscere la garanzia dal file.", warnings: [] };
  }
  function parseDeadlineText(text, fileName) {
    var src = sourceOf(text, fileName), norm = U.norm(src), flat = flatText(text);
    var det = detectDateInfo(src);
    var data = extractScadenzaDate(text) || det.scadenza || extractAnyDate(text, ["data\\s+scadenza", "scadenza", "scade", "entro\\s+il", "termine", "rinnovo", "pagamento", "versamento", "consegna", "data"]) || "";
    if (!data) {
      var fut = (det.dates || []).filter(function (d) { return d.iso >= U.todayISO(); }).sort(function (a, b) { return a.iso < b.iso ? -1 : 1; })[0];
      if (fut) data = fut.iso;
    }
    if (!data) data = det.dataEmissione || ((det.dates[0] || {}).iso) || "";
    var titolo = findLabelValue(text, ["titolo", "oggetto", "scadenza", "adempimento", "documento"], 70);
    if (titolo) titolo = prettifyLabel(titolo);
    if (!titolo) {
      var cand = meaningfulLines(text).filter(function (l) { return l.length <= 70 && /(scadenz|rinnov|bollett|bollo|tassa|imposta|f24|730|multa|verbale|contratto|polizza|rata|mutuo|affitto|locazione|canone|rinnovo|visita|appuntamento|consegna|pagamento|versamento|contribut|iscrizion)/i.test(l); })[0];
      if (cand) titolo = prettifyLabel(cand);
    }
    if (!titolo) { var fn = cleanTitle(fileName); titolo = fn && !isGenericFileTitle(fn) ? fn : "Scadenza"; }
    var categoria = "Altro";
    if (/f24|730|irpef|imu|tari|tassa|imposta|agenzia\s+delle\s+entrate|fisco|contribut|inps|bollo|multa|verbale/.test(norm)) categoria = "Fisco";
    else if (/bollett|luce|gas|acqua|condomin|internet|utenze|canone|affitto|locazion|casa|mutuo|condizionator|caldaia/.test(norm)) categoria = "Casa";
    else if (/visita|medic|salute|farmac|referto|certificat|vaccin|dentist|oculist|analis/.test(norm)) categoria = "Salute";
    else if (/scuol|iscrizion|attivit|partita|colloqui|gita|famiglia|spesa/.test(norm)) categoria = "Famiglia";
    else if (/auto|patente|bollo\s+auto|revisione|assicurazion|garage|veicolo|moto/.test(norm)) categoria = "Garage";
    else if (/lavor|busta\s+paga|stipendio|licenziament/.test(norm)) categoria = "Lavoro";
    else if (/banca|prestit|finanziament|rata|abbonament|investiment/.test(norm)) categoria = "Finanze";
    else if (/acquist|garanzia|prodotto|scontrino/.test(norm)) categoria = "Acquisti";
    else if (/document|passaport|identit|permess/.test(norm)) categoria = "Documenti";
    var importo = pickAmount(flat, ["importo\\s+(?:totale|dovuto|da\\s+pagare|versare|pagato)", "totale\\s+(?:da\\s+pagare|dovuto|euro|importo)", "totale\\s*[:=]", "\\bimporto\\b", "\\btotale\\b"]);
    var priorita = /urgent|immediat|entro\s+7|scaduto|multa|verbale/i.test(norm) ? "alta" : "media";
    var note = findLabelValue(text, ["note"], 160);
    var ok = String(text || "").trim().length >= 10 || !!det.scadenza || (det.dates || []).length > 0;
    return { titolo: titolo, categoria: categoria, data: data, importo: importo, priorita: priorita, promemoria: 15, note: note || "",
      ok: ok, message: ok ? "" : "Non sono riuscito a riconoscere la scadenza dal file.", warnings: [] };
  }

  async function readFileText(file) {
    var name = file.name || "", type = file.type || "";
    if (/pdf/i.test(type) || /\.pdf$/i.test(name)) {
      try { return await extractPdfText(file); } catch (e) { return ""; }
    }
    if (/^text\//i.test(type) || /\.(txt|csv|md|json)$/i.test(name)) {
      try { return (await file.text()).slice(0, 20000); } catch (e) { return ""; }
    }
    return "";
  }
  var ANALYZERS = { tax: parseTaxDocText, bill: parseBillText, purchase: parseReceiptText, movement: parseMovementText, health: parseHealthText, family: parseFamilyEventText, homedoc: parseHomeDocText, maintenance: parseMaintenanceText, guarantee: parseGuaranteeText, deadline: parseDeadlineText, document: parseGenericText };
  async function analyzeDocument(file, kind, opts, attOrPromise) {
    if (!file) throw new Error("Seleziona un file.");
    var parser = ANALYZERS[kind];
    if (!parser) throw new Error("Analisi non supportata per questa sezione.");
    var att = attOrPromise ? await attOrPromise : await processAttachment(file);
    var text = await readFileText(file);
    var parsed = parser(text, file.name || "", opts || {}) || {};
    if (parsed.ok === false) {
      return { ok: false, att: att, text: text, parsed: parsed, reason: "no-data", message: parsed.message || "Non sono riuscito a riconoscere i dati dal file." };
    }
    return { ok: true, att: att, text: text, parsed: parsed, warnings: parsed.warnings || [] };
  }

  VF.files = {
    readAsDataURL: readAsDataURL, dataUrlSize: dataUrlSize, processAttachment: processAttachment,
    compressImage: compressImage, extractPdfText: extractPdfText, extractPdfWithLayout: extractPdfWithLayout, detectDateInfo: detectDateInfo,
    guessDocumentInfo: guessDocumentInfo, nameFromFile: nameFromFile,
    downloadAttachment: downloadAttachment, resolveAttachment: resolveAttachment, fileToAnalysis: fileToAnalysis,
    parsePayslipText: parsePayslipText, analyzePayslip: analyzePayslip,
    readFileText: readFileText, analyzeDocument: analyzeDocument,
    parseGenericText: parseGenericText, parseTaxDocText: parseTaxDocText, parseBillText: parseBillText,
    parseReceiptText: parseReceiptText, parseMovementText: parseMovementText, parseHealthText: parseHealthText,
    parseFamilyEventText: parseFamilyEventText, parseHomeDocText: parseHomeDocText,
    parseMaintenanceText: parseMaintenanceText, parseGuaranteeText: parseGuaranteeText, parseDeadlineText: parseDeadlineText
  };
})();
