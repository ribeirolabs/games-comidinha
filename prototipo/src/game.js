// ===== Ajustes de jogabilidade: mexa aqui =====
const CFG={
 ponto:{fish:{raw:4.5,ok:5.5},egg:{raw:3.5,ok:5.5},rice:{raw:7,ok:8}}, // segundos até ficar no ponto / segundos no ponto
 queima:3.5,           // segundos depois do ponto até queimar de vez
 aperto:.35,okMin:2.5, // quanto o verde encolhe por prato certo, e o mínimo
 pedidos:[['fish','broccoli'],['fish','rice'],['egg','rice','tomato'],['fish','rice','carrot']], // primeiros pedidos, na ordem
};
const $=id=>document.getElementById(id),wait=s=>new Promise(r=>tw.push({t:0,d:s,f(){},r})),tw=[];
const tween=(d,f,e=k=>k*k*(3-2*k))=>new Promise(r=>{tw.push({t:0,d,f:k=>f(e(k)),r})});
const back=k=>1+2.7*(k-1)**3+1.7*(k-1)**2,out=k=>1-(1-k)**3;
let T=0,root,cam,mode='title',tickers=new Set,idle=0,hint=null,busyHint=false;
// ----- som -----
let ac,master,muted=false,loops={};
const audio=()=>{if(ac)return;try{ac=new(window.AudioContext||webkitAudioContext)();master=ac.createGain();master.gain.value=muted?0:.55;const c=ac.createDynamicsCompressor();master.connect(c);c.connect(ac.destination)}catch(e){}};
const note=(f,d=.15,v=.3,type='sine',at=0,f2)=>{if(!ac)return;const t=ac.currentTime+at,o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.008);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g);g.connect(master);o.start(t);o.stop(t+d+.02)};
let nb;const noise=(d,v,f,q=1,at=0,type='bandpass')=>{if(!ac)return;if(!nb){nb=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate);const a=nb.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1}const t=ac.currentTime+at,s=ac.createBufferSource(),b=ac.createBiquadFilter(),g=ac.createGain();s.buffer=nb;s.loop=true;b.type=type;b.frequency.value=f;b.Q.value=q;s.connect(b);b.connect(g);g.connect(master);if(d){g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+d);s.start(t,Math.random());s.stop(t+d)}else{g.gain.value=0;g.gain.linearRampToValueAtTime(v,t+.15);s.start()}return{s,b,g}};
const sfx={pop:()=>note(420,.12,.3,'sine',0,900),tap:()=>note(700,.07,.2,'triangle'),step:()=>noise(.05,.16,500,2),cut:()=>{noise(.13,.6,3800,.8);note(190,.07,.3,'square',.03,90)},plim:()=>{note(1318,.5,.35);note(1760,.7,.3,'sine',.12);note(2637,.7,.12,'sine',.12)},bell:()=>{for(const[f,v]of[[1568,.4],[3140,.15],[4200,.08]])note(f,1.3,v)},door:()=>{note(880,.4,.22);note(698,.6,.22,'sine',.18)},plop:()=>{note(300,.14,.4,'sine',0,120);noise(.1,.2,900)},
 yay:()=>[523,659,784,1047,784,1047].forEach((f,i)=>{note(f,.28,.25,'triangle',i*.11);note(f*2,.2,.08,'sine',i*.11)}),sad:()=>[392,370,349,311].forEach((f,i)=>note(f,i==3?.8:.24,.2,'sawtooth',i*.24,i==3?250:f*.97)),munch:()=>{for(let i=0;i<4;i++)noise(.09,.35,1100+i*90,1.5,i*.28)},burn:()=>{note(300,.3,.15,'sawtooth',0,180)},whoosh:()=>noise(.25,.2,1400,.7),coin:()=>{note(988,.1,.25,'triangle');note(1319,.35,.25,'triangle',.08)}};
const loop=(k,v,f,q)=>{if(loops[k]||!ac)return;loops[k]=noise(0,v,f,q)},stopLoop=k=>{const l=loops[k];if(!l)return;delete loops[k];l.g.gain.linearRampToValueAtTime(0,ac.currentTime+.15);l.s.stop(ac.currentTime+.2)};
// falas: por enquanto mudas. Os diálogos gravados entram aqui depois (s = texto da fala)
const say=s=>{game.said=s};
const lista=a=>a.map(i=>NAME[i]).join(', ').replace(/, ([^,]*)$/,' e $1');
$('snd').onclick=()=>{muted=!muted;if(master)master.gain.value=muted?0:.55;$('on').toggleAttribute('hidden',muted);$('off').toggleAttribute('hidden',!muted)};
document.addEventListener('visibilitychange',()=>{if(!ac)return;if(document.hidden)ac.suspend();else ac.resume()});
// ----- miniaturas das comidas -----
const thumbs={};function thumb(id,v=1){const k=id+v;if(thumbs[k])return thumbs[k];const s=192,g=G(),f=food(id,v);g.add(f);f.r[0]=id=='fish'||id=='egg'?.55:.1;if(id=='carrot'){f.r[1]=2.6;f.r[0]=.3}if(cv.width<s||cv.height<s){cv.width=cv.height=s}
 const big={fish:2.7,egg:2.1,rice:1.75,broccoli:1.35,tomato:1.25,carrot:1.65}[id];render(g,{t:[id=='fish'?.13:id=='carrot'?-.03:0,{fish:.25,rice:.42,broccoli:.45,tomato:.42,egg:.05,carrot:.2}[id],0],w:big,h:big,pitch:.5},0,0,s,s,[0,0,0,0]);const c=document.createElement('canvas');c.width=c.height=s;c.getContext('2d').drawImage(cv,0,cv.height-s,s,s,0,0,s,s);return thumbs[k]=c.toDataURL()}
