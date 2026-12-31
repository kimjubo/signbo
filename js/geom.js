// 사진 한 장 → 벽면(plane) 자세 + 실제 치수(m).
// 좌표계: 이미지 px (u→, v↓) / 카메라 (x→, y↓, z 앞) / 벽 (X→, Y↑, Z 벽에서 바깥). 벽은 Z=0, 땅은 Y=0.
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
const lerp3 = (a, b, s, t) => a.map((v, i) => v * s + b[i] * t);

export const DEFAULT_CAM_H = 1.5;

export function basisFromUp(up, yaw) {
  const r2 = norm(up);
  let f0 = [0, 0, 1]; const k = dot(f0, r2);
  f0 = norm(lerp3(f0, r2, 1, -k));
  const right0 = cross(r2, f0.map(v => -v));
  const r1 = norm(lerp3(right0, f0, Math.cos(yaw), Math.sin(yaw)));
  return { r1, r2, r3: cross(r1, r2) };
}

// 벽 좌표 ↔ 이미지
export function pixelToWall(cal, u, v) {
  const d = [(u - cal.cx) / cal.f, (v - cal.cy) / cal.f, 1];
  const dz = dot(d, cal.r3); if (dz > -1e-4) return null;
  const t = cal.D / -dz;
  return [t * dot(d, cal.r1), cal.h + t * dot(d, cal.r2)];
}
export function worldToPixel(cal, X, Y, Z = 0) {
  const a = X, b = Y - cal.h, c = Z - cal.D;
  const p = [0, 1, 2].map(i => cal.r1[i] * a + cal.r2[i] * b + cal.r3[i] * c);
  if (p[2] < 1e-6) return null;
  return [cal.cx + cal.f * p[0] / p[2], cal.cy + cal.f * p[1] / p[2]];
}

// ---------- 선분 검출 (LSD 간이판) ----------
export function grayFrom(rgba, w, h) {
  const g = new Float32Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = .3 * rgba[i * 4] + .59 * rgba[i * 4 + 1] + .11 * rgba[i * 4 + 2];
  return g;
}
export function detectSegments(g, w, h, minLen = 22) {
  const n = w * h, mag = new Float32Array(n), ang = new Float32Array(n), used = new Uint8Array(n);
  const buckets = Array.from({ length: 64 }, () => []);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const gx = (g[i + 1] - g[i - 1]) * 2 + g[i - w + 1] - g[i - w - 1] + g[i + w + 1] - g[i + w - 1];
    const gy = (g[i + w] - g[i - w]) * 2 + g[i + w - 1] - g[i - w - 1] + g[i + w + 1] - g[i - w + 1];
    const m = Math.hypot(gx, gy); mag[i] = m; ang[i] = Math.atan2(gy, gx);
    if (m > 40) buckets[Math.min(63, m / 16 | 0)].push(i); else used[i] = 1;
  }
  const segs = [], tol = Math.PI / 9, stack = [];
  for (let b = 63; b >= 0; b--) for (const seed of buckets[b]) {
    if (used[seed]) continue;
    let sx = Math.cos(ang[seed]), sy = Math.sin(ang[seed]), th = ang[seed];
    const reg = []; stack.length = 0; stack.push(seed); used[seed] = 1;
    while (stack.length) {
      const i = stack.pop(); reg.push(i);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const j = i + dy * w + dx; if (j < 0 || j >= n || used[j]) continue;
        let d = Math.abs(ang[j] - th); if (d > Math.PI) d = 2 * Math.PI - d;
        if (d < tol) { used[j] = 1; stack.push(j); sx += Math.cos(ang[j]); sy += Math.sin(ang[j]); th = Math.atan2(sy, sx); }
      }
    }
    if (reg.length < minLen) continue;
    let W = 0, mx = 0, my = 0;
    for (const i of reg) { const m = mag[i]; W += m; mx += m * (i % w); my += m * (i / w | 0); }
    mx /= W; my /= W;
    let xx = 0, yy = 0, xy = 0;
    for (const i of reg) { const m = mag[i], dx = i % w - mx, dy = (i / w | 0) - my; xx += m * dx * dx; yy += m * dy * dy; xy += m * dx * dy; }
    const a = .5 * Math.atan2(2 * xy, xx - yy), c = Math.cos(a), s = Math.sin(a);
    let lo = 1e9, hi = -1e9, dev = 0;
    for (const i of reg) { const dx = i % w - mx, dy = (i / w | 0) - my, t = dx * c + dy * s; lo = Math.min(lo, t); hi = Math.max(hi, t); dev += Math.abs(-dx * s + dy * c); }
    const len = hi - lo; if (len < minLen || dev / reg.length > 1 + len * .02) continue;
    segs.push({ mx: mx + c * (lo + hi) / 2, my: my + s * (lo + hi) / 2, c, s, len });
  }
  return segs.sort((p, q) => q.len - p.len).slice(0, 600);
}

