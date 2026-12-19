import test from 'node:test'; import assert from 'node:assert/strict';
import { available, conflicts, bill, recordReturn, outstanding, utilisation, agenda, heldByDay } from '../lib/core.js';
const A = [{ id: 'ac', name: 'Tower AC 2T', qty: 10, dailyRate: 1500, weeklyRate: 8000, deposit: 2000, repairCost: 3000, replacementCost: 45000 }, { id: 'gen', name: 'Generator 62kVA', qty: 2, dailyRate: 6000 }];
const B = [
  { id: 'b1', status: 'confirmed', start: '2026-05-01', end: '2026-05-05', items: [{ assetId: 'ac', qty: 6 }] },
  { id: 'b2', status: 'dispatched', start: '2026-05-04', end: '2026-05-08', items: [{ assetId: 'ac', qty: 3 }, { assetId: 'gen', qty: 1 }] },
  { id: 'q', status: 'quote', start: '2026-05-01', end: '2026-05-30', items: [{ assetId: 'ac', qty: 10 }] },
  { id: 'x', status: 'cancelled', start: '2026-05-01', end: '2026-05-30', items: [{ assetId: 'ac', qty: 10 }] },
];
test('held units per day ignore quotes and cancellations', () => assert.deepEqual(heldByDay(B, 'ac', '2026-05-03', '2026-05-06'), [6, 9, 9, 3]));
test('availability is stock minus the peak day', () => {
  assert.equal(available(A[0], B, '2026-05-01', '2026-05-10'), 1); assert.equal(available(A[0], B, '2026-05-06', '2026-05-10'), 7); assert.equal(available(A[0], B, '2026-05-09', '2026-05-12'), 10);
});
test('conflicts name the first failing day; a booking never conflicts with itself', () => {
  const c = conflicts({ id: 'new', start: '2026-05-03', end: '2026-05-04', items: [{ assetId: 'ac', qty: 2 }] }, A, B);
  assert.equal(c.length, 1); assert.equal(c[0].firstDay, '2026-05-04'); assert.equal(c[0].free, 1);
  assert.equal(conflicts(B[0], A, B).length, 0);
});
test('buffer days hold stock after return for servicing', () => {
  const b = [{ ...B[0], bufferDays: 2 }]; assert.equal(available(A[0], b, '2026-05-07', '2026-05-07'), 4);
});
test('billing uses the weekly rate when cheaper, adds damage, tax and deposit', () => {
  const r = bill({ start: '2026-05-01', end: '2026-05-09', transport: 500, discount: 1000, items: [{ assetId: 'ac', qty: 2, damaged: 1 }, { assetId: 'gen', qty: 1 }] }, A, { taxRate: 18 });
  assert.equal(r.days, 9); assert.equal(r.lines[0].unit, 11000); assert.ok(r.lines[0].weekly);
  assert.equal(r.lines[1].amount, 3000); assert.equal(r.lines[2].amount, 54000);
  assert.equal(r.subtotal, 22000 + 3000 + 54000 - 1000 + 500); assert.equal(r.tax, 14130); assert.equal(r.deposit, 4000);
});
test('returns track what is still out', () => {
  const b = structuredClone(B[1]); recordReturn(b, 'ac', { good: 2 }); assert.deepEqual(outstanding(b), [{ assetId: 'ac', out: 1 }, { assetId: 'gen', out: 1 }]);
  recordReturn(b, 'ac', { missing: 1 }); assert.deepEqual(outstanding(b).map(x => x.assetId), ['gen']);
});
test('utilisation and agenda', () => {
  const u = utilisation(A, B, '2026-05-01', '2026-05-10'); const ac = u.find(x => x.id === 'ac');
  assert.equal(ac.unitDays, 6 * 5 + 3 * 5); assert.equal(ac.pct, 45); assert.equal(ac.idleDays, 2);
  const g = agenda(B, '2026-05-09'); assert.equal(g.overdue[0].id, 'b2'); assert.equal(g.overdue[0].daysLate, 1); assert.equal(g.dispatch[0].id, 'b1');
});
import { setToday } from '../lib/core.js';
test('overdue dispatched gear keeps holding stock until returned', () => {
  setToday('2026-05-12'); assert.equal(available(A[0], B, '2026-05-12', '2026-05-12'), 7); setToday(null);
  assert.equal(available(A[0], B, '2026-05-12', '2026-05-12'), 10);
});
