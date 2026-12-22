// ===== Modelos =====
const tone=(n,...c)=>{n.tones=c.map(lin);return n};
const setTone=(root,v)=>root.each(n=>{if(n.tones){const i=Math.min(1,Math.floor(v));n.c=mix3(n.tones[i],n.tones[i+1],clamp(v-i,0,1))}});
const CUTS=[-.42,-.12,.18,.48];
const FR=x=>.54*Math.pow(Math.max(0,Math.sin(PI*Math.pow(clamp((x+1)/1.86,0,1),.78))),.72)+.03;
const fishSeg=memo((a,b)=>{const n=9,p=[];for(let i=0;i<=n;i++){const x=mix(a,b,i/n);p.push([x<=-.999?0:FR(x),x])}return lathe(p,30)});
function fish(cut=0){const g=G(),e=[-1,...CUTS,.86];g.segs=[];
 for(let i=0;i<5;i++){const s=G(),t=['#FF9A7E','#EFA13E','#46332F'];s.add(tone(new Node(fishSeg(e[i],e[i+1]),'#fff',{r:[0,0,-PI/2],s:[.56,1,1],sp:.2}),...t));
  for(const[k,x]of[[1,e[i]],[-1,e[i+1]]])if((k>0&&i>0)||(k<0&&i<4))s.add(tone(new Node(cyl(1,.5,.02),'#fff',{r:[0,0,-PI/2],s:[FR(x)*.56,.012,FR(x)],p:[x,0,0]}),'#FFD9CB','#FFE9C2','#5A4540'));
  if(i>0&&i<4)s.add(tone(S('#fff',[.035,.03,.2],[mix(e[i],e[i+1],.5),FR(mix(e[i],e[i+1],.5))*.55-.012,-.08]),'#F08A70','#A85B1E','#241719'));
  if(i==0)s.add(S('#ffffff',.125,[-.66,.2,-.13]),S('#33263A',.078,[-.675,.27,-.1]),S('#ffffff',.026,[-.7,.34,-.12]),S('#FF8D92',[.08,.04,.07],[-.6,.21,.17]));
  if(i==2)s.add(tone(S('#fff',[.32,.08,.16],[.03,0,-.52]),'#F08A70','#C9782A','#2E2022'));
  if(i==4)for(const z of[-1,1])s.add(tone(S('#fff',[.32,.1,.16],[1.02,0,z*.2],{r:[0,-z*.75,0]}),'#F08A70','#C9782A','#2E2022'));
  g.segs.push(s);g.add(s)}
 g.spread=()=>g.segs.forEach((s,i)=>s.p[0]=(i-2)*.055*cut);g.setGaps=a=>{let x=-a.reduce((p,q)=>p+q,0)/2;g.segs.forEach((s,i)=>{s.p[0]=x;x+=a[i]||0})};g.spread();return g}
function riceBall(g,y,r){g.add(tone(S('#fff',[r,r*.72,r],[0,y,0],{sp:.05}),'#EFE6D2','#FFFDF6','#6B4A35'));for(let i=0;i<46;i++){const a=i*2.4,k=Math.sqrt((i+.5)/46),q=r*.97*k,h=Math.sqrt(1-k*k*.94)*r*.72;g.add(tone(S('#fff',[.075*r/.55,.05,.045],[q*Math.cos(a),y+h,q*Math.sin(a)],{r:[0,i*1.7,0],sp:.05,cast:false}),'#F7F0DF','#FFFFFF','#4E352A'))}}
function food(id,v=1){const g=G();
 if(id=='fish'){const f=fish(1);g.add(f);f.p[1]=.3;g.fish=f}
 if(id=='rice'){g.add(new Node(bowl(.66,.5),'#3FA39A',{sp:.3}),new Node(tor(.655,.035),'#FFFAF3',{p:[0,.36,0]}));const b=G();riceBall(b,.42,.55);g.add(b)}
 if(id=='egg'){g.add(tone(S('#fff',[.8,.09,.66],[0,.06,0]),'#F4F7F5','#FFFFFF','#5A443C'),tone(S('#fff',[.5,.08,.42],[.42,.05,.28]),'#F4F7F5','#FFFFFF','#4B3832'),tone(S('#fff',[.4,.08,.4],[-.45,.05,-.25]),'#F4F7F5','#FFFDF8','#4B3832'),tone(S('#fff',[.29,.2,.29],[-.03,.13,0],{sp:.5}),'#FFC02E','#FFAE1F','#7A4A1C'))}
 if(id=='broccoli'){g.add(K('#A9D98A',.15,.3,[0,.2,0]));for(const[x,y,z,r]of[[0,.62,0,.3],[.26,.5,.06,.22],[-.26,.51,.04,.22],[0,.48,.24,.21],[.02,.5,-.24,.21]])g.add(S('#4FB36B',r,[x,y,z],{sp:.05}));}
 if(id=='tomato'){g.add(S('#EE4B43',[.42,.37,.42],[0,.36,0],{sp:.45}));for(let i=0;i<5;i++)g.add(S('#4FB36B',[.16,.035,.055],[.12*Math.cos(i*1.257),.725,-.12*Math.sin(i*1.257)],{r:[0,i*1.257,0]}));g.add(K('#4FB36B',.035,.12,[0,.78,0]))}
 if(id=='carrot'){g.add(new Node(lathe([[0,-.62],[.07,-.58],[.15,-.2],[.21,.2],[.2,.36],[.1,.43],[0,.44]],22),'#FF9238',{r:[PI/2,0,.0],p:[0,.21,0],sp:.2}));for(const a of[-.35,0,.35])g.add(S('#4FB36B',[.06,.06,.2],[a*.45,.25,-.0+.58],{r:[-.25,a,0]}));g.r[1]=2.3}
 setTone(g,v);g.id=id;g.v=v;return g}
