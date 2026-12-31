// 글꼴마다 채널 글자(가장 가는 획 32mm)로 만들려면 글자 높이가 얼마여야 하는지 잰다
import { buildArt, FONTS } from '/js/art.js'; import { measure } from '/js/limits.js';
const EN = ['Corner Coffee', 'HOTEL MARLOW', 'Bakery & Grill', 'Quick Fix 24', 'SALON JAVA', 'Big Pizza 1985'], KO = ['커피 베이커리', '행복한 약국', '김밥천국 분식', '헤어살롱 꽃집'];
export async function need(id, words) { // 여러 문구 가운데 가장 까다로운 것과 가운데 값, mm
  const o = []; for (const main of words) { const a = await buildArt({ type: 'text', main, sub: '', font: id, symbol: '' }), m = measure(a); o.push(Math.max(203, m.h.main / m.text * 31.75)); } o.sort((a, b) => a - b); return { id, mid: Math.round((o[o.length / 2 - 1 | 0] + o[o.length / 2 | 0]) / 2), max: Math.round(o.at(-1)) };
}
export async function all(list = FONTS) { const o = []; for (const f of list) o.push(await need(f.id, f.cat === 'Korean' ? KO : EN)); return o.sort((a, b) => a.max - b.max).map(r => `${r.id} ${r.mid} ${r.max}`).join('\n'); }
