// 윤곽선 → 3D 간판 (단위 m, 벽면이 z=0). 종류·조명·설치 방식의 이름과 규격은 README '간판 용어와 근거' 참고
import * as THREE from 'three';
import { toShape, scalePolys, centerlines, rimPolys } from './art.js';

const IN = .0254;
// board: 판이 있는 간판 / lights, mounts: 고를 수 있는 것(첫 번째가 기본)
export const KINDS = {
  channel: { name: 'Channel letters', desc: 'Hollow aluminum letters with a glowing acrylic face, edged by a trim cap. The storefront standard.', depth: 3 * IN, lights: ['face', 'both', 'none'], mounts: ['flush', 'raceway', 'backer'], trim: true },
  trimless: { name: 'Trimless letters', desc: 'Lit channel letters with no visible trim cap, so the glowing face runs edge to edge.', depth: 2.5 * IN, lights: ['face', 'both', 'side', 'none'], mounts: ['flush', 'raceway', 'backer'] },
  reverse: { name: 'Reverse channel', desc: 'Solid metal letters held off the wall. LEDs shine backward and draw a halo.', depth: 3 * IN, lights: ['halo', 'gooseneck', 'none'], mounts: ['standoff', 'backer'], finish: 'metal' },
  openface: { name: 'Open-face neon', desc: 'Channel letters with no face. The neon tube inside is the show.', depth: 4 * IN, lights: ['neon', 'none'], mounts: ['flush', 'raceway', 'backer'], open: true },
  marquee: { name: 'Marquee letters', desc: 'Open letters filled with rows of round bulbs, theater style.', depth: 4 * IN, lights: ['bulbs', 'none'], mounts: ['flush', 'raceway', 'backer'], open: true },
  flat: { name: 'Flat cut-out letters', desc: 'Solid letters cut from acrylic, metal or wood. No wiring inside, so light them from above.', depth: .75 * IN, lights: ['none', 'gooseneck', 'bar'], mounts: ['standoff', 'flush'] },
  neon: { name: 'LED neon', desc: 'Flexible LED neon tube on a clear acrylic backer.', depth: .03, lights: ['neon', 'none'], mounts: ['standoff'] },
  cabinet: { name: 'Lightbox cabinet', desc: 'One lit box with a printed translucent face. Also called a box sign.', depth: 6 * IN, lights: ['face', 'gooseneck', 'none'], mounts: ['flush'], board: true },
  pushthru: { name: 'Push-through cabinet', desc: 'Opaque metal box. Thick acrylic letters push through cutouts, so only the letters glow.', depth: 5 * IN, lights: ['face', 'none'], mounts: ['flush'], board: true, finish: 'metal' },
  panel: { name: 'Panel sign', desc: 'Flat board with raised letters, in wood, metal or painted finish.', depth: .05, lights: ['gooseneck', 'bar', 'none'], mounts: ['flush'], board: true },
  blade: { name: 'Blade sign', desc: 'Two-sided sign that sticks out from the wall, facing people walking by. Also called a projecting sign.', depth: 4 * IN, lights: ['face', 'none'], mounts: ['bracket', 'hang'], board: true },
  awning: { name: 'Awning sign', desc: 'Fabric canopy with your name on the slope, or on the front drop when striped.', depth: .9, lights: ['none', 'face', 'gooseneck'], mounts: ['flush'], board: true },
};
export const LIGHTS = {
  face: { name: 'Face-lit', desc: 'LEDs inside light up the front.' }, halo: { name: 'Halo-lit', desc: 'Light comes out the back and glows on the wall. Also called back-lit.' },
  both: { name: 'Face + halo', desc: 'The front and the wall behind both glow.' }, side: { name: 'Side-lit', desc: 'Clear sides glow around a solid face.' },
  neon: { name: 'Neon on', desc: 'The tube itself is the light.' }, bulbs: { name: 'Bulbs on', desc: 'Exposed round bulbs.' },
  gooseneck: { name: 'Gooseneck lamps', desc: 'Curved arm lamps above, shining down on the sign.' }, bar: { name: 'Light bar', desc: 'One slim LED bar washing the sign from above.' },
  none: { name: 'Non-lit', desc: 'No lighting.' },
};
export const MOUNTS = {
  flush: { name: 'Flush', desc: 'Fixed straight to the wall.' }, standoff: { name: 'Standoff', desc: 'Held off the wall on spacers.' },
  raceway: { name: 'Raceway', desc: 'Letters sit on one metal box that holds the wiring. Fewer holes in the wall.' }, backer: { name: 'Backer panel', desc: 'Letters sit on a full panel.' },
  bracket: { name: 'Side bracket', desc: 'Bolted to the wall from the side.' }, hang: { name: 'Hanging arm', desc: 'Hangs from an arm on the wall.' },
};
export const LEDS = [['#FFC27A', '2700K'], ['#FFD5A0', '3000K'], ['#FFE9CF', '4000K'], ['#F1F6FF', '6500K'], ['#FF3B30', 'Red'], ['#FF8A1F', 'Orange'], ['#38E070', 'Green'], ['#58DDFF', 'Ice blue'], ['#3D6BFF', 'Blue'], ['#FF3D9A', 'Pink'], ['#A45BFF', 'Purple']];
export const FINISHES = { gloss: 'Gloss', matte: 'Satin', metal: 'Brushed metal', wood: 'Wood' };
export const SHAPES = { rect: 'Square corners', round: 'Rounded', pill: 'Full round' };
export const isBoard = k => !!KINDS[k].board;
export const usesLed = s => !(s.light === 'none' || (s.kind === 'neon'));

