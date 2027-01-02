// Shared viewport-aware loop for the two product previews.
// Pause for reading or keyboard interaction; resume automatically when the user leaves.
(()=>{
  window.YHPreviewLoop=(root,{duration=6000,step,enter,onState})=>{
    const policy=window.YHMotion,reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let seen=false,hover=false,keyboard=false,timer;
    const active=()=>seen&&!document.hidden&&!reduced.matches&&policy?.profile().tier!=='static';
    const running=()=>active()&&!hover&&!keyboard;
    function refresh(){
      clearTimeout(timer);
      const allowed=active(),play=running();
      root.classList.toggle('is-autoplay',play);
      onState?.(allowed);
      if(play)timer=setTimeout(()=>{
        if(!running())return;
        step();refresh();
      },duration);
    }
    root.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){hover=true;refresh()}});
    root.addEventListener('pointerleave',()=>{hover=false;refresh()});
    root.addEventListener('focusin',e=>{keyboard=Boolean(e.target.matches?.(':focus-visible'));refresh()});
    root.addEventListener('focusout',e=>{
      if(!e.relatedTarget||!root.contains?.(e.relatedTarget)){keyboard=false;refresh()}
    });
    document.addEventListener('visibilitychange',refresh);
    reduced.addEventListener?.('change',refresh);
    policy?.subscribe(refresh);
    if('IntersectionObserver' in window){
      new IntersectionObserver(([entry])=>{
        const before=seen;
        seen=entry.isIntersecting&&entry.intersectionRatio>=.15;
        refresh();
        if(seen&&!before&&active())enter?.();
      },{threshold:[0,.15]}).observe(root);
    }
    refresh();
    return {refresh,active};
  };
})();
