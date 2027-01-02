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

/* Tia sáng nền (WebGL2).
   Mỗi "quạt tia" là một chùm tia xếp thứ tự giữa hai đường cong mép A và B: bó tách thành nhánh, nhánh tách thành tia mảnh.
   Đầu trang: các quạt tỏa ra từ đốm lửa. Giữa trang: mỗi khoảng trống giữa hai mục có hai dải đan nhẹ vào nhau;
   lề đủ rộng thì có thêm tia viền hai bên khối tính năng. Cuối trang: hai cánh tia chụm về nút.
   Tia đi qua khoảng trống và tự mờ đi khi tới gần chữ. Canvas cố định theo màn hình; mỗi khung hình chỉ vẽ các quạt đang nhìn thấy. */
(()=>{
  const cv=$('#page-flow'),cta=$('#hero-cta'),endBtn=$('#bat-dau .btn');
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
  const SEG=120,RAYS=72,GROUPS=6,TWIGS=18,QUIET=6,SHEETS=5; // đoạn trên mỗi tia, số tia nhiều nhất mỗi quạt, số bó, số nhánh, vùng chữ, dải nền mờ mỗi quạt
  const GEO=`
  uniform vec2 uRes,uA[4],uB[4];uniform vec4 uSplit;uniform float uTime,uDpr,uFold,uPhase;
  vec2 edgeA(float u){float g=1.-u;return uA[0]*g*g*g+uA[1]*3.*g*g*u+uA[2]*3.*g*u*u+uA[3]*u*u*u;}
  vec2 edgeB(float u){float g=1.-u;return uB[0]*g*g*g+uB[1]*3.*g*g*u+uB[2]*3.*g*u*u+uB[3]*u*u*u;}
  // Nếp lụa: dồn tia chỗ dày chỗ thưa, không làm tia cắt nhau
  float fold(float s,float u){return s+uFold*(.085*sin(s*5.2+u*4.6+uPhase+uTime*.13)+.030*sin(s*12.-u*7.+uPhase*2.3-uTime*.10));}`;
  const VS=`#version 300 es
  precision highp float;
  layout(location=0)in vec2 aV;layout(location=1)in vec4 aS; // aV: vị trí dọc tia 0-1, bên trái/phải; aS: làn 0-1, tâm bó, ngẫu nhiên, độ đậm
  ${GEO}
  uniform float uThin; // phần tia phụ được giữ lại, để dải phụ thưa hơn dải chính
  out float vU,vX,vLane,vSeed,vBold,vSpread,vSplit;
  float part(float a,float b,float u){u=clamp((u-a)/(b-a),0.,1.);return u*u*(3.-2.*u);} // a>b: tách ngược, tức là tia gộp dần lại
  // Tách hai lần: bó chia thành nhánh, rồi nhánh chia thành tia mảnh. Mỗi chỗ tách sớm muộn khác nhau
  vec2 ray(float u,out vec2 k){
    float twig=(floor(aS.x*float(${TWIGS}))+.5)/float(${TWIGS}),j=fract(twig*41.3),way=sign(uSplit.y-uSplit.x);
    k=vec2(part(uSplit.x+way*fract(aS.y*23.7)*.10,uSplit.y+way*j*.10,u),part(uSplit.z+way*j*.14,uSplit.w+way*fract(aS.z*7.31)*.10,u));
    return mix(edgeA(u),edgeB(u),fold(mix(mix(mix(aS.y,aS.x,.05),mix(twig,aS.x,.08),k.x),aS.x,k.y),u));
  }
  void main(){
    float u=aV.x;vec2 k,k2,p=ray(u,k),q=ray(u+.004,k2),d=normalize(q-p+1e-5);
    float w=(3.2+2.2*aS.w)*uDpr;
    gl_Position=vec4((p+vec2(-d.y,d.x)*aV.y*w)/uRes*2.-1.,0.,1.);
    vU=u;vX=aV.y*w;vLane=aS.x;vSeed=aS.z;vBold=aS.w;vSplit=k.x*.35+k.y*.65;vSpread=length(edgeA(u)-edgeB(u))/uDpr;
    if(aS.w<.55&&fract(aS.z*61.7)>uThin)gl_Position=vec4(2.,2.,2.,1.);
  }`;
  const TINT=`
  // Màu theo làn. uTone 0: tím xanh, xanh dương, xanh ngọc; uTone 1: hồng tím, tím, xanh dương
  uniform float uTone;
  vec3 tint(float s){
    vec3 a=mix(mix(vec3(.34,.33,1.),vec3(.10,.44,1.),smoothstep(0.,.42,s)),vec3(.22,.83,1.),smoothstep(.42,1.,s));
    return mix(a,mix(mix(vec3(.86,.38,.98),vec3(.52,.36,1.),smoothstep(0.,.45,s)),vec3(.20,.52,1.),smoothstep(.45,1.,s)),uTone);
  }
  uniform vec4 uQuiet[${QUIET}];uniform float uDpr;
  float quiet(vec2 p){float q=1.;for(int i=0;i<${QUIET};i++){vec4 b=uQuiet[i];float d=length(max(abs(p-b.xy)-b.zw,0.))/uDpr;q=min(q,mix(.10,1.,smoothstep(4.,84.,d)));}return q;} // gần chữ thì mờ đi`;
  const FS=`#version 300 es
  precision highp float;
  in float vU,vX,vLane,vSeed,vBold,vSpread,vSplit;
  uniform float uTime,uGain,uFreq,uDir,uGrow,uHearth,uWide;uniform vec2 uFade;out vec4 o;
  ${TINT}
  void main(){
    float d=abs(vX)/uDpr,core=exp(-d*d/mix(.42,1.05,vBold)),halo=exp(-d*1.15)*.15;
    float gold=step(.70,fract(vSeed*29.7))*smoothstep(.26,.34,vBold)*step(uTone,.9); // vài tia vàng làm điểm nhấn, chỉ ở tia đủ đậm để không ngả nâu
    vec3 c=mix(tint(clamp(vLane+(fract(vSeed*3.7)-.5)*.16,0.,1.)),vec3(1.,.70,.24),gold);
    float h=uHearth*exp(-vSpread/(95.*uWide));                            // sát đốm lửa: ấm dần lên
    c=mix(c,mix(vec3(1.,.90,.72),vec3(1.,.72,.26),h),smoothstep(0.,.75,h));
    // Hạt sáng chạy dọc tia, hai đầu đều thuôn
    float f=fract(uTime*(.085+.05*fract(vSeed*13.1))+vSeed*17.-uDir*vU*uFreq),live=step(.50,fract(vSeed*43.7));
    float pulse=live*exp(-f*5.5)*smoothstep(0.,.11,f);
    float k=mix(.27,.80,vBold)*(1.+.35*gold)*mix(.26,1.,vSplit)*(1.+.9*vSplit*(1.-vSplit))*mix(.10,1.,smoothstep(0.,150.*uWide,vSpread));
    k*=.72+.28*sin(vU*5.+vSeed*6.28+uTime*.25);                  // nhịp sáng chậm
    k=(k+pulse*1.15*mix(.25,1.,smoothstep(0.,90.*uWide,vSpread)))*(core+halo);
    k*=smoothstep(0.,uFade.x,vU)*smoothstep(0.,uFade.y,1.-vU)*smoothstep(0.,.18,uGrow*1.2-vU-.02*vSeed)*uGain*quiet(gl_FragCoord.xy);
    c=mix(c,vec3(1.,.97,.92),clamp(pulse*.9*core,0.,.8))*k;
    o=vec4(c,max(c.r,max(c.g,c.b)));
  }`;
  // Lớp lụa mờ giữa các tia, để chùm tia có chiều sâu
  const SVS=`#version 300 es
  precision highp float;
  layout(location=0)in vec2 aV;${GEO}
  out vec2 vP;out float vSpread;
  void main(){
    float s=(float(gl_InstanceID)+aV.y*.5+.5)/${SHEETS}.;vP=vec2(aV.x,s);vSpread=length(edgeA(aV.x)-edgeB(aV.x))/uDpr;
    gl_Position=vec4(mix(edgeA(aV.x),edgeB(aV.x),fold(s,aV.x))/uRes*2.-1.,0.,1.);
  }`;
  const SFS=`#version 300 es
  precision highp float;in vec2 vP;in float vSpread;uniform float uTime,uGain,uGrow,uPhase,uHearth,uWide;uniform vec2 uFade;out vec4 o;
  ${TINT}
  void main(){
    float s=vP.y,u=vP.x,sheen=.5+.5*sin(s*5.2+u*4.6+uPhase+uTime*.13+2.2);
    float k=pow(max(4.*s*(1.-s),0.),1.2)*mix(.02,.105,sheen*sheen)*smoothstep(0.,.3,uGrow*1.3-u);
    k*=smoothstep(0.,uFade.x,u)*smoothstep(0.,uFade.y,1.-u)*smoothstep(0.,120.*uWide,vSpread)*uGain*quiet(gl_FragCoord.xy);
    vec3 c=mix(tint(s),vec3(1.,.80,.48),uHearth*exp(-vSpread/(110.*uWide)))*k;
    c=max(c+(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.*step(.002,k),0.);
    o=vec4(c,max(c.r,max(c.g,c.b)));
  }`;
  const GVS=`#version 300 es
  precision highp float;out vec2 v;void main(){v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(v*2.-1.,0.,1.);}`;
  const GFS=`#version 300 es
  precision highp float;in vec2 v;uniform vec2 uRes,uCore,uTail;uniform float uTime,uDpr,uUnit;out vec4 o;
  void main(){
    vec2 p=v*uRes;float r=length(p-uCore)/uDpr,b=1.+.06*sin(uTime*1.7)+.03*sin(uTime*3.1);
    vec3 c=vec3(1.,.95,.82)*exp(-r*r/46.)*b+vec3(1.,.72,.26)*exp(-r/15.)*.62*b+vec3(.98,.55,.14)*exp(-r/62.)*.20*b; // đốm lửa
    c+=vec3(.10,.30,.78)*exp(-length((p-uCore-vec2(.55,.05)*uUnit)/uUnit*vec2(.8,1.))*2.8)*.26;
    c+=vec3(1.,.62,.20)*exp(-length((p-uTail)/uDpr*vec2(.55,1.3))/58.)*.30*b;                                       // quầng ấm sau nút cuối trang
    c=max(c-.004,0.);c+=step(.001,c.b+c.r)*(fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;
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
  let glow,sheet,rays,vao,rayBuf,rayCount=0;
  const strip=new Float32Array((SEG+1)*4);
  for(let i=0;i<=SEG;i++)strip.set([i/SEG,-1,i/SEG,1],i*4);
  function init(){
    glow=program(GVS,GFS);sheet=program(SVS,SFS);rays=program(VS,FS);rayCount=0;
    vao=gl.createVertexArray();gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,strip,gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    rayBuf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,rayBuf);gl.bufferData(gl.ARRAY_BUFFER,RAYS*16,gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.FLOAT,false,16,0);gl.vertexAttribDivisor(1,1);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
  }
  // Tia xếp đều theo làn, lệch nhẹ cho tự nhiên; giữa mỗi bó có một tia đậm, giữa mỗi nhánh một tia đậm vừa. Bộ số cố định để lần nào tải trang cũng như nhau
  function setRays(n){
    if(n===rayCount)return;rayCount=n;
    let s0=11;const rnd=()=>(s0=(s0*16807)%2147483647)/2147483647,per=n/GROUPS,sub=n/TWIGS,data=new Float32Array(n*4);
    for(let i=0;i<n;i++){
      const g=Math.floor(i/per),lead=i===Math.floor(g*per+per/2),mid=i%sub===Math.floor(sub/2);
      data.set([(i+.5+(rnd()-.5)*.55)/n,(g+.5)/GROUPS,rnd(),lead?1:mid?.60:.08+.40*rnd()*rnd()],i*4);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,rayBuf);gl.bufferSubData(gl.ARRAY_BUFFER,0,data);
  }
  let W=0,H=0,dpr=1,core=[0,0],tail=[0,0],unit=1,fans=[],quiet=[],time=6,last=0,raf=0;
  let quality=budget(),adaptiveBalanced=false,adaptiveStatic=false,slowFrames=0,measureRaf=0,lost=false,broken=false;
  const getQuality=()=>{
    const requested=budget();
    return requested.tier==='static'||adaptiveStatic?YHM?.budgets.static||{...requested,tier:'static',fps:0}:adaptiveBalanced&&requested.tier==='cinematic'?YHM?.budgets.balanced||requested:requested;
  };
  const canDraw=()=>!broken&&!lost&&!document.hidden&&quality.tier!=='static';
  function stop(){if(raf)cancelAnimationFrame(raf);raf=0;last=0}
  function scheduleMeasure(){if(!measureRaf&&canDraw())measureRaf=requestAnimationFrame(()=>{measureRaf=0;if(canDraw())size()})}
  // Đo lại bố cục: mọi tọa độ y ở đây tính theo trang, không theo màn hình
  function size(){
    const box=e=>{const r=e.getBoundingClientRect();return{l:r.left,r:r.right,t:r.top+scrollY,b:r.bottom+scrollY,h:r.height,w:r.width}};
    W=document.documentElement.clientWidth;H=innerHeight;if(!W||!H)return;dpr=Math.min(devicePixelRatio||1,quality.dpr,Math.sqrt(quality.pixels/(W*H)));
    const cw=Math.round(W*dpr),ch=Math.round(H*dpr);if(cv.width!==cw||cv.height!==ch){cv.width=cw;cv.height=ch}
    const ph=box($('#pv')),say=box($('.hero h1+p')),btn=box(cta),end=box(endBtn),foot=box($('#bat-dau')),top2=box($('#chatos'));
    const one=ph.t>=btn.b,phone=one&&innerWidth<=600,out=Math.max(60,W*.06);
    const old=new Map(fans.map(f=>[f.id,f.born]));fans=[];
    const fan=(id,a,b,o)=>{
      const ys=[...a,...b].map(p=>p[1]);let len=0;for(let i=1;i<4;i++)len+=Math.hypot(a[i][0]-a[i-1][0],a[i][1]-a[i-1][1]);
      fans.push({id,a,b,y0:Math.min(...ys)-40,y1:Math.max(...ys)+40,freq:len/1100,born:old.get(id),gain:1,dir:1,split:[.04,.34,.30,.78],fade:[.001,.001],hearth:0,wide:1,tone:0,thin:1,phase:0,fold:1,...o});
    };
    if(!one){
      // Đốm lửa nằm giữa chữ và điện thoại, không chạm chữ
      unit=Math.min(ph.h,760);core=[say.r+Math.max(46,(ph.l-say.r)*.34),ph.t+ph.h*.74];
      const [x,y]=core,u=unit;
      fan('tren',[[x,y],[x-.01*u,y-.34*u],[x+.20*u,y-.86*u],[W+out,y-1.30*u]],[[x,y],[x-.01*u,y-.20*u],[x+.42*u,y-.50*u],[W+out,y-.52*u]],{hearth:1,dir:-1,phase:.6,gain:1.12});
      fan('duoi',[[x,y],[x+.01*u,y+.14*u],[x+.36*u,y+.32*u],[W+out,y+.22*u]],[[x,y],[x-.01*u,y+.24*u],[x+.22*u,y+.62*u],[W+out,y+.66*u]],{hearth:1,phase:2.4,gain:1.12});
      fan('trai',[[x,y],[x-.01*u,y+.12*u],[x-.36*u,y+.31*u],[-out,y+.22*u]],[[x,y],[x+.01*u,y+.22*u],[x-.20*u,y+.58*u],[-out,y+.58*u]],{hearth:1,phase:4.1,tone:.55,gain:.95});
    }else{
      // Một cột. Điện thoại di động: đốm lửa nằm trong khoảng trống giữa nút và điện thoại. Máy tính bảng: nằm bên trái điện thoại
      unit=phone?420:620;core=phone?[Math.max(26,ph.l-8),(btn.b+ph.t)/2+6]:[Math.max(40,ph.l-Math.min(120,ph.l*.36)),ph.t+ph.h*.36];
      const [x,y]=core,g=(ph.t-btn.b)/2,b=ph.b,z=top2.t;
      if(phone)fan('tren',[[x,y],[x+4,y-g*.55],[x+W*.34,y-g*.8],[W+out,y-g*.95]],[[x,y],[x+4,y-g*.2],[x+W*.34,y+g*.5],[W+out,y+g*.75]],{hearth:1,wide:.28,dir:-1,phase:.6});
      else fan('tren',[[x,y],[x-4,y-ph.h*.22],[x+W*.16,ph.t-10],[W+out,btn.t-60]],[[x,y],[x-4,y-ph.h*.12],[x+W*.34,ph.t+ph.h*.16],[W+out,ph.t+ph.h*.26]],{hearth:1,wide:.7,dir:-1,phase:.6});
      fan('duoi',[[x,y],[x-2,y+(b-y)*.45],[x+W*.16,b-30],[W+out,b-60]],[[x,y],[x-W*.10,y+(b-y)*.42],[x-W*.10,z-10],[W+out,z+26]],{hearth:1,wide:.5,phase:2.4});
    }
    // Giữa trang: mỗi khoảng trống giữa khối phía trên và tiêu đề phía dưới có hai dải đan nhẹ vào nhau.
    // Dải chính tách dần theo chiều đi, dải phụ tách theo chiều ngược lại, nên hai đầu trang đều có tia xòe
    [['#road','#tinh-nang .showcase-heading'],['#mod','#tinh-thu .showcase-heading'],['#demo-shell','#bat-dau h2']].forEach(([up,down],i)=>{
      const a=box($(up)).b,h=box($(down)).t-a,m=a+h*.44,s=Math.max(h,one?110:150),X=f=>i%2?W+out-(W+2*out)*f:-out+(W+2*out)*f;
      const band=(id,a,b,o)=>fan(id+i,a.map((q,k)=>[X(k/3),m+s*q]),b.map((q,k)=>[X(k/3),m+s*q]),o);
      band('ngang',[-.30,.34,-1.15,-.34],[.16,.80,-.10,.62],{split:[.08,.44,.36,.82],thin:.72,phase:1.1+i*2.1,gain:.84});
      band('dan',[-.28,-1.02,.26,-.16],[.56,-.22,.86,.20],{split:[.92,.56,.64,.18],dir:-1,tone:1,thin:.12,phase:3.2+i*1.7,gain:.50});
    });
    // Hai bên khối tính năng: tia viền cong như dấu ngoặc, chỉ khi lề đủ rộng
    {const q=box($('#mod')),gap=q.l;
      if(gap>110)for(const s of [-1,1]){const E=s<0?-out:W+out,X=f=>E-s*(out+gap)*f;
        fan('vien'+s,[[E,q.t+q.h*.10],[X(.72),q.t+q.h*.26],[X(.72),q.t+q.h*.74],[E,q.t+q.h*.90]],[[E,q.t-q.h*.06],[X(1.45),q.t+q.h*.14],[X(1.45),q.t+q.h*.86],[E,q.t+q.h*1.06]],{split:[.02,.30,.20,.60],wide:.6,tone:1,thin:.25,dir:s,phase:s+2,gain:.46});
      }
    }
    // Cuối trang: hai cánh tia chụm về nút. Điện thoại không đủ chỗ hai bên nên bỏ
    tail=[(end.l+end.r)/2,(end.t+end.b)/2];
    if(!phone){const [x,y]=tail,t=foot.t,d=y-t,hw=(end.r-end.l)/2;
      for(const s of [-1,1]){const X=f=>s<0?x-(x+out)*(1-f):x+(W+out-x)*(1-f);
        fan('canh'+s,[[X(0),t+d*.02],[X(.26),t+d*.34],[X(.46),y-d*.02],[x+s*hw*.5,y]],[[X(0),t+d*.62],[X(.20),t+d*.92],[X(.46),y+d*.10],[x+s*hw*.5,y]],{split:[.94,.62,.70,.24],hearth:1,wide:one?.6:1,phase:s*1.3+1,gain:.85});
      }
    }
    quiet=[['.hero h1','.hero h1+p'],['#chatos .tools-intro'],['#tinh-nang .showcase-heading'],['#tinh-thu .showcase-heading'],['#bat-dau h2'],['#bat-dau p']].flat().map(q=>$(q)).filter(Boolean).map(e=>{const b=box(e);return[(b.l+b.r)/2,(b.t+b.b)/2,b.w/2,b.h/2]});
    setRays(quality.tier==='cinematic'?RAYS:36);
    draw();
  }
  function draw(){
    if(!canDraw()||gl.isContextLost())return;
    gl.viewport(0,0,cv.width,cv.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.bindVertexArray(vao);
    const px=(x,y)=>[x*dpr,(H-(y-scrollY))*dpr];
    gl.useProgram(glow.p);gl.uniform2f(glow.u('uRes'),cv.width,cv.height);gl.uniform2f(glow.u('uCore'),...px(...core));gl.uniform2f(glow.u('uTail'),...px(...tail));
    gl.uniform1f(glow.u('uTime'),time);gl.uniform1f(glow.u('uDpr'),dpr);gl.uniform1f(glow.u('uUnit'),unit*dpr);gl.drawArrays(gl.TRIANGLES,0,3);
    const seen=fans.filter(f=>f.y1>scrollY&&f.y0<scrollY+H);if(!seen.length)return;
    const rects=new Float32Array(QUIET*4).fill(-1e5);let n=0;
    for(const q of quiet)if(n<QUIET&&q[1]+q[3]>scrollY-100&&q[1]-q[3]<scrollY+H+100)rects.set([...px(q[0],q[1]),q[2]*dpr,q[3]*dpr],4*n++);
    for(const g of [sheet,rays]){
      const u=(name,v)=>gl.uniform1f(g.u(name),v);
      gl.useProgram(g.p);gl.uniform2f(g.u('uRes'),cv.width,cv.height);gl.uniform4fv(g.u('uQuiet[0]'),rects);u('uTime',time);u('uDpr',dpr);
      for(const f of seen){
        f.born??=time;const age=Math.min(1,(time-f.born)/1.7),grow=1-(1-age)**3; // lần đầu cuộn tới, tia trải ra từ gốc
        gl.uniform2fv(g.u('uA[0]'),f.a.flatMap(p=>px(...p)));gl.uniform2fv(g.u('uB[0]'),f.b.flatMap(p=>px(...p)));
        gl.uniform4f(g.u('uSplit'),...f.split);gl.uniform2f(g.u('uFade'),...f.fade);
        u('uFold',f.fold);u('uPhase',f.phase);u('uGain',f.gain);u('uGrow',grow);u('uHearth',f.hearth);u('uWide',f.wide);u('uTone',f.tone);
        if(g===sheet)gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,(SEG+1)*2,SHEETS);
        else{u('uFreq',f.freq);u('uThin',f.thin);u('uDir',f.dir);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,(SEG+1)*2,rayCount)}
      }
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

