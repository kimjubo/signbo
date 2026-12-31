// 구글 로그인으로 Gmail 보내기 (웹 전용). 서버 없이 브라우저에서 구글로 바로 보낸다. 받는 권한은 '보내기' 하나뿐이고 토큰은 저장하지 않는다.
export const CLIENT_ID = '1047564268675-9bq211blos1dn0a1eij3jjsj6c9jjocb.apps.googleusercontent.com';
const SCOPE = 'https://www.googleapis.com/auth/gmail.send', enc = new TextEncoder();
export const available = () => !!CLIENT_ID && !window.Native && /^(kimjubo\.github\.io|localhost)$/.test(location.hostname);

let gsi = null, token = null; // token = { value, until }
export const signedIn = () => !!token && Date.now() < token.until;
export const load = () => gsi ||= new Promise((ok, no) => { if (window.google?.accounts?.oauth2) return ok(); const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.onload = ok; s.onerror = () => { gsi = null; s.remove(); no(new Error('load')); }; document.head.append(s); });
/** 누른 직후에 불러야 로그인 창이 막히지 않는다 (load() 는 미리) */
export const signIn = () => new Promise((ok, no) => {
  if (signedIn()) return ok(); if (!window.google?.accounts?.oauth2) return no(new Error('load'));
  google.accounts.oauth2.initTokenClient({ client_id: CLIENT_ID, scope: SCOPE, error_callback: e => no(new Error(e.type || 'popup')),
    callback: r => { if (r.error || !google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) return no(new Error('denied')); token = { value: r.access_token, until: Date.now() + (r.expires_in - 60) * 1000 }; ok(); } }).requestAccessToken();
});

const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 32766) s += btoa(String.fromCharCode(...u8.subarray(i, i + 32766))); return s; };
const wrap = s => s.replace(/.{76}/g, '$&\r\n'), clean = s => String(s).replace(/[\r\n]+/g, ' ').trim();
const word = s => { const out = []; let cur = ''; for (const c of clean(s)) { if (enc.encode(cur + c).length > 42) { out.push(cur); cur = ''; } cur += c; } out.push(cur); return out.map(p => `=?UTF-8?B?${b64(enc.encode(p))}?=`).join('\r\n '); };
const fname = s => `filename*=UTF-8''${encodeURIComponent(clean(s)).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())}; filename="${clean(s).replace(/[^\x20-\x7e]|["\\]/g, '_')}"`;
const html = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`).replace(/\r?\n/g, '<br>');
/** image 는 본문에 보이고 files 는 첨부된다. files = [[이름, 형식, Uint8Array]] */
export function mime({ to, subject, text, image, files }) {
  const A = 'sj_mixed_' + crypto.randomUUID(), R = 'sj_related_' + crypto.randomUUID(), L = [], part = (head, u8) => L.push(...head, 'Content-Transfer-Encoding: base64', '', wrap(b64(u8)));
  L.push(`To: ${to.map(clean).join(', ')}`, `Subject: ${word(subject)}`, 'MIME-Version: 1.0', `Content-Type: multipart/mixed; boundary="${A}"`, '', `--${A}`, `Content-Type: multipart/related; boundary="${R}"`, '', `--${R}`);
  part(['Content-Type: text/html; charset=UTF-8'], enc.encode(`<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5">${html(text)}</div><p><img src="cid:drawing@signjubo" alt="" style="width:100%;max-width:1100px;height:auto"></p>`));
  L.push(`--${R}`); part(['Content-Type: image/jpeg', 'Content-ID: <drawing@signjubo>', `Content-Disposition: inline; ${fname(image[0])}`], image[1]); L.push(`--${R}--`);
  for (const [n, t, d] of files) { L.push(`--${A}`); part([`Content-Type: ${t}`, `Content-Disposition: attachment; ${fname(n)}`], d); }
  L.push(`--${A}--`, ''); return L.join('\r\n');
}
export async function send(mail) {
  // 구글은 거절할 때(401 등) 브라우저에 응답을 가린다: 결과를 모르면 'unknown'
  const r = await fetch('https://gmail.googleapis.com/upload/gmail/v1/users/me/messages/send?uploadType=media', { method: 'POST', headers: { Authorization: 'Bearer ' + token.value, 'Content-Type': 'message/rfc822' }, body: mime(mail) }).catch(() => { token = null; throw new Error('unknown'); });
  if (r.status === 401) token = null; if (!r.ok) throw new Error('send ' + r.status);
}
