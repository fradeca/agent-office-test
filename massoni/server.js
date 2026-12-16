#!/usr/bin/env node
/* Massoni — server del gruppo (zero dipendenze).
   Serve l'app (PWA) e sincronizza i turni delle 6 persone in un file JSON.
   Avvio:  node server.js     (oppure doppio clic su avvia-server.bat)
   Porta:  PORT=8787 (variabile d'ambiente opzionale) */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const C = require('./core.js');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const DATA_FILE = path.join(DATA_DIR, 'massoni-data.json');
const PORT = Number(process.env.PORT) || 8787;
const HOST = process.env.HOST || '0.0.0.0';
const MAX_BODY = 1024 * 1024; // 1 MB

const PERSON_IDS = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'];
const DEFAULT_COLORS = { p1: '#fb7185', p2: '#38bdf8', p3: '#a78bfa', p4: '#34d399', p5: '#fbbf24', p6: '#f472b6' };

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

/* File o cartelle che non devono essere serviti come statici. */
const PRIVATE = new Set(['server.js', 'test-core.js', 'package.json', 'package-lock.json']);

/* ---------- Database JSON ---------- */

let db = { people: {} };

function loadDb() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object' && parsed.people && typeof parsed.people === 'object') {
        db = { people: {} };
        PERSON_IDS.forEach((id) => {
          if (parsed.people[id]) {
            const clean = sanitizePerson(id, parsed.people[id]);
            if (clean) db.people[id] = clean;
          }
        });
        return;
      }
    }
  } catch (err) {
    console.error('  ! File dati non leggibile (' + err.message + '): parto con dati vuoti.');
    try {
      if (fs.existsSync(DATA_FILE)) fs.copyFileSync(DATA_FILE, DATA_FILE + '.corrotto-' + Date.now());
    } catch (_) { /* ignora */ }
  }
  db = { people: {} };
}

function saveDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
  try {
    fs.renameSync(tmp, DATA_FILE);
  } catch (_) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2), 'utf8');
    try { fs.unlinkSync(tmp); } catch (__) { /* ignora */ }
  }
}

/* ---------- Validazione / pulizia dati persona ---------- */

function cleanText(s, max) {
  return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function sanitizeShifts(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  let n = 0;
  Object.keys(raw).forEach((k) => {
    if (n >= 4000) return;
    if (!C.isValidISO(k) || k < '2000-01-01' || k > '2100-12-31') return;
    const v = raw[k];
    if (typeof v === 'string' && C.SHIFTS[v]) { out[k] = v; n++; }
  });
  return out;
}

function sanitizePerson(id, raw) {
  if (PERSON_IDS.indexOf(id) === -1 || !raw || typeof raw !== 'object') return null;
  const idx = PERSON_IDS.indexOf(id) + 1;
  const name = cleanText(raw.name, 40) || 'Persona ' + idx;
  const color = /^#[0-9a-fA-F]{6}$/.test(String(raw.color || '')) ? String(raw.color).toLowerCase() : DEFAULT_COLORS[id];
  const updatedAt = Math.max(0, Math.floor(Number(raw.updatedAt) || 0));
  const pattern = raw.pattern ? C.normalizePattern(raw.pattern) : null;
  return {
    id: id,
    name: name,
    color: color,
    shifts: sanitizeShifts(raw.shifts),
    pattern: pattern,
    updatedAt: updatedAt
  };
}

/* Fusione: vince il record con updatedAt più recente (a parità resta quello del server). */
function mergePerson(id, incoming) {
  const existing = db.people[id] || null;
  if (existing && !(incoming.updatedAt > existing.updatedAt)) return { person: existing, changed: false };
  db.people[id] = incoming;
  saveDb();
  return { person: incoming, changed: true };
}

/* ---------- Utility HTTP ---------- */

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) { reject(new Error('too_large')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : null);
      } catch (e) { reject(new Error('bad_json')); }
    });
    req.on('error', () => reject(new Error('read_error')));
  });
}

function lanUrls() {
  const urls = [];
  const ifaces = os.networkInterfaces();
  Object.keys(ifaces).forEach((name) => {
    (ifaces[name] || []).forEach((info) => {
      if (info.family === 'IPv4' && !info.internal) urls.push('http://' + info.address + ':' + PORT);
    });
  });
  return urls;
}