const img=(id,v)=>{const i=new Image;i.src=thumb(id,v);i.alt=NAME[id];return i};
// ----- balões -----
const bubs=new Set;function bubble(at,items,big,left){const el=document.createElement('div'),inn=document.createElement('div');el.style.cssText='position:absolute;left:0;top:0';inn.className='bub pop'+(big?' big':'')+(left?' l':'');inn.append(...items);inn.style.cssText='left:0;bottom:0;top:auto;width:max-content';el.append(inn);$('bubs').append(el);const b={el,inn,at,left,rm(){el.remove();bubs.delete(b)}};bubs.add(b);return b}
const mark=s=>{const i=document.createElement('i');i.textContent=s;return i};
// ----- câmera -----
const CAM={salon:{t:[.05,1.3,-.8],w:13.3,h:7.1,pitch:.5,sh:9.5},title:{t:[.2,.95,1.7],w:5.2,h:3.7,pitch:.2,sh:8}};
const camTo=(c,d=.7)=>{const a={...cam,t:[...cam.t]};return tween(d,k=>{for(const p of['w','h','pitch','sh'])cam[p]=mix(a[p],c[p],k);cam.t=mix3(a.t,c.t,k)})};
const near=c=>({t:[c.x+.35,1.6,-.6],w:5.6,h:4,pitch:.2,sh:6});
// ----- cena do salão -----
const R=G(),TX=[-4.6,-1.95,.7],TZ=-.9;R.add(salon());TX.forEach(x=>{const t=table(),c=chair();t.p=[x,0,TZ];c.p=[x,0,TZ-1.12];R.add(t,c)});
const chef=person(LOOK[0]);R.add(chef);chef.p=[.2,0,1.8];
const ring=new Node(tor(1.18,.05),'#FFCF45',{unlit:1});ring.vis=false;R.add(ring);
const cust=[];let order=null,carry=null,served=0,nLook=0,spawning=0;
const game=window.game={CFG,project,get mode(){return mode},get cust(){return cust},get order(){return order},get carry(){return carry},get served(){return served},get SX(){return SX},get hint(){return hint&&hint()},said:''};
async function spawn(){const free=[0,1,2].filter(i=>!cust.some(c=>c.i==i));if(!free.length)return;const i=served==0&&!cust.length?1:free[Math.floor(Math.random()*free.length)],L=LOOK[1+nLook++%5],n=person(L);n.sit=1;n.pose='table';n.p=[TX[i],.16,TZ-.98];n.scale(.01);R.add(n);
 const c={i,x:TX[i],L,n,st:'in'};cust.push(c);sfx.door();await tween(.5,k=>n.scale(k),back);c.st='wait';n.pose='wave';c.b=bubble(()=>[c.x+.45,2.55,TZ-.9],[mark('!')]);sfx.pop()}
let nOrd=0;function newItems(){if(nOrd<CFG.pedidos.length)return[...CFG.pedidos[nOrd++]];nOrd++;const r=a=>a[Math.floor(Math.random()*a.length)],o=[r(['fish','egg'])];if(Math.random()<.65)o.push('rice');const v=[...VEG].sort(()=>Math.random()-.5);o.push(...v.slice(0,o.length>1?1:1+Math.floor(Math.random()*2)));return o}
let stepT=0;async function walk(pts,face){chef.walk=1;let last=[chef.p[0],chef.p[2]];for(const q of pts){const a=last,d=Math.hypot(q[0]-a[0],q[1]-a[1]);if(d<.05)continue;const an=Math.atan2(q[0]-a[0],q[1]-a[1]);await tween(d/4.4,k=>{chef.p[0]=mix(a[0],q[0],k);chef.p[2]=mix(a[1],q[1],k);let e=an-chef.r[1];e=Math.atan2(Math.sin(e),Math.cos(e));chef.r[1]+=e*.2;if(T-stepT>.28){stepT=T;sfx.step()}},k=>k);last=q}
 chef.walk=0;if(face!=null){const a=chef.r[1];let e=face-a;e=Math.atan2(Math.sin(e),Math.cos(e));await tween(.18,k=>chef.r[1]=a+e*k)}}
const LANE=1.25,route=(x,z)=>{const p=[];if(chef.p[2]<LANE-.1)p.push([chef.p[0],LANE]);if(z<LANE-.1){p.push([x,Math.max(LANE,Math.min(chef.p[2],LANE+.3))])}p.push([x,z]);return p};
const toTable=c=>walk(route(c.x+1.22,TZ+.1),-1.95);
async function goCustomer(c){mode='busy';hint=null;sfx.tap();ring.vis=false;
 if(carry&&c!==order.c){await toTable(c);say('Esse não é meu!',c.L.pitch);await tween(.6,k=>c.n.r[1]=Math.sin(k*PI*4)*.25);mode='salon';return salonHint()}
 await toTable(c);if(carry)return deliver(c);
 if(!order){c.b?.rm();chef.pose='note';c.n.pose='table';await camTo(near(c));order={c,items:c.items||=newItems()};await showOrder(c,`Eu quero ${lista(order.items)}, por favor!`);c.st='ordered';ticket()}
 else if(c===order.c){c.b?.rm();chef.pose='note';await camTo(near(c));await showOrder(c,`Eu quero ${lista(order.items)}!`)}
 else{say('Já, já eu volto!',1.3);await wait(1.1);mode='salon';return salonHint()}
 chef.pose='idle';await camTo(CAM.salon);mode='salon';say('Agora vamos para a cozinha!',1.3);salonHint()}
