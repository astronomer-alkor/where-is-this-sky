/** Photo -> grey picture with the long side `long`. Averages by area itself, strip by strip, so every browser gives the same numbers and big photos do not need a big canvas */
export function shrink(img, long, canvas) {
  const W = img.width, H = img.height, s = Math.min(1, long / Math.max(W, H)), w = Math.round(W * s), h = Math.round(H * s), grey = new Float32Array(w * h), rowW = new Float32Array(w);
  const kx = w / W, ky = h / H, x0 = new Int32Array(W), fx = new Float32Array(W);                 // source column -> target column and the share that goes there
  for (let x = 0; x < W; x++) { const a = x * kx, b = (x + 1) * kx; x0[x] = Math.min(a | 0, w - 1); fx[x] = Math.min(b, x0[x] + 1) - a; if (x0[x] === w - 1) fx[x] = kx; }
  const step = Math.max(16, Math.min(H, Math.floor(4e6 / W))), c = canvas(W, step), g = c.getContext('2d', { willReadFrequently: true });
  for (let top = 0; top < H; top += step) {
    const n = Math.min(step, H - top); g.clearRect(0, 0, W, step); g.drawImage(img, 0, top, W, n, 0, 0, W, n); const d = g.getImageData(0, 0, W, n).data;
    for (let y = 0; y < n; y++) {
      rowW.fill(0); for (let x = 0, p = y * W * 4; x < W; x++, p += 4) { const v = (d[p] + d[p + 1] + d[p + 2]) / 3, i = x0[x]; rowW[i] += v * fx[x]; if (fx[x] < kx - 1e-7) rowW[i + 1] += v * (kx - fx[x]); }
      const a = (top + y) * ky, b = a + ky, i = Math.min(a | 0, h - 1), f = i === h - 1 ? ky : Math.min(b, i + 1) - a; let q = i * w; for (let x = 0; x < w; x++) grey[q + x] += rowW[x] * f;
      if (f < ky - 1e-7) { q += w; for (let x = 0; x < w; x++) grey[q + x] += rowW[x] * (ky - f); }
    }
  }
  c.width = c.height = 1; return { grey, w, h };
}
