// A drawn sky for a known place and time: the solver must find the stars and the place, and refuse mirrored and empty pictures.
// node --test
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { D, unit, cross, dot, app, jd, starVectors, zenithAt, aberrationVector, refractAll, km } from '../js/astro.js';
import { Solver } from '../js/solve.js';
import { locate, strip, upFromLevel, upFromHorizon } from '../js/locate.js';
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

/** A JPEG with nothing but a camera block: maker, orientation and the given maker note. note(at) gets its own offset in the TIFF */
function fakeJpeg(make, note) {
  const b = Buffer.alloc(600), entry = (at, tag, type, n, v) => { b.writeUInt16LE(tag, at); b.writeUInt16LE(type, at + 2); b.writeUInt32LE(n, at + 4); b.writeUInt32LE(v, at + 8); };
  b.write('II*\0', 0, 'latin1'); b.writeUInt32LE(8, 4); b.writeUInt16LE(3, 8); entry(10, 0x10F, 2, make.length + 1, 60); entry(22, 0x112, 3, 1, 1); entry(34, 0x8769, 4, 1, 100); b.write(make, 60, 'latin1');
  b.writeUInt16LE(1, 100); entry(102, 0x927C, 7, 300, 200); note(b, entry, 200); const h = Buffer.from([0xFF, 0xD8, 0xFF, 0xE1, 0, 0]); h.writeUInt16BE(b.length + 8, 4); return new Uint8Array(Buffer.concat([h, Buffer.from('Exif\0\0', 'latin1'), b])).buffer;
}
test('reads the electronic level of cameras', () => {
  const i16 = x => x & 0xFFFF, panasonic = (r, p) => fakeJpeg('Panasonic', (b, e, at) => { b.write('Panasonic\0', at, 'latin1'); b.writeUInt16LE(2, at + 12); e(at + 14, 0x90, 3, 1, i16(r)); e(at + 26, 0x91, 3, 1, i16(p)); });
  const canon = (r, p) => fakeJpeg('Canon', (b, e, at) => { b.writeUInt16LE(1, at); e(at + 2, 0x4059, 9, 6, at + 40); b.writeInt32LE(r, at + 56); b.writeInt32LE(p, at + 60); });
  const olympus = (r, p, on) => fakeJpeg('OLYMPUS CORPORATION', (b, e, at) => { b.write('OLYMPUS\0II', at, 'latin1'); b.writeUInt16LE(1, at + 12); e(at + 14, 0x2020, 13, 1, 40); b.writeUInt16LE(2, at + 40); e(at + 42, 0x903, 8, 2, i16(r) + on * 65536); e(at + 54, 0x904, 8, 2, i16(p) + on * 65536); });
  for (const f of [panasonic(25, -300), canon(3575, 300), olympus(-25, 300, 1)]) assert.deepEqual(readInfo(f).level, { roll: 2.5, pitch: 30 });
  assert.equal(readInfo(panasonic(0, 0)).level, null, 'no sensor'); assert.equal(readInfo(olympus(-25, 300, 0)).level, null, 'the level is off'); assert.equal(readInfo(canon(9000, 0)).level, null, 'nonsense');
  assert.equal(readInfo(fakeJpeg('SONY', (b, e, at) => b.write('SONY DSC ', at, 'latin1'))).level, null);
  const near = (a, b) => a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 1e-9, a + ' / ' + b));
  near(upFromLevel({ roll: 0, pitch: 30 }, 1), [0, -Math.sqrt(3) / 2, .5]);                    // looks up: the zenith is ahead of the camera
  near(upFromLevel({ roll: 10, pitch: 0 }, 1), [-Math.sin(10 * D), -Math.cos(10 * D), 0]);      // turned clockwise: the zenith goes to the left
  near(upFromLevel({ roll: 90, pitch: 0 }, 6), [0, -1, 0]); near(upFromLevel({ roll: -90, pitch: 0 }, 8), [0, -1, 0]); // grip down is orientation 6, grip up is 8
});
test('a horizon below the photo', () => {
  const cam = { f: 1100, c: [0, 0], k: [-.05, .01], Rd: 1200 }, up = [0, -Math.cos(60 * D), Math.sin(60 * D)], y = 1100 * Math.tan(60 * D), z = upFromHorizon(cam, [-700, y], [700, y]);
  assert.ok(Math.acos(dot(z, up)) / D < 2, 'the camera looks 60 degrees up'); assert.ok(z[2] > .8);
});