async function showOrder(c,txt){const b=bubble(()=>[c.x-.55,2.0,TZ-.6],[],1,1);say(txt,c.L.pitch);for(const i of order.items){const m=img(i,1);m.className='pop';b.inn.append(m);sfx.pop();await wait(.6)}await wait(1.7);b.rm()}
function ticket(){$('tk').replaceChildren(...(order?order.items.map(i=>img(i,1)):[]));$('tk').hidden=!order}
function salonHint(){idle=served<1?1e3:0;ring.vis=true;if(order&&!carry){ring.p=[4.4,.04,-1.1];ring.s=[1.35,1,.8];hint=()=>({a:project([4.4,1.2,-2.4])})}else{const c=carry?order.c:cust.find(c=>c.st=='wait');if(!c){ring.vis=false;hint=null;return}ring.s=[1,1,1];ring.p=[c.x,.04,TZ];hint=()=>({a:project([c.x,1.35,TZ-.6])})}}
// tocar ou arrastar a chef até o destino
const trail=[];for(let i=0;i<9;i++){const d=C('#FFCF45',.11,.03,.028,[0,.04,0],{unlit:1});d.vis=false;R.add(d);trail.push(d)}
let dragChef=false;const pickC=(x,y)=>{let b=null,m=Math.max(80,VH*.17);for(const c of cust){if(c.st=='in'||c.st=='out')continue;for(const h of[.75,1.7]){const p=project([c.x,h,TZ-.5]),d=Math.hypot(p[0]-x,p[1]-y);if(d<m){m=d;b=c}}}return b};
const isKit=(x,y)=>ray(x,y,.9,cam)[0]>2.5;
const salonIn={down(x,y){const p=project([chef.p[0],1,chef.p[2]]);dragChef=Math.hypot(p[0]-x,p[1]-y)<VH*.17;hint=dragChef?null:hint},move(x,y,dn){if(!dn||!dragChef)return;const q=ray(x,y,.05,cam);trail.forEach((d,i)=>{const k=(i+1)/9;d.vis=true;d.p=[mix(chef.p[0],q[0],k),.04,mix(chef.p[2],q[2],k)]})},
 async up(x,y){trail.forEach(d=>d.vis=false);const c=pickC(x,y);if(c)return goCustomer(c);if(isKit(x,y))return goKitchen();const q=ray(x,y,0,cam);if(q[2]>-1&&Math.hypot(x-downAt[0],y-downAt[1])+(dragChef?0:99)>20){mode='busy';hint=null;await walk(route(clamp(q[0],-5.8,5.8),clamp(q[2],LANE,2.5)),0);mode='salon'}salonHint()}};
async function goKitchen(){mode='busy';hint=null;ring.vis=false;sfx.tap();await walk(route(4.4,-1.55),PI);
 if(!order){say('Primeiro, vamos pegar o pedido!',1.3);mode='salon';return salonHint()}
 if(carry){say('O prato está pronto! Leva para a mesa!',1.3);mode='salon';return salonHint()}
 await iris(1);const res=await kitchen(order.items);await iris(1);root=R;cam={...CAM.salon,t:[...CAM.salon.t]};
 carry=res;chef.pose='carry';chef.r[1]=0;const p=dish(res);p.p=[0,1.02,.68];chef.body.add(p);chef.dish=p;await iris(0);mode='salon';say('Leva o prato para o cliente!',1.3);salonHint()}
