// Constellation lines and names over the photo.
import { D, vec, dot, jd, clamp } from './astro.js';
import { project } from './solve.js';
import { wanderers } from './planets.js';
const RU = { Toliman: 'Толиман', Regor: 'Регор', Alsephina: 'Альсефина', Tiaki: 'Тиаки', Muhlifain: 'Мухлифайн', Aspidiske: 'Аспидиске', Larawag: 'Лараваг', Mula: 'Мула', Aludra: 'Алудра', Aljanah: 'Альджана', Markeb: 'Маркеб', Saik: 'Саик', Ascella: 'Асцелла', Mahasim: 'Махасим', Acrab: 'Акраб', Phact: 'Факт', Kraz: 'Краз', Muphrid: 'Муфрид', KeKouan: 'Ке Коуан', Hassaleh: 'Хассалех', Lesath: 'Лесат', 'Kaus Media': 'Каус Медиа', Sirius: 'Сириус', Canopus: 'Канопус', Arcturus: 'Арктур', 'Rigil Kentaurus': 'Альфа Центавра', Vega: 'Вега', Capella: 'Капелла', Rigel: 'Ригель', Procyon: 'Процион', Achernar: 'Ахернар', Betelgeuse: 'Бетельгейзе', Hadar: 'Хадар', Altair: 'Альтаир', Aldebaran: 'Альдебаран', Antares: 'Антарес', Spica: 'Спика', Pollux: 'Поллукс', Fomalhaut: 'Фомальгаут', Mimosa: 'Мимоза', Deneb: 'Денеб', Acrux: 'Акрукс', Regulus: 'Регул', Adhara: 'Адара', Gacrux: 'Гакрукс', Shaula: 'Шаула', Bellatrix: 'Беллатрикс', Elnath: 'Нат', Miaplacidus: 'Миаплацидус', Alnilam: 'Альнилам', Alnair: 'Альнаир', Alioth: 'Алиот', Mirfak: 'Мирфак', Dubhe: 'Дубхе', Wezen: 'Везен', 'Kaus Australis': 'Каус Аустралис', Avior: 'Авиор', Alkaid: 'Бенетнаш', Sargas: 'Саргас', Menkalinan: 'Менкалинан', Atria: 'Атрия', Alhena: 'Альхена', Peacock: 'Пикок', Mirzam: 'Мирцам', Castor: 'Кастор', Alphard: 'Альфард', Hamal: 'Хамаль', Polaris: 'Полярная', Nunki: 'Нунки', Diphda: 'Дифда', Alnitak: 'Альнитак', Alpheratz: 'Альферац', Mirach: 'Мирах', Saiph: 'Саиф', Menkent: 'Менкент', Kochab: 'Кохаб', Rasalhague: 'Рас Альхаге', Algol: 'Алголь', Denebola: 'Денебола', Sadr: 'Садр', Suhail: 'Сухайль', Shedar: 'Шедар', Mintaka: 'Минтака', Alphecca: 'Альфекка', Eltanin: 'Этамин', Naos: 'Наос', Almach: 'Аламак', Caph: 'Каф', Mizar: 'Мицар', Dschubba: 'Джубба', Merak: 'Мерак', Ankaa: 'Анкаа', Enif: 'Эниф', Scheat: 'Шеат', Sabik: 'Сабик', Phecda: 'Фекда', Alderamin: 'Альдерамин', Markab: 'Маркаб', Menkar: 'Менкар', Zosma: 'Зосма', Arneb: 'Арнеб', Gienah: 'Гиена', Algieba: 'Альгиеба', Sheratan: 'Шератан', Alcyone: 'Альциона', Thuban: 'Тубан', Albireo: 'Альбирео', 'Cor Caroli': 'Сердце Карла', Vindemiatrix: 'Виндемиатрикс', Rastaban: 'Растабан', Tarazed: 'Таразед', Megrez: 'Мегрец', Izar: 'Ицар', Ruchbah: 'Рукбах', Navi: 'Нави', Unukalhai: 'Унукальхай', Zubeneschamali: 'Зубен эль Шемали', Zubenelgenubi: 'Зубен эль Генуби' };
const PL = { mercury: ['Mercury', 'Меркурий'], venus: ['Venus', 'Венера'], mars: ['Mars', 'Марс'], jupiter: ['Jupiter', 'Юпитер'], saturn: ['Saturn', 'Сатурн'], moon: ['Moon', 'Луна'] };
/** Where a star or planet really shows in the photo, or null if a wall, a tree or a cloud hides it. star: index in the catalogue, or -1; q: where it should be, pixels from the centre.
 *  Overexposed stars may sit a few pixels off, so a bright point close to the right place counts too. */
