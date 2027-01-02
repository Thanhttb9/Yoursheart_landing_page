/* v4.3: shared motion budget and two-sided, blue-backed logo intro. */
(()=>{
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const coarse=matchMedia('(pointer: coarse)');
  const root=document.documentElement;
  const nav=window.navigator||{};
  const canAnimate=typeof Element!=='undefined'&&typeof Element.prototype.animate==='function';
  let manualPause=false;
  const subscribers=new Set();
  const budgets=Object.freeze({
    cinematic:Object.freeze({tier:'cinematic',fps:60,strands:640,dpr:1.75,pixels:2400000,veil:22}),
    balanced:Object.freeze({tier:'balanced',fps:30,strands:260,dpr:1.2,pixels:1050000,veil:10}),
    static:Object.freeze({tier:'static',fps:0,strands:0,dpr:1,pixels:0,veil:0})
  });
  function profile(){
    if(manualPause||reduced.matches||nav.connection?.saveData||nav.hardwareConcurrency<=2)return budgets.static;
    if(coarse.matches||window.innerWidth<1024||nav.hardwareConcurrency<=4||nav.deviceMemory<=4)return budgets.balanced;
    return budgets.cinematic;
  }
  // The decision is based on actual space around the phone rather than viewport categories alone.
  const noteLayout=(stageWidth,phoneWidth)=>(stageWidth-phoneWidth)/2>=164?'side':'stacked';
  const change=()=>{root.dataset.motionTier=profile().tier};
  change();
  const subscribe=fn=>{
    const handler=()=>{change();fn(profile())};
    subscribers.add(handler);
    reduced.addEventListener?.('change',handler);coarse.addEventListener?.('change',handler);
    nav.connection?.addEventListener?.('change',handler);window.addEventListener('resize',handler,{passive:true});
    return ()=>{subscribers.delete(handler);reduced.removeEventListener?.('change',handler);coarse.removeEventListener?.('change',handler);nav.connection?.removeEventListener?.('change',handler);window.removeEventListener('resize',handler)};
  };

  const setPaused=value=>{
    const next=Boolean(value);if(next===manualPause)return;
    manualPause=next;change();
    [...subscribers].forEach(handler=>handler());
  };
  const isPaused=()=>manualPause;

  const ready=new Promise(resolve=>{
    const overlay=document.querySelector('.intro'),target=document.querySelector('nav .logo-mark');
    if(!overlay||!target||profile().tier==='static'||!canAnimate||location.hash||window.scrollY>0||document.hidden){resolve();return}
    const make=(cls)=>{const el=document.createElement('div');el.className=cls;return el};
    const backdrop=make('intro-backdrop'),flight=make('intro-flight'),flip=make('intro-flip');
    const front=make('intro-face intro-front'),back=make('intro-face intro-back');
    const clone=target.cloneNode(true);
    clone.classList.remove('logo-mark');clone.classList.add('intro-art');
    clone.removeAttribute('id');clone.setAttribute('aria-hidden','true');
    clone.querySelectorAll('[id]').forEach(e=>{
      const before=e.id,after='intro-'+before;e.id=after;
      clone.querySelectorAll('[fill],[stroke]').forEach(node=>{
        for(const attr of ['fill','stroke'])if(node.getAttribute(attr)==='url(#'+before+')')node.setAttribute(attr,'url(#'+after+')');
      });
    });
    // Back is deliberately only blue: mirrored silhouette, blue metal gradient and light reflection.
    back.innerHTML='<svg class="intro-art" viewBox="0 0 64 64" fill="none" aria-hidden="true"><defs><linearGradient id="yh-intro-blue" x1="8" y1="5" x2="58" y2="59" gradientUnits="userSpaceOnUse"><stop stop-color="#7DD3FC"/><stop offset=".26" stop-color="#3B82F6"/><stop offset=".62" stop-color="#1D4ED8"/><stop offset="1" stop-color="#0F286B"/></linearGradient><linearGradient id="yh-intro-light" x1="8" y1="6" x2="55" y2="54" gradientUnits="userSpaceOnUse"><stop stop-color="#BAE6FD"/><stop offset="1" stop-color="#1D4ED8"/></linearGradient></defs><g transform="translate(64 0) scale(-1 1)"><path d="M32 6C17.6 6 6 16.5 6 29.4c0 6.8 3.2 12.9 8.3 17.2L12 58l11.6-6.2c2.7.7 5.5 1 8.4 1 14.4 0 26-10.5 26-23.4S46.4 6 32 6Z" fill="url(#yh-intro-blue)" stroke="#60A5FA" stroke-width=".8"/><path d="M11 25C14 14 24 9 36 10M17 48c6 2 13 4 21 1" stroke="url(#yh-intro-light)" stroke-width="2.4" stroke-linecap="round" opacity=".85"/></g></svg>';
    front.append(clone);flip.append(front,back);flight.append(flip);
    overlay.append(backdrop,flight);overlay.hidden=false;overlay.classList.add('is-active');
    root.classList.add('intro-running');
    const anims=[];
    let ended=false,timeout=0;
    const cancelEvents=['resize','scroll','pointerdown'];
    const hidden=()=>{if(document.hidden)finish()};
    function finish(){
      if(ended)return;ended=true;clearTimeout(timeout);
      anims.forEach(a=>a.cancel());overlay.hidden=true;overlay.classList.remove('is-active');
      backdrop.remove();flight.remove();root.classList.remove('intro-running','intro-travelling');
      cancelEvents.forEach(e=>window.removeEventListener(e,finish));
      document.removeEventListener('focusin',finish);document.removeEventListener('visibilitychange',hidden);
      reduced.removeEventListener?.('change',finish);resolve();
    }
    cancelEvents.forEach(e=>window.addEventListener(e,finish,{once:true,passive:true}));
    document.addEventListener('focusin',finish,{once:true});
    document.addEventListener('visibilitychange',hidden);
    reduced.addEventListener?.('change',finish);
    const animate=(el,frames,options)=>{const a=el.animate(frames,options);anims.push(a);return a};
    try{
      animate(flight,[{opacity:0,transform:'scale(.78)'},{opacity:1,transform:'scale(1)'}],{duration:280,easing:'cubic-bezier(.22,1,.36,1)',fill:'both'});
      const turn=animate(flip,[
        {transform:'rotateY(0deg)',offset:0},
        {transform:'rotateY(180deg)',offset:.42,easing:'linear'},
        {transform:'rotateY(180deg)',offset:.57,easing:'cubic-bezier(.45,0,.25,1)'},
        {transform:'rotateY(360deg)',offset:1}
      ],{duration:1120,easing:'cubic-bezier(.45,0,.25,1)',fill:'both'});
      turn.finished.then(()=>{
        if(ended)return;
        root.classList.add('intro-travelling');
        const a=flight.getBoundingClientRect(),b=target.getBoundingClientRect();
        if(!a.width||!b.width){finish();return}
        const x=b.left+b.width/2-a.left-a.width/2,y=b.top+b.height/2-a.top-a.height/2;
        const scale=b.width/a.width;
        animate(backdrop,[{opacity:1},{opacity:0}],{duration:540,fill:'both',easing:'ease-out'});
        const travel=animate(flight,[
          {transform:'translate3d(0,0,0) scale(1)',opacity:1},
          {transform:'translate3d('+x+'px,'+y+'px,0) scale('+scale+')',opacity:1}
        ],{duration:560,easing:'cubic-bezier(.22,1,.36,1)',fill:'both'});
        setTimeout(resolve,360);
        travel.finished.then(finish).catch(finish);
      }).catch(finish);
      timeout=setTimeout(finish,2050);
    }catch{finish()}
  });
  window.YHMotion=Object.freeze({profile,budgets,noteLayout,subscribe,ready,reduced,canAnimate,setPaused,isPaused});
})();