const iris=on=>{$('iris').classList.toggle('on',!!on);if(on)sfx.whoosh();return wait(.5)};
const SLOT={fish:[-.1,.62,.85],egg:[-.1,.7,1],rice:[.72,-.62,.85],broccoli:[-.72,-.72,.95],tomato:[1.15,.3,.75],carrot:[-1.2,.05,.72]};
function dish(items){const g=G(),p=plate(1.8);g.add(p);for(const{id,v}of items){const f=food(id,v),s=SLOT[id];f.p=[s[0],.1,s[1]];f.scale(s[2]);g.add(f);if(v>1.6){const k=smoke();k.p=[s[0],.6,s[1]];k.live=1;g.add(k)}}g.scale(.36);return g}
function judge(want,got){const b=got.find(g=>g.v>1.35);if(b)return{ok:0,s:`Eca! ${b.id=='rice'||b.id=='fish'||b.id=='egg'?'O '+NAME[b.id]:NAME[b.id]} queimou!`,i:[b.id,2]};const r=got.find(g=>COOK.includes(g.id)&&g.v<.8);if(r)return{ok:0,s:`Eca! O ${NAME[r.id]} está cru!`,i:[r.id,0]};const m=want.find(w=>!got.some(g=>g.id==w));if(m)return{ok:0,s:m=='carrot'?'Ué, faltou a cenoura!':`Ué, faltou o ${NAME[m]}!`,i:[m,1],q:1};const x=got.find(g=>!want.includes(g.id));if(x)return{ok:0,s:x.id=='carrot'?'Ué, eu não pedi cenoura!':`Ué, eu não pedi ${NAME[x.id]}!`,i:[x.id,1]};return{ok:1,s:['Hummm! Que delícia!','Nossa, que gostoso!','Uau! Adorei!'][served%3]}}
async function deliver(c){chef.dish.rm();const d=chef.dish;d.p=[c.x,.82,TZ+.12];R.add(d);sfx.plop();chef.pose='proud';c.b?.rm();$('tk').hidden=true;c.n.pose='table';say('Aqui está!',1.3);await camTo(near(c));const j=game.last=judge(order.items,carry);await wait(.4);
 c.n.face('chew');sfx.munch();await wait(1.5);c.n.face(j.ok?'yay':'yuck');c.n.pose=j.ok?'yay':'no';chef.face(j.ok?'yay':'ok');say(j.s,c.L.pitch);
 const b=badge(j.ok);b.p=[c.x-1.5,2.1,TZ-.2];R.add(b);tween(.45,k=>b.scale(k),back);let bb,cf=[];
 if(j.ok){sfx.yay();cf=confetti(c.x);served++;await wait(.5);$('hearts').hidden=false;$('n').textContent=served;sfx.coin();await wait(2.3)}
 else{sfx.sad();if(j.i){bb=bubble(()=>[c.x-1.95,.75,TZ+.3],[img(...j.i),...(j.q?[mark('?')]:[])]);}await wait(3)}
 bb?.rm();b.rm();d.rm();cf.forEach(k=>k.rm());carry=null;chef.pose='idle';chef.face('ok');chef.dish=null;
 if(j.ok){order=null;ticket();c.st='out';say('Tchau! Obrigado!',c.L.pitch);c.n.pose='wave';await camTo(CAM.salon);await tween(.4,k=>c.n.scale(Math.max(.01,1-k)));c.n.rm();cust.splice(cust.indexOf(c),1);if(!cust.length)await spawn();mode='salon';salonHint();if(served>=2&&cust.length<2)wait(4).then(()=>{if(cust.length<2)spawn()})}
 else{c.n.face('ok');c.n.pose='table';await camTo(CAM.salon);ticket();say('Vamos fazer de novo?',1.3);mode='salon';salonHint()}}
