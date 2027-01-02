const $=s=>document.querySelector(s);
const YHM=window.YHMotion;
const motionPref=matchMedia('(prefers-reduced-motion: reduce)');
const budget=()=>YHM?.profile()||{tier:motionPref.matches?'static':'balanced',fps:30,strands:260,dpr:1.2,pixels:1050000,veil:10};
const introReady=YHM?.ready||Promise.resolve();

/* Start canon only after the logo intro finishes at its navbar position. */
introReady.then(()=>{
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(reduced)return;
  let index=0;
  document.querySelectorAll('.hero h1 [data-canon]').forEach(el=>{
    const text=el.textContent||'';
    el.innerHTML=[...text].map(char=>{
      if(char===' ')return ' ';
      const span=document.createElement('span');
      span.className='canon-char';
      span.style.setProperty('--canon-i',String(index++));
      span.textContent=char;
      return span.outerHTML;
    }).join('');
  });
});

/* Dòng chảy ánh sáng 3D (WebGL2) chạy suốt trang.
   Mỗi sợi là một đường cong trong không gian: t<0 lao từ xa phía trên về điểm lửa ở hero,
   t>0 đi theo chiều cuộn, uốn lượn sau từng mục; mỗi lần chạm mép trang thì tụ thành một điểm lửa,
   lần cuối tụ lại dưới form đăng ký cuối trang.
   Canvas cố định theo màn hình; mỗi khung hình chỉ vẽ đoạn đang nhìn thấy. */
