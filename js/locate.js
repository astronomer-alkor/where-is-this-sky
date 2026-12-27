// Where the camera looked among the stars + where is up in the photo + UTC time -> a point on the map
import { D, dot, cross, unit, clamp, app, tr, jd, starVectors, aberrationVector, refractAll, place, zenithAt, sun } from './astro.js';
import { fit, ray } from './solve.js';

/** iPhone gravity sensor -> zenith in the axes of the displayed photo (x right, y down, z forward). null if it cannot be trusted */
export function upFromSensor(acc, orient, w, h) {
  const g = Math.hypot(...acc); if (!(g > .9 && g < 1.1)) return null;                      // the hand was shaking or the numbers are damaged
  if (orient === 1 && h > w) orient = acc[1] <= 0 ? 6 : 8;                                   // saved again with the pixels already turned
  const [x, y, z] = [acc[1], acc[0], acc[2]], q = { 1: [x, y], 6: [-y, x], 3: [-x, -y], 8: [y, -x] }[orient]; return q ? unit([q[0], q[1], z]) : null;
}
/** Two points of the horizon, pixels from the centre -> zenith in camera axes */
export function upFromHorizon(cam, a, b) {
  const l = a[0] <= b[0] ? [a, b] : [b, a]; let z = unit(cross(ray(...l[0], cam), ray(...l[1], cam))); return z[1] > 0 ? z.map(x => -x) : z;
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
export const radius = (how, soft = 0) => how === 'sensor' ? 2.2 : Math.max(.8, Math.hypot(.75, 2.2 * soft));

export const sunAltitude = (lat, lon, ms) => Math.asin(clamp(dot(zenithAt(lat, lon, jd(ms)), sun(jd(ms))), -1, 1)) / D;
/** Do the clock and the time zone agree with the sky? off: minutes east of UTC. Returns null, 'date', 'day' or 'zone' */
export function doubtClock(p, ms, off) {
  if (sunAltitude(p.lat, p.lon, ms) > -5) return 'date';                                     // the sky in the photo belongs to daytime on that date
  const west = off / 4 - 48, east = off / 4 + 16; let low = 99;                              // longitudes where such a time zone is used
  for (let l = west; l <= east; l += 4) low = Math.min(low, sunAltitude(p.lat, l, ms)); if (low > -5) return 'day';
  const d = ((off / 4 - p.lon + 540) % 360 + 360) % 360 - 180; return d < -20 || d > 52 ? 'zone' : null;
}
