// Lightweight regression test of actual scenario/tab/reveal scripts with DOM stubs.
// Run: node tests/check.cjs — no dependency installation.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'../frontend');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const html=read('index.html');
const make=(props={})=>({
  events:{}, attributes:{}, classes:new Set(),
  setAttribute(k,v){this.attributes[k]=String(v)},
  get classList(){return {add:k=>this.classes.add(k),toggle:(k,on)=>on?this.classes.add(k):this.classes.delete(k),remove:(...keys)=>keys.forEach(k=>this.classes.delete(k))}},
  addEventListener(k,fn){this.events[k]=fn},
  focus(){this.focused=true}, querySelectorAll(){return []}, ...props,
});
const motion={matches:true,addEventListener(){}};
const tabs=Array.from({length:5},(_,i)=>make({dataset:{heading:"Heading "+i,detail:"Detail "+i,tags:"Tag A "+i+"|Tag B "+i}}));
const numbers=[make({dataset:{n:'175000',s:'đ'}})];
const pages=Array.from({length:5},(_,i)=>make({querySelectorAll:()=>i===1?numbers:[]}));
const nav=Array.from({length:5},(_,i)=>make({dataset:{m:String(i)}}));
const el={'#mod':make({dataset:{}}),'#feature-heading':make(),'#feature-summary':make()};
const benefits=[make(),make()];el['#feature-benefits']=make({querySelectorAll:()=>benefits});
const all={'.mod-tabs button':tabs,'.ip-p':pages,'[data-m]':nav};
const observers=[];
const document=make({querySelector:s=>el[s]||null,querySelectorAll:s=>all[s]||[],hidden:false});
class IO{constructor(fn,opts){this.fn=fn;this.opts=opts;observers.push(this)}observe(el){this.target=el}}
function scheduler(){
  let next=0;const pending=new Map();
  return {pending,setTimeout(fn){const id=++next;pending.set(id,fn);return id},clearTimeout:id=>pending.delete(id),tick(){assert.equal(pending.size,1);const [id,fn]=pending.entries().next().value;pending.delete(id);fn()}};
}
const sched=scheduler(),ctx={document,window:{IntersectionObserver:IO},IntersectionObserver:IO,matchMedia:()=>motion,performance:{now:()=>0},requestAnimationFrame:()=>1,cancelAnimationFrame(){},setTimeout:sched.setTimeout,clearTimeout:sched.clearTimeout};
vm.runInNewContext(read('js/preview-loop.js'),ctx);
vm.runInNewContext(read('js/them.js'),ctx);
tabs[1].events.click();assert.equal(tabs[1].attributes['aria-selected'],'true');assert.equal(pages[1].classes.has('on'),true);assert.equal(numbers[0].textContent,'175.000đ');
nav[4].events.click();assert.equal(tabs[4].attributes['aria-selected'],'true');
let prevented=false;tabs[4].events.keydown({key:'ArrowRight',preventDefault(){prevented=true}});assert.equal(prevented,true);assert.equal(tabs[0].attributes['aria-selected'],'true');assert.equal(tabs[0].focused,true);
assert.equal(tabs.filter(t=>t.tabIndex===0).length,1);
tabs[1].events.click();assert.equal(el['#mod'].dataset.activeFeature,'1');assert.equal(el['#feature-heading'].textContent,'Heading 1');assert.equal(el['#feature-summary'].textContent,'Detail 1');assert.equal(benefits[0].textContent,'Tag A 1');
motion.matches=false;const fobs=observers.at(-1);fobs.fn([{isIntersecting:true,intersectionRatio:.2}]);
for(const i of [2,3,4,0,1]){sched.tick();assert.equal(el['#mod'].dataset.activeFeature,String(i))}
el['#mod'].events.pointerenter({pointerType:'mouse'});assert.equal(sched.pending.size,0);
el['#mod'].events.pointerleave();assert.equal(sched.pending.size,1);
el['#mod'].events.focusin({target:{matches:()=>true}});assert.equal(sched.pending.size,0);
el['#mod'].events.focusout({relatedTarget:null});assert.equal(sched.pending.size,1);
fobs.fn([{isIntersecting:false,intersectionRatio:0}]);assert.equal(sched.pending.size,0);
assert(!html.includes('id="feature-prev"'));assert(!html.includes('id="feature-next"'));assert(!html.includes('id="feature-autoplay"'));assert(!html.includes('class="feature-signal"'));
console.log('PASS feature tabs, keyboard, mockup sync, full five-step loop, hover/focus/offscreen pause');

