// 제작 파일: DXF(1:1 mm) · SVG · 도면 PDF · GLB · 사양 CSV · ZIP
import * as THREE from 'three';
import { GLTFExporter } from '../vendor/addons/exporters/GLTFExporter.js';
import { scalePolys, textPolys, bboxOf, centerlines } from './art.js';
import { artWidth, signHeight, isBoard, boardShape, buildSign, bulbSpots, KINDS, LIGHTS, MOUNTS, LEDS, FINISHES, RACEWAY, BACKER_D, HALO, backerPad, baseZ, projection, usesLed, valance, slope } from './sign.js';
import { T, lang, both, imperial } from './i18n.js';

const area = l => { let a = 0; for (let i = 0, j = l.length - 1; i < l.length; j = i++) a += l[j][0] * l[i][1] - l[i][0] * l[j][1]; return Math.abs(a / 2); };
const perim = l => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + Math.hypot(p[0] - q[0], p[1] - q[1]); }, 0);
const enc = new TextEncoder(), T_ = T; // toPDF 안에서는 T 가 도면 위쪽 좌표다

export function fabData(sign, art) { // mm
  const aw = artWidth(sign, art), k = aw * 1000, faces = scalePolys(art.polys, k), h = signHeight(sign, art), H = h * 1000, rect = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
  const board = isBoard(sign.kind) ? boardShape(sign).getPoints(24).map(p => [p.x * 1000, p.y * 1000]) : null, letter = !isBoard(sign.kind);
  const cut = art.photo || sign.kind === 'neon' ? [] : faces, cl = art.photo ? [] : centerlines(art) || [];
  const tubes = sign.kind === 'neon' && sign.tube === 'outline' ? faces.flatMap(p => [p.outer, ...p.holes].map(pts => ({ pts, closed: true }))) : sign.kind === 'neon' || sign.kind === 'openface' ? cl.map(l => ({ pts: l.pts.map(p => [p[0] * k, p[1] * k]), closed: l.closed })) : [];
  const bulbs = sign.kind === 'marquee' && !art.photo ? bulbSpots(sign, art) : [], pad = sign.kind === 'neon' ? Math.min(.1, h * .22) : backerPad({ h });
  return {
    faces: cut, board, W: sign.w * 1000, H, D: sign.depth * 1000, tubes, bulbs: bulbs.map(p => [p[0] * 1000, p[1] * 1000]), bulbR: (bulbs.r || 0) * 1000, bulbGap: (bulbs.gap || 0) * 1000,
    raceway: letter && sign.mount === 'raceway' ? rect(sign.w * 960, Math.min(RACEWAY({ h }).h, h * .7) * 1000) : null, backer: letter && (sign.mount === 'backer' || sign.kind === 'neon') ? rect((sign.w + 2 * pad) * 1000, (h + 2 * pad) * 1000) : null,
    faceArea: cut.reduce((s, p) => s + area(p.outer) - p.holes.reduce((a, h) => a + area(h), 0), 0) / 1e6,
    cutLen: cut.reduce((s, p) => s + perim(p.outer) + p.holes.reduce((a, h) => a + perim(h), 0), 0) / 1000, pieces: cut.length,
    tubeLen: tubes.reduce((s, t) => s + (t.closed ? perim(t.pts) : t.pts.reduce((a, p, i) => i ? a + Math.hypot(p[0] - t.pts[i - 1][0], p[1] - t.pts[i - 1][1]) : 0, 0)), 0) / 1000, stroke: art.photo ? 0 : (art.stroke || 0) * k, boardArea: board ? area(board) / 1e6 : 0,
  };
}

