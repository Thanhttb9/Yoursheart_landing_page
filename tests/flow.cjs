// WebGL controller regression: simulated GPU, no actual shader compilation/render.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../frontend/js/main.js'),'utf8').split('/* Đầu trang: điện thoại')[0];
async function harness(initial='cinematic',hasGL=true,compile=true){
  const profiles={
    cinematic:{tier:'cinematic',fps:60,strands:640,dpr:1.75,pixels:2400000,veil:22},
    balanced:{tier:'balanced',fps:30,strands:260,dpr:1.2,pixels:1050000,veil:10},
    static:{tier:'static',fps:0,strands:0,dpr:1,pixels:0,veil:0}
  };
  let profile=profiles[initial],contextCalls=0,id=0,time=0;
  const callbacks=new Map(),subs=[],events={},globalEvents={},draws=[],warnings=[];
  const element=(r)=>({offsetHeight:r?.height||600,getBoundingClientRect:()=>r,addEventListener(k,f){events[k]=f}});
  const canvas={hidden:true,width:0,height:0,addEventListener(k,f){events[k]=f},getContext(){contextCalls++;return hasGL?gl:null}};
  const gl=new Proxy({
    getShaderParameter:()=>compile,getProgramParameter:()=>true,getShaderInfoLog:()=>'simulated compile failure',isContextLost:()=>false,
    drawArraysInstanced:(mode,start,verts,count)=>draws.push(count),
    getUniformLocation:(p,n)=>n,
    createShader:()=>({}),createProgram:()=>({}),createBuffer:()=>({}),createVertexArray:()=>({})
  },{get(o,k){return k in o?o[k]:(k===String(k).toUpperCase()?k:()=>{})}});
  const bounds=(left,top,width,height)=>({left,top,width,height,right:left+width,bottom:top+height});
  const dict={
    '#page-flow':canvas,'.hero':element(bounds(0,80,1440,760)),
    '#ai-stage':element(bounds(650,120,670,620)),'#hero-cta':element(bounds(100,380,220,48)),
    '#bat-dau .btn':element(bounds(600,2900,240,48)),'#chatos':element(bounds(0,840,1440,540)),
    '#chatos h2':element(bounds(400,940,640,60)),'#bat-dau':element(bounds(0,2700,1440,350)),'.hero .w':element(bounds(0,80,1440,760))
  };
  const doc={hidden:false,body:{},documentElement:{clientWidth:1440},querySelector:s=>dict[s],addEventListener(k,f){(globalEvents[k]??=[]).push(f)}};
  const YHMotion={ready:Promise.resolve(),profile:()=>profile,budgets:profiles,subscribe:f=>subs.push(f)};
  const window={YHMotion};
  const globals={document:doc,window,matchMedia:()=>({matches:false}),innerWidth:1440,innerHeight:900,scrollY:0,devicePixelRatio:3,
    console:{warn:(...x)=>warnings.push(x)},requestAnimationFrame:f=>{callbacks.set(++id,f);return id},cancelAnimationFrame:i=>callbacks.delete(i),
    requestIdleCallback:f=>f(),setTimeout:f=>f(),addEventListener:(k,f)=>(globalEvents[k]??=[]).push(f)};
  vm.runInNewContext(src,globals);
  await new Promise(setImmediate);
  const visibility=hidden=>{doc.hidden=hidden;(globalEvents.visibilitychange||[]).forEach(f=>f())};
  const setProfile=tier=>{profile=profiles[tier];subs.forEach(f=>f(profile))};
  const tick=ms=>{time+=ms;const queue=[...callbacks.values()];callbacks.clear();queue.forEach(f=>f(time))};
  return {canvas,callbacks,draws,warnings,events,tick,visibility,setProfile,calls:()=>contextCalls};
}
(async()=>{
  const a=await harness();
  assert.equal(a.calls(),1);assert.equal(a.canvas.hidden,false);assert(a.draws.includes(640));
  assert(a.canvas.width*a.canvas.height<=2403000);assert(a.callbacks.size>0);
  a.visibility(true);assert.equal(a.callbacks.size,0);a.visibility(false);assert(a.callbacks.size>0);
  for(let i=0;i<16;i++)a.tick(37);assert(a.draws.includes(260));assert(a.canvas.width*a.canvas.height<=1053000);
  a.events.webglcontextlost({preventDefault(){}});assert(a.canvas.hidden);assert.equal(a.callbacks.size,0);
  a.events.webglcontextrestored();assert(!a.canvas.hidden);assert(a.callbacks.size>0);
  a.setProfile('static');assert(a.canvas.hidden);assert.equal(a.callbacks.size,0);
  const b=await harness('static');assert.equal(b.calls(),0);assert(b.canvas.hidden);
  b.setProfile('balanced');assert.equal(b.calls(),1);assert(b.draws.includes(260));
  for(let i=0;i<16;i++)b.tick(80);assert(b.canvas.hidden);assert.equal(b.callbacks.size,0);
  const c=await harness('cinematic',false);assert.equal(c.calls(),1);assert(c.canvas.hidden);assert.equal(c.callbacks.size,0);
  const d=await harness('cinematic',true,false);assert(d.canvas.hidden);assert(d.warnings.length>0);
  console.log('PASS WebGL controller: deferred init, budgets, adaptive downgrade, visibility suspension, context loss/restore, static/no-GL/compile-error fallback (mock)');
})().catch(e=>{console.error(e);process.exitCode=1});
