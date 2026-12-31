// 브라우저에서: 벽을 여러 모양으로 잡고 간판이 그 안에 놓이는지 본다. await placeTest('/test/out/bug.png', [[이름, [[x,y]×4 비율]], …])
window.placeTest = async (url, cases) => {
  const w = t => new Promise(r => setTimeout(r, t)), G = await import('/app/src/main/assets/js/geom.js'), out = [];
  for (const [name, quad, known] of cases) {
    await app.openPhoto(await (await fetch(url)).blob());
    for (let i = 0; i < 40 && document.querySelector('#fit').hidden; i++) await w(100); await w(300);
    const P = app.P, W = document.querySelector('#fitimg').naturalWidth, H = document.querySelector('#fitimg').naturalHeight, svg = document.querySelector('#fitwrap');
    if (quad) { const b = document.querySelector('#fitimg').getBoundingClientRect(); // 진짜 손잡이 끌기와 같은 이벤트
      const ev = (t, x, y) => svg.dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, pointerId: 1, bubbles: true })); svg.setPointerCapture = () => { };
      for (const i of [0, 1, 2, 3]) { const q = app.P.quad[i], s = b.width / W; ev('pointerdown', b.x + q[0] * s, b.y + q[1] * s); ev('pointermove', b.x + quad[i][0] * b.width, b.y + quad[i][1] * b.height); ev('pointerup', 0, 0); } }
    if (known) { const k = document.querySelector('#knownw'); k.value = known; k.dispatchEvent(new Event('change', { bubbles: true })); }
    const c = app.P.cal; if (!c) { out.push([name, '벽 계산 안 됨']); continue; }
    document.querySelector('[data-act=tosign]').click(); for (let i = 0; i < 80 && !app.art; i++) await w(100); await w(1200);
    const s = app.P.sign, h = s.h || s.w / app.art.aspect, k = app.P.cal.wall, inside = s.y - h / 2 >= k.y0 - .01 && s.y + h / 2 <= k.y1 + .01 && s.x - s.w / 2 >= k.x0 - .01 && s.x + s.w / 2 <= k.x1 + .01;
    out.push({ name, inside, basis: c.basis, 벽: [k.x1 - k.x0, k.y1].map(v => +v.toFixed(2)), 카메라: +c.h.toFixed(2), 간판: [s.x, s.y, s.w, h].map(v => +v.toFixed(2)), 화면y: +(G.worldToPixel(app.P.cal, s.x, s.y)[1] / H).toFixed(3) });
  }
  return out;
};
