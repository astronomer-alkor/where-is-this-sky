import { T } from './text.js';
import { start, solve, bitmap } from './engine.js';
import { readInfo, readPlace } from './exif.js';
import { locate, strip, upFromSensor, upFromLevel, upFromHorizon, lineSoftness, eyeSoftness, radius, doubtClock } from './locate.js';
import { D, km } from './astro.js';
import { drawLabels } from './labels.js';
import { SkyMap, loadMap, townNear, townName, countryOf } from './map.js';

const $ = id => document.getElementById(id), show = (id, on = true) => { $(id).hidden = !on; };
let ru = (localStorage.lang || (navigator.languages || [navigator.language]).find(l => /^(ru|en)/i.test(l)) || 'en').toLowerCase().startsWith('ru'), t = T[ru ? 'ru' : 'en'];
let sky, map, S = null, run = 0;                                             // S: everything about the current photo
const examples = await (await fetch('examples/list.json')).json();
const load = () => sky ||= (async () => {
  const [cat, figures, bin, towns] = await Promise.all([fetch('data/stars.json').then(r => r.json()), fetch('data/figures.json').then(r => r.json()), fetch('data/map.bin').then(r => r.arrayBuffer()), fetch('data/towns.json').then(r => r.json())]);
  start(cat); loadMap(bin, towns); map = new SkyMap($('map')); return { cat, figures };
})();

// ---------------------------------------------------------------- language
function words() {
  t = T[ru ? 'ru' : 'en']; document.documentElement.lang = ru ? 'ru' : 'en'; document.title = t.title; for (const e of document.querySelectorAll('[data-t]')) e.textContent = t[e.dataset.t];
  $('home').textContent = S ? t.title : ''; $('lang').textContent = t.langName; $('toggle').textContent = $('frame').classList.contains('hidden-labels') ? t.show : t.hide;
  $('examples').replaceChildren(...examples.map(e => {
    const f = document.createElement('figure'), b = document.createElement('button'), i = new Image(), c = document.createElement('figcaption'), a = document.createElement('a'); i.src = 'examples/' + e.thumb; i.alt = e.alt[ru ? 1 : 0]; b.append(i); b.onclick = () => example(e);
    a.href = e.page; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = e.author; c.append(ru ? 'Фото: ' : 'Photo: ', a, ', '); const l = document.createElement('a'); l.href = e.licenseUrl; l.target = '_blank'; l.rel = 'noopener noreferrer'; l.textContent = e.license; c.append(l); f.append(b, c); return f;
  }));
}
$('lang').onclick = () => { ru = !ru; localStorage.lang = ru ? 'ru' : 'en'; words(); if (S?.view) S.view(); };

// ---------------------------------------------------------------- photo in
$('file').onchange = e => { const f = e.target.files[0]; if (f) open(f); e.target.value = ''; };
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) open(f); });
async function example(e) { const r = await fetch('examples/' + e.file); open(new File([await r.blob()], e.file, { type: 'image/jpeg' }), e.off); }
$('home').onclick = $('again').onclick = () => { run++; if (S?.url) URL.revokeObjectURL(S.url); S = null; $('photo').removeAttribute('src'); show('work', false); show('start'); words(); scrollTo(0, 0); };
$('toggle').onclick = () => { $('frame').classList.toggle('hidden-labels'); words(); };

function clear() { for (const i of ['status', 'fail', 'tools', 'result', 'loupe']) show(i, false); for (const i of ['ask', 'fail', 'truth', 'doubt']) $(i).replaceChildren(); $('frame').className = ''; const c = $('over'); c.width = c.width; }
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
function card(where, title, texts, buttons = [], cls = 'card') { const c = el('div', cls); c.append(el('h2', '', title), ...texts.map(x => typeof x === 'string' ? el('p', '', x) : x), ...buttons.map(([txt, fn, k]) => { const b = el('button', k || 'big', txt); b.onclick = fn; return b; })); where.replaceChildren(c); return c; }
function fail(title, text) { show('status', false); show('fail'); card($('fail'), title, [text]); }
const failView = (a, b, ...n) => { S.view = () => fail(t[a], typeof t[b] === 'function' ? t[b](...n) : t[b]); S.view(); };