// 예전 버전에서 저장한 간판을 새 구조로
export function migrate(s) {
  if (s.v === 2) return s; const o = { ...s, v: 2 };
  if (s.kind === 'project') o.kind = 'blade'; else if (s.kind === 'panel') o.kind = s.light === 'front' ? 'cabinet' : 'panel'; else if (s.kind === 'channel' && s.light === 'back') o.kind = 'reverse';
  o.light = { front: s.kind === 'neon' ? 'neon' : 'face', back: 'halo', both: 'both' }[s.light] || 'none'; if (!KINDS[o.kind].lights.includes(o.light)) o.light = 'none';
  o.shape = s.round ? 'pill' : 'rect'; o.mount = KINDS[o.kind].mounts[0]; o.trimColor = s.sideColor; o.tube = 'outline';
  if (o.content.symbol) o.content = { ...o.content, symbol: { cup: 'coffee', bowl: 'bowl-food', cross: 'plus', house: 'house', book: 'book-open' }[o.content.symbol] || o.content.symbol }; return o;
}

export const RACEWAY = s => ({ h: s.h > 27 * IN ? 12 * IN : 8 * IN, d: 2 * IN }), BACKER_D = 3.625 * IN, HALO = 1.5 * IN;
export const backerPad = s => Math.max(.08, s.h * .28);
export const valance = s => s.stripes ? Math.min(.38, s.h * .38) : Math.min(.2, s.h * .2);
export const slope = s => Math.hypot(s.h - valance(s), s.depth);
// 벽에서 글자 뒷면까지
export function baseZ(s) {
  if (isBoard(s.kind)) return 0; const back = s.kind === 'reverse' ? HALO : s.light === 'both' ? HALO : .003;
  return s.mount === 'raceway' ? RACEWAY(s).d : s.mount === 'backer' ? BACKER_D + (back > .01 ? back : 0) : s.kind === 'neon' ? .03 : s.mount === 'standoff' ? Math.max(back, 1 * IN) : back;
}
export const frontZ = s => s.kind === 'blade' ? .12 : s.kind === 'neon' ? .055 : baseZ(s) + s.depth;
export const projection = s => s.kind === 'blade' ? .12 + s.w : frontZ(s);

// 간판 안에서 글자·로고가 차지하는 폭
export function artWidth(s, art) {
  if (!isBoard(s.kind) || art.photo) return s.w;
  const h = s.kind === 'awning' ? (s.stripes ? valance(s) : slope(s)) : s.h, r = s.kind === 'awning' ? .2 : s.shape === 'pill' ? .2 : .13, pad = r * Math.min(s.w, h);
  let w = Math.min(s.w - 2 * pad, (h - 2 * pad) * art.aspect);
  if (s.kind === 'awning') w = Math.min(w, s.w * .7);
  if (s.shape === 'pill' && s.kind !== 'awning' && Math.abs(s.w - s.h) < .01) w = Math.min(w, s.w * .9 / Math.hypot(1, 1 / art.aspect)); // 원 안에 들어가게
  return w;
}
export const signHeight = (s, art) => isBoard(s.kind) ? s.h : s.w / art.aspect;
export const colorOf = (p, s) => s.keepColor && s.content.type === 'file' ? p.color : p.role === 'sub' ? (s.subColor || s.color) : p.role === 'symbol' ? (s.symbolColor || s.color) : s.color;

