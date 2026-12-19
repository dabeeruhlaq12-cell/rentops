// RentOps engine: quantity-based availability, conflicts, dispatch/returns, billing and utilisation.
import { toDay, fromDay, diffDays } from './dates.js';

export const HOLDING = ['confirmed', 'dispatched']; // statuses that hold stock. Quotes do not.
let TODAY = null;
/** Tell the engine today's date: dispatched gear that is overdue keeps holding stock until it is returned. */
export const setToday = d => { TODAY = d; };
const days = b => diffDays(b.end, b.start) + 1; // inclusive rental days

/** Units of an asset held on each day of [start, end] by bookings (optionally excluding one booking). */
export function heldByDay(bookings, assetId, start, end, exceptId = null) {
  const s = toDay(start), e = toDay(end), held = new Array(e - s + 1).fill(0);
  for (const b of bookings) {
    if (b.id === exceptId || !HOLDING.includes(b.status)) continue;
    const bs = toDay(b.start); let be = toDay(b.returnBy || b.end) + (b.bufferDays || 0);
    if (b.status === 'dispatched' && TODAY && toDay(TODAY) > be) be = toDay(TODAY) + (b.bufferDays || 0);
    const lo = Math.max(s, bs), hi = Math.min(e, be); if (lo > hi) continue;
    const q = (b.items || []).filter(i => i.assetId === assetId).reduce((t, i) => t + (Number(i.qty) || 0), 0);
    if (!q) continue;
    for (let d = lo; d <= hi; d++) held[d - s] += q;
  }
  return held;
}

/** Free units for the whole window = stock minus the peak day. */
export function available(asset, bookings, start, end, exceptId) {
  const held = heldByDay(bookings, asset.id, start, end, exceptId);
  return Math.max(0, (Number(asset.qty) || 0) - Math.max(0, ...held));
}

/** Lines of a booking that would over-commit stock, with the first day it fails. */
export function conflicts(booking, assets, bookings) {
  const out = [];
  for (const it of booking.items || []) {
    const a = assets.find(x => x.id === it.assetId); if (!a) { out.push({ assetId: it.assetId, reason: 'unknown asset' }); continue; }
    const held = heldByDay(bookings, a.id, booking.start, booking.end, booking.id);
    const bad = held.findIndex(h => h + Number(it.qty) > Number(a.qty));
    if (bad >= 0) out.push({ assetId: a.id, name: a.name, wanted: +it.qty, free: Math.max(0, a.qty - Math.max(...held)), firstDay: fromDay(toDay(booking.start) + bad) });
  }
  return out;
}

/** Bill: rental = qty × days × rate (weekly rate kicks in when cheaper), plus damage/missing charges, minus discount, plus tax. */
export function bill(booking, assets, { taxRate = 0 } = {}) {
  const n = days(booking); const lines = [];
  for (const it of booking.items || []) {
    const a = assets.find(x => x.id === it.assetId); if (!a) continue;
    const daily = n * (+a.dailyRate || 0), weekly = a.weeklyRate ? Math.floor(n / 7) * +a.weeklyRate + (n % 7) * (+a.dailyRate || 0) : Infinity;
    const unit = Math.min(daily, weekly);
    lines.push({ name: a.name, qty: +it.qty, days: n, unit: Math.round(unit * 100) / 100, amount: Math.round(unit * it.qty * 100) / 100, weekly: weekly < daily });
    const dmg = (+it.damaged || 0) * (+a.repairCost || 0) + (+it.missing || 0) * (+a.replacementCost || 0);
    if (dmg) lines.push({ name: `${a.name}: ${+it.damaged || 0} damaged, ${+it.missing || 0} missing`, qty: 1, days: null, unit: dmg, amount: dmg });
  }
  const sub = lines.reduce((t, l) => t + l.amount, 0) - (+booking.discount || 0) + (+booking.transport || 0);
  const tax = Math.round(sub * taxRate) / 100;
  const deposit = (booking.items || []).reduce((t, it) => t + (+(assets.find(a => a.id === it.assetId)?.deposit) || 0) * it.qty, 0);
  return { lines, days: n, discount: +booking.discount || 0, transport: +booking.transport || 0, subtotal: Math.round(sub * 100) / 100, tax, total: Math.round((sub + tax) * 100) / 100, deposit };
}

/** Record a return. Returns what is still out. */
export function recordReturn(booking, assetId, { good = 0, damaged = 0, missing = 0 }) {
  const it = booking.items.find(i => i.assetId === assetId); if (!it) throw new Error('item not in booking');
  it.returned = (+it.returned || 0) + good + damaged; it.damaged = (+it.damaged || 0) + damaged; it.missing = (+it.missing || 0) + missing;
  return outstanding(booking);
}
export function outstanding(b) { return (b.items || []).map(i => ({ assetId: i.assetId, out: (+i.qty) - (+i.returned || 0) - (+i.missing || 0) })).filter(x => x.out > 0); }

/** Share of available unit-days that were rented, per asset, over [from, to]. */
export function utilisation(assets, bookings, from, to) {
  const span = diffDays(to, from) + 1;
  return assets.map(a => {
    const held = heldByDay(bookings.filter(b => b.status !== 'cancelled').map(b => b.status === 'returned' ? { ...b, status: 'confirmed' } : b), a.id, from, to);
    const used = held.reduce((t, h) => t + Math.min(h, a.qty), 0), cap = span * (+a.qty || 0);
    return { id: a.id, name: a.name, qty: +a.qty, unitDays: used, capacity: cap, pct: cap ? Math.round(used / cap * 1000) / 10 : 0, idleDays: held.filter(h => h === 0).length };
  }).sort((x, y) => y.pct - x.pct);
}

/** Today's work: bookings to dispatch, returns due and overdue returns. */
export function agenda(bookings, today) {
  return {
    dispatch: bookings.filter(b => b.status === 'confirmed' && b.start <= today),
    returnsDue: bookings.filter(b => b.status === 'dispatched' && (b.returnBy || b.end) === today),
    overdue: bookings.filter(b => b.status === 'dispatched' && (b.returnBy || b.end) < today).map(b => ({ ...b, daysLate: diffDays(today, b.returnBy || b.end) })),
  };
}
