// 앱 화면(assets)을 그대로 웹 배포본 web/dist 로 만든다: node web/build.mjs [공개 주소]
// 주소를 주면 공유 미리보기(OG)에 절대 주소가 들어간다. 예: node web/build.mjs https://signjubo.example
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), src = path.join(here, '../app/src/main/assets'), out = path.join(here, 'dist'), url = (process.argv[2] || '').replace(/\/$/, '');
fs.rmSync(out, { recursive: true, force: true }); fs.cpSync(src, out, { recursive: true }); fs.cpSync(path.join(here, 'extra'), out, { recursive: true });
const list = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? list(path.join(d, e.name)) : [path.relative(out, path.join(d, e.name)).replace(/\\/g, '/')]);
const desc = 'Take a photo of your building and see a real 3D sign on it, sized from the photo. Get DXF, PDF and 3D files for your sign shop. Free.', title = 'SignBo: see your sign on your building';
let h = fs.readFileSync(path.join(out, 'index.html'), 'utf8').replace('<title>SignBo</title>', `<title>${title}</title>`).replace('<!--web-->', `<meta name="description" content="${desc}">
<meta property="og:type" content="website"><meta property="og:title" content="${title}"><meta property="og:description" content="${desc}">
<meta property="og:image" content="${url ? url + '/' : ''}og.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">${url ? `\n<meta property="og:url" content="${url}/"><link rel="canonical" href="${url}/">` : ''}
<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-192.png"><link rel="apple-touch-icon" href="icon-192.png"><meta name="theme-color" content="#ffffff">`)
  .replace(/script-src 'self'/, "$& https://accounts.google.com/gsi/client").replace(/style-src 'self'/, "$& https://accounts.google.com/gsi/style").replace(/connect-src 'self'/, "$& https://accounts.google.com/gsi/ https://gmail.googleapis.com").replace(/default-src/, "frame-src https://accounts.google.com/gsi/; $&") // 구글 로그인은 웹에서만
  .replace('data-t>Sign guide</button>', `$&<a class="link" href="privacy.html" data-t>Privacy</a>`) // 첫 화면 개인정보 링크(구글 확인에 필요)
  .replace('</body>', `<script>if('serviceWorker' in navigator&&isSecureContext)navigator.serviceWorker.register('sw.js').catch(()=>{});</script>\n</body>`);
fs.writeFileSync(path.join(out, 'index.html'), h);
const files = list(out).filter(f => f !== 'sw.js'), hash = crypto.createHash('sha1'); for (const f of files) hash.update(f).update(fs.readFileSync(path.join(out, f)));
const core = files.filter(f => /^(index\.html|app\.css|js\/|vendor\/.*\.js|sample\/|thumbs\/|icon|manifest)/.test(f) || /^fonts\/(Righteous-Regular|Poppins-SemiBold)\.ttf$/.test(f)); // 나머지 글꼴은 쓸 때 저장
// 화면과 코드는 늘 새로 받고(인터넷이 없을 때만 저장본), 글꼴·그림은 저장본을 먼저 쓴다. 저장본을 먼저 주던 옛 버전(signjubo-)이 열려 있으면 한 번 새로 연다
fs.writeFileSync(path.join(out, 'sw.js'), `// 인터넷 없이도 열린다
const V='signbo-${hash.digest('hex').slice(0, 10)}',CORE=${JSON.stringify(['./', ...core.filter(f => f !== 'index.html')])};
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(CORE.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil((async()=>{const k=await caches.keys(),old=k.some(n=>n.startsWith('signjubo-'));await Promise.all(k.filter(n=>/^sign(jubo|bo)-/.test(n)&&n!==V).map(n=>caches.delete(n)));await self.clients.claim();
if(old)for(const c of await self.clients.matchAll({type:'window'}))c.navigate(c.url).catch(()=>{});})()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
const page=e.request.mode==='navigate',fresh=page||/\\.(js|css|html|webmanifest)$/.test(u.pathname),key=page&&!u.pathname.endsWith('/privacy.html')?'./':e.request;
e.respondWith(caches.open(V).then(async c=>{const get=async()=>{const r=await fetch(page?u.href:e.request,fresh?{cache:'no-cache'}:{});if(r.ok&&r.status===200)c.put(key,r.clone());return r;};
if(!fresh)return await c.match(key)||get();try{return await get();}catch(x){const m=await c.match(key);if(m)return m;throw x;}}));});
`);
console.log('web/dist', files.length + 1, 'files', (files.reduce((s, f) => s + fs.statSync(path.join(out, f)).size, 0) / 1e6).toFixed(1) + ' MB');
