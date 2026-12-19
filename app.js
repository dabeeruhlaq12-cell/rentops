import { available, conflicts, bill, recordReturn, outstanding, utilisation, agenda, heldByDay, HOLDING, setToday } from './lib/core.js';
import { makeStore, download, esc, uid, money } from './lib/store.js';
import { toCSV } from './lib/csv.js';
import { today, addDays } from './lib/dates.js';
const $ = s => document.querySelector(s);
const store = makeStore('rentops.v1', { assets: [], bookings: [], biz: '', tax: 0, cur: 'INR' });
let S = store.load(); const save = () => { store.save(S); render(); };
const m = n => money(n, S.cur), aName = id => S.assets.find(a => a.id === id)?.name || '?';
const cls = { quote: '', confirmed: 'warn', dispatched: 'bad', returned: 'good', cancelled: '' };

function bookingCard(b, extra = '') {
  return `<div class="card" style="margin-bottom:10px"><div class="row"><div><strong>${esc(b.client)}</strong> <span class="pill ${cls[b.status]}">${b.status}</span> ${extra}<div class="muted">${b.start} → ${b.end}${b.site ? ' · ' + esc(b.site) : ''}</div>
  <div>${b.items.map(i => `${i.qty} × ${esc(aName(i.assetId))}${i.returned ? ` (${i.returned} back)` : ''}${i.missing ? ` (${i.missing} missing)` : ''}`).join(', ')}</div></div>
  <div class="auto">${b.status === 'confirmed' ? `<button class="small" data-dispatch="${b.id}">Dispatch</button> ` : ''}${b.status === 'dispatched' ? `<button class="small" data-ret="${b.id}">Return</button> ` : ''}${b.status === 'quote' ? `<button class="small" data-confirm="${b.id}">Confirm</button> ` : ''}<button class="small" data-inv="${b.id}">Invoice</button> <button class="small" data-edit="${b.id}">Edit</button></div></div></div>`;
}
function render() {
  const t = today(), g = agenda(S.bookings, t), active = S.bookings.filter(b => b.status === 'dispatched');
  const u = S.assets.length ? utilisation(S.assets, S.bookings, addDays(t, -29), t) : [];
  const avg = u.length ? Math.round(u.reduce((x, y) => x + y.unitDays, 0) / Math.max(1, u.reduce((x, y) => x + y.capacity, 0)) * 100) : 0;
  $('#stats').innerHTML = [['Out on rent', active.length + ' bookings'], ['To dispatch', g.dispatch.length], ['Returns overdue', g.overdue.length], ['30-day utilisation', avg + '%']].map(([k, v]) => `<div class="card stat"><div class="k">${k}</div><div class="v">${esc(v)}</div></div>`).join('');
  $('#today').innerHTML = (g.overdue.length ? `<h3>Overdue returns</h3>${g.overdue.map(b => bookingCard(b, `<span class="pill bad">${b.daysLate} day${b.daysLate === 1 ? '' : 's'} late</span>`)).join('')}` : '')
    + (g.dispatch.length ? `<h3>To dispatch</h3>${g.dispatch.map(b => bookingCard(b)).join('')}` : '') + (g.returnsDue.length ? `<h3>Returns due today</h3>${g.returnsDue.map(b => bookingCard(b)).join('')}` : '')
    + (!g.overdue.length && !g.dispatch.length && !g.returnsDue.length ? `<div class="card empty">Nothing to dispatch or collect today.${S.assets.length ? '' : ' Start by adding assets, or load the sample data from Data.'}</div>` : '');
  const order = { dispatched: 0, confirmed: 1, quote: 2, returned: 3, cancelled: 4 };
  $('#bookings').innerHTML = S.bookings.length ? [...S.bookings].sort((a, b) => order[a.status] - order[b.status] || a.start.localeCompare(b.start)).map(b => bookingCard(b)).join('') : '<div class="card empty">No bookings yet.</div>';
  const from = $('#calFrom').value || t, N = 21, dayList = Array.from({ length: N }, (_, i) => addDays(from, i));
  $('#cal').innerHTML = S.assets.length ? `<table><tr><th class="n">Asset</th>${dayList.map(d => `<th>${d.slice(8)}<br><span class="muted">${new Date(d).toLocaleDateString(undefined, { weekday: 'narrow' })}</span></th>`).join('')}</tr>${S.assets.map(a => { const h = heldByDay(S.bookings, a.id, from, addDays(from, N - 1)); return `<tr><td class="n">${esc(a.name)} <span class="muted">(${a.qty})</span></td>${h.map(x => { const f = a.qty - x; return `<td class="${f <= 0 ? 'f0' : f < a.qty * 0.2 ? 'flow' : f === +a.qty ? 'ffull' : ''}">${f}</td>`; }).join('')}</tr>`; }).join('')}</table>` : '<div class="empty">Add assets first.</div>';
  $('#assetList').innerHTML = S.assets.length ? `<table><tr><th>Name</th><th>Category</th><th>Qty</th><th>Daily</th><th>Weekly</th><th>Deposit</th><th>Repair</th><th>Replace</th><th>Free today</th><th></th></tr>${S.assets.map(a => `<tr>${['name', 'category', 'qty', 'dailyRate', 'weeklyRate', 'deposit', 'repairCost', 'replacementCost'].map(k => `<td><input data-ak="${k}" data-id="${a.id}" value="${esc(a[k] ?? '')}" ${k === 'name' || k === 'category' ? '' : 'type="number" min="0"'}></td>`).join('')}<td>${available(a, S.bookings, t, t)}</td><td><button class="small" data-adel="${a.id}">×</button></td></tr>`).join('')}</table>` : '<div class="empty">No assets yet.</div>';
  const uf = $('#uFrom').value || addDays(t, -29), ut = $('#uTo').value || t, uu = S.assets.length ? utilisation(S.assets, S.bookings, uf, ut) : [];
  $('#util').innerHTML = uu.length ? `<table><tr><th>Asset</th><th>Units</th><th>Unit-days rented</th><th>Utilisation</th><th>Fully idle days</th><th>Suggestion</th></tr>${uu.map(x => `<tr><td>${esc(x.name)}</td><td>${x.qty}</td><td>${x.unitDays} / ${x.capacity}</td><td><strong>${x.pct}%</strong></td><td>${x.idleDays}</td><td class="muted">${x.pct >= 85 ? 'Near capacity: consider adding stock or raising rates' : x.pct < 25 ? 'Mostly idle: push offers, bundle or sell surplus' : ''}</td></tr>`).join('')}</table>` : '<div class="empty">No data.</div>';
  $('#biz').value = S.biz; $('#tax').value = S.tax; $('#cur').value = S.cur;
}
// booking form
let editing = null;
function lineRow(it = { assetId: S.assets[0]?.id, qty: 1 }) { return `<div class="line"><select class="la">${S.assets.map(a => `<option value="${a.id}" ${a.id === it.assetId ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select><input class="lq" type="number" min="1" value="${it.qty}"><span class="lf muted"></span><button type="button" class="small ldel">×</button></div>`; }
function formBooking() { const f = Object.fromEntries(new FormData($('#bForm'))); return { ...(editing || {}), ...f, bufferDays: +f.bufferDays || 0, transport: +f.transport || 0, discount: +f.discount || 0, id: editing?.id || 'new', items: [...document.querySelectorAll('#lines .line')].map((l, i) => ({ ...(editing?.items?.[i] || {}), assetId: l.querySelector('.la').value, qty: +l.querySelector('.lq').value || 0 })).filter(i => i.qty > 0) }; }
function check() {
  const b = formBooking(); if (!b.start || !b.end || b.end < b.start) { $('#check').innerHTML = '<span class="pill bad">End must be on or after start</span>'; $('#bSave').disabled = true; return; }
  document.querySelectorAll('#lines .line').forEach(l => { const a = S.assets.find(x => x.id === l.querySelector('.la').value); l.querySelector('.lf').textContent = a ? `${available(a, S.bookings, b.start, b.end, b.id)} free` : ''; });
  const c = HOLDING.includes(b.status) ? conflicts(b, S.assets, S.bookings) : [];
  const bl = bill(b, S.assets, { taxRate: S.tax });
  $('#check').innerHTML = (c.length ? c.map(x => `<div class="pill bad">${esc(x.name || x.assetId)}: wanted ${x.wanted}, only ${x.free} free (first clash ${x.firstDay})</div>`).join(' ') : '<span class="pill good">Stock available</span>') + ` <span class="muted">${bl.days} days · estimate ${m(bl.total)} · deposit ${m(bl.deposit)}</span>`;
  $('#bSave').disabled = c.length > 0;
}
function openBooking(b) {
  if (!S.assets.length) { alert('Add assets first.'); return; }
  editing = b || null; const f = $('#bForm'); f.reset(); const v = b || { start: today(), end: addDays(today(), 3), status: 'confirmed', bufferDays: 0, transport: 0, discount: 0 };
  for (const el of f.elements) if (el.name && v[el.name] != null) el.value = v[el.name];
  $('#lines').innerHTML = (b?.items?.length ? b.items : [undefined]).map(lineRow).join(''); $('#bDlg').showModal(); check();
}
$('#newB').onclick = () => openBooking();
$('#addLine').onclick = () => { $('#lines').insertAdjacentHTML('beforeend', lineRow()); check(); };
$('#bForm').addEventListener('input', check); $('#bForm').addEventListener('change', check);
$('#lines').addEventListener('click', e => { if (e.target.classList.contains('ldel')) { e.target.closest('.line').remove(); check(); } });
$('#bDlg').addEventListener('close', () => { if ($('#bDlg').returnValue !== 'ok') return; const b = formBooking(); if (!b.items.length) return; if (editing) Object.assign(editing, b); else S.bookings.push({ ...b, id: uid() }); save(); });
function invoice(b) {
  const r = bill(b, S.assets, { taxRate: S.tax });
  $('#inv').innerHTML = `<h2>${esc(S.biz || 'Rental invoice')}</h2><p>Bill to <strong>${esc(b.client)}</strong>${b.site ? ', ' + esc(b.site) : ''}<br>Rental ${b.start} to ${b.end} (${r.days} days)</p><table><tr><th>Item</th><th>Qty</th><th class="right">Per unit</th><th class="right">Amount</th></tr>${r.lines.map(l => `<tr><td>${esc(l.name)}${l.weekly ? ' <span class="muted">(weekly rate)</span>' : ''}</td><td>${l.qty}</td><td class="right">${m(l.unit)}</td><td class="right">${m(l.amount)}</td></tr>`).join('')}
  ${r.transport ? `<tr><td colspan="3">Transport</td><td class="right">${m(r.transport)}</td></tr>` : ''}${r.discount ? `<tr><td colspan="3">Discount</td><td class="right">−${m(r.discount)}</td></tr>` : ''}<tr><td colspan="3">Subtotal</td><td class="right">${m(r.subtotal)}</td></tr>${r.tax ? `<tr><td colspan="3">Tax ${S.tax}%</td><td class="right">${m(r.tax)}</td></tr>` : ''}<tr><th colspan="3">Total</th><th class="right">${m(r.total)}</th></tr></table><p class="muted">Refundable security deposit: ${m(r.deposit)}</p>`;
  $('#invDlg').showModal();
}
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset, bk = id => S.bookings.find(x => x.id === id);
  if (d.t) { document.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('on', x === b)); ['today', 'bookings', 'calendar', 'assets', 'reports', 'data'].forEach(s => $('#' + s).classList.toggle('hide', s !== d.t)); }
  if (d.dispatch) { bk(d.dispatch).status = 'dispatched'; bk(d.dispatch).dispatchedOn = today(); save(); }
  if (d.confirm) { const x = bk(d.confirm), c = conflicts({ ...x, status: 'confirmed' }, S.assets, S.bookings); if (c.length) alert('Not enough stock: ' + c.map(y => `${y.name} (${y.free} free)`).join(', ')); else { x.status = 'confirmed'; save(); } }
  if (d.ret) { const x = bk(d.ret); for (const it of x.items) { const out = it.qty - (it.returned || 0) - (it.missing || 0); if (out <= 0) continue; const good = prompt(`${aName(it.assetId)}: ${out} out. How many came back in good condition?`, out); if (good === null) return; const dmg = +prompt('How many came back damaged?', 0) || 0; recordReturn(x, it.assetId, { good: +good || 0, damaged: dmg, missing: Math.max(0, out - (+good || 0) - dmg) }); } if (!outstanding(x).length) { x.status = 'returned'; x.returnedOn = today(); } save(); }
  if (d.inv) invoice(bk(d.inv));
  if (d.edit) openBooking(bk(d.edit));
  if (d.adel && confirm('Delete asset?')) { S.assets = S.assets.filter(a => a.id !== d.adel); save(); }
});
document.addEventListener('change', e => { const d = e.target.dataset; if (d.ak) { const a = S.assets.find(x => x.id === d.id); a[d.ak] = e.target.type === 'number' ? +e.target.value : e.target.value; save(); } if (['calFrom', 'uFrom', 'uTo'].includes(e.target.id)) render(); });
$('#addA').onclick = () => { S.assets.push({ id: uid(), name: 'New asset', category: '', qty: 1, dailyRate: 0, weeklyRate: 0, deposit: 0, repairCost: 0, replacementCost: 0 }); save(); };
$('#saveSet').onclick = () => { S.biz = $('#biz').value; S.tax = +$('#tax').value || 0; S.cur = ($('#cur').value || 'INR').toUpperCase(); save(); };
$('#exp').onclick = () => download('rentops-backup.json', JSON.stringify(S, null, 2), 'application/json');
$('#assetsCsv').onclick = () => download('assets.csv', toCSV(S.assets), 'text/csv');
$('#restore').onchange = async e => { try { const v = JSON.parse(await e.target.files[0].text()); if (!Array.isArray(v.assets)) throw 0; S = v; save(); } catch { alert('Not a RentOps backup.'); } };
$('#wipe').onclick = () => { if (confirm('Delete all assets and bookings?')) { S.assets = []; S.bookings = []; save(); } };
$('#sample').onclick = () => { const t = today(), a = (name, category, qty, dailyRate, weeklyRate, deposit, repairCost, replacementCost) => ({ id: uid(), name, category, qty, dailyRate, weeklyRate, deposit, repairCost, replacementCost });
  const A = [a('Tower AC 2 ton', 'Cooling', 40, 1500, 8000, 2000, 3500, 52000), a('Air cooler 100L', 'Cooling', 120, 350, 1800, 500, 800, 9000), a('Generator 62.5 kVA', 'Power', 4, 6500, 38000, 20000, 15000, 650000), a('German hangar 20×30 m', 'Structures', 3, 18000, 95000, 50000, 25000, 900000), a('Banquet chair', 'Furniture', 800, 25, 120, 0, 150, 900)];
  const bk = (client, site, s, e, status, items, extra = {}) => ({ id: uid(), client, phone: '', site, start: addDays(t, s), end: addDays(t, e), status, bufferDays: 1, transport: 3000, discount: 0, items: items.map(([i, q]) => ({ assetId: A[i].id, qty: q })), ...extra });
  S = { ...S, cur: 'INR', tax: 18, biz: S.biz || 'Sample Rentals', assets: A, bookings: [bk('Shree Banquets', 'MG Road', -3, -1, 'dispatched', [[0, 12], [4, 300]]), bk('City Expo 2026', 'Exhibition Ground', 0, 6, 'confirmed', [[3, 2], [2, 2], [0, 20]]), bk('Mehta Wedding', 'Lakeview Lawns', 2, 4, 'confirmed', [[1, 60], [4, 450]]), bk('Tech Summit', 'Convention Centre', 5, 8, 'quote', [[0, 30], [2, 2]]), bk('Sunrise School', 'Campus', -12, -9, 'returned', [[1, 40]])] };
  save(); };
setToday(today()); render();