function roundRect(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2; r = Math.min(r, w / 2, h / 2);
  if (r < .001) return new THREE.Shape([[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(p => new THREE.Vector2(...p)));
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return s;
}
export const boardShape = s => s.kind === 'awning' ? roundRect(s.w, slope(s), 0) : roundRect(s.w, s.h, s.shape === 'pill' ? Math.min(s.w, s.h) / 2 : s.shape === 'round' ? Math.min(s.w, s.h) * .16 : .008);

function extrude(shape, depth, bevel) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(.001, depth - 2 * bevel), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 24 });
  return g.translate(0, 0, bevel); // 앞뒤 모따기까지 합쳐 정확히 depth
}
function flipped(g, tol) { // 앞뒤 뚜껑의 삼각형 가운데 뒤집힌 것이 있는지
  const p = g.attributes.position.array, { start, count } = g.groups[0], half = count / 2; let s0 = 0; const A = [];
  for (let i = start; i < start + count; i += 3) { const a = i * 3, v = (p[a + 3] - p[a]) * (p[a + 7] - p[a + 1]) - (p[a + 6] - p[a]) * (p[a + 4] - p[a + 1]); A.push(v); }
  for (const part of [A.slice(0, half / 3), A.slice(half / 3)]) { s0 = Math.sign(part.reduce((x, y) => x + y, 0)); if (part.some(v => v * s0 < -tol)) return true; } return false;
}
const cwArea = l => { let a = 0; for (let i = 0, j = l.length - 1; i < l.length; j = i++) a += l[j][0] * l[i][1] - l[i][0] * l[j][1]; return a; };
// 단면(prof: [바깥쪽 거리, z])을 선을 따라 밀어 만든 면. 트림캡·측판·네온관에 쓴다
function sweep(pts, closed, prof, smooth) {
  const P = pts.filter((p, i) => !i || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1e-5), n = P.length, m = prof.length; if (n < 2) return null; const pos = [], idx = [];
  const nrm = (a, b) => { const x = b[1] - a[1], y = a[0] - b[0], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  for (let i = 0; i < n; i++) {
    const a = i || closed ? nrm(P[(i + n - 1) % n], P[i]) : nrm(P[0], P[1]), b = i < n - 1 || closed ? nrm(P[i], P[(i + 1) % n]) : a, x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1, k = Math.min(2, 2 / l);
    for (const [o, z] of prof) pos.push(P[i][0] + x / l * o * k, P[i][1] + y / l * o * k, z);
  }
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + (j + 1) % m, c = (i + 1) % n * m + j, d = (i + 1) % n * m + (j + 1) % m; idx.push(a, c, b, b, c, d); }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); if (!smooth) g = g.toNonIndexed(); g.computeVertexNormals(); return g;
}
const loopsOf = p => [cwArea(p.outer) > 0 ? p.outer : [...p.outer].reverse(), ...p.holes.map(h => cwArea(h) < 0 ? h : [...h].reverse())]; // 바깥 법선이 늘 재료 바깥을 향하게
const circle = (r, z, n = 8) => Array.from({ length: n }, (_, i) => [Math.cos(i / n * 2 * Math.PI) * r, z + Math.sin(i / n * 2 * Math.PI) * r]);

const cache = {};
function grain(kind) { // 결 무늬: 나무, 헤어라인
  if (cache[kind]) return cache[kind].clone(); const W = 1024, H = 512, cv = Object.assign(document.createElement('canvas'), { width: W, height: H }), c = cv.getContext('2d'); let seed = 7; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  if (kind === 'metal') for (let i = 0; i < 2600; i++) { const y = R() * H, x = R() * W, l = 100 + R() * 500; c.fillStyle = `rgba(0,0,0,${R() * .1})`; c.fillRect(x, y, l, 1); c.fillRect(x - W, y, l, 1); }
  else for (let b = 0; b < 4; b++) { // 판자 네 장
    const y0 = b * H / 4; c.fillStyle = `rgba(40,20,5,${R() * .22})`; c.fillRect(0, y0, W, H / 4); c.lineWidth = 1.4;
    for (let i = 0; i < 34; i++) { const y = y0 + R() * H / 4, a = R() * 4, p = R() * 6; c.strokeStyle = `rgba(30,14,2,${.08 + R() * .2})`; c.beginPath(); for (let x = 0; x <= W; x += 16) c.lineTo(x, Math.min(y0 + H / 4 - 1, y + Math.sin(x / W * 2 * Math.PI + p) * a)); c.stroke(); }
    c.fillStyle = 'rgba(20,8,0,.55)'; c.fillRect(0, y0, W, 2);
  }
  const t = cache[kind] = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(kind === 'metal' ? 1.4 : .8, kind === 'metal' ? 2.8 : 1.6); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t.clone();
}
const lampCount = s => Math.max(s.light === 'bar' ? 2 : 1, Math.min(5, Math.round(s.w / .9)));

