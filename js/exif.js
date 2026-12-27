// What the camera wrote into the file. readInfo() never looks at the GPS block. Only readPlace() does, and the page calls it after the answer is on the screen.
const str = (b, o, n) => { let s = ''; for (let i = 0; i < n && o + i < b.length; i++) s += String.fromCharCode(b[o + i]); return s; };
/** Offset of the TIFF header inside a JPEG, HEIC, PNG or WebP file, or -1 */
function findTiff(b) {
  const tiff = o => { const s = str(b, o, 4); return s === 'II*\0' || s === 'MM\0*'; };
  if (b[0] === 0xFF && b[1] === 0xD8) {
    for (let o = 2; o + 4 < b.length && b[o] === 0xFF;) { const m = b[o + 1], n = b[o + 2] << 8 | b[o + 3]; if (m === 0xDA) break; if (m === 0xE1 && str(b, o + 4, 6) === 'Exif\0\0' && tiff(o + 10)) return o + 10; o += 2 + n; }
    return -1;
  }
  for (let o = b.indexOf(0x45); o >= 0; o = b.indexOf(0x45, o + 1)) { if (b[o + 1] === 0x78 && b[o + 2] === 0x69 && b[o + 3] === 0x66 && b[o + 4] === 0 && b[o + 5] === 0 && tiff(o + 6)) return o + 6; }   // "Exif\0\0"
  for (const t of ['eXIf', 'EXIF']) { const c = [...t].map(x => x.charCodeAt(0)); for (let o = b.indexOf(c[0]); o >= 0 && o < b.length - 12; o = b.indexOf(c[0], o + 1)) if (b[o + 1] === c[1] && b[o + 2] === c[2] && b[o + 3] === c[3]) { if (tiff(o + 4)) return o + 4; if (tiff(o + 8)) return o + 8; } }
  if (kindOf(b) === 'HEIC') for (let o = 0; o < b.length - 14; o++) {                          // some Android phones leave the "Exif" label out
    if (!(b[o] === 0x49 && b[o + 1] === 0x49 && b[o + 2] === 42 && !b[o + 3]) && !(b[o] === 0x4D && b[o + 1] === 0x4D && !b[o + 2] && b[o + 3] === 42)) continue;
    const t = new Tiff(b, o), at = t.u32(4); if (at < 1e5 && o + at < b.length - 2 && t.dir(at)[0x8769]) return o;
  }
  return -1;
}
class Tiff {
  constructor(b, base) { this.b = b; this.base = base; this.v = new DataView(b.buffer, b.byteOffset + base); this.le = b[base] === 0x49; }
  u16(o) { return this.v.getUint16(o, this.le); } u32(o) { return this.v.getUint32(o, this.le); }
  /** {tag: [type, count, offset of the value]} */
  dir(o) { const d = {}; try { const n = this.u16(o); if (n > 500) return d; for (let i = 0; i < n; i++) { const p = o + 2 + 12 * i, t = this.u16(p + 2), c = this.u32(p + 4), s = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8][t] || 1; d[this.u16(p)] = [t, c, s * c > 4 ? this.u32(p + 8) : p + 8]; } } catch { } return d; }
  text(e) { return e ? str(this.b, this.base + e[2], Math.min(e[1], 200)).replace(/\0.*$/s, '').trim() : ''; }
  num(e, i = 0) { if (!e || i >= e[1]) return null; const [t, , o] = e; try { if (t === 3) return this.u16(o + 2 * i); if (t === 4) return this.u32(o + 4 * i); const S = t === 10; if (t === 5 || S) { const f = S ? 'getInt32' : 'getUint32', d = this.v[f](o + 8 * i + 4, this.le); return d ? this.v[f](o + 8 * i, this.le) / d : null; } } catch { } return null; }
}
const open = buf => { const b = new Uint8Array(buf), o = findTiff(b); return o < 0 ? null : new Tiff(b, o); };

const kindOf = b => b[0] === 0xFF && b[1] === 0xD8 ? 'JPEG' : str(b, 1, 3) === 'PNG' ? 'PNG' : str(b, 8, 4) === 'WEBP' ? 'WebP' : str(b, 4, 4) === 'ftyp' ? (/^avi/.test(str(b, 8, 4)) ? 'AVIF' : 'HEIC') : '';

/** Electronic level of a camera, degrees: roll clockwise seen from behind, pitch upwards, both for the camera body and not for the turned photo.
 *  The layouts are described in the ExifTool tag tables. Sony writes no such field into photos, Nikon encrypts it. */
