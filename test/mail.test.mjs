// 만든 메일을 파이썬 표준 메일 해석기로 다시 읽어 본다: node test/mail.test.mjs
import fs from 'node:fs'; import { execFileSync } from 'node:child_process'; import { fileURLToPath, pathToFileURL } from 'node:url'; import path from 'node:path';
globalThis.window = {}; const here = path.dirname(fileURLToPath(import.meta.url)), g = await import(pathToFileURL(path.join(here, '../app/src/main/assets/js/gmail.js'))), rnd = n => Uint8Array.from({ length: n }, (_, i) => (i * 7919 + (i >> 8)) & 255);
const img = rnd(100001), pdf = rnd(65532), zip = rnd(5_000_003); fs.mkdirSync(path.join(here, 'out'), { recursive: true }); const f = path.join(here, 'out/mail.eml');
fs.writeFileSync(f, g.mime({ to: ['a@example.com', 'b@example.com\r\nBcc: evil@example.com'], subject: '간판 제작 파일: 모퉁이 커피 & 빵집 아주 긴 이름의 가게 😀 2026-12-31', text: '첨부했어요.\n<b>1540 x 176 mm</b>', image: ['모퉁이-drawing.jpg', img], files: [["모퉁이's (1)-drawing.pdf", 'application/pdf', pdf], ['모퉁이-sign-files.zip', 'application/zip', zip]] }));
console.log(execFileSync('python', ['-I', '-X', 'utf8', '-c', `
import email,email.policy,sys
m=email.message_from_bytes(open(sys.argv[1],'rb').read(),policy=email.policy.default)
assert m['subject']=='간판 제작 파일: 모퉁이 커피 & 빵집 아주 긴 이름의 가게 😀 2026-12-31',m['subject']
assert m['bcc'] is None and not m.defects
p=[x for x in m.walk() if not x.is_multipart()]
assert [x.get_content_type() for x in p]==['text/html','image/jpeg','application/pdf','application/zip']
assert [x.get_filename() for x in p[1:]]==['모퉁이-drawing.jpg',"모퉁이's (1)-drawing.pdf",'모퉁이-sign-files.zip'],[x.get_filename() for x in p]
r=lambda n:bytes((i*7919+(i>>8))&255 for i in range(n))
assert [x.get_content()==r(n) for x,n in zip(p[1:],(100001,65532,5000003))]==[True]*3
h=p[0].get_content(); assert 'cid:drawing@signjubo' in h and '<b>1540' not in h and '첨부했어요.<br>' in h and p[1]['content-id']=='<drawing@signjubo>'
assert max(len(l) for l in open(sys.argv[1],'rb').read().split(b'\\r\\n'))<998
print('메일 OK')`, f], { encoding: 'utf8' }).trim());