const VEG=['broccoli','tomato','carrot'],COOK=['fish','egg','rice'],NAME={fish:'peixe',rice:'arroz',egg:'ovo',broccoli:'brócolis',tomato:'tomate',carrot:'cenoura'};
const smoke=(c='#8E8486')=>{const g=G();for(let i=0;i<5;i++)g.add(S(c,.2,[0,0,0],{a:.8,cast:false,sp:0}));g.tick=t=>g.kids.forEach((k,i)=>{const u=(t*.45+i/5)%1;k.p=[Math.sin(u*6+i*2)*.16,u*1.5,0];k.scale(.1+.2*Math.sin(u*PI));k.a=(g.lite?.4:.75)*(1-u)});return g};
function plate(r=1.8){const g=G();g.add(new Node(lathe([[0,0,0,-1],[r*.6,0],[r*.95,.09],...arcp(r-.05,.14,.05,-.6,PI*.8,5),[r*.72,.075],[r*.66,.055],[0,.055,0,1]],48),'#FFFAF3',{sp:.25}));return g}
// pessoas
const LOOK=[
 {k:'chef',skin:'#FFCFAA',hair:'#8A4B2C',top:'#FFFAF3',leg:'#3F5488',shoe:'#EE4B43'},
 {skin:'#D99A6C',hair:'#3E2723',top:'#FF7A66',leg:'#D99A6C',shoe:'#33263A',st:'bun',dress:1,pitch:1.35},
 {skin:'#FFCFAA',hair:'#C77F35',top:'#3F5488',leg:'#33263A',shoe:'#33263A',st:'stache',pitch:.75},
 {skin:'#F6C7A4',hair:'#D9D4DA',top:'#8E6BBF',leg:'#F6C7A4',shoe:'#5B4A50',st:'granny',dress:1,pitch:1.15},
 {skin:'#8D5A3C',hair:'#2B1D1A',top:'#FFC043',leg:'#3FA39A',shoe:'#FFFAF3',st:'curly',pitch:1.6},
 {skin:'#FFD9BC',hair:'#F2C14E',top:'#3FA39A',leg:'#3F5488',shoe:'#EE4B43',st:'long',dress:1,pitch:1.5}];
