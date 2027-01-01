// Optional real-browser qualification. No dependencies are required by the website itself.
// npm install --no-save playwright && npx playwright install chromium
// node tests/browser.cjs
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const url=pathToFileURL(path.resolve(__dirname,'../frontend/index.html')).href;
const sizes=[[320,640],[390,844],[768,1024],[1024,768],[1440,900],[1920,1080]];
(async()=>{
  const options={headless:true};
  if(process.env.CHROMIUM_BIN)options.executablePath=process.env.CHROMIUM_BIN;
  const browser=await chromium.launch(options);
  try{
    for(const [width,height] of sizes){
      const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce',hasTouch:width<=768});
      const errors=[];page.on('pageerror',e=>errors.push(e.message));
      await page.route('https://fonts.googleapis.com/**',r=>r.abort());
      await page.route('https://fonts.gstatic.com/**',r=>r.abort());
      await page.goto(url);
      await page.waitForFunction(()=>document.querySelector('#pv-play').getAttribute('aria-label')==='Xem bước tiếp theo');
      await page.waitForFunction(()=>document.querySelector('#pv-phone').dataset.view==='panel');
      const layout=await page.evaluate(()=>{
        const stage=document.querySelector('#ai-stage').getBoundingClientRect();
        const phone=document.querySelector('#pv').getBoundingClientRect();
        const notes=[...document.querySelectorAll('.pv-note')].map(e=>e.getBoundingClientRect());
        return {width:document.documentElement.scrollWidth,viewport:document.documentElement.clientWidth,stage:[stage.left,stage.right],phone:[phone.left,phone.right],notes:notes.map(r=>[r.left,r.right,r.top,r.bottom]),intro:document.querySelector('.intro').hidden,flow:document.querySelector('#page-flow').hidden};
      });
      assert(layout.width<=layout.viewport+1,'Horizontal overflow '+width+': '+JSON.stringify(layout));
      assert(layout.intro&&layout.flow,'Reduced motion failed '+width);
      assert(layout.phone[0]>=layout.stage[0]-1&&layout.phone[1]<=layout.stage[1]+1,'Phone exceeds stage');
      for(const r of layout.notes)assert(r[0]>=layout.stage[0]-1&&r[1]<=layout.stage[1]+1,'Note exceeds stage '+width);
      await page.locator('#pv-play').click();
      await page.locator('nav .btn').click();
      await page.waitForFunction(()=>location.hash==='#chatos');
      const anchor=await page.evaluate(()=>({top:document.querySelector('#chatos').getBoundingClientRect().top,bottom:document.querySelector('nav').getBoundingClientRect().bottom}));
      assert(anchor.top>=anchor.bottom-3,'Anchor covered by navbar '+width);
      await page.locator('.mod-tabs button').nth(1).click();
      assert.equal(await page.locator('.mod-tabs button').nth(1).getAttribute('aria-selected'),'true');
      assert.equal(await page.locator('#feature-heading').textContent(),'Từ lời nhắn đến đơn hàng');
      await page.locator('.mod-tabs button').nth(1).press('ArrowRight');
      assert.equal(await page.locator('.mod-tabs button').nth(2).getAttribute('aria-selected'),'true');
      assert.equal(await page.locator('#motion-control').isVisible(),false);
      await page.locator('label:has(input[name="demo-scene"][value="table"])').click();
      assert.equal(await page.locator('#demo-task-title').textContent(),'Ghi nhận đặt bàn');
      assert.equal(await page.locator('#demo-status').textContent(),'Chờ kiểm tra');
      await page.locator('label:has(input[name="demo-scene"][value="menu"])').click();
      assert.equal(await page.locator('#demo-task-title').textContent(),'Gợi ý món phù hợp');
      assert.equal(await page.locator('#demo-confirm,#feature-prev,#feature-next,#feature-autoplay,.feature-signal').count(),0);
      const demoLayout=await page.evaluate(()=>{const shell=document.querySelector('#demo-shell').getBoundingClientRect();return [...document.querySelectorAll('.demo-chat,.demo-task,.demo-tags')].every(el=>{const r=el.getBoundingClientRect();return r.left>=shell.left-1&&r.right<=shell.right+1})});
      assert(demoLayout,'Demo exceeds shell '+width);
      await page.locator('.mod-tabs button').nth(3).click();assert.equal(await page.locator('.mod-tabs button').nth(3).getAttribute('aria-selected'),'true');
      const compactPhone=await page.locator('#mod .iphone').boundingBox();assert(compactPhone.height<=461);
      await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
      await page.waitForFunction(()=>parseFloat(document.querySelector('#scroll-progress span').style.transform.match(/scaleX\(([^)]+)/)?.[1]||0)>.99);
      assert.deepEqual(errors,[],'JS errors '+width);
      console.log('PASS browser reduced / responsive / interactions',width,height);
      await page.close();
    }
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});
    await page.addInitScript(()=>{
      Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>8});
      Object.defineProperty(navigator,'deviceMemory',{get:()=>8});
    });
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.route('https://fonts.googleapis.com/**',r=>r.abort());await page.route('https://fonts.gstatic.com/**',r=>r.abort());
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.waitForSelector('.intro-back',{state:'attached',timeout:2000});
    assert.equal(await page.locator('.intro-back').evaluate(e=>getComputedStyle(e).backfaceVisibility),'hidden');
    const frames=await page.locator('.intro-flip').evaluate(e=>e.getAnimations()[0]?.effect.getKeyframes().map(k=>k.transform));
    assert(frames?.some(v=>v.includes('180deg')),'No visible rear rotation');
    await page.waitForSelector('.intro',{state:'hidden',timeout:3000});
    await page.waitForFunction(()=>!document.documentElement.classList.contains('intro-running'));
    await page.locator('#chatos').scrollIntoViewIfNeeded();
    await page.locator('.tool-card').first().scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>document.querySelector('.tool-card').classList.contains('is-revealed'));
    await page.waitForFunction(()=>document.querySelector('.tool-card').classList.contains('is-scene-visible'));
    await page.locator('#mod').scrollIntoViewIfNeeded();await page.mouse.move(1,1);
    const initialFeature=await page.locator('#mod').getAttribute('data-active-feature');
    await page.waitForFunction(value=>document.querySelector('#mod').dataset.activeFeature!==value,initialFeature,{timeout:8500});
    await page.locator('#demo-shell').scrollIntoViewIfNeeded();await page.mouse.move(1,1);
    const initialDemo=await page.locator('#demo-shell').getAttribute('data-scenario');
    await page.waitForFunction(value=>document.querySelector('#demo-shell').dataset.scenario!==value,initialDemo,{timeout:9500});
    assert.equal(await page.locator('#motion-control').evaluate(e=>getComputedStyle(e).position),'static');
    await page.locator('#motion-control').click();await page.waitForFunction(()=>document.documentElement.dataset.motionTier==='static');
    assert.equal(await page.locator('#motion-control').getAttribute('aria-pressed'),'true');
    await page.locator('#motion-control').click();await page.waitForFunction(()=>document.documentElement.dataset.motionTier!=='static');
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.waitForFunction(()=>document.documentElement.dataset.motionTier==='static');
    await page.waitForFunction(()=>document.querySelector('#page-flow').hidden);
    assert.deepEqual(errors,[]);
    console.log('PASS browser intro 3D lifecycle, reveal and live reduced-motion switch');
    await page.close();
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
