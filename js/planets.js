// Bright planets and the Moon, only for labels. JPL approximate elements (1800-2050), good to a few arcminutes.
import { D, app, tr, ofDate, unit, dot, sun } from './astro.js';
const EL = {  // a, e, I, L, long. of perihelion, node; then the same per century
  mercury: [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593, 0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
  venus: [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255, 0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418],
  earth: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0, 0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0],
  mars: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891, 0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
  jupiter: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, -0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
  saturn: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, -0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
};
function helio(n, j) {
  const T = (j - 2451545) / 36525, q = EL[n], [a, e, I, L, w, O] = [0, 1, 2, 3, 4, 5].map(i => q[i] + q[i + 6] * T), M = (((L - w) % 360 + 540) % 360 - 180) * D; let E = M;
  for (let i = 0; i < 12; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const x = a * (Math.cos(E) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(E), p = (w - O) * D, o = O * D, i = I * D, cp = Math.cos(p), sp = Math.sin(p), co = Math.cos(o), so = Math.sin(o), ci = Math.cos(i), si = Math.sin(i);
  const X = (cp * co - sp * so * ci) * x + (-sp * co - cp * so * ci) * y, Y = (cp * so + sp * co * ci) * x + (-sp * so + cp * co * ci) * y, Z = sp * si * x + cp * si * y, ec = 23.43928 * D;
  return [X, Y * Math.cos(ec) - Z * Math.sin(ec), Y * Math.sin(ec) + Z * Math.cos(ec)];
}
/** [{id, v: J2000 direction}] for a Julian date. zen (J2000 zenith), if known, moves the Moon by its parallax */
export function wanderers(j, zen) {
  const e = helio('earth', j), out = [];
  for (const n of ['mercury', 'venus', 'mars', 'jupiter', 'saturn']) { let p = helio(n, j), d = p.map((x, i) => x - e[i]); p = helio(n, j - Math.hypot(...d) * .0057755); out.push({ id: n, v: unit(p.map((x, i) => x - e[i])) }); }
  const T = (j - 2451545) / 36525, s = x => Math.sin(x * D);
  const lon = (218.316 + 481267.8813 * T + 6.29 * s(134.9 + 477198.85 * T) - 1.27 * s(259.2 - 413335.38 * T) + .66 * s(235.7 + 890534.23 * T) + .21 * s(269.9 + 954397.7 * T) - .19 * s(357.5 + 35999.05 * T) - .11 * s(186.6 + 966404.05 * T)) * D;
  const lat = (5.13 * s(93.3 + 483202.03 * T) + .28 * s(228.2 + 960400.87 * T) - .28 * s(318.3 + 6003.18 * T) - .17 * s(217.6 - 407332.2 * T)) * D, ec = (23.4393 - .013 * T) * D;
  const x = Math.cos(lat) * Math.cos(lon), y = Math.cos(lat) * Math.sin(lon), z = Math.sin(lat); let m = app(tr(ofDate(j)), [x, y * Math.cos(ec) - z * Math.sin(ec), y * Math.sin(ec) + z * Math.cos(ec)]);
  if (zen) m = unit(m.map((q, i) => q - zen[i] / 60.27));
  out.push({ id: 'moon', v: m, phase: (1 - dot(m, sun(j))) / 2 }); return out;
}