// Demo: three-step loop, manual selection and global/static interruption.
{
  const radios=['order','table','menu'].map((value,i)=>make({value,checked:i===0}));
  const shell=make({dataset:{},querySelectorAll:()=>radios}),effects=[];
  const demoEl={'#demo-shell':shell};
  for(const id of ['#demo-message','#demo-reply','#demo-task-title','#demo-task-detail','#demo-status','#demo-customer','#demo-ai','#demo-action-card'])
    demoEl[id]=make({animate(frames,opts){const a={frames,opts,cancel(){this.cancelled=true}};effects.push(a);return a}});
  const dots=Array.from({length:3},()=>make({animate(){const a={cancel(){this.cancelled=true}};effects.push(a);return a}}));
  demoEl['#demo-typing']=make({querySelectorAll:()=>dots,animate(){const a={cancel(){this.cancelled=true}};effects.push(a);return a}});
  const d=make({hidden:false,querySelector:s=>demoEl[s]||null});
  let tier='cinematic',changed;const clock=scheduler();
  const policy={profile:()=>({tier}),subscribe(fn){changed=fn}};
  const demoCtx={document:d,window:{YHMotion:policy,IntersectionObserver:IO},IntersectionObserver:IO,matchMedia:()=>({matches:false,addEventListener(){}}),setTimeout:clock.setTimeout,clearTimeout:clock.clearTimeout};
  vm.runInNewContext(read('js/preview-loop.js'),demoCtx);vm.runInNewContext(read('js/demo.js'),demoCtx);
  assert.equal(shell.dataset.scenario,'order');assert.equal(demoEl['#demo-status'].textContent,'Chờ xác nhận');
  const o=observers.at(-1);o.fn([{isIntersecting:true,intersectionRatio:.2}]);assert.equal(effects.length,7);
  for(const key of ['table','menu','order']){clock.tick();assert.equal(shell.dataset.scenario,key);assert.equal(radios.find(r=>r.checked).value,key)}
  assert(effects.slice(0,7).every(a=>a.cancelled));
  function choose(i){radios.forEach((r,k)=>r.checked=k===i);radios[i].events.change()}
  choose(1);assert.equal(demoEl['#demo-task-title'].textContent,'Ghi nhận đặt bàn');
  d.hidden=true;d.events.visibilitychange();assert.equal(clock.pending.size,0);
  d.hidden=false;d.events.visibilitychange();assert.equal(clock.pending.size,1);
  tier='static';changed();assert.equal(clock.pending.size,0);const before=effects.length;choose(2);assert.equal(effects.length,before);assert.equal(shell.dataset.scenario,'menu');
  tier='cinematic';changed();assert.equal(clock.pending.size,1);
  o.fn([{isIntersecting:false,intersectionRatio:0}]);assert.equal(clock.pending.size,0);
  assert(!html.includes('id="demo-confirm"'));assert(!html.includes('id="lost"'));assert(!html.includes('class="motion-control"'));
  console.log('PASS demo three-scenario loop, native radio sync, animation cancellation and visibility/static fallback');
}
{
  const control=make(),scene=make(),rootEl=make(),d=make({hidden:false,documentElement:rootEl,querySelector:()=>control,querySelectorAll:()=>[scene]});
  let paused=false, listener, timeout;
  const policy={isPaused:()=>paused,profile:()=>({tier:paused?'static':'cinematic'}),setPaused:v=>{paused=v;listener()},subscribe:f=>{listener=f}};
  vm.runInNewContext(read('js/continuous.js'),{document:d,window:{YHMotion:policy,IntersectionObserver:IO,setTimeout:f=>{timeout=f}},IntersectionObserver:IO});
  assert.equal(control.hidden,false);assert(rootEl.classes.has('continuous-ready'));
  const o=observers.at(-1);
  o.fn([{target:scene,isIntersecting:true,intersectionRatio:.1}]);assert(!scene.classes.has('is-scene-visible'));
  o.fn([{target:scene,isIntersecting:true,intersectionRatio:.15}]);assert(scene.classes.has('is-scene-visible'));assert(scene.classes.has('is-scene-entering'));
  timeout();assert(!scene.classes.has('is-scene-entering'));
  o.fn([{target:scene,isIntersecting:false,intersectionRatio:0}]);assert(!scene.classes.has('is-scene-visible'));
  o.fn([{target:scene,isIntersecting:true,intersectionRatio:.2}]);assert(scene.classes.has('is-scene-visible'));assert(!scene.classes.has('is-scene-entering'));
  control.events.click();assert(paused);assert.equal(control.attributes['aria-pressed'],'true');assert.equal(control.hidden,false);
  control.events.click();assert(!paused);assert.equal(control.attributes['aria-pressed'],'false');
  d.hidden=true;d.events.visibilitychange();assert(rootEl.classes.has('motion-suspended'));
  console.log('PASS continuous scene viewport gate, once-only entrance, global pause and document visibility');
}