async function open(file, hintOff) {
  const me = ++run, live = () => me === run; if (S?.url) URL.revokeObjectURL(S.url);
  S = { file, url: URL.createObjectURL(file), hintOff }; show('start', false); show('work'); clear(); words(); scrollTo(0, 0);
  const img = $('photo'); img.src = S.url; let stage = ['loading']; const say = (s, share = 0, n) => { if (!live()) return; stage = [s, n]; $('stage').textContent = typeof t[s] === 'function' ? t[s](n) : t[s]; $('bar').firstChild.style.width = Math.round(share * 100) + '%'; };
  S.view = () => { $('stage').textContent = typeof t[stage[0]] === 'function' ? t[stage[0]](stage[1]) : t[stage[0]]; }; show('status'); say('loading');
  try { await img.decode(); } catch { if (live()) failView('failOpen', 'failOpenP'); return; }
  try {
    const { cat, figures } = await load(), i = readInfo(await file.arrayBuffer()); if (!live()) return; S.cat = cat; S.figures = figures; S.info = i; S.clock = i.clock; S.off = i.off;
    const year = i.clock ? new Date(i.clock).getUTCFullYear() : new Date().getFullYear(); let bmp; try { bmp = await bitmap(file, img); } catch { if (live()) failView('failOpen', 'failOpenP'); return; }
    const r = await solve(bmp, i.f35, year, say, () => !live()); if (!live()) return; S.sol = r; show('status', false);
    if (!r.ok) return r.few ? failView('failFew', 'failFewP') : failView('failSky', 'failSkyP', r.n);
    const ratio = i.f35 ? r.f35 / i.f35 : 1, side = Math.max(r.w, r.h) / Math.min(r.w, r.h), whole = [4 / 3, 16 / 9, 1, 3 / 2].some(q => Math.abs(side / q - 1) < .012); S.cropped = ratio > 1.14 || ratio < .88 || !whole;
    const up = i.acc ? upFromSensor(i.acc, i.orient, r.w, r.h) : i.level && upFromLevel(i.level, i.orient); if (up && !S.cropped) S.up = { how: i.acc ? 'sensor' : 'level', f: () => up, soft: 0 }; S.lostSensor = !!up && S.cropped; S.badSensor = !!i.acc && !up;
    next();
  } catch (e) { console.error(e); if (live()) failView('failMem', 'failMemP'); }
}

