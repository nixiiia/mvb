(() => {
 'use strict';
 const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)];
 const root=document.documentElement,cfg=JSON.parse($('#event').textContent);
 const dialog=$('dialog');
 const covers={light:'assets/light.png',presence:$('#lead-photo').src};
 const chapters=all('[data-step]');
 let step=0,picture=0;
 const wrap=(n,length)=>((n%length)+length)%length;
 function swipe(el,fn){
   let start;
   el.addEventListener('touchstart',e=>{
     start=e.touches.length===1&&!e.target.closest('button,a')?e.touches[0]:null;
   },{passive:true});
   el.addEventListener('touchmove',e=>{if(e.touches.length!==1)start=null},{passive:true});
   el.addEventListener('touchcancel',()=>start=null);
   el.addEventListener('touchend',e=>{
     if(!start)return;
     const dx=e.changedTouches[0].clientX-start.clientX,dy=e.changedTouches[0].clientY-start.clientY;
     if(Math.abs(dx)>52&&Math.abs(dy)<Math.abs(dx)*.55)fn(dx<0?1:-1);
     start=null;
   },{passive:true});
 }

 function program(n){
   step=wrap(n,chapters.length);
   $('.segment').dataset.stepView=step;
   const [,name,body]=cfg.program[step], img=$('.segment img');
   const photo=[cfg.photos[1],{src:covers.presence,alt:'Руки, поднятые в молитве'},cfg.photos[2],null,{src:covers.light,alt:'Друзья общаются после встречи'}][step];
   img.hidden=!photo;
   $('.cup').toggleAttribute('hidden',!!photo);
   if(photo){img.src=photo.src;img.alt=photo.alt}
   $('.source').textContent=!photo?'':photo.caption?'Из архива МВБ':'Иллюстрация ИИ';
   $('.segment-text small').textContent=name;
   $('.segment-text p').textContent=body;
   chapters.forEach((btn,i)=>btn.setAttribute('aria-pressed',String(i===step)));
 }
 program(0);
 chapters.forEach((b,i)=>b.onclick=()=>program(i));
 all('[data-part]').forEach(btn=>btn.onclick=()=>program(step+Number(btn.dataset.part)));
 swipe($('.segment'),d=>program(step+d));
 function renderArchive(n){
   picture=wrap(n,cfg.photos.length);
   const photo=cfg.photos[picture],img=$('#archive img');
   img.src=photo.src;img.alt=photo.alt;$('#dialog-title').textContent=photo.caption;
 }
 const names={'come':'Хочу прийти','invite':'Позвать друга','menu-panel':'МВБ','info-panel':'О демоверсии','archive':'Жизнь МВБ'};
 function open(id){
   Object.keys(names).forEach(key=>document.getElementById(key).hidden=id!==key);
   $('#dialog-title').textContent=names[id];
   $('.copy-status').textContent='';
   if(!dialog.open)dialog.showModal();
   dialog.scrollTop=0;
   $('.close').focus({preventScroll:true});
 }
 for(const link of all('.primary a')){
   const item=link.cloneNode(true);item.onclick=()=>dialog.close();$('.menu').append(item);
 }
 for(const sel of ['.church-links','.socials'])$('.directory').append($('footer '+sel).cloneNode(true));
 all('[data-open]').forEach(btn=>btn.onclick=()=>open(btn.dataset.open));
 $('.close').onclick=()=>dialog.close();
 dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
 all('[data-archive]').forEach((b,i)=>b.onclick=()=>{open('archive');renderArchive(i)});
 all('[data-full]').forEach(btn=>btn.onclick=()=>renderArchive(picture+Number(btn.dataset.full)));
 swipe($('#archive'),d=>renderArchive(picture+d));
 dialog.addEventListener('keydown',e=>{
   if(!$('#archive').hidden&&['ArrowRight','ArrowLeft'].includes(e.key))renderArchive(picture+(e.key==='ArrowRight'?1:-1));
 });
 $('.copy').onclick=async()=>{
   const txt=$('#invite textarea');let ok=false;
   try{await navigator.clipboard.writeText(txt.value);ok=true}
   catch{txt.focus();txt.select();try{ok=document.execCommand('copy')}catch{}}
   $('.copy-status').textContent=ok?'Приглашение скопировано':'Текст выделен. Выбери «Копировать».';
 };
 const clean=s=>s.replace(/[\\;,]/g,c=>'\\'+c).replace(/[\r\n]+/g,'\\n');
 const date=s=>new Date(s).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
 const calendar=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//MVB//Preview//RU','BEGIN:VEVENT',
   'UID:mvb-demo-'+date(cfg.datetime)+'@example.invalid','DTSTAMP:'+date(cfg.datetime),'DTSTART:'+date(cfg.datetime),
   'SUMMARY:Пример МВБ · '+clean(cfg.theme),'LOCATION:'+clean(cfg.city+', '+cfg.street),
   'DESCRIPTION:Демоверсия. Проверь дату в канале '+cfg.telegram,'TRANSP:TRANSPARENT','END:VEVENT','END:VCALENDAR',''].join('\r\n');
 $('.calendar').href='data:text/calendar;charset=utf-8,'+encodeURIComponent(calendar);
 const material=$('.material input');
 material.onchange=()=>root.dataset.material=material.checked?'glass':'solid';
 const float=$('.float'),topAction=$('.actions .cta'),faqAction=$('#faq .cta');
 function updateFloat(){
   float.hidden=[topAction,faqAction].some(button=>{
     const r=button.getBoundingClientRect();
     return Math.min(r.bottom,innerHeight)-Math.max(r.top,0)>=r.height*.5;
   });
 }
 const follow=new IntersectionObserver(updateFloat,{threshold:[0,.5,1]});
 follow.observe(topAction); follow.observe(faqAction);
 updateFloat();
})();