// Run actual isolated reveal IIFE: verify observer threshold, one-shot and progress.
const revealSrc=read('js/main.js').split('/* Scroll reveal + progress bar (v4).')[1].split('// Logo mở đầu:')[0];
const revealJs=revealSrc.slice(revealSrc.indexOf('(()=>{'));
const parent={};const card=i=>make({dataset:{reveal:'card'},parentElement:parent,style:{setProperty(k,v){this[k]=v}}});
const hero=make({dataset:{reveal:'hero'}}),cards=[card(0),card(1),card(2),card(3)], progress={style:{}};
let observer;const doc=make({documentElement:make({scrollHeight:1800}),querySelector:s=>progress,querySelectorAll:()=>[hero,...cards]});
class RevealIO{constructor(fn,opts){observer=this;this.fn=fn;this.opts=opts;this.observed=new Set()}observe(el){this.observed.add(el)}unobserve(el){this.observed.delete(el)}}
const win={IntersectionObserver:RevealIO,matchMedia:()=>({matches:false}),innerHeight:800,scrollY:500,addEventListener(){},requestAnimationFrame(){}};
vm.runInNewContext(revealJs,{window:win,document:doc,IntersectionObserver:RevealIO});
assert.equal(hero.classes.has('is-revealed'),true);assert.deepEqual(Array.from(observer.opts.threshold),[.06,.18]);
assert.equal(cards[3].style['--reveal-delay'],'300ms');
observer.fn([{target:cards[0],isIntersecting:true,intersectionRatio:.1}]);assert.equal(cards[0].classes.has('is-revealed'),false);
observer.fn([{target:cards[0],isIntersecting:true,intersectionRatio:.18}]);assert.equal(cards[0].classes.has('is-revealed'),true);assert.equal(observer.observed.has(cards[0]),false);
assert.equal(progress.style.transform,'scaleX(0.5)');
console.log('PASS scroll reveal threshold, stagger 100ms, once, hero and scroll progress');