// ---------------------------------------------------------------- what is still missing: up, then time
function next() {
  $('ask').replaceChildren(); show('result', false); show('tools'); S.view = next; $('frame').classList.remove('draw'); show('loupe', false); labels(null);
  if (!S.up && !S.noUp) return askUp();
  if (S.clock == null || S.off == null) { if (!S.noTime) return askTime(); }
  if (!S.up) return area();
  answer();
}
const utc = () => S.clock == null || S.off == null ? null : S.clock - S.off * 6e4;
const labels = zen => drawLabels($('over'), S.sol, S.cat, S.figures, { zen, ms: S.clock == null ? null : utc() ?? S.clock, ru });
function askUp() { card($('ask'), t.askUp, [t.stars(S.sol.stars.length), why(), t.askUpP, fileNotes()], [[t.yesUp, () => horizonAt(false)], [t.below, () => horizonAt(true), 'big ghost'], [t.noUp, () => { S.noUp = true; next(); }, 'big ghost']]); }
function noPlace() { S.view = noPlace; show('result', false); card($('ask'), t.noPlace, [t.stars(S.sol.stars.length), why(), t.noPlaceP, fileNotes()], [[t.redraw, drawHorizon, 'link'], ...(utc() == null ? [[t.fix, retime, 'link']] : [])]); }
/** One sentence: why the file does not tell where up is */
function why() {
  const i = S.info, cam = camera(i); if (S.lostSensor) return t.cropped; if (S.badSensor) return t.wShaken; if (!i.make && !i.model) return t.wNothing;
  if (/nikon/i.test(i.make)) return t.wNikon(cam); if (/sony|canon|fuji|panasonic|olympus|^om |pentax|ricoh|leica|sigma|hasselblad/i.test(i.make) && !/xperia|^(so-|sov|xq-)/i.test(i.model)) return t.wCamera(cam);
  if (!/apple/i.test(i.make)) return t.wOther(cam); const app = i.soft && !/^\d+(\.\d+)*$/.test(i.soft) && i.soft; return i.apple ? t.wNoTilt(cam) : app ? t.wEditor(cam, app) : t.wNoNote(cam);
}
const camera = i => (i.model.toLowerCase().startsWith(i.make.toLowerCase().split(' ')[0]) ? '' : i.make + ' ').replace(/^apple /i, '') + i.model;
/** What the camera wrote, without the coordinates: enough to see why the tilt is missing */
function fileNotes() {
  const i = S.info, d = el('details'), l = el('dl'), img = $('photo'), n = x => (x < 0 ? '−' : '') + Math.abs(x).toFixed(2); d.append(el('summary', '', t.notes), l); d.ontoggle = () => { S.notes = d.open; }; d.open = !!S.notes;
  for (const [k, v] of [
    [t.nFile, [S.file.name.length > 32 ? S.file.name.slice(0, 20) + '…' + S.file.name.slice(-10) : S.file.name, i.kind, img.naturalWidth + '×' + img.naturalHeight, (S.file.size / 1e6).toFixed(1) + (ru ? ' МБ' : ' MB')].filter(Boolean).join(', ')],
    [t.nCamera, camera(i) || t.none], [t.nSoft, i.soft || t.none], [t.nClock, i.clock == null ? t.none : new Date(i.clock).toISOString().slice(0, 19).replace('T', ' ') + (i.off == null ? ', ' + t.nNoZone : ', UTC' + offName(i.off))],
    [t.nLens, [i.exposure && +i.exposure.toPrecision(2) + (ru ? ' с' : ' s'), i.f35 && Math.round(i.f35) + (ru ? ' мм' : ' mm')].filter(Boolean).join(', ') || t.none],
    [t.nApple, i.apple ? t.nTags(i.apple.length) : i.note > 1 ? t.nForeign : t.none], [t.nTilt, i.acc ? i.acc.map(n).join(', ') : i.level ? t.nLevel(n(i.level.roll), n(i.level.pitch)) : t.none],
  ]) l.append(el('dt', '', k), el('dd', '', v));
  return d;
}