export function seen(sol, star, q, deg = .2) {
  const m = star < 0 ? null : sol.stars.find(x => x[1] === star); if (m) return sol.points[m[0]];
  const tol = Math.max(2, deg * D * sol.cam.f); let best = null, b = tol;
  for (let i = 0; i < Math.min(300, sol.points.length); i++) { const p = sol.points[i], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < b && !sol.stars.some(x => x[0] === i)) { b = d; best = p; } }      // points go from bright to faint
  return best;
}
/** sol: solver result; zen: J2000 zenith or null (then nothing is hidden below the horizon); ms: time or null (then no planets) */
export function drawLabels(canvas, sol, cat, figures, { zen, ms, ru }) {
  const g = canvas.getContext('2d'), dpr = Math.min(3, devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const k = w / sol.w, cam = sol.cam, at = v => { if (zen && dot(v, zen) < -.005) return null; const q = project(v[0], v[1], v[2], cam); return q && [w / 2 + q[0] * k, h / 2 + q[1] * k]; }, spot = (i, v, deg) => { const q = (!zen || dot(v, zen) >= -.005) && project(v[0], v[1], v[2], cam), p = q && seen(sol, i, q, deg); return p && [w / 2 + p[0] * k, h / 2 + p[1] * k]; }, ins = (q, m = 0) => q && q[0] > m && q[1] > m && q[0] < w - m && q[1] < h - m;
  const fs = clamp(w / 32, 11, 17), taken = [], rings = []; g.lineCap = 'round';
  const text = (s, x, y, font, color, area) => {
    g.font = font; const tw = g.measureText(s).width, H = parseFloat(font.match(/([\d.]+)px/)[1]) * 1.15; let ok = null;
    // names of stars give way to circles if they can, names of constellations always do: they move or stay out
    const spots = area ? [0, 1.2, -1.2, 2.2, -2.2].flatMap(a => [0, .6, -.6].map(b => [tw * (b - .5), H * a])) : [[9, 0], [-9 - tw, 0], [-tw / 2, -H], [-tw / 2, H]];
    for (const [dx, dy, loose] of area ? spots : [...spots, ...spots.map(q => [...q, true])]) { const b = [x + dx - 2, y + dy - H / 2, tw + 4, H]; if (b[0] > 1 && b[1] > 1 && b[0] + b[2] < w - 1 && b[1] + b[3] < h - 1 && !(loose ? taken : [...taken, ...rings]).some(q => b[0] < q[0] + q[2] && q[0] < b[0] + b[2] && b[1] < q[1] + q[3] && q[1] < b[1] + b[3])) { ok = b; break; } }
    if (!ok) return; taken.push(ok); g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 3.5; g.strokeStyle = 'rgba(5,8,14,.75)'; g.strokeText(s, ok[0] + 2, ok[1] + H / 2); g.fillStyle = color; g.fillText(s, ok[0] + 2, ok[1] + H / 2);
  };
  const names = [];
  g.lineWidth = Math.max(1, w / 700); g.strokeStyle = 'rgba(150,200,255,.62)';
  for (const id in figures) {
    let n = 0, all = 0, sx = 0, sy = 0;
    for (const l of figures[id].l) for (let i = 0; i < l.length; i++) {
      const v = vec(l[i][0] * D, l[i][1] * D), q = at(v); all++; if (ins(q)) { n++; sx += q[0]; sy += q[1]; } if (!i) continue;
      const u = vec(l[i - 1][0] * D, l[i - 1][1] * D), a = [0, 1, 2].map(j => u[j]), sep = Math.acos(clamp(dot(u, v), -1, 1)), gap = Math.min(.18, 5 / (k * cam.f * sep)); let pen = false; g.beginPath();
      for (let s = 0; s <= 10; s++) { const t = gap + (1 - 2 * gap) * s / 10, p = [0, 1, 2].map(j => a[j] + (v[j] - a[j]) * t), m = Math.hypot(...p), c = at(p.map(x => x / m)); if (!ins(c, -20)) { pen = false; continue; } pen ? g.lineTo(c[0], c[1]) : g.moveTo(c[0], c[1]); pen = true; } g.stroke();
    }
    if (n >= 3 && n >= all * .45 || n >= 6) names.push([figures[id].n[ru ? 1 : 0], sx / n, sy / n, n]);
  }
  const later = [], ring = (q, R) => rings.push([q[0] - R - 1, q[1] - R - 1, 2 * R + 2, 2 * R + 2]);
  if (ms != null) for (const p of wanderers(jd(ms), zen)) {
    const q = spot(-1, p.v, p.id === 'moon' ? .5 : .2); if (!ins(q, 3) || p.id === 'moon' && p.phase < .02) continue; g.lineWidth = 1.6; g.strokeStyle = '#ffb27a'; g.beginPath(); const R = p.id === 'moon' ? Math.max(9, .8 * D * cam.f * k) : 7; g.arc(q[0], q[1], R, 0, 7); g.stroke(); ring(q, R); later.push([PL[p.id][ru ? 1 : 0], q[0], q[1], `600 ${fs}px system-ui, sans-serif`, '#ffc79c']);
  }
  const max = clamp(w * h / 14000, 8, 26); let shown = 0;
  for (let i = 0; i < cat.length; i++) { const s = cat[i]; if (s[4] > 2.7 || shown >= max) break; if (!s[6]) continue; const q = spot(i, vec(s[0] * D, s[1] * D)); if (!ins(q, 3)) continue; g.lineWidth = 1.2; g.strokeStyle = 'rgba(255,214,120,.9)'; g.beginPath(); g.arc(q[0], q[1], 5, 0, 7); g.stroke(); ring(q, 5); later.push([ru && RU[s[5]] || s[5], q[0], q[1], `${fs}px system-ui, sans-serif`, '#ffe1a0']); shown++; }
  for (const a of later) text(...a);
  for (const [s, x, y] of names.sort((a, b) => b[3] - a[3])) text(s.toUpperCase(), x, y, `600 ${fs * .95}px system-ui, sans-serif`, '#a9d2ff', true);
}
