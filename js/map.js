// A small map without tiles: azimuthal projection around the answer, Natural Earth outlines from data/map.bin.
import { D, vec, cross, unit, dot, clamp } from './astro.js';
let layers, towns; const EDGE = 2.2;                                                            // radians: nothing is drawn further than this from the centre
export function loadMap(buf, t) {
  const a = new Int16Array(buf); layers = []; towns = t;
  for (let i = 0; i < a.length;) { const kind = a[i], n = a[i + 1], v = new Float32Array(3 * n), ll = a.subarray(i + 2, i + 2 + 2 * n); for (let k = 0; k < n; k++) v.set(vec(ll[2 * k] / 32767 * Math.PI, ll[2 * k + 1] / 32767 * Math.PI), 3 * k); layers.push({ kind, n, v, ll }); i += 2 + 2 * n; }
}
const inside = (l, lon, lat) => { let c = false; const x = lon / 180 * 32767, y = lat / 180 * 32767, a = l.ll; for (let i = 0, j = l.n - 1; i < l.n; j = i++) { const yi = a[2 * i + 1], yj = a[2 * j + 1]; if (yi > y !== yj > y && x < (a[2 * j] - a[2 * i]) * (y - yi) / (yj - yi) + a[2 * i]) c = !c; } return c; };
/** Town that best names the point: near, and preferably large */
export function townNear(lat, lon) { const v = vec(lon * D, lat * D); let best, b = 1e9; for (const t of towns.towns) { const d = Math.acos(clamp(dot(v, vec(t[4] * D, t[3] * D)), -1, 1)) * 6371, s = d + 12 * t[5]; if (s < b) { b = s; best = { t, d }; } } return best; }
export const townName = (t, ru) => ru && t[1] || t[0];
export const countryOf = (t, ru) => { const c = towns.countries[t[2]]; return c ? (ru && c[1] || c[0]) : ''; };

