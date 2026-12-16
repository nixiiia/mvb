(() => {
  'use strict';
  const root = document.documentElement;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const forced = matchMedia('(forced-colors: active)');
  const tint = document.querySelector('#tint');
  const value = document.querySelector('#tint-value');
  const solid = () => root.dataset.glass === 'solid' || forced.matches;
  try {
    const stored = sessionStorage.getItem('mvb-tint');
    if (stored !== null) tint.value = stored;
  } catch {}
  function updateTint() {
    value.value = tint.value + '%';
    root.style.setProperty('--density', tint.valueAsNumber / 100);
    tint.setAttribute('aria-valuetext', value.value);
  }
  tint.addEventListener('input',updateTint);
  tint.addEventListener('change',() => {
    try { sessionStorage.setItem('mvb-tint',tint.value); } catch {}
    document.dispatchEvent(new Event('mvb:tint'));
  });
  updateTint();

  // The centre of the disk and the centre of the wave share a coordinate system.
  // Copy only the visible strip. The icon is separate from the displacement map.
  const orb = document.querySelector('.note-glass');
  const waves = document.querySelector('.waves');
  const shell = orb.querySelector('.wave-optics');
  orb.append(shell);
  const ns = 'http://www.w3.org/2000/svg';
  function add(parent, tag, attrs) {
    const node = document.createElementNS(ns,tag);
    Object.entries(attrs).forEach(([k,v]) => node.setAttribute(k,v));
    parent.appendChild(node);
    return node;
  }
  let waveFrame = 0, geometry = '';
  function drawWave() {
    waveFrame = 0;
    if (solid() || !window.mvbProfile) {
      shell.replaceChildren();
      geometry = '';
      return;
    }
    const w = orb.clientWidth, h = orb.clientHeight;
    const sourceWidth = waves.clientWidth, sourceHeight = waves.clientHeight;
    const dpr = Math.min(devicePixelRatio,2);
    const key = [w,h,sourceWidth,sourceHeight,dpr].join(':');
    if (!w || !h || !sourceWidth || key === geometry) return;
    try {
      const profile = window.mvbProfile({width:w,height:h,radius:w/2,kind:'wave',dpr});
      if (!profile) return;
      const surface = document.createDocumentFragment();
      const defs = add(surface,'defs',{});
      const region = {x:0,y:0,width:w,height:h};
      const filter = add(defs,'filter',{id:'wave-bend',filterUnits:'userSpaceOnUse',
        x:-18,y:-18,width:w+36,height:h+36,'color-interpolation-filters':'sRGB'});
      add(filter,'feImage',{...region,href:profile.normal,preserveAspectRatio:'none',result:'normal'});
      add(filter,'feDisplacementMap',{in:'SourceGraphic',in2:'normal',scale:profile.scale,xChannelSelector:'R',yChannelSelector:'G'});
      const mask = add(defs,'mask',{id:'wave-edge',maskUnits:'userSpaceOnUse',...region});
      add(mask,'image',{...region,href:profile.rim,preserveAspectRatio:'none'});
      const edge = add(surface,'g',{mask:'url(#wave-edge)'});
      const refract = add(edge,'g',{filter:'url(#wave-bend)'});
      const viewport = add(refract,'svg',{x:(w-sourceWidth)/2,y:(h-sourceHeight)/2,width:sourceWidth,
        height:sourceHeight,viewBox:'0 0 520 196',overflow:'visible'});
      add(viewport,'use',{href:'#voice'});
      shell.setAttribute('viewBox','0 0 '+w+' '+h);
      shell.replaceChildren(surface);
      geometry = key;
    } catch { shell.replaceChildren(); geometry = ''; }
  }
  function scheduleWave() {
    if (!waveFrame) waveFrame = requestAnimationFrame(drawWave);
  }
  if (window.ResizeObserver) {
    const sizes = new ResizeObserver(scheduleWave);
    sizes.observe(orb);
    sizes.observe(waves);
  } else window.addEventListener('resize',scheduleWave);

  // Only small, stable controls sample the live page. Merge a sharp bent edge
  // over the diffused centre. The text is outside the filter's input.
  const rail = document.querySelector('.desktop-nav');
  const optics = [rail, document.querySelector('.site-menu > summary'),
    document.querySelector('.scene-controls'), document.querySelector('.invitation a')];
  const bank = add(document.body,'svg',{width:0,height:0,'aria-hidden':true,style:'position:absolute;inset:0;pointer-events:none'});
  let opticsFrame;
  function drawOptics() {
    opticsFrame = 0;
    optics.forEach((host,i) => {
      const id = 'flow-lens-'+i;
      const previous = bank.querySelector('#'+id);
      const w = host.offsetWidth, h = host.offsetHeight;
      const key = [w,h,devicePixelRatio].join(':');
      // Safari can parse url() without applying the displacement to the backdrop.
      // Keep CSS blur there and use SVG on known backgrounds (poster and album).
      const enabled = !solid() && w && h && window.mvbProfile &&
        /Chrom(?:e|ium)\//.test(navigator.userAgent) && CSS.supports('backdrop-filter','url(#lens)');
      if (enabled && previous?.dataset.size === key) return;
      host.style.removeProperty('backdrop-filter');
      previous?.remove();
      if (!enabled) return;
      try {
        const map = window.mvbProfile({width:w,height:h,radius:h/2,kind:'rail',dpr:devicePixelRatio});
        if (!map) return;
        const rect = {x:0,y:0,width:w,height:h};
        const f = add(bank,'filter',{id,...rect,'data-size':key,filterUnits:'userSpaceOnUse','color-interpolation-filters':'sRGB'});
        add(f,'feGaussianBlur',{in:'SourceGraphic',stdDeviation:8,edgeMode:'duplicate',result:'soft'});
        add(f,'feImage',{...rect,href:map.normal,preserveAspectRatio:'none',result:'field'});
        add(f,'feDisplacementMap',{in:'SourceGraphic',in2:'field',xChannelSelector:'R',yChannelSelector:'G',scale:map.scale,result:'bent'});
        add(f,'feImage',{...rect,href:map.rim,preserveAspectRatio:'none',result:'edge'});
        add(f,'feComposite',{in:'bent',in2:'edge',operator:'in',result:'rim'});
        add(f,'feComposite',{in:'rim',in2:'soft',operator:'over'});
        host.style.backdropFilter = 'url(#'+id+') saturate(145%)';
      } catch { bank.querySelector('#'+id)?.remove(); }
    });
  }
  function scheduleOptics() {
    if (!opticsFrame) opticsFrame = requestAnimationFrame(drawOptics);
  }
  if (window.ResizeObserver) {
    const observer = new ResizeObserver(scheduleOptics);
    optics.forEach(host => observer.observe(host));
  }
  window.addEventListener('resize',scheduleOptics);

  // A passing reflection leans with scroll speed and settles through CSS.
  const header = document.querySelector('.masthead');
  let prevY = scrollY, prevTime = 0, driftFrame, settle;
  function stopDrift() {
    clearTimeout(settle);
    cancelAnimationFrame(driftFrame);
    driftFrame = prevTime = 0;
    header.style.removeProperty('--drift');
  }
  function drift(now) {
    driftFrame = 0;
    const speed = (scrollY-prevY)/Math.max(16,now-prevTime);
    prevY = scrollY;
    prevTime = now;
    header.style.setProperty('--drift',Math.round(32*Math.tanh(speed*.55))+'%');
    clearTimeout(settle);
    settle = setTimeout(stopDrift,110);
  }
  window.addEventListener('scroll',() => {
    if (motion.matches || solid() || document.hidden) return;
    if (!prevTime) { prevY = scrollY; prevTime = performance.now(); }
    if (!driftFrame) driftFrame = requestAnimationFrame(drift);
  },{passive:true});

  // Reflections follow the input. Interpolate on the compositor where possible.
  const surfaces = '.sheen,.zoom,.menu-panel,.fold,.show-map,.lightbox';
  let pointerHost, pressHost, lightFrame, lastX, lastY;
  function illuminate() {
    lightFrame = 0;
    if (!pointerHost) return;
    const rect = pointerHost.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const percent = n => Math.round(Math.min(1,Math.max(0,n))*100)+'%';
    pointerHost.style.setProperty('--shine-x',percent((lastX-rect.left)/rect.width));
    pointerHost.style.setProperty('--shine-y',percent((lastY-rect.top)/rect.height));
  }
  function clearLight() {
    if (!pointerHost) return;
    pointerHost.style.removeProperty('--shine-x');
    pointerHost.style.removeProperty('--shine-y');
    pointerHost = null;
  }
  function follow(e) {
    if (motion.matches || solid() || !e.isPrimary) return;
    const hit = e.target.closest(surfaces);
    if (pointerHost !== hit) clearLight();
    if (!hit) return;
    pointerHost = hit;
    lastX = e.clientX;
    lastY = e.clientY;
    if (!lightFrame) lightFrame = requestAnimationFrame(illuminate);
  }
  function release() {
    pressHost?.classList.remove('pressed-glass');
    pressHost = null;
  }
  function reset() {
    stopDrift();
    release();
    clearLight();
    if (lightFrame) cancelAnimationFrame(lightFrame);
    lightFrame = 0;
  }
  document.addEventListener('pointermove',follow,{passive:true});
  document.addEventListener('pointerdown',e => {
    if (!e.isPrimary || e.button !== 0 || motion.matches || solid()) return;
    release();
    follow(e);
    pressHost = e.target.closest('button.sheen,a.sheen:not(.poster-cta),.site-menu > summary,.fold summary,.photo-link .zoom');
    pressHost?.classList.add('pressed-glass');
  },{passive:true});
  document.addEventListener('pointerup',e => {
    if (e.isPrimary) { release(); if (e.pointerType !== 'mouse') clearLight(); }
  },{passive:true});
  document.addEventListener('pointercancel',reset);
  document.documentElement.addEventListener('pointerleave',reset);
  window.addEventListener('blur',reset);
  window.addEventListener('pagehide',reset);
  document.addEventListener('visibilitychange',reset);
  function changeMaterial() {
    reset();
    tint.closest('.density').hidden = solid();
    scheduleOptics();
    scheduleWave();
  }
  document.addEventListener('mvb:material',changeMaterial);
  motion.addEventListener('change',reset);
  forced.addEventListener('change',changeMaterial);
  changeMaterial();
})();
