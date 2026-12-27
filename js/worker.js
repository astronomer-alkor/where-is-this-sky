// Heavy work away from the page: reading pixels, finding points, comparing them with the sky.
import { Solver, detect, LONG } from './solve.js';
import { shrink } from './pixels.js';
let S;
const jobs = {
  init: ({ cat }) => { S = new Solver(cat); },
  read: ({ bitmap }) => { const g = shrink(bitmap, LONG, (w, h) => new OffscreenCanvas(w, h)); bitmap.close?.(); return { A: detect(g.grey, g.w, g.h), w: g.w, h: g.h }; },
  points: ({ grey, w, h }) => ({ A: detect(grey, w, h), w, h }),
  vote: ({ P, f, w, h, year, keep, deep }) => { S.setYear(year); return S.vote(P, f, w, h, keep, deep); },
  finish: ({ A, P, C, tried, w, h, known, deep, year }) => { S.setYear(year); return S.finish(A, P, C, tried, w, h, known, deep); },
};
onmessage = e => { const { id, job, data } = e.data; try { postMessage({ id, ok: jobs[job](data) }); } catch (x) { postMessage({ id, error: String(x?.message || x) }); } };