const POSE={idle:[[0,.18,-.25],[0,.18,-.25]],table:[[-.75,.2,-.85],[-.75,.2,-.85]],wave:[[-.75,.2,-.85],[0,2.35,-.1]],yay:[[0,2.35,-.1],[0,2.35,-.1]],carry:[[-.95,.05,-.55],[-.95,.05,-.55]],note:[[-.7,-.12,-1.2],[-.85,-.12,-1.1]],proud:[[-.45,-.1,-1.5],[-.45,-.1,-1.5]],no:[[-.4,.35,-1.6],[-.4,.35,-1.6]]};
function person(L){const g=G(),b=G(),h=G();g.add(b);g.body=b;const chef=L.k=='chef';
 b.add(new Node(lathe(L.dress||chef?[[0,.36,0,-1],[.4,.38],[.44,.46],[.36,.72],[.29,.95],[.24,1.1],[.14,1.2],[0,1.22,0,1]]:[[0,.42,0,-1],[.28,.43],[.33,.52],[.31,.75],[.29,.95],[.24,1.1],[.14,1.2],[0,1.22,0,1]],30),L.top));
 g.legs=[-1,1].map(s=>{const l=G();l.p=[s*.15,.48,0];l.add(K(L.leg,.1,.24,[0,-.2,0]),S(L.shoe,[.13,.09,.2],[0,-.39,.06],{sp:.3}));b.add(l);return l});
 g.arms=[-1,1].map(s=>{const a=G(),f=G();a.p=[s*.25,1.06,0];f.p=[0,-.3,0];a.add(K(L.top,.1,.28,[0,-.15,0]),f);f.add(K(L.top,.092,.22,[0,-.12,0]),S(L.skin,.12,[0,-.32,0]));b.add(a);a.f=f;a.sd=s;return a});
 if(chef){b.add(new Node(tor(.17,.07),'#EE4B43',{p:[0,1.19,.01]}),S('#EE4B43',[.07,.11,.05],[0,1.08,.25]),new Node(lathe([[.43,.37],[.465,.42],[.455,.5],[.385,.72],[.36,.73]],30),'#3FA39A'));for(const y of[.93,.8])for(const x of[-.09,.09])b.add(S('#EE4B43',.028,[x,y,y>.9?.29:.325]))}
 if(L.st=='bun'||L.st=='granny'){for(let i=0;i<18;i++){const a=i/18*2*PI;b.add(S('#FFFAF3',.034,[.2*Math.cos(a),1.18,.2*Math.sin(a)+.02],{sp:.4,cast:false}))}}
 if(L.st=='stache'){b.add(S('#FFFAF3',[.13,.24,.1],[0,.98,.2]),S('#EE4B43',[.09,.065,.05],[-.08,1.14,.27]),S('#EE4B43',[.09,.065,.05],[.08,1.14,.27]),S('#EE4B43',.036,[0,1.14,.3]))}
 // cabeça
 h.p=[0,1.66,.03];b.add(h);g.head=h;h.add(S(L.skin,[.52,.47,.46],[0,0,0]),S(L.skin,[.42,.32,.4],[0,-.17,.03]),S(L.skin,.05,[0,-.08,.47]));for(const s of[-1,1])h.add(S(L.skin,[.08,.11,.07],[s*.51,-.06,-.02]),S('#FF8D92',[.085,.055,.04],[s*.3,-.14,.37],{sp:0}));
 const cap=(x,y)=>new Node(lathe([...arcp(0,0,1,PI/2,x,14).map(q=>[q[0],q[1],q[2],q[3]]),[.86*Math.cos(x),Math.sin(x)-.02]],30),L.hair,{sp:.15});
 const cp=cap(-.12);cp.s=[.57,.54,.53];cp.r[0]=-.5;cp.p=[0,.03,-.035];h.add(cp);
 h.add(S(L.hair,[.53,.4,.32],[0,-.06,-.24]));
 if(chef||L.st=='long')for(const s of[-1,1]){h.add(S(L.hair,[.15,.21,.15],[s*.53,-.22,-.05]),S(L.hair,[.11,.17,.11],[s*.57,-.47,-.03]),new Node(tor(.08,.035),chef?'#EE4B43':'#FF7A66',{p:[s*.54,-.36,-.04]}))}
 if(chef||L.st=='long'||L.st=='bun'||L.st=='granny'){h.add(S(L.hair,[.3,.13,.16],[-.2,.36,.27],{r:[.3,0,.35]}),S(L.hair,[.26,.12,.16],[.25,.35,.26],{r:[.3,0,-.45]}))}
 if(L.st=='bun'||L.st=='granny'){h.add(S(L.hair,L.st=='bun'?.24:.2,[0,.62,-.12]),new Node(tor(.17,.045),L.st=='bun'?'#FF7A66':'#FFC857',{p:[0,.46,-.1]}))}
 if(L.st=='bun')for(const s of[-1,1])h.add(S('#FFCF45',.05,[s*.54,-.19,0],{sp:.5}));
 if(L.st=='stache'){h.add(S(L.hair,[.36,.15,.24],[-.1,.43,.2],{r:[0,0,.12]}),S(L.hair,[.2,.12,.2],[.26,.38,.22],{r:[0,0,-.4]}));for(const s of[-1,1])h.add(S(L.hair,[.115,.05,.05],[s*.085,-.15,.45],{r:[0,s*.2,-s*.18]}))}
 if(L.st=='curly')for(let i=0;i<20;i++){const a=i*2.4,k=i/20,y=1-k*.85,q=Math.sqrt(1-y*y);const z=Math.sin(a)*q;if(z>.55&&y<.75)continue;h.add(S(L.hair,.19,[.5*q*Math.cos(a),.5*y+.05,.46*z-.06],{sp:.08}))}
 if(L.st=='granny')for(const s of[-1,1])h.add(new Node(tor(.13,.018),'#5B4A50',{p:[s*.19,-.01,.44],r:[PI/2,0,0]}));
 if(chef)h.add(C('#FFFAF3',.38,.14,.05,[0,.5,-.04]),new Node(tor(.385,.035),'#EE4B43',{p:[0,.41,-.04]}),S('#FFFAF3',.33,[0,.76,-.04]),...[[.27,.7,.1],[-.27,.7,.1],[.2,.72,-.26],[-.2,.72,-.26]].map(p=>S('#FFFAF3',.24,p)));
 // expressões
 const F=n=>{const f=G();f.vis=n=='ok';h.add(f);return f},ff={ok:F('ok'),yay:F(),yuck:F(),chew:F()};g.faces=ff;const ink='#33263A',lip='#8A2B3E';
 const eye=f=>{for(const s of[-1,1])f.add(S(ink,[.062,.092,.05],[s*.2,0,.41],{sp:0}),S('#ffffff',.022,[s*.2-.02,.035,.457],{unlit:1}),K(L.hair,.02,.13,[s*.2,.16,.395],{r:[0,0,PI/2]}))};
 g.eyes=[];eye(ff.ok);eye(ff.chew);ff.ok.kids.forEach((k,i)=>{if(i%3==0)g.eyes.push(k)});
 const smile=(R,r,p,up)=>new Node(tor(R,r,.35,PI-.35),lip,{p,r:[up?-PI/2:PI/2,0,0]});
 ff.ok.add(smile(.12,.022,[0,-.17,.445]));ff.chew.add(S(lip,[.07,.05,.04],[0,-.25,.43]));g.mouth=ff.chew.kids.at(-1);
 for(const s of[-1,1])ff.yay.add(new Node(tor(.085,.026,.2,PI-.2),ink,{p:[s*.2,-.03,.43],r:[-PI/2,0,0]}),K(L.hair,.02,.13,[s*.2,.19,.38],{r:[0,0,PI/2]}));
 ff.yay.add(S(lip,[.16,.15,.06],[0,-.24,.41]),S('#FF8D92',[.09,.06,.04],[0,-.32,.445]),S(L.skin,[.2,.07,.06],[0,-.105,.425]));
 for(const s of[-1,1])ff.yuck.add(K(ink,.026,.15,[s*.2,.035,.425],{r:[0,0,PI/2-s*.42]}),K(ink,.026,.15,[s*.2,-.035,.425],{r:[0,0,PI/2+s*.42]}),K(L.hair,.02,.13,[s*.2,.15,.395],{r:[0,0,PI/2+s*.3]}));
 ff.yuck.add(smile(.12,.024,[0,-.33,.42],1),S('#FF8D92',[.065,.1,.05],[.04,-.32,.44]));
 g.face=n=>{for(const k in ff)ff[k].vis=k==n;g.fc=n};g.fc='ok';
 g.pose='idle';g.q=[[0,.2,-.2],[0,.2,-.2]];g.walk=0;g.ph=Math.random()*6;
 g.tick=(dt,t)=>{const P=POSE[g.pose],k=1-Math.exp(-dt*11);g.arms.forEach((a,i)=>{for(let j=0;j<3;j++)g.q[i][j]=mix(g.q[i][j],P[i][j],k);const[x,z,f]=g.q[i];let sw=0,wz=0;if(g.walk&&g.pose=='idle')sw=Math.sin(t*11)*(i?.7:-.7);if(g.pose=='wave'&&i==1)wz=Math.sin(t*9)*.25;if(g.pose=='yay')wz=Math.sin(t*12+i)*.2;a.r=[x+sw,0,a.sd*(z+wz)];a.f.r=[f,0,0]});
  g.legs.forEach((l,i)=>l.r[0]=g.sit?-1.35:g.walk?Math.sin(t*11)*(i?-.75:.75):0);b.p[1]=g.walk?Math.abs(Math.sin(t*11))*.09:g.pose=='yay'?Math.abs(Math.sin(t*8))*.16:0;b.s[1]=1+Math.sin(t*2.2+g.ph)*.008;h.r[2]=g.fc=='yuck'?Math.sin(t*16)*.09:Math.sin(t*1.3+g.ph)*.03;h.r[1]=g.fc=='yuck'?Math.sin(t*9)*.25:0;
  const bl=(t+g.ph)%3.4<.12?.12:1;g.eyes.forEach(e=>e.s[1]=.092*bl);if(g.fc=='chew')g.mouth.scale(.045+.03*Math.abs(Math.sin(t*10)))};
 g.tick(1,0);return g}
