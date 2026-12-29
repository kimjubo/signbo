// 대표 그림 다시 만들기: 샘플을 연 편집 화면의 콘솔에서 실행하면 test/out 에 저장된다
(async () => {
  const st = app.stage, shot = async (name, W, H, k, s, px) => {
    st.r.setPixelRatio(k); st.vw = W; st.vh = H; st.r.setSize(W, H, false); st.zoom = s / Math.min(W / st.iw, H / st.ih); st.pan = [(st.iw / 2 - px) * s, -(H - st.ih * s) / 2]; st.render();
    const c = document.createElement('canvas'); c.width = W * k; c.height = H * k; const g = c.getContext('2d'); g.drawImage(st.canvas, 0, 0, c.width, c.height);
    const d = document.querySelector('#dims').cloneNode(true); d.querySelectorAll('circle').forEach(e => e.remove()); d.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); d.setAttribute('width', W * k); d.setAttribute('height', H * k); d.setAttribute('viewBox', `0 0 ${W} ${H}`); d.setAttribute('font-family', 'Segoe UI,sans-serif');
    const i = new Image(); i.src = 'data:image/svg+xml,' + encodeURIComponent(d.outerHTML); await i.decode(); g.drawImage(i, 0, 0);
    await fetch('/__save/' + name, { method: 'POST', body: await new Promise(r => c.toBlob(r, 'image/jpeg', .86)) });
  };
  await shot('hero.jpg', 620, 550, 2, .52, 965); await shot('og.jpg', 600, 315, 2, .42, 965); st.r.setPixelRatio(Math.min(devicePixelRatio, 2)); st.resize(); return 'ok';
})();
