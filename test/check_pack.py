import zipfile,sys,json,struct,re
z=zipfile.ZipFile(sys.argv[1]); print('zip test',z.testzip(),[i.filename for i in z.infolist()])
d=z.read('cut.dxf').decode().split('\r\n'); p=[(d[i].strip(),d[i+1]) for i in range(0,len(d)-1,2)]
xs=[];ys=[];inV=False;n=0
for c,v in p:
    if c=='0': inV=v=='VERTEX'; n+=v=='POLYLINE'
    elif inV and c=='10': xs.append(float(v))
    elif inV and c=='20': ys.append(float(v))
print('DXF polylines',n,'size mm %.1f x %.1f'%(max(xs)-min(xs),max(ys)-min(ys)))
g=z.read('model.glb'); assert g[:4]==b'glTF'; L=struct.unpack('<I',g[12:16])[0]; j=json.loads(g[20:20+L])
mn=[9]*3;mx=[-9]*3
for m in j['meshes']:
    for q in m['primitives']:
        a=j['accessors'][q['attributes']['POSITION']]
        mn=[min(a_,b) for a_,b in zip(mn,a['min'])]; mx=[max(a_,b) for a_,b in zip(mx,a['max'])]
print('GLB size m',[round(b-a,4) for a,b in zip(mn,mx)],'meshes',len(j['meshes']))
s=z.read('cut.svg').decode(); print('SVG',re.search(r'width="[^"]+" height="[^"]+"',s)[0]); print(z.read('specs.csv').decode('utf-8-sig'))