export function toDXF(fab) {
  const o = [], w = (c, v) => o.push(c, v), n = v => v.toFixed(3);
  w(0, 'SECTION'); w(2, 'HEADER'); w(9, '$ACADVER'); w(1, 'AC1009'); w(9, '$INSUNITS'); w(70, 4); w(9, '$MEASUREMENT'); w(70, 1); w(0, 'ENDSEC');
  w(0, 'SECTION'); w(2, 'TABLES'); w(0, 'TABLE'); w(2, 'LAYER'); w(70, 7);
  for (const [l, c] of [['FACE_CUT', 1], ['FACE_HOLE', 5], ['BOARD', 3], ['RACEWAY', 8], ['BACKER', 4], ['TUBE_PATH', 6], ['BULB', 2]]) { w(0, 'LAYER'); w(2, l); w(70, 0); w(62, c); w(6, 'CONTINUOUS'); }
  w(0, 'ENDTAB'); w(0, 'ENDSEC'); w(0, 'SECTION'); w(2, 'ENTITIES');
  const pl = (l, layer, closed = 1) => { w(0, 'POLYLINE'); w(8, layer); w(66, 1); w(10, '0.0'); w(20, '0.0'); w(30, '0.0'); w(70, closed); for (const [x, y] of l) { w(0, 'VERTEX'); w(8, layer); w(10, n(x)); w(20, n(y)); w(30, '0.0'); } w(0, 'SEQEND'); w(8, layer); };
  if (fab.board) pl(fab.board, 'BOARD'); if (fab.raceway) pl(fab.raceway, 'RACEWAY'); if (fab.backer) pl(fab.backer, 'BACKER');
  for (const t of fab.tubes) pl(t.pts, 'TUBE_PATH', t.closed ? 1 : 0); for (const [x, y] of fab.bulbs) { w(0, 'CIRCLE'); w(8, 'BULB'); w(10, n(x)); w(20, n(y)); w(30, '0.0'); w(40, n(fab.bulbR)); }
  for (const p of fab.faces) { pl(p.outer, 'FACE_CUT'); p.holes.forEach(h => pl(h, 'FACE_HOLE')); }
  w(0, 'ENDSEC'); w(0, 'EOF'); return enc.encode(o.join('\r\n') + '\r\n');
}
const dOf = (loops, f = v => v) => loops.map(l => 'M' + l.map(p => f(p).map(v => +v.toFixed(3)).join(' ')).join('L') + 'Z').join('');
export function toSVG(fab, sign) {
  const ext = [fab.board, fab.backer].filter(Boolean).flat(), m = 10, W = Math.max(fab.W, ...ext.map(p => Math.abs(p[0]) * 2)) + 2 * m, H = Math.max(fab.H, ...ext.map(p => Math.abs(p[1]) * 2)) + 2 * m, f = ([x, y]) => [x + W / 2, H / 2 - y];
  return enc.encode(`<svg xmlns="http://www.w3.org/2000/svg" width="${W.toFixed(2)}mm" height="${H.toFixed(2)}mm" viewBox="0 0 ${W.toFixed(2)} ${H.toFixed(2)}">` +
    (fab.board ? `<path id="board" fill="${sign.boardColor}" d="${dOf([fab.board], f)}"/>` : '') + fab.faces.map(p => `<path fill-rule="evenodd" fill="${sign.keepColor && sign.content.type === 'file' ? p.color : sign.color}" d="${dOf([p.outer, ...p.holes], f)}"/>`).join('') +
    (fab.backer ? `<path id="backer" fill="none" stroke="#0aa" stroke-width=".5" d="${dOf([fab.backer], f)}"/>` : '') + (fab.tubes.length ? `<g id="tube" fill="none" stroke="${sign.kind === 'neon' ? sign.color : sign.lightColor}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">${fab.tubes.map(t => `<path d="${t.closed ? dOf([t.pts], f) : dOf([t.pts], f).slice(0, -1)}"/>`).join('')}</g>` : '') + (fab.bulbs.length ? `<g id="bulbs" fill="none" stroke="#c80">${fab.bulbs.map(p => { const [x, y] = f(p); return `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${fab.bulbR.toFixed(2)}"/>`; }).join('')}</g>` : '') + '</svg>');
}
export async function toGLB(sign, art) {
  const g = buildSign(sign, art, false, { forExport: true }); g.position.set(0, 0, 0); const scene = new THREE.Scene(); scene.add(g); scene.updateMatrixWorld(true);
  return new Uint8Array(await new GLTFExporter().parseAsync(scene, { binary: true }));
}

// ---- 도면 ----
export const mm = v => Math.round(v).toLocaleString('en-US');
const ledName = c => { const l = LEDS.find(l => l[0] === c.toUpperCase()); return l ? T(l[1]) : c.toUpperCase(); }, m2 = v => imperial ? `${(v * 10.7639).toFixed(1)} sq ft (${v.toFixed(2)} m2)` : `${v.toFixed(2)} m2 (${(v * 10.7639).toFixed(1)} sq ft)`, mlen = v => imperial ? `${(v / .3048).toFixed(1)} ft (${v.toFixed(1)} m)` : `${v.toFixed(1)} m (${(v / .3048).toFixed(1)} ft)`;
export function specRows(s, fab, cal) {
  const K = KINDS[s.kind], b = v => both(v / 1000), r = [[T('Type'), T(K.name)], [T('Width'), b(fab.W)], [T('Height'), b(fab.H)], [T(s.kind === 'awning' ? 'Projection' : 'Depth'), b(fab.D)], [T('Bottom above ground'), b(s.y * 1000 - fab.H / 2)], [T('Lighting'), T(LIGHTS[s.light].name)]];
  if (usesLed(s)) r.push([T('LED'), ledName(s.lightColor)]); if (K.mounts.length > 1 || s.mount !== 'flush') r.push([T('Mounting'), T(MOUNTS[s.mount].name)]);
  if (!isBoard(s.kind) && baseZ(s) > .01 && (s.kind === 'reverse' || s.light === 'both' || s.mount === 'standoff') && s.kind !== 'neon') r.push([T('Standoff from wall'), b((s.kind === 'reverse' || s.light === 'both' ? HALO : baseZ(s)) * 1000)]);
  if (fab.raceway) r.push([T('Raceway size'), `${mm(fab.raceway[1][0] * 2)} x ${mm(fab.raceway[2][1] * 2)} x ${mm(RACEWAY({ h: 1 }).d * 1000)} mm`]); if (fab.backer) r.push([T('Backer panel'), `${mm(fab.backer[1][0] * 2)} x ${mm(fab.backer[2][1] * 2)} mm`]);
  if (!['neon', 'awning'].includes(s.kind)) r.push([T('Finish'), T(FINISHES[s.finish])]);
  if (fab.faces.length) r.push([T('Face area'), m2(fab.faceArea)], [T('Cut length'), mlen(fab.cutLen)], [T('Pieces'), String(fab.pieces)]);
  if (fab.stroke && !isBoard(s.kind)) r.push([T('Stroke width'), `${T('about')} ${b(fab.stroke)}`]);
  if (fab.tubes.length) r.push([T('Tube length'), mlen(fab.tubeLen)]); if (fab.bulbs.length) r.push([T('Bulbs'), `${fab.bulbs.length}, ${T('at {0} spacing', mm(fab.bulbGap) + ' mm')}`]);
  if (!isBoard(s.kind) && !['flat', 'neon'].includes(s.kind) && fab.faces.length) r.push([T('Return material'), m2(fab.cutLen * s.depth)]); if (fab.board) r.push([T(s.kind === 'awning' ? 'Slope fabric' : 'Box or panel area'), m2(fab.boardArea) + (s.kind === 'blade' ? ' ' + T('per side') : '')]);
  r.push([T(s.kind === 'neon' ? 'Tube' : 'Letter color'), s.keepColor && s.content.type === 'file' ? T('Original colors') : s.color.toUpperCase()]); if (!['neon', 'awning'].includes(s.kind)) r.push([T('Return color'), s.sideColor.toUpperCase()]); if (K.trim) r.push([T('Trim cap color'), (s.trimColor || s.sideColor).toUpperCase()]); if (fab.board || fab.raceway || (fab.backer && s.kind !== 'neon')) r.push([T(s.kind === 'awning' ? 'Fabric' : 'Panel color'), s.boardColor.toUpperCase()]);
  r.push([T('Size basis'), T(cal.basis === 'known' ? 'Width entered by hand' : cal.basis === 'ground' ? 'Estimated from photo' : 'Placeholder, must measure')]); return r;
}
export async function toPDF({ sign, art, fab, cal, name, shot }) {
  const W = 420, H = 297, K = 72 / 25.4, F = lang === 'ko' ? 'DoHyeon-Regular' : 'Poppins-SemiBold', c = [], n = v => +v.toFixed(3);
  const rgb = h => { const v = new THREE.Color(h).convertLinearToSRGB(); return `${n(v.r)} ${n(v.g)} ${n(v.b)}`; };
  const path = loops => loops.map(l => l.map((p, i) => `${n(p[0])} ${n(p[1])} ${i ? 'l' : 'm'}`).join('\n') + '\nh').join('\n');
  const line = (a, b, w = .18) => c.push(`${w} w 0 0 0 RG ${n(a[0])} ${n(a[1])} m ${n(b[0])} ${n(b[1])} l S`);
  const text = async (x, y, size, s, al = 0, col = '0 0 0') => { const p = await textPolys(String(s), F, size, .01); if (!p.length) return; const b = bboxOf(p), dx = x - (al === 1 ? b[2] : al === .5 ? (b[0] + b[2]) / 2 : 0); c.push(`${col} rg`); for (const q of p) c.push(path([q.outer, ...q.holes].map(l => l.map(([a, e]) => [a + dx, e + y]))), 'f*'); };
  const box = (x, y, w, h, lw = .25) => c.push(`${lw} w 0 0 0 RG ${n(x)} ${n(y)} ${n(w)} ${n(h)} re S`);
  const arrow = (p, a) => { const L = 2.2, q = [[p[0], p[1]], [p[0] + L * Math.cos(a + .2), p[1] + L * Math.sin(a + .2)], [p[0] + L * Math.cos(a - .2), p[1] + L * Math.sin(a - .2)]]; c.push('0 0 0 rg ' + path([q]) + ' f'); };
  c.push(`${n(K)} 0 0 ${n(K)} 0 0 cm`); box(8, 8, W - 16, H - 16, .5);
  const TX = 282; line([TX, 8], [TX, H - 8], .35);
  const sideD = projection(sign) * 1000, extra = fab.backer ? Math.max(0, fab.backer[2][1] * 2 - fab.H) : 0, nice = [1, 2, 5, 10, 15, 20, 25, 30, 40, 50, 75, 100], S = nice.find(s => (fab.W + sideD * 1.6) / s < 190 && (fab.H + extra) / s < 125) ?? 100;
  const w = fab.W / S, h = fab.H / S, d = sideD / S, cx = 8 + (TX - 8 - d - 24) / 2, cy = 168, L = cx - w / 2, R = cx + w / 2, B = cy - h / 2, T = cy + h / 2;
  const at = l => l.map(p => [p[0] / S + cx, p[1] / S + cy]);
  c.push('.22 w 0 0 0 RG'); if (sign.kind === 'awning') { box(L, B, w, h); line([L, B + valance(sign) * 1000 / S], [R, B + valance(sign) * 1000 / S]); } else if (fab.board) c.push(path([at(fab.board)]) + ' S'); else if (!fab.faces.length && !fab.tubes.length) box(L, B, w, h);
  const aY = sign.kind === 'awning' ? (sign.stripes ? -fab.H / 2 + valance(sign) * 500 : valance(sign) * 500) / S : 0, aS = sign.kind === 'awning' && !sign.stripes ? (sign.h - valance(sign)) / slope(sign) : 1, open = l => l.map((p, i) => `${n(p[0])} ${n(p[1])} ${i ? 'l' : 'm'}`).join('\n'); // 경사면 글자는 앞에서 보면 눌려 보인다
  for (const e of [fab.backer, fab.raceway]) if (e) c.push('.5 .5 .5 RG .18 w ' + path([at(e)]) + ' S 0 0 0 RG');
  for (const p of fab.faces) c.push('.88 .89 .9 rg .22 w ' + path([p.outer, ...p.holes].map(at).map(l => l.map(q => [q[0], (q[1] - cy) * aS + cy + aY]))) + ' B*');
  for (const t of fab.tubes) c.push(`.9 .2 .4 RG ${n(Math.max(.4, 8 / S))} w 1 J 1 j ` + open(at(t.pts)) + (t.closed ? ' s' : ' S') + ' 0 J 0 j 0 0 0 RG'); for (const q of at(fab.bulbs)) { const r = fab.bulbR / S, a = Array.from({ length: 12 }, (_, i) => [q[0] + Math.cos(i * Math.PI / 6) * r, q[1] + Math.sin(i * Math.PI / 6) * r]); c.push('1 1 1 rg .12 w ' + path([a]) + ' B'); }
  const dimH = async (a, b, y, s) => { line([a, y], [b, y]); arrow([a, y], 0); arrow([b, y], Math.PI); await text((a + b) / 2, y + 1.2, 4, s, .5); };
  const low = B - extra / S / 2; line([L, low - 1.5], [L, low - 13]); line([R, low - 1.5], [R, low - 13]); await dimH(L, R, low - 11, mm(fab.W));
  const lx = L - extra / S / 2; line([lx - 1.5, B], [lx - 13, B]); line([lx - 1.5, T], [lx - 13, T]); line([lx - 11, B], [lx - 11, T]); arrow([lx - 11, B], Math.PI / 2); arrow([lx - 11, T], -Math.PI / 2); await text(lx - 13, cy - 1.3, 4, mm(fab.H), 1);
  const sx = R + 24 + extra / S / 2, zb = baseZ(sign) * 1000 / S, wall = [sx, sx]; c.push('.8 .8 .8 rg ' + `${n(sx - 1.6)} ${n(low - 4)} 1.6 ${n(T - low + 8 + extra / S / 2)} re f`); line([wall[0], low - 4], [wall[1], T + 4 + extra / S / 2], .35); // 벽
  const sideFill = '.95 .95 .95 rg .22 w ', R4 = (x, y, a, b) => c.push(sideFill + `${n(x)} ${n(y)} ${n(Math.max(a, .5))} ${n(b)} re B`);
  if (sign.kind === 'awning') { const v = valance(sign) * 1000 / S; c.push(sideFill + path([[[sx, T], [sx + d, B + v], [sx + d, B], [sx, B + v * .0 + v]]]) + ' B'); } else if (sign.kind === 'blade') { R4(sx + 120 / S, B, w, h); line([sx, cy + h * .2], [sx + 120 / S, cy + h * .2], .5); line([sx, cy - h * .2], [sx + 120 / S, cy - h * .2], .5); }
  else { if (fab.raceway) { const q = fab.raceway[2][1] / S; R4(sx, cy - q, RACEWAY({ h: 1 }).d * 1000 / S, q * 2); } if (fab.backer) { const q = fab.backer[2][1] / S; sign.kind === 'neon' ? R4(sx + 30 / S, cy - q, 8 / S, q * 2) : R4(sx, cy - q, BACKER_D * 1000 / S, q * 2); } if (sign.kind === 'neon') R4(sx + 38 / S, B, 16 / S, h); else R4(sx + zb, B, fab.D / S, h); if (sign.kind === 'reverse' || sign.mount === 'standoff') for (const q of [.25, .75]) line([sx, B + h * q], [sx + (sign.kind === 'neon' ? 30 / S : zb), B + h * q], .4); }
  const tY = T + 2 + Math.max(0, extra / S / 2); line([sx, tY], [sx, tY + 6]); line([sx + d, tY], [sx + d, tY + 6]); await text(sx + d / 2, tY + 7.5, 4, mm(sideD), .5);
  await text(cx, tY + 7.5, 5, T_('FRONT'), .5); await text(sx + d / 2, low - 9, 4, T_('SIDE'), .5);
  await text(14, H - 20, 8, name || T_('Sign')); await text(TX - 6, H - 19, 4.5, T_('Scale 1:{0} (A3) / mm', S), 1);
  let y = H - 20; await text(TX + 6, y, 6, T_('SPECIFICATIONS')); y -= 9;
  for (const [a, b] of specRows(sign, fab, cal)) { await text(TX + 6, y, 3.8, a, 0, '.35 .35 .35'); await text(W - 14, y, 3.8, b, 1); y -= 2.3; line([TX + 6, y], [W - 14, y], .08); y -= 4.7; }
  await text(TX + 6, 20, 3.1, T_(cal.basis === 'known' ? 'Based on the entered width. Verify on site before fabrication.' : 'Calculated from a photo. Verify on site before fabrication.')); await text(TX + 6, 14, 3.1, `${new Date().toLocaleDateString('en-CA')} / SignJubo`, 0, '.35 .35 .35');
  let img = null;
  if (shot) { const bin = Uint8Array.from(atob(shot.split(',')[1]), q => q.charCodeAt(0)), i = await createImageBitmap(new Blob([bin], { type: 'image/jpeg' })); img = { bin, w: i.width, h: i.height }; const ih = 58, iw = Math.min(120, ih * i.width / i.height), jh = iw * i.height / i.width; c.push(`q ${n(iw)} 0 0 ${n(jh)} 14 14 cm /I Do Q`); await text(14 + iw + 4, 16, 4, T_('On site')); }
  const parts = [], off = []; let len = 0; const put = v => { const b = typeof v === 'string' ? enc.encode(v) : v; parts.push(b); len += b.length; }, obj = (i, ...v) => { off[i] = len; put(`${i} 0 obj\n`); v.forEach(put); put('\nendobj\n'); };
  put('%PDF-1.4\n'); obj(1, '<</Type/Catalog/Pages 2 0 R>>'); obj(2, '<</Type/Pages/Kids[3 0 R]/Count 1>>');
  obj(3, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${n(W * K)} ${n(H * K)}]/Contents 4 0 R/Resources<<${img ? '/XObject<</I 5 0 R>>' : ''}>>>>`);
  const body = enc.encode(c.join('\n')); obj(4, `<</Length ${body.length}>>\nstream\n`, body, '\nendstream');
  if (img) obj(5, `<</Type/XObject/Subtype/Image/Width ${img.w}/Height ${img.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${img.bin.length}>>\nstream\n`, img.bin, '\nendstream');
  const x = len, N = off.length; put(`xref\n0 ${N}\n0000000000 65535 f \n` + off.slice(1).map(v => String(v).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<</Size ${N}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
  return concat(parts);
}
export const toCSV = rows => enc.encode('\ufeff' + rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n'));
const concat = a => { const o = new Uint8Array(a.reduce((s, b) => s + b.length, 0)); let i = 0; for (const b of a) { o.set(b, i); i += b.length; } return o; };
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n; });
export function zip(files) {
  const out = [], cen = []; let off = 0; const now = new Date(), dt = (now.getFullYear() - 1980 << 9 | now.getMonth() + 1 << 5 | now.getDate()) >>> 0, tm = now.getHours() << 11 | now.getMinutes() << 5;
  for (const [name, data] of files) {
    const nm = enc.encode(name); let c = ~0; for (const b of data) c = CRC[(c ^ b) & 255] ^ c >>> 8; c = ~c >>> 0;
    const head = (sig, extra) => { const b = new Uint8Array(extra ? 46 : 30), v = new DataView(b.buffer); v.setUint32(0, sig, true); let p = 4; if (extra) { v.setUint16(p, 20, true); p += 2; } v.setUint16(p, 20, true); v.setUint16(p + 2, 0x800, true); v.setUint16(p + 6, tm, true); v.setUint16(p + 8, dt, true); v.setUint32(p + 10, c, true); v.setUint32(p + 14, data.length, true); v.setUint32(p + 18, data.length, true); v.setUint16(p + 22, nm.length, true); if (extra) v.setUint32(42, off, true); return b; };
    cen.push(head(0x02014b50, true), nm); const h = head(0x04034b50, false); out.push(h, nm, data); off += h.length + nm.length + data.length;
  }
  const size = cen.reduce((s, b) => s + b.length, 0), e = new Uint8Array(22), v = new DataView(e.buffer); v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, size, true); v.setUint32(16, off, true); return concat([...out, ...cen, e]);
}
