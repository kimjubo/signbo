import * as G from './geom.js';
import { buildArt, centerlines, FONTS, SYMBOLS, subFonts, liveFont } from './art.js';
import { KINDS, LIGHTS, MOUNTS, LEDS, FINISHES, SHAPES, buildSign, signHeight, isBoard, usesLed, migrate, artWidth, frontZ, projection } from './sign.js';
import { build, smallest } from './limits.js';
import { Stage } from './scene.js';
import { T, lang, imperial, dim, chip, len, U, store, translate, today } from './i18n.js';
import * as gmail from './gmail.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const native = window.Native, touch = matchMedia('(pointer:coarse)').matches, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
export const PRICE = { makerPack: 0 }; // 달러. 유료로 바꿀 땐 이 값과 purchase() 만 고치면 된다.
class Say extends Error { } // 사용자에게 그대로 보여줄 말

let toastT; const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2800); };
const busy = m => { $('#busy').hidden = !m; if (m) $('#busy p').textContent = m; };
const work = async (m, f) => { busy(m); await new Promise(r => setTimeout(r, 40)); try { return await f(); } catch (e) { console.error(e); toast(e instanceof Say ? e.message : T(e.message === 'badfile' ? "This file won't open. Try another one." : 'Something went wrong. Try again.')); } finally { busy(null); } };
let screen = 'home', guideFrom = 'home'; const show = id => { screen = id; $$('.screen').forEach(s => s.hidden = s.id !== id); if (id === 'home') listProjects(); if (id === 'edit') stage.resize(); };

// ---------- 저장 ----------
const db = new Promise((res, rej) => { const q = indexedDB.open('signjubo', 1); q.onupgradeneeded = () => q.result.createObjectStore('p', { keyPath: 'id' }); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }).catch(() => null); // 저장이 막힌 브라우저에서도 나머지는 돌아가게
const tx = async (mode, f) => { const d = await db; if (!d) return null; const r = f(d.transaction('p', mode).objectStore('p')); return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); };
let saveT; const save = () => { clearTimeout(saveT); saveT = setTimeout(saveNow, 700); };
async function saveNow() {
  clearTimeout(saveT); if (!P?.sign || !art) return;
  try { const thumb = stage.snapshot(480); await tx('readwrite', s => s.put({ id: P.id, updated: Date.now(), blob: P.blob, meta: P.meta, quad: P.quad, knownW: P.knownW, camH: P.camH, wcx: P.wcx, at: P.at, sign: P.sign, thumb })); } catch (e) { console.error(e); }
}
async function listProjects() {
  const all = (await tx('readonly', s => s.getAll()) || []).sort((a, b) => b.updated - a.updated); $('#recent').hidden = !all.length;
  $('#projects').innerHTML = all.map(p => `<div class="proj"><button data-open="${p.id}"><img src="${p.thumb}" alt=""><span>${esc(nameOf(p.sign))}</span></button><button class="del" data-del="${p.id}" aria-label="${T('Delete {0}', esc(nameOf(p.sign)))}">${T('Delete')}</button></div>`).join('');
}
const nameOf = s => s.content.type === 'file' ? s.content.name.replace(/\.[^.]+$/, '') : s.content.main || s.content.sub || T('Sign');

