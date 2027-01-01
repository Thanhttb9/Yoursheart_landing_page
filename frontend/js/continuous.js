// v4.3 continuous motion: intersection-scoped loops and a shared user pause control.
(()=>{
  const policy=window.YHMotion;
  const root=document.documentElement,control=document.querySelector('#motion-control');
  const scenes=[...document.querySelectorAll('[data-motion-scene]')];
  const entered=new WeakSet();
  if(!policy)return;

  function reflect(){
    const paused=policy.isPaused();
    if(control){control.hidden=policy.profile().tier==='static'&&!paused;control.setAttribute('aria-pressed',String(paused));control.title=paused?'Tiếp tục chuyển động':'Giảm chuyển động';}
    root.classList.toggle('motion-suspended',document.hidden);
    if(policy.profile().tier==='static'){
      scenes.forEach(scene=>scene.classList.remove('is-scene-entering'));
    }
  }
  control?.addEventListener('click',()=>policy.setPaused(!policy.isPaused()));
  policy.subscribe(reflect);
  document.addEventListener('visibilitychange',reflect);
  reflect();
  // With no observer, interactivity still works; the ambient loops remain disabled.
  if(!('IntersectionObserver' in window))return;
  root.classList.add('continuous-ready');
  const observer=new IntersectionObserver(entries=>{
    entries.forEach(entry=>{
      const visible=entry.isIntersecting&&entry.intersectionRatio>=.15;
      const scene=entry.target;
      scene.classList.toggle('is-scene-visible',visible);
      if(!visible||entered.has(scene))return;
      entered.add(scene);
      if(policy.profile().tier==='static'||document.hidden)return;
      scene.classList.add('is-scene-entering');
      // End entrance styling even after rapid scrolling or a preference change.
      window.setTimeout(()=>scene.classList.remove('is-scene-entering'),1000);
    });
  },{threshold:[0,.15],rootMargin:'0px 0px -2% 0px'});
  scenes.forEach(scene=>observer.observe(scene));
})();