// 선분이 소실점 방향(카메라 좌표 dir)과 얼마나 맞나 (rad)
function misfit(sg, dir, f, cx, cy) {
  const lx = f * dir[0] - (sg.mx - cx) * dir[2], ly = f * dir[1] - (sg.my - cy) * dir[2];
  const l = Math.hypot(lx, ly); if (l < 1e-6) return 1;
  return Math.asin(Math.min(1, Math.abs(lx * sg.s - ly * sg.c) / l));
}
function vote(segs, dir, f, cx, cy, sig) {
  let s = 0; for (const g of segs) { const m = misfit(g, dir, f, cx, cy) / sig; if (m < 3) s += g.len * Math.exp(-m * m / 2); } return s;
}
const D2R = Math.PI / 180;
export const upFromTilt = (pitch, roll) => { // pitch>0: 위를 봄
  const c = Math.cos(pitch); return norm([Math.sin(roll) * c, -Math.cos(roll) * c, Math.sin(pitch)]);
};

// 자동 자세 추정. up 이 있으면(앱에서 찍은 사진) 중력값을 그대로 쓴다.
export function estimatePose(segs, f, cx, cy, up) {
  if (!up) {
    let best = [-1, 0, 0];
    const scan = (p0, p1, dp, r0, r1, dr, sig) => {
      for (let p = p0; p <= p1; p += dp) for (let r = r0; r <= r1; r += dr) {
        const s = vote(segs, upFromTilt(p * D2R, r * D2R), f, cx, cy, sig * D2R) * (1 - Math.abs(p) * .004 - Math.abs(r) * .01);
        if (s > best[0]) best = [s, p, r];
      }
    };
    scan(-20, 40, 2, -6, 6, 1, 1.2);
    const [, p, r] = best; best = [-1, p, r]; scan(p - 2, p + 2, .25, r - 1, r + 1, .25, .5);
    up = best[0] > 0 ? upFromTilt(best[1] * D2R, best[2] * D2R) : [0, -1, 0];
  }
  const rest = segs.filter(s => misfit(s, up, f, cx, cy) > 3 * D2R);
  let best = [-1, 0];
  const total = rest.reduce((a, s) => a + s.len, 0) || 1;
  const scan = (a, b, d, sig) => { for (let y = a; y <= b; y += d) { const s = vote(rest, basisFromUp(up, y * D2R).r1, f, cx, cy, sig * D2R) * (1 - Math.abs(y) * .002); if (s > best[0]) best = [s, y]; } };
  scan(-66, 66, 1.5, 1.2); const y = best[1]; const conf = best[0] / total; best = [-1, y]; scan(y - 2, y + 2, .1, .5);
  return { ...basisFromUp(up, best[1] * D2R), yaw: best[1], conf };
}

