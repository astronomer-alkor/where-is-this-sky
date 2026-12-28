// Where the camera looked among the stars + where is up in the photo + UTC time -> a point on the map
import { D, dot, cross, unit, clamp, app, tr, jd, starVectors, vec, aberrationVector, refractAll, place, zenithAt, sun } from './astro.js';
import { fit, ray } from './solve.js';

/** iPhone gravity sensor -> zenith in the axes of the displayed photo (x right, y down, z forward). null if it cannot be trusted */
export function upFromSensor(acc, orient, w, h) {
  const g = Math.hypot(...acc); if (!(g > .9 && g < 1.1)) return null;                      // the hand was shaking or the numbers are damaged
  if (orient === 1 && h > w) orient = acc[1] <= 0 ? 6 : 8;                                   // saved again with the pixels already turned
  const [x, y, z] = [acc[1], acc[0], acc[2]], q = turn(x, y, orient); return q ? unit([q[0], q[1], z]) : null;
}
/** Electronic level of a camera -> the same */
export function upFromLevel({ roll, pitch }, orient) {
  const r = roll * D, p = pitch * D, x = -Math.sin(r) * Math.cos(p), y = -Math.cos(r) * Math.cos(p), q = turn(x, y, orient); return q ? unit([...q, Math.sin(p)]) : null;
}
/** From the axes of the sensor to the axes of the photo as it is shown */
const turn = (x, y, orient) => ({ 1: [x, y], 6: [-y, x], 3: [-x, -y], 8: [y, -x] })[orient];
/** The same as ray(), but outside the photo, where the lens distortion was never measured, it stays as it is in the corner */
const look = (x, y, cam) => {
  const r = Math.hypot(x - cam.c[0], y - cam.c[1]); if (r <= cam.Rd) return ray(x, y, cam); const q = cam.Rd / r, [a, b, c] = ray(cam.c[0] + (x - cam.c[0]) * q, cam.c[1] + (y - cam.c[1]) * q, cam); return unit([a / q, b / q, c]);
};
/** Error of a horizon placed by eye below the photo, degrees: my guess, not a measurement. The further below the edge, the bigger. a, b: the ends of the line, h: height of the photo */
export function eyeSoftness(cam, a, b, h) {
  const down = y => Math.atan((y - cam.c[1]) / cam.f) / D; return 5 + .2 * Math.max(0, down((a[1] + b[1]) / 2) - down(h / 2));
}
/** Two points of the horizon, pixels from the centre -> zenith in camera axes */
export function upFromHorizon(cam, a, b) {
  const l = a[0] <= b[0] ? [a, b] : [b, a]; let z = unit(cross(look(...l[0], cam), look(...l[1], cam))); return z[1] > 0 ? z.map(x => -x) : z;
}
/** How far the zenith moves, degrees rms, if each end of the line is off by `deg` */
export function lineSoftness(cam, a, b, deg = .15) {
  const px = deg * D * cam.f, z = upFromHorizon(cam, a, b); let s = 0, n = 0;
  for (const i of [-1, 1]) for (const k of [-1, 1]) { const q = upFromHorizon(cam, [a[0], a[1] + i * px], [b[0], b[1] + k * px]); s += Math.acos(clamp(dot(q, z), -1, 1)) ** 2; n++; }
  return Math.sqrt(s / n) / D;
}
/** sol: result of Solver; ms: Unix time; up: cam -> zenith in camera axes. Returns {lat, lon, zen, elev, cam} */
export function locate(cat, sol, ms, up) {
  const j = jd(ms), V = starVectors(cat, 2000 + (j - 2451545) / 365.25), ab = aberrationVector(j);
  for (let i = 0; i < V.length; i += 3) { const v = unit([V[i] + ab[0], V[i + 1] + ab[1], V[i + 2] + ab[2]]); V[i] = v[0]; V[i + 1] = v[1]; V[i + 2] = v[2]; }
  let cam = sol.cam, z; const refit = W => { cam = fit(sol.points, sol.stars, cam, W); z = unit(app(cam.R, up(cam))); };
  refit(V); refit(V); for (let i = 0; i < 3; i++) refit(refractAll(V, z));
  const [lat, lon] = place(z, j); return { lat, lon, zen: z, elev: Math.asin(clamp(dot(z, [cam.R[2], cam.R[5], cam.R[8]]), -1, 1)) / D, cam };
}
/** Radius of the circle that should hold the true place about nine times out of ten, degrees on the globe (see the README) */
export const radius = (how, soft = 0) => how === 'sensor' ? 2.2 : how === 'level' ? 3 : how === 'eye' ? soft : Math.max(.8, Math.hypot(.75, 2.2 * soft));

