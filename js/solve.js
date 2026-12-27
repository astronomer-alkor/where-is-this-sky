// Points on a photo -> which stars they are and where the camera looked. No hint about place, time or direction is used.
// Camera axes: x right, y down, z forward. R (row-major 3x3) turns a camera ray into J2000 axes.
import { D, clamp, mul, starVectors } from './astro.js';
export const LONG = 2000;            // photos are reduced to this many pixels on the long side
export const ACCEPT = -10;           // log10 of the chance that a match this good is a coincidence

// ---------------------------------------------------------------- image filters
const refl = (i, n) => { while (i < 0 || i >= n) i = i < 0 ? -i - 1 : 2 * n - 1 - i; return i; };
function gauss(a, w, h, sigma) {
  const r = Math.floor(4 * sigma + .5), k = new Float32Array(2 * r + 1); let t = 0;
  for (let i = -r; i <= r; i++) t += k[i + r] = Math.exp(-i * i / (2 * sigma * sigma));
  for (let i = 0; i < k.length; i++) k[i] /= t;
  const b = new Float32Array(w * h), o = new Float32Array(w * h), row = new Float32Array(Math.max(w, h) + 2 * r);
  for (let y = 0; y < h; y++) {
    for (let x = -r; x < w + r; x++) row[x + r] = a[y * w + refl(x, w)];
    for (let x = 0; x < w; x++) { let s = 0; for (let i = 0; i <= 2 * r; i++) s += k[i] * row[x + i]; b[y * w + x] = s; }
  }
  for (let y = 0; y < h; y++) for (let i = -r; i <= r; i++) {
    const q = refl(y + i, h) * w, c = k[i + r], p = y * w; for (let x = 0; x < w; x++) o[p + x] += c * b[q + x];
  }
  return o;
}
/** Sliding-histogram median, window n x n; values are quantised to `step` */
function median(a, w, h, n, step) {
  const B = 4096, r = n >> 1, half = n * n >> 1, q = new Int16Array(w * h), o = new Float32Array(w * h), H = new Int32Array(B);
  for (let i = 0; i < q.length; i++) q[i] = clamp(Math.round(a[i] / step), 0, B - 1);
  for (let y = 0; y < h; y++) {
    H.fill(0); let m = 0, below = 0;                          // below: how many values are smaller than m
    const rows = []; for (let j = -r; j <= r; j++) rows.push(refl(y + j, h) * w);
    for (let i = -r; i <= r; i++) { const x = refl(i, w); for (const p of rows) H[q[p + x]]++; }
    for (let x = 0; x < w; x++) {
      if (x) {
        const add = refl(x + r, w), del = refl(x - r - 1, w);
        for (const p of rows) { let v = q[p + add]; H[v]++; if (v < m) below++; v = q[p + del]; H[v]--; if (v < m) below--; }
      }
      while (below > half) below -= H[--m];
      while (below + H[m] <= half) below += H[m++];
      o[y * w + x] = m * step;
    }
  }
  return o;
}
/** Linear enlargement, corners aligned */
function enlarge(a, w, h, W, H) {
  const o = new Float32Array(W * H), sx = W > 1 ? (w - 1) / (W - 1) : 0, sy = H > 1 ? (h - 1) / (H - 1) : 0;
  for (let y = 0; y < H; y++) {
    const fy = y * sy, y0 = Math.min(fy | 0, h - 1), y1 = Math.min(y0 + 1, h - 1), ty = fy - y0;
    for (let x = 0; x < W; x++) {
      const fx = x * sx, x0 = Math.min(fx | 0, w - 1), x1 = Math.min(x0 + 1, w - 1), tx = fx - x0;
      o[y * W + x] = (a[y0 * w + x0] * (1 - tx) + a[y0 * w + x1] * tx) * (1 - ty) + (a[y1 * w + x0] * (1 - tx) + a[y1 * w + x1] * tx) * ty;
    }
  }
  return o;
}
const med = a => { const n = a.length; a.sort(); return n & 1 ? a[n >> 1] : (a[n / 2 - 1] + a[n / 2]) / 2; };