(()=>{
  const cv=$('#page-flow'),hero=$('.hero'),panel=$('#ai-stage'),cta=$('#hero-cta'),endBtn=$('#bat-dau .btn');
  let booted=false,bootPending=false;
  function boot(){
    bootPending=false;
    if(booted||budget().tier==='static'||document.hidden)return;
    booted=true;
    try{start()}catch(err){cv.hidden=true;console.warn('Your Hearths: CSS background fallback',err)}
  }
  function start(){
  let gl;
  try{gl=cv.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,powerPreference:'low-power'})}catch{return}
  if(!gl)return; // không có WebGL2: trang vẫn dùng nền màu sẵn có
  const N=128,KN=8,SEG=184,MAX=640,DROP=.8, // DROP: số đơn vị đi xuống ứng với t=1
    GAP=2.4,PACE=.26; // luồng sáng: khoảng cách giữa hai luồng và tốc độ chạy (đơn vị t, t mỗi giây)
  // Màu logo theo vị trí dọc trang: xanh dương, xanh ngọc, xanh lá, vàng rồi quay về. uTime đẩy cả dải đổi màu chậm
  const HUE=`
  vec3 hue(float x){
    x=1.-abs(fract(x*.47+uTime*.012)*2.-1.);
    vec3 c=mix(vec3(.07,.30,1.),vec3(.04,.66,.98),smoothstep(.20,.42,x));
    c=mix(c,vec3(.10,.84,.50),smoothstep(.40,.58,x));c=mix(c,vec3(.62,.88,.20),smoothstep(.60,.74,x));
    return mix(c,vec3(1.,.70,.16),smoothstep(.74,.90,x));
  }`;
  // Nhánh: khoảng 1/4 số sợi tách khỏi mép dải, cong ra ngoài rồi mờ dần ở ngọn; hết một nhánh lại mọc nhánh mới
  const SPRIG=`
  const float POSE=6.; // hình dáng dải đứng yên ở một thời điểm cố định; chỉ ánh sáng chạy theo uTime
  float sprig(float seed){return step(.76,fract(seed*17.31));}
  float leafy(float t){return t<0.?smoothstep(.10,.38,-t):smoothstep(.10,.55,t);} // đầu trang cũng mọc nhánh, chừa sát đốm lửa
  float grow(float t,float seed){return fract(abs(t)*(.75+.5*fract(seed*53.3))+seed*37.-POSE*.022);}`;
  // Luồng sáng chạy từ đầu trang tới đốm lửa cuối: đầu luồng sáng gắt, đuôi kéo dài phía sau
  const BEAM=`
  uniform float uRun,uBeam;
  float beam(float t,float lag){float d=mod(uRun-lag-t,float(${GAP}));return uBeam*((.72*exp(-d*7.)+.28*exp(-d*2.2))*smoothstep(0.,.26,d)+exp(-(float(${GAP})-d)*30.)*.25);}`;
  const PATH=`
  uniform vec2 uRes,uCore,uLook;uniform float uTime,uReach,uUnit,uSpin,uEnd,uWave[${N}],uKnot[${KN}];
  ${SPRIG}
  mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
  float wave(float t){                                         // B-spline bậc 3 qua các mẫu của đường đi
    float u=clamp(t/uEnd,0.,1.)*float(${N - 1}),f=fract(u);int i=int(u);
    float a=uWave[max(i-1,0)],b=uWave[i],c=uWave[min(i+1,${N - 1})],d=uWave[min(i+2,${N - 1})];
    return(a*(1.-f)*(1.-f)*(1.-f)+b*(3.*f*f*f-6.*f*f+4.)+c*(-3.*f*f*f+3.*f*f+3.*f+1.)+d*f*f*f)/6.;
  }
  float stray(float seed){return step(.62,fract(seed*17.31));} // khoảng 38% số sợi là sợi li ti
  float knot(float t){float d=9.;for(int i=0;i<${KN};i++){float x=abs(t-uKnot[i]),m=max(.3-abs(d-x),0.);d=min(d,x)-m*m*.833;}return max(d,0.);} // khoảng cách tới điểm lửa ở mép gần nhất
  float axis(float t){
    float h=(sqrt(t*t+.0256)-.16)*uReach*(t<0.?1.62:1.2);
    return t<0.?h:mix(h,wave(t),smoothstep(.08,.5,t));
  }
  // xy: vị trí trên màn hình (đơn vị uUnit, gốc ở điểm lửa), z: độ phóng theo phối cảnh
  vec3 place(float t,float ang,float rad,float seed){
    const float F=1.75;
    float e=min(abs(t),max(uEnd-t,0.)),kn=knot(t),m=max(.6-abs(e-kn),0.),a=max(min(e,kn)-m*m*.4167,0.),z=t<0.?t*.40-.12*abs(t):.42*sin(t*1.25);
    vec2 c=vec2(axis(t),t<0.?-t*1.12:-t*${DROP}),nrm;
    if(t<0.)nrm=normalize(vec2(1.,t/sqrt(t*t+.0256)*1.1));
    else{nrm=normalize(vec2(${DROP},(axis(t+.02)-axis(t))/.02));nrm.y*=mix(1.,.85,smoothstep(.25,.9,t));} // bớt thành phần dọc để khúc cua không bị gấp
    float open=.010+.40*pow(min(a,1.),1.25);
    if(t>0.)open=mix(open,(.36+.05*sin(t*1.7))*(1.-exp(-open/.27)),smoothstep(.10,.6,t));
    float th=ang+uSpin+t*1.9+sin(POSE*.31+seed*6.28)*.10;     // xoắn quanh trục
    float wob=1.+.12*sin(abs(t)*7.-POSE*.9+seed*21.);
    vec2 o=vec2(cos(th),sin(th))*rad*open*wob;
    float silk=smoothstep(.35,1.,t);                            // từ thân trang trở đi: dải dẹt, lật qua lật lại như lụa
    o.y*=mix(1.,.26,silk);o=rot(silk*(.75*sin(t*2.1-POSE*.22)+.35*sin(t*.9+POSE*.13)))*o;
    float loose=stray(seed)*silk*smoothstep(0.,.34,a),far=fract(seed*91.7);
    o*=1.+loose*(.25+.75*far)*pow(sin(t*(1.6+far*1.5)+seed*40.+POSE*.12),2.);
    o+=loose*(.04+.12*far)*vec2(sin(t*(3.+far*3.)+seed*57.+POSE*.26),cos(t*(2.3+far*2.)+seed*31.-POSE*.21));
    float g=grow(t,seed),out1=sprig(seed)*leafy(t)*smoothstep(0.,.3,a);
    o.x+=out1*(fract(seed*71.9)<.5?-1.:1.)*g*g*(.14+.34*far);          // ngọn nhánh chĩa ra hai bên
    vec3 off=vec3(nrm*o.x,o.y*1.25);
    off.xz=rot(uLook.x)*off.xz;off.yz=rot(uLook.y)*off.yz;
    vec3 p=vec3(0.,0.,z);vec2 flat2=c;
    if(t<0.){p=vec3(c,z);p.xz=rot(uLook.x)*p.xz;p.yz=rot(uLook.y)*p.yz;flat2=vec2(0.);}
    p+=off;float s=F/max(F-p.z,.35);
    return vec3(flat2+p.xy*s,s);
  }
  vec3 proj(vec3 p){return vec3(uCore+p.xy*uUnit,p.z);} // px, y hướng lên`;
  const VS=`#version 300 es
  precision highp float;
  layout(location=0)in vec2 aV;layout(location=1)in vec4 aS;layout(location=2)in vec4 aC;
  uniform float uA,uSpan,uVeil;
  ${PATH}
  out float vT,vX,vDepth,vSeed,vKnot,vLane;out vec3 vCol;
  void main(){
    float t=min(uA+aV.x*uSpan,uEnd);
    float sd=aS.z*(1.-uVeil);                                   // màn mờ không tách sợi, không mọc nhánh
    vec3 p=proj(place(t,aS.x,aS.y,sd)),q=proj(place(t+.006,aS.x,aS.y,sd));
    vec2 d=normalize(q.xy-p.xy+1e-5),n=vec2(-d.y,d.x);
    float blur=max(0.,p.z-1.25)*3.2;                            // sợi gần mắt: to và nhòe
    float w=(aS.w*pow(p.z,1.6)+blur+.55)*uUnit/900.*1.5+.5;
    w*=mix(1.,mix(.72,mix(.42,.62,sprig(aS.z)),stray(aS.z)),smoothstep(.35,1.,t));
    w=mix(w,uUnit*(.05+.07*aS.z),uVeil);
    vec2 xy=p.xy+n*aV.y*w;
    gl_Position=vec4(xy/uRes*2.-1.,0.,1.);
    vT=t;vKnot=knot(t);vLane=cos(aS.x+uSpin+t*1.9)*aS.y;vX=aV.y;vDepth=p.z;vSeed=aS.z;vCol=aC.rgb;
  }`;
  const FS=`#version 300 es
  precision highp float;
  in float vT,vX,vDepth,vSeed,vKnot,vLane;in vec3 vCol;uniform float uTime,uGain,uTop,uRest,uEnd,uVeil;out vec4 o;
  ${HUE}
  ${BEAM}
  ${SPRIG}
  void main(){
    float e=min(abs(vT),max(uEnd-vT,0.)),a=min(e,vKnot),line=exp(-vX*vX*3.6)*(1.-vX*vX);
    float f=fract(vT*.55-uTime*(.10+.07*vSeed)+vSeed*13.);
    float comet=pow(f,9.)*smoothstep(1.,.97,f);                 // vệt sáng chạy dọc sợi
    float shade=smoothstep(.55,1.35,vDepth);                    // xa thì tối
    float core=exp(-e*6.5);      
    float fade=vT<0.?smoothstep(1.2,.72,-vT):1.;
    vec3 warm=mix(vec3(.96,.62,.14),vec3(1.,.86,.46),exp(-a*6.5));
    float body=smoothstep(.06,.5,vT),lane=clamp(vLane*.5+.5+(vSeed-.5)*.22,0.,1.);
    // Vệt bóng satin trượt ngang khi dải lật
    float gloss=exp(-pow((lane-.5-.34*sin(vT*2.3-uTime*.28))*3.6,2.));
    vec3 tint=hue(vT/uEnd+(lane-.5)*.26+(vSeed-.5)*.10),silk=mix(tint,vec3(1.,.93,.97),gloss*.30);
    float pulse=exp(-pow((fract(vT*.42-uTime*.11)-.5)*8.5,2.))*body; // xung sáng đi từ đốm lửa này sang đốm lửa kia
    vec3 c=mix(mix(vCol,silk,body*.94),warm,clamp(core*1.15,0.,1.));
    c=mix(c,mix(tint,vec3(1.),.55),exp(-vKnot*vKnot*60.)*.8); // sát đốm sáng: cùng màu, sáng hơn
    float spread=mix(.045,1.,smoothstep(0.,.62,e))*mix(.05,1.,smoothstep(0.,.5,vKnot));             // gần điểm lửa sợi chồng nhau nên giảm sáng từng sợi
    float k=(.07+.15*shade+comet*1.15*(.3+shade))*line*fade*spread*uGain/(1.+max(0.,vDepth-1.2)*3.4);
    k*=vT<0.?mix(1.,uTop,smoothstep(.02,.22,a)):mix(1.,uRest,smoothstep(.03,.30,vT)*smoothstep(0.,.14,vKnot));
    k*=mix(1.,.40+.42*gloss,body*smoothstep(0.,.25,a))*(1.+.55*pulse);
    float g=grow(vT,vSeed);                                     // nhánh: sáng ở gốc, tan ở ngọn
    k*=mix(1.,smoothstep(0.,.12,g)*pow(1.-g,.8)*(vT<0.?4.2:5.5),sprig(vSeed)*leafy(vT)*smoothstep(0.,.3,a)*(1.-uVeil));
    float run=beam(vT,.16*fract(vSeed*43.7)+.10*vLane*vLane),near=smoothstep(0.,.35,a),deep=smoothstep(.35,1.1,vT); // luồng sáng, mỗi sợi lệch nhịp một chút
    k*=1.+run*mix(.7,mix(1.3,6.5,deep),near)*(1.-uVeil);
    if(uVeil>.5){                                               // màn lụa mờ phía sau các sợi
      float sheen=.55+.45*sin(vT*9.+vSeed*20.-uTime*.7);
      k=exp(-vX*vX*4.)*(1.-vX*vX)*(.012+.030*gloss+.010*pulse)*sheen*body*smoothstep(0.,.3,a)*(.6+.6*shade)*(1.+2.2*run*deep);
      c=mix(c,silk,.5);
    }
    c=mix(c,vec3(1.,.95,.84),clamp(comet*.22+run*run*mix(.12,.55,deep),0.,1.)*(1.-uVeil))*k;
    o=vec4(c,max(c.r,max(c.g,c.b)));
  }`;
  const PVS=`#version 300 es
  precision highp float;
  layout(location=1)in vec4 aS;layout(location=2)in vec4 aC;uniform float uDpr,uA,uSpan;
  ${PATH}
  ${HUE}
  out vec3 vCol;out float vA;
  void main(){
    float t=uA+mod(aS.z*uSpan+uTime*(.04+.07*aS.w)-uA,uSpan);   // hạt gắn với trang, lặp trong đoạn đang thấy
    vec3 p=proj(place(min(t,uEnd),aS.x*1.7,aS.y*1.35+.1,aS.z));
    gl_Position=vec4(p.xy/uRes*2.-1.,0.,1.);
    gl_PointSize=(2.+5.*pow(p.z,2.2)*aS.z)*uDpr;
    vCol=mix(aC.rgb,mix(hue(t/uEnd),vec3(1.),.25),smoothstep(.3,1.,t));vA=(t<0.?smoothstep(1.1,.8,-t):smoothstep(0.,.3,uEnd-t))*(.35+.4*aS.z)/(1.+max(0.,p.z-1.3)*3.);
  }`;
  const PFS=`#version 300 es
  precision highp float;in vec3 vCol;in float vA;out vec4 o;
  void main(){float r=length(gl_PointCoord*2.-1.);vec3 c=vCol*exp(-r*r*4.)*(1.-smoothstep(.8,1.,r))*vA;o=vec4(c,max(c.r,max(c.g,c.b)));}`;
  const GVS=`#version 300 es
  precision highp float;out vec2 v;void main(){v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(v*2.-1.,0.,1.);}`;
  const GFS=`#version 300 es
  precision highp float;in vec2 v;uniform vec2 uRes,uCore,uTail,uFire[${KN}];uniform float uFireAt[${KN}],uFlare[${KN}],uTailFlare;uniform vec4 uHead[3];uniform int uFires;uniform float uUnit,uTime;out vec4 o;
  ${HUE}
  vec3 spark(vec2 p,vec3 tint){
    float r=length((v*uRes-p)/uUnit),b=1.+.07*sin(uTime*1.7+tint.g*9.);
    return mix(tint,vec3(1.),.82)*exp(-r*r*2600.)*1.1*b+mix(tint,vec3(1.),.18)*exp(-r*22.)*.66*b+tint*exp(-r*7.)*.20*b;
  }
  vec3 flame(vec2 p){
    float r=length((v*uRes-p)/uUnit),b=1.+.07*sin(uTime*1.7)+.04*sin(uTime*3.1);
    return vec3(1.,.93,.74)*exp(-r*r*2600.)*1.1*b+vec3(1.,.72,.24)*exp(-r*24.)*.62*b+vec3(.96,.55,.12)*exp(-r*8.)*.15*b;
  }
  void main(){
    vec3 c=flame(uCore)+flame(uTail)*(1.+1.5*uTailFlare)+vec3(.12,.31,.71)*exp(-length(((v*uRes-uCore)/uUnit-vec2(.55,0.))*vec2(.8,1.))*2.6)*.36;
    for(int i=0;i<uFires;i++)c+=spark(uFire[i],hue(uFireAt[i]))*(1.+1.3*uFlare[i]);
    for(int i=0;i<3;i++){float r=length((v*uRes-uHead[i].xy)/uUnit);c+=mix(hue(uHead[i].z),vec3(1.),.12)*exp(-r*r*16.)*.20*uHead[i].w;} // quầng sáng đi theo đầu luồng
    c=max(c-.004,0.);c+=step(.001,c.b+c.r)*(fract(sin(dot(v*uRes,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;
    c=max(c,0.);o=vec4(c,min(1.,max(c.r,max(c.g,c.b))));
  }`;
  function program(vs,fs){
    const p=gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
      const shader=gl.createShader(type);gl.shaderSource(shader,src);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){const message=gl.getShaderInfoLog(shader);gl.deleteShader(shader);gl.deleteProgram(p);throw new Error(message||'WebGL shader unavailable')}
      gl.attachShader(p,shader);gl.deleteShader(shader);
    }
    gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS)){const message=gl.getProgramInfoLog(p);gl.deleteProgram(p);throw new Error(message||'WebGL link failure')}
    const u={};return{p,u:n=>n in u?u[n]:u[n]=gl.getUniformLocation(p,n)};
  }
  let strands,dots,glow,vao;
  // Bộ số ngẫu nhiên cố định để mỗi lần tải trang trông như nhau
  let s0=7;const rnd=()=>(s0=(s0*16807)%2147483647)/2147483647;
  const inst=new Float32Array(MAX*8),pal=[[.07,.24,.74],[.11,.34,.95],[.20,.46,1],[.38,.62,1],[1,.80,.33],[.96,.62,.13],[.25,.66,.23]];
  for(let i=0;i<MAX;i++){
    const u=rnd(),c=pal[u<.30?0:u<.63?1:u<.81?2:u<.87?3:u<.93?4:u<.97?5:6];
    inst.set([rnd()*6.2832,.18+.82*Math.sqrt(rnd()),rnd(),.35+rnd()*rnd()*1.5,...c,1],i*8);
  }
  const strip=new Float32Array((SEG+1)*4);
  for(let i=0;i<=SEG;i++)strip.set([i/SEG,-1,i/SEG,1],i*4);
  function init(){
    strands=program(VS,FS);dots=program(PVS,PFS);glow=program(GVS,GFS);
    vao=gl.createVertexArray();gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,strip,gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,inst,gl.STATIC_DRAW);
    for(const [l,off] of [[1,0],[2,16]]){gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,4,gl.FLOAT,false,32,off);gl.vertexAttribDivisor(l,1)}
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
  }
  let W=0,H=0,dpr=1,core=[0,0],tail=[0,0],unit=1,reach=1,tEnd=1,count=MAX,time=6,last=0,raf=0;
  let quality=budget(),adaptiveBalanced=false,adaptiveStatic=false,slowFrames=0,measureRaf=0,lost=false,broken=false;
  const getQuality=()=>{
    const requested=budget();
    return requested.tier==='static'||adaptiveStatic?YHM?.budgets.static||{...requested,tier:'static',fps:0}:adaptiveBalanced&&requested.tier==='cinematic'?YHM?.budgets.balanced||requested:requested;
  };
  const canDraw=()=>!broken&&!lost&&!document.hidden&&quality.tier!=='static';
  function stop(){if(raf)cancelAnimationFrame(raf);raf=0;last=0}
  function scheduleMeasure(){if(!measureRaf&&canDraw())measureRaf=requestAnimationFrame(()=>{measureRaf=0;if(canDraw())size()})}
  const waveX=new Float32Array(N),knotT=new Float32Array(KN);let fires=[]; // fires: vị trí [x,y] trên trang của các điểm lửa ở mép
  const ss=(a,b,x)=>{x=Math.max(0,Math.min(1,(x-a)/(b-a)));return x*x*(3-2*x)};
  // Hoành độ trục dải sáng tại t>0 (px), cùng công thức axis() trong shader
  function axisX(t){
    const at=i=>waveX[Math.max(0,Math.min(N-1,i))],u=t/tEnd*(N-1),i=Math.floor(u),f=u-i,h=(Math.sqrt(t*t+.0256)-.16)*reach*1.2;
    const w=(at(i-1)*(1-f)**3+at(i)*(3*f**3-6*f*f+4)+at(i+1)*(-3*f**3+3*f*f+3*f+1)+at(i+2)*f**3)/6;
    return core[0]+(h+(w-h)*ss(.08,.5,t))*unit;
  }
  // Đo lại bố cục: mọi tọa độ y ở đây tính theo trang, không theo màn hình
  function size(){
    const box=e=>{const r=e.getBoundingClientRect();return{l:r.left,r:r.right,t:r.top+scrollY,b:r.bottom+scrollY,h:r.height}};
    const p=box(panel),b=box(cta),e=box(endBtn),phone=innerWidth<=600,one=innerWidth<1024;
    W=document.documentElement.clientWidth;H=innerHeight;if(!W||!H)return;dpr=Math.min(devicePixelRatio||1,quality.dpr,Math.sqrt(quality.pixels/(W*H)));
    const cw=Math.round(W*dpr),ch=Math.round(H*dpr);if(cv.width!==cw||cv.height!==ch){cv.width=cw;cv.height=ch}
    core=[one?(phone?W*.13:p.l-34):p.l-Math.min(84,(p.l-b.r)*.55),one?(phone?p.t-58:p.t+p.h*.3):p.t+p.h*.7];
    tail=[(e.l+e.r)/2,e.b+(phone?30:46)];
    unit=phone?620:Math.min(hero.offsetHeight,1100)*.82;reach=Math.max(.75,(W-core[0])/unit*.95);
    const len=Math.max(1,tail[1]-core[1]);tEnd=len/unit/DROP;count=Math.min(MAX,quality.strands);
    // Một dải liền lượn qua lại, lần lượt chạm mép phải rồi mép trái, lượt cuối ở mép phải trước khi về điểm lửa cuối trang
    const q=box($('#chatos')),t2=box($('#chatos h2')),z=box($('#bat-dau')),y1=z.t+z.h*.34;
    const edge=Math.max(20,W*.024),way=[[core[1],core[0]]];
    // Phải ở đầu phần thân, trái ngay trên tiêu đề (dải lụa trải hết bề ngang ở khoảng trống), rồi lượn tiếp tới phần end
    const y0=q.t+20,y2=Math.max(y0+28,t2.t-32);
    let n=Math.max(1,Math.round((y1-y2)/Math.max(1000,W*.78)));n=Math.min(KN-3,n+1-n%2);
    way.push([y0,W-edge],[y2,edge]);
    for(let i=1;i<=n;i++)way.push([y2+(y1-y2)*i/n,i%2?W-edge:edge]);
    way.push([tail[1],tail[0]]);
    for(let i=0,k=0;i<N;i++){
      const y=core[1]+len*i/(N-1);while(k<way.length-2&&y>way[k+1][0])k++;
      const [y0,x0]=way[k],[y1,x1]=way[k+1],f=Math.max(0,Math.min(1,(y-y0)/(y1-y0)));
      waveX[i]=(x0+(x1-x0)*f*f*(3-2*f)-core[0])/unit;
    }
    // Điểm lửa phải nằm đúng trên trục dải sáng, nên tính lại bằng cùng công thức axis() trong shader
    knotT.fill(99);fires=way.slice(1,-1).map(([y],k)=>{
      const t=(y-core[1])/unit/DROP;knotT[k]=t;return[axisX(t),y];
    });
    draw();
  }
  function draw(){
    if(!canDraw()||gl.isContextLost())return;
    gl.viewport(0,0,cv.width,cv.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.bindVertexArray(vao);
    const yaw=.196,pitch=.090; // góc nhìn cố định, không theo chuột
    // Đoạn t đang nhìn thấy; bước lấy mẫu cố định theo trang để sợi không rung khi cuộn
    const pad=unit*.4,top=(scrollY-pad-core[1])/unit/DROP,span=1.2+(H+2*pad)/unit/DROP,step=span/SEG;
    const a=top<0?-1.2:Math.floor(top/step)*step;
    const lit=1,run=(time*PACE)%GAP,flare=t=>{const d=(((run-.08-t)%GAP)+GAP)%GAP;return lit*Math.exp(-d*2.6)*ss(0,.12,d)};
    const px=(q)=>[q[0]*dpr,(H-(q[1]-scrollY))*dpr];
    for(const g of [glow,strands,dots]){
      const u=(n,v)=>gl.uniform1f(g.u(n),v);
      gl.useProgram(g.p);gl.uniform2f(g.u('uRes'),cv.width,cv.height);gl.uniform2f(g.u('uCore'),...px(core));gl.uniform2f(g.u('uTail'),...px(tail));
      u('uTime',time);u('uUnit',unit*dpr);u('uReach',reach);u('uSpin',1.44);gl.uniform2f(g.u('uLook'),yaw,pitch);u('uEnd',tEnd);u('uA',a);u('uSpan',span);
      u('uRun',run);u('uBeam',lit);u('uGain',1.6);u('uTop',innerWidth<1024?.22:1);u('uRest',innerWidth<1024?.24:.40);u('uVeil',0);u('uDpr',dpr);
      if(g!==glow){gl.uniform1fv(g.u('uWave[0]'),waveX);gl.uniform1fv(g.u('uKnot[0]'),knotT)}
      else{const see=fires.map((q,k)=>[...q,knotT[k]/tEnd]).filter(q=>q[1]>scrollY-unit*.6&&q[1]<scrollY+H+unit*.6);gl.uniform1i(g.u('uFires'),see.length);if(see.length){gl.uniform2fv(g.u('uFire[0]'),see.flatMap(px));gl.uniform1fv(g.u('uFireAt[0]'),see.map(q=>q[2]));gl.uniform1fv(g.u('uFlare[0]'),see.map(q=>flare(q[2]*tEnd)))}
        u('uTailFlare',flare(tEnd));
        // Các đầu luồng đang ở gần màn hình
        const heads=[];for(let t=run-.1+Math.ceil((a-run)/GAP)*GAP;heads.length<12;t+=GAP){const on=t>0&&t<tEnd?lit*ss(.1,.6,t)*ss(0,.25,tEnd-t):0;heads.push(...(on?[...px([axisX(t),core[1]+t*DROP*unit]),t/tEnd,on]:[0,0,0,0]))}
        gl.uniform4fv(g.u('uHead[0]'),heads)}
      if(g===glow)gl.drawArrays(gl.TRIANGLES,0,3);
      else if(g===strands){
        u('uVeil',1);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,(SEG+1)*2,quality.veil);
        u('uVeil',0);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,(SEG+1)*2,count);
      }
      else gl.drawArraysInstanced(gl.POINTS,0,1,Math.round(count*.34));
    }
  }
  function frame(now){
    raf=0;if(!canDraw())return;
    const elapsed=last?now-last:1000/quality.fps;
    if(last&&elapsed+1<1000/quality.fps){run();return}
    // Sustained missed frames lower the budget once per session; no oscillation.
    const slow=quality.tier==='cinematic'?elapsed>28:elapsed>65;
    slowFrames=slow?slowFrames+1:Math.max(0,slowFrames-1);
    if(slowFrames>=12){
      if(quality.tier==='cinematic')adaptiveBalanced=true;else adaptiveStatic=true;
      slowFrames=0;syncQuality();return;
    }
    time+=Math.min(elapsed,100)/1000;last=now;draw();run();
  }
  function run(){if(canDraw()){if(!raf)raf=requestAnimationFrame(frame)}else stop()}
  function syncQuality(){
    const next=getQuality(),changed=quality.tier!==next.tier;quality=next;
    if(quality.tier==='static'||lost||broken){cv.hidden=true;stop();return}
    cv.hidden=false;
    if(changed){stop();size()}
    run();
  }
  init();cv.hidden=false;size();
  if('ResizeObserver' in window)new ResizeObserver(scheduleMeasure).observe(document.body);
  addEventListener('resize',scheduleMeasure,{passive:true});document.fonts?.ready.then(scheduleMeasure);
  document.querySelector('.hero .w')?.addEventListener('animationend',scheduleMeasure,{once:true});
  YHM?.subscribe(syncQuality);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else {syncQuality();scheduleMeasure()}});
  cv.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;cv.hidden=true;stop()});
  cv.addEventListener('webglcontextrestored',()=>{
    lost=false;
    try{init();syncQuality();if(canDraw())size()}catch(err){broken=true;cv.hidden=true;stop();console.warn('Your Hearths: WebGL restore fallback',err)}
  });
  run();
  }
  // Defer shader compilation so it cannot block the opening flip.
  introReady.then(()=>{
    const begin=()=>{
      if(booted||bootPending||budget().tier==='static'||document.hidden)return;
      bootPending=true;
      if(typeof requestIdleCallback==='function')requestIdleCallback(boot,{timeout:700});else setTimeout(boot,60);
    };
    begin();YHM?.subscribe(begin);document.addEventListener('visibilitychange',()=>{if(!document.hidden)begin()});
  });
})();

