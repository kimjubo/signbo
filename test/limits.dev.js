// 글꼴·종류마다 만들 수 있는 가장 작은 폭을 뽑아 본다
import { buildArt, FONTS } from '/js/art.js'; import { KINDS } from '/js/sign.js'; import { smallest, measure } from '/js/limits.js';
export async function table(main, fonts = FONTS.map(f => f.id), symbol = '') { const o = []; for (const font of fonts) { const art = await buildArt({ type: 'text', main, sub: '', font, symbol, layout: 'side' }), m = measure(art); o.push([font, 'H/t ' + (m.h.main / m.text).toFixed(1), ...Object.keys(KINDS).map(k => k + ' ' + smallest({ kind: k, light: KINDS[k].lights[0], tube: 'center', depth: KINDS[k].depth, shape: 'rect', w: 1, h: .4 }, art)[0])].join(' ')); } return o.join('\n'); }
export { measure, buildArt };