export class SkyMap {
  constructor(canvas) {
    this.c = canvas; this.g = canvas.getContext('2d'); this.at = [0, 0]; this.half = 600; const pts = new Map(); let gap = 0;
    canvas.onpointerdown = e => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; };
    canvas.onpointermove = e => {
      const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1], n = pts.size; pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (n === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) this.zoom(gap / d); gap = d; }
      const k = this.half / 6371 / (Math.min(this.w, this.h) / 2) / D / n; this.at = [clamp(this.at[0] + dy * k, -89, 89), this.at[1] - dx * k / Math.max(.2, Math.cos(this.at[0] * D))]; this.later();
    };
    canvas.onpointerup = canvas.onpointercancel = e => { pts.delete(e.pointerId); gap = 0; };
    canvas.onwheel = e => { e.preventDefault(); this.zoom(Math.exp(clamp(e.deltaY, -60, 60) * .006)); };
  }
  zoom(k) { this.half = clamp(this.half * k, 60, 9000); this.later(); }
  later() { this.raf ||= requestAnimationFrame(() => { this.raf = 0; this.draw(); }); }
  /** s: {guess: [lat, lon], km, truth: [lat, lon] or null, band: true if only the latitude is known, strip: result of strip() instead of guess and km, ru} */
  show(s) { this.s = s; this.at = [...s.guess]; let far = s.km; if (s.truth) far = Math.max(far, Math.acos(clamp(dot(vec(s.truth[1] * D, s.truth[0] * D), vec(s.guess[1] * D, s.guess[0] * D)), -1, 1)) * 6371); this.half = clamp(far * 1.7, 260, 9000); if (s.band) this.half = 6000; this.draw(); }
  showStrip(strip, truth, ru) { const c = unit(strip.mid.reduce((q, m) => [q[0] + m[0], q[1] + m[1], q[2] + m[2]], [0, 0, 0])), far = v => Math.acos(clamp(dot(v, c), -1, 1)) * 6371; this.s = { strip, truth, ru }; this.at = [Math.asin(c[2]) / D, Math.atan2(c[1], c[0]) / D]; this.half = clamp(Math.max(...strip.mid.map(far), truth ? far(vec(truth[1] * D, truth[0] * D)) : 0) * 1.12, 600, 9000); this.draw(); }
  frame() { const z = vec(this.at[1] * D, this.at[0] * D), e = unit(cross([0, 0, 1], z)), n = cross(z, e); return { z, e, n }; }
  draw() {
    if (!this.s || !layers) return; const { c, g } = this, dpr = Math.min(3, devicePixelRatio || 1), w = this.w = c.clientWidth, h = this.h = c.clientHeight; if (!w) return; if (c.width !== Math.round(w * dpr)) c.width = Math.round(w * dpr); if (c.height !== Math.round(h * dpr)) c.height = Math.round(h * dpr);
    const k = Math.min(w, h) / 2 / (this.half / 6371), { z, e, n } = this.frame(), cx = w / 2, cy = h / 2, view = Math.hypot(w, h) / 2 / k, s = this.s, out = [0, 0, 0];
    const put = (x, y, q) => { const u = x * e[0] + y * e[1] + q * e[2], v = x * n[0] + y * n[1] + q * n[2], t = x * z[0] + y * z[1] + q * z[2], r = Math.hypot(u, v), a = Math.atan2(r, t), m = Math.min(a, EDGE) * k / (r || 1); out[0] = cx + u * m; out[1] = cy - v * m; out[2] = a; };
    const pt = (lat, lon) => { put(...vec(lon * D, lat * D)); return [...out]; };
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#11151b'; g.fillRect(0, 0, w, h); g.lineJoin = 'round'; const anti = [-this.at[0], ((this.at[1] + 360) % 360 + 360) % 360 - 180], land = new Path2D(), coast = new Path2D(), border = new Path2D(), unsure = new Path2D();
    const minStep = .7; let flip = false;
    for (const l of layers) {
      let near = 9; const v = l.v; for (let i = 0; i < 3 * l.n; i += 3 * Math.max(1, l.n >> 5)) near = Math.min(near, Math.acos(clamp(v[i] * z[0] + v[i + 1] * z[1] + v[i + 2] * z[2], -1, 1)));
      if (l.kind === 1 ? near > EDGE : near > view + .35) continue;
      const p = l.kind === 1 ? land : l.kind === 2 ? coast : l.kind === 3 ? border : unsure; let px = 1e9, py = 1e9, pen = false;
      for (let i = 0; i < 3 * l.n; i += 3) {
        put(v[i], v[i + 1], v[i + 2]); const [x, y, a] = out; if (l.kind > 1 && a > view + .1) { pen = false; continue; }
        if (pen && Math.abs(x - px) + Math.abs(y - py) < minStep) continue; pen ? p.lineTo(x, y) : p.moveTo(x, y); pen = true; px = x; py = y;
      }
      if (l.kind === 1) { p.closePath(); if (l.n > 300 && inside(l, anti[1], anti[0])) flip = !flip; }
    }
    if (flip) { land.moveTo(cx + EDGE * k, cy); land.arc(cx, cy, EDGE * k, 0, 7); }                // the land that holds the opposite side of the Earth is drawn inside out
    g.fillStyle = '#333a45'; g.fill(land, 'evenodd'); g.lineWidth = .8; g.strokeStyle = '#76808d'; g.stroke(coast); g.strokeStyle = '#5c6572'; g.stroke(border); g.setLineDash([3, 3]); g.stroke(unsure); g.setLineDash([]);
    // the answer
    const ring = new Path2D(), line = new Path2D(); let first = true; g.strokeStyle = '#ffc857'; g.fillStyle = 'rgba(255,200,87,.14)'; g.lineWidth = 2;
    if (s.band) { for (const d of [-s.km / 111.2, s.km / 111.2]) { first = true; for (let l = 0; l <= 360; l += 2) { const q = pt(clamp(s.guess[0] + d, -89.9, 89.9), s.guess[1] + l); if (q[2] > EDGE - .1) { first = true; continue; } first ? line.moveTo(q[0], q[1]) : line.lineTo(q[0], q[1]); first = false; } } g.stroke(line); }
    else if (s.strip) {
      const { rows, cells } = s.strip, on = (i, k) => !!cells[i]?.[k], q = rows.map(r => r.map(v => { put(...v); return [...out]; }));
      for (let i = 0; i < cells.length; i++) for (let k = 0; k < cells[0].length; k++) {
        if (!on(i, k)) continue; const c = [q[i][k], q[i][k + 1], q[i + 1][k + 1], q[i + 1][k]]; if (c.some(p => p[2] > EDGE - .1)) continue;
        if (!on(i, k - 1)) { let e = k; while (on(i, e + 1)) e++; const b = [c[0], q[i][e + 1], q[i + 1][e + 1], c[3]]; b.forEach((p, n) => n ? ring.lineTo(p[0], p[1]) : ring.moveTo(p[0], p[1])); ring.closePath(); }
        [[i - 1, k], [i, k + 1], [i + 1, k], [i, k - 1]].forEach((n, e) => { if (on(...n)) return; const a = c[e], b = c[(e + 1) % 4]; line.moveTo(a[0], a[1]); line.lineTo(b[0], b[1]); });
      }
      g.fillStyle = 'rgba(255,200,87,.22)'; g.fill(ring); g.lineCap = 'round'; g.stroke(line);
    } else {
      const zz = vec(s.guess[1] * D, s.guess[0] * D), ee = unit(cross([0, 0, 1], zz)), nn = cross(zz, ee), r = s.km / 6371; for (let i = 0; i < 90; i++) { const a = i * 4 * D, q = [0, 1, 2].map(j => zz[j] * Math.cos(r) + (ee[j] * Math.cos(a) + nn[j] * Math.sin(a)) * Math.sin(r)); put(...q); i ? ring.lineTo(out[0], out[1]) : ring.moveTo(out[0], out[1]); } ring.closePath(); g.fill(ring); g.stroke(ring);
    }
    // towns: larger first, no overlaps
    const taken = [], put2 = (x, y, W, H) => { if (taken.some(b => x < b[0] + b[2] && b[0] < x + W && y < b[1] + b[3] && b[1] < y + H)) return false; taken.push([x, y, W, H]); return true; };
    const G = s.band || s.strip ? null : pt(...s.guess), T = s.truth && pt(...s.truth); if (G) put2(G[0] - 9, G[1] - 9, 18, 18); if (T) put2(T[0] - 9, T[1] - 9, 18, 18);
    g.font = '12px system-ui, sans-serif'; g.textBaseline = 'middle'; const lim = this.half > 3000 ? 1 : this.half > 1500 ? 2 : this.half > 700 ? 4 : this.half > 350 ? 7 : 10; let shown = 0;
    if (!this.sorted) this.sorted = [...towns.towns].sort((a, b) => a[5] - b[5]);
    for (const t of this.sorted) {
      if (t[5] > lim || shown > 16) break; const [x, y, a] = pt(t[3], t[4]); if (a > view || x < 8 || y < 10 || y > h - 10 || x > w - 20) continue; const name = townName(t, s.ru), tw = g.measureText(name).width; let tx = x + 6; if (tx + tw > w - 4) tx = x - 6 - tw; if (tx < 4 || !put2(Math.min(tx, x) - 5, y - 9, tw + 14, 18)) continue;
      g.fillStyle = '#aab2bd'; g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(17,21,27,.8)'; g.strokeText(name, tx, y); g.fillText(name, tx, y); shown++;
    }
    if (G && T) { g.setLineDash([5, 4]); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(G[0], G[1]); g.lineTo(T[0], T[1]); g.stroke(); g.setLineDash([]); }
    const dotAt = (q, fill) => { g.beginPath(); g.arc(q[0], q[1], 6, 0, 7); g.fillStyle = fill; g.fill(); g.lineWidth = 2; g.strokeStyle = '#11151b'; g.stroke(); }; if (G) dotAt(G, '#ffc857'); if (T) dotAt(T, '#7fe0a8');
    // scale bar
    const nice = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000].filter(q => q / 6371 * k < w * .35).pop() || 10, L = nice / 6371 * k; g.strokeStyle = g.fillStyle = '#c9ced6'; g.lineWidth = 2; g.beginPath(); g.moveTo(12, h - 12); g.lineTo(12 + L, h - 12); g.stroke(); g.fillText(nice + (s.ru ? ' км' : ' km'), 12, h - 24);
  }
}
