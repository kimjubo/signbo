// 간판 종류마다 만들 수 있는 가장 가는 획과 가장 작은 글자. 근거와 출처는 README '제작 한계'
import { centerlines } from './art.js';
import { artWidth, isBoard } from './sign.js';
const IN = .0254;
// [가장 가는 획, 글자 높이] m
export function ruleOf(s) {
  const r = (a, b) => ({ stroke: a * IN, height: b * IN });
  switch (s.kind) {
    case 'channel': case 'openface': case 'marquee': return r(1.25, 8);
    case 'trimless': return r(.625, 8);
    case 'reverse': return s.light === 'halo' ? r(1.25, 6) : r(.7, 3);
    case 'flat': return flat(s.depth);
    case 'panel': return flat(.02);
    case 'pushthru': return r(.375, 2);
    case 'neon': return { stroke: s.tube === 'outline' ? .025 : 0, height: 4 * IN };
    default: return r(1 / 16, 3 / 8); // 시트지 글자: 라이트박스, 돌출, 어닝
  }
}
const flat = d => ({ stroke: (d <= .0066 ? .125 : .25) * IN, height: (d <= .0131 ? .75 : 2) * IN });
const LED = ['channel', 'trimless', 'reverse', 'openface', 'marquee'];
// 조각마다 가장 가는 곳의 두께, 줄마다 글자 높이 (폭 1 기준)
export function measure(art) {
  if (art.ms) return art.ms; const parts = [], lines = art.photo ? [] : centerlines(art) || [];
  for (const p of art.polys) {
    const L = lines.filter(l => l.poly === p); if (!L.length) continue; const loops = [p.outer, ...p.holes], v = [], rest = [];
    const near = (x, y) => { let d = 1e9; for (const l of loops) for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const [ax, ay] = l[j], dx = l[i][0] - ax, dy = l[i][1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1e-18))), e = (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2; if (e < d) d = e; } return Math.sqrt(d); };
    const tip = (l, k) => { const e = l.pts.at(k); return !L.some(m => [0, -1].some(j => (m !== l || j !== k) && Math.hypot(m.pts.at(j)[0] - e[0], m.pts.at(j)[1] - e[1]) < 1e-6)); };
    for (const l of L) {
      const P = l.closed ? [...l.pts, l.pts[0]] : l.pts, len = P.reduce((t, q, i) => i ? t + Math.hypot(q[0] - P[i - 1][0], q[1] - P[i - 1][1]) : 0, 0), n = Math.max(3, Math.min(60, Math.round(len / .004))), o = []; let at = 0, k = 0;
      for (let i = 1; i < P.length; i++) { const dx = P[i][0] - P[i - 1][0], dy = P[i][1] - P[i - 1][1], d = Math.hypot(dx, dy) || 1e-9; for (; k <= n && k / n * len <= at + d + 1e-9; k++) { const t = (k / n * len - at) / d, x = P[i - 1][0] + dx * t, y = P[i - 1][1] + dy * t; let b = 0; for (let q = -4; q <= 4; q++) b = Math.max(b, near(x - dy / d * q * .0005, y + dx / d * q * .0005)); o.push([k / n * len, b * 2]); } at += d; }
      const W = Math.max(...o.map(q => q[1])), mid = l.closed ? (len > 2.5 * W ? o : []) : o.filter(([a, w]) => { const end = (d, k) => tip(l, k) ? d <= w * .6 || w < W * .8 && d < 2.5 * w : d <= W * .6; return !end(a, 0) && !end(len - a, -1); }); v.push(...mid.map(q => q[1])); if (!mid.length) rest.push([len, o[o.length >> 1][1]]); // 획의 끝, 뾰족한 모서리, 점만 한 고리는 빼고 잰다
    }
    if (!v.length) v.push(rest.sort((a, b) => b[0] - a[0])[0][1]); // 짧고 굵은 조각은 가장 긴 획의 가운데
    v.sort((a, b) => a - b); parts.push({ role: p.role, t: v[v.length * .1 | 0] });
  }
  const h = {}; for (const r of ['main', 'sub']) { const q = art.polys.filter(p => p.role === r); if (!q.length) continue; const b = q.map(p => { const y = p.outer.map(e => e[1]); return [Math.min(...y), Math.max(...y)]; }); h[r] = art.tall ? Math.max(...b.map(e => e[1])) - Math.min(...b.map(e => e[0])) : Math.max(...b.map(e => e[1] - e[0])); } // 한글은 조각이 나뉘어 있어 줄 전체로, 로마자는 가장 큰 글자로
  const low = f => Math.min(Infinity, ...parts.filter(f).map(p => p.t)); return art.ms = { text: low(p => p.role !== 'symbol'), pic: low(p => p.role === 'symbol'), h };
}
// 지금 크기를 만들 수 있는지. need: 글자·그림이 차지해야 하는 최소 폭
export function build(s, art) {
  const r = ruleOf(s), m = measure(art), aw = artWidth(s, art), led = LED.includes(s.kind), pic = led ? Math.min(r.stroke, .25 * IN) : r.stroke; // LED가 안 들어가는 그림의 가는 부분은 통판으로 깎는다
  const h = Math.min(m.h.main ?? Infinity, m.h.sub ?? Infinity), byT = r.stroke / m.text, byH = isFinite(h) ? r.height / h : 0, byP = pic / m.pic, need = art.photo ? 0 : Math.max(byT, byH, byP);
  return { ok: aw >= need * .999, need, aw, rule: r, thin: isFinite(m.text) ? m.text * aw : 0, height: isFinite(h) ? h * aw : 0, why: byH >= Math.max(byT, byP) ? 'height' : byT >= byP ? 'stroke' : 'pic', solid: led && !art.photo && m.pic * aw < r.stroke };
}
// 만들 수 있는 가장 작은 크기 [폭, 높이]. 판 간판은 가장 덜 커지는 폭과 높이를 찾는다
export function smallest(s, art, from = s) {
  const { need } = build(s, art), up = v => Math.ceil(v * 100 - 1e-6) / 100; if (!isBoard(s.kind)) return [up(need), up(need) / art.aspect];
  const sq = s.shape === 'pill' && s.kind === 'blade' && Math.abs(from.w - from.h) < .001, fits = (w, h) => artWidth({ ...s, w, h }, art) >= need; let best = null;
  for (let h = from.h; h < 60; h *= 1.02) for (let w = sq ? h : from.w; w < 60; w *= 1.02) { if (best && w * h >= best[0] * best[1]) break; if (fits(w, h)) { best = [w, h]; break; } if (sq) break; }
  return best ? best.map(up) : [Infinity, Infinity];
}