// Execute the real motion policy and two-sided intro with DOM/WAAPI doubles.
async function motionHarness({width=1440,cores=8,memory=8,coarse=false,reduced=false,saveData=false,animate=true,hash='',scrollY=0}={}){
  const tracks=[],listeners={},pending={};
  let id=0;
  const fake=(props={})=>make({
    children:[],remove(){this.removed=true},removeAttribute(){},
    append(...children){this.children.push(...children)},
    animate(frames,options){
      let resolve,reject;const finished=new Promise((r,j)=>{resolve=r;reject=j});
      // Only the real implementation's subscribed promises matter; avoid unhandled mock rejections.
      finished.catch(()=>{});
      const item={owner:this,frames,options,finished,resolve,reject,cancel(){this.cancelled=true;reject(new Error('cancelled'))}};
      tracks.push(item);return item;
    },
    ...props
  });
  const clone=fake();
  const target=fake({cloneNode:()=>clone,getBoundingClientRect:()=>({left:28,top:22,width:36,height:36})});
  const overlay=fake({hidden:true});
  const root=fake({dataset:{}});
  const doc=make({
    documentElement:root,hidden:false,querySelector:s=>s==='.intro'?overlay:target,
    createElement:()=>fake({getBoundingClientRect:()=>({left:width/2-66,top:450-66,width:132,height:132})}),
    removeEventListener(){}
  });
  const mqs={};
  const media=(value)=>({matches:value,addEventListener(k,fn){this.change=fn},removeEventListener(){}});
  const matchMedia=q=>mqs[q]??=(q.includes('reduced')?media(reduced):media(coarse));
  class ElementMock{}
  if(animate)ElementMock.prototype.animate=()=>{};
  const win={
    innerWidth:width,scrollY,navigator:{hardwareConcurrency:cores,deviceMemory:memory,connection:{saveData}},
    addEventListener:(k,f)=>listeners[k]=f,removeEventListener(){}
  };
  const globals={document:doc,window:win,Element:ElementMock,matchMedia,location:{hash},setTimeout:f=>{pending[++id]=f;return id},clearTimeout:i=>delete pending[i]};
  vm.runInNewContext(read('js/motion.js'),globals);
  return {tracks,listeners,pending,overlay,root,doc,policy:win.YHMotion,mqs,clone};
}
(async()=>{
  const g=await motionHarness();
  assert.equal(g.policy.profile().tier,'cinematic');
  assert.equal(g.policy.profile().fps,60);assert.equal(g.policy.profile().strands,640);
  assert.equal(g.overlay.hidden,false);assert(g.root.classes.has('intro-running'));
  const [backdrop,flight]=g.overlay.children,[flip]=flight.children,[front,back]=flip.children;
  assert.equal(front.children[0],g.clone);
  assert.equal(back.className,'intro-face intro-back');
  assert(back.innerHTML.includes('#3B82F6'));assert(!back.innerHTML.includes('#F59E0B'));assert(!back.innerHTML.includes('#EA580C'));
  assert.deepEqual(Array.from(g.tracks[1].frames,f=>f.transform),['rotateY(0deg)','rotateY(180deg)','rotateY(180deg)','rotateY(360deg)']);
  g.tracks[1].resolve();await new Promise(setImmediate);
  assert(g.root.classes.has('intro-travelling'));
  assert.equal(g.tracks[3].frames[1].transform,'translate3d(-674px,-410px,0) scale('+36/132+')');
  g.tracks[3].resolve();await g.policy.ready;
  assert.equal(g.overlay.hidden,true);assert(!g.root.classes.has('intro-running'));assert(!g.root.classes.has('intro-travelling'));assert(flight.removed&&backdrop.removed);
  let calls=0;const off=g.policy.subscribe(()=>calls++);
  g.policy.setPaused(true);assert.equal(g.policy.profile().tier,'static');assert.equal(g.root.dataset.motionTier,'static');assert(g.policy.isPaused());assert.equal(calls,1);
  g.policy.setPaused(false);assert.equal(g.policy.profile().tier,'cinematic');assert.equal(calls,2);off();
  assert.equal(g.policy.noteLayout(320,270),'stacked');assert.equal(g.policy.noteLayout(390,292),'stacked');assert.equal(g.policy.noteLayout(688,300),'side');
  for(const options of [{reduced:true},{saveData:true},{cores:2}]){
    const x=await motionHarness(options);await x.policy.ready;assert.equal(x.policy.profile().tier,'static');assert.equal(x.tracks.length,0);assert.equal(x.overlay.hidden,true);
  }
  for(const options of [{width:390},{cores:4},{memory:4},{coarse:true}]){
    const x=await motionHarness(options);assert.equal(x.policy.profile().tier,'balanced');assert.equal(x.policy.profile().fps,30);assert.equal(x.policy.profile().dpr,1.2);
    x.listeners.scroll();await x.policy.ready;assert(x.overlay.hidden);
  }
  for(const options of [{animate:false},{hash:'#chatos'},{scrollY:500}]){
    const x=await motionHarness(options);await x.policy.ready;assert.equal(x.tracks.length,0);
  }
  const interrupted=await motionHarness();interrupted.listeners.resize();await interrupted.policy.ready;assert(interrupted.overlay.hidden);assert(!interrupted.root.classes.has('intro-running'));
  const changed=await motionHarness();changed.mqs['(prefers-reduced-motion: reduce)'].matches=true;
  changed.mqs['(prefers-reduced-motion: reduce)'].change();await changed.policy.ready;assert.equal(changed.policy.profile().tier,'static');assert(changed.overlay.hidden);
  console.log('PASS front/back/front rotateY, blue-only rear, precise docking, cleanup, interruption, adaptive motion tiers, and note layout');
})().catch(e=>{console.error(e);process.exitCode=1});