/** grey: Float32Array w*h, 0..255. Returns points [x, y, flux, roundness, roughness, snr, texture, haloFlux], brightest first */
export function detect(grey, w, h) {
  const sw = w >> 2, sh = h >> 2, small = new Float32Array(sw * sh);
  for (let y = 0; y < sh * 4; y++) for (let x = 0; x < sw * 4; x++) small[(y >> 2) * sw + (x >> 2)] += grey[y * w + x] / 16;
  const bgs = enlarge(median(small, sw, sh, 9, 1 / 16), sw, sh, sw * 4, sh * 4), d = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d[y * w + x] = grey[y * w + x] - bgs[Math.min(y, sh * 4 - 1) * sw * 4 + Math.min(x, sw * 4 - 1)];
  const s = gauss(d, w, h, 1.1), by = Math.max(1, h / 50 | 0), bx = Math.max(1, w / 50 | 0), N = new Float32Array(by * bx);
  for (let i = 0; i < by; i++) for (let j = 0; j < bx; j++) {     // local noise: spread inside 50 px blocks
    const y0 = i * h / by | 0, y1 = (i + 1) * h / by | 0, x0 = j * w / bx | 0, x1 = (j + 1) * w / bx | 0, v = new Float32Array((y1 - y0) * (x1 - x0)); let n = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) v[n++] = s[y * w + x];
    const m = med(v); for (let k = 0; k < n; k++) v[k] = Math.abs(v[k] - m); N[i * bx + j] = 1.4826 * med(v);
  }
  const noise = enlarge(median(N, bx, by, 3, 1 / 64), bx, by, w, h);
  // sky is smooth; grass, leaves, houses and water are not
  const m5 = median(small, sw, sh, 5, 1 / 16), g25 = gauss(m5, sw, sh, 2.5); for (let i = 0; i < m5.length; i++) m5[i] = Math.abs(m5[i] - g25[i]);
  const tex = median(m5, sw, sh, 17, 1 / 128), pk = [];
  for (let y = 6; y < h - 6; y++) for (let x = 6; x < w - 6; x++) {
    const p = y * w + x, v = s[p]; if (v <= 5 * Math.max(noise[p], .25)) continue;
    let ok = true; for (let j = -3; j <= 3 && ok; j++) for (let i = -3; i <= 3; i++) if (s[p + j * w + i] > v) { ok = false; break; }
    if (ok) pk.push(p);
  }
  pk.sort((a, b) => s[b] - s[a]);
  const out = [], P = new Float32Array(441), refl1 = (i, n) => i < 0 ? -i : i >= n ? 2 * n - 2 - i : i, R2 = new Int16Array(441), ring = [], c2 = [];
  for (let i = 0; i < 441; i++) { const x = i % 21 - 10, y = (i / 21 | 0) - 10; R2[i] = x * x + y * y; if (R2[i] > 64 && R2[i] <= 100) ring.push(i); if (R2[i] <= 2) c2.push(i); }
  const rv = new Float32Array(ring.length);
  for (const p of pk.slice(0, 4000)) {
    const px = p % w, py = p / w | 0;
    for (let j = 0; j < 21; j++) { const q = refl1(py + j - 10, h) * w; for (let i = 0; i < 21; i++) P[j * 21 + i] = d[q + refl1(px + i - 10, w)]; }
    ring.forEach((r, i) => rv[i] = P[r]); const b = med(rv), peak = Math.max(s[p], 1e-3);
    let top = -1e9, nb = 0, nt = 0; for (const i of c2) top = Math.max(top, P[i] - b);
    for (let i = 0; i < 441; i++) if (R2[i] <= 49 && R2[i] > 16) { nt++; if (P[i] - b > .35 * top) nb++; }
    const big = nb / nt > .15, lim = big ? 49 : 20;                // a large overexposed star
    let f = 0, cx = 0, cy = 0, F = 0, F7 = 0;
    for (let i = 0; i < 441; i++) {
      const v = P[i] - b, r = R2[i]; if (r <= (big ? 49 : 9)) F += v; if (r > 12 && r <= 49) F7 += v;
      if (r <= lim && v > 0) { f += v; cx += v * (i % 21 - 10); cy += v * ((i / 21 | 0) - 10); }
    }
    if (f <= 0) continue; cx /= f; cy /= f; let xx = 0, yy = 0, xy = 0;
    for (let i = 0; i < 441; i++) { const v = P[i] - b; if (R2[i] <= lim && v > 0) { const x = i % 21 - 10 - cx, y = (i / 21 | 0) - 10 - cy; xx += v * x * x; yy += v * y * y; xy += v * x * y; } }
    xx /= f; yy /= f; xy /= f; const t = Math.sqrt((xx - yy) ** 2 + 4 * xy * xy), aa = (xx + yy + t) / 2, bb = (xx + yy - t) / 2;
    ring.forEach((r, i) => rv[i] = Math.abs(P[r] - b)); const rough = 1.4826 * med(rv) / peak;
    out.push([px + cx, py + cy, Math.max(F * (big ? 1 : 1.15), 1e-3), Math.sqrt(Math.max(bb, .01) / Math.max(aa, .01)), rough, s[p] / Math.max(noise[p], .25), tex[Math.min(py >> 2, sh - 1) * sw + Math.min(px >> 2, sw - 1)] + .05, Math.max(F7, 1e-3)]);
  }
  return out.slice(0, 1600);
}