function handleApi(req, res, pathname) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400'
    });
    res.end();
    return;
  }

  if (pathname === '/api/health' && req.method === 'GET') {
    sendJson(res, 200, { ok: true, app: 'massoni', version: 1 });
    return;
  }

  if (pathname === '/api/info' && req.method === 'GET') {
    sendJson(res, 200, { ok: true, app: 'massoni', port: PORT, urls: lanUrls() });
    return;
  }

  if (pathname === '/api/state' && req.method === 'GET') {
    sendJson(res, 200, { ok: true, app: 'massoni', people: db.people });
    return;
  }

  const m = pathname.match(/^\/api\/people\/([a-z0-9]+)$/);
  if (m && req.method === 'PUT') {
    const id = m[1];
    if (PERSON_IDS.indexOf(id) === -1) { sendJson(res, 404, { ok: false, error: 'persona_sconosciuta' }); return; }
    readJsonBody(req).then((raw) => {
      const clean = sanitizePerson(id, raw);
      if (!clean) { sendJson(res, 400, { ok: false, error: 'dati_non_validi' }); return; }
      const result = mergePerson(id, clean);
      const who = clean.name + ' (' + id + ')';
      console.log('  ' + new Date().toLocaleTimeString('it-IT') + '  ' + (result.changed ? '✓ salvo  ' : '· vecchio  ') + who + '  turni:' + Object.keys(result.person.shifts).length);
      sendJson(res, 200, { ok: true, person: result.person });
    }).catch((err) => {
      sendJson(res, err.message === 'too_large' ? 413 : 400, { ok: false, error: err.message });
    });
    return;
  }

  sendJson(res, 404, { ok: false, error: 'non_trovato' });
}

function serveStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { 'Content-Type': 'text/plain' }); res.end('Metodo non consentito'); return; }

  let rel;
  try { rel = decodeURIComponent(pathname); } catch (e) { res.writeHead(400); res.end('Richiesta non valida'); return; }
  if (rel === '/' || rel === '') rel = '/index.html';

  const parts = rel.split('/').filter(Boolean);
  const first = (parts[0] || '').toLowerCase();
  if (parts.some((p) => p === '..' || p.indexOf('\0') !== -1) || first === 'data' || first.charAt(0) === '.' || PRIVATE.has(first)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Non trovato');
    return;
  }

  const filePath = path.resolve(ROOT, parts.join(path.sep));
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Non trovato');
    return;
  }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Non trovato');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const noCache = ext === '.html' || ext === '.webmanifest' || path.basename(filePath) === 'sw.js';
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': noCache ? 'no-cache' : 'public, max-age=300'
    });
    if (req.method === 'HEAD') { res.end(); return; }
    fs.createReadStream(filePath).on('error', () => { try { res.destroy(); } catch (_) {} }).pipe(res);
  });
}

/* ---------- Server ---------- */

const server = http.createServer((req, res) => {
  let pathname = '/';
  try {
    pathname = new URL(req.url, 'http://localhost').pathname;
  } catch (e) {
    res.writeHead(400); res.end('Richiesta non valida'); return;
  }
  if (pathname === '/api' || pathname.startsWith('/api/')) {
    handleApi(req, res, pathname);
  } else {
    serveStatic(req, res, pathname);
  }
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error('\n  Porta ' + PORT + ' già in uso. Il server Massoni è forse già acceso?\n  Prova ad aprire http://localhost:' + PORT + ' oppure cambia porta con:  set PORT=8788 && node server.js\n');
  } else {
    console.error('Errore server:', err.message);
  }
  process.exit(1);
});

loadDb();
server.listen(PORT, HOST, () => {
  const urls = lanUrls();
  console.log('\n  ==============================================');
  console.log('   MASSONI — server del gruppo acceso');
  console.log('  ==============================================');
  console.log('\n   Su questo PC:   http://localhost:' + PORT);
  if (urls.length) {
    console.log('\n   Dai telefoni (stessa Wi-Fi del PC):');
    urls.forEach((u) => console.log('     ' + u));
  } else {
    console.log('\n   Nessuna rete Wi-Fi/LAN rilevata: i telefoni potranno collegarsi solo dopo');
    console.log('   aver connesso il PC a una rete.');
  }
  console.log('\n   Dati salvati in: ' + DATA_FILE);
  console.log('   Persone già registrate: ' + (Object.keys(db.people).length || 'nessuna'));
  console.log('\n   Lascia questa finestra aperta mentre usate l\'app.');
  console.log('   Per spegnere il server: chiudi la finestra o premi Ctrl+C.\n');
});

process.on('SIGINT', () => { server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 500); });