// ---------- 사진 ----------
let P = null, img = null, an = null, art = null, night = false; const undo = [];
async function openPhoto(blob, meta = {}) {
  P = { id: 'p' + Date.now(), blob, meta, knownW: null, camH: +store.get('camH') || G.DEFAULT_CAM_H, sign: null }; undo.length = 0;
  await loadImage(); autoFit(); show('fit'); layoutFit();
}
// 웹: 사진 속 35mm 환산 초점거리를 읽고 2048px 로 줄인다 (앱에서는 네이티브가 한다)
async function webPhoto(file) {
  const v = new DataView(await file.slice(0, 131072).arrayBuffer()); let f35 = 0;
  try { if (v.getUint16(0) === 0xffd8) for (let p = 2; p < v.byteLength - 12;) { const mk = v.getUint16(p), n = v.getUint16(p + 2); if (mk === 0xffe1 && v.getUint32(p + 4) === 0x45786966) { const b = p + 10, le = v.getUint16(b) === 0x4949, u2 = q => v.getUint16(b + q, le), u4 = q => v.getUint32(b + q, le), find = (d, tag) => { for (let i = 0; i < u2(d); i++) if (u2(d + 2 + i * 12) === tag) return d + 2 + i * 12 + 8; return 0; }; const sub = find(u4(4), 0x8769), e = sub && find(u4(sub), 0xa405); if (e) f35 = u2(e); break; } if ((mk & 0xff00) !== 0xff00 || mk === 0xffda) break; p += 2 + n; } } catch { /* 정보가 없으면 화면에서 추정한다 */ }
  const i = new Image(); i.src = URL.createObjectURL(file); try { await i.decode(); } catch { throw new Error('badfile'); }
  const W = i.naturalWidth, H = i.naturalHeight, k = Math.min(1, 2048 / Math.max(W, H)), cv = Object.assign(document.createElement('canvas'), { width: Math.round(W * k), height: Math.round(H * k) }); cv.getContext('2d').drawImage(i, 0, 0, cv.width, cv.height); URL.revokeObjectURL(i.src);
  const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', .92)); return openPhoto(blob, f35 >= 10 && f35 <= 300 ? { f: f35 / 36 * Math.max(cv.width, cv.height), w: cv.width } : {});
}
async function loadImage() {
  if (img) URL.revokeObjectURL(img.src); img = new Image(); img.src = URL.createObjectURL(P.blob); await img.decode();
  const W = img.naturalWidth, H = img.naturalHeight, k = Math.min(1, 800 / Math.max(W, H)), w = Math.round(W * k), h = Math.round(H * k), cv = Object.assign(document.createElement('canvas'), { width: w, height: h }), c = cv.getContext('2d', { willReadFrequently: true });
  c.imageSmoothingQuality = 'high'; c.drawImage(img, 0, 0, w, h); const px = c.getImageData(0, 0, w, h).data, g = G.grayFrom(px, w, h);
  an = { W, H, k, w, h, g, segs: G.detectSegments(g, w, h), sky: G.skyline(px, w, h) };
}
const small = c => ({ ...c, f: c.f * an.k, cx: c.cx * an.k, cy: c.cy * an.k });
const focal = () => P.meta.f ? P.meta.f * an.W / (P.meta.w || an.W) : Math.max(an.W, an.H) * .78;
function autoFit() {
  const f = focal() * an.k, cx = an.w / 2, cy = an.h / 2, pose = G.estimatePose(an.segs, f, cx, cy, P.meta.up), c = { f, cx, cy, ...pose };
  const gr = G.estimateGround(c, an.segs, an.g, an.w, an.h); P.quad = G.initialQuad(c, gr, an.w, an.h, an.sky).map(p => p.map(v => v / an.k)); P.noGround = gr == null; P.pose = { r1: pose.r1, r2: pose.r2, r3: pose.r3 }; P.f = f / an.k; solve();
}
function solve(fromQuad) {
  const cx = an.W / 2, cy = an.H / 2;
  if (fromQuad || !P.pose) { P.f = P.meta.f ? focal() : G.focalFromQuad(P.quad, cx, cy, Math.max(an.W, an.H)) ?? focal(); P.pose = G.poseFromQuad(P.quad, P.f, cx, cy); }
  const s = G.solveScale({ f: P.f, cx, cy, ...P.pose }, P.quad, P); P.cal = s && { ...s, w: an.W, h0: an.H }; return P.cal;
}
// ---------- 벽 맞추기 ----------
let fitView = { s: 1, x: 0, y: 0 };
function layoutFit() {
  const r = $('#fitwrap').getBoundingClientRect(), s = Math.min(r.width / an.W, r.height / an.H) * .97; fitView = { s, x: (r.width - an.W * s) / 2, y: (r.height - an.H * s) / 2 };
  Object.assign($('#fitimg').style, { left: fitView.x + 'px', top: fitView.y + 'px', width: an.W * s + 'px', height: an.H * s + 'px' }); if ($('#fitimg').src !== img.src) $('#fitimg').src = img.src; drawFit();
}
const toFit = p => [p[0] * fitView.s + fitView.x, p[1] * fitView.s + fitView.y];
function drawFit(skipInput) {
  const q = P.quad.map(toFit), c = P.cal, good = c && c.wall.x1 > c.wall.x0 && c.wall.y1 > 0, W = good ? c.wall.x1 - c.wall.x0 : 0; let grid = '';
  if (good) for (const [a, b] of [...Array(20)].flatMap((_, i) => { const x = Math.ceil(c.wall.x0) + i, y = i + 1; return [x < c.wall.x1 && [[x, 0], [x, c.wall.y1]], y < c.wall.y1 && [[c.wall.x0, y], [c.wall.x1, y]]].filter(Boolean); })) { const u = G.worldToPixel(c, ...a), v = G.worldToPixel(c, ...b); if (u && v) { const A = toFit(u), B = toFit(v); grid += `M${A}L${B}`; } }
  const m = [(q[2][0] + q[3][0]) / 2, (q[2][1] + q[3][1]) / 2], ang = Math.atan2(q[2][1] - q[3][1], q[2][0] - q[3][0]) * 180 / Math.PI, t = good ? len(W) : '?';
  $('#fitsvg').innerHTML = `<path d="${grid}" stroke="#fff" stroke-opacity=".5" fill="none"/><path d="M${q.join('L')}Z" fill="#ffc800" fill-opacity=".08" stroke="#fff" stroke-width="2"/><path d="M${q[3]}L${q[2]}" stroke="#ffc800" stroke-width="5"/>` +
    `<g transform="translate(${m}) rotate(${ang})"><rect x="-36" y="-15" width="72" height="30" rx="4" fill="#ffc800"/><text text-anchor="middle" y="6" font-size="17" font-weight="700" fill="#16191b">${t}</text></g>` +
    q.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="13" fill="${i > 1 ? '#ffc800' : '#fff'}" stroke="#16191b" stroke-width="2"/>`).join('') +
    mids(q).map((p, i) => { const a = q[i], b = q[(i + 1) % 4]; return `<rect x="-17" y="-6" width="34" height="12" rx="6" fill="${i === 2 ? '#ffc800' : '#fff'}" stroke="#16191b" stroke-width="2" transform="translate(${p}) rotate(${Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI})"/>`; }).join('');
  $('#fitmsg').innerHTML = !good ? T('The corners are crossed. Drag the four dots to the corners of the wall.') : c.basis === 'known' ? T('Measured again from your <b>width of {0}</b>.', len(W, 2)) : c.basis === 'ground' ? T('Put the yellow line where the <b>wall meets the ground</b>, and the side bars at the <b>edges of your storefront</b>.') : T("The ground isn't visible, so the width is a guess. Enter your <b>storefront width</b> for a true size.");
  if (!skipInput) { $('#knownw').value = good ? (W / U.k).toFixed(2) : ''; $('#camh').value = +(P.camH / U.k).toFixed(2); } $('[data-act=tosign]').disabled = !good;
}
let grab = null;
const mids = q => [0, 1, 2, 3].map(i => { const a = q[i], b = q[(i + 1) % 4], k = i === 2 ? .2 : .5; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; }); // 위, 오른쪽, 아래, 왼쪽
$('#fitwrap').addEventListener('pointerdown', e => {
  const r = $('#fitwrap').getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, q = P.quad.map(toFit); document.activeElement?.blur();
  const near = l => l.map((p, i) => [Math.hypot(p[0] - x, p[1] - y), i]).sort((a, b) => a[0] - b[0])[0], c = near(q), m = near(mids(q));
  if (c[0] < 34 && c[0] <= m[0]) grab = { ids: [c[1]] };
  else if (P.cal) { // 변: 원근은 그대로 두고 벽 위에서만 민다
    let e = m[0] < 40 ? m[1] : -1;
    if (e < 0) { const d = [0, 1, 2, 3].map(i => { const A = q[i], B = q[(i + 1) % 4], l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, t = ((x - A[0]) * (B[0] - A[0]) + (y - A[1]) * (B[1] - A[1])) / l / l; return t < 0 || t > 1 ? 99 : Math.abs((x - A[0]) * (B[1] - A[1]) - (y - A[1]) * (B[0] - A[0])) / l; }); const n = Math.min(...d); if (n < 26) e = d.indexOf(n); }
    if (e >= 0) grab = { edge: e, cal: P.cal, wall: { ...P.cal.wall } };
  }
  if (!grab) return; Object.assign(grab, { x, y, q: P.quad.map(p => [...p]) }); $('#fitwrap').setPointerCapture(e.pointerId); loupe(x);
});
$('#fitwrap').addEventListener('pointermove', e => {
  if (!grab) return; const r = $('#fitwrap').getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, dx = (x - grab.x) / fitView.s, dy = (y - grab.y) / fitView.s;
  if (grab.edge != null) {
    const h = G.pixelToWall(grab.cal, (x - fitView.x) / fitView.s, (y - fitView.y) / fitView.s); if (!h) return; const w = { ...grab.wall };
    if (grab.edge === 0) w.y1 = Math.max(h[1], w.y0 + .3); if (grab.edge === 1) w.x1 = Math.max(h[0], w.x0 + .3); if (grab.edge === 2) w.y0 = Math.min(h[1], w.y1 - .3); if (grab.edge === 3) w.x0 = Math.min(h[0], w.x1 - .3);
    const n = G.quadFromWall(grab.cal, w); if (n.some(p => !p || Math.abs(p[0]) > an.W * 3 || Math.abs(p[1]) > an.H * 3)) return; P.quad = n; P.knownW = null; solve(); drawFit(); return;
  }
  { const i = grab.ids[0]; P.quad[i] = [clamp(grab.q[i][0] + dx, -an.W * .3, an.W * 1.3), clamp(grab.q[i][1] + dy, -an.H * .3, an.H * 1.3)]; }
  P.knownW = null; solve(true); drawFit(); loupe(x);
});
const drop = () => { grab = null; $('#loupe').hidden = true; }; $('#fitwrap').addEventListener('pointerup', drop); $('#fitwrap').addEventListener('pointercancel', drop);
function loupe(x) { if (!grab.ids) return; const p = P.quad[grab.ids[0]], cv = $('#loupe'), c = cv.getContext('2d'), z = 55 / fitView.s; cv.hidden = false; cv.style.cssText = x < $('#fitwrap').clientWidth / 2 ? 'right:10px' : 'left:10px'; c.fillStyle = '#1b1f22'; c.fillRect(0, 0, 220, 220); c.drawImage(img, p[0] - z / 2, p[1] - z / 2, z, z, 0, 0, 220, 220); c.strokeStyle = '#ffc800'; c.lineWidth = 3; c.beginPath(); c.moveTo(110, 80); c.lineTo(110, 140); c.moveTo(80, 110); c.lineTo(140, 110); c.stroke(); }
$('#knownw').addEventListener('change', e => { const v = parseFloat(e.target.value) * U.k; if (v >= .5 && v <= 100) { P.knownW = v; solve(); } else toast(T('Enter {0} to {1}.', len(.5), len(100, 0))); drawFit(); });
$('#camh').addEventListener('change', e => { const v = parseFloat(e.target.value) * U.k; if (v >= .3 && v <= 30) { P.camH = v; P.knownW = null; store.set('camH', v); solve(); } else toast(T('Enter {0} to {1}.', len(.3), len(30, 0))); drawFit(); });

// ---------- 간판 ----------
const SETS = [
  { name: 'Café', kind: 'reverse', main: 'Corner Coffee', font: 'Righteous-Regular', symbol: 'coffee', color: '#1C1E20', sideColor: '#1C1E20', light: 'halo', led: 1 },
  { name: 'Restaurant', kind: 'channel', main: 'Noodle House', font: 'BowlbyOne-Regular', symbol: 'bowl-food', color: '#D7261E', sideColor: '#1C1E20', trimColor: '#1C1E20', mount: 'raceway', boardColor: '#7A7F83', light: 'face', led: 2 },
  { name: 'Cinema', kind: 'marquee', main: 'CINEMA', font: 'AlfaSlabOne-Regular', color: '#B3261E', sideColor: '#C8A15A', light: 'bulbs', led: 0 },
  { name: 'Bar', kind: 'neon', main: 'Late Night', font: 'Pacifico-Regular', symbol: 'martini', color: '#FF3D7F', symbolColor: '#58DDFF', light: 'neon' },
  { name: 'Bakery', kind: 'awning', main: 'Daily Bread', font: 'OleoScript-Bold', symbol: 'bread', color: '#FFFFFF', boardColor: '#1F4D3A', light: 'none', finish: 'matte' },
  { name: 'Pharmacy', kind: 'cabinet', main: 'City Pharmacy', font: 'ArchivoBlack-Regular', symbol: 'plus', color: '#0B8F4D', boardColor: '#FFFFFF', sideColor: '#B9C0C5', light: 'face', led: 3 },
  { name: 'Barber', kind: 'blade', main: 'Barber', font: 'HoltwoodOneSC-Regular', symbol: 'scissors', layout: 'top', color: '#F6F3EC', boardColor: '#1B2A4A', sideColor: '#C8A15A', light: 'face', led: 1, shape: 'pill', mount: 'hang' },
  { name: 'Boutique', kind: 'flat', main: 'ATELIER', font: 'KronaOne-Regular', color: '#C8A15A', sideColor: '#A8823F', light: 'bar', led: 1, finish: 'metal' },
  { name: 'Gym', kind: 'trimless', main: 'IRON GYM', font: 'Anton-Regular', symbol: 'barbell', color: '#FFFFFF', sideColor: '#1C1E20', light: 'both', led: 3 },
  { name: 'Hotel', kind: 'pushthru', main: 'Hotel Marlow', font: 'YoungSerif-Regular', color: '#FFFFFF', boardColor: '#2A2D30', sideColor: '#1C1E20', light: 'face', led: 1, finish: 'metal' },
  { name: 'Bookstore', kind: 'panel', main: 'Page & Pine', font: 'Caprasimo-Regular', symbol: 'book-open', color: '#F6F3EC', boardColor: '#7A4B2A', sideColor: '#4A2C18', light: 'gooseneck', led: 0, finish: 'wood' },
  { name: 'Diner', kind: 'openface', main: 'DINER', font: 'Bungee-Regular', color: '#1B3F8B', sideColor: '#B9C0C5', light: 'neon', led: 4 },
];
const signFrom = s => ({ v: 2, kind: s.kind, content: { type: 'text', main: s.main, sub: '', font: s.font, symbol: s.symbol || null, layout: s.layout || 'side' }, color: s.color, subColor: null, symbolColor: s.symbolColor || null, sideColor: s.sideColor || '#1C1E20', trimColor: s.trimColor || s.sideColor || '#1C1E20', boardColor: s.boardColor || '#7A7F83', lightColor: LEDS[s.led ?? 1][0], light: s.light, mount: s.mount || KINDS[s.kind].mounts[0], finish: s.finish || KINDS[s.kind].finish || 'gloss', shape: s.shape || 'rect', stripes: !!s.stripes, tube: 'center', depth: KINDS[s.kind].depth, x: 0, y: 3, w: 2, h: .8, auto: true });
let stage, rec = null, tab = 'style', artKey = '', seq = 0, fontCat = 'Bold';

function setKind(s, k) { // 종류를 바꾸면 그 종류에 맞는 조명·설치·마감으로
  const K = KINDS[k], was = isBoard(s.kind), off = s.light === 'none'; s.kind = k; s.depth = K.depth; s.auto = true; s.mount = K.mounts[0]; s.light = off || K.lights.includes(s.light) ? (off ? 'none' : s.light) : K.lights[0]; s.finish = K.finish || (s.finish === 'metal' && k !== 'flat' ? 'gloss' : s.finish === 'wood' && !['flat', 'panel', 'blade'].includes(k) ? 'gloss' : s.finish);
  if (k === 'blade') s.content.type === 'text' && (s.content = { ...s.content, layout: 'top' }); else if (s.content.layout === 'top') s.content = { ...s.content, layout: 'side' };
  if (isBoard(k) && (!was || s.color.toUpperCase() === s.boardColor.toUpperCase())) s.boardColor = lum(s.color) > .45 ? '#1C1E20' : '#FFFFFF';
}
const lum = h => { const v = parseInt(h.slice(1), 16); return ((v >> 16) * .3 + (v >> 8 & 255) * .59 + (v & 255) * .11) / 255; };
const wallW = () => P.cal.wall.x1 - P.cal.wall.x0;
const inWall = (low, h) => { const b = P.cal.base || 0, top = P.cal.wall.y1; return h > top ? top / 2 : clamp(low - b + h / 2, h / 2, top - h / 2); }; // 땅에서 low 만큼 띄우되 잡은 벽 안에
function applyRecommend() {
  const s = P.sign, c = small(P.cal), w = P.cal.wall, W = wallW();
  if (s.kind === 'blade') { rec = null; const round = s.shape === 'pill' || art.photo; s.w = round ? .75 : .7; s.h = round ? .75 : clamp(.7 / art.aspect + .16, .45, 1.5); s.y = inWall(2.5, s.h); const C = P.cal, px = (x, z) => { const d = [x, s.y - C.h, z - C.D], q = [C.r1, C.r2, C.r3], v = [0, 1, 2].map(i => q[0][i] * d[0] + q[1][i] * d[1] + q[2][i] * d[2]); return v[2] > .1 ? C.cx + C.f * v[0] / v[2] : -1; }; s.x = w.x1 - Math.min(.3, W * .05); for (let k = 0; k < 60 && [.1, .12 + s.w].some(z => { const u = px(s.x, z); return u < an.W * .07 || u > an.W * .93; }); k++) s.x -= W * .015; return; }
  if (s.kind === 'awning') { rec = null; s.w = +Math.min(W * .8, 6).toFixed(2); s.h = +clamp(w.y1 - 2.45 + (P.cal.base || 0), Math.min(.6, w.y1), Math.min(.9, w.y1)).toFixed(2); s.x = (w.x0 + w.x1) / 2; s.y = inWall(2.45, s.h); return; }
  const board = isBoard(s.kind); rec = G.recommend(c, an.g, an.w, an.h, board ? 'board' : 'letters', board && !art.photo ? art.aspect * 1.35 : art.aspect, an.sky);
  s.x = rec.x; s.y = rec.y; s.w = +rec.w.toFixed(2); s.h = board ? +rec.h.toFixed(2) : s.w / art.aspect;
}
async function refresh({ reart = false, resize = false } = {}) {
  const s = P.sign, my = ++seq, key = JSON.stringify(s.content);
  if (reart || key !== artKey) { const a = await buildArt(s.content); if (my !== seq) return; if (!a) { stage.setSign(null); art = null; $('#dims').innerHTML = ''; return; } art = a; artKey = key; resize = true; }
  if (!art) return; if (resize && s.auto) applyRecommend(); if (!isBoard(s.kind)) s.h = s.w / art.aspect;
  hold(); P.at = G.worldToPixel(P.cal, s.x, s.y); stage.focus = { x: s.x, y: s.y }; stage.setNight(night); stage.setSign(buildSign(s, art, night, { wall: stage.wall?.material.uniforms })); save();
}
// 만들 수 없는 크기는 만들 수 있는 가장 작은 크기로 올린다. 벽에 안 들어가면 그대로 두고 다른 방법을 안내한다
const fitsWall = (s, [w, h]) => s.kind === 'blade' ? w <= 1.2 && h <= Math.min(3.5, P.cal.wall.y1) : w <= wallW() + .005 && h <= P.cal.wall.y1;
let held = 0; // 최소 크기로 올려 놓은 폭
function hold() {
  const s = P.sign; if (build(s, art).ok) return; const m = smallest(s, art); if (!fitsWall(s, m)) return;
  const h0 = signHeight(s, art), wall = P.cal.wall, was = s.w; [s.w, s.h] = m; held = s.w; const h = signHeight(s, art), half = s.w / 2; s.y += (h - h0) / 2; if (s.y + h / 2 > wall.y1) s.y = Math.max(h / 2, wall.y1 - h / 2);
  if (s.kind !== 'blade' && s.x - half < wall.x0 !== s.x + half > wall.x1) s.x = clamp(s.x, wall.x0 + half, wall.x1 - half); toast(T(s.w > was ? 'Set to {0} wide, the smallest this sign can be built.' : 'Set to the smallest size this sign can be built.', dim(s.w)));
}
// 이 글자로 이 벽에 만들 수 있는 다른 종류
const canKinds = () => Object.keys(KINDS).filter(k => { if (k === P.sign.kind) return false; const s = { ...P.sign, content: { ...P.sign.content } }; setKind(s, k); if (k === 'blade') { s.w = .7; s.h = .7; } else if (isBoard(k)) { s.w = Math.min(s.w, wallW()); s.h = Math.min(.9, P.cal.wall.y1); } return build(s, art).ok || fitsWall(s, smallest(s, art)); });
function cannot() { // 못 만들면 이유와 필요한 크기
  const s = P.sign, b = build(s, art); if (b.ok) return ''; const [w] = smallest(s, art), r = b.rule;
  return T("This can't be built as {0}.", T(KINDS[s.kind].name)) + ' ' + (b.why === 'height' ? T('Letters must be at least {0} tall, and yours are {1}.', dim(r.height), dim(b.height)) : b.why === 'stroke' ? T('The thinnest line must be at least {0}, and yours is {1}.', dim(r.stroke), dim(b.thin)) : T('The thin parts of the picture are too narrow to cut.')) + ' ' + (isFinite(w) ? T('It would need to be {0} wide, more than your wall allows.', dim(w)) + ' ' : '') + T('Use a bolder font, fewer letters, or another type.');
}
let soonQ = 0; const soon = () => { soonQ ||= requestAnimationFrame(() => { soonQ = 0; refresh(); }); }; // 끄는 동안은 한 화면에 한 번만
const snap = () => { const j = JSON.stringify(P.sign); if (undo.at(-1) !== j) undo.push(j); if (undo.length > 40) undo.shift(); };
const change = (f, o) => { snap(); f(P.sign); return refresh(o).catch(e => { if (e.message !== 'font') throw e; P.sign = JSON.parse(undo.pop()); toast(T("Couldn't load this font. Check your connection.")); }).then(renderTab); };
const painted = () => new Promise(r => requestAnimationFrame(() => setTimeout(r))); // 눌린 버튼부터 보여주고 무거운 그림은 그 다음
const setNight = n => { night = n; press('[data-night]', b => (b.dataset.night === '1') === n); };
const relight = (n = night) => { stage.setNight(n); stage.setSign(buildSign(P.sign, art, n, { wall: stage.wall?.material.uniforms })); }, shotAt = n => { relight(n); return stage.snapshot(1600); }; // 도면에 낮·밤 사진을 함께 넣는다
async function toEdit() { // 벽을 다시 맞춰도 간판은 사진의 같은 자리에 둔다
  const first = !P.sign; if (first) { P.sign = signFrom(SETS[0]); P.sign.color = '#FFFFFF'; } const wcx = (P.cal.wall.x0 + P.cal.wall.x1) / 2; const q = !first && P.at && G.pixelToWall(P.cal, ...P.at); if (q) [P.sign.x, P.sign.y] = q; else if (!first && P.wcx != null) P.sign.x += wcx - P.wcx; P.wcx = wcx; undo.length = 0; show('edit'); stage.setPhoto(img, P.cal); stage.mix = 0; stage.view = 'photo'; stage.orbit.enabled = false; press('[data-view]', b => b.dataset.view === 'photo');
  artKey = ''; stage.resize(); await refresh({ reart: true, resize: true }); if (first) tab = 'style'; frame(); renderTab();
}
function frame() { // 빈 여백을 줄이고 간판이 보이게 처음 확대
  const s = Math.min(stage.vw / stage.iw, stage.vh / stage.ih), z = clamp(Math.max(stage.vw / stage.iw, stage.vh / stage.ih) / s, 1, 1.45); stage.zoom = z; stage.pan = [0, 0];
  const p = G.worldToPixel(P.cal, P.sign.x, P.sign.y); if (p) stage.pan = [(stage.iw / 2 - p[0]) * s * z, (stage.ih / 2 - p[1]) * s * z]; limitPan(0); if (p) { const t = G.worldToPixel(P.cal, P.sign.x, P.sign.y + signHeight(P.sign, art) / 2), f = stage.photoFit(); if (t) stage.pan[1] += Math.max(0, 84 - (t[1] * f.s + f.oy)); } stage.draw();
}
const press = (q, f) => $$(q).forEach(b => b.setAttribute('aria-pressed', f(b)));

// 치수선. 큰 화면에서는 글자와 손잡이도 키운다
const big = () => stage.vw >= 2600 ? 2.6 : stage.vw >= 1700 ? 1.8 : stage.vw >= 1200 ? 1.35 : 1;
function drawDims() {
  const s = P?.sign; if (!s || !art || screen !== 'edit') return; const h = signHeight(s, art), k = s.kind === 'blade', z = frontZ(s);
  const pt = (x, y, zz = z) => stage.project(x, y, zz), f = chip;
  let o = ''; const e1 = pt(s.x, s.y - h / 2), e2 = pt(s.x, s.y + h / 2), ppm = Math.hypot(e1[0] - e2[0], e1[1] - e2[1]) / h || 1, u = big(), gap = 24 * u / ppm;
  const dim = (a, b, t, off) => { const A = pt(...a), B = pt(...b), l = Math.hypot(B[0] - A[0], B[1] - A[1]); if (!(l > 8)) return; let r = Math.atan2(B[1] - A[1], B[0] - A[0]) * 180 / Math.PI; const n = [(A[1] - B[1]) / l * 6 * u, (B[0] - A[0]) / l * 6 * u]; o += `<path d="M${A}L${B}M${A[0] - n[0]} ${A[1] - n[1]}l${n[0] * 2} ${n[1] * 2}M${B[0] - n[0]} ${B[1] - n[1]}l${n[0] * 2} ${n[1] * 2}" stroke="#ffc800" stroke-width="${2.5 * u}"/>`; if (r > 90) r -= 180; if (r <= -90) r += 180; const w = t.length * 7.4 + 10; o += `<g transform="translate(${(A[0] + B[0]) / 2} ${(A[1] + B[1]) / 2}) ${off ? `translate(${(-w / 2 - 5) * u} 0)` : `rotate(${r})`} scale(${u})"><rect x="${-w / 2}" y="-9.5" width="${w}" height="19" rx="3" fill="#ffc800"/><text text-anchor="middle" y="4.5" font-size="12.5" font-weight="700" fill="#16191b">${t}</text></g>`; };
  if (k) { dim([s.x, s.y - h / 2 - gap, 0.12], [s.x, s.y - h / 2 - gap, .12 + s.w], f(s.w)); dim([s.x, s.y - h / 2, .12 + s.w + .1], [s.x, s.y + h / 2, .12 + s.w + .1], f(h), true); }
  else { dim([s.x - s.w / 2, s.y - h / 2 - gap], [s.x + s.w / 2, s.y - h / 2 - gap], f(s.w)); dim([s.x - s.w / 2 - gap, s.y - h / 2], [s.x - s.w / 2 - gap, s.y + h / 2], f(h), true); const c = cornerPx(); if (stage.mix === 0) o += `<circle cx="${c[0]}" cy="${c[1]}" r="${10 * u}" fill="#ffc800" stroke="#16191b" stroke-width="2"/>`; }
  $('#dims').innerHTML = o;
}
const cornerPx = () => { const s = P.sign, h = signHeight(s, art), c = stage.project(s.x + s.w / 2, s.y - h / 2, frontZ(s)); return [c[0] + 14 * big(), c[1] + 12 * big()]; };
// 끌어서 옮기기, 모서리로 크기, 두 손가락 확대
const ptr = new Map(), grabZ = s => s.kind === 'blade' ? .4 : frontZ(s); let ges = null;
function gestures(el) {
  const xy = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const span = () => { const [a, b] = [...ptr.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; };
  el.addEventListener('pointerdown', e => {
    if (e.target.closest('.float')) return; // 위에 뜬 버튼의 누름은 가로채지 않는다
    document.activeElement?.blur(); if (stage.view !== 'photo' || !art) return; const p = xy(e); ptr.set(e.pointerId, p); el.setPointerCapture(e.pointerId);
    if (ptr.size === 2) { ges = { t: 'pinch', ...span(), z: stage.zoom, pan: [...stage.pan] }; return; }
    const s = P.sign, h = signHeight(s, art), w = stage.hitWall(...p, grabZ(s)), c = cornerPx();
    if (s.kind !== 'blade' && Math.hypot(c[0] - p[0], c[1] - p[1]) < 34) { snap(); ges = { t: 'size', min: !isBoard(s.kind) && build(s, art).ok ? Math.max(.15, smallest(s, art)[0]) : .15, w: s.w, h: s.h, x: s.x, y: s.y, p: w }; }
    else if (w && Math.abs(w[0] - s.x) < Math.max(s.w / 2, .3) + .15 && Math.abs(w[1] - s.y) < h / 2 + .2) { snap(); ges = { t: 'move', x: s.x, y: s.y, p: w }; }
    else ges = { t: 'pan', p, pan: [...stage.pan] };
  });
  el.addEventListener('pointermove', e => {
    if (!ptr.has(e.pointerId) || !ges) return; const p = xy(e); ptr.set(e.pointerId, p); const s = P.sign;
    if (ges.t === 'pinch' && ptr.size === 2) { const n = span(), z = clamp(ges.z * n.d / ges.d, 1, 6), k = z / ges.z, c = [stage.vw / 2, stage.vh / 2]; stage.zoom = z; stage.pan = [0, 1].map(i => (n.m[i] - c[i]) - (ges.m[i] - c[i] - ges.pan[i]) * k); limitPan(); stage.draw(); return; }
    if (ges.t === 'pan') { stage.pan = [ges.pan[0] + p[0] - ges.p[0], ges.pan[1] + p[1] - ges.p[1]]; limitPan(); stage.draw(); return; }
    const w = stage.hitWall(...p, grabZ(s)); if (!w || !ges.p) return;
    if (ges.t === 'move') { const W = P.cal.wall, cx = (W.x0 + W.x1) / 2; s.x = clamp(ges.x + w[0] - ges.p[0], W.x0 - 3, W.x1 + 3); if (s.kind !== 'blade' && Math.abs(s.x - cx) < .06) s.x = cx; s.y = clamp(ges.y + w[1] - ges.p[1], signHeight(s, art) / 2 - (P.cal.base || 0), 30); s.auto = false; stage.sign.position.set(s.x, s.y, 0); stage.draw(); }
    if (ges.t === 'size') { const k = clamp((w[0] - (ges.x - ges.w / 2)) / ges.w, .1, 8); s.w = clamp(ges.w * k, ges.min, 20); const r = s.w / ges.w; s.h = ges.h * r; s.x = ges.x - ges.w / 2 + s.w / 2; s.y = ges.y + ges.h / 2 - s.h / 2; s.auto = false; stage.sign.scale.set(r, r, 1); stage.sign.position.set(s.x, s.y, 0); stage.draw(); }
  });
  const end = e => { ptr.delete(e.pointerId); const t = ges?.t; if (!ptr.size) ges = null; else if (t === 'pinch') { const [p] = ptr.values(); ges = { t: 'pan', p: [...p], pan: [...stage.pan] }; } if (t === 'size' || t === 'move') refresh().then(renderTab); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('wheel', e => { if (stage.view !== 'photo') return; stage.zoom = clamp(stage.zoom * (e.deltaY < 0 ? 1.1 : .9), 1, 6); limitPan(); stage.draw(); }, { passive: true });
}
function limitPan(slack = 90) { const f = stage.photoFit(), a = Math.max(0, (stage.iw * f.s - stage.vw) / 2), b = Math.max(0, (stage.ih * f.s - stage.vh) / 2) + slack; stage.pan = [clamp(stage.pan[0], -a, a), clamp(stage.pan[1], -b, b)]; }
// ---------- 편집 패널 ----------
const PAL = ['#FFFFFF', '#F6F3EC', '#1C1E20', '#7A7F83', '#B3261E', '#D7261E', '#F26B1D', '#FFC83D', '#0B8F4D', '#1F4D3A', '#1467D8', '#1B2A4A', '#7A4B2A', '#FF3D7F', '#C8A15A', '#B87333', '#B9C0C5'];
const grp = (t, h) => `<div class="grp">${t ? `<div class="lab"><span>${t}</span></div>` : ''}${h}</div>`, note = t => `<p class="note under">${t}</p>`;
const swatches = (k, v) => `<div class="hs">${PAL.map(c => `<button class="sw" style="background:${c}" data-color="${k}" data-v="${c}" aria-pressed="${v?.toUpperCase() === c}" aria-label="${c}"></button>`).join('')}<label class="sw any" aria-label="${T('Other color')}"><input type="color" data-pick="${k}" value="${v || '#ffffff'}"></label></div>`;
const chips = (k, list, v) => `<div class="hs">${list.map(([id, t]) => `<button class="chip" data-set="${k}" data-v="${id}" aria-pressed="${id === String(v)}">${t}</button>`).join('')}</div>`;
const range = (k, t, v, a, b, st) => `<div class="grp"><div class="lab"><span>${t}</span><b data-out="${k}">${dim(+v)}</b></div><input type="range" data-range="${k}" min="${a}" max="${b}" step="${st}" value="${v}" aria-label="${t}"></div>`;
const cards = (attr, list) => `<div class="hs">${list.map(([id, img, t, on]) => `<button class="card" ${attr}="${id}" aria-pressed="${!!on}"><img src="thumbs/${img}.jpg" alt="" width="264" height="176" loading="lazy"><span>${t}</span></button>`).join('')}</div>`;
// 흔한 제작·설치 기준과 비교한 참고. 근거는 README
export function checks() {
  const s = P.sign, h = signHeight(s, art), W = wallW(), out = [], low = s.y - h / 2 + (P.cal.base || 0), pr = projection(s), ft = 2.44;
  if (s.kind !== 'blade' && s.w > W * .8 + .005) out.push(T('Wider than 80% of the storefront ({0}).', len(W * .8)));
  if (s.kind === 'blade' || s.kind === 'awning') { if (low < ft - .005) out.push(T('Hangs lower than {0} over the walkway.', len(ft))); if (s.kind === 'blade' && pr > .92) out.push(T('Sticks out more than {0} from the wall.', len(.914))); }
  else if (pr > .457) out.push(T('Sticks out {0}. Wall signs usually stay under {1}.', dim(pr), dim(.457)));
  return out;
}
const cantBox = bad => { if (!bad) return ''; const l = canKinds(); return `<p class="note warn" style="margin-bottom:14px">${bad}</p>` + (l.length && tab === 'size' ? grp(T('Types that work here'), cards('data-kind', l.map(k => [k, 'kind-' + k, T(KINDS[k].name)]))) : ''); };
const limitNote = (s, b) => (b.rule.stroke ? T('Smallest this type can be built: letters {0} tall, lines {1} thick.', dim(b.rule.height), dim(b.rule.stroke)) : T('Smallest this type can be built: letters {0} tall.', dim(b.rule.height))) + (b.solid ? ' ' + T('Thin parts of the picture have no room for LEDs, so they are cut solid.') : '');
const law = () => T('These are common examples, not your local law. Check your city sign code.');
function renderTab() {
  if (!P?.sign) return; $$('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab)); const s = P.sign, c = s.content, K = KINDS[s.kind], el = $('#tab'), same = el.dataset.t === tab, top = same ? el.scrollTop : 0, hs = same ? [...el.querySelectorAll('.hs')].map(e => e.scrollLeft) : []; el.dataset.t = tab; let h = '';
  if (tab === 'style') h = grp(T('Sign type'), cards('data-kind', Object.entries(KINDS).map(([k, v]) => [k, 'kind-' + k, T(v.name), k === s.kind])) + note(`${T(K.desc)} <button class="link" data-act="guide">${T('What do these mean?')}</button>`)) +
    (K.mounts.length > 1 ? grp(T('Mounting'), chips('mount', K.mounts.map(m => [m, T(MOUNTS[m].name)]), s.mount) + note(T(MOUNTS[s.mount].desc))) : '') + (K.board && s.kind !== 'awning' ? grp(T('Shape'), chips('shape', Object.entries(SHAPES).map(([k, v]) => [k, T(v)]), s.shape)) : '') + (s.kind === 'awning' ? grp(T('Fabric'), chips('stripes', [['false', T('Plain')], ['true', T('Striped')]], s.stripes)) : '') + (s.kind === 'neon' ? grp(T('Tube path'), chips('tube', [['center', T('Single line')], ['outline', T('Outline')]], s.tube)) : '') +
    grp(T('Start from a set'), cards('data-setn', SETS.map((t, i) => [i, 'set-' + i, T(t.name)])));
  if (tab === 'text') { const t = c.type === 'text' ? c : textBackup, show = t.main.trim() || 'Your Name'; h = `${c.type === 'file' ? `<p class="note" style="margin-bottom:10px">${T("You're using an uploaded file. Typing here switches back to text.")}</p>` : ''}<div class="grp two"><input class="field" data-text="main" value="${esc(t.main)}" placeholder="${T('Business name')}" maxlength="40" aria-label="${T('Business name')}"><input class="field" data-text="sub" value="${esc(t.sub || '')}" placeholder="${T('Small line (optional)')}" maxlength="50" aria-label="${T('Small line (optional)')}"></div>` + (c.type === 'text' && art?.fallback ? `<p class="note warn" style="margin-bottom:14px">${T('This font is missing some of your letters, so your device font is used.')}</p>` : '') +
    grp(T('Font'), `<div class="hs seg2">${[...new Set(FONTS.map(f => f.cat))].map(k => `<button data-cat="${k}" aria-pressed="${k === fontCat}">${T(k)}</button>`).join('')}</div><div class="fonts">${FONTS.filter(f => f.cat === fontCat).map(f => `<button data-c="font" data-v="${f.id}" aria-pressed="${t.font === f.id}"><b style="font-family:${[f.id, ...subFonts(f.id)].map(q => `'${q}'`)},system-ui">${esc(show)}</b><span>${f.name}</span></button>`).join('')}</div>`) +
    grp(T('Picture'), (t.symbol ? `<div class="hs" style="margin-bottom:8px">${[['side', T('Beside')], ['top', T('On top')]].map(([k, n]) => `<button class="chip" data-c="layout" data-v="${k}" aria-pressed="${(t.layout || 'side') === k}">${n}</button>`).join('')}</div>` : '') + `<div class="icons"><button data-c="symbol" data-v="" aria-pressed="${!t.symbol}">${T('None')}</button>${Object.entries(SYMBOLS).map(([k, d]) => `<button data-c="symbol" data-v="${k}" aria-pressed="${t.symbol === k}" aria-label="${k.replace('-', ' ')}"><svg viewBox="0 0 256 256"><path d="${d}"/></svg></button>`).join('')}</div>`); }
  if (tab === 'logo') h = (c.type === 'file' ? `<div class="up"><img src="${c.data}" alt=""><div><b>${esc(c.name)}</b><span class="note">${art?.photo ? T("Couldn't separate the background, so this is a full-picture sign.") : T('Made {0} pieces.', art?.polys.length ?? 0)}</span></div></div>` : '') + `<div class="grp"><button class="btn" style="width:100%" data-act="logo">${T(c.type === 'file' ? 'Upload another file' : 'Upload a logo')}</button>${note(T('{0}. Plain backgrounds are removed for you.', 'SVG, PNG, JPG, WEBP' + (native ? ', PDF, AI' : '')))}</div>` + (c.type === 'file' ? grp(T('Color'), chips('keepColor', [['true', T('Original colors')], ['false', T('One color')]], s.keepColor)) + (/svg/.test(c.mime) ? '' : grp(T('Background'), `<div class="hs"><button class="chip" data-cut="1" aria-pressed="${c.cut !== false}">${T('Remove')}</button><button class="chip" data-cut="0" aria-pressed="${c.cut === false}">${T('Keep')}</button></div>`)) : '');
  if (tab === 'light') h = grp(T('Lighting'), chips('light', K.lights.map(l => [l, T(LIGHTS[l].name)]), s.light) + note(T(LIGHTS[s.light].desc))) + (usesLed(s) ? grp(T('LED color'), `<div class="hs">${LEDS.map(([v, n]) => `<button class="led" data-color="lightColor" data-v="${v}" aria-pressed="${s.lightColor.toUpperCase() === v}"><i style="background:${v}"></i>${T(n)}</button>`).join('')}</div>`) : '') + (s.kind === 'neon' ? grp(T('Tube'), swatches('color', s.color)) : '');
  if (tab === 'size') { const W = wallW(), sh = signHeight(s, art), w = checks(), bad = cannot(), B = build(s, art), why = s.w === held ? T('Raised to the smallest size that can be built.') : !rec ? T('Standard starting size for this type.') : rec.found ? T('Fits the clear wall area of {0} x {1}, away from windows and doors.', len(rec.band.w), len(rec.band.h)) : T("Couldn't find a clear wall area, so it's sized to the storefront width.");
    h = cantBox(bad) + `<div class="grp rec"><button class="chip" data-act="rec" aria-pressed="${!!s.auto}">${T('Suggested size')}</button><span class="note">${bad ? '' : s.auto || s.w === held ? why : T('You changed the size.')}</span></div>` + (w.length ? `<p class="note warn" style="margin-bottom:14px">${w.join(' ')} ${law()}</p>` : '') +
      range('w', T('Width'), s.w, !K.board && !bad ? Math.min(s.w, Math.max(.2, smallest(s, art)[0])) : .2, Math.max(s.w, s.kind === 'blade' ? 1.5 : Math.max(2, W * 1.1)).toFixed(2), .01) + (K.board ? range('h', T('Height'), s.h, .15, Math.max(s.h, s.kind === 'blade' ? 3.5 : 2), .01) : '') + range('depth', T(s.kind === 'awning' ? 'Projection' : 'Depth'), s.depth, s.kind === 'awning' ? .3 : .005, s.kind === 'awning' ? 2 : .4, .001) + range('y', T('Bottom of sign above ground'), (s.y - sh / 2 + (P.cal.base || 0)).toFixed(2), 0, Math.max(6, P.cal.wall.y1 + (P.cal.base || 0), s.y + (P.cal.base || 0)).toFixed(2), .01) + (bad || art.photo ? '' : note(limitNote(s, B))) + note(T('Reads well from about {0} away.', len(Math.max(1, Math.round(textH() * 120)), 0))); }
  if (tab === 'color') { const bl = K.board ? (s.kind === 'awning' ? 'Fabric' : s.kind === 'panel' ? 'Panel' : 'Box face') : s.mount === 'raceway' ? 'Raceway' : s.mount === 'backer' ? 'Backer panel' : '', fin = s.kind === 'neon' || s.kind === 'awning' || K.open || s.kind === 'cabinet' ? [] : ['gloss', 'matte', 'metal', ...(['flat', 'panel', 'blade'].includes(s.kind) ? ['wood'] : [])];
    h = (c.type === 'file' && s.keepColor ? '' : grp(T(s.kind === 'neon' ? 'Tube' : K.open ? 'Inside' : K.board ? 'Letters' : 'Face'), swatches('color', s.color))) + (bl ? grp(T(bl), swatches('boardColor', s.boardColor)) : '') + (s.kind === 'neon' || s.kind === 'awning' ? '' : grp(T('Sides (returns)'), swatches('sideColor', s.sideColor))) + (K.trim ? grp(T('Trim cap'), swatches('trimColor', s.trimColor)) : '') + (fin.length ? grp(T('Finish'), chips('finish', fin.map(f => [f, T(FINISHES[f])]), s.finish)) : ''); }
  if (['style', 'text', 'logo'].includes(tab) && art) h = cantBox(cannot()) + h;
  el.innerHTML = h; el.scrollTop = top; el.querySelectorAll('.hs').forEach((e, i) => { e.scrollLeft = hs[i] || 0; }); if (!same) for (const e of el.querySelectorAll('.card[aria-pressed=true]')) e.parentNode.scrollLeft = e.offsetLeft - 60;
}
const textH = () => { const m = art.polys.filter(p => p.role === 'main' || p.role === 'logo'); if (!m.length) return signHeight(P.sign, art); let a = 1e9, b = -1e9; for (const p of m) for (const q of p.outer) { a = Math.min(a, q[1]); b = Math.max(b, q[1]); } return (b - a) * artWidth(P.sign, art); };
let textBackup = { type: 'text', main: 'Corner Coffee', sub: '', font: 'Righteous-Regular', symbol: null, layout: 'side' };

// 가로로 넘기는 줄은 세로 휠로도 넘긴다. 끝에 닿으면 원래대로 아래로 내려간다.
$('#tab').addEventListener('wheel', e => {
  const h = e.target.closest('.hs'); if (!h || e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
  const max = h.scrollWidth - h.clientWidth, d = e.deltaY * (e.deltaMode ? 32 : 1); if (max < 2 || (d < 0 ? h.scrollLeft < 1 : h.scrollLeft > max - 1)) return;
  e.preventDefault(); h.scrollLeft += d;
}, { passive: false });
$('#tab').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.setn) { const n = signFrom(SETS[d.setn]); change(() => { P.sign = n; fontCat = FONTS.find(f => f.id === n.content.font).cat; }, { resize: true }); }
  else if (d.kind) change(s => setKind(s, d.kind), { resize: true });
  else if (d.set) { if (d.set === 'light' && d.v !== 'none') setNight(true); change(s => { const v = d.v === 'true' ? true : d.v === 'false' ? false : d.v; s[d.set] = v; if (d.set === 'mount' && ['raceway', 'backer'].includes(v) && s.boardColor === s.color) s.boardColor = '#7A7F83'; if (d.set === 'shape' && v === 'pill' && s.kind === 'blade') s.h = s.w = Math.max(s.w, .3); }); }
  else if (d.color) { if (d.color === 'lightColor') setNight(true); change(s => setColor(s, d.color, d.v)); }
  else if (d.cat) { fontCat = d.cat; renderTab(); }
  else if (d.c) change(s => { if (s.content.type !== 'text') toText(s); s.content = { ...s.content, [d.c]: d.v || null }; textBackup = s.content; });
  else if (d.cut) change(s => { s.content = { ...s.content, cut: d.cut === '1' }; s.keepColor ||= d.cut === '0'; });
});
const setColor = (s, k, v) => { s[k] = v; if (k === 'color') { s.symbolColor = s.subColor = null; } };
const toText = s => { s.content = { ...textBackup }; s.keepColor = false; };
const warnText = () => { if (tab !== 'text' || !art) return; const el = $('#tab'), b = cantBox(cannot()), o = el.querySelector(':scope > .warn'); if (o) o.remove(); if (b) el.insertAdjacentHTML('afterbegin', b); }; // 쓰는 중인 칸은 건드리지 않고 경고만 바꾼다
let inT; $('#tab').addEventListener('input', e => {
  const d = e.target.dataset, s = P.sign;
  if (d.text) { clearTimeout(inT); const v = e.target.value; if (!inT) snap(); inT = setTimeout(() => { inT = 0; if (s.content.type !== 'text') toText(s); s.content = { ...s.content, [d.text]: v }; textBackup = s.content; refresh().then(warnText); $$('.fonts b').forEach(b => { b.textContent = s.content.main.trim() || 'Your Name'; }); }, 260); }
  if (d.pick) { setColor(s, d.pick, e.target.value.toUpperCase()); soon(); }
  if (d.range) { const v = +e.target.value; if (!e.target.dataset.on) { snap(); e.target.dataset.on = 1; } if (d.range === 'y') s.y = v - (P.cal.base || 0) + signHeight(s, art) / 2; else { const bottom = s.y - signHeight(s, art) / 2; s[d.range] = v; if (s.shape === 'pill' && s.kind === 'blade' && d.range !== 'depth') s.w = s.h = v; if (d.range === 'h') s.y = bottom + s.h / 2; } if (d.range !== 'depth') s.auto = false; $(`[data-out=${d.range}]`).textContent = dim(v); soon(); }
});
$('#tab').addEventListener('change', e => { if (e.target.dataset.range || e.target.dataset.pick) renderTab(); });

// ---------- 도감 ----------
function openGuide() {
  guideFrom = screen; const li = o => `<dl>${Object.values(o).map(v => `<dt>${T(v.name)}</dt><dd>${T(v.desc)}</dd>`).join('')}</dl>`, W = [['Return', 'The side wall of a letter. Common depths are 3 and 5 in (76 and 127 mm).'], ['Trim cap', 'The edging that holds the acrylic face to the metal sides.'], ['Stroke', 'How thick the lines of a letter are. Each sign type has a minimum, shown in the Size tab.'], ['Halo gap', 'Space behind a back-lit letter. About 1 1/2 in (38 mm) gives an even glow.'], ['Retainer', 'The frame that holds the face of a lightbox.'], ['Color temperature', 'How warm or cool white light looks. 3000K is warm, 6500K is cool.'], ['DXF', 'The cutting file a CNC router or laser reads.']].map(([name, desc]) => ({ name, desc }));
  $('#guidebody').innerHTML = `<h2>${T('Sign types')}</h2><div class="gkinds">${Object.entries(KINDS).map(([k, v]) => `<article><img src="thumbs/kind-${k}.jpg" alt="" width="264" height="176" loading="lazy"><h3>${T(v.name)}</h3><p>${T(v.desc)}</p>${guideFrom === 'edit' ? `<button class="chip" data-use="${k}">${T('Use this type')}</button>` : ''}</article>`).join('')}</div><h2>${T('Ways to light it')}</h2>${li(LIGHTS)}<h2>${T('Ways to mount it')}</h2>${li(MOUNTS)}<h2>${T('Parts and words')}</h2>${li(W)}`; show('guide'); $('#guidebody').scrollTop = 0;
}

// ---------- 파일 들이기 ----------
const pick = (accept, cam) => new Promise(r => { const i = Object.assign(document.createElement('input'), { type: 'file', accept }); if (cam) i.capture = 'environment'; i.onchange = () => r(i.files[0]); i.click(); });
const dataUrl = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
async function useLogo(blob, name, mime) {
  if (!/image\/(png|jpe?g|webp|svg|gif|bmp)/.test(mime)) return toast(T('Use an SVG, PNG, JPG or WEBP file.')); const data = await dataUrl(mime === blob.type ? blob : new Blob([blob], { type: mime }));
  await work(T('Building the sign'), async () => { const c = { type: 'file', name, mime, data, cut: true }, a = await buildArt(c); if (!a) throw new Say(T("Couldn't find a shape in this file.")); snap(); const s = P.sign; if (s.content.type === 'text') textBackup = s.content; s.content = c; s.keepColor = true; s.auto = true; if (a.photo && !isBoard(s.kind)) setKind(s, 'cabinet'); await refresh({ resize: true }); renderTab(); });
}
const guess = n => ({ svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp' })[n.split('.').pop().toLowerCase()] || '';
window.onNative = { // 안드로이드가 부른다
  photo: m => work(T('Finding the wall'), async () => openPhoto(await (await fetch(m.url)).blob(), m)),
  logo: async m => useLogo(await (await fetch(m.url)).blob(), m.name, m.mime), message: toast,
  back: () => { if (!$('#busy').hidden) return true; if ($('#send').open) { $('#send').close(); return true; } if (screen === 'maker') show('edit'); else if (screen === 'guide') show(guideFrom); else if (screen === 'edit') act.back(); else if (screen === 'fit') show('home'); else return false; return true; },
};
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode(...u8.subarray(i, i + 32768)); return btoa(s); }, bin = u => Uint8Array.from(atob(u.split(',')[1]), c => c.charCodeAt(0));
const claudeSave = window.claude?.use?.('downloads').catch(() => null); // claude.ai 미리보기 페이지에서만 쓰는 저장 방법
async function deliver(name, mime, data, title) { if (native) return native.share(name, mime, typeof data === 'string' ? data.split(',')[1] : b64(data), title); const blob = new Blob([typeof data === 'string' ? bin(data) : data], { type: mime }), dl = await claudeSave; if (dl) { try { await dl.save({ filename: name, data: blob }); } catch { toast(T("Couldn't save.")); } return; } const u = URL.createObjectURL(blob), a = Object.assign(document.createElement('a'), { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); toast(T('Saved {0}', name)); }

// ---------- 업체용 ----------
let pack = null;
const money = n => '$' + (n % 1 ? n.toFixed(2) : n);
async function openMaker() {
  if (!art) return toast(T('Add a name or a logo first.')); if (cannot()) { tab = 'size'; $('#tab').dataset.t = ''; renderTab(); return toast(T("This size can't be built. See the Size tab.")); }
  await work(T('Preparing drawings'), async () => { const F = await import('./fab.js'), fab = F.fabData(P.sign, art), [day, night2] = [false, true].map(shotAt), shot = night ? night2 : day, w = checks(), li = (n, d) => `<li>${n}<span>${T(d)}</span></li>`; pack = { F, fab, shot, day, night: night2 }; relight();
    $('#makerbody').innerHTML = `<img class="shot" src="${shot}" alt="${T('Composite photo')}"><div class="intro"><h2>${esc(nameOf(P.sign))}</h2>` + (P.cal.basis === 'known' ? '' : `<p class="note warn">${T(P.cal.basis === 'ground' ? 'Sizes come from the photo. The sign shop must measure on site before building.' : "The ground wasn't visible, so sizes are placeholders. Enter your storefront width before sending.")}</p>`) + (w.length ? `<p class="note warn">${w.join(' ')} ${law()}</p>` : '') +
      `</div><div class="detail"><h2>${T('Specs')}</h2><table class="spec">${F.specRows(P.sign, fab, P.cal, art).map(r => `<tr><td>${esc(r[0]).replace(' x ', ' × ')}</td><td>${esc(r[1]).replace(' x ', ' × ').replace('m2', 'm²')}</td></tr>`).join('')}</table><h2>${T("What's inside")}</h2><ul class="files">${li('drawing.pdf', 'Dimensions and specs, A3')}${fab.faces.length || fab.board || fab.tubes.length ? li('cut.dxf', 'CNC and laser, true size in mm') + li('cut.svg', 'For Illustrator') : ''}${li('model.glb', '3D model, true size')}${li('specs.csv', 'Table for quotes')}${li('preview.jpg', 'How it looks installed')}${P.sign.content.type === 'file' ? li(T('Original logo'), 'Your file as uploaded') : ''}</ul></div>`;
    $('#price').textContent = money(PRICE.makerPack); $('#buy').textContent = PRICE.makerPack ? T('Pay {0} and make the files', money(PRICE.makerPack)) : T('Make the files'); show('maker'); $('#makerbody').scrollTop = 0; });
}
// ---------- 받기 / 메일에 첨부 ----------
let drawUrl = ''; // 보내기 화면에 보이는 도면
let ready = null; // 방금 만든 파일 한 벌
const zipName = () => `${ready.name}-sign-files.zip`, MIME = { pdf: 'application/pdf', svg: 'image/svg+xml', csv: 'text/csv', jpg: 'image/jpeg' };
const mailText = (specs = true) => { // 견적 문의 편지: 업체가 메일만 읽어도 무엇을 만들지 알게 주요 사양을 적는다
  const n = 6 + pack.F.specRows(P.sign, pack.fab, P.cal, art).slice(6, 8).filter(r => [T('LED'), T('Mounting')].includes(r[0])).length, rows = pack.F.specRows(P.sign, pack.fab, P.cal, art).slice(0, n);
  return [`${T('Sign quote request: {0}', ready.name)}${lang === 'ko' ? '' : ','} ${today()}`, [T('Hello,'), T("I'd like a quote for this sign. About how much would it cost?"), specs && [[T('Sign'), ready.name], ...rows].map(r => `${r[0]}: ${r[1]}`).join('\n'), P.cal.basis === 'known' ? '' : T('Sizes come from a photo, so please measure on site before building.'), T('Thank you.')].filter(Boolean).join('\n\n')];
};
async function savePack() {
  if (native) native.save(zipName(), 'application/zip', b64(ready.zip)); else await deliver(zipName(), 'application/zip', ready.zip, T('Sign shop files'));
  $('#send').close();
}
async function mailPack() {
  const [subject, body] = mailText(), pdf = ready.files[0][1], look = [[`${ready.name}-drawing.jpg`, ready.jpg], [`${ready.name}-drawing.pdf`, pdf]]; // 도면은 zip 밖에도 따로 붙여 메일에서 바로 보이게
  if (native) { native.mail(JSON.stringify([...look, [zipName(), ready.zip]].map(([n, d]) => [n, b64(d)])), subject, body); $('#send').close(); return; }
  if (touch && navigator.canShare) { // 폰 브라우저: 공유 창에서 메일 앱을 고르면 첨부된 채로 열린다. zip 을 막는 브라우저면 보낼 수 있는 파일만
    const file = ([n, d]) => new File([d], n, { type: MIME[n.split('.').pop()] || 'application/zip' }), one = [...look, [zipName(), ready.zip]].map(file), some = [...look, ...ready.files.slice(1).filter(f => MIME[f[0].split('.').pop()]).map(f => [`${ready.name}-${f[0]}`, f[1]])].map(file);
    const files = [one, some].find(l => navigator.canShare({ files: l }));
    if (files) { try { await navigator.share({ files, title: subject, text: body }); $('#send').close(); if (files === some) toast(T('This browser only attaches the drawing, SVG, spec table and photo. Download the files to send DXF and 3D too.')); return; } catch (e) { if (e.name === 'AbortError') return; } }
  }
  if (gmail.available()) mailForm(...mailText(false)); else await newMail(subject, body); // 도면과 파일이 저절로 들어가는 건 이 화면뿐이다
}
function mailForm(subject, body) { // 구글 로그인으로 여기서 바로 보낸다
  gmail.load().catch(() => { }); URL.revokeObjectURL(drawUrl); drawUrl = URL.createObjectURL(new Blob([ready.jpg], { type: MIME.jpg }));
  $('#sendmail').innerHTML = `<form id="gform"><label>${T('To')}<input name="to" type="email" multiple required autocomplete="email" placeholder="shop@example.com"></label><label>${T('Subject')}<input name="subject" required value="${esc(subject)}"></label><div class="att"><span>${T('Attached files')}</span><ul>${[[`${ready.name}-drawing.pdf`, ready.files[0][1].length], [zipName(), ready.zip.length]].map(([n, b]) => `<li><svg viewBox="0 0 24 24"><path d="M20 11.5l-8.5 8.5a5 5 0 01-7-7L13 4.500a3.300 3.300 0 014.700 4.700L9.300 17.600a1.700 1.700 0 01-2.400-2.400l7.600-7.600"/></svg><b>${esc(n)}</b><small>${(b / 1048576).toFixed(1)} MB</small></li>`).join('')}</ul></div><label>${T('Message')}<span class="letter"><textarea name="text" rows="${body.split('\n').length}">${esc(body)}</textarea><img src="${drawUrl}" alt="${T('Sign drawing')}"></span></label><button class="btn primary" id="gsend">${gmail.signedIn() ? T('Send') : T('Sign in with Google and send')}</button></form><p class="alt"><button class="link" data-act="othermail">${T('Use another email')}</button><a class="link" href="privacy.html" target="_blank" rel="noopener">${T('Privacy')}</a></p>`;
  $('#send').classList.add('mailing'); $('#sendmail').hidden = false; $('#gform').onsubmit = sendGmail; $('#gform').to.focus();
}
async function sendGmail(e) {
  e.preventDefault(); const f = e.target, btn = $('#gsend'), to = f.to.value.split(',').map(v => v.trim()).filter(Boolean), label = btn.textContent; if (btn.disabled) return; btn.disabled = true;
  try {
    await gmail.signIn(); btn.textContent = T('Sending');
    await gmail.send({ to, subject: f.subject.value, text: f.text.value, image: [`${ready.name}-drawing.jpg`, ready.jpg], files: [[`${ready.name}-drawing.pdf`, MIME.pdf, ready.files[0][1]], [zipName(), 'application/zip', ready.zip]] });
    $('#sendmail').innerHTML = `<p class="done" role="status"><b>${T('Sent to {0}.', esc(to.join(', ')))}</b></p>`;
  } catch (err) {
    btn.disabled = false; btn.textContent = gmail.signedIn() ? T('Send') : label;
    toast(err.message === 'unknown' ? T("Couldn't confirm the email was sent. Check your Sent folder before trying again.") : err.message === 'load' ? T("Couldn't reach Google. Check your connection and try again.") : /^send/.test(err.message) ? T("Gmail didn't send it. Try again, or use another email.") : err.message === 'denied' ? T('Allow sending email in the Google window to send it from here.') : T('The Google window was closed.'));
  }
}
// 컴퓨터 웹의 기본: 글이 채워진 새 메일 창을 띄운다. 웹 페이지는 그 창에 파일을 넣을 수 없어서 도면은 복사해 두고(붙여넣으면 본문에 보인다) zip 은 받아 둔다
async function newMail(subject, body) {
  let copied = false; try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': ready.png })]); copied = true; } catch { await deliver(`${ready.name}-drawing.jpg`, 'image/jpeg', ready.jpg, T('Sign shop files')); } // 복사가 막힌 브라우저면 도면 그림도 파일로
  const s = encodeURIComponent(subject), b = encodeURIComponent(body + '\n\n'), key = /Mac/.test(navigator.platform) ? '⌘V' : 'Ctrl+V';
  const via = { gmail: ['Gmail', `https://mail.google.com/mail/?view=cm&fs=1&su=${s}&body=${b}`], outlook: ['Outlook', `https://outlook.live.com/mail/0/deeplink/compose?subject=${s}&body=${b}`], app: [T('Mail app'), `mailto:?subject=${s}&body=${b.replace(/%0A/g, '%0D%0A')}`] };
  const last = via[store.get('mailVia')] ? store.get('mailVia') : 'gmail', win = last === 'app' ? (location.href = via.app[1], true) : window.open(via[last][1], '_blank'); if (win?.opener) win.opener = null; // 지난번에 고른 메일로 바로 연다
  await deliver(zipName(), 'application/zip', ready.zip, T('Sign shop files'));
  URL.revokeObjectURL(drawUrl); drawUrl = URL.createObjectURL(new Blob([ready.jpg], { type: MIME.jpg }));
  $('#sendmail').innerHTML = `<p class="todo"><b>${T(win ? 'A new email is open. Two steps left:' : 'Open a new email below, then do two steps:')}</b></p><ol>${copied ? `<li>${T('Click below the text and press {0}. The drawing appears there.', `<kbd>${key}</kbd>`)}</li>` : ''}<li>${T('Drag {0} from your downloads into the email.', (copied ? [zipName()] : [`${ready.name}-drawing.jpg`, zipName()]).map(n => `<b>${esc(n)}</b>`).join(', '))}</li></ol><img class="draw" src="${drawUrl}" alt="${T('Sign drawing')}"><p class="note">${T(win ? 'Not open, or use another email?' : 'Open a new email')}</p><div class="via">${Object.entries(via).map(([k, [n, u]]) => `<a class="btn" data-via="${k}" href="${esc(u)}"${k === 'app' ? '' : ' target="_blank" rel="noopener"'}>${n}</a>`).join('')}</div>${gmail.available() ? `<p class="alt"><button class="link" data-act="googlemail">${T('Send from here with Google')}</button></p>` : ''}`;
  $('#sendmail').querySelectorAll('[data-via]').forEach(a => a.addEventListener('click', () => store.set('mailVia', a.dataset.via)));
  $('#send').classList.add('mailing'); $('#sendmail').hidden = false;
}
// 0달러면 바로 통과. 값을 매길 때 앱은 Play Billing, 웹은 결제 서비스를 여기에 붙인다. (Play 는 0원 상품을 못 만든다)
async function purchase(price) { if (price === 0) return true; toast(T("Payments aren't ready yet.")); return false; }
export async function buildPack() {
  const { F, fab, shot, day, night: dark } = pack, s = P.sign, name = nameOf(s), files = [['drawing.pdf', await F.toPDF({ sign: s, art, fab, cal: P.cal, name, day, night: dark, focus: [P.at[0] / P.cal.w, P.at[1] / P.cal.h0] })]];
  if (fab.faces.length || fab.board || fab.tubes.length) files.push(['cut.dxf', F.toDXF(fab)], ['cut.svg', F.toSVG(fab, s)]);
  files.push(['model.glb', await F.toGLB(s, art)], ['specs.csv', F.toCSV([[T('Item'), T('Value')], ...F.specRows(s, fab, P.cal, art)])], ['preview.jpg', bin(shot)]);
  if (s.content.type === 'file') files.push(['logo-' + s.content.name.replace(/[\\/:*?"<>|]/g, '_'), bin(s.content.data)]); return { name, files, zip: F.zip(files) };
}
const photoFrom = async cam => { const f = await pick('image/*', cam); if (f) work(T('Finding the wall'), () => webPhoto(f)); };
const act = {
  home: () => show('home'), camera: () => native ? native.takePhoto() : photoFrom(true), gallery: () => native ? native.pickPhoto() : photoFrom(false),
  sample: () => work(T('Finding the wall'), async () => openPhoto(await (await fetch('sample/shop.jpg')).blob())),
  auto: () => { P.knownW = null; autoFit(); drawFit(); }, tosign: () => { document.activeElement?.blur(); if (P.cal) work(T('Putting up the sign'), toEdit); },
  back: async () => { await saveNow(); show('fit'); layoutFit(); }, toedit: () => show('edit'), guide: openGuide, guideback: () => show(guideFrom),
  undo: () => { const j = undo.pop(); if (!j) return toast(T('Nothing to undo.')); P.sign = JSON.parse(j); refresh().then(renderTab); },
  rec: () => change(s => { s.auto = true; }, { resize: true }), logo: async () => { if (native) return native.pickLogo(); const f = await pick('.svg,.png,.jpg,.jpeg,.webp'); if (f) useLogo(f, f.name, f.type || guess(f.name)); },
  photo: () => art && deliver(`${nameOf(P.sign)}.jpg`, 'image/jpeg', stage.snapshot(2400), T('Sign photo')), maker: openMaker,
  buy: async () => { if (await purchase(PRICE.makerPack)) await work(T('Making drawings and the 3D model'), async () => { ready = await buildPack(); const page = pack.F.pageImage(ready.files[0][1].page), blob = (t, q) => new Promise(r => page.toBlob(r, t, q)); ready.png = await blob('image/png'); ready.jpg = new Uint8Array(await (await blob('image/jpeg', .9)).arrayBuffer()); $('#send').classList.remove('mailing'); $('#sendmail').hidden = true; $('#send').showModal(); }); },
  sendclose: () => $('#send').close(), save: savePack, mail: mailPack, othermail: () => newMail(...mailText()), googlemail: () => mailForm(...mailText(false)),
};
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.act) act[d.act](); if (d.tab) { tab = d.tab; if (tab === 'text') fontCat = FONTS.find(f => f.id === P.sign.content.font)?.cat || fontCat; renderTab(); }
  if (d.view) { press('[data-view]', x => x === b); await painted(); stage.setView(d.view); }
  if (d.night) { setNight(d.night === '1'); await painted(); refresh(); }
  if (d.use) { show('edit'); change(s => setKind(s, d.use), { resize: true }); }
  if (d.pref) { store.set(d.pref, d.v); native?.setLang?.(store.get('lang') || 'en'); location.reload(); }
  if (d.open) work(T('Opening'), async () => { const r = await tx('readonly', s => s.get(d.open)); P = { ...r, sign: migrate(r.sign) }; if (P.sign.content.font) P.sign.content = { ...P.sign.content, font: liveFont(P.sign.content.font) }; delete P.thumb; undo.length = 0; await loadImage(); solve(true); await toEdit(); });
  if (d.del) { if (b.dataset.sure) { await tx('readwrite', s => s.delete(d.del)); listProjects(); } else { b.dataset.sure = 1; b.textContent = T('Sure?'); setTimeout(() => { delete b.dataset.sure; b.textContent = T('Delete'); }, 2500); } }
});
if (!native) { // 컴퓨터에서 파일을 끌어다 놓기
  document.addEventListener('dragover', e => e.preventDefault());
  document.addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (!f) return; const m = f.type || guess(f.name); if (screen === 'edit') useLogo(f, f.name, m); else if (/^image\//.test(m) && (screen === 'home' || screen === 'fit')) work(T('Finding the wall'), () => webPhoto(f)); });
}
{ const st = document.createElement('style'); st.textContent = FONTS.map(f => `@font-face{font-display:swap;font-family:'${f.id}';src:url(fonts/${f.id}.ttf)}`).join(''); document.head.append(st); }
translate(); $$('.unit').forEach(e => { e.textContent = U.n; }); press('[data-pref=lang]', b => b.dataset.v === lang); press('[data-pref=unit]', b => (b.dataset.v === 'ft') === imperial);
if (!native && !touch) { $('[data-act=camera]').hidden = true; $('#home [data-act=gallery]').classList.add('primary'); }
native?.setLang?.(lang);
try { stage = new Stage($('#stage')); } catch (e) { $('#home .lead').insertAdjacentHTML('afterend', `<p class="note warn" role="alert">${T("This browser can't show 3D. Turn on hardware acceleration, or open this page in another browser.")}</p>`); $$('#home [data-act=camera],#home [data-act=gallery],#home [data-act=sample]').forEach(b => { b.disabled = true; }); throw e; }
stage.onDraw = drawDims; gestures($('#stagewrap')); new ResizeObserver(() => { if (screen === 'edit') { stage.resize(); } if (screen === 'fit' && P) layoutFit(); }).observe(document.body);
let lastW = 0; new ResizeObserver(() => { if (screen !== 'edit') return; stage.resize(); if (lastW && lastW !== stage.vw && P?.cal && art) frame(); lastW = stage.vw; }).observe($('#stagewrap')); // 폭이 바뀌면 간판이 다시 보이게
document.addEventListener('visibilitychange', () => { if (document.hidden && screen === 'edit') saveNow(); });
window.app = { openPhoto, get P() { return P; }, get art() { return art; }, get night() { return night; }, stage, openMaker, buildPack, useLogo, webPhoto, act, checks, setKind, change, refresh, SETS, signFrom };
listProjects(); native?.ready?.();
