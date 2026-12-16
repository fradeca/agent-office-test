/* Test della logica pura di Massoni — eseguire con: node test-core.js */
'use strict';
const assert = require('assert');
const C = require('./core.js');

let passed = 0;
function ok(name, cond) { assert.ok(cond, name); passed++; }
function eq(name, a, b) { assert.deepStrictEqual(a, b, name); passed++; }

/* --- date --- */
eq('addDays mese', C.addDays('2026-12-30', 3), '2027-01-02');
eq('addDays negativo', C.addDays('2026-03-01', -1), '2026-02-28');
eq('addDays bisestile', C.addDays('2028-02-28', 1), '2028-02-29');
eq('addDays ora legale', C.addDays('2026-03-28', 2), '2026-03-30');
eq('daysBetween', C.daysBetween('2026-12-16', '2027-12-31'), 380);
eq('isValidISO ok', C.isValidISO('2026-12-16'), true);
eq('isValidISO no', C.isValidISO('2026-02-30'), false);
eq('isValidISO formato', C.isValidISO('16/12/2026'), false);
eq('toISO', C.toISO(new Date(2027, 0, 5)), '2027-01-05');
eq('defaultEndDate', C.defaultEndDate('2026-12-16'), '2027-12-31');
eq('defaultEndDate capodanno', C.defaultEndDate('2027-01-01'), '2028-12-31');

/* --- calendario --- */
const cells = C.monthCells(2026, 11); // dicembre 2026: inizia di martedì
eq('celle dicembre 2026', cells.length, 35);
eq('prima cella', cells[0].iso, '2026-11-30');
eq('prima cella fuori mese', cells[0].inMonth, false);
eq('1 dicembre', cells[1].iso, '2026-12-01');
eq('1 dicembre in mese', cells[1].inMonth, true);
eq('ultima cella', cells[cells.length - 1].iso, '2027-01-03');
eq('celle febbraio 2027', C.monthCells(2027, 1).length, 28);
eq('addMonths avanti', C.addMonths(2026, 11, 1), { y: 2027, m: 0 });
eq('addMonths indietro', C.addMonths(2026, 0, -1), { y: 2025, m: 11 });

/* --- ciclo 2 mattine, 2 pomeriggi, 2 notti, 3 riposi --- */
const seq = C.buildCycle({ M: 2, P: 2, N: 2, R: 3 });
eq('sequenza 2M2P2N3R', seq.join(''), 'MMPPNNRRR');
eq('lunghezza ciclo', seq.length, 9);
eq('etichetta ciclo', C.cycleLabel({ M: 2, P: 2, N: 2, R: 3 }), '2 Mattina · 2 Pomeriggio · 2 Notte · 3 Riposo');

const pattern = { sequence: seq, startDate: '2026-12-16', endDate: '2027-12-31', generatedAt: 1 };
eq('giorno 1', C.shiftForDate(pattern, '2026-12-16'), 'M');
eq('giorno 2', C.shiftForDate(pattern, '2026-12-17'), 'M');
eq('giorno 3', C.shiftForDate(pattern, '2026-12-18'), 'P');
eq('giorno 5', C.shiftForDate(pattern, '2026-12-20'), 'N');
eq('giorno 8', C.shiftForDate(pattern, '2026-12-23'), 'R');
eq('giorno 9', C.shiftForDate(pattern, '2026-12-24'), 'R');
eq('giorno 10 riparte', C.shiftForDate(pattern, '2026-12-25'), 'M');
eq('prima dell inizio', C.shiftForDate(pattern, '2026-12-15'), null);
eq('dopo la fine', C.shiftForDate(pattern, '2028-01-01'), null);
eq('ultimo giorno generato', C.shiftForDate(pattern, '2027-12-31'), seq[C.daysBetween('2026-12-16', '2027-12-31') % 9]);

const generated = C.generatePatternShifts(pattern, { '2026-12-15': 'N', '2028-01-02': 'P' });
eq('generazione mantiene fuori periodo', generated['2026-12-15'], 'N');
eq('generazione mantiene dopo', generated['2028-01-02'], 'P');
eq('generazione sovrascrive inizio', generated['2026-12-16'], 'M');
eq('generazione sovrascrive fine', generated['2027-12-31'], seq[380 % 9]);
eq('generazione 381 giorni + 2 esterni', Object.keys(generated).length, 383);
eq('giorni del periodo', C.daysBetween('2026-12-16', '2027-12-31') + 1, 381);
eq('nessun buco', Object.keys(generated).filter(k => !generated[k]).length, 0);