// 바닥선 추정: 벽 방향과 나란하고 눈높이 아래에 있는 선 중, 위아래 밝기·질감이 가장 달라지는 곳
export function estimateGround(cal, segs, g, w, h) {
  const unit = { ...cal, D: 1, h: 0 }, bins = new Float32Array(400); // y = -bin*.0025*... (눈높이 기준 비율)
  let lo = 0; for (let u = 0; u <= 4; u++) { const p = pixelToWall(unit, w * (.1 + .2 * u), h - 2); if (p) lo = Math.min(lo, p[1]); }
  if (lo > -.04) return null; // 바닥이 안 보임
  lo = Math.max(lo, -.75);
  for (const s of segs) {
    if (misfit(s, cal.r1, cal.f, cal.cx, cal.cy) > 1.5 * D2R) continue;
    const p = pixelToWall(unit, s.mx, s.my); if (!p || p[1] > -.03 || p[1] < lo) continue;
    const b = p[1] / lo * 399 | 0; for (let k = -2; k <= 2; k++) if (bins[b + k] !== undefined) bins[b + k] += s.len / (1 + Math.abs(k));
  }
  const row = y => { const v = []; for (let k = 0; k < 60; k++) { const p = pixelToWall(unit, w * (k + .5) / 60, h / 2); if (!p) continue; const q = worldToPixel(unit, p[0], y); if (q && q[0] > 1 && q[0] < w - 1 && q[1] > 1 && q[1] < h - 1) v.push(g[(q[1] | 0) * w + (q[0] | 0)]); } return v; };
  const mean = a => a.reduce((x, y) => x + y, 0) / (a.length || 1);
  // 문틀·기둥 같은 세로선은 땅에서 끝난다 → 어떤 선 아래로 세로선이 많이 남으면 그 선은 바닥이 아니다
  const verts = [];
  for (const s of segs) {
    if (misfit(s, cal.r2, cal.f, cal.cx, cal.cy) > 2 * D2R) continue;
    const a = pixelToWall(unit, s.mx - s.c * s.len / 2, s.my - s.s * s.len / 2), b = pixelToWall(unit, s.mx + s.c * s.len / 2, s.my + s.s * s.len / 2);
    if (a && b && Math.min(a[1], b[1]) < -.02) verts.push([Math.min(a[1], b[1]), Math.min(0, Math.max(a[1], b[1]))]);
  }
  const vAll = verts.reduce((t, v) => t + v[1] - v[0], 0) || 1, below = y => verts.reduce((t, v) => t + Math.max(0, Math.min(y, v[1]) - v[0]), 0) / vAll;
  let best = [0, lo * .85];
  for (let b = 6; b < 396; b++) {
    if (!bins[b]) continue; const y = lo * b / 399;
    const A = [], B = []; for (let k = 1; k <= 5; k++) { A.push(...row(y + k * .008)); B.push(...row(y - k * .008)); }
    if (A.length < 40 || B.length < 40) continue;
    const s = bins[b] / w * (12 + Math.abs(mean(A) - mean(B))) * (.35 + .65 * b / 399) * Math.exp(-9 * below(y - .012));
    if (s > best[0]) best = [s, y];
  }
  return best[1]; // D=1 일 때 눈높이 대비 바닥 높이(음수)
}

// 사용자가 네 모서리를 옮겼을 때: 마주보는 변 → 소실점 → 회전
const lineOf = (p, q) => cross([p[0], p[1], 1], [q[0], q[1], 1]);
export function poseFromQuad(q, f, cx, cy) { // q: [좌상, 우상, 우하, 좌하]
  const S = 1000, n = q.map(p => [(p[0] - cx) / S, (p[1] - cy) / S]), F = f / S;
  const toDir = v => norm([v[0] / F, v[1] / F, v[2]]);
  let r1 = toDir(cross(lineOf(n[0], n[1]), lineOf(n[3], n[2])));
  let r2 = toDir(cross(lineOf(n[0], n[3]), lineOf(n[1], n[2])));
  if (r1[0] < 0) r1 = r1.map(v => -v); if (r2[1] > 0) r2 = r2.map(v => -v);
  const k = dot(r1, r2) / 2, a = norm(lerp3(r1, r2, 1, -k)), b = norm(lerp3(r2, r1, 1, -k));
  const c = cross(a, b), b2 = cross(c, a);
  return { r1: a, r2: norm(b2), r3: norm(c) };
}
// EXIF 초점거리가 없을 때 두 소실점의 직교 조건으로 f 추정
export function focalFromQuad(q, cx, cy, long) {
  const n = q.map(p => [p[0] - cx, p[1] - cy]);
  const a = cross(lineOf(n[0], n[1]), lineOf(n[3], n[2])), b = cross(lineOf(n[0], n[3]), lineOf(n[1], n[2]));
  const f2 = -(a[0] * b[0] + a[1] * b[1]) / (a[2] * b[2]); if (!(f2 > 0)) return null;
  const f = Math.sqrt(f2) / long; return f > .55 && f < 2.2 ? f * long : null;
}

