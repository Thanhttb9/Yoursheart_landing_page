/* Form đăng ký dùng thử: gửi về email qua FormSubmit (https://formsubmit.co).
   Lần gửi đầu tiên trên mỗi tên miền, FormSubmit gửi một thư "Activate Form" tới email dưới đây: phải bấm kích hoạt thì các đăng ký sau mới tới.
   Đổi email nhận: sửa dòng NHAN. */
(()=>{
  const NHAN='lthaidang.is14@gmail.com';
  const box=document.querySelector('#dk'),form=box.querySelector('form'),nut=form.querySelector('[type=submit]'),bao=box.querySelector('.dk-bao'),xong=box.querySelector('.dk-xong');
  const o=n=>form.querySelector('#dk-'+n),kenh=[...form.querySelectorAll('[name="Kênh"]')];
  const so=v=>v.replace(/[\s.()-]/g,'').replace(/^\+?84/,'0');
  const KIEM={
    ten:v=>v?'':'Nhập họ và tên của bạn.',
    sdt:v=>!v?'Nhập số điện thoại.':/^0\d{9}$/.test(so(v))?'':'Số điện thoại cần đủ 10 số, bắt đầu bằng 0.',
    email:v=>!v?'Nhập email.':/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)?'':'Email chưa đúng, ví dụ: ten@gmail.com.',
    quan:v=>v?'':'Nhập tên quán.',
    dc:v=>v?'':'Nhập địa chỉ quán.'};
  function loi(n,chu){const e=form.querySelector('#dk-'+n+'-loi');e.textContent=chu;e.hidden=!chu;o(n)?.setAttribute('aria-invalid',!!chu);return !chu}
  const xet=n=>loi(n,KIEM[n](o(n).value.trim())),xetKenh=()=>loi('kenh',kenh.some(k=>k.checked)?'':'Chọn ít nhất một mục.');
  for(const n in KIEM){let da=false;o(n).addEventListener('blur',()=>{if(o(n).value.trim()){da=true;xet(n)}});o(n).addEventListener('input',()=>{if(da||o(n).getAttribute('aria-invalid')==='true')xet(n)})}
  kenh.forEach(k=>k.addEventListener('change',()=>{ // "Chưa có" không đi cùng kênh khác
    if(k.checked)kenh.forEach(x=>{if(x!==k&&(k.value==='Chưa có')!==(x.value==='Chưa có'))x.checked=false});
    if(!form.querySelector('#dk-kenh-loi').hidden)xetKenh();
  }));
  const duLieu=()=>({'Họ và tên':o('ten').value.trim(),'Số điện thoại':so(o('sdt').value),email:o('email').value.trim(),'Tên quán':o('quan').value.trim(),'Địa chỉ quán':o('dc').value.trim(),
    'Kênh đang dùng':kenh.filter(k=>k.checked).map(k=>k.value).join(', '),'Lời nhắn':o('ghi').value.trim()||'(không có)'});
  function hong(d,chu){ // không gửi được: giữ nguyên những gì đã điền, cho gửi bằng ứng dụng email
    const a=document.createElement('a');a.textContent='Gửi bằng ứng dụng email';
    a.href='mailto:'+NHAN+'?subject='+encodeURIComponent('Đăng ký dùng thử ChatOS: '+d['Tên quán'])+'&body='+encodeURIComponent(Object.entries(d).map(([k,v])=>k+': '+v).join('\n'));
    bao.replaceChildren(chu,document.createElement('br'),a);bao.hidden=false;bao.focus();
  }
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(nut.disabled)return;bao.hidden=true;
    const sai=Object.keys(KIEM).filter(n=>!xet(n)),kenhOk=xetKenh();
    if(sai.length){o(sai[0]).focus();return}if(!kenhOk){kenh[0].focus();return}
    if(form.elements._honey.value)return; // ô ẩn chỉ máy tự động mới điền
    const d=duLieu();
    if(!/^https?:$/.test(location.protocol))return hong(d,'Trang đang mở trực tiếp từ máy nên chưa gửi được. Form sẽ gửi được khi trang chạy trên web.');
    nut.disabled=true;nut.textContent='Đang gửi…';
    try{
      const r=await fetch('https://formsubmit.co/ajax/'+NHAN,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},signal:AbortSignal.timeout(20000),
        body:JSON.stringify({...d,_subject:'Đăng ký dùng thử ChatOS: '+d['Tên quán'],_template:'table'})});
      const k=await r.json().catch(()=>({}));
      if(!r.ok||String(k.success)!=='true')throw Error(k.message||'HTTP '+r.status);
      form.hidden=true;xong.querySelector('span').textContent='Cảm ơn '+d['Họ và tên']+'. Your Hearths sẽ liên hệ qua số '+d['Số điện thoại']+' hoặc email '+d.email+'.';
      xong.hidden=false;xong.focus({preventScroll:true});form.reset();
    }catch(err){console.warn('Đăng ký chưa gửi được:',err.message);hong(d,'Chưa gửi được đăng ký. Thông tin bạn điền vẫn còn, hãy thử lại sau ít phút.')}
    finally{nut.disabled=false;nut.textContent='Gửi đăng ký'}
  });
  xong.querySelector('button').addEventListener('click',()=>{xong.hidden=true;form.hidden=false;o('ten').focus()});
})();