/* Đầu trang: điện thoại 3D trình chiếu 11 bước, từ lúc khách nhắn giờ cao điểm tới lúc xong việc. Con trỏ chuột 3D tự đi tới từng mục rồi bấm;
   bấm tới đâu thì mục đó mới hiện ra. Mục nào có data-say thì dòng giới thiệu bay ra từ đúng chỗ đó,
   xếp dần cạnh điện thoại, hết bước thì xoay đi và bị xoá. */
(()=>{
  const MOVE=720,HOLD=2100,OUT=1000; // ms: chuột đi tới một mục, chờ đọc ở cuối bước, dòng giới thiệu xoay đi
  const pv=$('#pv'),phone=$('#pv-phone'),fly=$('#pv-fly'),mouse=$('#pv-mouse'),play=$('#pv-play'),aiBtn=phone.querySelector('.pv-ai'),stage=$('#ai-stage');
  const noMotion=()=>budget().tier==='static'||!('IntersectionObserver' in window)||!YHM?.canAnimate;
  let still=noMotion();
  const compact=()=>stage.dataset.noteLayout==='stacked';
  function layoutNotes(){stage.dataset.noteLayout=YHM?.noteLayout(stage.clientWidth,pv.offsetWidth)||((stage.clientWidth-pv.offsetWidth)/2>=164?'side':'stacked')}
  layoutNotes();
  const screens=[...phone.querySelectorAll('.pv-s')],tabs=[...phone.querySelectorAll('.pv-tabs i')];
  const LOCK=0,FORM=3,END=screens.length-1; // mỗi màn tự khai trong HTML: data-view, data-tab, data-ai (bấm Tích hợp trước), data-auto (AI tự điền, không cần chuột)
  let now=0,timer=0,queue=[],left=0,t0=0,seen=false,paused=false,live=[],side={},initialized=false,ready=false;
  // Vị trí trong điện thoại theo bố cục, không lệ thuộc màn hình đang trượt
  const spot=(e,fx=.5,fy=.5)=>{let x=e.offsetWidth*fx,y=e.offsetHeight*fy;for(let n=e;n&&n!==phone;n=n.offsetParent){x+=n.offsetLeft;y+=n.offsetTop}return[x+phone.clientLeft,y+phone.clientTop]};
  const keep=a=>{live.push(a);return a};

  /* --- con trỏ --- */
  const arrow='M4 3 4 37 13 29 19 43 26 40 20 26 32 26Z';
  mouse.innerHTML='<div class="pv-shade"></div><div class="pv-cur">'+Array.from({length:8},(_,k)=>`<svg viewBox="0 0 44 48" style="transform:translateZ(${k-7}px)"><path d="${arrow}" fill="${k<7?'#b86a08':'url(#pv-g)'}" stroke="${k<7?'#8f4f04':'#0F2A6B'}" stroke-width="2.4" stroke-linejoin="round"/>${k<7?'':'<defs><linearGradient id="pv-g" x1="0" y1="0" x2=".6" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#FFD35C"/></linearGradient></defs>'}</svg>`).join('')+'</div>';
  const cur=mouse.querySelector('.pv-cur'),shade=mouse.querySelector('.pv-shade');
  const pose=(x,y,z,rx,ry,rz,s=1)=>`translate3d(${x}px,${y}px,${z}px) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg) scale(${s})`;
  const dim=(x,y,up,o)=>({transform:`translate(${x+2+up*.35}px,${y+4+up*.45}px) scale(${1+up/90})`,opacity:o});
  const REST=[16,22,-22,-4];let at=[225,470];
  const rest=()=>pose(...at,...REST);
  function move(e){
    const w=e.offsetWidth,to=spot(e,w<90?.62:.8,w<90?.7:.66),[x,y]=at,dx=to[0]-x,dy=to[1]-y,far=Math.min(1,Math.hypot(dx,dy)/220),up=45+75*far;
    at=to;lean();cur.classList.add('on');
    const mx=x+dx*.5-Math.abs(dy)*.18-up*.1,my=y+dy*.5+dx*.10; // đi theo đường cong lõm vào trong máy
    keep(cur.animate([
      {transform:pose(x,y,...REST),easing:'cubic-bezier(.5,0,.7,.6)'},
      {offset:.48,transform:pose(mx,my,up,22-Math.sign(dy)*24*far,-22+Math.sign(dx)*34*far,-4+dx*.07,1.06),easing:'cubic-bezier(.25,.5,.3,1)'},
      {transform:rest()}],{duration:MOVE}));
    keep(shade.animate([dim(x,y,16,.9),{offset:.48,...dim(mx,my,up,.4)},dim(...to,16,.9)],{duration:MOVE}));
    cur.style.transform=rest();Object.assign(shade.style,dim(...to,16,.9));
  }
  function press(e){
    const [x,y]=at;
    keep(cur.animate([{transform:rest()},{offset:.35,transform:pose(x,y,0,34,-12,-8,.88)},{transform:rest()}],{duration:360,easing:'ease-out'}));
    vel[0]+=(y/phone.offsetHeight-.5)*-60;vel[1]+=(x/phone.offsetWidth-.5)*60; // máy lún về phía vừa bấm
    const ring=document.createElement('div');ring.className='pv-ring';mouse.prepend(ring);
    const put=(s,z)=>`translate3d(${x}px,${y}px,${z}px) scale(${s})`;
    keep(ring.animate([{transform:put(.2,0),opacity:1},{transform:put(1.5,26),opacity:0}],{duration:620,easing:'ease-out',fill:'both'})).onfinish=()=>ring.remove();
    e.classList.add('go');
  }

  /* --- mã QR vẽ cho giống, chỉ để minh hoạ --- */
  (()=>{
    let n=11,d='';const R=()=>(n=(n*16807)%2147483647)/2147483647,eye=(x,y)=>`M${x} ${y}h7v7h-7zM${x+1} ${y+1}v5h5v-5zM${x+2} ${y+2}h3v3h-3z`;
    for(let y=0;y<27;y++)for(let x=0;x<27;x++){if((x<8||x>18)&&y<8||x<8&&y>18||Math.abs(x-13)<4&&Math.abs(y-13)<4)continue;if(R()<.48)d+=`M${x} ${y}h1v1h-1z`}
    phone.querySelectorAll('.pv-qr').forEach(q=>{q.innerHTML=`<svg viewBox="0 0 27 27"><path fill="#0F2A6B" fill-rule="evenodd" d="${eye(0,0)+eye(20,0)+eye(0,20)+d}"/><image href="img/chatos-icon.png" x="10" y="10" width="7" height="7"/></svg>`});
  })();

  /* --- thân máy: nghiêng nhẹ về phía con trỏ, lún khi bấm, lắc nhẹ khi sang bước, rồi về thẳng --- */
  const rig=$('#pv-rig'),glass=phone.querySelector('.pv-glass'),body=$('#pv-body');
  body.innerHTML=Array.from({length:11},(_,k)=>`<i style="transform:translateZ(${(k-10)*2.4-1}px)"></i>`).join('')+[[-9,118,26],[-9,168,46],[-9,224,46]].map(([l,t,h])=>`<u style="left:${l}px;top:${t}px;height:${h}px;transform:translateZ(-13px)"></u>`).join('')+'<u style="right:-9px;top:178px;height:72px;transform:translateZ(-13px)"></u>';
  const tilt=[0,0],vel=[0,0],aim=[0,0],eye=[0,0];let rise=1,raf=0,last=0;
  function sway(t){
    raf=0;const was=last,dt=last?Math.min(t-last,40)/1000:0;last=t;rise=Math.min(1,rise+(dt?Math.min(t-was,250)/1800:0));
    for(const i of [0,1]){vel[i]+=((aim[i]+eye[i]-tilt[i])*38-vel[i]*7.5)*dt;tilt[i]+=vel[i]*dt}
    const q=(1-rise)**3,rx=tilt[0]+q*24,ry=tilt[1]-q*74;
    rig.style.transform=`translate3d(0,${(q*90).toFixed(2)}px,${(-q*320).toFixed(2)}px) rotateX(${rx.toFixed(3)}deg) rotateY(${ry.toFixed(3)}deg)`;
    rig.style.opacity=Math.min(1,rise*3);
    glass.style.transform=`translateX(${(ry*2.1-rx*.8).toFixed(2)}%)`;
    const unsettled=tilt.some((v,i)=>Math.abs(aim[i]+eye[i]-v)>.02||Math.abs(vel[i])>.02);
    if(ready&&seen&&!paused&&!still&&!document.hidden&&unsettled)raf=requestAnimationFrame(sway);else last=0;
  }
  const lean=()=>{const k=compact()?.7:1;aim[0]=-(at[1]/phone.offsetHeight-.5)*11*k;aim[1]=(at[0]/phone.offsetWidth-.5)*17*k};
  rig.style.opacity=1;
  addEventListener('pointermove',e=>{if(!still&&budget().tier==='cinematic'&&seen&&e.pointerType==='mouse'){eye[0]=-(e.clientY/innerHeight-.5)*5;eye[1]=(e.clientX/innerWidth-.5)*8;if(ready&&!paused&&!document.hidden&&!raf)raf=requestAnimationFrame(sway)}},{passive:true});

  /* --- dòng giới thiệu: i là thứ tự trong bước, ms là thời gian còn lại tới lúc phải biến mất --- */
  function note(src,i,ms){
    const W=pv.offsetWidth,H=pv.offsetHeight,small=compact(),room=(stage.clientWidth-W)/2,w=small?Math.min(272,W,stage.clientWidth-12):Math.min(224,room-32);
    if(i>=(small?2:3))return;
    const [title,text]=src.dataset.say.split('|'),n=document.createElement('div'),B=document.createElement('b'),T=document.createElement('span');
    n.className='pv-note';B.textContent=title;T.textContent=text;n.append(B,T);n.style.width=w+'px';fly.append(n);
    const h=n.offsetHeight,[sx,sy]=spot(src),right=(i+now)%2===0,s=right?1:-1,k=right?'r':'l';
    let x,y;
    if(small){x=(W-w)/2;y=i?H+58:-h-14}
    else{x=right?W+16:-w-16;y=Math.max((side[k]??-1e3)+18,Math.min(H-h-10,Math.max(10,sy-h/2)));side[k]=y+h}
    n.style.left=x+'px';n.style.top=y+'px';
    const dx=sx-x-w/2,dy=sy-y-h/2,ry=small?0:-s*16,rx=small?(i?-14:14):0,up=small?(i?1:-1):0;
    const to=(X,Y,Z,RX,RY,S)=>`translate3d(${X}px,${Y}px,${Z}px) rotateX(${RX}deg) rotateY(${RY}deg) scale(${S})`;
    if(still){n.style.transform=to(0,0,0,0,ry/2,1);return}
    const all=Math.max(1600,ms+OUT*.5),enter=Math.min(.55,880/all),leave=Math.max(enter+.06,1-Math.min(.26,OUT/all));
    keep(n.animate([
      {offset:0,opacity:0,transform:to(dx,dy,0,0,0,.48)},
      {offset:enter,opacity:1,transform:to(0,0,24,rx,ry,1)},
      {offset:leave,opacity:1,transform:to(0,0,24,rx,ry,1)},
      {offset:1,opacity:0,transform:to(small?0:s*20,up*16-8,-40,0,0,.97)}
    ],{duration:all,easing:'cubic-bezier(.22,1,.36,1)',fill:'both'})).onfinish=()=>n.remove();
  }

  /* --- xe giao hàng: toạ độ theo bản đồ 350 × 300 --- */
  const land=phone.querySelector('.pv-land'),bike=phone.querySelector('.pv-bike'),track=[...phone.querySelectorAll('.pv-track i')],pins=phone.querySelectorAll('.pin');
  const ROAD=[[[255,262],[255,200],[95,200],[95,140]],[[95,140],[95,130],[175,130],[175,60],[204,60]]],RIDE=[2300,2500];
  const stand=([x,y],s)=>`translate(${x/350*land.offsetWidth}px,${y/300*land.offsetHeight}px) translate(-50%,-100%) rotateX(-50deg) scaleX(${s})`;
  function ride(k){
    const p=ROAD[k],len=p.slice(1).map((q,i)=>Math.hypot(q[0]-p[i][0],q[1]-p[i][1])),sum=len.reduce((a,b)=>a+b),line=phone.querySelector('.r'+(k+1));
    const f=[];let d=0,face=k?1:-1;
    len.forEach((l,i)=>{const dx=p[i+1][0]-p[i][0];if(dx)face=Math.sign(dx);f.push({offset:d/sum,transform:stand(p[i],face)});d+=l;f.push({offset:Math.min(1,d/sum),transform:stand(p[i+1],face)})});
    bike.classList.add('ride');bike.style.transform=stand(p[p.length-1],face);line.style.strokeDashoffset=0;
    keep(bike.animate(f,{duration:RIDE[k]}));keep(line.animate([{strokeDashoffset:1},{strokeDashoffset:0}],{duration:RIDE[k]}));
  }
  const arrive=k=>{bike.classList.remove('ride');track[k?2:0].classList.add('go');pins[k].classList.add('go')};
  function parkBike(){bike.className='pv-bike';bike.style.transform=stand(ROAD[0][0],-1);phone.querySelectorAll('.r1,.r2').forEach(e=>e.style.strokeDashoffset='')}

  /* --- kịch bản một bước: hàng đợi [chờ bao lâu, làm gì] --- */
  function show(n){
    const s=screens[n],o=s.dataset,first=n===LOCK;
    initialized=true;now=n;phone.dataset.view=o.view;if(n&&!still)vel[1]-=55;side={};live=live.filter(a=>a.playState!=='finished');aim[0]=aim[1]=0;
    if(o.who)[$('#pv-who').textContent,$('#pv-ch').textContent]=o.who.split('|');
    [aiBtn,...s.querySelectorAll('.go')].forEach(e=>e.classList.remove('go','busy'));
    screens.forEach((e,k)=>{e.classList.toggle('on',k===n);e.classList.toggle('past',k<n)});
    tabs.forEach((t,k)=>t.classList.toggle('on',k===+(o.tab??-1)));
    if(s.contains(bike))parkBike();
    const stops=[...s.querySelectorAll('.fill,.mk,.pick,[data-say],[data-tap]')];
    if(still){
      queue=[];left=0;rig.style.opacity=1;rig.style.transform='none';glass.style.transform='none';
      stops.forEach(e=>e.classList.add('go'));[...s.querySelectorAll('[data-say]')].forEach((e,i)=>note(e,i,0));
      if(s.contains(bike)){bike.classList.add('full');bike.style.transform=stand([204,60],1);track.forEach(e=>e.classList.add('go'))}
      return;
    }
    if('ai' in o)stops.unshift(aiBtn);
    const add=(ms,f)=>queue.push([ms,f]),auto='auto' in o,next=(n+1)%screens.length;
    queue=[];let wait=first?2600:+(o.first||600),said=0; // data-first: chừa thời gian xem trước khi bắt đầu
    for(const e of stops){
      const k=e.dataset.say?said++:-1,tell=()=>{if(k>=0)note(e,k,queue.reduce((a,q)=>a+q[0],0))};
      if(auto&&e!==aiBtn&&!e.matches('.pv-btn:not(.fill)')){
        add(wait,()=>{aiBtn.classList.add('busy');e.classList.add('go');tell()});wait=k>=0?620:400;
      }else{
        add(wait,()=>{aiBtn.classList.remove('busy');move(e)});add(MOVE,()=>{press(e);tell()});wait=k>=0?620:e===aiBtn?700:260;
      }
      if(e.dataset.act==='ship'){
        add(550,()=>ride(0));add(RIDE[0],()=>arrive(0));add(750,()=>{bike.classList.add('full');track[1].classList.add('go')});
        add(650,()=>ride(1));add(RIDE[1],()=>arrive(1));
      }
    }
    add(first?350:auto?900:HOLD-700,()=>{aiBtn.classList.remove('busy');aim[0]=aim[1]=0});
    add(first?1:n===END?2400:700,()=>{if(n===END)cur.classList.remove('on'),shade.style.opacity=0;show(next)});
    left=queue[0][0];
  }
  function controlLabel(){
    const label=still?'Xem bước tiếp theo':paused?'Tiếp tục minh họa':'Tạm dừng minh họa';
    play.setAttribute('aria-label',label);play.querySelector('span').textContent=label;
    pv.classList.toggle('paused',paused||still);pv.classList.toggle('manual',still);
  }
  function run(){
    clearTimeout(timer);const go=ready&&seen&&!paused&&!still&&!document.hidden;
    pv.classList.toggle('is-playing',go);
    if(t0){left=Math.max(0,left-(performance.now()-t0));t0=0}
    live.forEach(a=>{if(a.playState!=='finished'&&a.playState!=='idle')go?a.play():a.pause()});
    if(!go&&raf){cancelAnimationFrame(raf);raf=0;last=0}
    if(go&&!raf)raf=requestAnimationFrame(sway);
    if(go&&queue.length){t0=performance.now();timer=setTimeout(()=>{t0=0;const f=queue.shift()[1];left=queue.length?queue[0][0]:0;f();run()},left)}
  }
  function resetStep(){
    clearTimeout(timer);t0=0;live.forEach(a=>a.cancel());live=[];fly.textContent='';
    mouse.querySelectorAll('.pv-ring').forEach(e=>e.remove());cur.classList.remove('on');shade.style.opacity=0;
    if(initialized||ready)show(initialized?now:(still?FORM:LOCK));run();
  }
  play.onclick=()=>{
    if(still){fly.textContent='';show((now+1)%screens.length);return}
    paused=!paused;controlLabel();run();
  };
  controlLabel();
  let width=innerWidth,resizeRaf=0;
  addEventListener('resize',()=>{
    if(width===innerWidth)return;width=innerWidth;
    if(!resizeRaf)resizeRaf=requestAnimationFrame(()=>{resizeRaf=0;layoutNotes();resetStep()})
  },{passive:true});
  YHM?.subscribe(()=>{
    const next=noMotion();if(next===still)return;
    still=next;rise=1;tilt.fill(0);vel.fill(0);aim.fill(0);eye.fill(0);controlLabel();resetStep();
  });
  document.addEventListener('visibilitychange',run);
  if('IntersectionObserver' in window)new IntersectionObserver(([e])=>{
    seen=e.isIntersecting&&e.intersectionRatio>=.2;
    if(ready&&seen&&!initialized)show(still?FORM:LOCK);
    run();
  },{threshold:.2}).observe(phone);
  introReady.then(()=>{
    ready=true;layoutNotes();
    if(still||seen){if(!initialized)show(still?FORM:LOCK)}
    run();
  });
})();