/** Order of trust: bright, round, on a smooth background, not too many from one corner of the frame */
function rank(A, w, h, glow) {
  if (!A.length) return [];
  const T = A.map(a => a[6]).sort((a, b) => a - b), q = .15 * (T.length - 1), i0 = Math.floor(q), t0 = Math.max(T[i0] + (q - i0) * ((T[i0 + 1] ?? T[i0]) - T[i0]), .15);
  const sc = A.map(a => Math.log(glow ? a[7] : a[2]) + 1.2 * Math.log(clamp(a[3], .15, 1)) - Math.log(1 + 3 * a[4]) - 1.3 * Math.log(Math.max(a[6] / t0 / 1.5, 1)));
  const o = A.map((_, i) => i).sort((a, b) => sc[b] - sc[a]).slice(0, 400), cnt = {}, keep = [];
  for (const i of o) {
    if (keep.some(([j]) => (A[i][0] - A[j][0]) ** 2 + (A[i][1] - A[j][1]) ** 2 < 100)) continue;
    const c = (A[i][0] * 5 / w | 0) * 10 + (A[i][1] * 5 / h | 0); cnt[c] = (cnt[c] || 0) + 1; keep.push([i, sc[i] - .12 * Math.max(cnt[c] - 3, 0)]);
  }
  return keep.sort((a, b) => b[1] - a[1]).slice(0, 70).map(k => A[k[0]]);
}

// ---------------------------------------------------------------- the sky as a lookup table on a cube
const FN = 512;
class Cube {
  constructor(V, mag, mlim, tol) {
    let n = 0; while (n < mag.length && mag[n] < mlim) n++;
    const T = this.T = new Float32Array(6 * FN * FN).fill(Math.log(.45)), area = Math.PI * tol * tol / 41253, ct = Math.cos(tol * D);
    for (let i = n - 1; i >= 0; i--) {                             // faint to bright: a bright star matters more
      const val = Math.min(5, Math.log(.55 / (area * Math.max(i + 1, 12)))), v = [V[3 * i], V[3 * i + 1], V[3 * i + 2]];
      for (let f = 0; f < 6; f++) {
        const ax = f >> 1, z = f & 1 ? -v[ax] : v[ax]; if (z < .5) continue;
        const u = v[(ax + 1) % 3] / z, t = v[(ax + 2) % 3] / z, r = tol * D * (1 + u * u + t * t) * 1.1, c = x => clamp(Math.floor((x + 1) / 2 * FN), 0, FN - 1);
        if (u - r > 1 || u + r < -1 || t - r > 1 || t + r < -1) continue;
        for (let a = c(t - r); a <= c(t + r); a++) for (let b = c(u - r); b <= c(u + r); b++) {
          const U = (b + .5) / FN * 2 - 1, W = (a + .5) / FN * 2 - 1; if ((z + v[(ax + 1) % 3] * U + v[(ax + 2) % 3] * W) / Math.sqrt(1 + U * U + W * W) >= ct) T[(f * FN + a) * FN + b] = val;
        }
      }
    }
  }
}
const frameDeg2 = (hw, hh, f) => 4 * Math.asin(clamp(hw * hh / Math.sqrt((hw * hw + f * f) * (hh * hh + f * f)), -1, 1)) / D ** 2;

const lnf = [0]; for (let i = 1; i < 4000; i++) lnf.push(lnf[i - 1] + Math.log(i));
/** log10 of the chance to get k or more hits out of n at random */
function logtail(k, n, p) {
  p = clamp(p, 1e-9, .999); const t = []; for (let j = k; j <= n; j++) t.push(lnf[n] - lnf[j] - lnf[n - j] + j * Math.log(p) + (n - j) * Math.log1p(-p));
  const m = Math.max(...t); return (m + Math.log(t.reduce((s, x) => s + Math.exp(x - m), 0))) / Math.LN10;
}

