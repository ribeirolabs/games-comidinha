// ===== Mini motor 3D (grupos, malhas e sombras; mesma ideia de cena do Three.js) =====
const PI=Math.PI,cv=document.getElementById('c');
const gl=cv.getContext('webgl2',{antialias:true,alpha:true,powerPreference:'high-performance'});
const lin=h=>{const n=parseInt(h.slice(1),16);return [n>>16&255,n>>8&255,n&255].map(v=>Math.pow(v/255,2.2))};
const mix=(a,b,t)=>a+(b-a)*t,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),mix3=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
const mul=(a,b)=>{const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o};
const norm=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l)},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],sub=(a,b)=>a.map((v,i)=>v-b[i]);
const look=(e,t)=>{const z=norm(sub(e,t)),x=norm(cross([0,1,0],z)),y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,e),-dot(y,e),-dot(z,e),1])};
const persp=(f,a,n,r)=>{const t=1/Math.tan(f/2);return new Float32Array([t/a,0,0,0,0,t,0,0,0,0,(r+n)/(n-r),-1,0,0,2*r*n/(n-r),0])};
const ortho=(s,n,f)=>new Float32Array([1/s,0,0,0,0,1/s,0,0,0,0,-2/(f-n),0,0,0,-(f+n)/(f-n),1]);
class Node{constructor(geo,col,o={}){this.geo=geo||null;this.p=[0,0,0];this.r=[0,0,0];this.s=[1,1,1];this.kids=[];this.vis=true;this.unlit=0;this.pat=0;this.a=1;this.sp=.12;this.cast=true;if(col)this.c=lin(col);
  const{p,r,s,...x}=o;if(p)this.p=[...p];if(r)this.r=[...r];if(s!=null)this.s=typeof s==='number'?[s,s,s]:[...s];Object.assign(this,x)}
  add(...k){for(const n of k){n.par=this;this.kids.push(n)}return this}
  rm(){const k=this.par?.kids;if(k){const i=k.indexOf(this);if(i>=0)k.splice(i,1)}this.par=null;return this}
  scale(v){this.s=[v,v,v];return this}
  upd(pw){const[a,b,c]=this.r,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b),cc=Math.cos(c),sc=Math.sin(c),[x,y,z]=this.s;
   const m=new Float32Array([(cb*cc+sb*sa*sc)*x,ca*sc*x,(-sb*cc+cb*sa*sc)*x,0,(-cb*sc+sb*sa*cc)*y,ca*cc*y,(sb*sc+cb*sa*cc)*y,0,sb*ca*z,-sa*z,cb*ca*z,0,this.p[0],this.p[1],this.p[2],1]);
   this.w=pw?mul(pw,m):m;for(const k of this.kids)if(k.vis)k.upd(this.w)}
  each(f){f(this);this.kids.forEach(k=>k.each(f))}
  wp(){let q=[...this.p],n=this.par;this.root().upd();return [this.w[12],this.w[13],this.w[14]]}
  root(){let n=this;while(n.par)n=n.par;return n}}