const two = n => String(n).padStart(2, '0'), offName = m => (m < 0 ? '−' : '+') + (Math.abs(m) / 60 | 0) + (m % 60 ? ':' + two(Math.abs(m) % 60) : '');
function askTime() {
  const known = S.clock != null, row = el('div', 'row'), a = el('label', '', t.date), d = el('input'), b = el('label', '', t.zone), z = el('select'); d.type = 'datetime-local'; d.step = 1; if (known) d.value = new Date(S.clock).toISOString().slice(0, 19); a.append(d);
  const here = () => -new Date(d.value || Date.now()).getTimezoneOffset(), offs = [...new Set([...Array.from({ length: 27 }, (_, i) => (i - 12) * 60), -570, -210, -150, 210, 270, 330, 345, 390, 525, 570, 630, 765, here()])].sort((x, y) => x - y); for (const o of offs) { const q = el('option', '', 'UTC' + offName(o)); q.value = o; z.append(q); } z.value = S.off ?? S.hintOff ?? here(); b.append(z); row.append(a, b);
  const go = () => { const v = Date.parse((d.value.length === 16 ? d.value + ':00' : d.value) + 'Z'); if (!Number.isFinite(v)) { d.focus(); return; } S.clock = v; S.off = +z.value; S.noTime = S.asking = false; next(); };
  const c = card($('ask'), known && !S.asking ? t.askZone : t.askTime, [known && !S.asking ? t.askZoneP : t.askTimeP, row], [[t.okTime, go], [t.noTime, () => { S.noTime = true; S.asking = false; S.up ? answer() : noPlace(); }, 'link']]); if (S.asking) c.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

// ---------------------------------------------------------------- horizon by hand
/** below: the horizon is under the bottom edge, so an empty field opens there and the line is placed by eye */
function horizonAt(below) { S.below = below; S.line = null; drawHorizon(); }
function drawHorizon() {
  const low = !!S.below, F = S.sol.cam.f / S.sol.h, pad = low ? Math.min(1.8, Math.max(.6, Math.tan(68 * D) * F - .5)) : 0, top = 1 + pad;                // room for a camera that looked up to 68 degrees above the horizon
  const fr = $('frame'), c = $('over'), img = $('photo'), lp = $('loupe'); S.view = drawHorizon; S.line ||= low ? [[.12, 1.15], [.88, 1.15]] : [[.12, .8], [.88, .8]]; let hold = -1, shift = [0, 0]; show('result', false); show('tools', false); fr.className = 'draw'; fr.scrollIntoView({ block: 'start' });
  const box = card($('ask'), t.drawH, low ? [t.belowP, el('p', 'aim')] : [t.drawP], [[t.doneH, () => {
    const [a, b] = S.line, r = S.sol; if (Math.hypot((a[0] - b[0]) * r.w, (a[1] - b[1]) * r.h) < .25 * Math.min(r.w, r.h)) { box.querySelector('p').textContent = t.shortH; return; }
    const q = S.line.map(p => [(p[0] - .5) * r.w, (p[1] - .5) * r.h]); const eye = (q[0][1] + q[1][1]) / 2 > r.h / 2; S.up = { how: eye ? 'eye' : 'horizon', f: cam => upFromHorizon(cam, ...q), soft: eye ? eyeSoftness(r.cam, ...q, r.h) : lineSoftness(r.cam, ...q) }; S.noUp = false; end(); next(); if (!$('result').hidden) $('result').scrollIntoView({ block: 'start', behavior: 'smooth' });
  }], [low ? t.inside : t.below, () => { end(); horizonAt(!low); }, 'big ghost'], [t.noUp, () => { S.noUp = true; end(); next(); }, 'big ghost']]);
  const draw = () => {
    if (low) { img.style.maxHeight = 78 / top + 'vh'; fr.style.paddingBottom = pad * img.clientHeight + 'px'; aim(); }
    const w = c.clientWidth, h = img.clientHeight, d = Math.min(3, devicePixelRatio || 1), g = c.getContext('2d'); c.width = w * d; c.height = h * top * d; g.scale(d, d); const [a, b] = S.line.map(p => [p[0] * w, p[1] * h]), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], R = 20;
    g.lineWidth = 2; g.strokeStyle = '#ffc857'; g.beginPath(); g.moveTo(a[0] - u[0] * 3000, a[1] - u[1] * 3000); g.lineTo(a[0] - u[0] * R, a[1] - u[1] * R); g.moveTo(a[0] + u[0] * R, a[1] + u[1] * R); g.lineTo(b[0] - u[0] * R, b[1] - u[1] * R); g.moveTo(b[0] + u[0] * R, b[1] + u[1] * R); g.lineTo(b[0] + u[0] * 3000, b[1] + u[1] * 3000); g.stroke();
    for (const p of [a, b]) { g.beginPath(); g.arc(p[0], p[1], R, 0, 7); g.lineWidth = 3; g.strokeStyle = '#ffc857'; g.stroke(); g.beginPath(); g.arc(p[0], p[1], 1.5, 0, 7); g.fillStyle = '#ffc857'; g.fill(); }
    lp.hidden = hold < 0 || S.line[hold][1] > 1; if (lp.hidden) return; const p = S.line[hold], N = 150; lp.width = lp.height = N * d; lp.style.left = p[0] < .5 ? 'auto' : '10px'; lp.style.right = p[0] < .5 ? '10px' : 'auto';
    const lg = lp.getContext('2d'), span = Math.max(img.naturalWidth, img.naturalHeight) * .06, nx = p[0] * img.naturalWidth, ny = p[1] * img.naturalHeight; lg.fillStyle = '#000'; lg.fillRect(0, 0, N * d, N * d); lg.drawImage(img, nx - span / 2, ny - span / 2, span, span, 0, 0, N * d, N * d);
    try { const I = lg.getImageData(0, 0, N * d, N * d), q = I.data; let mx = 12; for (let i = 0; i < q.length; i += 16) mx = Math.max(mx, Math.min(q[i + 1], 200)); const k = 235 / mx; for (let i = 0; i < q.length; i += 4) { q[i] *= k; q[i + 1] *= k; q[i + 2] *= k; } lg.putImageData(I, 0, 0); } catch { }      // brighten a dark horizon
    lg.strokeStyle = '#ffc857'; lg.lineWidth = 1.5 * d; lg.beginPath(); lg.moveTo(N * d / 2 - u[0] * N * d, N * d / 2 - u[1] * N * d); lg.lineTo(N * d / 2 + u[0] * N * d, N * d / 2 + u[1] * N * d); lg.stroke();
  };
  function aim() {                                                                         // what this line says about the camera: easier to judge than the line itself
    const r = S.sol, z = upFromHorizon(r.cam, ...S.line.map(p => [(p[0] - .5) * r.w, (p[1] - .5) * r.h])), n = x => Math.round(Math.abs(x) / D), roll = Math.atan2(z[0], -z[1]); box.querySelector('.aim').textContent = t.aim(n(Math.asin(z[2])), n(roll));
  }
  const pos = e => { const r = fr.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height * top]; }, lim = (x, m = 1) => Math.min(m - .005, Math.max(.005, x));
  fr.onpointerdown = e => { const p = pos(e), r = fr.getBoundingClientRect(), d = S.line.map(q => Math.hypot((q[0] - p[0]) * r.width, (q[1] - p[1]) * r.height / top)); hold = d[0] < d[1] ? 0 : 1; if (d[hold] > 70) { hold = p[0] < .5 ? 0 : 1; if (S.line[0][0] > S.line[1][0]) hold = 1 - hold; } shift = [S.line[hold][0] - p[0], S.line[hold][1] - p[1]]; fr.setPointerCapture(e.pointerId); e.preventDefault(); draw(); };
  fr.onpointermove = e => { if (hold < 0) return; const p = pos(e); S.line[hold] = [lim(p[0] + shift[0]), lim(p[1] + shift[1], top)]; draw(); };
  fr.onpointerup = fr.onpointercancel = () => { hold = -1; draw(); };
  const end = () => { fr.onpointerdown = fr.onpointermove = fr.onpointerup = fr.onpointercancel = null; fr.className = ''; fr.style.paddingBottom = img.style.maxHeight = ''; lp.hidden = true; }; draw(); S.redraw = draw;
}