export function buildSign(s, art, night, { forExport = false, wall = null } = {}) {
  const g = new THREE.Group(); g.name = 'sign'; const K = KINDS[s.kind], lit = night && s.light !== 'none', on = l => lit && l.includes(s.light);
  const aw = artWidth(s, art), polys = scalePolys(art.polys, aw), led = s.lightColor, z0 = baseZ(s), H = signHeight(s, art);
  let tex = null; if (art.tex && (s.keepColor || art.photo)) { tex = new THREE.CanvasTexture(art.tex.canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; }
  const FIN = { gloss: [.22, 0], matte: [.75, 0], metal: [.34, .85], wood: [.8, 0] };
  const add = (geo, mat, z = 0, name = '', to = g) => { if (!geo) return null; const m = new THREE.Mesh(geo, mat); m.position.z = z; m.name = name; m.castShadow = m.receiveShadow = true; to.add(m); return m; };
  const std = (name, color, fin = 'gloss', o = {}) => { const f = FIN[fin] || FIN.gloss, m = new THREE.MeshStandardMaterial({ name, color, roughness: f[0], metalness: f[1], side: THREE.DoubleSide, ...o }); if (fin === 'metal' || fin === 'wood') m.map = grain(fin); return m; };
  const side = new THREE.MeshStandardMaterial({ name: 'return', color: s.sideColor, roughness: .45, metalness: s.finish === 'metal' ? .7 : .2, side: THREE.DoubleSide });
  if (on(['side'])) { side.color.set('#ffffff'); side.emissive.set(led); side.emissiveIntensity = 1.1; side.metalness = 0; }
  if (on(['halo', 'both'])) { side.emissive.set(led); side.emissiveIntensity = .13; } // 벽에서 되비친 빛
  const glowColor = c => new THREE.Color(c).multiply(new THREE.Color(led)); // 색 아크릴을 통과한 빛
  const faces = new Map(), fin = K.board ? 'gloss' : s.finish;
  const face = (c, glow, k = .95) => {
    const id = c + glow; if (faces.has(id)) return faces.get(id); const m = std('face ' + c, tex ? '#ffffff' : c, tex ? 'gloss' : fin, { side: THREE.FrontSide }); if (tex) m.map = tex;
    if (glow) { m.emissive.copy(glowColor(tex ? '#ffffff' : c)); m.emissiveMap = tex; m.emissiveIntensity = k; m.metalness = 0; } faces.set(id, m); return m;
  };
  const uvFix = geo => { if (!tex) return; const p = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, art.tex.u(p.getX(i) / aw), art.tex.v(p.getY(i) / aw)); };
  const letters = (depth, glow, to, z, mat2 = side) => { const L = new THREE.Group(); L.name = 'letters'; L.position.z = z; const thin = K.trim ? 0 : Math.min(.004, depth * .2, aw * .004, thinW() * .12); // 트림캡이 덮는 앞면은 모서리를 깎지 않는다
    let b = thin, geos; for (;;) { geos = polys.map(p => extrude(toShape(p), depth, b)); if (!b || !geos.some(q => flipped(q, b * b * .005))) break; geos.forEach(q => q.dispose()); b = b > .0004 ? b * .5 : 0; } // 좁은 틈에서 모따기가 뒤집혀 앞면이 찢어지면 글자 전체를 더 얕게 깎는다
    for (const [i, p] of polys.entries()) { const geo = geos[i]; uvFix(geo); add(geo, [face(colorOf(p, s), glow), mat2], 0, '', L); } to.add(L); return L; };
  const lines = () => (centerlines(art) || []).map(l => ({ ...l, pts: l.pts.map(p => [p[0] * aw, p[1] * aw]) }));
  const strokeW = () => (centerlines(art), art.stroke || .02) * aw;
  const thinW = () => (centerlines(art), art.thin || .02) * aw;
  const tubes = (to, z, colorFor, r) => {
    const src = s.kind === 'neon' && s.tube === 'outline' ? polys.flatMap(p => [p.outer, ...p.holes].map(pts => ({ pts, closed: true, poly: p }))) : lines(), M = new Map();
    for (const l of src) {
      const c = colorFor(l.poly); let m = M.get(c); if (!m) { m = new THREE.MeshStandardMaterial({ name: 'tube ' + c, color: c, roughness: .3, side: THREE.DoubleSide }); if (lit) { m.color.lerp(new THREE.Color('#fff'), .6); m.emissive.set(c); m.emissiveIntensity = 1.6; } else m.color.lerp(new THREE.Color('#fff'), .45); M.set(c, m); }
      add(sweep(l.pts, l.closed, circle(r, z), true), m, 0, 'tube', to); if (!l.closed) for (const e of [l.pts[0], l.pts.at(-1)]) { const b = add(new THREE.SphereGeometry(r, 8, 6), m, z, 'tube', to); b.position.x = e[0]; b.position.y = e[1]; }
    }
  };
  const boardMat = glow => { const m = std('board', s.boardColor, s.finish, { side: THREE.FrontSide }); if (glow) { m.emissive.copy(glowColor(s.boardColor)); m.emissiveIntensity = .7; m.metalness = 0; m.map = null; } return m; };
  const flatGlow = (paintFn, w, h, z, to, base, gain) => { const m = glowPlane(paintFn, w, h, { base, gain }); m.position.z = z; to.add(m); };

  // ---- 벽에 붙는 뼈대: 레이스웨이, 뒤판, 간격대 ----
  if (!K.board) {
    if (s.mount === 'raceway') { const r = RACEWAY({ h: H }); add(new THREE.BoxGeometry(s.w * .96, Math.min(r.h, H * .7), r.d), std('raceway', s.boardColor, 'matte'), r.d / 2, 'raceway'); }
    if (s.mount === 'backer') { const p = backerPad({ h: H }); add(extrude(roundRect(s.w + 2 * p, H + 2 * p, .01), BACKER_D, .003), std('backer', s.boardColor, 'matte'), 0, 'backer'); }
    if (s.mount === 'standoff' || s.kind === 'reverse') { const pin = new THREE.MeshStandardMaterial({ name: 'spacer', color: '#8d9296', metalness: .8, roughness: .4 }), zb = s.mount === 'backer' ? BACKER_D : 0, len = z0 - zb; if (s.kind !== 'neon' && len > .005) for (const p of polys) { const xs = p.outer.map(q => q[0]), a = Math.min(...xs), b = Math.max(...xs); if (b - a < .04) continue; for (const l of lines().filter(l => l.poly === p || !l.poly).slice(0, 2)) { const q = l.pts[l.pts.length >> 1]; const c = add(new THREE.CylinderGeometry(.005, .005, len, 8).rotateX(Math.PI / 2), pin, zb + len / 2, 'spacer'); c.position.x = q[0]; c.position.y = q[1]; } } }
  }
  // ---- 종류별 ----
  if (s.kind === 'neon') {
    const pad = Math.min(.1, H * .22), W2 = s.w + pad * 2, H2 = H + pad * 2, r = Math.max(.004, Math.min(.011, H * .022)); add(extrude(roundRect(W2, H2, .02), .008, 0), new THREE.MeshStandardMaterial({ name: 'acrylic', color: '#ffffff', transparent: true, opacity: .16, roughness: .1 }), .03, 'backer');
    const cap = new THREE.MeshStandardMaterial({ name: 'standoff', color: '#c9ced1', metalness: .9, roughness: .25 }); for (const a of [-1, 1]) for (const b of [-1, 1]) { const c = add(new THREE.CylinderGeometry(.009, .009, .044, 14).rotateX(Math.PI / 2), cap, .022, 'standoff'); c.position.x = a * (W2 / 2 - .03); c.position.y = b * (H2 / 2 - .03); }
    tubes(g, .038 + r, p => p ? colorOf(p, s) : s.color, r);
  } else if (K.open) {
    const wt = Math.min(.003, thinW() * .2), back = std('back', s.color, 'matte'), wallM = std('return', s.sideColor, 'matte');
    if (lit) { back.emissive.copy(glowColor(s.color)); back.emissiveIntensity = .4; }
    for (const p of polys) { add(extrude(toShape(p), .003, 0), back, z0, 'back'); for (const l of loopsOf(p)) add(sweep(l, true, [[-wt, 0], [0, 0], [0, s.depth], [-wt, s.depth]]), wallM, z0, 'return'); }
    if (s.kind === 'openface') { const r = Math.max(.004, Math.min(.01, strokeW() * .13)), z = z0 + s.depth * .45; if (!art.photo) tubes(g, z, () => led, r); }
    else if (!art.photo) {
      const pts = bulbSpots(s, art, aw), r = pts.r, bm = new THREE.MeshStandardMaterial({ name: 'bulb', color: '#fff4e0', roughness: .15 }); if (lit) { bm.emissive.set(led); bm.emissiveIntensity = 1.7; }
      const geo = new THREE.SphereGeometry(r, 12, 9), z = z0 + s.depth * .55;
      if (forExport) for (const q of pts) { const m = add(geo, bm, z, 'bulb'); m.position.x = q[0]; m.position.y = q[1]; }
      else { const I = new THREE.InstancedMesh(geo, bm, pts.length), M = new THREE.Matrix4(); pts.forEach((q, i) => I.setMatrixAt(i, M.makeTranslation(q[0], q[1], z))); I.name = 'bulbs'; I.frustumCulled = false; g.add(I); }
    }
  } else if (!K.board) {
    letters(s.depth, on(['face', 'both']), g, z0);
    if (K.trim && aw > .2) {
      const tm = std('trim cap', s.trimColor || s.sideColor, 'gloss'), lip = Math.min(.0065, strokeW() * .16, thinW() * .3); // 가장 가는 획에도 앞면이 남게
      const rims = art.rims?.k === lip / aw ? art.rims.v : (art.rims = { k: lip / aw, v: art.polys.map(p => rimPolys(p, lip / aw)) }).v;
      polys.forEach((p, i) => { for (const q of scalePolys(rims[i], aw)) add(extrude(toShape(q), .0055, 0), tm, z0 + s.depth - .004, 'trim cap'); for (const l of loopsOf(p)) add(sweep(l, true, [[0, s.depth + .0015], [.0015, s.depth + .0015], [.0015, s.depth - .025], [0, s.depth - .025]]), tm, z0, 'trim cap'); });
    }
  } else if (s.kind === 'cabinet' || s.kind === 'pushthru' || s.kind === 'panel') {
    const through = s.kind === 'pushthru', b = add(extrude(boardShape(s), s.depth, .003), [boardMat(on(['face']) && !through), side], 0, 'board'); void b;
    if (art.photo) add(photoFace(), face('#ffffff', on(['face'])), s.depth + .002, 'face');
    else letters(through ? .5 * IN : s.kind === 'cabinet' ? .002 : .02, on(['face']), g, s.depth);
    if (s.kind === 'cabinet') { const l = boardShape(s).getPoints(24).map(p => [p.x, p.y]); add(sweep(cwArea(l) > 0 ? l : l.reverse(), true, [[-.014, s.depth - .002], [-.014, s.depth + .006], [.002, s.depth + .006], [.002, s.depth - .03]]), side, 0, 'retainer'); }
    if (through && lit && !forExport && !art.photo) flatGlow((c, k) => { c.filter = `blur(${Math.max(1, aw / art.aspect * .07 * k)}px)`; strokePolys(c, polys, p => '#' + glowColor(colorOf(p, s)).getHexString(), aw / art.aspect * .14); }, s.w * .98, s.h * .96, s.depth + .0015, g, s.boardColor, 2.6);
  } else if (s.kind === 'blade') {
    const b = new THREE.Group(), q = new THREE.Group(); add(extrude(boardShape(s), s.depth, .003), [boardMat(on(['face'])), side], 0, 'board', b);
    const F = new THREE.Group(); if (art.photo) add(photoFace(), face('#ffffff', on(['face'])), s.depth + .002, 'face', F); else letters(.008, on(['face']), F, s.depth); const R = F.clone(); R.rotation.y = Math.PI; R.position.z = s.depth; b.add(F, R);
    b.position.z = -s.depth / 2; q.add(b); q.rotation.y = Math.PI / 2; q.position.z = .12 + s.w / 2; g.add(q); const iron = new THREE.MeshStandardMaterial({ name: 'bracket', color: '#24282b', metalness: .6, roughness: .5 });
    if (s.mount === 'hang') { const y = s.h / 2 + .1; const arm = add(new THREE.BoxGeometry(.025, .025, s.w + .16), iron, (s.w + .16) / 2, 'arm'); arm.position.y = y; const pl = add(new THREE.BoxGeometry(.06, .26, .012), iron, .006, 'plate'); pl.position.y = y - .05; const st = add(new THREE.CylinderGeometry(.006, .006, .2, 8).rotateX(Math.PI / 4), iron, .075, 'stay'); st.position.y = y - .075; for (const k of [.2, .8]) { const c = add(new THREE.CylinderGeometry(.004, .004, .1 + (s.shape === 'pill' ? s.h * .1 : 0), 8), iron, .12 + s.w * k, 'chain'); c.position.y = y - .05 - (s.shape === 'pill' ? s.h * .05 : 0); } }
    else for (const k of [-1, 1]) { const e = s.shape === 'pill' ? .16 : .3, bar = add(new THREE.BoxGeometry(.03, .03, .14 + (s.shape === 'pill' ? s.w * .03 : 0)), iron, .07, 'bracket'); bar.position.y = k * s.h * e; const pl = add(new THREE.BoxGeometry(.09, .09, .01), iron, .005, 'plate'); pl.position.y = k * s.h * e; }
  } else { // awning
    const v = valance(s), h = s.h, d = s.depth, n = s.stripes ? Math.max(5, Math.round(s.w / .22) | 1) : 1, sw = s.w / n, prof = new THREE.Shape([[0, h / 2], [0, h / 2 - .03], [d - .02, -h / 2 + v - .03], [d - .02, -h / 2], [d, -h / 2], [d, -h / 2 + v]].map(p => new THREE.Vector2(...p)));
    const mk = c => { const m = std('fabric', c, 'matte'); if (on(['face'])) { m.emissive.copy(glowColor(c)); m.emissiveIntensity = .6; } return m; }, A = mk(s.boardColor), B = n > 1 ? mk('#F6F3EC') : A;
    for (let i = 0; i < n; i++) { const e = new THREE.ExtrudeGeometry(prof, { depth: sw, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(-s.w / 2 + (i + 1) * sw, 0, 0); add(e, i % 2 ? B : A, 0, 'fabric'); }
    for (const k of [-1, 1]) { const tri = new THREE.ShapeGeometry(new THREE.Shape([[0, h / 2 - .01], [0, -h / 2 + v], [d - .01, -h / 2 + v]].map(p => new THREE.Vector2(...p)))).rotateY(-Math.PI / 2).translate(k * (s.w / 2 - .004), 0, 0); add(tri, A, 0, 'side'); }
    const L = new THREE.Group(); if (!art.photo) letters(.003, on(['face']), L, 0); else add(new THREE.PlaneGeometry(1, 1).scale(Math.min(s.w * .7, slope(s) * .8 * art.aspect), Math.min(s.w * .7 / art.aspect, slope(s) * .8), 1), face('#ffffff', on(['face'])), .002, 'face', L);
    if (s.stripes) L.position.set(0, -h / 2 + v / 2, d + .001); else { L.position.set(0, (h / 2 + (-h / 2 + v)) / 2, d / 2); L.rotation.x = -Math.atan2(d, h - v); L.translateZ(.002); } g.add(L);
  }
  function photoFace() { const geo = new THREE.ShapeGeometry(boardShape(s), 24), p = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / s.w + .5, p.getY(i) / s.h + .5); return geo; }

  // ---- 바깥 조명 ----
  const top = H / 2, fz = s.kind === 'awning' ? 0 : frontZ(s);
  if (s.light === 'gooseneck' || s.light === 'bar') {
    const n = lampCount(s), iron = new THREE.MeshStandardMaterial({ name: 'lamp', color: '#1d2023', metalness: .4, roughness: .5, side: THREE.DoubleSide }), bulb = new THREE.MeshStandardMaterial({ name: 'lamp glass', color: '#fff' }); if (lit) { bulb.emissive.set(led); bulb.emissiveIntensity = 2; }
    const out = fz + (s.kind === 'awning' ? s.depth * .75 : .3), y = top + (s.kind === 'awning' ? .38 : .22), xs = Array.from({ length: n }, (_, i) => (i + .5) / n * s.w - s.w / 2);
    if (s.light === 'gooseneck') for (const x of xs) {
      const c = new THREE.CatmullRomCurve3([[0, y - .02, 0], [0, y + .1, .06], [0, y + .17, out * .5], [0, y + .13, out * .92], [0, y + .04, out]].map(p => new THREE.Vector3(...p))); add(new THREE.TubeGeometry(c, 24, .009, 8), iron, 0, 'lamp arm').position.x = x;
      const cap = add(new THREE.CylinderGeometry(.045, .045, .012, 16).rotateX(Math.PI / 2), iron, .006, 'plate'); cap.position.set(x, y - .02, .006);
      const sh = add(new THREE.CylinderGeometry(.025, .1, .1, 24, 1, true), iron, out, 'shade'); sh.position.set(x, y, out); sh.rotation.x = .5; const bl = add(new THREE.SphereGeometry(.035, 12, 8), bulb, out, 'bulb'); bl.position.set(x, y - .025, out - .014); bl.castShadow = false;
    } else { const b = add(new THREE.BoxGeometry(s.w * .94, .035, .05), iron, out, 'light bar'); b.position.y = y - .06; const e = add(new THREE.BoxGeometry(s.w * .92, .004, .03), bulb, out - .006, 'lens'); e.position.y = y - .079; for (const k of [-1, 1]) { const a = add(new THREE.BoxGeometry(.018, .018, out), iron, out / 2, 'arm'); a.position.set(k * s.w * .4, y - .06, out / 2); } }
    if (lit && !forExport) {
      for (const x of xs) { const l = new THREE.SpotLight(led, s.kind === 'awning' ? 9 : 5, 6, 1.05, .8, 1.6); l.position.set(x, y - .03, out + .06); l.target.position.set(x, -H * .1, fz * .6); g.add(l, l.target); }
      const W = s.w + 1.6, HH = H + 1.8; g.add(Object.assign(glowPlane(c => { for (const x of xs) { const r = Math.max(.55, H * .75), gr = c.createRadialGradient(x, top - r * .2, 0, x, top - r * .2, r * 1.25); gr.addColorStop(0, led); gr.addColorStop(.45, led + '80'); gr.addColorStop(1, led + '00'); c.globalAlpha = .55; c.fillStyle = gr; c.fillRect(-W / 2, -HH / 2, W, HH); } }, W, HH, { wall, gain: 1.1 }), { name: 'glow' }));
    }
  }
  if (lit && !forExport) glow();
  g.position.set(s.x, s.y, 0); return g;

  // 불빛 번짐: 간판 모양을 흐리게 그려, 그 밝기만큼 벽 사진을 밝힌다
  function glow() {
    if (['blade', 'awning', 'pushthru'].includes(s.kind) || ['gooseneck', 'bar'].includes(s.light)) return;
    const board = s.kind === 'cabinet', m = Math.max(.35, H * .9), W = s.w + 2 * m, HH = H + 2 * m, tube = s.kind === 'neon', halo = s.light === 'halo' || s.light === 'both', col = p => tube ? (p ? colorOf(p, s) : s.color) : halo || K.open || s.light === 'side' ? led : '#' + glowColor(colorOf(p, s)).getHexString();
    const draw = (blur, a, wide) => (c, k) => { c.filter = `blur(${Math.max(1, blur * k)}px)`; c.globalAlpha = a; if (board) { c.fillStyle = '#' + glowColor(s.boardColor).getHexString(); c.fillRect(-s.w / 2, -H / 2, s.w, H); } else if (tube && s.tube !== 'outline') for (const l of lines()) { c.beginPath(); l.pts.forEach((q, i) => i ? c.lineTo(...q) : c.moveTo(...q)); if (l.closed) c.closePath(); c.strokeStyle = col(l.poly); c.lineWidth = wide; c.stroke(); } else strokePolys(c, polys, col, wide, tube); };
    const onB = s.mount === 'backer', W1 = onB ? s.w + 2 * backerPad({ h: H }) : W, H1 = onB ? H + 2 * backerPad({ h: H }) : HH, opt = onB ? { base: s.boardColor } : { wall }, z = onB ? BACKER_D + .001 : .004;
    const p = (fn, gain, dz, w = W1, h = H1, o = opt) => { const q = glowPlane(fn, w, h, { ...o, gain }); q.position.z = z + dz; q.name = 'glow'; g.add(q); };
    p(draw(H * .2, 1, H * .12), halo ? 2.6 : tube ? 1.5 : s.light === 'side' ? 1.6 : K.open ? .8 : .7, 0); if (halo || s.light === 'side') p(draw(H * .055, 1, H * .07), halo ? 2.2 : 1.2, .001);
    if (s.light !== 'halo' && s.light !== 'side') { const f = bloom(draw(H * .07, tube || K.open ? .42 : .15, H * .03), W, HH); f.position.z = frontZ(s) + .06; f.name = 'glow'; g.add(f); }
  }
}
// 전구 자리: 획 가운데를 따라 고른 간격
export function bulbSpots(s, art, aw = artWidth(s, art)) {
  const cl = centerlines(art) || [], sw = (art.stroke || .02) * aw, gap = Math.max(.045, Math.min(.2, sw * .8)), o = []; o.r = Math.min(gap * .3, sw * .3, .045); o.gap = gap;
  for (const l of cl) { const P = l.closed ? [...l.pts, l.pts[0]] : l.pts, len = P.reduce((t, p, i) => i ? t + Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) * aw : 0, 0), n = Math.max(1, Math.round(len / gap)); let k = 0, at = 0; for (let i = 1; i < P.length; i++) { const d = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]) * aw; while (k <= n && k / n * len <= at + d + 1e-9) { const t = d ? (k / n * len - at) / d : 0, q = [(P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t) * aw, (P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t) * aw]; if (!o.some(e => Math.hypot(e[0] - q[0], e[1] - q[1]) < gap * .72)) o.push(q); k++; } at += d; } }
  return o;
}
const shapePath = (c, pts) => { pts.forEach((p, i) => i ? c.lineTo(p.x ?? p[0], p.y ?? p[1]) : c.moveTo(p.x ?? p[0], p.y ?? p[1])); c.closePath(); };
function strokePolys(c, polys, col, wide, lineOnly) { for (const p of polys) { c.beginPath(); for (const l of [p.outer, ...p.holes]) shapePath(c, l); c.fillStyle = c.strokeStyle = col(p); c.lineWidth = wide; if (!lineOnly) c.fill('evenodd'); c.stroke(); } }
function lightTex(fn, W, H) { const k = Math.min(1024 / W, 640 / H), cv = Object.assign(document.createElement('canvas'), { width: Math.max(2, W * k | 0), height: Math.max(2, H * k | 0) }), c = cv.getContext('2d'); c.translate(cv.width / 2, cv.height / 2); c.scale(k, -k); c.lineJoin = c.lineCap = 'round'; fn(c, k); return new THREE.CanvasTexture(cv); }
function bloom(fn, W, H) { const t = lightTex(fn, W, H); t.colorSpace = THREE.SRGBColorSpace; return new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: t, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); }
const FLAT = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); FLAT.needsUpdate = true;
function glowPlane(fn, W, H, { wall = null, base = '#8a8f93', gain = 1 }) { // 원래 벽 색 × 빛
  const u = { g: { value: lightTex(fn, W, H) }, gain: { value: gain }, base: { value: new THREE.Color(base).convertLinearToSRGB() }, photo: { value: wall ? 1 : 0 }, map: { value: FLAT }, r1: { value: new THREE.Vector3() }, r2: { value: new THREE.Vector3() }, r3: { value: new THREE.Vector3() }, c: { value: new THREE.Vector3() }, f: { value: 1 }, pp: { value: new THREE.Vector2() }, size: { value: new THREE.Vector2(1, 1) } }; if (wall) for (const k of ['map', 'r1', 'r2', 'r3', 'c', 'f', 'pp', 'size']) u[k] = wall[k];
  const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: 'varying vec3 P;varying vec2 U;void main(){U=uv;P=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform sampler2D g,map;uniform vec3 base,r1,r2,r3,c;uniform float gain,photo,f;uniform vec2 pp,size;varying vec3 P;varying vec2 U;void main(){vec4 l=texture2D(g,U);vec3 b=base;if(photo>.5){vec3 d=P-c;vec3 q=r1*d.x+r2*d.y+r3*d.z;if(q.z<.001)discard;vec2 p=(pp+f*q.xy/q.z)/size;if(p.x<0.||p.y<0.||p.x>1.||p.y>1.)discard;b=texture2D(map,vec2(p.x,1.-p.y)).rgb;}vec3 e=l.rgb*l.a*gain;vec3 o=(b*.8+.1)*e;gl_FragColor=vec4(1.-exp(-o),0.);}' });
  return new THREE.Mesh(new THREE.PlaneGeometry(W, H), m);
}
