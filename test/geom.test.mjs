// 정답을 아는 합성 벽 사진을 그려서, 치수를 얼마나 정확히 되찾는지 본다
import * as G from '../app/src/main/assets/js/geom.js';
import assert from 'node:assert';
const w=800,h=600,f=600,D2R=Math.PI/180;
const paint=(x,y,W)=>{ if(y<0)return 95; if(!(Math.abs(x)<W/2&&y<5))return 225;
  if(x>-W/2+.4&&x<.6&&y>.6&&y<2.4)return 50; if(x>1.1&&x<2&&y<2.2)return 70;
  for(let k=0;k<3;k++){const q=-W/2+.6+k*W/3;if(x>q&&x<q+1.1&&y>3.6&&y<4.6)return 60;} return 170; };
let bad=0;
for(const [yaw,pitch,roll,D] of [[0,3,0,8],[25,5,0,8],[-35,4,1,9],[15,-2,-1.5,7],[40,8,0,10]]){
  const up=G.upFromTilt(pitch*D2R,roll*D2R), W=6;
  const truth={f,cx:w/2,cy:h/2,...G.basisFromUp(up,yaw*D2R),D,h:1.5};
  const c=G.pixelToWall({...truth},w/2,h/2)[0]; // 벽 중앙이 화면에 오게 이동
  const g=new Float32Array(w*h),N=4;
  for(let v=0;v<h;v++)for(let u=0;u<w;u++){let a=0;for(let i=0;i<N;i++)for(let j=0;j<N;j++){const p=G.pixelToWall(truth,u+(i+.5)/N,v+(j+.5)/N);a+=p?paint(p[0]-c,p[1],W):225;}
    g[v*w+u]=a/N/N+((Math.sin(u*12.9898+v*78.233)*43758.5453)%1)*3;}
  const segs=G.detectSegments(g,w,h);
  for(const known of [true,false]){
    const pose=G.estimatePose(segs,f,w/2,h/2,known?up:null), cal={f,cx:w/2,cy:h/2,...pose};
    const gr=G.estimateGround(cal,segs,g,w,h), s=G.solveScale(cal,G.initialQuad(cal,gr,w,h));
    // 실제 벽 양 끝(6m)을 추정 좌표계로 재보기
    const L=G.worldToPixel(truth,c-3,1.5),R=G.worldToPixel(truth,c+3,1.5);
    const m=G.pixelToWall(s,...R)[0]-G.pixelToWall(s,...L)[0];
    const err=(m/6-1)*100;
    // 사용자가 벽 모서리를 정확히 맞춘 경우
    const q=[[c-3,5],[c+3,5],[c+3,0],[c-3,0]].map(p=>G.worldToPixel(truth,...p));
    const s2=G.solveScale({f,cx:w/2,cy:h/2,...G.poseFromQuad(q,f,w/2,h/2)},q), W2=s2.wall.x1-s2.wall.x0;
    const rec=G.recommend(s2,g,w,h,'letters',5);
    console.log(`yaw ${yaw} pitch ${pitch} roll ${roll} ${known?'센서O':'센서X'} → yaw ${pose.yaw.toFixed(1)} 6m벽 자동 ${m.toFixed(2)}m (${err.toFixed(1)}%) 모서리맞춤 ${W2.toFixed(3)}m | 추천 ${rec.w.toFixed(2)}x${rec.h.toFixed(2)} @y${rec.y.toFixed(2)}`);
    assert(Math.abs(W2-6)<.02); const yb=rec.y-rec.h/2,yt=rec.y+rec.h/2; assert(yb>=2.35&&yt<=3.65,'추천이 창·문을 가림');
    if(known&&Math.abs(err)>5)bad++;
  }}
assert.equal(bad,0,'센서 있는데 오차 5% 초과'); console.log('OK');
// 간판 추천은 언제나 사용자가 잡은 벽 안이어야 한다: 큰 벽, 낮은 벽, 위층의 좁은 띠 (위쪽은 하늘처럼 비어 있다)
{ const g=new Float32Array(w*h).fill(200), cal={f,cx:w/2,cy:h/2,...G.basisFromUp(G.upFromTilt(6*D2R,0),0)}, t={...cal,D:12,h:1.5};
  for(const [x0,x1,y0,y1] of [[-3,3,0,4],[-3,3,0,2.6],[-2,2,0,1.2],[-2.6,2.6,5,5.8],[-2.6,2.6,4,7],[-1,1,3,3.3]]) for(const knownW of [null,x1-x0]) for(const [kind,asp] of [['letters',8.7],['board',4],['board',0],['letters',1]]){
    const q=[[x0,y1],[x1,y1],[x1,y0],[x0,y0]].map(p=>G.worldToPixel(t,...p)), s=G.solveScale(cal,q,{knownW}), r=G.recommend(s,g,w,h,kind,asp), W=s.wall;
    assert(r.y-r.h/2>=-.011&&r.y+r.h/2<=W.y1+.011&&r.x-r.w/2>=W.x0-.011&&r.x+r.w/2<=W.x1+.011,`간판이 벽 밖: 벽 ${[x0,x1,y0,y1]} ${kind} ${asp} → ${[r.x,r.y,r.w,r.h].map(v=>v.toFixed(2))} / ${W.y1.toFixed(2)}`);
    if(knownW&&y0>=3)assert(Math.abs(s.base-y0)<.05,'땅 위 높이'); } }
console.log('벽 안 배치 OK');
