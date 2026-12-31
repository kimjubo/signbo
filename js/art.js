// 글자·SVG·이미지 → 공통 윤곽선(contour) 묶음. 3D, 도면, 재단 파일이 모두 이 윤곽선 하나를 쓴다.
import * as THREE from 'three';
import { SVGLoader } from '../vendor/addons/loaders/SVGLoader.js';
import opentype from '../vendor/opentype.module.js';

import { SYMBOLS } from './symbols.js';
export { SYMBOLS };
const F = (cat, list) => list.split(',').map(s => { const [file, name, script] = s.split(':'); return { id: file, name, cat, script: !!script }; });
export const FONTS = [
  ...F('Bold', 'Anton-Regular:Anton,BebasNeue-Regular:Bebas Neue,ArchivoBlack-Regular:Archivo Black,AlfaSlabOne-Regular:Alfa Slab One,PassionOne-Bold:Passion One,Poppins-Bold:Poppins,SecularOne-Regular:Secular One,RussoOne-Regular:Russo One,RubikMonoOne-Regular:Rubik Mono One,Staatliches-Regular:Staatliches'),
  ...F('Round', 'Righteous-Regular:Righteous,LilitaOne-Regular:Lilita One,TitanOne-Regular:Titan One,BowlbyOne-Regular:Bowlby One'),
  ...F('Script', 'Lobster-Regular:Lobster:1,Pacifico-Regular:Pacifico:1,KaushanScript-Regular:Kaushan Script:1,GreatVibes-Regular:Great Vibes:1,Sacramento-Regular:Sacramento:1'),
  ...F('Serif', 'AbrilFatface-Regular:Abril Fatface,DMSerifDisplay-Regular:DM Serif Display,PlayfairDisplaySC-Bold:Playfair Display SC,CinzelDecorative-Bold:Cinzel Decorative'),
  ...F('Display', 'Bungee-Regular:Bungee,Monoton-Regular:Monoton,Limelight-Regular:Limelight,Rye-Regular:Rye,BlackOpsOne-Regular:Black Ops One,Audiowide-Regular:Audiowide,PressStart2P-Regular:Press Start 2P'),
  ...F('Korean', 'BlackHanSans-Regular:Black Han Sans,DoHyeon-Regular:Do Hyeon,Jua-Regular:Jua,BagelFatOne-Regular:Bagel Fat One,SongMyung-Regular:Song Myung,NanumPenScript-Regular:Nanum Pen Script'),
];
const fonts = {};
export function loadFont(id) {
  return fonts[id] ??= fetch(`fonts/${id}.ttf`).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => opentype.parse(b)).catch(() => { delete fonts[id]; throw new Error('font'); });
}
const loader = new SVGLoader();
function pathsToPolys(svgText, seg = 12) { // y↑ 로 뒤집어 돌려준다
  const out = [];
  for (const p of loader.parse(svgText).paths) {
    const st = p.userData.style; if (st.fill === 'none' || st.fillOpacity === 0 || st.opacity === 0) continue;
    for (const s of SVGLoader.createShapes(p)) {
      const e = s.extractPoints(seg);
      const poly = { outer: clean(e.shape), holes: e.holes.map(clean).filter(h => h.length > 2), color: '#' + p.color.getHexString() };
      if (poly.outer.length > 2) out.push(poly);
    }
  }
  return out;
}
const clean = pts => {
  const o = []; for (const p of pts) { const q = [p.x, -p.y]; const l = o[o.length - 1]; if (!l || Math.hypot(l[0] - q[0], l[1] - q[1]) > 1e-3) o.push(q); }
  if (o.length > 1 && Math.hypot(o[0][0] - o.at(-1)[0], o[0][1] - o.at(-1)[1]) < 1e-3) o.pop(); return o;
};
export const bboxOf = polys => { let a = [1e9, 1e9, -1e9, -1e9]; for (const p of polys) for (const [x, y] of p.outer) a = [Math.min(a[0], x), Math.min(a[1], y), Math.max(a[2], x), Math.max(a[3], y)]; return a; };
const move = (polys, dx, dy, s = 1) => polys.map(p => ({ ...p, outer: p.outer.map(([x, y]) => [x * s + dx, y * s + dy]), holes: p.holes.map(h => h.map(([x, y]) => [x * s + dx, y * s + dy])) }));
const asSvg = d => `<svg xmlns="http://www.w3.org/2000/svg"><path d="${d}"/></svg>`;