const G=()=>new Node();
// geometrias
function mk(P,N,I){const v=gl.createVertexArray();gl.bindVertexArray(v);[P,N].forEach((d,i)=>{gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(d),gl.STATIC_DRAW);gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,0,0)});gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(I),gl.STATIC_DRAW);gl.bindVertexArray(null);return{v,n:I.length}}
const memo=f=>{const m={};return(...a)=>m[JSON.stringify(a)]??=f(...a)};
function lathe(pr,seg=28){ // pontos [r,y] ou [r,y,nr,ny]
 pr=pr.map((q,i)=>{if(q.length>2)return q;const a=pr[Math.max(0,i-1)],b=pr[Math.min(pr.length-1,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1;return[q[0],q[1],dy/l,-dx/l]});
 const P=[],N=[],I=[];for(let s=0;s<=seg;s++){const t=s/seg*2*PI,c=Math.cos(t),n=Math.sin(t);for(const q of pr){P.push(q[0]*c,q[1],q[0]*n);N.push(q[2]*c,q[3],q[2]*n)}}
 const k=pr.length;for(let s=0;s<seg;s++)for(let i=0;i<k-1;i++){const a=s*k+i,b=a+k;I.push(a,b,a+1,b,b+1,a+1)}return mk(P,N,I)}
const arcp=(cx,cy,r,a,b,n)=>Array.from({length:n+1},(_,i)=>{const t=mix(a,b,i/n);return[cx+r*Math.cos(t),cy+r*Math.sin(t),Math.cos(t),Math.sin(t)]});
const sph=memo(()=>lathe(arcp(0,0,1,-PI/2,PI/2,18),28));
const cyl=memo((r,h,b=.04,r2=r)=>lathe([[0,-h,0,-1],...arcp(r-b,-h+b,b,-PI/2,0,5),...arcp(r2-b,h-b,b,0,PI/2,5),[0,h,0,1]],36));
const capg=memo((r,l)=>lathe([...arcp(0,-l/2,r,-PI/2,0,7),...arcp(0,l/2,r,0,PI/2,7)],18));
const bowl=memo((r,h,t=.08)=>lathe([[0,0,0,-1],...arcp(r*.72-.05,.05,.05,-PI/2,-.2,4),[r-.02,h*.6],...arcp(r-t/2,h,t/2,0,PI,6),[r-t-.03,h*.55],[r*.65,t*1.2],[0,t*1.2,0,1]],36));
const tor=memo((R,r,a0=0,a1=2*PI)=>{const P=[],N=[],I=[],A=Math.max(8,Math.ceil((a1-a0)*8)),B=12;for(let i=0;i<=A;i++){const u=mix(a0,a1,i/A);for(let j=0;j<=B;j++){const v=j/B*2*PI,c=Math.cos(v),s=Math.sin(v);P.push((R+r*c)*Math.cos(u),r*s,(R+r*c)*Math.sin(u));N.push(c*Math.cos(u),s,c*Math.sin(u))}}for(let i=0;i<A;i++)for(let j=0;j<B;j++){const a=i*(B+1)+j,b=a+B+1;I.push(a,b,a+1,b,b+1,a+1)}return mk(P,N,I)});
const box=memo((x,y,z,r=.05)=>{const h=[x,y,z],ax=h.map(a=>[-a,-a+r*.3,-a+r*.7,-a+r,a-r,a-r*.7,a-r*.3,a]),P=[],N=[],I=[];for(let f=0;f<3;f++)for(const s of[-1,1]){const u=(f+1)%3,v=(f+2)%3,b=P.length/3;for(const i of ax[u])for(const j of ax[v]){const p=[];p[f]=s*h[f];p[u]=i;p[v]=j;const q=p.map((c,k)=>clamp(c,-h[k]+r,h[k]-r)),n=norm(sub(p,q));P.push(...q.map((c,k)=>c+n[k]*r));N.push(...n)}for(let i=0;i<7;i++)for(let j=0;j<7;j++){const a=b+i*8+j;I.push(a,a+8,a+1,a+8,a+9,a+1)}}return mk(P,N,I)});
const quad=memo(()=>mk([-1,0,-1,1,0,-1,1,0,1,-1,0,1],[0,1,0,0,1,0,0,1,0,0,1,0],[0,1,2,0,2,3]));
const S=(c,r,p,o={})=>new Node(sph(),c,{s:r,p,...o});
const B=(c,x,y,z,r,p,o={})=>new Node(box(x,y,z,r),c,{p,...o});
const C=(c,r,h,b,p,o={})=>new Node(cyl(r,h,b),c,{p,...o});
const K=(c,r,l,p,o={})=>new Node(capg(r,l),c,{p,...o});
// shaders
const prog=(v,f)=>{const p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const o=gl.createShader(t);gl.shaderSource(o,'#version 300 es\nprecision highp float;\n'+s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));gl.attachShader(p,o)}gl.linkProgram(p);const u={};for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){const n=gl.getActiveUniform(p,i).name;u[n]=gl.getUniformLocation(p,n)}return{p,u}};
const PS=prog('layout(location=0)in vec3 P;uniform mat4 M,L;void main(){gl_Position=L*(M*vec4(P,1.));}','void main(){}');
const PM=prog(`layout(location=0)in vec3 P;layout(location=1)in vec3 N;uniform mat4 M,V,L;out vec3 w,n;out vec4 l;void main(){vec4 q=M*vec4(P,1.);w=q.xyz;n=transpose(inverse(mat3(M)))*N;l=L*(q+vec4(normalize(n)*.035,0.));gl_Position=V*q;}`,
`precision highp sampler2DShadow;in vec3 w,n;in vec4 l;uniform vec3 C,E,D;uniform float X,A,G;uniform int T;uniform sampler2DShadow Z;out vec4 o;
vec3 h(vec3 c){return pow(c,vec3(2.2));}
vec3 pat(vec3 c){
 if(T==1){if(w.x>2.35){vec2 g=floor(w.xz/.7);return mod(g.x+g.y,2.)<.5?h(vec3(.97,.95,.92)):h(vec3(.75,.88,.85));}
  float r=floor(w.z/.5),x=w.x/2.6+r*.37;vec3 k=mix(h(vec3(.93,.73,.51)),h(vec3(.89,.65,.42)),fract(sin(r*12.9+floor(x)*7.3)*43.));float e=min(.5-abs(fract(w.z/.5)-.5),min(fract(x),1.-fract(x))*5.);return k*mix(.86,1.,smoothstep(0.,.035,e));}
 if(T==2){float y=1.45;vec3 a=h(vec3(1.,.89,.81)),b=h(vec3(.5,.75,.7))*mix(1.,.9,smoothstep(.95,1.,abs(sin(w.x*2.6))));return mix(w.y>y?a:b,vec3(1.),smoothstep(.075,.055,abs(w.y-y)));}
 if(T==3){vec2 g=w.xy/.62;g.x+=.5*mod(floor(g.y),2.);vec2 f=abs(fract(g)-.5);return mix(h(vec3(.53,.77,.73)),h(vec3(.95,.98,.97)),smoothstep(.45,.475,max(f.x,f.y)));}
 if(T==4)return mix(h(vec3(.93,.745,.525)),h(vec3(.89,.67,.43)),smoothstep(-.15,.15,sin(w.z*8.+.5*sin(w.x*1.4))));
 if(T==5)return mix(h(vec3(.85,.95,.98)),h(vec3(.56,.83,.93)),smoothstep(1.8,3.6,w.y));
 return c;}
void main(){vec3 c=T==0?C:pat(C);if(X>.5){o=vec4(pow(c,vec3(1./2.2)),A)*vec4(vec3(A),1.);return;}
 vec3 N=normalize(n),v=normalize(E-w);vec3 q=l.xyz/l.w*.5+.5;float s=0.;
 for(int i=0;i<9;i++){vec2 k=vec2(i%3-1,i/3-1)*1.6/2048.;s+=texture(Z,vec3(q.xy+k,q.z-.0012));}s/=9.;if(any(greaterThan(abs(q.xy-.5),vec2(.495))))s=1.;
 float d=max(0.,dot(N,D)*.8+.2);s=mix(1.,s,smoothstep(-.05,.2,dot(N,D)));
 vec3 L=vec3(1.,.93,.82)*.9*d*mix(.18,1.,s)+vec3(.42,.42,.5)*(.65+.35*N.y)+vec3(.27,.17,.11)*(.5-.5*N.y);
 vec3 r=c*L;if(T==0||T==4){r+=(c*.6+.4)*.13*pow(1.-max(0.,dot(N,v)),3.5);r+=G*pow(max(0.,dot(N,normalize(D+v))),45.)*s;}
 r=mix(r,1.-exp(-r*2.1),smoothstep(.55,1.2,max(r.x,max(r.y,r.z)))*.5);
 o=vec4(pow(clamp(r,0.,1.),vec3(1./2.2)),1.)*A;}`);
