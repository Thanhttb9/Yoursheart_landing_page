// Three short illustrative conversations. No actual requests, confirmation or data collection.
(()=>{
  const q=s=>document.querySelector(s),shell=q('#demo-shell');
  if(!shell)return;
  const radio=[...shell.querySelectorAll('input[name="demo-scene"]')];
  const scenes={
    order:{message:'Mình đặt 2 phần cơm gà nhé!',reply:'Dạ, mình dùng tại quán hay giao ạ?',title:'Ghi nhận đơn gọi món',detail:'2 phần cơm gà · Chờ chọn hình thức',status:'Chờ xác nhận'},
    table:{message:'Tối nay còn bàn cho 4 người không?',reply:'Dạ, mình muốn đặt bàn lúc mấy giờ ạ?',title:'Ghi nhận đặt bàn',detail:'4 khách · Chờ kiểm tra giờ và bàn',status:'Chờ kiểm tra'},
    menu:{message:'Quán có món nào không cay không?',reply:'Dạ, mình kiểm tra thực đơn để gợi ý nhé.',title:'Gợi ý món phù hợp',detail:'Món không cay · Tra cứu thực đơn',status:'Chờ gửi phản hồi'}
  };
  const keys=Object.keys(scenes);
  let current=radio.find(input=>input.checked)?.value||'order',loop,effects=[];
  function cancelEffects(){effects.forEach(a=>a.cancel());effects=[]}
  function animate(){
    cancelEffects();if(!loop?.active())return;
    [q('#demo-customer'),q('#demo-ai'),q('#demo-action-card')].forEach((node,i)=>{
      if(node?.animate)effects.push(node.animate(
        [{transform:'translateY(9px)',opacity:.35},{transform:'translateY(0)',opacity:1}],
        {duration:350,delay:i*130,fill:'backwards',easing:'cubic-bezier(.22,1,.36,1)'}
      ));
    });
    const typing=q('#demo-typing');
    if(typing?.animate){
      effects.push(typing.animate([{opacity:0},{opacity:1,offset:.16},{opacity:1,offset:.72},{opacity:0}],{duration:650}));
      typing.querySelectorAll('i').forEach((dot,i)=>{
        if(dot.animate)effects.push(dot.animate([{transform:'translateY(0)'},{transform:'translateY(-3px)'},{transform:'translateY(0)'}],{duration:250,delay:80*i+50,iterations:2}));
      });
    }
  }
  function select(key,motion=true){
    if(!Object.prototype.hasOwnProperty.call(scenes,key))return;
    current=key;const scene=scenes[key];shell.dataset.scenario=key;
    radio.forEach(input=>input.checked=input.value===key);
    q('#demo-message').textContent=scene.message;q('#demo-reply').textContent=scene.reply;
    q('#demo-task-title').textContent=scene.title;q('#demo-task-detail').textContent=scene.detail;q('#demo-status').textContent=scene.status;
    if(motion)animate();
  }
  radio.forEach(input=>input.addEventListener('change',()=>{if(input.checked){select(input.value);loop?.refresh()}}));
  select(current,false);
  loop=window.YHPreviewLoop?.(shell,{
    duration:6400,
    step:()=>select(keys[(keys.indexOf(current)+1)%keys.length]),
    enter:animate,
    onState:active=>{if(!active)cancelEffects()}
  });
})();