// 네 모서리(아랫변 = 벽과 땅이 만나는 선) + 카메라 높이 → 실제 치수
export function solveScale(cal, quad, { camH = DEFAULT_CAM_H, knownW = null } = {}) {
  const unit = { ...cal, D: 1, h: 0 }, p = quad.map(q => pixelToWall(unit, q[0], q[1]));
  if (p.some(v => !v)) return null;
  const x0 = (p[0][0] + p[3][0]) / 2, x1 = (p[1][0] + p[2][0]) / 2, yb = (p[2][1] + p[3][1]) / 2, yt = (p[0][1] + p[1][1]) / 2;
  let D, basis;
  if (knownW) { D = knownW / (x1 - x0); basis = 'known'; }
  else if (yb < -.04) { D = camH / -yb; basis = 'ground'; }
  else { D = 6 / (x1 - x0); basis = 'guess'; }
  const h = -yb * D; // 아랫변을 Y=0 으로
  // 벽 아랫변이 카메라보다 높거나 비슷하면 땅이 아니라 위층의 한 부분이다. base 는 그 아랫변의 땅 위 높이
  const base = h < camH * .3 ? camH - h : 0;
  return { ...cal, D, h, base, basis, wall: { x0: x0 * D, x1: x1 * D, y0: 0, y1: (yt - yb) * D } };
}
export const quadFromWall = (cal, w) => [[w.x0, w.y1], [w.x1, w.y1], [w.x1, w.y0], [w.x0, w.y0]].map(p => worldToPixel(cal, p[0], p[1]));

// 처음 보여줄 벽 영역
export function initialQuad(cal, ground, w, h, sky = null) {
  const unit = { ...cal, D: 1, h: 0 }, m = .05, yb = ground ?? pixelToWall(unit, w / 2, h * .92)?.[1] ?? -.3;
  const mid = pixelToWall(unit, w / 2, h / 2); const y0 = mid ? mid[1] : 0;
  const inside = (x, y) => { const p = worldToPixel(unit, x, y); return p && p[0] > w * m && p[0] < w * (1 - m) && p[1] > h * m && p[1] < h * (1 - m * .3); };
  const L = pixelToWall(unit, w * (m + .005), h / 2), R = pixelToWall(unit, w * (1 - m - .005), h / 2);
  let x0 = L ? L[0] : -1, x1 = R ? R[0] : 1;
  const lim = 3.2; x0 = Math.max(x0, (mid?.[0] ?? 0) - lim); x1 = Math.min(x1, (mid?.[0] ?? 0) + lim);
  for (let k = 0; k < 60 && !(inside(x0, yb) || inside(x0, y0)); k++) x0 += (x1 - x0) * .02;
  for (let k = 0; k < 60 && !(inside(x1, yb) || inside(x1, y0)); k++) x1 -= (x1 - x0) * .02;
  let yt = y0; for (let k = 0; k < 400; k++) { if (![[x0, .12], [(x0 + x1) / 2, -.02], [x1, .12]].every(([x, o]) => { const p = worldToPixel(unit, x, yt + .005); return p && p[1] > -h * o; })) break; yt += .005; }
  if (sky) { // 하늘이 보이면 벽은 지붕선까지만
    const ys = []; for (let i = 0; i < w; i += 4) { if (!sky[i]) continue; const p = pixelToWall(unit, i, sky[i]); if (p && p[0] > x0 && p[0] < x1 && p[1] > yb) ys.push(p[1]); }
    const cols = [...Array(w)].filter((_, i) => { if (i % 4) return false; const p = pixelToWall(unit, i, sky[i] || h * .1); return p && p[0] > x0 && p[0] < x1; }).length;
    if (ys.length > cols * .5) { ys.sort((a, b) => a - b); yt = Math.min(yt, ys[ys.length >> 1]); }
  }
  if (yt < yb + .1) yt = yb + .4;
  return [[x0, yt], [x1, yt], [x1, yb], [x0, yb]].map(p => worldToPixel(unit, p[0], p[1]));
}

