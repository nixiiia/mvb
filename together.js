(() => {
  'use strict';
  const album = document.querySelector('.album');
  const reel = album.querySelector('.reel');
  const frames = [...album.querySelectorAll('.photo')];
  const viewer = document.querySelector('dialog.lightbox');
  const controls = album.querySelector('.scene-controls');
  const title = album.querySelector('.frame-name');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const meter = album.querySelector('.reel-meter');
  const stage = viewer.querySelector('.album-stage');
  const large = stage.querySelector('.viewer-image');
  let photoMotion;
  viewer.addEventListener('album:change', e => {
    const picture = frames[e.detail.index].querySelector('img');
    stage.style.setProperty('--photo-ratio',picture.getAttribute('height') / picture.getAttribute('width'));
    photoMotion?.cancel();
    if (!viewer.open || motion.matches || !large.animate) return;
    photoMotion = large.animate([{opacity:.25},{opacity:1}],{duration:320,easing:'ease-out'});
  });
  viewer.addEventListener('close', () => photoMotion?.cancel());
  frames.forEach(() => meter.append(document.createElement('i')));
  let index = 0, captionMotion;
  function display(i) {
    const old = frames[index];
    index = (i + frames.length) % frames.length;
    [...meter.children].forEach((mark,n) => mark.classList.toggle('selected',n === index));
    const active = frames[index];
    const wasFocused = document.activeElement?.matches('.photo-link');
    const animate = old !== active && !motion.matches && active.animate && reel.classList.contains('enhanced');
    // CSS interpolates from the current position if a swipe is interrupted.
    for (const frame of frames) frame.toggleAttribute('inert',frame !== active);
    const words = active.querySelector('figcaption').textContent.trim().split(/\s+/);
    const end = document.createElement('em');
    end.textContent = words.pop();
    title.replaceChildren(words.length ? words.join(' ') + ' ' : '', end);
    if (wasFocused) active.querySelector('a').focus({preventScroll:true});
    if (animate) {
      captionMotion?.cancel();
      captionMotion = title.animate([{opacity:.42,transform:'translateY(9px)'},{opacity:1,transform:'translateY(0)'}],
        {duration:390,easing:'cubic-bezier(.22,.74,.18,1)'});
    }
  }
  let iconPulse, wavePulse;
  function stopPulse() {
    iconPulse?.cancel();
    wavePulse?.cancel();
  }
  motion.addEventListener('change', () => {
    captionMotion?.cancel();
    photoMotion?.cancel();
    stopPulse();
  });

  // A compatibility click can arrive over the newly opened close button.
  // Ignore it until the first independent pointer press inside the dialog.
  let openingTap = false;
  viewer.addEventListener('pointerdown', () => { openingTap = false; }, true);
  viewer.addEventListener('click', e => {
    if (!openingTap || !e.detail) return;
    openingTap = false;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  viewer.addEventListener('close', () => { openingTap = false; });
  // Allow vertical page scroll and pinch zoom. A drag must not also open the photo.
  function swipe(el, step) {
    let start, swallow = false;
    let moving, incoming;
    function settle() {
      moving?.classList.remove('tracking');
      moving?.style.removeProperty('--drag');
      incoming?.classList.remove('preview-frame');
      incoming?.style.removeProperty('--peek');
      moving = incoming = null;
    }
    function cancel() {
      if (start) swallow = true;
      start = null;
      settle();
    }
    motion.addEventListener('change',cancel);
    window.addEventListener('blur',cancel);
    window.addEventListener('pagehide',cancel);
    viewer.addEventListener('close',cancel);
    el.addEventListener('pointerdown', e => {
      cancel();
      if (!e.isPrimary) return;
      swallow = false;
      start = e.pointerType !== 'mouse'
        ? {id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp,link:e.target.closest('.photo-link'),width:el.clientWidth} : null;
    });
    el.addEventListener('pointermove', e => {
      if (start?.id !== e.pointerId) return;
      const x = e.clientX-start.x, y = e.clientY-start.y;
      if (Math.hypot(x,y) >= 9) swallow = true;
      if (!swallow || motion.matches || !start.width) return;
      if (Math.abs(x) < 1.6*Math.abs(y)) return settle();
      const progress = Math.tanh(x/start.width*2.8);
      moving = el === large ? stage : frames[index];
      if (el !== large) {
        const preview = frames[(index+(x<0?1:-1)+frames.length)%frames.length];
        if (preview !== incoming) {
          incoming?.classList.remove('preview-frame');
          incoming?.style.removeProperty('--peek');
          incoming = preview;
          incoming.classList.add('preview-frame');
        }
        incoming.style.setProperty('--peek',(-Math.sign(x)*(1-Math.abs(progress))*9).toFixed(2)+'%');
      }
      moving.classList.add('tracking');
      moving.style.setProperty('--drag',(progress*(el === large?6:26)).toFixed(2)+'%');
    },{passive:true});
    el.addEventListener('pointercancel',cancel);
    el.addEventListener('pointerup', e => {
      if (!start || start.id !== e.pointerId) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      const {time,link} = start;
      start = null;
      settle();
      // Some engines suppress the next native click immediately after a swipe.
      // Only enhance a short, stationary tap. Keep native zoom, long press and cancellation.
      if (!swallow && link && typeof viewer.showModal === 'function' && !viewer.open &&
          e.timeStamp - time < 420 && Math.hypot(dx,dy) < 9 &&
          link.contains(document.elementFromPoint(e.clientX,e.clientY))) {
        swallow = true;
        openingTap = true;
        link.click();
        return;
      }
      if (Math.hypot(dx,dy) >= 9) swallow = true;
      if (Math.abs(dx) < 40 || Math.abs(dx) < 1.6 * Math.abs(dy)) return;
      swallow = true;
      step(dx < 0 ? 1 : -1);
    });
    el.addEventListener('click', e => {
      if (swallow && e.detail) {
        e.preventDefault();
        e.stopImmediatePropagation();
        swallow = false;
      }
    },true);
  }
  if (frames.length) {
    display(0);
    reel.classList.add('enhanced');
    viewer.addEventListener('album:closed', e => display(e.detail.index));
    if (frames.length > 1) {
      controls.hidden = false;
      controls.querySelector('.step-back').addEventListener('click', () => display(index-1));
      controls.querySelector('.step-forward').addEventListener('click', () => display(index+1));
      reel.addEventListener('keydown', e => {
        if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
        if (!['ArrowLeft','ArrowRight'].includes(e.key)) return;
        e.preventDefault();
        display(index + (e.key === 'ArrowLeft' ? -1 : 1));
      });
      swipe(reel.querySelector('.photos'), step => display(index+step));
      swipe(viewer.querySelector('.viewer-image'), step => {
        viewer.dispatchEvent(new CustomEvent('album:select', {detail:{index:Number(viewer.dataset.photoIndex)+step}}));
      });
    }
  }

  const program = document.querySelector('.program');
  const graphic = program.querySelector('.note-glass');
  let lastIcon;
  function reflectSelection() {
    const chosen = program.querySelector('details[open] summary use');
    const name = chosen?.getAttribute('href') || '#symbol-star';
    if (lastIcon === name) return;
    lastIcon = name;
    graphic.querySelector('.icon use').setAttribute('href',name);
    stopPulse();
    if (motion.matches || !graphic.animate) return;
    iconPulse = graphic.querySelector('.icon').animate([{transform:'scale(.9)'},{transform:'scale(1.05)',offset:.55},{transform:'scale(1)'}],
      {duration:440,easing:'ease-out'});
    wavePulse = program.querySelector('#voice').animate([{transform:'scaleY(.55)'},{transform:'scaleY(1)'}],
      {duration:640,easing:'cubic-bezier(.2,1.42,.32,1)'});
  }
  program.querySelectorAll('.fold').forEach(item => item.addEventListener('toggle', reflectSelection));
  reflectSelection();

  const share = document.querySelector('.share');
  const status = document.querySelector('.share-status');
  const copy = document.querySelector('.manual-copy');
  const field = copy.querySelector('textarea');
  share.hidden = false;
  share.addEventListener('click', async () => {
    if (share.disabled) return;
    status.textContent = '';
    copy.hidden = true;
    const topic = document.querySelector('#event-title').textContent.replace(/\s+/g,' ').trim();
    const when = document.querySelector('.dock-date time').textContent;
    const where = [...document.querySelectorAll('.dock-place small,.dock-place strong')].map(n => n.textContent).join(', ');
    const demo = !!document.querySelector('.demo-note');
    const url = location.protocol === 'https:' && !demo ? location.origin + location.pathname :
      document.querySelector('.poster-channel').href;
    const text = [(demo ? 'Демонстрационный пример. Дата и место условные.\n' : '') +
      'Пойдём вместе на молодёжное богослужение МЦХ?', '«'+topic+'»', when+' МСК',where,url].join('\n');
    if (navigator.share) {
      share.disabled = true;
      try { await navigator.share({text}); return; }
      catch (error) {
        if (error.name === 'AbortError') return;
        field.value = text;
        copy.hidden = false;
        field.focus();
        field.select();
        return;
      } finally { share.disabled = false; }
    }
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = 'Приглашение скопировано';
    } catch {
      field.value = text;
      copy.hidden = false;
      field.focus();
      field.select();
    }
  });
})();