// ---------------------------------------------------------------- no vertical: a strip instead of a point
const retime = () => { S.asking = true; askTime(); };
function area() {
  const ms = utc(), a = ms != null && strip(S.cat, S.sol, ms, S.off); if (!a) return noPlace();
  S.view = area; S.ans = a; $('ask').replaceChildren(); $('doubt').replaceChildren(); show('result'); $('where').textContent = t.strip; $('coords').textContent = ''; $('sure').textContent = t.stripP; map.showStrip(a, null, ru);
  $('truth').replaceChildren(el('p', '', why() + ' ' + t.stripMore)); $('when').replaceChildren(...clockLine()); const h = el('button', 'small', t.redraw); h.onclick = drawHorizon; $('how').replaceChildren(t.stars(S.sol.stars.length), el('br'), h, fileNotes());
  setTimeout(async () => { const s = S, p = readPlace(await s.file.arrayBuffer()); if (S !== s || S.ans !== a || !p) return; const d = a.hit(p.lat, p.lon); map.showStrip(a, [p.lat, p.lon], ru); const q = el('p'); q.innerHTML = d ? t.stripOut(Math.round(d)) : t.stripIn; $('truth').prepend(q); }, 50);   // the coordinates are read only after the strip is on the map
}
const clockLine = () => { const b = el('button', 'link', t.fix); b.onclick = retime; return [...(utc() == null ? [] : [t.when(new Date(S.clock).toLocaleString(ru ? 'ru' : 'en-GB', { timeZone: 'UTC', dateStyle: 'long', timeStyle: 'short' }) + ', UTC' + offName(S.off)) + ' ']), b]; };