// 사진 위쪽에서 이어지는 푸른 하늘이 세로줄마다 어디까지 내려오는지 (0 = 하늘 없음)
export function skyline(rgba, w, h) {
  const out = new Uint16Array(w), at = (x, y) => (y * w + x) * 4;
  for (let x = 0; x < w; x++) {
    let k = at(x, 1), r = rgba[k], g = rgba[k + 1], b = rgba[k + 2]; if (b - r < 18 || r * .3 + g * .59 + b * .11 < 90) continue;
    let y = 2; for (; y < h; y++) { k = at(x, y); if (Math.abs(rgba[k] - r) + Math.abs(rgba[k + 1] - g) + Math.abs(rgba[k + 2] - b) > 36) break; r += (rgba[k] - r) * .3; g += (rgba[k + 1] - g) * .3; b += (rgba[k + 2] - b) * .3; }
    if (y > h * .02 && y < h * .8) out[x] = y;
  }
  return out;
}

// ---------- 간판 자리·크기 추천 ----------
// 창·문처럼 복잡한 곳을 피해 '비어 있는 가로 띠'를 찾는다. 높이 한도는 흔히 만드는 크기(글자 24in, 판 36in)다. 법적 한도가 아니다.
export const LIMITS = { widthRatio: .8, maxW: 10, h: { letters: .6, board: .9 } };
// 간판은 사용자가 잡은 벽 안에만 놓는다. 벽 위(하늘, 윗집)는 보지 않는다.
export function recommend(cal, g, w, h, kind = 'letters', aspect = 0, sky = null) {
  const { x0, x1, y1 } = cal.wall, W = x1 - x0, ppm = Math.min(40, 480 / W), base = cal.base || 0, hMax = LIMITS.h[kind] ?? .6;
  const yLo = base ? 0 : Math.max(0, Math.min(2.1, y1 - 1.2)), yHi = Math.min(y1, 7), nx = Math.max(8, W * ppm | 0), ny = Math.max(4, (yHi - yLo) * ppm | 0);
  const fallback = () => { const bw = Math.min(W * LIMITS.widthRatio, LIMITS.maxW); const bh = Math.min(hMax, bw * .2, y1 * .8); return { x: (x0 + x1) / 2, y: base || y1 < 1.6 ? y1 / 2 : Math.min(2.9, y1 - bh / 2 - .05), w: bw, h: bh, clear: 0, found: false }; };
  if (yHi - yLo < .4) return finish(fallback());
  const im = new Float32Array(nx * ny), ok = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const p = worldToPixel(cal, x0 + (i + .5) / ppm, yLo + (j + .5) / ppm);
    if (p && p[0] > 1 && p[1] > 1 && p[0] < w - 2 && p[1] < h - 2 && !(sky && p[1] < sky[p[0] | 0])) { im[j * nx + i] = g[(p[1] | 0) * w + (p[0] | 0)]; ok[j * nx + i] = 1; }
  }
  const I = new Float64Array((nx + 1) * (ny + 1));
  for (let j = 0; j < ny; j++) for (let i = 0, s = 0; i < nx; i++) {
    const k = j * nx + i; let e = 0;
    if (!ok[k]) e = 1.5; else if (i && j && ok[k - 1] && ok[k - nx]) { const m = Math.abs(im[k] - im[k - 1]) + Math.abs(im[k] - im[k - nx]); e = Math.min(1, Math.max(0, m - 9) / 38); }
    s += e; I[(j + 1) * (nx + 1) + i + 1] = I[j * (nx + 1) + i + 1] + s;
  }
  // 유리창은 낮 사진에서 벽보다 뚜렷이 어둡다
  const L = new Float64Array(I.length), lums = [];
  for (let j = 0; j < ny; j++) for (let i = 0, s = 0; i < nx; i++) { const k = j * nx + i; s += im[k]; if (ok[k] && !(k % 7)) lums.push(im[k]); L[(j + 1) * (nx + 1) + i + 1] = L[j * (nx + 1) + i + 1] + s; }
  lums.sort((a, b) => a - b); const bright = lums[lums.length * .7 | 0] || 128;
  const sum = (T, a, b, c, d) => (T[d * (nx + 1) + c] - T[b * (nx + 1) + c] - T[d * (nx + 1) + a] + T[b * (nx + 1) + a]) / ((c - a) * (d - b));
  const dens = (a, b, c, d) => (I[d * (nx + 1) + c] - I[b * (nx + 1) + c] - I[d * (nx + 1) + a] + I[b * (nx + 1) + a]) / ((c - a) * (d - b));
  let best = null;
  const capW = Math.min(W * LIMITS.widthRatio, LIMITS.maxW);
  for (const fw of [1, .85, .7, .55, .42, .32]) {
    const bw = capW * fw, iw = Math.round(bw * ppm); if (iw < 6) continue;
    for (let bh = hMax; bh >= .2; bh -= .05) {
      const ih = Math.round(bh * ppm); if (ih < 3) break;
      for (let j = 0; j + ih <= ny; j += 1) for (let i = 0; i + iw <= nx; i += Math.max(1, iw / 20 | 0)) {
        const d = dens(i, j, i + iw, j + ih), off = Math.abs((i + iw / 2) / nx - .5), cy = yLo + (j + ih / 2) / ppm, eye = base ? 3 : cy;
        // 실제로 들어가는 간판 넓이(비율 반영)로 점수를 준다
        const sw = aspect ? Math.min(bw, bh * aspect) : bw, sh = aspect ? sw / aspect : bh;
        const m = Math.max(1, Math.round(ih * .35)), around = dens(i, Math.max(0, j - m), i + iw, Math.min(ny, j + ih + m));
        const glass = Math.min(1, Math.max(0, (.62 - sum(L, i, j, i + iw, j + ih) / bright) * 5));
        const s = (1 - glass * .9) * Math.max(.05, 1 - Math.max(0, 2.75 - eye) * .6) * (1 - Math.min(.5, around * 2)) * Math.pow(sw * sh, .45) * Math.pow(bw / capW, .25) * Math.max(0, 1 - d * 7) * (1 - off * .7) * Math.max(.05, 1 - Math.max(0, eye - 3.4) * .13) * (base || y1 < 2 ? 1 - Math.abs(cy / y1 - .5) * .5 : 1);
        if (!best || s > best.s) best = { s, x: x0 + (i + iw / 2) / ppm, y: cy, w: bw, h: bh, clear: 1 - d, found: true };
      }
    }
  }
  return finish(best && best.s > 0 ? best : fallback());
  function finish(b) {
    if (Math.abs(b.x - (x0 + x1) / 2) < W * .04) b.x = (x0 + x1) / 2;
    const pad = .88; let sw = b.w, sh = b.h;
    if (aspect) { sw = Math.min(b.w * pad, b.h * pad * aspect); sh = sw / aspect; }
    return { band: b, x: b.x, y: b.y, w: sw, h: sh, found: b.found };
  }
}