// 네모난 점으로 된 글꼴(Press Start 2P)은 SVG 해석기가 구멍을 잘못 고른다. 고리가 도는 방향으로 바깥과 구멍을 구별한다
function glyphPolys(d, seg = 8) {
  const sgn = l => { let a = 0; for (let i = 0, j = l.length - 1; i < l.length; j = i++) a += l[j][0] * l[i][1] - l[i][0] * l[j][1]; return a / 2; };
  const inside = (x, y, l) => { let r = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > y) !== (l[j][1] > y) && x < (l[j][0] - l[i][0]) * (y - l[i][1]) / (l[j][1] - l[i][1]) + l[i][0]) r = !r; return r; };
  const loops = loader.parse(asSvg(d)).paths.flatMap(p => p.subPaths).map(q => clean(q.getPoints(seg))).filter(l => l.length > 2).map(l => ({ l, a: sgn(l) })).filter(o => Math.abs(o.a) > 1e-6).sort((p, q) => Math.abs(q.a) - Math.abs(p.a));
  const out = [], up = loops[0]?.a > 0;
  for (const o of loops.filter(o => o.a > 0 === up)) out.push({ outer: o.l, holes: [], color: '#000000' });
  for (const { l } of loops.filter(o => o.a > 0 !== up)) { // 가장 작은 바깥 고리에 구멍을 붙인다
    const pts = l.map((p, i) => { const q = l[(i + 1) % l.length]; return [p[0] * .53 + q[0] * .47, p[1] * .53 + q[1] * .47]; }), t = out.findLast(o => pts.filter(p => inside(p[0], p[1], o.outer)).length > pts.length / 2); if (t) t.holes.push(l);
  }
  return out;
}
// 고른 글꼴에 없는 글자는 느낌이 비슷한 글꼴로 그 부분만 바꾼다. [한글용, 그 밖의 글자용]
const SUB = { Bold: ['BlackHanSans-Regular', 'ArchivoBlack-Regular'], Round: ['Jua-Regular', 'TitanOne-Regular'], Script: ['NanumPenScript-Regular', 'Lobster-Regular'], Serif: ['SongMyung-Regular', 'DMSerifDisplay-Regular'], Display: ['DoHyeon-Regular', 'AlfaSlabOne-Regular'], Korean: ['BlackHanSans-Regular', 'Poppins-Bold'] };
export const subFonts = id => [...SUB[FONTS.find(q => q.id === id)?.cat || 'Bold']];
const HAN = /[\u1100-\u11ff\u3131-\u318e\uac00-\ud7a3]/, PLAIN = { '\u2018': "'", '\u2019': "'", '\u201c': '"', '\u201d': '"', '\u2013': '-', '\u2014': '-', '\u2026': '...', '\u00a0': ' ' };
const has = (f, str) => [...str].every(ch => !ch.trim() || f.charToGlyphIndex(ch) > 0);
async function fontRuns(str, fontId) {
  const f = await loadFont(fontId), runs = [];
  str = [...str.normalize('NFC')].map(ch => PLAIN[ch] && !f.charToGlyphIndex(ch) ? PLAIN[ch] : ch).join('');
  if (!FONTS.some(q => q.id === fontId)) return [{ id: has(f, str) ? fontId : '', text: str }]; // 도면 설명 글꼴은 한 줄을 한 글꼴로
  const bits = str.match(/\s+|[\u1100-\u11ff\u3131-\u318e\uac00-\ud7a3]+|[^\s\u1100-\u11ff\u3131-\u318e\uac00-\ud7a3]+/g) || [];
  for (const t of bits) {
    let id = fontId;
    if (t.trim() && !has(f, t)) { id = ''; for (const q of HAN.test(t) ? subFonts(fontId).slice(0, 1) : subFonts(fontId).slice(1)) try { if (has(await loadFont(q), t)) id = q; } catch { /* 못 받으면 기기 글꼴 */ } }
    const l = runs.at(-1), gap = !t.trim();
    if (l && (gap || l.id === id)) l.text += t; else runs.push({ id, text: t }); // 같은 글꼴은 띄어쓰기까지 한 덩어리
  }
  return runs;
}
export async function textPolys(str, fontId, size = 100, track = 0, info = null) {
  let x = 0; const out = [];
  for (const { id, text } of await fontRuns(str, fontId)) {
    const k = id === 'NanumPenScript-Regular' && id !== fontId ? 1.45 : 1, r = id ? await glyphRun(text, id, size * k, track) : devicePolys(text, size); // 나눔펜은 원래 작게 그려져 있어 키운다
    if (!id && info) info.fallback = true;
    out.push(...move(r.polys, x, 0)); x += r.width;
  }
  return out;
}
async function glyphRun(str, fontId, size, track) {
  const f = await loadFont(fontId), script = FONTS.find(q => q.id === fontId)?.script; let x = 0, prev = null; const out = [];
  for (const ch of str) {
    const g = f.charToGlyph(ch); if (g.unitsPerEm === undefined) g.unitsPerEm = f.unitsPerEm;
    if (prev) { let k = 0; try { k = f.getKerningValue(prev, g) || 0; } catch { /* 커닝 표가 없는 글꼴 */ } x += k / f.unitsPerEm * size; }
    const d = g.getPath(0, 0, size).toPathData(3);
    if (d && ch.trim()) out.push(...move(fontId === 'PressStart2P-Regular' ? glyphPolys(d) : pathsToPolys(asSvg(d), 8), x, 0));
    x += (g.advanceWidth || f.unitsPerEm / 2) / f.unitsPerEm * size + (script ? 0 : track * size); prev = g;
  }
  return { polys: script && out.length > 1 ? weld(out) : out, width: x };
}
// 이어 쓰는 글씨는 획이 겹친다. 재단할 수 있게 한 덩어리로 합친다
function weld(polys) {
  const b = bboxOf(polys), w = b[2] - b[0], h = b[3] - b[1], k = Math.min(2600 / w, 1100 / h), m = 4, W = Math.ceil(w * k) + 2 * m, H = Math.ceil(h * k) + 2 * m;
  const cv = Object.assign(document.createElement('canvas'), { width: W, height: H }), c = cv.getContext('2d', { willReadFrequently: true });
  for (const p of polys) { c.beginPath(); for (const l of [p.outer, ...p.holes]) { l.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo']((x - b[0]) * k + m, (b[3] - y) * k + m)); c.closePath(); } c.fill('evenodd'); }
  const t = traceMask(c.getImageData(0, 0, W, H).data, W, H, true, .3); return t ? move(t.map(p => ({ ...p, color: '#000000' })), b[0] - m / k, b[1] - m / k, 1 / k) : polys;
}
// 글꼴에 없는 문자(아랍어·태국어·한자 등)는 기기 글꼴로 그려서 윤곽선을 딴다
function devicePolys(str, size) {
  const px = 360, cv = document.createElement('canvas'); let c = cv.getContext('2d'); const font = `800 ${px}px system-ui, sans-serif`; c.font = font; const mw = Math.ceil(c.measureText(str).width), q = Math.min(1, 3600 / mw);
  cv.width = Math.ceil(mw * q) + 80; cv.height = Math.ceil(px * 1.9 * q) + 20; c = cv.getContext('2d', { willReadFrequently: true }); c.font = font; c.setTransform(q, 0, 0, q, 40, 10); c.fillText(str, 0, px * 1.35);
  const t = traceMask(c.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height, true, .35); const k = size / px / q; return { polys: t ? move(t.map(p => ({ ...p, color: '#000000' })), -40 * k, -(cv.height - 10 - px * 1.35 * q) * k, k) : [], width: mw * size / px };
}

async function textArt(c) {
  let polys = []; const info = {};
  if (c.main.trim()) polys = (await textPolys(c.main.trim(), c.font, 100, .02, info)).map(p => ({ ...p, role: 'main' }));
  if (c.sub?.trim()) {
    const s = (await textPolys(c.sub.trim(), c.font, 34, .05, info)).map(p => ({ ...p, role: 'sub' }));
    if (polys.length && s.length) { const m = bboxOf(polys), b = bboxOf(s); polys.push(...move(s, (m[0] + m[2]) / 2 - (b[0] + b[2]) / 2, m[1] - 16 - b[3])); } else polys.push(...s);
  }
  if (c.symbol && SYMBOLS[c.symbol]) {
    const s = pathsToPolys(asSvg(SYMBOLS[c.symbol])).map(p => ({ ...p, role: 'symbol' }));
    if (!polys.length) polys = s;
    else { const m = bboxOf(polys), b = bboxOf(s);
      if (c.layout === 'top') { const k = Math.max(90, Math.min(190, (m[2] - m[0]) * .5)) / (b[3] - b[1]); polys.push(...move(s, (m[0] + m[2]) / 2 - (b[0] + b[2]) / 2 * k, m[3] + 26 - b[1] * k, k)); }
      else { const k = (m[3] - m[1]) / (b[3] - b[1]) * (c.sub?.trim() ? .9 : 1.12); polys.push(...move(s, m[0] - 22 - b[2] * k, (m[1] + m[3]) / 2 - (b[1] + b[3]) / 2 * k, k)); } }
  }
  return { polys, tex: null, fallback: info.fallback };
}

// ---- 획의 가운데 선 (네온관, 전구 자리, 획 굵기) : 세선화 → 선 잇기. 결과는 폭 1 기준
export function centerlines(art) {
  if (art.cl !== undefined) return art.cl; art.cl = null; if (art.photo) return null;
  const k = Math.min(900, 420 * art.aspect), m = 3, W = Math.ceil(k) + 2 * m, H = Math.ceil(k / art.aspect) + 2 * m, cv = Object.assign(document.createElement('canvas'), { width: W, height: H }), c = cv.getContext('2d', { willReadFrequently: true });
  const X = x => (x + .5) * k + m, Y = y => (.5 / art.aspect - y) * k + m;
  for (const p of art.polys) { c.beginPath(); for (const l of [p.outer, ...p.holes]) { l.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](X(q[0]), Y(q[1]))); c.closePath(); } c.fill('evenodd'); }
  const px = c.getImageData(0, 0, W, H).data, n = W * H, a = new Uint8Array(n), D = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = px[i * 4 + 3] > 127 ? 1 : 0;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (a[i]) D[i] = Math.min(D[i - 1] + 1, D[i - W] + 1, D[i - W - 1] + 1.414, D[i - W + 1] + 1.414); }
  for (let y = H - 2; y > 0; y--) for (let x = W - 2; x > 0; x--) { const i = y * W + x; if (a[i]) D[i] = Math.min(D[i], D[i + 1] + 1, D[i + W] + 1, D[i + W + 1] + 1.414, D[i + W - 1] + 1.414); }
  let live = []; for (let i = 0; i < n; i++) if (a[i]) live.push(i);
  const O = [-W, -W + 1, 1, W + 1, W, W - 1, -1, -W - 1], v = new Uint8Array(8);
  for (let ch = true, it = 0; ch && it < 400; it++) { ch = false; for (let s = 0; s < 2; s++) { const del = []; for (const i of live) { let b = 0, t = 0; for (let j = 0; j < 8; j++) b += v[j] = a[i + O[j]]; if (b < 2 || b > 6) continue; for (let j = 0; j < 8; j++) if (!v[j] && v[(j + 1) % 8]) t++; if (t !== 1) continue; if (s ? v[0] && v[2] && v[6] || v[0] && v[4] && v[6] : v[0] && v[2] && v[4] || v[2] && v[4] && v[6]) continue; del.push(i); } if (del.length) { ch = true; for (const i of del) a[i] = 0; live = live.filter(i => a[i]); } } }
  const nb = i => { const o = []; for (const j of [0, 2, 4, 6]) if (a[i + O[j]]) o.push(i + O[j]); for (const j of [1, 3, 5, 7]) if (a[i + O[j]] && !a[i + O[j - 1]] && !a[i + O[(j + 1) % 8]]) o.push(i + O[j]); return o; };
  const N = new Map(live.map(i => [i, nb(i)])), used = new Set(), E = (p, q) => p < q ? p * n + q : q * n + p; let paths = [];
  const walk = (s, t) => { const o = [s]; let p = s, q = t; for (;;) { used.add(E(p, q)); o.push(q); const l = N.get(q); if (l.length !== 2 || q === s) break; const r = l[0] === p ? l[1] : l[0]; if (used.has(E(q, r))) break; p = q; q = r; } return o; };
  for (const [i, l] of N) if (l.length !== 2) for (const j of l) if (!used.has(E(i, j))) paths.push(walk(i, j));
  for (const [i, l] of N) if (l.length === 2 && !used.has(E(i, l[0]))) { const p = walk(i, l[0]); paths.push(p); }
  const deg = i => N.get(i).length; paths = paths.filter(p => { const s = deg(p[0]), e = deg(p.at(-1)); if ((s === 1) === (e === 1)) return true; const J = s === 1 ? p.at(-1) : p[0]; return p.length > D[J] * 1.35; }); // 모서리로 뻗은 잔가지 제거
  for (let go = true; go;) { go = false; const at = new Map(); for (const p of paths) if (p[0] !== p.at(-1)) for (const e of [p[0], p.at(-1)]) at.set(e, [...(at.get(e) || []), p]); for (const [e, l] of at) if (l.length === 2 && l[0] !== l[1]) { const A = l[0].at(-1) === e ? l[0] : [...l[0]].reverse(), B = l[1][0] === e ? l[1] : [...l[1]].reverse(); paths = paths.filter(p => p !== l[0] && p !== l[1]); paths.push([...A, ...B.slice(1)]); go = true; break; } }
  const R = live.map(i => D[i]).sort((p, q) => p - q); art.stroke = 2 * (R[R.length >> 1] || 1) / k; art.thin = 2 * (R[R.length * .1 | 0] || 1) / k;
  const inP = (x, y, l) => { let r = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > y) !== (l[j][1] > y) && x < (l[j][0] - l[i][0]) * (y - l[i][1]) / (l[j][1] - l[i][1]) + l[i][0]) r = !r; return r; };
  const lines = paths.filter(p => p.length > 3).map(p => {
    const closed = p[0] === p.at(-1); let q = p.map(i => [i % W, i / W | 0]); if (closed) q.pop();
    for (let r = 0; r < 6; r++) q = q.map((e, i) => { if (!closed && (!i || i === q.length - 1)) return e; const A = q[(i + q.length - 1) % q.length], B = q[(i + 1) % q.length]; return [(A[0] + 2 * e[0] + B[0]) / 4, (A[1] + 2 * e[1] + B[1]) / 4]; });
    q = closed ? simplify(q, .3) : simplify([...q, ...q.slice(1, -1).reverse()], .3).slice(0, undefined); if (!closed) { const end = p.at(-1), ex = [end % W, end / W | 0], k2 = q.findIndex(e => e[0] === ex[0] && e[1] === ex[1]); if (k2 > 0) q = q.slice(0, k2 + 1); }
    const pts = q.map(e => [(e[0] + .5 - m) / k - .5, .5 / art.aspect - (e[1] + .5 - m) / k]), c0 = pts[pts.length >> 1]; return { pts, closed, poly: art.polys.find(o => inP(c0[0], c0[1], o.outer)) || null };
  }).filter(l => l.pts.length > 1);
  const has = new Set(lines.map(l => l.poly)); // i 의 점처럼 뭉툭한 조각은 짧은 선 하나로
  for (const p of art.polys) if (!has.has(p) && !p.holes.length) { const b = bboxOf([p]), x = (b[0] + b[2]) / 2, y = (b[1] + b[3]) / 2, r = Math.min(b[2] - b[0], b[3] - b[1]) * .12, v = b[3] - b[1] > b[2] - b[0]; if (r > .0004) lines.push({ pts: v ? [[x, y - r], [x, y + r]] : [[x - r, y], [x + r, y]], closed: false, poly: p }); }
  return art.cl = lines;
}

