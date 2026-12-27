// A drawn sky for a known place and time: the solver must find the stars and the place, and refuse mirrored and empty pictures.
// node --test
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { D, unit, cross, dot, app, jd, starVectors, zenithAt, aberrationVector, refractAll, km } from '../js/astro.js';
import { Solver } from '../js/solve.js';
import { locate, strip } from '../js/locate.js';
import { seen } from '../js/labels.js';
import { readInfo } from '../js/exif.js';

const cat = JSON.parse(fs.readFileSync(new URL('../data/stars.json', import.meta.url))), solver = new Solver(cat);
const W = 1500, H = 2000, F35 = 26, F = F35 / 43.27 * Math.hypot(W, H);
function random(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

/** The camera looks `alt` degrees above the horizon with the given roll */
function draw(lat, lon, ms, az, alt, roll, seed) {
  const rnd = random(seed), gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(6.2832 * rnd()), j = jd(ms), z = zenithAt(lat, lon, j), ab = aberrationVector(j), V = starVectors(cat, 2000 + (j - 2451545) / 365.25);
  for (let i = 0; i < V.length; i += 3) V.set(unit([V[i] + ab[0], V[i + 1] + ab[1], V[i + 2] + ab[2]]), i);
  const A = refractAll(V, z), pole = [0, 0, 1], east = unit(cross(pole, z)), north = cross(z, east), a = az * D, h = alt * D;
  const mix = (...p) => [0, 1, 2].map(i => p.reduce((s, [k, v]) => s + k * v[i], 0));
  const look = mix([Math.cos(h) * Math.sin(a), east], [Math.cos(h) * Math.cos(a), north], [Math.sin(h), z]), r0 = unit(cross(look, z)), d0 = cross(look, r0), c = Math.cos(roll * D), s = Math.sin(roll * D);
  const R = [...mix([c, r0], [s, d0]), ...mix([-s, r0], [c, d0]), ...look], cam = { R, f: F, k1: 0, k2: 0, cx: 0, cy: 0 };
  const g = new Float32Array(W * H); for (let i = 0; i < g.length; i++) g[i] = 25 + 2.5 * gauss();
  for (let i = 0; i < cat.length; i++) {
    const v = [A[3 * i], A[3 * i + 1], A[3 * i + 2]], q = app(R, v), mag = cat[i][4]; if (q[2] < .3 || dot(v, z) < 0 || mag > 6) continue;
    const x = F * q[0] / q[2] + W / 2 + .25 * gauss(), y = F * q[1] / q[2] + H / 2 + .25 * gauss(), peak = 200 * 10 ** (-.4 * (mag - 2.5));
    for (let v2 = Math.max(0, Math.round(y) - 6); v2 < Math.min(H, y + 7); v2++) for (let u = Math.max(0, Math.round(x) - 6); u < Math.min(W, x + 7); u++) g[v2 * W + u] += peak * Math.exp(-((u + .5 - x) ** 2 + (v2 + .5 - y) ** 2) / 4.5);
  }
  for (let i = 0; i < g.length; i++) g[i] = Math.min(255, g[i]); return { g, up: unit(app(R, z)) };
}
const PLACES = [['Tenerife', 28.3, -16.5, '2026-08-12T01:00:00Z', 200, 40, 5, 11], ['Atacama', -23.0, -67.8, '2025-06-20T03:30:00Z', 90, 60, -20, 22], ['Tromso', 69.6, 18.9, '2026-01-15T20:00:00Z', 330, 35, 0, 33]];

for (const [name, lat, lon, when, az, alt, roll, seed] of PLACES) test(name, () => {
  const ms = Date.parse(when), { g, up } = draw(lat, lon, ms, az, alt, roll, seed), year = +when.slice(0, 4), r = solver.solve(g, W, H, F35, year); assert.ok(r.ok, 'stars recognised');
  const p = locate(cat, r, ms, () => up), miss = km(p.lat, p.lon, lat, lon); console.log(name, r.stars.length, 'stars, missed by', miss.toFixed(1), 'km'); assert.ok(miss < 5, `missed by ${miss} km`);
  const q = strip(cat, r, ms, Math.round(lon / 15) * 60), away = q.hit(lat, lon); Math.abs(up[0]) < Math.sin(6 * D) ? assert.equal(away, 0, 'inside the strip') : assert.ok(away > 0, 'a leaning phone is outside'); assert.ok(q.hit(-lat, lon + 180) > 5000, 'the strip is not the whole Earth');
  const m = g.slice(); for (let y = 0; y < H; y++) m.subarray(y * W, y * W + W).reverse(); assert.ok(!solver.solve(m, W, H, F35, year).ok, 'a mirrored sky does not exist');
});
test('noise is not a sky', () => { const rnd = random(5), g = new Float32Array(W * H).map(() => 20 + 12 * rnd()); assert.ok(!solver.solve(g, W, H, F35, 2026).ok); });
test('only stars visible in the photo get a label', () => {
  const sol = { points: [[10, 10], [300, 40], [-200, 90]], stars: [[0, 7]], cam: { f: 1500 } };
  assert.deepEqual(seen(sol, 7, [10.4, 10]), [10, 10], 'matched star');
  assert.deepEqual(seen(sol, 8, [302, 41]), [300, 40], 'bright point a little off');
  assert.equal(seen(sol, 9, [320, 40]), null, 'hidden star');
  assert.equal(seen(sol, 9, [11, 10]), null, 'the point belongs to another star');
});
test('tells why there is no tilt', () => {
  const b = fs.readFileSync(new URL('../examples/coruna.jpg', import.meta.url)), at = (b, s) => b.indexOf(Buffer.from(s, 'latin1')), info = b => readInfo(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  let i = info(b); assert.equal(i.kind, 'JPEG'); assert.equal(i.model, 'iPhone 16'); assert.ok(i.apple.includes(8)); assert.ok(Math.abs(Math.hypot(...i.acc) - 1) < .1);
  const n = Buffer.from(b), o = at(n, 'Apple iOS\0'), k = [...Array(n.readUInt16BE(o + 14)).keys()].map(x => o + 16 + 12 * x).find(x => n.readUInt16BE(x) === 8); n.writeUInt16BE(0x7777, k); i = info(n); assert.equal(i.acc, null); assert.ok(i.apple.length > 10, 'the note is there, the tilt is not');
  n.write('Other', o, 'latin1'); i = info(n); assert.equal(i.apple, null, 'not an Apple note'); assert.ok(i.note > 100);
  i = info(Buffer.from([0xFF, 0xD8, 0xFF, 0xDB, 0, 4, 0, 0, 0xFF, 0xD9])); assert.equal(i.exif, false); assert.equal(i.model, '');
});
