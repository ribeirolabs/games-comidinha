const {chromium}=require('playwright');const [W,H,mode='good',rounds='1',tag='a']=process.argv.slice(2);
(async()=>{const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});const p=await b.newPage({viewport:{width:+W,height:+H}});
p.on('pageerror',e=>console.log('ERR',e.stack.slice(0,500)));p.on('console',m=>{if(m.type()=='error'&&!/ERR_|fonts/.test(m.text()))console.log('C',m.text())});
await p.goto('file://'+__dirname+'/index.html');let n=0;const shot=async s=>p.screenshot({path:__dirname+`/capturas/s_${tag}_${String(n++).padStart(2,'0')}_${s}.png`});
await p.waitForTimeout(1500);await shot('title');await p.evaluate(m=>{if(m=='raw')game.CFG.pedidos.unshift(['egg','rice','tomato'])},mode);await p.click('#go');
const st=()=>p.evaluate(()=>({m:game.mode,h:game.hint,s:game.served,said:game.said,its:(game.its||[]).map(i=>[i.id,i.st,+i.t.toFixed(1),i.raw,i.ok])}));
const until=async(f,ms=60000)=>{const t=Date.now();let s;while(Date.now()-t<ms){s=await st();if(f(s))return s;await p.waitForTimeout(80)}await shot('STUCK');throw Error('stuck '+JSON.stringify(s))};
const tap=async a=>{await p.mouse.move(...a);await p.mouse.down();await p.waitForTimeout(40);await p.mouse.up()};
const drag=async(a,c,sn)=>{await p.mouse.move(...a);await p.mouse.down();await p.mouse.move((a[0]+c[0])/2,(a[1]+c[1])/2,{steps:6});if(sn){await p.waitForTimeout(250);await shot(sn)}await p.mouse.move(...c,{steps:6});await p.mouse.up()};
try{for(let r=0;r<+rounds;r++){
let s=await until(s=>s.m=='salon'&&s.h);await p.waitForTimeout(300);await shot('salao');if(mode=='raw'){const c=await p.evaluate(()=>game.project([.2,1,1.8]));await drag(c,s.h.a,'arrastar')}else await tap(s.h.a);await until(s=>/Eu quero/.test(s.said));await p.waitForTimeout(1900);await shot('pedido');
s=await until(s=>s.m=='salon'&&s.h);await p.waitForTimeout(200);await shot('cozinha');await tap(s.h.a);
s=await until(s=>s.m=='cut'||s.m=='stove');if(s.m=='cut'){await p.waitForTimeout(600);for(let q=0;q<4;q++){s=await until(s=>s.h);await shot('linha');await drag(s.h.a,s.h.b);await p.waitForTimeout(500)}await shot('cortado');if(mode=='cut'){await b.close();return}}
s=await until(s=>s.m=='stove');const k=s.its.length;for(let i=0;i<k;i++){s=await until(s=>s.its.some(x=>x[1]=='raw')&&s.h?.b);await drag(s.h.a,s.h.b,i==0?'levar':0);await p.waitForTimeout(500)}
for(let i=0;i<k;i++){const ok=x=>x[1]=='cook'&&(mode=='raw'?(x[0]=='egg'?x[2]>x[3]+.5:x[2]>2):mode=='good'?x[2]>x[3]+.6:x[2]>x[3]+x[4]+3.2);if(i==0){await until(s=>s.its.some(x=>x[1]=='cook'&&x[2]>2));await shot('fritando')}
s=await until(s=>s.its.some(ok)&&(s.h||mode=='raw'));await p.waitForTimeout(100);await shot('ponto');console.log(JSON.stringify(s.its));if(mode=='raw'&&!s.its.some(x=>x[0]=='egg'&&ok(x)))await tap(await p.evaluate(()=>{const q=game.its.find(x=>x.id=='rice');let n=q.n;while(n.par)n=n.par;return game.project([game.SX+q.sl[0],.6,q.sl[1]])}));else await tap(s.h.a);await p.waitForTimeout(300)}
s=await until(s=>s.m=='plate'&&s.h);await shot('montar');for(let i=0;i<5;i++){s=await until(s=>s.h);if(!s.h.b)break;await drag(s.h.a,s.h.b);await p.waitForTimeout(600)}await shot('prato');s=await st();await tap(s.h.a);
s=await until(s=>s.m=='salon'&&s.h);await p.waitForTimeout(300);await shot('levar');await tap(s.h.a);await until(s=>/Eca|Ué|Hum|Nossa|Uau/.test(s.said));await p.waitForTimeout(900);await shot('reacao');console.log((await st()).said)}
const fps=await p.evaluate(()=>new Promise(r=>{let n=0,t=performance.now();(function f(){n++;performance.now()-t>1500?r(n/1.5):requestAnimationFrame(f)})()}));await until(s=>s.m=='salon'&&s.h);await shot('fim');console.log('done fps(sw)',fps,JSON.stringify(await st()))}catch(e){console.log(e.message)}
await b.close()})();