const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('badfile')); i.src = src; });
function svgNeedsRaster(t) { return /<(text|image|linearGradient|radialGradient|filter|mask|clipPath|pattern|use)[\s>]/i.test(t) || /stroke\s*[:=]\s*["']?\s*(?!none|transparent|["'])[#a-z]/i.test(t); }

async function fileArt(c) {
  if (/svg/.test(c.mime)) {
    const text = await (await fetch(c.data)).text();
    if (!svgNeedsRaster(text)) {
      let p = pathsToPolys(text);
      if (p.length > 1) { // 첫 도형이 전체를 덮는 바탕이면 뺀다
        const all = bboxOf(p), f = bboxOf([p[0]]), area = b => (b[2] - b[0]) * (b[3] - b[1]);
        if (!p[0].holes.length && p[0].outer.length <= 5 && area(f) > area(all) * .97) p = p.slice(1);
      }
      if (p.length) return { polys: p.map(q => ({ ...q, role: 'logo' })), tex: null };
    }
  }
  const img = await loadImg(c.data), iw = img.naturalWidth || 800, ih = img.naturalHeight || 800;
  const k = (/svg/.test(c.mime) ? 1024 : Math.min(1024, Math.max(iw, ih))) / Math.max(iw, ih);
  const W = Math.max(2, Math.round(iw * k)), H = Math.max(2, Math.round(ih * k));
  const cv = Object.assign(document.createElement('canvas'), { width: W, height: H }), ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, W, H);
  const px = ctx.getImageData(0, 0, W, H), t = traceMask(px.data, W, H, c.cut !== false);
  if (t) for (const p of t) p.color = dominant(p, px.data, W, H);
  const polys = t ?? [{ outer: [[0, 0], [W, 0], [W, H], [0, H]], holes: [], color: '#ffffff' }];
  return { polys: polys.map(p => ({ ...p, role: 'logo' })), tex: { canvas: cv, w: W, h: H }, photo: !t };
}

function dominant(p, d, W, H) { // 조각 안쪽에서 가장 많은 색
  const b = bboxOf([p]), n = new Map(), hit = (x, y, l) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > y) !== (l[j][1] > y) && x < (l[j][0] - l[i][0]) * (y - l[i][1]) / (l[j][1] - l[i][1]) + l[i][0]) c = !c; return c; };
  for (let j = 1; j < 16; j++) for (let i = 1; i < 16; i++) { const x = b[0] + (b[2] - b[0]) * i / 16, y = b[1] + (b[3] - b[1]) * j / 16; if (!hit(x, y, p.outer) || p.holes.some(h => hit(x, y, h))) continue; const k = (Math.min(H - 1, Math.max(0, H - 1 - Math.round(y))) * W + Math.min(W - 1, Math.max(0, Math.round(x)))) * 4, q = (d[k] >> 4) << 8 | (d[k + 1] >> 4) << 4 | d[k + 2] >> 4, e = n.get(q) || [0, k]; e[0]++; n.set(q, e); }
  const e = [...n.values()].sort((a, b) => b[0] - a[0])[0]; return e ? '#' + [0, 1, 2].map(i => d[e[1] + i].toString(16).padStart(2, '0')).join('') : '#888888';
}
// 배경(투명 또는 단색)을 떼고 윤곽선을 딴다. 사진처럼 배경을 못 가르면 null.
export function traceMask(d, W, H, cut, eps = .55) {
  if (!cut) return null;
  const n = W * H; let clear = 0; for (let i = 0; i < n; i++) if (d[i * 4 + 3] < 128) clear++;
  const m = new Float32Array(n);
  if (clear > n * .01) for (let i = 0; i < n; i++) m[i] = d[i * 4 + 3] / 255;
  else {
    const edge = []; for (let x = 0; x < W; x += 3) edge.push(x, (H - 1) * W + x); for (let y = 0; y < H; y += 3) edge.push(y * W, y * W + W - 1);
    const med = k => edge.map(i => d[i * 4 + k]).sort((a, b) => a - b)[edge.length >> 1], bg = [med(0), med(1), med(2)];
    const dist = i => Math.hypot(d[i * 4] - bg[0], d[i * 4 + 1] - bg[1], d[i * 4 + 2] - bg[2]);
    if (edge.filter(i => dist(i) < 40).length < edge.length * .85) return null;
    for (let i = 0; i < n; i++) m[i] = Math.min(1, dist(i) / 110);
  }
  const g = blur(m, W, H), at = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? 0 : g[y * W + x];
  const loops = march(at, W, H, .5, 8);
  const area = l => { let a = 0; for (let i = 0, j = l.length - 1; i < l.length; j = i++) a += l[j][0] * l[i][1] - l[i][0] * l[j][1]; return a / 2; };
  const min = n * .00006, L2 = loops.map(l => ({ l: simplify(l, eps), a: area(l) })).filter(o => Math.abs(o.a) > min && o.l.length > 2).sort((p, q) => Math.abs(q.a) - Math.abs(p.a)).slice(0, 400);
  if (!L2.length) return null;
  const inside = (p, l) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > p[1]) !== (l[j][1] > p[1]) && p[0] < (l[j][0] - l[i][0]) * (p[1] - l[i][1]) / (l[j][1] - l[i][1]) + l[i][0]) c = !c; return c; };
  const polys = [];
  L2.forEach((o, i) => {
    let par = null, depth = 0; for (let j = 0; j < i; j++) if (inside(o.l[0], L2[j].l)) { depth++; par = L2[j]; }
    const flip = o.l.map(([x, y]) => [x + .5, H - y - .5]);
    if (depth % 2 === 0) polys.push(o.poly = { outer: flip, holes: [], color: '#ffffff' }); else par?.poly?.holes.push(flip);
  });
  return polys;
}
// 마칭 스퀘어: 격자 값이 T 를 넘는 곳의 테두리 고리들. 안쪽이 진행 방향 왼쪽
function march(at, W, H, T, least) {
  const next = new Map(), key = (x, y, e) => ((y + 1) * (W + 2) + x + 1) * 2 + e, pt = new Map();
  const ip = (a, b) => (T - a) / (b - a);
  for (let y = -1; y < H; y++) for (let x = -1; x < W; x++) {
    const a = at(x, y), b = at(x + 1, y), c = at(x + 1, y + 1), e = at(x, y + 1), code = (a > T ? 8 : 0) | (b > T ? 4 : 0) | (c > T ? 2 : 0) | (e > T ? 1 : 0);
    if (!code || code === 15) continue;
    const top = () => { const k = key(x, y, 0); pt.set(k, [x + ip(a, b), y]); return k; }, bot = () => { const k = key(x, y + 1, 0); pt.set(k, [x + ip(e, c), y + 1]); return k; };
    const lf = () => { const k = key(x, y, 1); pt.set(k, [x, y + ip(a, e)]); return k; }, rt = () => { const k = key(x + 1, y, 1); pt.set(k, [x + 1, y + ip(b, c)]); return k; };
    const L = (p, q) => next.set(p, q); // 안쪽이 진행 방향 왼쪽에 오게
    switch (code) {
      case 1: L(lf(), bot()); break; case 2: L(bot(), rt()); break; case 3: L(lf(), rt()); break; case 4: L(rt(), top()); break;
      case 5: L(lf(), top()); L(rt(), bot()); break; case 6: L(bot(), top()); break; case 7: L(lf(), top()); break; case 8: L(top(), lf()); break;
      case 9: L(top(), bot()); break; case 10: L(top(), rt()); L(bot(), lf()); break; case 11: L(top(), rt()); break; case 12: L(rt(), lf()); break;
      case 13: L(rt(), bot()); break; case 14: L(bot(), lf()); break;
    }
  }
  const loops = [];
  while (next.size) { const [s] = next.keys(), l = []; let k = s; while (next.has(k)) { l.push(pt.get(k)); const q = next.get(k); next.delete(k); k = q; } if (l.length > least) loops.push(l); }
  return loops;
}
// 윤곽선을 안쪽으로 d 만큼 들인 모양. 가는 획·촘촘한 점에서도 선이 꼬이지 않게, 변까지의 거리를 재서 다시 그린다
export function insetPoly(p, d) {
  const b = bboxOf([p]), loops = [p.outer, ...p.holes], st = Math.max(d / 3, Math.max(b[2] - b[0], b[3] - b[1]) / 480), X0 = b[0] - 2 * st, Y0 = b[1] - 2 * st, W = Math.ceil((b[2] - b[0]) / st) + 5, H = Math.ceil((b[3] - b[1]) / st) + 5, far = d + 2 * st, D = new Float32Array(W * H).fill(far), cross = Array.from({ length: H }, () => []);
  for (const l of loops) for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
    const [ax, ay] = l[j], [bx, by] = l[i], dx = bx - ax, dy = by - ay, q = dx * dx + dy * dy || 1e-12, lo = (v, o) => Math.max(0, Math.floor((v - far - o) / st)), hi = (v, o, n) => Math.min(n - 1, Math.ceil((v + far - o) / st));
    for (let y = lo(Math.min(ay, by), Y0), y1 = hi(Math.max(ay, by), Y0, H); y <= y1; y++) {
      const py = Y0 + y * st; if ((ay > py) !== (by > py)) cross[y].push(ax + (py - ay) / dy * dx);
      for (let x = lo(Math.min(ax, bx), X0), x1 = hi(Math.max(ax, bx), X0, W); x <= x1; x++) { const px = X0 + x * st, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / q)), e = Math.hypot(px - ax - t * dx, py - ay - t * dy); if (e < D[y * W + x]) D[y * W + x] = e; }
    }
  }
  for (let y = 0; y < H; y++) { const c = cross[y].sort((m, n) => m - n); for (let x = 0, k = 0; x < W; x++) { while (k < c.length && c[k] <= X0 + x * st) k++; if (!(k & 1)) D[y * W + x] *= -1; } }
  const area = l => { let a = 0; for (let i = 0, j = l.length - 1; i < l.length; j = i++) a += l[j][0] * l[i][1] - l[i][0] * l[j][1]; return Math.abs(a / 2); };
  const L = march((x, y) => x < 0 || y < 0 || x >= W || y >= H ? -far : D[y * W + x], W, H, d, 3).map(l => simplify(l, .05)).filter(l => l.length > 2 && area(l) > 1).sort((m, n) => area(n) - area(m)).map(l => l.map(([x, y]) => [X0 + x * st, Y0 + y * st])), out = [], at = [];
  L.forEach((l, i) => { let par = -1, n = 0; for (let j = 0; j < i; j++) if (inLoop(l[0], L[j])) { n++; par = j; } if (n % 2) at[par]?.holes.push(l); else out.push(at[i] = { outer: l, holes: [] }); });
  return out;
}
const inLoop = (p, l) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > p[1]) !== (l[j][1] > p[1]) && p[0] < (l[j][0] - l[i][0]) * (p[1] - l[i][1]) / (l[j][1] - l[i][1]) + l[i][0]) c = !c; return c; };
// 테두리 띠: 원래 모양에서 안으로 들인 모양을 뺀 나머지
export function rimPolys(p, d) {
  const I = insetPoly(p, d), hs = I.flatMap(q => q.holes), own = hs.map(() => []), rest = [];
  for (const h of p.holes) { let k = -1; hs.forEach((o, i) => { if (inLoop(h[0], o)) k = i; }); (k < 0 ? rest : own[k]).push(h); }
  return [{ outer: p.outer, holes: [...rest, ...I.map(q => q.outer)] }, ...hs.map((o, i) => ({ outer: o, holes: own[i] }))];
}
function blur(m, W, H) { const o = new Float32Array(m.length); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, k = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const w = (2 - Math.abs(i)) * (2 - Math.abs(j)); s += m[Y * W + X] * w; k += w; } o[y * W + x] = s / k; } return o; }
function simplify(pts, eps) {
  const n = pts.length, keep = new Uint8Array(n); let far = 0, fd = -1; for (let i = 1; i < n; i++) { const d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]); if (d > fd) { fd = d; far = i; } }
  keep[0] = keep[far] = 1; const st = [[0, far], [far, n]];
  while (st.length) { const [a, b] = st.pop(), A = pts[a], B = pts[b % n], dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1; let m = eps, k = -1; for (let i = a + 1; i < b; i++) { const d = Math.abs((pts[i][0] - A[0]) * dy - (pts[i][1] - A[1]) * dx) / l; if (d > m) { m = d; k = i; } } if (k > 0) { keep[k] = 1; st.push([a, k], [k, b]); } }
  return pts.filter((_, i) => keep[i]);
}

// 결과: 중심이 원점이고 폭이 1 인 윤곽선. aspect = 폭/높이
export async function buildArt(c) {
  const a = c.type === 'file' ? await fileArt(c) : await textArt(c);
  if (!a.polys.length) return null;
  const b = bboxOf(a.polys), w = b[2] - b[0], h = b[3] - b[1]; if (!(w > 0 && h > 0)) return null;
  const s = 1 / w, tx = -(b[0] + b[2]) / 2 * s, ty = -(b[1] + b[3]) / 2 * s;
  const art = { polys: move(a.polys, tx, ty, s), aspect: w / h, photo: a.photo, fallback: a.fallback, tall: c.type !== 'file' && HAN.test((c.main + (c.sub || '')).normalize('NFC')) };
  if (a.tex) art.tex = { canvas: a.tex.canvas, u: x => (x - tx) / s / a.tex.w, v: y => (y - ty) / s / a.tex.h };
  return art;
}
export const scalePolys = (polys, s) => move(polys, 0, 0, s);
export const toShape = p => { const S = new THREE.Shape(p.outer.map(q => new THREE.Vector2(...q))); S.holes = p.holes.map(h => new THREE.Path(h.map(q => new THREE.Vector2(...q)))); return S; };