function table(r=.85){const g=G();g.add(C('#fff',r,.05,.045,[0,.76,0],{pat:4}),C('#FF9C86',r-.03,.09,.04,[0,.68,0]),K('#D9975C',.09,.5,[0,.35,0]),C('#D9975C',.36,.05,.045,[0,.05,0]));return g}
function chair(){const g=G();g.add(B('#D9975C',.42,.45,.06,.055,[0,.95,-.42]),C('#FFC857',.42,.07,.06,[0,.44,0]));for(const x of[-.28,.28])for(const z of[-.28,.28])g.add(K('#D9975C',.05,.34,[x,.2,z]));return g}
function plant(){const g=G();g.add(new Node(cyl(.2,.25,.05,.31),'#FF7A66',{p:[0,.25,0]}));for(let i=0;i<7;i++){const a=G();a.r=[0,i*.9,0];a.add(S('#4FB36B',[.05,.5,.13],[.28+.05*(i%2),.92,0],{r:[0,0,-.55-.2*(i%2)]}));g.add(a)}return g}
function salon(){const g=G();g.add(new Node(quad(),'#fff',{s:[20,1,30],p:[0,0,20],pat:1,cast:false}),new Node(quad(),'#fff',{s:[20,1,12],r:[PI/2,0,0],p:[0,12,-3.6],pat:2,cast:false}),B('#FFFAF3',15,.13,.06,.04,[0,.13,-3.55]));
 for(const x of[-4.7,-.7])g.add(B('#FFFAF3',1.05,.95,.07,.07,[x,2.85,-3.55]),B('#fff',.9,.8,.04,.03,[x,2.85,-3.5],{pat:5,unlit:1}),B('#FFFAF3',.045,.85,.04,.03,[x,2.85,-3.45]),B('#FFFAF3',.95,.045,.04,.03,[x,2.85,-3.45]));
 for(const x of[-6.7,1.75]){const p=plant();p.p=[x,0,-3];g.add(p)}
 for(const x of[-3.3,.8])g.add(new Node(lathe([[.5,0],[.46,.2],[.3,.36],[0,.42]],28),'#FF7A66',{p:[x,3.95,-2.3]}),S('#FFCF45',.17,[x,3.96,-2.3],{unlit:1}),K('#33263A',.015,12,[x,10.3,-2.3]));
 const k=G();k.add(B('#3FA39A',2,.5,.62,.08,[4.75,.5,-2.85]),B('#FFFAF3',2.08,.07,.72,.06,[4.75,1.05,-2.82]),B('#5B4A50',.75,.04,.5,.035,[3.75,1.15,-2.8]),new Node(bowl(.42,.24,.07),'#FF7A66',{p:[3.75,1.19,-2.8],sp:.3}),K('#D9975C',.055,.5,[4.3,1.4,-2.55],{r:[0,-.5,PI/2]}),new Node(bowl(.38,.45,.06),'#3FA39A',{p:[5,1.12,-2.85],sp:.3}),new Node(tor(.36,.03),'#FFFAF3',{p:[5,1.56,-2.85]}));
 for(const[x,z]of[[5.8,-2.9],[6.15,-2.6],[6.25,-3]])k.add(S('#EE4B43',.18,[x,1.29,z],{sp:.4}));
 k.add(B('#D9975C',1.6,.05,.25,.04,[4.6,2.7,-3.3]));for(let i=0;i<5;i++)k.add(C(['#FF7A66','#FFCF45','#3FA39A'][i%3],.19,.2,.05,[3.4+i*.6,2.95,-3.3]));g.add(k);g.kit=k;return g}
function badge(ok){const g=G();g.add(new Node(cyl(.62,.1,.09),ok?'#4FB36B':'#EE4B43',{r:[PI/2,0,0]}));const w=(x,y,l,a)=>K('#ffffff',.085,l,[x,y,.12],{r:[0,0,a],unlit:1});ok?g.add(w(-.17,-.1,.26,.8),w(.09,.01,.5,-.72)):g.add(w(0,0,.52,PI/4),w(0,0,.52,-PI/4));return g}