function confetti(x){const a=[];for(let i=0;i<46;i++){const n=B(['#EE4B43','#FFCF45','#3FA39A','#FF8D92','#ffffff'][i%5],.055,.03,.012,.01,[x+(Math.random()-.5)*.5,2.2,-.7],{cast:false});n.v=[(Math.random()-.5)*4.6,2.5+Math.random()*3,(Math.random()-.3)*2];R.add(n);a.push(n)}let t0=T;const f=dt=>{for(const n of a){n.v[1]-=6*dt;n.v[0]*=.985;n.p=n.p.map((p,i)=>p+n.v[i]*dt*(i==1&&n.v[1]<0?.45:1));n.r[0]+=dt*7;n.r[2]+=dt*5}if(T-t0>4)tickers.delete(f)};tickers.add(f);return a}
// ===== cozinha em primeira pessoa =====
let stage,SX=0,KR;const at=(x,y,z)=>[SX+x,y,z];
function newKitchen(){KR=G();SX=0;KR.add(new Node(quad(),'#FFE6D2',{s:[800,1,30],p:[700,0,24],cast:false,sp:0}),new Node(quad(),'#fff',{s:[800,1,12],r:[PI/2,0,0],p:[700,11,-3.3],pat:3,cast:false}));root=KR;stage=null}
const KC=x=>({t:[x,.3,-.05],w:11.1,h:5.9,pitch:.82,sh:7.5});
async function nextStage(build){const old=stage;if(old)SX+=15;stage=G();stage.p[0]=SX;KR.add(stage);build(stage);if(!old){cam=KC(0);await iris(0)}else{sfx.whoosh();await camTo(KC(SX),.8);old.rm()}}
const lp=(x,y,h)=>{const q=ray(x,y,h,cam);return[q[0]-SX,q[1],q[2]]};
const fly=(n,to,s,d=.45,h=1.2)=>{const a=[...n.p],z=n.s[0];return tween(d,k=>{n.p=mix3(a,to,k);n.p[1]+=Math.sin(k*PI)*h;if(s)n.scale(mix(z,s,k))})};
async function kitchen(items){newKitchen();let done=[];const cook=items.filter(i=>COOK.includes(i));if(items.includes('fish'))await cutStage();if(cook.length)done=await stoveStage(cook);return plateStage(done)}
function handKnife(){const g=G(),k=G();k.add(B('#E6ECF0',.045,.3,.62,.04,[0,.12,-.35],{sp:.5}),K('#FF7A66',.13,.75,[0,.2,.72],{r:[PI/2,0,0]}));g.add(k);for(let i=0;i<4;i++)k.add(S('#FFCFAA',[.24,.22,.13],[0,.22,.48+i*.16]));k.add(K('#FFCFAA',.1,.2,[-.17,.34,.5],{r:[PI/2,.3,0]}),K('#FFCFAA',.19,.3,[.1,.25,1.25],{r:[PI/2,.25,0]}));const a=G();a.p=[.17,.25,1.5];a.r=[0,.28,0];a.add(C('#3FA39A',.33,.13,.06,[0,0,.05],{r:[PI/2,0,0]}),K('#FFFAF3',.29,4,[0,0,2.2],{r:[PI/2,0,0]}));k.add(a);k.r[0]=.22;return g}
// um gesto = um corte. A linha pontilhada mostra só o próximo corte; soltar o dedo e ir para o seguinte.
async function cutStage(){let f,kn,dots=[],n=0,used=false,p0=null,prev=null,chop=0,fin;const Q=1.75,FX=0,FZ=.15,end=new Promise(r=>fin=r);
 await nextStage(g=>{g.add(B('#fff',2.7,.13,1.55,.11,[0,.13,.05],{pat:4}));const w=food('fish',0);f=w.fish;f.setGaps([0,0,0,0]);w.scale(Q);w.p=[FX,.26,FZ];g.add(w);g.food=w;for(let i=0;i<9;i++){const d=S('#FFCF45',.07,[0,0,0],{unlit:1});g.add(d);dots.push(d)}kn=handKnife();kn.p=[-2.6,1.3,.35];g.add(kn);const b=new Node(bowl(.62,.42),'#3FA39A',{p:[-3.9,0,1],sp:.3});g.add(b,S('#EE4B43',.29,[-4.05,.42,1.05],{sp:.4}),S('#EE4B43',.27,[-3.7,.4,.9],{sp:.4}));const p=plant();p.p=[4.1,0,-1.7];g.add(p)});
 const cx=i=>(CUTS[i]+(f.segs[i].p[0]+f.segs[i+1].p[0])/2)*Q,line=i=>({a:project(at(cx(i),.8,FZ-1.05)),b:project(at(cx(i),.8,FZ+1.05))}),h=()=>n<4?line(n):null;
 let kx=-2.6,kz=.35,ky=1.3;mode='cut';idle=1e3;hint=h;const gaps=[0,0,0,0];
 const tk=dt=>{const k=1-Math.exp(-dt*22);chop=Math.max(0,chop-dt*5);kn.p[0]=mix(kn.p[0],kx,k);kn.p[2]=mix(kn.p[2],kz,k);kn.p[1]=mix(kn.p[1],chop>0?.5:ky,k);for(let i=0;i<4;i++)gaps[i]=mix(gaps[i],i<n?.13:0,1-Math.exp(-dt*12));f.setGaps(gaps);
  dots.forEach((d,i)=>{d.vis=n<4;if(n>3)return;const x=cx(n),r=FR(CUTS[n])*Q,z=(i/4-1)*(r+.22),y=Math.sqrt(Math.max(0,1-(z/r)**2))*r*.56;d.p=[x,.86+y,FZ+z];d.scale(1);d.scale(.07*(1+.35*Math.max(0,Math.sin(T*6-i*.6))))})};tickers.add(tk);
 const cut=()=>{used=true;n++;chop=1;sfx.cut();if(n==4){mode='busy';fin()}};
 handlers.cut={down(x,y){hint=null;const q=lp(x,y,.7);p0=prev=q;used=false;kx=clamp(q[0],-2.7,2.7);kz=clamp(q[2]+.2,-1,1.6);ky=.95},
  move(x,y,dn){if(!dn||!p0)return;const q=lp(x,y,.7);kx=clamp(q[0],-2.7,2.7);kz=clamp(q[2]+.2,-1,1.6);
   if(!used&&n<4){const c=cx(n),over=Math.abs(q[2]-FZ)<1.5;if(over&&(prev[0]-c)*(q[0]-c)<=0&&prev[0]!=q[0]&&Math.abs(q[0]-p0[0])>.12||over&&Math.abs(q[0]-c)<.42&&Math.abs(q[2]-p0[2])>.7)cut()}prev=q},
  up(){p0=null;ky=1.3;if(mode=='cut'){hint=h;if(n<2&&served<2)idle=1e3}}};
 await end;hint=null;await wait(.25);kx=4;ky=2.2;sfx.plim();await tween(.5,k=>stage.food.p[1]=.26+Math.sin(k*PI)*.35);await wait(.35);tickers.delete(tk)}
