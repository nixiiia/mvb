/* The optical skin has a variable-width bevel. The SVG underneath it
   sees the same cropped image and CSS scrim as the poster, never its text. */
(() => {
  'use strict';
  const cache = new Map();
  const clamp = value => Math.max(0, Math.min(1, value));
  const smooth = x => x*x*(3-2*x);
  window.mvbProfile = ({width:w, height:h, radius, kind, dpr}) => {
    if (!(w > 1 && h > 1 && radius > 0)) return null;
    if (!window.SVGFEDisplacementMapElement || !window.SVGFEImageElement) return null;
    const button = kind === 'action';
    const [band, pull, opacity] = kind === 'wave' ? [13,8.5,.94] :
      kind === 'rail' ? [10,7.5,1] :
      button ? [13,8.8,.97] : [16,11.5,.93];
    const r = Math.min(radius, w/2, h/2);
    const rim = Math.min(band, r*.88);
    const scale = 2 * pull * rim / band;
    const res = Math.min(dpr || 1, button ? 2 : 1.5, 1650/w);
    const W = Math.ceil(w*res), H = Math.ceil(h*res);
    const key = [w,h,r,W,H].join('/');
    const hit = cache.get(kind);
    if (hit?.key === key) return hit.value;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const map = ctx.createImageData(W,H), mask = ctx.createImageData(W,H);
    const m = map.data, a = mask.data;
    for (let y = 0; y < H; y++) {
      const dy = (y+.5)*h/H-h/2, qy = Math.abs(dy)-h/2+r;
      for (let x = 0; x < W; x++) {
        const dx = (x+.5)*w/W-w/2, qx = Math.abs(dx)-w/2+r;
        if (Math.max(qx,qy) < -r+rim-1) continue;
        const ax = Math.max(0,qx), ay = Math.max(0,qy);
        const len = Math.sqrt(ax*ax+ay*ay);
        const depth = r-len-Math.min(0,Math.max(qx,qy));
        const t = clamp(depth/rim), s = 1-smooth(t);
        const i = (y*W+x)*4;
        // Outside the visible edge extend the normal by one sample for antialiasing.
        const bend = s*(1-.24*t);
        m[i] = 127.5 - 127.5*bend*Math.sign(dx)*(len ? ax/len : 0);
        m[i+1] = 127.5 - 127.5*bend*Math.sign(dy)*(len ? ay/len : 0);
        m[i+3] = 255;
        a[i] = a[i+1] = a[i+2] = 255;
        a[i+3] = 255*opacity*s*clamp(depth*res+.5);
      }
    }
    ctx.putImageData(map,0,0);
    const normal = canvas.toDataURL();
    ctx.putImageData(mask,0,0);
    const value = {normal,rim:canvas.toDataURL(),scale};
    cache.set(kind,{key,value});
    return value;
  };

  function add(parent, tag, attrs) {
    const el = document.createElementNS('http://www.w3.org/2000/svg',tag);
    for (const [key,value] of Object.entries(attrs)) el.setAttribute(key,value);
    parent.append(el);
    return el;
  }
  // The three poster backgrounds use axis-aligned CSS gradients with percentage stops.
  // Project computed stops into the scene's coordinates, including mobile crops.
  function scrim(parent, area, style, id) {
    const layers = style.split(/,\s*(?=linear-gradient\()/).reverse();
    layers.forEach((layer, index) => {
      const stops = [...layer.matchAll(/(rgba?\([^)]+\))(?:\s+([\d.]+)%?)?/g)];
      if (stops.length < 2) return;
      const side = layer.match(/to (left|right|top|bottom)/)?.[1];
      const deg = side ? {top:0,right:90,bottom:180,left:270}[side]
        : Number(layer.match(/linear-gradient\((\d+)deg/)?.[1] ?? 180);
      const name = id+'-shade-'+index;
      const g = add(parent,'linearGradient',{id:name,x1:deg===270?1:0,y1:deg===0?1:0,
        x2:deg===90?1:0,y2:deg===180?1:0});
      let last = stops[0][1];
      stops.forEach(([,color,pct],i)=>{
        const parts = color.match(/[\d.]+/g).map(Number);
        const alpha = parts[3] ?? 1;
        if (alpha) last = color;
        const rgb = (alpha ? color : i ? last : stops[1][1]).match(/[\d.]+/g).slice(0,3);
        add(g,'stop',{offset:pct==null?i/(stops.length-1):Number(pct)/100,
          'stop-color':'rgb('+rgb.join(',')+')','stop-opacity':alpha});
      });
      add(parent,'rect',{...area,fill:'url(#'+name+')'});
    });
  }

  window.mvbScene = (parent, box, kind) => {
    const scene = document.querySelector('.poster-scene');
    const bounds = scene.getBoundingClientRect();
    const area = {x:bounds.x-box.x,y:bounds.y-box.y,width:bounds.width,height:bounds.height};
    const layer = add(parent,'g',{});
    const bg = getComputedStyle(scene).backgroundColor;
    add(layer,'rect',{...area,fill:bg==='rgba(0, 0, 0, 0)' ? getComputedStyle(scene.parentElement).backgroundColor : bg});
    let loaded = false;
    for (const img of scene.querySelectorAll(':scope > img')) {
      const b = img.getBoundingClientRect();
      if (!b.width || !img.naturalWidth) continue;
      const [px,py] = getComputedStyle(img).objectPosition.split(' ').map(v=>parseFloat(v)/100);
      const zoom = Math.max(b.width/img.naturalWidth,b.height/img.naturalHeight);
      const width = img.naturalWidth*zoom, height = img.naturalHeight*zoom;
      const crop = add(layer,'svg',{x:b.x-box.x,y:b.y-box.y,width:b.width,height:b.height,overflow:'hidden'});
      add(crop,'image',{href:img.currentSrc||img.src,x:(b.width-width)*px,y:(b.height-height)*py,
        width,height,preserveAspectRatio:'none'});
      if (img.classList.contains('scene-art')) {
        const shade = scene.querySelector('.scene-scrim');
        const shadeBox = shade.getBoundingClientRect();
        scrim(layer,{x:shadeBox.x-box.x,y:shadeBox.y-box.y,width:shadeBox.width,height:shadeBox.height},
          getComputedStyle(shade).backgroundImage,kind);
      }
      loaded = true;
    }
    // The inner control sees a softer, tinted version of the panel. Smooth
    // high-frequency detail along the wider desktop bevel by less than 2px.
    const nested = kind === 'action';
    if (nested || kind === 'event') {
      const id = 'under-'+kind;
      const filter = add(parent,'filter',{id,filterUnits:'userSpaceOnUse',x:-16,y:-16,
        width:box.width+32,height:box.height+32,'color-interpolation-filters':'sRGB'});
      add(filter,'feGaussianBlur',{stdDeviation:nested?1.9:box.width>740?1.1:.94,edgeMode:'duplicate'});
      layer.setAttribute('filter','url(#'+id+')');
      if (nested) add(parent,'rect',{...area,fill:getComputedStyle(document.querySelector('.poster-dock')).backgroundColor});
    }
    return loaded;
  };
})();
