// 앱 화면을 눌러 가며 종류마다 크기 탭의 결과를 적는다
const $ = q => document.querySelector(q), W = ms => new Promise(r => setTimeout(r, ms)), tab = async t => { $(`[data-tab=${t}]`).click(); await W(80); };
export async function open() { [...document.querySelectorAll('button')].find(b => /sample|샘플/i.test(b.textContent)).click(); await W(2500); $('[data-act=tosign]').click(); await W(1800); }
export async function text(main, font, cat) { await tab('text'); if (cat) { $(`[data-cat="${cat}"]`).click(); await W(50); } if (font) { $(`[data-c=font][data-v="${font}"]`).click(); await W(900); } const i = $('[data-text=main]'); if (main != null) { i.value = main; i.dispatchEvent(new Event('input', { bubbles: true })); await W(1200); } }
export async function kind(k) { await tab('style'); $(`#tab [data-kind="${k}"]`).click(); await W(700); }
export async function size() { await tab('size'); const e = $('#tab'), v = k => e.querySelector(`[data-out=${k}]`)?.textContent; return [v('w'), v('h'), [...e.querySelectorAll('.note')].map(n => n.textContent).join(' | '), [...e.querySelectorAll('[data-kind]')].map(b => b.dataset.kind).join()].join(' ; '); }
export async function kinds() { const o = []; for (const k of ['channel', 'trimless', 'reverse', 'openface', 'marquee', 'flat', 'neon', 'cabinet', 'pushthru', 'panel', 'blade', 'awning']) { await kind(k); o.push(k + ': ' + await size()); } return o.join('\n'); }
export { W, $ , tab };