// ---------------------------------------------------------------- the answer
const deg = (x, a, b) => Math.abs(x).toFixed(2) + '° ' + (x < 0 ? b : a);
function answer() {
  S.view = answer; $('ask').replaceChildren(); show('result'); show('tools'); const ms = utc(), band = ms == null, r = locate(S.cat, S.sol, ms ?? S.clock ?? Date.now(), S.up.f), kmR = Math.round(radius(S.up.how, S.up.soft) * 111.2 / 5) * 5; S.ans = r; labels(r.zen);
  // From here on the answer is fixed, and only now the page looks at the coordinates in the file
  const show2 = place => {
    map.show({ guess: [r.lat, band ? 0 : r.lon], km: kmR, truth: place && [place.lat, place.lon], band, ru });
    const T1 = $('truth'); T1.replaceChildren(); const p = el('p'); if (place) { const d = band ? Math.abs(r.lat - place.lat) * 111.2 : km(r.lat, r.lon, place.lat, place.lon); p.innerHTML = band ? t.truthLat(Math.round(d)) : t.truth(Math.round(d)); } else p.textContent = t.truthNo; p.className = place ? '' : 'note'; T1.append(p);
    if (place?.ms && ms != null) { const dt = Math.round((place.ms - ms) / 6e4), q = Math.abs(dt); if (q >= 15 && q < 1200) { const r2 = locate(S.cat, S.sol, place.ms, S.up.f), b = el('button', 'small', t.useGps); b.onclick = () => { S.clock = place.ms + S.off * 6e4; next(); }; T1.append(el('p', 'note', t.gps(t.hm(q / 60 | 0, q % 60), Math.round(km(r2.lat, r2.lon, place.lat, place.lon)))), b); } }
  };
  if (band) { $('where').textContent = t.onlyLat(deg(r.lat, t.N, t.S)); $('coords').textContent = ''; $('sure').textContent = (S.up.how === 'eye' ? t.sureEye : t.onlyLatP)(kmR); }
  else {
    const { t: town, d } = townNear(r.lat, r.lon), n = townName(town, ru), c = countryOf(town, ru); $('where').textContent = S.up.how === 'eye' ? t.roughly : d < 60 ? t.near_(n, c) : t.from(Math.round(d / 10) * 10, n, c);
    $('coords').textContent = deg(r.lat, t.N, t.S) + ', ' + deg(r.lon, t.E, t.W); $('sure').textContent = (S.up.how === 'eye' ? t.sureEye : doubtClock(r, ms, S.off) ? t.sureIf : t.sure)(kmR);
  }
  const bad = band ? null : doubtClock(r, ms, S.off); $('doubt').replaceChildren(); if (bad) { const k = 'd' + bad[0].toUpperCase() + bad.slice(1); card($('doubt'), t[k], [t[k + 'P']], [[t.fix, retime, 'small']], 'card warn'); }
  $('when').replaceChildren(...clockLine());
  $('how').textContent = t.stars(S.sol.stars.length) + ' ' + t[S.up.how]; if (S.up.how !== 'horizon') { const q = el('button', 'link', S.up.how === 'eye' ? t.move : t.better); q.onclick = drawHorizon; $('how').append(el('br'), q); }
  requestAnimationFrame(() => S && setTimeout(async () => { const s = S, a = r; const place = readPlace(await s.file.arrayBuffer()); if (S === s && S.ans === a) show2(place); })); map.show({ guess: [r.lat, band ? 0 : r.lon], km: kmR, band, ru });
}
const [zin, zout] = $('zoom').children; zin.onclick = () => map.zoom(1 / 1.7); zout.onclick = () => map.zoom(1.7);
let rw = innerWidth; addEventListener('resize', () => { if (innerWidth === rw || !S?.sol?.ok) return; rw = innerWidth; if ($('frame').classList.contains('draw')) S.redraw(); else { labels(S.ans?.zen ?? null); map?.draw(); } });
words(); load(); window.__state = () => S;
