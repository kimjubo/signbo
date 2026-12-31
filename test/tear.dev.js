// 간판 앞면·트림캡이 찢어지는지 정면에서 크게 그려 본다(브라우저에서 import 해 쓴다)
import * as THREE from 'three';
import { buildArt } from '/js/art.js';
import { buildSign } from '/js/sign.js';
let r;
export async function shot(list, { w = 1.54, kind = 'channel', W = 1200, H = 260, ang = 0, dist = 6, near = null, sign = {} } = {}) {
  r ??= new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(W, H);
  const out = Object.assign(document.createElement('canvas'), { width: W, height: H * list.length }), c = out.getContext('2d');
  for (const [i, [font, main, symbol = '']] of list.entries()) {
    const art = await buildArt({ type: 'text', main, sub: '', font, symbol, layout: 'left' }), s = { v: 2, kind, light: 'none', mount: 'flush', finish: 'gloss', color: '#ffffff', sideColor: '#1a1c1e', trimColor: '#1a1c1e', boardColor: '#333333', depth: .0762, x: 0, y: 0, w, shape: 'rect', content: { type: 'text' }, lightColor: '#fff', ...sign };
    const S = new THREE.Scene(); S.background = new THREE.Color('#8a7478'); S.add(new THREE.AmbientLight('#fff', 2)); const l = new THREE.DirectionalLight('#fff', 1.5); l.position.set(-3, 5, 6); S.add(l); const g = buildSign(s, art, false); S.add(g);
    const vw = w * 1.06, vh = vw * H / W, cam = new THREE.PerspectiveCamera(2 * Math.atan(vh / 2 / dist) * 180 / Math.PI, W / H, near ?? Math.max(.05, dist * .45), 400); cam.position.set(Math.sin(ang) * dist, -Math.sin(ang) * dist * .6, Math.cos(ang) * dist); cam.lookAt(0, 0, 0); r.render(S, cam); c.drawImage(r.domElement, 0, i * H);
  }
  document.body.innerHTML = ''; document.body.style.cssText = 'margin:0;overflow:auto;height:auto;background:#fff'; out.style.cssText = 'display:block;width:' + W + 'px'; document.body.append(out); return out;
}
// 테두리 띠의 삼각형 넓이가 '원래 모양 - 안으로 들인 모양'과 같은지. 선이 꼬이면 어긋난다
import { rimPolys, insetPoly, centerlines, FONTS } from '/js/art.js';
import { toShape } from '/js/art.js';
export async function rims(text) {
  const bad = [], A = l => { let a = 0; for (let i = 0, j = l.length - 1; i < l.length; j = i++) a += l[j][0] * l[i][1] - l[i][0] * l[j][1]; return Math.abs(a / 2); }, net = p => A(p.outer) - p.holes.reduce((s, h) => s + A(h), 0); let n = 0;
  for (const f of FONTS) {
    const art = await buildArt({ type: 'text', main: text, sub: '', font: f.id, symbol: '' }); centerlines(art); const lip = Math.min(art.stroke * .16, art.thin * .3);
    art.polys.forEach((p, i) => { n++; const tri = rimPolys(p, lip).reduce((s, q) => { const g = new THREE.ShapeGeometry(toShape(q)), v = g.attributes.position, x = g.index.array; let a = 0; for (let k = 0; k < x.length; k += 3) { const [m, o, r2] = [x[k], x[k + 1], x[k + 2]]; a += Math.abs((v.getX(o) - v.getX(m)) * (v.getY(r2) - v.getY(m)) - (v.getX(r2) - v.getX(m)) * (v.getY(o) - v.getY(m))) / 2; } return s + a; }, 0), I = insetPoly(p, lip).reduce((s, q) => s + net(q), 0), e = Math.abs(tri + I - net(p)) / net(p); if (e > .01 || !I) bad.push([f.id, i, +e.toFixed(3), I ? '' : 'noface']); });
  }
  return { n, bad };
}
