// The sky without libraries. Angles are in radians unless a name says otherwise. Vectors are plain [x, y, z].
export const D = Math.PI / 180;
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = v => { const n = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / n, v[1] / n, v[2] / n]; };
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const vec = (ra, de) => [Math.cos(de) * Math.cos(ra), Math.cos(de) * Math.sin(ra), Math.sin(de)];
// Matrices are row-major arrays of 9
export const mul = (A, B) => { const C = Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[3 * i + j] = A[3 * i] * B[j] + A[3 * i + 1] * B[3 + j] + A[3 * i + 2] * B[6 + j]; return C; };
export const app = (A, v) => [A[0] * v[0] + A[1] * v[1] + A[2] * v[2], A[3] * v[0] + A[4] * v[1] + A[5] * v[2], A[6] * v[0] + A[7] * v[1] + A[8] * v[2]];
export const tr = A => [A[0], A[3], A[6], A[1], A[4], A[7], A[2], A[5], A[8]];
const Rx = a => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, s, 0, -s, c]; };
const Ry = a => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 1, 0, s, 0, c]; };
const Rz = a => { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, -s, c, 0, 0, 0, 1]; };

/** Julian date from Unix milliseconds (UTC) */
export const jd = ms => 2440587.5 + ms / 864e5;

/** Star directions for a given year (proper motion applied), J2000 axes. cat rows: [ra°, dec°, pmra "/yr, pmdec "/yr, mag, name, isProper] */
export function starVectors(cat, year) {
  const V = new Float64Array(cat.length * 3), dy = (year - 2000) / 3600 * D;
  cat.forEach((s, i) => { const de = s[1] * D, v = vec(s[0] * D + s[2] * dy / Math.cos(de), de + s[3] * dy); V.set(v, 3 * i); });
  return V;
}

/** Main nutation terms, good to about 0.5″ */
function nutation(T) {
  const Om = (125.04452 - 1934.136261 * T) * D, L = (280.4665 + 36000.7698 * T) * D, Lm = (218.3165 + 481267.8813 * T) * D;
  const dpsi = -17.20 * Math.sin(Om) - 1.32 * Math.sin(2 * L) - 0.23 * Math.sin(2 * Lm) + 0.21 * Math.sin(2 * Om);
  const deps = 9.20 * Math.cos(Om) + 0.57 * Math.cos(2 * L) + 0.10 * Math.cos(2 * Lm) - 0.09 * Math.cos(2 * Om);
  return [dpsi / 3600 * D, deps / 3600 * D];
}

/** J2000 -> true equator and equinox of date (IAU 1976 precession, main nutation terms) */
export function ofDate(j) {
  const T = (j + 69.2 / 86400 - 2451545) / 36525, a = D / 3600;
  const z1 = (2306.2181 * T + 0.30188 * T ** 2 + 0.017998 * T ** 3) * a, z2 = (2306.2181 * T + 1.09468 * T ** 2 + 0.018203 * T ** 3) * a, th = (2004.3109 * T - 0.42665 * T ** 2 - 0.041833 * T ** 3) * a;
  const P = mul(mul(Rz(-z2), Ry(th)), Rz(-z1)), e = (23.439291 - 0.0130042 * T) * D, [dp, de] = nutation(T);
  return mul(mul(mul(Rx(-(e + de)), Rz(-dp)), Rx(e)), P);
}

/** Greenwich apparent sidereal time */
export function gast(j) {
  const T = (j - 2451545) / 36525, g = 280.46061837 + 360.98564736629 * (j - 2451545) + 0.000387933 * T ** 2, e = (23.439291 - 0.0130042 * T) * D;
  return g * D + nutation(T)[0] * Math.cos(e);
}

/** Annual aberration, up to 20″ */
export function aberrationVector(j) {
  const n = j - 2451545, g = (357.528 + 0.9856003 * n) * D, lam = (280.460 + 0.9856474 * n + 1.915 * Math.sin(g)) * D, e = 23.4393 * D, k = 20.496 / 3600 * D;
  return [k * Math.sin(lam), -k * Math.cos(lam) * Math.cos(e), -k * Math.cos(lam) * Math.sin(e)];
}

/** How much higher a star at true altitude h looks (Sæmundsson, 1010 hPa, 10 °C) */
export const refraction = h => { const d = Math.max(h / D, -1.5); return Math.max(1.02 / Math.tan((d + 10.3 / (d + 5.11)) * D), 0) / 60 * D; };

/** Lift every direction in V towards the zenith by refraction */
export function refractAll(V, zen) {
  const W = new Float64Array(V.length);
  for (let i = 0; i < V.length; i += 3) {
    const v = [V[i], V[i + 1], V[i + 2]], s = clamp(dot(v, zen), -1, 1), r = refraction(Math.asin(s));
    const t = unit([zen[0] - s * v[0], zen[1] - s * v[1], zen[2] - s * v[2]]), c = Math.cos(r), q = Math.sin(r);
    W[i] = v[0] * c + t[0] * q; W[i + 1] = v[1] * c + t[1] * q; W[i + 2] = v[2] * c + t[2] * q;
  }
  return W;
}

/** Zenith (J2000 vector) + time -> [latitude°, longitude° east] */
export function place(zen, j) {
  const v = app(ofDate(j), zen), lon = (Math.atan2(v[1], v[0]) - gast(j)) / D;
  return [Math.asin(clamp(v[2], -1, 1)) / D, ((lon + 540) % 360 + 360) % 360 - 180];
}
export const zenithAt = (lat, lon, j) => app(tr(ofDate(j)), vec(lon * D + gast(j), lat * D));

export function km(a, b, c, d) {
  const p = vec(b * D, a * D), q = vec(d * D, c * D);
  return 6371 * 2 * Math.asin(Math.min(1, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) / 2));
}

/** Direction to the Sun, J2000 axes, good to about 0.02° */
export function sun(j) {
  const n = j - 2451545, g = (357.528 + 0.9856003 * n) * D, lam = (280.460 + 0.9856474 * n + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * D, e = (23.439 - 4e-7 * n) * D;
  return app(tr(ofDate(j)), [Math.cos(lam), Math.sin(lam) * Math.cos(e), Math.sin(lam) * Math.sin(e)]);
}