const custom = { sequence: ['N', 'N', 'R', 'R', 'M', 'P'], startDate: '2027-01-01', endDate: '2027-01-12' };
const gen2 = C.generatePatternShifts(custom, {});
eq('sequenza libera', Object.values(gen2).join(''), 'NNRRMPNNRRMP');
eq('pattern normalizzato', C.normalizePattern(custom).counts, { M: 1, P: 1, N: 2, G: 0, R: 2 });
eq('pattern non valido', C.normalizePattern({ sequence: ['X'], startDate: '2027-01-01', endDate: '2027-01-12' }), null);
eq('pattern date invertite', C.normalizePattern({ sequence: ['M'], startDate: '2027-01-12', endDate: '2027-01-01' }), null);
eq('validazione ok', C.validateDates('2026-12-16', '2027-12-31'), null);
ok('validazione invertita', typeof C.validateDates('2027-12-31', '2026-12-16') === 'string');
ok('validazione troppo lungo', typeof C.validateDates('2026-01-01', '2035-01-01') === 'string');
eq('cycleLabel vuoto', C.cycleLabel({ M: 0 }), '');
eq('addYearsISO', C.addYearsISO('2026-12-16', 1), '2027-12-16');

/* --- persone e giorni liberi --- */
function person(id, name, shifts) { return { id, name, shifts: shifts || {} }; }
const people = [
  person('p1', 'Anna', { '2026-12-16': 'R', '2026-12-17': 'M', '2026-12-18': 'R', '2026-12-19': 'R' }),
  person('p2', 'Bruno', { '2026-12-16': 'R', '2026-12-17': 'N', '2026-12-18': 'R', '2026-12-19': 'R' }),
  person('p3', 'Carla', { '2026-12-16': 'R', '2026-12-17': 'P', '2026-12-18': 'M', '2026-12-19': 'R' }),
  person('p4', 'Dario', { '2026-12-16': 'R', '2026-12-18': 'R', '2026-12-19': 'R' }),
  person('p5', 'Elena', { '2026-12-16': 'R', '2026-12-17': 'R', '2026-12-18': 'N', '2026-12-19': 'R' }),
  person('p6', 'Fabio', { '2026-12-16': 'R', '2026-12-17': 'R', '2026-12-18': 'N', '2026-12-19': 'R' })
];
eq('riposo = libero', C.isFree(people[0], '2026-12-16'), true);
eq('turno non libero', C.isFree(people[0], '2026-12-17'), false);
eq('giorno senza turno non libero', C.isFree(people[3], '2026-12-17'), false);
eq('turno non valido ignorato', C.personShift(person('x', 'X', { '2026-12-16': 'Z' }), '2026-12-16'), null);

const s16 = C.daySummary(people, '2026-12-16');
eq('16 tutti liberi', s16.free.length, 6);
eq('16 nessuno lavora', s16.working.length, 0);
const s17 = C.daySummary(people, '2026-12-17');
eq('17 liberi', s17.free.join(','), 'p5,p6');
eq('17 lavorano', s17.working.join(','), 'p1,p2,p3');
eq('17 mancanti', s17.missing.join(','), 'p4');
const s18 = C.daySummary(people, '2026-12-18');
eq('18 liberi', s18.free.join(','), 'p1,p2,p4');

const allFree = C.freeDays(people, '2026-12-16', '2026-12-19', 6);
eq('giorni tutti liberi', allFree.map(d => d.date), ['2026-12-16', '2026-12-19']);
const atLeast4 = C.freeDays(people, '2026-12-16', '2026-12-19', 4);
eq('giorni almeno 4', atLeast4.map(d => d.date), ['2026-12-16', '2026-12-19']);
const atLeast3 = C.freeDays(people, '2026-12-16', '2026-12-19', 3);
eq('giorni almeno 3', atLeast3.map(d => d.date), ['2026-12-16', '2026-12-18', '2026-12-19']);
eq('nessun giorno con 6 se mancano turni', C.freeDays(people, '2026-12-20', '2026-12-25', 6).length, 0);
eq('intervallo invertito', C.freeDays(people, '2026-12-19', '2026-12-16', 1).length, 0);
eq('prossimo tutti liberi', C.nextFreeTogether(people, '2026-12-17', '2026-12-31').date, '2026-12-19');
eq('prossimo tutti liberi assente', C.nextFreeTogether(people, '2026-12-20', '2026-12-22'), null);

