// ChatOS product showcase — the five existing tabs are the only navigation.
(()=>{
  const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
  const tabs=all('.mod-tabs button'),pages=all('.ip-p'),root=q('#mod'),phone=q('#mod .iphone');
  if(!root||!tabs.length||tabs.length!==pages.length)return;
  const summary=q('#feature-summary'),heading=q('#feature-heading'),benefits=q('#feature-benefits');
  let cur=0,loop,featureEffects=[],featureSeen=false;
  const counters=new WeakMap(),format=n=>Math.round(n).toLocaleString('vi-VN');
  function finishNumbers(page){
    page.querySelectorAll('[data-n]').forEach(el=>{
      cancelAnimationFrame(counters.get(el));el.textContent=format(Number(el.dataset.n))+(el.dataset.s||'');
    });
  }
  function count(page,animated){
    page.querySelectorAll('[data-n]').forEach(el=>{
      cancelAnimationFrame(counters.get(el));
      const end=Number(el.dataset.n),suffix=el.dataset.s||'';
      if(!animated){el.textContent=format(end)+suffix;return}
      const start=performance.now();
      const tick=now=>{
        const k=Math.min(1,(now-start)/650);
        el.textContent=format(end*k)+suffix;
        if(k<1)counters.set(el,requestAnimationFrame(tick));
      };
      counters.set(el,requestAnimationFrame(tick));
    });
  }
  function cancelEffects(){featureEffects.forEach(a=>a.cancel());featureEffects=[]}
  function canonify(node,baseIndex=0){
    if(!node||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const text=node.textContent||'';
    node.replaceChildren();
    let charIndex=baseIndex;
    [...text].forEach(char=>{
      if(char===' '){node.append(document.createTextNode(' '));return}
      const span=document.createElement('span');
      span.className='feature-canon-char';
      span.style.setProperty('--feature-canon-i',String(charIndex++));
      span.textContent=char;
      node.append(span);
    });
  }
  function show(i,animate=true){
    if(!tabs[i]||!pages[i])return;
    const changed=cur!==i,animated=animate&&Boolean(loop?.active());
    cur=i;
    if(root.dataset)root.dataset.activeFeature=String(i);
    const data=tabs[i].dataset||{};
    if(heading)heading.textContent=data.heading||'';
    if(summary)summary.textContent=data.detail||'';
    if(featureSeen){canonify(heading);canonify(summary,heading?.textContent?.length||0)}
    const tags=(data.tags||'').split('|');
    benefits?.querySelectorAll('li').forEach((li,k)=>li.textContent=tags[k]||'');
    tabs.forEach((t,k)=>{t.setAttribute('aria-selected',String(k===i));t.tabIndex=k===i?0:-1});
    pages.forEach((p,k)=>{p.classList.toggle('on',k===i);p.setAttribute('aria-hidden',String(k!==i));if(k!==i)finishNumbers(p)});
    cancelEffects();
    if(changed&&animated){
      [heading,summary,benefits].forEach((node,k)=>{
        if(node?.animate)featureEffects.push(node.animate(
          [{opacity:.45,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}],
          {duration:320,delay:k*45,fill:'backwards',easing:'cubic-bezier(.22,1,.36,1)'}
        ));
      });
    }
    count(pages[i],animated);
  }
  function pick(i){show(i);loop?.refresh()}
  tabs.forEach((t,i)=>{
    t.id='feature-tab-'+i;t.setAttribute('aria-controls','feature-panel-'+i);
    pages[i].id='feature-panel-'+i;pages[i].setAttribute('role','tabpanel');pages[i].setAttribute('aria-labelledby',t.id);
    t.addEventListener('click',()=>pick(i));
    t.addEventListener('keydown',e=>{
      const indexes={ArrowRight:(i+1)%tabs.length,ArrowDown:(i+1)%tabs.length,ArrowLeft:(i+tabs.length-1)%tabs.length,ArrowUp:(i+tabs.length-1)%tabs.length,Home:0,End:tabs.length-1};
      if(!(e.key in indexes))return;
      e.preventDefault();pick(indexes[e.key]);tabs[indexes[e.key]].focus();
    });
  });
  all('[data-m]').forEach(a=>a.addEventListener('click',()=>pick(Number(a.dataset.m))));
  show(0,false);
  if('IntersectionObserver' in window)new IntersectionObserver(([entry])=>{
    featureSeen=entry.isIntersecting&&entry.intersectionRatio>=.18;
    if(featureSeen)canonify(heading),canonify(summary,heading?.textContent?.length||0);
  },{threshold:[0,.18]}).observe(root);
  loop=window.YHPreviewLoop?.(root,{
    duration:4000,
    step:()=>show((cur+1)%tabs.length),
    enter:()=>show(cur),
    onState:active=>{
      phone?.classList.toggle('is-active',active);
      if(!active){cancelEffects();pages.forEach(finishNumbers)}
    }
  });
})();
