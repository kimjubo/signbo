// 개발용: 종류·세트 미리보기 그림을 앱 엔진으로 뽑는다 (배포 때 지운다)
import * as THREE from 'three';
import { RoomEnvironment } from './vendor/addons/environments/RoomEnvironment.js';
import { buildArt } from './js/art.js';
import { buildSign, KINDS, signHeight } from './js/sign.js';
const W = 528, H = 352, r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(W, H); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.NeutralToneMapping;
const env = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), .04).texture;
export async function shot(s, yaw, name, wallC = '#6f7a82', fit = .84) {
  const art = await buildArt(s.content); if (!KINDS[s.kind].board) s.h = s.w / art.aspect; s.x = s.y = 0; const scene = new THREE.Scene(); scene.background = new THREE.Color(wallC).multiplyScalar(.2); scene.environment = env; const day = s.light === 'none'; scene.environmentIntensity = day ? .8 : .2;
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(30, 20), new THREE.MeshStandardMaterial({ color: wallC, roughness: .95 })); wall.receiveShadow = true; scene.add(wall);
  const sun = new THREE.DirectionalLight('#fff4e6', day ? 1.8 : .35); sun.position.set(-3, 5, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 4; const c = sun.shadow.camera; c.left = c.bottom = -4; c.right = c.top = 4; sun.shadow.bias = -.0006; scene.add(sun);
  const g = buildSign(s, art, !day); scene.traverse(o => o); const w2 = new THREE.Group(); w2.add(g); scene.add(w2); g.traverse(o => { if (o.name === 'glow' && o.material.uniforms) o.material.uniforms.base.value.set(wallC).convertLinearToSRGB(); });
  const cam = new THREE.PerspectiveCamera(28, W / H, .05, 100), box = new THREE.Box3(); g.traverse(o => { if (o.isMesh && o.name !== 'glow') box.expandByObject(o); }); const ctr = box.getCenter(new THREE.Vector3()), dir = new THREE.Vector3(Math.sin(yaw), -.12, Math.cos(yaw)).normalize(); let d = .5; // 화면에 꽉 차게
  const pts = []; for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) pts.push(new THREE.Vector3(x, y, z));
  for (; d < 40; d *= 1.02) { cam.position.copy(ctr).addScaledVector(dir, d); cam.lookAt(ctr); cam.updateMatrixWorld(); if (pts.every(p => { const q = p.clone().project(cam); return q.z < 1 && Math.abs(q.x) < fit && Math.abs(q.y) < fit; })) break; }
  r.render(scene, cam); const b = await new Promise(k => r.domElement.toBlob(k, 'image/jpeg', .86)); await fetch('/__save/' + name + '.jpg', { method: 'POST', body: b }); return b.size;
}