/** No sensor and no horizon: where the photo could come from if the phone was held upright, not leaning left or right by more than LEAN degrees.
 *  Then the zenith lies near the vertical axis of the frame, and on the map that is a strip. It is cut where the recognised stars would be under
 *  the horizon, where it was not night yet, and where the time zone of the clock is not used. The lean was under 6° on 24 of 27 test photos (see the README).
 *  Returns {rows: grid of unit vectors on the Earth, cells: which squares of the grid are in, hit(lat, lon): km to the strip} or null */
const LEAN = 6, BACK = 10, STEP = 1;
export function strip(cat, sol, ms, off) {
  const j = jd(ms), V = starVectors(cat, 2000 + (j - 2451545) / 365.25), W = sol.stars.map(([, i]) => [V[3 * i], V[3 * i + 1], V[3 * i + 2]]), S = sun(j), R = sol.cam.R;
  const spare = Math.max(2, Math.round(.02 * W.length)), night = Math.sin(-6 * D), low = Math.sin(-.6 * D);   // a few matches are lamps on the ground
  const earth = (a, b) => { const z = app(R, [Math.sin(b * D), -Math.sin(a * D) * Math.cos(b * D), Math.cos(a * D) * Math.cos(b * D)]), [lat, lon] = place(z, j); return { z, lat, lon, v: vec(lon * D, lat * D) }; };
  const can = ({ z, lon }) => { if (dot(z, S) > night) return false; if (offZone(lon, off)) return false; let bad = 0; for (const w of W) if (dot(w, z) < low && ++bad > spare) return false; return true; };
  const rows = [], cells = [], mid = []; for (let a = -BACK; a <= 180; a += STEP) { rows.push([]); for (let b = -LEAN; b <= LEAN; b += STEP) rows.at(-1).push(earth(a, b).v); }
  for (let i = 0; i + 1 < rows.length; i++) { cells.push([]); for (let k = 0; k + 1 < rows[0].length; k++) { const e = earth(-BACK + (i + .5) * STEP, -LEAN + (k + .5) * STEP), ok = can(e); cells[i].push(ok); if (ok) mid.push(e.v); } }
  return mid.length ? { rows, cells, mid, hit: (lat, lon) => { const v = vec(lon * D, lat * D), d = Math.acos(clamp(Math.max(...mid.map(m => dot(m, v))), -1, 1)); return d < .75 * STEP * D ? 0 : d * 6371; } } : null;
}
/** Is this longitude too far from the ones where the time zone is used? off: minutes east of UTC */
const offZone = (lon, off) => { const d = ((off / 4 - lon + 540) % 360 + 360) % 360 - 180; return d < -20 || d > 52; };

export const sunAltitude = (lat, lon, ms) => Math.asin(clamp(dot(zenithAt(lat, lon, jd(ms)), sun(jd(ms))), -1, 1)) / D;
/** Do the clock and the time zone agree with the sky? off: minutes east of UTC. Returns null, 'date', 'day' or 'zone' */
export function doubtClock(p, ms, off) {
  if (sunAltitude(p.lat, p.lon, ms) > -5) return 'date';                                     // the sky in the photo belongs to daytime on that date
  const west = off / 4 - 48, east = off / 4 + 16; let low = 99;                              // longitudes where such a time zone is used
  for (let l = west; l <= east; l += 4) low = Math.min(low, sunAltitude(p.lat, l, ms)); if (low > -5) return 'day';
  return offZone(p.lon, off) ? 'zone' : null;
}
