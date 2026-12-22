/* Rounded-rectangle normals with a quiet center. One reusable raster per size.
   The label is always drawn after the filtered backdrop. */
(() => {
 const ns='http://www.w3.org/2000/svg',defs=document.getElementById('filters');
 const supported=window.SVGFEDisplacementMapElement && /Chrome|Chromium|Edg\//.test(navigator.userAgent) &&
   CSS.supports('backdrop-filter','url("#x")') && window.ResizeObserver;
 const cache=new Map(), pending=new Set();
 let serial=0,frame=0;
 const add=(inNode,tag,attrs)=>{
   const el=document.createElementNS(ns,tag);
   Object.entries(attrs).forEach(([k,v])=>el.setAttribute(k,v));inNode.append(el);return el;
 };
 function profile(w,h,r){
   const canvas=document.createElement('canvas'),factor=Math.min(1.75,devicePixelRatio||1,2000/w);
   const W=canvas.width=Math.round(w*factor),H=canvas.height=Math.round(h*factor);
   const context=canvas.getContext('2d');if(!context)return;
   const image=context.createImageData(W,H),data=image.data;
   const band=Math.min(r*.72,w>300?16:13);
   for(let row=0;row<H;row++){
     const y=(row+.5)*h/H-h/2, dy=Math.abs(y)-h/2+r;
     for(let col=0;col<W;col++){
       const x=(col+.5)*w/W-w/2,dx=Math.abs(x)-w/2+r,i=4*(row*W+col);
       data[i]=data[i+1]=128; data[i+3]=255;
       if(Math.max(dx,dy)<r-band-1)continue;
       const mx=Math.max(0,dx),my=Math.max(0,dy),len=Math.hypot(mx,my);
       if(!len)continue;
       const t=Math.min(1,Math.max(0,(r-len)/band));
       const f=(1-t*t*(3-2*t))*(1-.22*t);
       data[i]=127.5-127.5*f*mx/len*Math.sign(x);
       data[i+1]=127.5-127.5*f*my/len*Math.sign(y);
     }
   }
   context.putImageData(image,0,0);
   const id='refraction-'+ ++serial;
   const node=add(defs,'filter',{id,x:0,y:0,width:w,height:h,filterUnits:'userSpaceOnUse','color-interpolation-filters':'sRGB'});
   add(node,'feGaussianBlur',{in:'SourceGraphic',stdDeviation:1.8,edgeMode:'duplicate',result:'scene'});
   add(node,'feImage',{href:canvas.toDataURL(),width:w,height:h,preserveAspectRatio:'none',result:'normals'});
   add(node,'feDisplacementMap',{in:'scene',in2:'normals',scale:band*1.56,xChannelSelector:'R',yChannelSelector:'G'});
   return node;
 }
 function update(){
   frame=0;
   const sizes=[...pending].map(el=>[el,el.offsetWidth,el.offsetHeight,parseFloat(getComputedStyle(el).borderTopLeftRadius)]);
   pending.clear();
   for(const [el,w,h,rad] of sizes){
     if(w<5||h<5||w>2000||h>210){el.style.removeProperty('--optic');continue}
     const r=Math.min(w/2,h/2,rad),key=[w,h,r].join('/');
     if(!cache.has(key))cache.set(key,profile(w,h,r));
     const node=cache.get(key);if(!node)continue;
     el.style.setProperty('--optic','url("#'+node.id+'") saturate(1.45)');
   }
   if(cache.size>35){
     const uses=new Set([...document.querySelectorAll('.glass')].map(el=>el.style.getPropertyValue('--optic')));
     for(const [key,node] of cache)if(node&&![...uses].some(v=>v.includes('"#'+node.id+'"'))){node.remove();cache.delete(key)}
   }
 }
 const observer=supported?new ResizeObserver(entries=>{
   for(const entry of entries)pending.add(entry.target);
   if(!frame)frame=requestAnimationFrame(update);
 }):null;
 for(const el of document.querySelectorAll('.glass')){
   observer?.observe(el);
   el.addEventListener('pointermove',ev=>{
     if(ev.pointerType!=='mouse')return;
     const b=el.getBoundingClientRect();
     el.style.setProperty('--x',Math.round(ev.clientX-b.left)+'px');
     el.style.setProperty('--y',Math.round(ev.clientY-b.top-20)+'px');
   });
   el.addEventListener('pointerleave',()=>{el.style.removeProperty('--x');el.style.removeProperty('--y')});
 }
})();
