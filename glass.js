/* The optical layers contain the scene only. Text and targets remain native HTML. */
(() => {
  'use strict';
  const root = document.documentElement;
  const sheet = document.querySelector('.poster-sheet');
  const dock = sheet.querySelector('.poster-dock');
  if (dock.dataset.initialized) return;
  dock.dataset.initialized = 'true';
  const action = dock.querySelector('.poster-cta');
  const optics = [
    {svg:dock.querySelector('.dock-optics'), host:dock, kind:'event'},
    {svg:action.querySelector('.action-optics'), host:action, kind:'action'}
  ];
  const photos = [...sheet.querySelectorAll('.poster-scene > img')];
  const scrim = sheet.querySelector('.scene-scrim');
  const transparency = matchMedia('(prefers-reduced-transparency: reduce)');
  const forced = matchMedia('(forced-colors: active)');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const control = document.getElementById('clear-lenses');
  const namespace = 'http://www.w3.org/2000/svg';
  let preference, pending, needsRestFrame = false;
  // Both demo formats start with the material from the template. A real
  // announcement has no preset and follows the OS until a visitor chooses.
  const preset = root.dataset.glass;
  try {
    const saved = sessionStorage.getItem('mvb-lens-material');
    if (saved === 'solid' || saved === 'clear') preference = saved;
  } catch {}
  if (new URLSearchParams(location.search).get('view') === 'glass') preference = 'clear';

  function node(name, attrs, parent) {
    const element = document.createElementNS(namespace, name);
    for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
    parent?.append(element);
    return element;
  }
  function clear(surface) {
    surface.svg.replaceChildren();
    surface.geometry = '';
  }

  function renderSurface(surface) {
    const {svg, host, kind} = surface;
    const box = svg.getBoundingClientRect();
    const {width, height} = box;
    if (width < 2 || height < 2 || !window.mvbProfile || !window.mvbScene) return clear(surface);
    const dpr = window.devicePixelRatio || 1;
    const radius = Math.min(parseFloat(getComputedStyle(host).borderTopLeftRadius), height/2, width/2);
    const visible = photos.filter(img => img.naturalWidth && img.getBoundingClientRect().width);
    if (!visible.length) return clear(surface);
    const relative = el => {
      const rect = el.getBoundingClientRect();
      return [rect.x - box.x, rect.y - box.y, rect.width, rect.height];
    };
    const key = JSON.stringify([width, height, radius, dpr, root.dataset.direction,
      relative(scrim), relative(scrim.parentElement), getComputedStyle(scrim.parentElement).backgroundColor,
      getComputedStyle(sheet).backgroundColor, getComputedStyle(scrim).backgroundImage, getComputedStyle(dock).backgroundColor,
      visible.map(img => [img.currentSrc || img.src, relative(img), getComputedStyle(img).objectPosition])]);
    if (key === surface.geometry) return;
    const maps = window.mvbProfile({width, height, radius, kind, dpr});
    if (!maps?.normal || !maps.rim || !Number.isFinite(maps.scale)) return clear(surface);
    const defs = node('defs', {});
    const pad = Math.ceil(Math.abs(maps.scale)/2) + 2;
    const filter = node('filter', {id:kind+'-bend', filterUnits:'userSpaceOnUse', x:-pad, y:-pad,
      width:width+pad*2, height:height+pad*2, 'color-interpolation-filters':'sRGB'}, defs);
    const rect = {x:0, y:0, width, height};
    node('feImage', {...rect, href:maps.normal, preserveAspectRatio:'none', result:'normal'}, filter);
    node('feDisplacementMap', {in:'SourceGraphic', in2:'normal', scale:maps.scale, xChannelSelector:'R', yChannelSelector:'G'}, filter);
    const mask = node('mask', {...rect, id:kind+'-rim', maskUnits:'userSpaceOnUse'}, defs);
    node('image', {...rect, href:maps.rim, preserveAspectRatio:'none'}, mask);
    const rim = node('g', {mask:'url(#'+kind+'-rim)'});
    const refracted = node('g', {filter:'url(#'+kind+'-bend)'}, rim);
    if (window.mvbScene(refracted, box, kind) === false || !refracted.childElementCount) return clear(surface);
    svg.setAttribute('viewBox', [0,0,width,height].join(' '));
    svg.replaceChildren(defs, rim);
    surface.geometry = key;
  }

  function redraw() {
    pending = 0;
    for (const surface of optics) {
      if (root.dataset.glass === 'solid' || forced.matches) clear(surface);
      else if (surface.host === action && (frame || scale !== 1)) {
        // Fonts, observers or a delayed photo may fire during a press. A scaled
        // DOMRect would cache the wrong crop until the next viewport resize.
        needsRestFrame = true;
      }
      else {
        try { renderSurface(surface); }
        catch { clear(surface); } // CSS remains readable if canvas or image access is denied.
      }
    }
  }
  function schedule() {
    if (!pending) pending = requestAnimationFrame(redraw);
  }
  function flushDeferred() {
    if (!needsRestFrame) return;
    needsRestFrame = false;
    schedule();
  }

  // One spring for the whole action. Never rasterise its bevel while pressing it.
  let pointer = null, frame = 0, last = 0, scale = 1, velocity = 0, target = 1;
  function step(time) {
    const dt = (last ? Math.min(time - last, 32) : 16) / 2000;
    last = time;
    for (let i = 0; i < 2; i++) {
      velocity += (520 * (target - scale) - 28.3 * velocity) * dt;
      scale += velocity * dt;
    }
    if (Math.abs(target - scale) < .0002 && Math.abs(velocity) < .002) {
      scale = target;
      frame = last = velocity = 0;
    } else frame = requestAnimationFrame(step);
    action.style.transform = scale === 1 ? '' : 'scale(' + scale.toFixed(5) + ')';
    if (!frame && scale === 1) flushDeferred();
  }
  function spring(to) {
    target = to;
    if (!motion.matches && !frame && target !== scale) frame = requestAnimationFrame(step);
  }
  function light(host, event) {
    if (motion.matches || root.dataset.glass === 'solid') return;
    const box = host.getBoundingClientRect();
    host.style.setProperty('--light-x', Math.max(0, Math.min(100, (event.clientX-box.left)/box.width*100)) + '%');
    host.style.setProperty('--light-y', Math.max(0, Math.min(100, (event.clientY-box.top)/box.height*100)) + '%');
  }
  function rest(host) {
    host.style.removeProperty('--light-x');
    host.style.removeProperty('--light-y');
  }
  function release(event) {
    if (event.pointerId !== pointer) return;
    pointer = null;
    action.classList.remove('is-pressed');
    rest(action);
    spring(1);
  }
  function reset() {
    pointer = null;
    cancelAnimationFrame(frame);
    frame = last = velocity = 0;
    target = scale = 1;
    action.style.transform = '';
    action.classList.remove('is-pressed');
    rest(action);
    rest(dock);
    flushDeferred();
  }
  action.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary || pointer !== null) return;
    pointer = event.pointerId;
    rest(dock);
    light(action, event);
    action.classList.add('is-pressed');
    spring(.97);
  });
  action.addEventListener('pointermove', event => {
    if (event.pointerId === pointer || (event.pointerType === 'mouse' && pointer === null)) light(action, event);
  });
  action.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse') release(event);
    rest(action);
  });
  // Native touch capture preserves link activation and vertical page scrolling.
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  action.addEventListener('lostpointercapture', release);
  dock.addEventListener('pointermove', event => {
    if (pointer !== null || action.contains(event.target)) rest(dock);
    else if (event.pointerType === 'mouse') light(dock, event);
  });
  dock.addEventListener('pointerleave', () => rest(dock));
  window.addEventListener('blur', reset);
  window.addEventListener('pagehide', reset);
  document.addEventListener('visibilitychange', reset);
  motion.addEventListener('change', reset);

  function applyMaterial() {
    reset();
    root.dataset.glass = forced.matches ? 'solid' : preference || preset || (transparency.matches ? 'solid' : 'clear');
    control.checked = root.dataset.glass === 'clear';
    control.disabled = forced.matches;
    document.dispatchEvent(new Event('mvb:material'));
    schedule();
  }
  control.closest('.appearance').hidden = false;
  control.addEventListener('change', () => {
    preference = control.checked ? 'clear' : 'solid';
    try {
      sessionStorage.setItem('mvb-lens-material', preference);
      const url = new URL(location.href);
      url.searchParams.delete('view');
      history.replaceState(null, '', url);
    } catch {}
    applyMaterial();
  });
  transparency.addEventListener('change', applyMaterial);
  forced.addEventListener('change', applyMaterial);
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(schedule);
    [dock, action, sheet, ...photos].forEach(el => observer.observe(el));
  }
  window.addEventListener('resize', () => { reset(); schedule(); });
  photos.forEach(img => {
    img.addEventListener('load', schedule);
    img.addEventListener('error', schedule);
  });
  document.addEventListener('mvb:tint', () => {
    // Let the tone settle before sampling the nested button again.
    schedule();
  });
  dock.addEventListener('transitionend', e => {
    if (e.target === dock && e.propertyName === 'background-color') schedule();
  });
  document.fonts?.ready.then(schedule);
  applyMaterial();
})();