function gauge(raw,ok,R0){const g=G(),tot=raw+ok+CFG.queima,A=1.7*PI,a0=.65*PI,arc=(a,b,c)=>new Node(tor(R0,.1,a0+a*A,a0+b*A),c,{sp:.05,unlit:0});const r=raw/tot,o=(raw+ok)/tot;g.add(arc(0,r,'#FFC2B4'),arc(r,o,'#3FBF6B'),arc(o,1,'#55403F'));const m=S('#ffffff',.2,[0,.1,0],{unlit:1}),mb=S('#33263A',.235,[0,.03,0],{unlit:1,s:[.235,.12,.235]});g.add(m,mb);g.set=t=>{const a=a0+Math.min(1,t/tot)*A;m.p=[R0*Math.cos(a),.16,R0*Math.sin(a)];mb.p=[m.p[0],.06,m.p[2]]};g.set(0);return g}
async function stoveStage(ids){let fin;const end=new Promise(r=>fin=r),its=[],hasR=ids.includes('rice'),main=ids.find(i=>i!='rice');
 const panX=hasR?-.95:.1,potX=main?1.95:.1,done=[];
 await nextStage(g=>{g.add(B('#EEF1F1',hasR&&main?2.95:1.95,.1,1.75,.09,[hasR&&main?.5:.1,.1,.1],{sp:.3}));
  if(main){g.add(new Node(bowl(1.12,.36,.1),'#FF7A66',{p:[panX,.2,.1],sp:.3}),C('#5B4A50',.93,.02,.015,[panX,.31,.1]),K('#D9975C',.13,.75,[panX+1.15,.5,1.55],{r:[PI/2-.1,.62,0]}),K('#E6ECF0',.09,.3,[panX+.78,.43,1.02],{r:[PI/2-.1,.62,0]}))}
  if(hasR){g.add(new Node(bowl(.95,.85,.1),'#3FA39A',{p:[potX,.2,.1],sp:.3}),new Node(tor(.9,.06),'#FFFAF3',{p:[potX,1.06,.1]}),C('#9FD8EE',.82,.02,.015,[potX,.8,.1],{sp:.5}));for(const s of[-1,1])g.add(K('#FFFAF3',.09,.16,[potX+s*1.03,.85,.1],{r:[0,0,PI/2]}))}
  ids.forEach((id,i)=>{const z=ids.length>1?-.95+i*1.9:.3,h=[-3.75,.12,z],p=plate(.95);p.p=[-3.75,0,z];g.add(p);let n;
   if(id=='rice'){n=G();n.add(new Node(bowl(.55,.45),'#FFCF45',{sp:.3}));riceBall(n,.36,.44);setTone(n,0)}else if(id=='egg'){n=G();n.add(S('#FFE3C9',[.3,.4,.3],[0,.3,0],{r:[0,0,.5],sp:.3}))}else{n=food('fish',0);n.scale(.78)}n.p=[...h];g.add(n);
   const o=plate(.95);o.p=[4.3,0,z];g.add(o);const sl=id=='rice'?[potX,.1]:[panX,.1],ok=Math.max(CFG.okMin,CFG.ponto[id].ok-served*CFG.aperto),raw=CFG.ponto[id].raw;
   its.push({id,n,h,sl,z,st:'raw',t:0,raw,ok,s0:n.s[0]})})});
 const val=i=>i.t<i.raw?i.t/i.raw*.85:i.t<i.raw+i.ok?mix(.95,1.1,(i.t-i.raw)/i.ok):Math.min(2,1.45+(i.t-i.raw-i.ok)/CFG.queima*.6);game.its=its;
 const say1=()=>{const r=its.find(i=>i.st=='raw');if(r)say(r.id=='rice'?'Coloca o arroz na panela!':r.id=='egg'?'Coloca o ovo na frigideira!':'Coloca o peixe na frigideira!',1.3)};
 const h1=()=>{const k=its.find(i=>i.st=='cook'&&i.t>=i.raw);if(k)return{a:project(at(k.sl[0],.6,k.sl[1]))};const r=its.find(i=>i.st=='raw');if(r)return{a:project(at(r.h[0],.4,r.h[2])),b:project(at(r.sl[0],.6,r.sl[1]))};return null};
 mode='stove';say1();idle=1e3;hint=h1;let drag=null,off;
 async function start(i){i.st='fly';hint=h1;await fly(i.n,[i.sl[0],i.id=='rice'?1.5:.34,i.sl[1]],i.id=='fish'?.92:i.s0,.35,.6);if(i.id=='rice'){await tween(.3,k=>i.n.r[2]=-1.9*k);i.n.rm();i.n=G();riceBall(i.n,.62,.8);setTone(i.n,0);i.n.p=[i.sl[0],.12,i.sl[1]];stage.add(i.n);loop('boil',.16,420,1.5)}else{if(i.id=='egg'){i.n.rm();i.n=food('egg',0);i.n.p=[i.sl[0],.33,i.sl[1]];stage.add(i.n);sfx.cut()}loop('fry',.1,5200,.5)}
  sfx.plop();i.g=gauge(i.raw,i.ok,i.id=='rice'?1.22:1.4);i.g.p=[i.sl[0],.24,i.sl[1]];stage.add(i.g);i.stm=smoke('#ffffff');i.stm.lite=1;i.stm.p=[i.sl[0],i.id=='rice'?1.2:.55,i.sl[1]-.2];stage.add(i.stm);i.st='cook';say1()}
 async function take(i){i.st='out';i.v=val(i);sfx.pop();stopLoop(i.id=='rice'?'boil':'fry');i.stm.rm();i.g.rm();if(i.id=='rice'){i.n.rm();i.n=food('rice',i.v);i.n.p=[i.sl[0],.8,i.sl[1]];stage.add(i.n)}if(i.v>1.35){const s=smoke();s.p=[4.3,.6,i.z];s.live=1;wait(.4).then(()=>stage.add(s));say('Ih, queimou!',1.3)}else if(i.v<.9)say('Hum, ainda está cru!',1.3);else{say('No ponto!',1.3);sfx.coin()}await fly(i.n,[4.3,.1,i.z],i.id=='fish'?.72:.95,.5,1.4);sfx.plop();i.st='done';done.push({id:i.id,v:i.v});if(done.length==its.length)fin()}
 const tk=dt=>{for(const i of its){if(i.st!='cook')continue;const a=i.t;i.t+=dt;setTone(i.n,val(i));i.g.set(i.t);i.stm.tick(T);if(a<i.raw&&i.t>=i.raw){sfx.plim();idle=served<2?1e3:0;hint=h1}if(a<i.raw+i.ok&&i.t>=i.raw+i.ok){sfx.burn();i.stm.kids.forEach(k=>k.c=lin('#6F6668'))}const q=i.t>i.raw&&i.t<i.raw+i.ok;i.g.p[1]=.24+(q?Math.abs(Math.sin(T*6))*.07:0);if(i.id!='rice')i.n.p[0]=i.sl[0]+Math.sin(T*31)*.008}};tickers.add(tk);
 handlers.stove={down(x,y){const q=lp(x,y,.4);for(const i of its)if(i.st=='cook'&&i.t>1&&Math.hypot(q[0]-i.sl[0],q[2]-i.sl[1])<1.45)return void take(i);let b=null,m=1.35;for(const i of its)if(i.st=='raw'){const d=Math.hypot(q[0]-i.h[0],q[2]-i.h[2]);if(d<m){m=d;b=i}}if(b){drag=b;b.st='drag';off=[x,y];hint=null;sfx.tap()}},move(x,y,dn){if(!dn||!drag)return;const q=lp(x,y,.8);drag.n.p=[q[0],.8,q[2]]},up(x,y){if(!drag)return;const i=drag,q=lp(x,y,.8);drag=null;if(Math.hypot(x-off[0],y-off[1])<14||Math.hypot(q[0]-i.sl[0],q[2]-i.sl[1])<1.7)start(i);else{i.st='raw';fly(i.n,i.h,0,.25,.2);hint=h1}}};
 await end;hint=null;mode='busy';await wait(.7);tickers.delete(tk);return done}