/** Pixel offsets from the centre -> unit ray. k: radial distortion, r in half-diagonals (Rd) */
export function ray(x, y, cam) {
  x -= cam.c[0]; y -= cam.c[1]; const r2 = (x * x + y * y) / (cam.Rd * cam.Rd), g = (1 + cam.k[0] * r2 + cam.k[1] * r2 * r2) / cam.f, a = x * g, b = y * g, n = 1 / Math.sqrt(a * a + b * b + 1);
  return [a * n, b * n, n];
}
/** J2000 direction -> pixel offset from the centre, or null */
export function project(X, Y, Z, cam) {
  const R = cam.R, z = X * R[2] + Y * R[5] + Z * R[8]; if (z <= .05) return null;
  const u = (X * R[0] + Y * R[3] + Z * R[6]) / z * cam.f, v = (X * R[1] + Y * R[4] + Z * R[7]) / z * cam.f, r = Math.hypot(u, v), k = cam.k; let x = r;
  if (r > 3 * cam.Rd) return null;
  if (k[0] || k[1]) for (let i = 0; i < 12; i++) { const r2 = Math.min((x / cam.Rd) ** 2, 1.5); x = r / (1 + k[0] * r2 + k[1] * r2 * r2); }
  if (!(x < 1.15 * cam.Rd)) return null; const g = x / Math.max(r, 1e-9); return [u * g + cam.c[0], v * g + cam.c[1]];
}

/** Gauss-Newton with a soft-L1 loss: rotation, focal length, distortion, centre. m: pairs [pointIndex, starIndex] */
export function fit(P, m, cam, V, full = true) {
  const n = m.length, on = [1, 1, 1, 1, full && n >= 9, full && n >= 22, full && n >= 16, full && n >= 16], id = on.map((o, i) => o ? i : -1).filter(i => i >= 0), q = id.length, C = 1.5;
  let c = { ...cam, k: [on[4] ? cam.k[0] : 0, on[5] ? cam.k[1] : 0], c: on[6] ? [...cam.c] : [0, 0] };
  const nr = 3 * n + 4, res = (cm, r) => {
    for (let i = 0; i < n; i++) {
      const p = P[m[i][0]], v = ray(p[0], p[1], cm), s = 3 * m[i][1], R = cm.R;
      for (let a = 0; a < 3; a++) r[3 * i + a] = (R[3 * a] * v[0] + R[3 * a + 1] * v[1] + R[3 * a + 2] * v[2] - V[s + a]) * cm.f;
    }
    r[3 * n] = cm.k[0] / .08; r[3 * n + 1] = cm.k[1] / .05; r[3 * n + 2] = cm.c[0] / (.015 * cm.Rd); r[3 * n + 3] = cm.c[1] / (.015 * cm.Rd);   // mild expectation: little distortion, centre in the centre
  }, cost = r => { let s = 0; for (let i = 0; i < nr; i++) s += Math.sqrt(1 + (r[i] / C) ** 2) - 1; return s; };
  const step = (cm, dp) => {
    const [a, b, g] = dp, t = Math.hypot(a, b, g); let R = cm.R;
    if (t > 1e-14) { const x = a / t, y = b / t, z = g / t, s = Math.sin(t), o = 1 - Math.cos(t), h = 1 - o; R = mul([h + o * x * x, o * x * y - s * z, o * x * z + s * y, o * x * y + s * z, h + o * y * y, o * y * z - s * x, o * x * z - s * y, o * y * z + s * x, h + o * z * z], R); }
    return { ...cm, R, f: cm.f * Math.exp(dp[3]), k: [cm.k[0] + dp[4], cm.k[1] + dp[5]], c: [cm.c[0] + dp[6], cm.c[1] + dp[7]] };
  };
  const eps = [1e-6, 1e-6, 1e-6, 1e-6, 1e-5, 1e-5, 1e-2, 1e-2], J = id.map(() => new Float64Array(nr)), r = new Float64Array(nr), r1 = new Float64Array(nr); let lam = 1e-4;
  res(c, r); let F = cost(r);
  for (let it = 0; it < 25; it++) {
    id.forEach((p, a) => { const dp = Array(8).fill(0); dp[p] = eps[p]; res(step(c, dp), r1); for (let i = 0; i < nr; i++) J[a][i] = (r1[i] - r[i]) / eps[p]; });
    const A = id.map(() => Array(q).fill(0)), g = Array(q).fill(0);
    for (let i = 0; i < nr; i++) { const w = 1 / Math.sqrt(1 + (r[i] / C) ** 2); for (let a = 0; a < q; a++) { g[a] -= w * J[a][i] * r[i]; for (let b = 0; b <= a; b++) A[a][b] += w * J[a][i] * J[b][i]; } }
    let done = false, moved = false;
    for (let t = 0; t < 6; t++) {
      const L = A.map((row, a) => row.map((x, b) => a === b ? x * (1 + lam) + 1e-12 : b < a ? x : 0)), y = [...g]; let ok = true;     // Cholesky
      for (let a = 0; a < q && ok; a++) for (let b = 0; b <= a; b++) { let s = L[a][b]; for (let k = 0; k < b; k++) s -= L[a][k] * L[b][k]; if (a === b) { if (s <= 0) { ok = false; break; } L[a][a] = Math.sqrt(s); } else L[a][b] = s / L[b][b]; }
      if (!ok) { lam = Math.max(lam * 10, 1e-6); continue; }
      for (let a = 0; a < q; a++) { for (let k = 0; k < a; k++) y[a] -= L[a][k] * y[k]; y[a] /= L[a][a]; }
      for (let a = q - 1; a >= 0; a--) { for (let k = a + 1; k < q; k++) y[a] -= L[k][a] * y[k]; y[a] /= L[a][a]; }
      const dp = Array(8).fill(0); id.forEach((p, a) => dp[p] = y[a]); const c1 = step(c, dp); res(c1, r1); const F1 = cost(r1);
      if (F1 <= F) { done = F - F1 < 1e-7 * (F + 1e-9); c = c1; F = F1; r.set(r1); lam = Math.max(lam / 10, 1e-9); moved = true; break; }
      lam *= 10;
    }
    if (done || !moved) break;
  }
  return c;
}

