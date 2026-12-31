// 간판 윤곽선이 글꼴의 진짜 모양과 같은지 글자마다 견준다(브라우저에서 import 해 쓴다)
import * as THREE from 'three';
import { textPolys, loadFont, FONTS } from '/js/art.js';
const S = 110, W = 260, H = 230, OX = 60, OY = 150;
const cv = () => Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d', { willReadFrequently: true }), A = cv(), B = cv();
const area = l => { let a = 0; for (let i = 0, j = l.length - 1; i < l.length; j = i++) a += l[j][0] * l[i][1] - l[i][0] * l[j][1]; return Math.abs(a / 2); };
export async function check(id, chars) {
  const f = await loadFont(id); await document.fonts.load(`${S}px '${id}'`); const miss = [], bad = [];
  for (const ch of chars) {
    if (!f.charToGlyphIndex(ch)) { miss.push(ch); continue; }
    let polys; try { polys = await textPolys(ch, id, S, 0); } catch (e) { bad.push([ch, 'error ' + e.message]); continue; }
    A.clearRect(0, 0, W, H); B.clearRect(0, 0, W, H); A.font = `${S}px '${id}'`; A.fillText(ch, OX, OY);
    let tri = 0, sum = 0;
    for (const p of polys) {
      B.beginPath(); for (const l of [p.outer, ...p.holes]) { l.forEach(([x, y], i) => B[i ? 'lineTo' : 'moveTo'](x + OX, OY - y)); B.closePath(); } B.fill('evenodd');
      const v = l => l.map(q => new THREE.Vector2(...q)); let o = v(p.outer), hs = p.holes.map(v); if (THREE.ShapeUtils.isClockWise(o)) o.reverse(); hs = hs.map(h => THREE.ShapeUtils.isClockWise(h) ? h : h.reverse());
      const all = [...o, ...hs.flat()]; for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(o, hs)) tri += Math.abs((all[b].x - all[a].x) * (all[c].y - all[a].y) - (all[c].x - all[a].x) * (all[b].y - all[a].y)) / 2;
      sum += area(p.outer) - p.holes.reduce((s, h) => s + area(h), 0);
    }
    const a = A.getImageData(0, 0, W, H).data, b = B.getImageData(0, 0, W, H).data; let ink = 0, d = 0; const e = new Uint8Array(W * H); for (let i = 0; i < e.length; i++) { ink += a[i * 4 + 3] > 127; e[i] = Math.abs(a[i * 4 + 3] - b[i * 4 + 3]) > 127; }
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) { let k = 1; for (let v = -1; v < 2 && k; v++) for (let u = -1; u < 2; u++) if (!e[(y + v) * W + x + u]) { k = 0; break; } d += k; } // 3칸 넘게 뭉친 차이만 센다
    const r = d / Math.max(ink, 1), t = Math.abs(tri - sum) / Math.max(sum, 1); if (r > .004 || t > .02) bad.push([ch, +r.toFixed(3), +t.toFixed(2)]);
  }
  return { id, miss: miss.join(''), bad };
}
const rng = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String.fromCodePoint(a + i));
export const LATIN = [...rng(33, 126), ...rng(0xa1, 0xff).filter(c => c !== '\u00ad'), ...'ŁłŒœŠšŽžĞğİıŞşĄąĘęĆćŃńŚśŹźŻżČčĎďĚěŇňŘřŤťŮůŐőŰű’‘“”–—…•€™'];
export const HANGUL = rng(0xac00, 0xd7a3); export { FONTS };
