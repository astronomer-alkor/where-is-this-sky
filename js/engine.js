// Spreads the search over several workers and reports progress.
import { Solver, LONG } from './solve.js';
import { shrink } from './pixels.js';
let pool, seq = 0; const wait = new Map();
export function start(cat, n = Math.max(2, Math.min(4, (navigator.hardwareConcurrency || 4) - 1))) {
  pool = Array.from({ length: n }, () => {
    const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    w.onmessage = e => { const p = wait.get(e.data.id); wait.delete(e.data.id); e.data.error ? p.no(new Error(e.data.error)) : p.yes(e.data.ok); };
    w.onerror = e => { for (const p of wait.values()) p.no(new Error(e.message || 'worker')); wait.clear(); };
    ask(w, 'init', { cat }); return w;
  });
}
const ask = (w, job, data, move = []) => new Promise((yes, no) => { const id = ++seq; wait.set(id, { yes, no }); w.postMessage({ id, job, data }, move); });

/** File -> ImageBitmap with the EXIF rotation applied. img is the same file in an <img>, already loaded */
export async function bitmap(file, img) {
  let b = null; try { b = await createImageBitmap(file); } catch { }
  if (b && (b.width > b.height) !== (img.naturalWidth > img.naturalHeight) && b.width !== b.height) { b.close(); b = null; }   // old browsers ignore the rotation
  return b || createImageBitmap(img);
}
/** say(stage, share, number) is called as the work goes on; stop() -> true cancels */
export async function solve(bmp, f35, year, say, stop) {
  say('read', 0); let r; const t0 = performance.now();
  if (typeof OffscreenCanvas !== 'undefined') r = await ask(pool[0], 'read', { bitmap: bmp }, [bmp]);
  else { const g = shrink(bmp, LONG, (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h })); bmp.close?.(); r = await ask(pool[0], 'points', g, [g.grey.buffer]); }
  const { A, w, h } = r, diag = Math.hypot(w, h), t1 = performance.now(); let best = null; const plan = Solver.attempts(f35);
  for (let i = 0; i < plan.length; i++) {
    const [f, glow, deep] = plan[i], P = Solver.points(A, w, h, glow); if (P.length < 8) return { ok: false, few: true, n: A.length, w, h };
    const list = Solver.focals(f, w, h).sort((a, b) => Math.abs(a - 26) - Math.abs(b - 26)), C = []; let tried = 0, k = 0, done = 0; const stage = f ? 'near' : 'wide'; say(stage, 0, A.length);
    await Promise.all(pool.map(async p => { while (k < list.length && !stop()) { const v = await ask(p, 'vote', { P, f: list[k++] * diag / 43.27, w, h, year, keep: f ? 200 : 40, deep }); tried += v.tried; C.push(...v.best); say(stage, (++done / list.length + (glow ? 1 : 0) + (deep ? 2 : 0)) / (f ? 4 : 2), A.length); } }));
    if (stop()) return null; const b = await ask(pool[0], 'finish', { A, P, C, tried, w, h, known: !!f, deep, year }); if (stop()) return null;
    if (!best || b.L < best.L) best = b; if (best.ok) break;
  }
  best.times = { read: t1 - t0, all: performance.now() - t0 }; return best;
}