/** Phone lenses bend straight lines a little. A strong bend means the fit has gone astray */
const sane = cam => Math.abs(cam.k[0]) < .15 && Math.abs(cam.k[1]) < .12 && Math.hypot(...cam.c) < .2 * cam.Rd;

export class Solver {
  /** cat: rows sorted by magnitude, see astro.js */
  constructor(cat) { this.cat = cat; this.mag = cat.map(s => s[4]); this.year = null; this.cubes = {}; }
  setYear(y) { if (y !== this.year) { this.year = y; this.V = starVectors(this.cat, y); this.cubes = {}; } }
  /** How deep the table goes depends on the field of view: about 45 catalogue stars in the frame */
  cube(area) {
    const n = 45 * 41253 / area; let best, bd = 1e9;
    for (const q of [[4.6, .75], [5.2, .55], [5.8, .4], [6.3, .3]]) { const d = Math.abs(Math.log(n / this.count(q[0]))); if (d < bd) { bd = d; best = q; } }
    return this.cubes[best[0]] ??= new Cube(this.V, this.mag, ...best);
  }
  count(m) { let a = 0, b = this.mag.length; while (a < b) { const c = a + b >> 1; if (this.mag[c] < m) a = c + 1; else b = c; } return a; }

  /** Which focal lengths (35 mm equivalents) to try */
  static focals(f35, w, h) {
    if (f35) { const q = [1, .985, 1.015, .97, 1.03, .955, 1.045, 1.06, .94, 1.08, 1.1, 1.12], l = q.map(x => f35 * x); if (Math.max(w, h) / Math.min(w, h) > 1.6) l.push(...q.slice(0, 5).map(x => f35 * 1.09 * x)); return l; }
    const geo = (a, b, n) => Array.from({ length: n }, (_, i) => a * (b / a) ** (i / (n - 1))); return [...geo(12, 40, 42), ...geo(41, 80, 34)];
  }
  static points(A, w, h, glow) { return rank(A, w, h, glow).map(a => [a[0] - w / 2, a[1] - h / 2]); }