const SM=2048,shT=gl.createTexture(),shF=gl.createFramebuffer();gl.bindTexture(gl.TEXTURE_2D,shT);gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,SM,SM,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
for(const[k,v]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
gl.bindFramebuffer(gl.FRAMEBUFFER,shF);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,shT,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
const SUN=norm([-.55,1.05,.6]),FOV=24*PI/180;
let VP=null,EYE=null,VW=1,VH=1;
function camera(cam,asp){const t=Math.tan(FOV/2),d=Math.max(cam.h/2/t,cam.w/2/t/asp),q=cam.pitch;const e=[cam.t[0],cam.t[1]+d*Math.sin(q),cam.t[2]+d*Math.cos(q)];return{e,m:mul(persp(FOV,asp,1,120),look(e,cam.t))}}
function render(root,cam,x,y,w,h,clear){const{e,m}=camera(cam,w/h);root.upd();const op=[],tr=[];(function go(n){if(!n.vis)return;if(n.geo)(n.a<1?tr:op).push(n);n.kids.forEach(go)})(root);
 const R=cam.sh||Math.max(cam.w,cam.h)*.75,c=cam.t,L=mul(ortho(R,1,60),look(c.map((v,i)=>v+SUN[i]*30),c));
 gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.depthMask(true);gl.bindFramebuffer(gl.FRAMEBUFFER,shF);gl.viewport(0,0,SM,SM);gl.clear(gl.DEPTH_BUFFER_BIT);gl.useProgram(PS.p);gl.uniformMatrix4fv(PS.u.L,false,L);
 for(const n of op)if(n.cast&&!n.unlit){gl.uniformMatrix4fv(PS.u.M,false,n.w);gl.bindVertexArray(n.geo.v);gl.drawElements(gl.TRIANGLES,n.geo.n,gl.UNSIGNED_SHORT,0)}
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(x,y,w,h);gl.enable(gl.SCISSOR_TEST);gl.scissor(x,y,w,h);gl.clearColor(...clear);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.disable(gl.SCISSOR_TEST);
 const u=PM.u;gl.useProgram(PM.p);gl.uniformMatrix4fv(u.V,false,m);gl.uniformMatrix4fv(u.L,false,L);gl.uniform3fv(u.E,e);gl.uniform3fv(u.D,SUN);gl.bindTexture(gl.TEXTURE_2D,shT);gl.uniform1i(u.Z,0);
 const dr=n=>{gl.uniformMatrix4fv(u.M,false,n.w);gl.uniform3fv(u.C,n.c);gl.uniform1f(u.X,n.unlit);gl.uniform1f(u.A,n.a);gl.uniform1f(u.G,n.sp);gl.uniform1i(u.T,n.pat);gl.bindVertexArray(n.geo.v);gl.drawElements(gl.TRIANGLES,n.geo.n,gl.UNSIGNED_SHORT,0)};
 op.forEach(dr);if(tr.length){gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);tr.forEach(dr);gl.depthMask(true)}
 return{e,m}}
const project=p=>{const m=VP,a=m[3]*p[0]+m[7]*p[1]+m[11]*p[2]+m[15];return[((m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12])/a*.5+.5)*VW,(.5-(m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13])/a*.5)*VH]};
function ray(px,py,y,cam){const asp=VW/VH,t=Math.tan(FOV/2),{e}=camera(cam,asp),f=norm(sub(cam.t,e)),x=norm(cross(f,[0,1,0])),u=cross(x,f),a=(px/VW*2-1)*t*asp,b=(1-py/VH*2)*t,d=f.map((v,i)=>v+x[i]*a+u[i]*b),k=(y-e[1])/d[1];return[e[0]+d[0]*k,y,e[2]+d[2]*k]}
