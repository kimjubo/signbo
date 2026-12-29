// 디버그 앱 화면 안에서 식을 실행: node cdp.mjs "식"
const l=await (await fetch('http://127.0.0.1:9333/json')).json(); const w=new WebSocket(l[0].webSocketDebuggerUrl);
w.onopen=()=>w.send(JSON.stringify({id:1,method:'Runtime.evaluate',params:{expression:process.argv[2],awaitPromise:true,returnByValue:true}}));
w.onmessage=m=>{const r=JSON.parse(m.data); if(r.id===1){console.log(JSON.stringify(r.result.result?.value??r.result));process.exit(0);}}; setTimeout(()=>{console.log('timeout');process.exit(1)},20000);