  /** Pair voting for one focal length (pixels). Returns {tried, best: [[score, R, f], ...]} */
  vote(P, f, w, h, keep = 40, deep = false) {
    // deep: for photos where the most trusted points are faint stars. More catalogue stars, fewer points
    const area = frameDeg2(w / 2, h / 2, f) / (deep ? 3.5 : 1), T = this.cube(area).T, V = this.V, n = this.count(this.mag[clamp(Math.trunc(13 * 41253 / area), 130, 1600)]);
    const cam = { f, k: [0, 0], c: [0, 0], Rd: Math.hypot(w, h) / 2 }, v = P.slice(0, 44).map(p => ray(p[0], p[1], cam)), nr = v.length, np = Math.min(deep ? 20 : 28, nr), pairs = []; let smax = 0;
    for (let i = 0; i < np; i++) for (let j = i + 1; j < np; j++) { const s = Math.acos(clamp(v[i][0] * v[j][0] + v[i][1] * v[j][1] + v[i][2] * v[j][2], -1, 1)); if (s > 4 * D) { pairs.push([i, j, s]); smax = Math.max(smax, s); } }
    if (!pairs.length) return { tried: 0, best: [] };
    // catalogue pairs, sorted by separation into narrow bins
    const top = smax * 1.03, BW = .05 * D, nb = Math.ceil(top / BW) + 2, cnt = new Int32Array(nb + 1), cmin = Math.cos(top), cmax = Math.cos(3 * D); let m = 0;
    if (!this.ps || this.ps.length < n * (n - 1) / 2) { this.ps = new Float32Array(n * (n - 1) / 2); this.pi = new Int16Array(this.ps.length); this.pj = new Int16Array(this.ps.length); this.po = new Int32Array(this.ps.length); }
    const { ps, pi, pj, po } = this;
    for (let i = 0; i < n; i++) { const x = V[3 * i], y = V[3 * i + 1], z = V[3 * i + 2]; for (let j = i + 1; j < n; j++) { const c = x * V[3 * j] + y * V[3 * j + 1] + z * V[3 * j + 2]; if (c > cmin && c < cmax) { ps[m] = Math.acos(c); pi[m] = i; pj[m] = j; cnt[(ps[m] / BW | 0) + 1]++; m++; } } }
    for (let i = 0; i < nb; i++) cnt[i + 1] += cnt[i]; const pos = cnt.slice(); for (let i = 0; i < m; i++) po[pos[ps[i] / BW | 0]++] = i;
    // best hypotheses in a min-heap
    const K = 6000, hs = new Float32Array(K).fill(-1e9), hr = Array(K), L = new Float64Array(nr * 3), FH = FN / 2; let tried = 0;
    const push = (s, R) => { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= K) break; if (c + 1 < K && hs[c + 1] < hs[c]) c++; if (hs[c] >= s) break; hs[i] = hs[c]; hr[i] = hr[c]; i = c; } hs[i] = s; hr[i] = R; };
    for (const [i, j, s] of pairs) {
      const a = v[i], b = v[j]; let x0 = a[0] + b[0], x1 = a[1] + b[1], x2 = a[2] + b[2], q = 1 / Math.hypot(x0, x1, x2); x0 *= q; x1 *= q; x2 *= q;
      let z0 = a[1] * b[2] - a[2] * b[1], z1 = a[2] * b[0] - a[0] * b[2], z2 = a[0] * b[1] - a[1] * b[0]; q = 1 / Math.hypot(z0, z1, z2); z0 *= q; z1 *= q; z2 *= q;
      const y0 = z1 * x2 - z2 * x1, y1 = z2 * x0 - z0 * x2, y2 = z0 * x1 - z1 * x0;
      for (let k = 0; k < nr; k++) { const r = v[k]; L[3 * k] = r[0] * x0 + r[1] * x1 + r[2] * x2; L[3 * k + 1] = r[0] * y0 + r[1] * y1 + r[2] * y2; L[3 * k + 2] = r[0] * z0 + r[1] * z1 + r[2] * z2; }
      const tol = .012 * s + .15 * D, lo = s - tol, hi = s + tol, e = cnt[Math.min(nb - 1, hi / BW | 0) + 1];
      for (let p = cnt[Math.max(0, lo / BW | 0)]; p < e; p++) {
        const o = po[p], sp = ps[o]; if (sp < lo || sp > hi) continue; const A = 3 * pi[o], B = 3 * pj[o];
        const ax = V[A], ay = V[A + 1], az = V[A + 2], bx = V[B], by = V[B + 1], bz = V[B + 2];
        let X0 = ax + bx, X1 = ay + by, X2 = az + bz, g = 1 / Math.sqrt(X0 * X0 + X1 * X1 + X2 * X2); X0 *= g; X1 *= g; X2 *= g;
        let Z0 = ay * bz - az * by, Z1 = az * bx - ax * bz, Z2 = ax * by - ay * bx; g = 1 / Math.sqrt(Z0 * Z0 + Z1 * Z1 + Z2 * Z2); Z0 *= g; Z1 *= g; Z2 *= g;
        let Y0 = Z1 * X2 - Z2 * X1, Y1 = Z2 * X0 - Z0 * X2, Y2 = Z0 * X1 - Z1 * X0;
        for (let sw = 0; sw < 2; sw++) {                         // the pair may be matched either way round
          if (sw) { Y0 = -Y0; Y1 = -Y1; Y2 = -Y2; Z0 = -Z0; Z1 = -Z1; Z2 = -Z2; }
          let sum = 0; const need = hs[0]; tried++;
          for (let k = 0, c = 0; k < nr; k++, c += 3) {
            const l0 = L[c], l1 = L[c + 1], l2 = L[c + 2], x = X0 * l0 + Y0 * l1 + Z0 * l2, y = X1 * l0 + Y1 * l1 + Z1 * l2, z = X2 * l0 + Y2 * l1 + Z2 * l2;
            const xa = x < 0 ? -x : x, ya = y < 0 ? -y : y, za = z < 0 ? -z : z; let t;
            if (xa >= ya && xa >= za) { const h = FH / xa; t = ((x < 0 ? FN : 0) + ((z * h + FH) | 0)) * FN + ((y * h + FH) | 0); }
            else if (ya >= za) { const h = FH / ya; t = ((y < 0 ? 3 * FN : 2 * FN) + ((x * h + FH) | 0)) * FN + ((z * h + FH) | 0); }
            else { const h = FH / za; t = ((z < 0 ? 5 * FN : 4 * FN) + ((y * h + FH) | 0)) * FN + ((x * h + FH) | 0); }
            sum += T[t];
          }
          if (sum > need) push(sum, [X0 * x0 + Y0 * y0 + Z0 * z0, X0 * x1 + Y0 * y1 + Z0 * z1, X0 * x2 + Y0 * y2 + Z0 * z2, X1 * x0 + Y1 * y0 + Z1 * z0, X1 * x1 + Y1 * y1 + Z1 * z1, X1 * x2 + Y1 * y2 + Z1 * z2, X2 * x0 + Y2 * y0 + Z2 * z0, X2 * x1 + Y2 * y1 + Z2 * z1, X2 * x2 + Y2 * y2 + Z2 * z2]);
        }
      }
    }
    const all = []; for (let i = 0; i < K; i++) if (hr[i]) all.push([hs[i], hr[i], f]); all.sort((a, b) => b[0] - a[0]);
    const best = [], lim = 1 + 2 * Math.cos(2 * D);
    for (const c of all) { if (best.every(u => { let t = 0; for (let i = 0; i < 9; i++) t += u[1][i] * c[1][i]; return t < lim; })) best.push(c); if (best.length >= keep) break; }
    return { tried, best };
  }

  match(P, np, cam, w, h, n, tol) {
    const { V, mag } = this, S = [], cand = []; np = Math.min(np, P.length); n = Math.min(n, mag.length);
    for (let i = 0; i < n; i++) { const q = project(V[3 * i], V[3 * i + 1], V[3 * i + 2], cam); if (q && Math.abs(q[0]) < w / 2 && Math.abs(q[1]) < h / 2) S.push([q[0], q[1], i]); }
    S.sort((a, b) => a[0] - b[0]); const X = S.map(s => s[0]);
    for (let a = 0; a < np; a++) {
      const [x, y] = P[a]; let i = 0, e = X.length; while (i < e) { const c = i + e >> 1; if (X[c] < x - tol) i = c + 1; else e = c; }
      const near = []; for (; i < X.length && X[i] <= x + tol; i++) { const d = Math.hypot(S[i][0] - x, S[i][1] - y); if (d < tol) near.push([d, S[i][2]]); }
      if (near.length > 3) { near.sort((p, q) => p[0] - q[0]); near.length = 3; }
      for (const [d, s] of near) cand.push([d + tol * .15 * mag[s], a, s]);
    }
    cand.sort((a, b) => a[0] - b[0]); const ua = new Set, ub = new Set, m = [];
    for (const [, a, b] of cand) if (!ua.has(a) && !ub.has(b)) { ua.add(a); ub.add(b); m.push([a, b]); }
    return { m, n: S.length };
  }

  refine(P, cam, w, h) {
    let best = null; const A = w * h;
    for (const [tol, ml, nd] of [[1.3, 4, 30], [.8, 4.4, 36], [.5, 4.8, 45], [.3, 5, 60], [.2, 5.5, 70], [.15, 5.5, 70]]) {
      const { m } = this.match(P, nd, cam, w, h, this.count(ml), Math.max(tol * D * cam.f, 2.5)); if (m.length < 4) return null; cam = fit(P, m, cam, this.V);
    }
    if (!sane(cam)) return null;
    const n = Math.min(60, P.length);
    for (const ml of [4, 4.5, 5, 5.5, 6]) for (const tol of [.1, .2]) {       // which catalogue depth suits this photo
      const px = Math.max(tol * D * cam.f, 2), { m, n: nc } = this.match(P, n, cam, w, h, this.count(ml), px);
      for (const top of [20, 35, n]) {
        if (top > n) continue; const hits = m.filter(x => x[0] < top).length; if (hits < 4) continue;
        const L = logtail(hits, top, 1 - Math.exp(-nc * Math.PI * px * px / A)); if (!best || L < best.L) best = { L, cam, hits, top, ml };
      }
    }
    return best;
  }

  /** Candidates from all focal lengths -> the answer */
  finish(A, P, C, tried, w, h, known, deep = false) {
    const Rd = Math.hypot(w, h) / 2, Q = []; C.sort((a, b) => b[0] - a[0]);
    const magAt = (n, a, lo, hi) => this.count(clamp(this.mag[Math.min(Math.trunc(n * 41253 / a), this.mag.length - 1)], lo, hi));
    for (const [, R, f] of C.slice(0, known ? 2000 : 1500)) for (const depth of deep ? [[90, 4.8, 6], [250, 5.4, 6.5]] : [[25, 3.8, 5.8], [90, 4.8, 6]]) {     // quick fit: rotation and focal length only. Some photos show bright stars best, some lose them to overexposure
      let cam = { R, f, k: [0, 0], c: [0, 0], Rd }; const { m } = this.match(P, 30, cam, w, h, magAt(depth[0], frameDeg2(w / 2, h / 2, f), depth[1], depth[2]), (f < 1.2 * Rd ? 1.3 : .9) * D * f); if (m.length < 4) continue;
      cam = fit(P, m, cam, this.V, false); if (!(cam.f / f > .85 && cam.f / f < 1.18)) continue;                       // also drops NaN
      const px = .45 * D * cam.f, r = this.match(P, 40, cam, w, h, magAt(50, frameDeg2(w / 2, h / 2, cam.f), 4.4, 6.4), px), q = logtail(r.m.length, Math.min(40, P.length), 1 - Math.exp(-r.n * Math.PI * px * px / (w * h)));
      if (Number.isFinite(q)) Q.push([q, cam]);
    }
    Q.sort((a, b) => a[0] - b[0]); let best = null;
    for (const [, cam] of Q.slice(0, 60)) { const b = this.refine(P, cam, w, h); if (b && (!best || b.L < best.L)) best = b; }
    if (!best) return { ok: false, L: 0, n: A.length };
    best.L += Math.log10(Math.max(tried, 1)) + 1.5;                          // correction for the number of hypotheses tried
    const all = A.map(a => [a[0] - w / 2, a[1] - h / 2]); let cam = best.cam, m = [];
    if (best.L < -3) {
      const nn = this.count(best.ml + .3);
      for (let i = 0; i < 4; i++) { const r = this.match(all, 1e9, cam, w, h, nn, Math.max(.12 * D * cam.f, 2)); if (r.m.length < 5) break; const next = fit(all, r.m, cam, this.V); if (!sane(next)) break; cam = next; }
      m = this.match(all, 1e9, cam, w, h, nn, Math.max(.1 * D * cam.f, 1.8)).m;
      const err = x => { const v = ray(...all[x[0]], cam), R = cam.R, s = 3 * x[1]; return Math.hypot(...[0, 1, 2].map(a => R[3 * a] * v[0] + R[3 * a + 1] * v[1] + R[3 * a + 2] * v[2] - this.V[s + a])); };
      const e = m.map(err), md = med(Float64Array.from(e)); m = m.filter((_, i) => e[i] < 4 * md + 1e-4); best.rms = Math.sqrt(m.reduce((s, x) => s + err(x) ** 2, 0) / Math.max(m.length, 1)) / D * 60;
    }
    return { ok: best.L < ACCEPT, L: best.L, hits: best.hits, top: best.top, rms: best.rms, cam, stars: m, points: all, w, h, f35: cam.f * 43.27 / (2 * Rd), n: A.length };
  }

  /** The attempts in order, [focal length, ranking by halo, deep]: focal length from the file, four ways; then every focal length from 12 to 80 mm */
  static attempts(f35) { return [...(f35 ? [[f35, false, false], [f35, true, false], [f35, false, true], [f35, true, true]] : []), [null, false, false], [null, true, false]]; }
  /** Everything in one thread. The page spreads vote() over several workers instead. */
  solve(grey, w, h, f35, year) {
    this.setYear(year); const A = detect(grey, w, h); let best = null; const diag = Math.hypot(w, h);
    for (const [f, glow, deep] of Solver.attempts(f35)) {
      const P = Solver.points(A, w, h, glow); if (P.length < 8) return { ok: false, L: 0, n: A.length, few: true };
      let C = [], tried = 0; for (const x of Solver.focals(f, w, h)) { const r = this.vote(P, x * diag / 43.27, w, h, f ? 200 : 40, deep); tried += r.tried; C.push(...r.best); }
      const b = this.finish(A, P, C, tried, w, h, !!f, deep); if (!best || b.L < best.L) best = b; if (best.ok) break;
    }
    return best;
  }
}