/* Scroll reveal + progress bar (v4).
   Observer one-shot: nội dung đã hiện sẽ không bị ẩn lại khi cuộn ngược lên.
   Feature cards dùng delay tăng dần 100ms; chỉ animate transform/opacity. */
(()=>{
  const preference=window.matchMedia('(prefers-reduced-motion: reduce)');
  const reduce=preference.matches;
  const progress=document.querySelector('#scroll-progress span');
  const revealItems=[...document.querySelectorAll('[data-reveal]')];

  if(!reduce && 'IntersectionObserver' in window){
    document.documentElement.classList.add('motion-ready');
    const groups=new Map();
    revealItems.forEach(el=>{
      if(el.dataset.reveal==='card'){
        const parent=el.parentElement;
        const index=groups.get(parent)||0;
        el.style.setProperty('--reveal-delay',`${index*100}ms`);
        groups.set(parent,index+1);
      }
    });
    const canonify=(el)=>{
      if(el.dataset.canonized)return;
      el.dataset.canonized='true';
      let index=0;
      const text=el.textContent||'';
      el.innerHTML=[...text].map(char=>{
        if(char===' ')return ' ';
        const span=document.createElement('span');
        span.className='canon-char';
        span.style.setProperty('--canon-i',String(index++));
        span.textContent=char;
        return span.outerHTML;
      }).join('');
    };
    const reveal=(el)=>{
      el.classList.add('is-revealed');
      if(el.dataset.reveal==='card'){
        const done=e=>{
          if(e.target!==el||!['transform','opacity'].includes(e.propertyName))return;
          el.classList.add('reveal-settled');el.removeEventListener('transitionend',done);
        };
        el.addEventListener('transitionend',done);
      }
    };
    const observer=new IntersectionObserver(entries=>{
      entries.forEach(entry=>{
        if(entry.isIntersecting&&(entry.intersectionRatio>=.18||(entry.boundingClientRect?.height>window.innerHeight*4&&entry.intersectionRatio>=.06))){
          if(entry.target.matches('.tools-intro'))entry.target.querySelectorAll('[data-canon]').forEach(canonify);
          reveal(entry.target);
          observer.unobserve(entry.target);
        }
      });
    },{threshold:[.06,.18],rootMargin:'0px 0px -3% 0px'});
    revealItems.forEach(el=>{if(el.dataset.reveal==='hero')el.classList.add('is-revealed');else observer.observe(el)});
    document.addEventListener('focusin',e=>{const el=e.target.closest?.('[data-reveal]');if(el){reveal(el);observer.unobserve(el)}});
    const revealAll=()=>revealItems.forEach(el=>{el.classList.add('is-revealed');if(el.dataset.reveal==='card')el.classList.add('reveal-settled');observer.unobserve(el)});
    preference.addEventListener?.('change',()=>{if(preference.matches)revealAll()});
    window.YHMotion?.subscribe(p=>{if(p.tier==='static')revealAll()});
  }else{
    revealItems.forEach(el=>el.classList.add('is-revealed'));
  }

  // Progress is updated once per animation frame to avoid repeated layout work.
  let scheduled=false;
  const updateProgress=()=>{
    scheduled=false;
    if(!progress)return;
    const root=document.documentElement;
    const max=root.scrollHeight-window.innerHeight;
    const ratio=max>0?Math.min(1,Math.max(0,window.scrollY/max)):0;
    progress.style.transform=`scaleX(${ratio})`;
  };
  const navbar=document.querySelector('nav');
  const measureNav=()=>{
    if(navbar&&typeof getComputedStyle==='function'){
      const sticky=getComputedStyle(navbar).position==='sticky';
      document.documentElement.style.setProperty('--yh-nav-height',(sticky?navbar.offsetHeight+10:0)+'px');
    }
  };
  measureNav();
  const requestProgress=()=>{
    if(!scheduled){scheduled=true;window.requestAnimationFrame(updateProgress);}
  };
  if(navbar&&'ResizeObserver' in window)new ResizeObserver(()=>{measureNav();requestProgress()}).observe(navbar);
  if('ResizeObserver' in window)new ResizeObserver(()=>requestProgress()).observe(document.body);
  window.addEventListener('scroll',requestProgress,{passive:true});
  window.addEventListener('resize',()=>{measureNav();requestProgress()},{passive:true});
  updateProgress();
})();

