// 서비스워커: 옛 저장본(signjubo-)에서 넘어올 때와 인터넷이 없을 때를 흉내 낸다. node web/build.mjs 다음에 실행
import fs from 'node:fs'; import vm from 'node:vm'; import assert from 'node:assert';
const store = new Map(), on = {}, moved = []; let net = {}, online = true; const base = 'https://x.test/signbo/', abs = k => new URL(k.url || k, base).href;
const cache = n => { const m = store.get(n) || store.set(n, new Map()).get(n); return { addAll: async l => { for (const q of l) m.set(abs(q), new Response('v2 ' + abs(q))); }, match: async k => m.get(abs(k))?.clone(), put: async (k, r) => void m.set(abs(k), r) }; };
const self = { addEventListener: (k, f) => on[k] = f, skipWaiting: async () => { }, clients: { claim: async () => { }, matchAll: async () => [{ url: base, navigate: async u => moved.push(u) }] } };
class Req { constructor(u) { this.url = abs(u); this.method = 'GET'; this.mode = 'no-cors'; } }
vm.runInNewContext(fs.readFileSync(new URL('../web/dist/sw.js', import.meta.url), 'utf8'), { self, caches: { open: async n => cache(n), keys: async () => [...store.keys()], delete: async n => store.delete(n) }, Request: Req, URL, Response, Promise, location: { origin: 'https://x.test' }, fetch: async q => { if (!online) throw new TypeError('offline'); const u = abs(q); net[u] = (net[u] || 0) + 1; const r = new Response('net ' + u, { status: 200 }); return r; } });
const run = async k => { let p; on[k]({ waitUntil: q => p = q }); await p; }, get = async (u, mode = 'no-cors') => { let p; on.fetch({ request: Object.assign(new Req(u), { mode }), respondWith: q => p = q }); return (await p).text(); };
store.set('signjubo-old', new Map([[base, new Response('v1')]])); store.set('other-app', new Map());
await run('install'); await run('activate'); assert(!store.has('signjubo-old')); assert(store.has('other-app')); assert.deepEqual(moved, [base]); // 옛 버전 화면은 한 번 새로 연다
assert.match(await get('./', 'navigate'), /^net/); assert.match(await get('js/art.js'), /^net/); assert.match(await get('vendor/three.module.min.js'), /^net/); // 늘 새 코드
assert.match(await get('thumbs/set-0.jpg'), /^v2/); await get('fonts/Oswald-Bold.ttf'); await get('fonts/Oswald-Bold.ttf'); assert.equal(net[base + 'fonts/Oswald-Bold.ttf'], 1); // 글꼴은 한 번만
online = false; assert.match(await get('./', 'navigate'), /^net/); assert.match(await get('js/app.js'), /^v2/); assert.match(await get('fonts/Oswald-Bold.ttf'), /^net/); // 인터넷이 없어도 열린다
await run('install'); await run('activate'); assert.equal(moved.length, 1); console.log('서비스워커 OK'); // 다음 갱신부터는 작업 중인 화면을 건드리지 않는다