function level(t, k, make) {
  const at = k[2], head = str(t.b, t.base + at, 12), i16 = (q, o) => q.v.getInt16(o, q.le), ok = (roll, pitch) => Math.abs(roll) <= 180 && Math.abs(pitch) <= 90 ? { roll, pitch } : null;
  try {
    if (head.startsWith('Panasonic\0')) { const d = t.dir(at + 12), v = [0x90, 0x91, 0x8C, 0x8D, 0x8E].map(n => d[n] ? i16(t, d[n][2]) : 0); return d[0x90] && d[0x91] && v.some(x => x) ? ok(v[0] / 10, -v[1] / 10) : null; }
    if (head.startsWith('OLYMPUS\0') || head.startsWith('OM SYSTEM\0')) {
      const o = head[1] === 'M' ? 12 : 8, p = new Tiff(t.b, t.base + at); p.le = str(t.b, t.base + at + o, 2) === 'II'; const s = p.dir(o + 4)[0x2020], d = s ? p.dir(s[0] === 7 ? s[2] : p.u32(s[2])) : {}, r = d[0x903], q = d[0x904];
      return r && q && i16(p, r[2] + 2) && i16(p, q[2] + 2) ? ok(-i16(p, r[2]) / 10, i16(p, q[2]) / 10) : null;                  // the second number is 0 when the level is off
    }
    if (/^canon/i.test(make)) { const e = t.dir(at)[0x4059]; if (!e) return null; const [r, p] = [4, 5].map(i => { const x = t.v.getInt32(e[2] + 4 * i, t.le); return x > 1800 ? x - 3600 : x; }); return ok(-r / 10, p / 10); }
  } catch { } return null;
}

/** Camera, focal length, clock, time zone, orientation, iPhone gravity sensor, and what is left of the camera's own notes.
 *  soft: program or iOS version, exif: the file has a camera block at all, note: size of the maker note in bytes, apple: numbers of the tags in the Apple note or null */
export function readInfo(buf) {
  const r = { make: '', model: '', f35: null, clock: null, off: null, orient: 1, acc: null, level: null, soft: '', exif: false, note: 0, apple: null, exposure: null, kind: kindOf(new Uint8Array(buf)) }, t = open(buf); if (!t) return r;
  const a = t.dir(t.u32(4)), e = a[0x8769] ? t.dir(t.num(a[0x8769])) : {};
  r.exif = true; r.soft = t.text(a[0x131]); r.exposure = t.num(e[0x829A]);
  r.make = t.text(a[0x10F]); r.model = t.text(a[0x110]); r.orient = t.num(a[0x112]) || 1; r.f35 = t.num(e[0xA405]) || null;
  const m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(t.text(e[0x9003]) || t.text(e[0x9004])); if (m && +m[1] > 1990) r.clock = Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5], m[6]);
  const z = /^([+-])(\d\d):?(\d\d)/.exec(t.text(e[0x9011]) || t.text(e[0x9010])); if (z) r.off = (z[1] === '-' ? -1 : 1) * (z[2] * 60 + +z[3]);
  if (/Z$/.test(t.text(e[0x9011]))) r.off = 0;
  const k = e[0x927C]; r.note = k ? k[1] : 0; if (k && k[1] > 12) r.level = level(t, k, r.make); if (k && str(t.b, t.base + k[2], 9) === 'Apple iOS') {                 // Apple maker note, tag 8: gravity in units of g
    const p = new Tiff(t.b, t.base + k[2]); p.le = str(t.b, t.base + k[2] + 12, 2) === 'II'; const n = p.dir(14), g = n[8]; r.apple = Object.keys(n).map(Number); if (g && g[0] === 10 && g[1] === 3) { const v = [0, 1, 2].map(i => p.num(g, i)); if (v.every(x => x !== null)) r.acc = v; }
  }
  return r;
}
/** The place and the satellite time from the file, for checking the answer: {lat, lon, ms} or null */
export function readPlace(buf) {
  const t = open(buf); if (!t) return null; const a = t.dir(t.u32(4)); if (!a[0x8825]) return null; const g = t.dir(t.num(a[0x8825]));
  const deg = (v, s, neg) => { const q = [0, 1, 2].map(i => t.num(v, i)); return q[0] === null ? null : (q[0] + (q[1] || 0) / 60 + (q[2] || 0) / 3600) * (t.text(s).toUpperCase() === neg ? -1 : 1); };
  const lat = deg(g[2], g[1], 'S'), lon = deg(g[4], g[3], 'W'), h = [0, 1, 2].map(i => t.num(g[7], i)), d = /^(\d{4}):(\d\d):(\d\d)/.exec(t.text(g[29])); if (lat === null || lon === null || (lat === 0 && lon === 0) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat, lon, ms: d && h[0] !== null ? Date.UTC(d[1], d[2] - 1, d[3], h[0], h[1] || 0, h[2] || 0) : null };
}