async function plateStage(done){let fin;const end=new Promise(r=>fin=r),src=[],bell=G(),halo=new Node(tor(1.95,.05),'#FFCF45',{unlit:1,p:[0,.06,.1]});
 await nextStage(g=>{const p=plate(1.8);p.p=[0,0,.1];g.add(p,halo);VEG.forEach((id,i)=>{const z=-1.55+i*1.6,c=['#FF7A66','#3FA39A','#FFCF45'][i];g.add(new Node(bowl(.72,.4),c,{p:[-3.4,0,z],sp:.3}));if(i<2)g.add((()=>{const f=food(id);f.p=[-3.55,.12,z-.2];f.scale(.7);return f})());const f=food(id);f.p=[-3.3,.22,z+.12];f.scale(.85);g.add(f);src.push({id,v:1,n:f,h:[...f.p],s0:.85,on:false})});
  done.forEach((d,i)=>{const z=done.length>1?-1.5+i*1.55:-.9,f=food(d.id,d.v),q=plate(.95);q.p=[3.35,0,z];f.p=[3.35,.1,z];f.scale(d.id=='fish'?.72:.95);g.add(q,f);src.push({...d,n:f,h:[...f.p],s0:f.s[0],on:false});if(d.v>1.35){const s=smoke();s.live=1;s.p=[0,.5,0];f.add(s)}});
  bell.p=[3.35,0,1.75];bell.add(C('#D9975C',.62,.07,.05,[0,.07,0]),new Node(lathe([...arcp(0,0,1,0,PI/2,12)]),'#FFCF45',{s:[.52,.5,.52],p:[0,.14,0],sp:.5}),S('#EE4B43',.11,[0,.68,0],{sp:.4}));g.add(bell)});
 game.src=src;mode='plate';say('Monta o prato igual ao pedido!',1.3);idle=1e3;let drag=null,off;
 const h2=()=>{const n=src.find(s=>!s.on&&order.items.includes(s.id));return n?{a:project(at(n.h[0],.4,n.h[2])),b:project(at(0,.2,.1))}:src.some(s=>s.on)?{a:project(at(3.35,.5,1.75))}:null};hint=h2;
 const place=async s=>{s.on=true;const q=SLOT[s.id];await fly(s.n,[q[0],.1,q[1]+.1],q[2],.3,.5);sfx.plop();if(served<2)idle=1e3;if(order.items.every(i=>src.some(s=>s.id==i&&s.on)))say('Agora toca o sino!',1.3)},put=s=>{s.on=false;fly(s.n,s.h,s.s0,.3,.4)};
 const tk=()=>{const r=order.items.every(i=>src.some(s=>s.id==i&&s.on));bell.s=[1,1+(r?Math.abs(Math.sin(T*6))*.12:0),1];halo.vis=!!drag};tickers.add(tk);
 handlers.plate={down(x,y){const q=lp(x,y,.3);if(Math.hypot(q[0]-3.35,q[2]-1.75)<.95){if(src.some(s=>s.on)){mode='busy';fin()}else{sfx.bell();say('O prato está vazio!',1.3)}return}let b=null,m=.95;for(const s of src){const d=Math.hypot(q[0]-s.n.p[0],q[2]-s.n.p[2]);if(d<m){m=d;b=s}}if(b){drag=b;off=[x,y];sfx.tap();hint=null}},move(x,y,dn){if(!dn||!drag)return;const q=lp(x,y,.7);drag.n.p=[q[0],.7,q[2]]},up(x,y){if(!drag)return;const s=drag,q=lp(x,y,.7),tap=Math.hypot(x-off[0],y-off[1])<14;drag=null;const inP=Math.hypot(q[0],q[2]-.1)<2.15;(tap?!s.on:inP)?place(s):put(s);hint=h2}};
 await end;hint=null;sfx.bell();await tween(.3,k=>bell.s[1]=1-.3*Math.sin(k*PI));await wait(.5);tickers.delete(tk);return src.filter(s=>s.on).map(({id,v})=>({id,v}))}
