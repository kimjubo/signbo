import * as THREE from 'three';
import { OrbitControls } from '../vendor/addons/controls/OrbitControls.js';
import { RoomEnvironment } from '../vendor/addons/environments/RoomEnvironment.js';

const NIGHT = new THREE.Vector3(.25, .29, .4), DAY = new THREE.Vector3(1, 1, 1);
export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    r.setPixelRatio(Math.min(2, devicePixelRatio)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.NeutralToneMapping;
    const s = this.scene = new THREE.Scene(); s.background = new THREE.Color('#c9ced1');
    const pm = new THREE.PMREMGenerator(r); s.environment = pm.fromScene(new RoomEnvironment(), .04).texture;
    this.sun = new THREE.DirectionalLight('#fff6e8', 2.2); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.radius = 5; this.sun.shadow.bias = -.0006;
    s.add(this.sun, this.sun.target);
    this.cam = new THREE.PerspectiveCamera(45, 1, .05, 400); this.cam.matrixAutoUpdate = false;
    this.free = new THREE.PerspectiveCamera(42, 1, .05, 400);
    this.orbit = new OrbitControls(this.free, canvas); this.orbit.enabled = false; this.orbit.enableDamping = false; this.orbit.addEventListener('change', () => this.draw());
    this.orbit.minAzimuthAngle = -1.35; this.orbit.maxAzimuthAngle = 1.35; this.orbit.maxPolarAngle = 2.2; this.orbit.minPolarAngle = .4;
    this.view = 'photo'; this.zoom = 1; this.pan = [0, 0]; this.mix = 0; this.onDraw = () => { };
  }
  setPhoto(img, cal) {
    this.cal = cal; this.iw = cal.w; this.ih = cal.h0;
    this.tex?.dispose(); const t = this.tex = new THREE.Texture(img); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.needsUpdate = true;
    for (const k of ['bg', 'wall', 'shade']) if (this[k]) { this.scene.remove(this[k]); this[k].geometry.dispose(); this[k].material.dispose(); }
    const tint = this.tint ??= { value: DAY.clone() };
    this.bgU = { map: { value: t }, tint, k: { value: new THREE.Vector4() }, size: { value: new THREE.Vector2(this.iw, this.ih) } };
    this.bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.bgU, depthTest: false, depthWrite: false, transparent: false,
      vertexShader: 'varying vec2 n;void main(){n=position.xy;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: 'uniform sampler2D map;uniform vec3 tint;uniform vec4 k;uniform vec2 size;varying vec2 n;void main(){vec2 p=(vec2(n.x,-n.y)*.5+.5)*k.zw;p=(p-k.xy)/size;if(p.x<0.||p.y<0.||p.x>1.||p.y>1.)gl_FragColor=vec4(.105,.115,.12,1.);else gl_FragColor=vec4(texture2D(map,vec2(p.x,1.-p.y)).rgb*tint,1.);}'
    })); this.bg.frustumCulled = false; this.bg.renderOrder = -10; this.scene.add(this.bg);
    // 사진을 벽면에 되쏜 평면
    const w = cal.wall, mx = Math.min(4, (w.x1 - w.x0) * .35), x0 = w.x0 - mx, x1 = w.x1 + mx, y1 = w.y1 + 1.5;
    const geo = new THREE.PlaneGeometry(x1 - x0, y1); geo.translate((x0 + x1) / 2, y1 / 2, 0);
    const v = a => new THREE.Vector3(...a);
    this.wall = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { map: { value: t }, tint, r1: { value: v(cal.r1) }, r2: { value: v(cal.r2) }, r3: { value: v(cal.r3) }, c: { value: new THREE.Vector3(0, cal.h, cal.D) }, f: { value: cal.f }, pp: { value: new THREE.Vector2(cal.cx, cal.cy) }, size: { value: new THREE.Vector2(this.iw, this.ih) } },
      vertexShader: 'varying vec3 P;void main(){P=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'uniform sampler2D map;uniform vec3 tint,r1,r2,r3,c;uniform float f;uniform vec2 pp,size;varying vec3 P;void main(){vec3 d=P-c;vec3 q=r1*d.x+r2*d.y+r3*d.z;if(q.z<.001)discard;vec2 p=(pp+f*q.xy/q.z)/size;if(p.x<0.||p.y<0.||p.x>1.||p.y>1.)discard;gl_FragColor=vec4(texture2D(map,vec2(p.x,1.-p.y)).rgb*tint,1.);}'
    })); this.scene.add(this.wall);
    this.shade = new THREE.Mesh(new THREE.PlaneGeometry(80, 40), new THREE.ShadowMaterial({ opacity: .42 })); this.shade.receiveShadow = true; this.shade.position.set((w.x0 + w.x1) / 2, 8, .002); this.scene.add(this.shade);
    const cx = (w.x0 + w.x1) / 2; this.sun.position.set(cx - 4, 9, 7); this.sun.target.position.set(cx, 3, 0);
    const c = this.sun.shadow.camera, e = Math.min(12, (w.x1 - w.x0) * .75 + 1); c.left = -e; c.right = e; c.top = 6; c.bottom = -6; c.near = .5; c.far = 30; c.updateProjectionMatrix();
    this.zoom = 1; this.pan = [0, 0]; this.resetFree();
  }
  resetFree() {
    const w = this.cal.wall, W = w.x1 - w.x0, cx = (w.x0 + w.x1) / 2, y = Math.min(w.y1 * .55, 2.6), a = Math.max(.4, this.canvas.clientWidth / this.canvas.clientHeight);
    const d = Math.max(W * .56 / Math.tan(21 * Math.PI / 180) / Math.min(a, 1.4), 4);
    this.orbit.target.set(cx + ((this.focus?.x ?? cx) - cx) * .3, y, 0); this.free.position.set(this.orbit.target.x + d * .5, this.orbit.target.y - d * .06, d * .82); this.orbit.minDistance = .8; this.orbit.maxDistance = d * 3; this.free.lookAt(this.orbit.target); this.free.updateMatrixWorld();
  }
  setSign(g) { if (this.sign) { this.scene.remove(this.sign); this.sign.traverse(o => { o.geometry?.dispose(); for (const m of [o.material].flat()) { m?.map?.dispose(); m?.dispose(); } }); } this.sign = g; this.box = null; if (g) this.scene.add(g); this.draw(); }
  setNight(n) { this.tint ??= { value: new THREE.Vector3() }; this.tint.value.copy(n ? NIGHT : DAY); this.sun.intensity = n ? .12 : 2.2; this.scene.environmentIntensity = n ? .1 : .75; this.scene.background.set(n ? '#14181c' : '#c9ced1'); if (this.shade) this.shade.material.opacity = n ? .05 : .42; }
  setView(v, animate = true) {
    if (v === this.view && this.mix === (v === 'photo' ? 0 : 1)) return; this.view = v; if (v === '3d') this.resetFree();
    const from = this.mix, to = v === 'photo' ? 0 : 1, t0 = performance.now(), dur = animate && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 650 : 0; this.orbit.enabled = false;
    const step = () => { const t = dur ? Math.min(1, (performance.now() - t0) / dur) : 1, e = t * t * (3 - 2 * t); this.mix = from + (to - from) * e; this.draw(); if (t < 1) requestAnimationFrame(step); else this.orbit.enabled = v === '3d'; }; step();
  }
  // 사진 px → 화면 px
  photoFit(W = this.vw, H = this.vh) { const s = Math.min(W / this.iw, H / this.ih) * this.zoom; return { s, ox: (W - this.iw * s) / 2 + this.pan[0], oy: (H - this.ih * s) / 2 + this.pan[1] }; }
  // 가까운 한계를 간판 거리에 맞춘다. 너무 가까우면 먼 간판에서 앞면과 테두리의 앞뒤가 뒤섞여 찢어져 보인다
  nearFor(inv) {
    if (!this.sign) return .05; const b = this.box ??= new THREE.Box3().setFromObject(this.sign), v = new THREE.Vector3(); let d = 1e9;
    for (let i = 0; i < 8; i++) d = Math.min(d, -v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(inv).z);
    return Math.max(.05, Math.min(40, d * .5));
  }
  photoCamera(W, H, fit) {
    const c = this.cal, { s, ox, oy } = fit, f = 400, m = new THREE.Matrix4(), p = new THREE.Matrix4();
    m.set(c.r1[0], -c.r1[1], -c.r1[2], 0, c.r2[0], -c.r2[1], -c.r2[2], c.h, c.r3[0], -c.r3[1], -c.r3[2], c.D, 0, 0, 0, 1); const n = this.nearFor(m.clone().invert());
    p.set(2 * s * c.f / W, 0, -(2 * (s * c.cx + ox) / W - 1), 0, 0, 2 * s * c.f / H, -(1 - 2 * (s * c.cy + oy) / H), 0, 0, 0, -(f + n) / (f - n), -2 * f * n / (f - n), 0, 0, -1, 0);
    return { m, p };
  }
  applyCam(m, p) { const c = this.cam; c.matrix.copy(m); c.matrixWorld.copy(m); c.matrixWorldInverse.copy(m).invert(); c.projectionMatrix.copy(p); c.projectionMatrixInverse.copy(p).invert(); c.matrixWorldAutoUpdate = false; }
  resize() { const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w || !h) return; this.vw = w; this.vh = h; this.r.setSize(w, h, false); this.free.aspect = w / h; this.free.updateProjectionMatrix(); this.draw(); }
  draw() { if (!this.cal || !this.vw || this.q) return; this.q = requestAnimationFrame(() => { this.q = 0; this.render(); }); }
  render() {
    const W = this.vw, H = this.vh, fit = this.photoFit(), a = this.photoCamera(W, H, fit); this.free.updateMatrixWorld();
    if (this.mix > 0) { this.free.near = Math.min(this.nearFor(this.free.matrixWorldInverse.copy(this.free.matrixWorld).invert()), Math.max(.05, this.free.position.z * .5)); this.free.updateProjectionMatrix(); }
    if (this.mix > 0) {
      const P = [new THREE.Vector3(), new THREE.Vector3()], Q = [new THREE.Quaternion(), new THREE.Quaternion()], S = new THREE.Vector3();
      a.m.decompose(P[0], Q[0], S); this.free.matrixWorld.decompose(P[1], Q[1], S);
      a.m.compose(P[0].lerp(P[1], this.mix), Q[0].slerp(Q[1], this.mix), new THREE.Vector3(1, 1, 1));
      const e = a.p.elements, g = this.free.projectionMatrix.elements; for (let i = 0; i < 16; i++) e[i] += (g[i] - e[i]) * this.mix;
    }
    this.applyCam(a.m, a.p); const photo = this.mix === 0; this.bg.visible = photo; this.wall.visible = !photo; this.bgU.k.value.set(fit.ox / fit.s, fit.oy / fit.s, W / fit.s, H / fit.s);
    this.r.render(this.scene, this.cam); this.onDraw();
  }
  project(x, y, z = 0) { const v = new THREE.Vector3(x, y, z).applyMatrix4(this.cam.matrixWorldInverse).applyMatrix4(this.cam.projectionMatrix); return [(v.x + 1) / 2 * this.vw, (1 - v.y) / 2 * this.vh]; }
  hitWall(sx, sy, z = 0) { const n = new THREE.Vector3(sx / this.vw * 2 - 1, 1 - sy / this.vh * 2, .5).applyMatrix4(this.cam.projectionMatrixInverse).applyMatrix4(this.cam.matrixWorld), o = new THREE.Vector3().setFromMatrixPosition(this.cam.matrixWorld), d = n.sub(o).normalize(); if (Math.abs(d.z) < 1e-5) return null; const t = (z - o.z) / d.z; return t > 0 ? [o.x + d.x * t, o.y + d.y * t] : null; }
  // 원본 비율 합성 이미지
  snapshot(max = 2048) {
    const k = Math.min(1, max / Math.max(this.iw, this.ih)), W = Math.round(this.iw * k), H = Math.round(this.ih * k), pr = this.r.getPixelRatio(), mix = this.mix;
    this.r.setPixelRatio(1); this.r.setSize(W, H, false); const fit = { s: k, ox: 0, oy: 0 }, c = this.photoCamera(W, H, fit); this.applyCam(c.m, c.p);
    this.bg.visible = true; this.wall.visible = false; this.bgU.k.value.set(0, 0, W / k, H / k); this.r.render(this.scene, this.cam); const url = this.canvas.toDataURL('image/jpeg', .92);
    this.r.setPixelRatio(pr); this.mix = mix; this.r.setSize(this.vw, this.vh, false); this.render(); return url;
  }
}