eq('maxDataDate', C.maxDataDate(people), '2026-12-19');
eq('maxDataDate con pattern', C.maxDataDate([{ id: 'p1', shifts: {}, pattern: { endDate: '2027-12-31' } }]), '2027-12-31');
eq('maxDataDate vuoto', C.maxDataDate([{ id: 'p1', shifts: {} }]), null);
eq('copertura si', C.hasShiftsInRange(people[0], '2026-12-16', '2026-12-31'), true);
eq('copertura no', C.hasShiftsInRange(people[0], '2027-01-01', '2027-01-31'), false);
eq('conteggi mese', C.shiftCounts(people[0].shifts, '2026-12-01', '2026-12-31'), { M: 1, P: 0, N: 0, G: 0, R: 3, total: 4 });

/* --- turno giornaliero --- */
const seqG = C.buildCycle({ M: 1, P: 0, N: 0, G: 1, R: 1 });
eq('sequenza con giornaliero', seqG.join(''), 'MGR');
eq('etichetta con giornaliero', C.cycleLabel({ M: 1, G: 1, R: 1 }), '1 Mattina · 1 Giornaliero · 1 Riposo');
eq('etichetta solo giornaliero', C.cycleLabel({ G: 5, R: 2 }), '5 Giornaliero · 2 Riposo');
const patG = { sequence: ['G', 'G', 'R'], startDate: '2027-01-01', endDate: '2027-01-05' };
eq('giornaliero giorno 1', C.shiftForDate(patG, '2027-01-01'), 'G');
eq('giornaliero giorno 2', C.shiftForDate(patG, '2027-01-02'), 'G');
eq('giornaliero poi riposo', C.shiftForDate(patG, '2027-01-03'), 'R');
eq('giornaliero si ripete', C.shiftForDate(patG, '2027-01-04'), 'G');
const genG = C.generatePatternShifts(patG, {});
eq('generazione con giornaliero', Object.values(genG).join(''), 'GGRGG');
eq('conteggi con giornaliero', C.shiftCounts({ '2027-01-01': 'G', '2027-01-03': 'R', '2027-01-04': 'G' }, '2027-01-01', '2027-01-05'), { M: 0, P: 0, N: 0, G: 2, R: 1, total: 3 });
const dayG = C.daySummary([person('a', 'A', { '2026-12-16': 'G' }), person('b', 'B', { '2026-12-16': 'R' })], '2026-12-16');
eq('giornaliero non è libero', dayG.freeCount, 1);
eq('giornaliero conta come al lavoro', dayG.working.join(','), 'a');
eq('turno giornaliero valido', C.normalizePattern({ sequence: ['G', 'R'], startDate: '2027-01-01', endDate: '2027-01-04' }).counts, { M: 0, P: 0, N: 0, G: 1, R: 1 });
eq('5 turni conosciuti', C.SHIFT_ORDER.join(''), 'MPNGR');

/* --- formattazione / label --- */
eq('data lunga', C.formatDateLong('2026-12-16'), 'Mercoledì 16 dicembre 2026');
eq('data corta', C.formatDateShort('2026-12-16'), '16/12/2026');
eq('giorno mese', C.formatDayMonth('2026-12-16'), '16 dicembre');
eq('mese anno', C.formatMonthYear(2026, 11), 'Dicembre 2026');
eq('weekday', C.weekdayShort('2026-12-16'), 'Mer');
eq('parente oggi', C.relativeDayLabel('2026-12-16', '2026-12-16'), 'oggi');
eq('parente domani', C.relativeDayLabel('2026-12-17', '2026-12-16'), 'domani');
eq('parente futuro', C.relativeDayLabel('2026-12-26', '2026-12-16'), 'tra 10 giorni');
eq('iniziale', C.personInitial('  mario'), 'M');

console.log('OK — ' + passed + ' test superati');