// ===== entrada =====
const handlers={salon:salonIn};let dn=false,pid=null,downAt=[0,0];
const xy=e=>[e.clientX,e.clientY];
cv.addEventListener('pointerdown',e=>{if(pid!=null)return;pid=e.pointerId;dn=true;try{cv.setPointerCapture(pid)}catch(_){}downAt=xy(e);idle=0;handlers[mode]?.down?.(...downAt)});
cv.addEventListener('pointermove',e=>{if(e.pointerId!=pid)return;for(const c of e.getCoalescedEvents?.()||[])handlers[mode]?.move?.(c.clientX,c.clientY,dn);handlers[mode]?.move?.(...xy(e),dn)});
for(const t of['pointerup','pointercancel'])cv.addEventListener(t,e=>{if(e.pointerId!=pid)return;pid=null;dn=false;idle=0;handlers[mode]?.up?.(...xy(e))});
cv.addEventListener('contextmenu',e=>e.preventDefault());
// ===== laço =====
let last=0,dpr=Math.min(2,window.devicePixelRatio||1),slow=0;
function size(){VW=innerWidth;VH=innerHeight;const w=Math.round(VW*dpr),h=Math.round(VH*dpr);if(cv.width!=w||cv.height!=h){cv.width=w;cv.height=h}}
function step(dt){T+=dt;idle+=dt;for(let i=tw.length-1;i>=0;i--){const a=tw[i];a.t+=dt;const k=Math.min(1,a.t/a.d);a.f(k);if(k==1){tw.splice(i,1);a.r()}}
 for(const f of[...tickers])f(dt);if(root==R){chef.tick(dt,T);cust.forEach(c=>c.n.tick(dt,T))}root.each(n=>{if(n.live)n.tick(T)});if(ring.vis){const k=1+Math.sin(T*5)*.04;ring.s=[ring.s[0]>1.2?1.35*k:k,1,ring.s[0]>1.2?.8*k:k]}}
function draw(){size();const c={...cam};if(VW/VH<1.15&&root==R&&mode!='title')c.t=[...cam.t];const r=render(root,c,0,0,cv.width,cv.height,[1,.89,.81,1]);VP=r.m;EYE=r.e;
 for(const b of bubs){b.el.style.display=root==R?'':'none';if(root!=R)continue;const p=project(b.at());const w=b.inn.offsetWidth;b.el.style.transform=`translate(${clamp(p[0]-(b.left?w:0),8,VW-w-8)}px,${Math.max(p[1],b.inn.offsetHeight+8)}px)`}
 const h=hint&&!dn&&idle>(served<1?2:5)&&mode!='busy'?hint():null;$('hand').toggleAttribute('hidden',!h);$('hand').style.display=h?'':'none';if(h){const u=(T%1.9)/1.9;let p=h.a,s=1;if(h.b){const k=clamp((u-.2)/.55,0,1);p=[mix(h.a[0],h.b[0],k*k*(3-2*k)),mix(h.a[1],h.b[1],k*k*(3-2*k))];s=u<.12?1.2:1;$('hand').style.opacity=u>.88?(1-u)/.12:1}else{s=1+.16*Math.abs(Math.sin(T*3.3));$('hand').style.opacity=1}const w=$('hand').clientWidth||80;$('hand').style.transform=`translate(${p[0]-w*.31}px,${p[1]-w*.16}px) scale(${s})`}}
function frame(t){requestAnimationFrame(frame);const raw=(t-last)/1000;last=t;if(document.hidden)return;if(raw>.03&&raw<.3){if(++slow>50&&dpr>1){dpr=Math.max(1,dpr-.35);slow=0}}else slow=Math.max(0,slow-1);step(Math.min(raw,.06)||0);draw()}
root=R;cam={...CAM.title,t:[...CAM.title.t]};chef.p=[.2,0,1.8];chef.pose='wave';size();for(const i of[...VEG,...COOK])thumb(i,1);
const boot=d=>{if(d?.served){served=d.served;nOrd=d.nOrd||0;$('n').textContent=served;$('hearts').hidden=false}requestAnimationFrame(frame)};
$('go').onclick=async()=>{if(mode!='title')return;audio();ac?.resume?.();mode='busy';$('start').hidden=true;sfx.yay();say('Oi! Vamos cozinhar?',1.3);chef.face('yay');await camTo(CAM.salon,1.1);chef.face('ok');chef.pose='idle';await spawn();mode='salon';say('Um cliente chegou! Toca nele!',1.3);salonHint()};
try{window.claude?.hot?.snapshot?.(()=>({served,nOrd}))}catch(e){}
window.claude?.hot?.ready?window.claude.hot.ready(boot):boot(window.claude?.hot?.data);
