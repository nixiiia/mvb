(() => {
  'use strict';
  const header = document.querySelector('.masthead');
  const bar = header.querySelector('.desktop-nav');
  const links = Array.from(bar.querySelectorAll('a'));
  const sections = links.map(link => document.querySelector(link.hash));
  const where = header.querySelector('.where');
  const place = document.querySelector('#place');
  const floatingChannel = header.querySelector('.fixed-channel');
  const photosArea = document.querySelector('.album');
  const invitation = document.querySelector('.welcome');
  const cursor = document.createElement('span');
  cursor.className = 'cursor-glass';
  cursor.setAttribute('aria-hidden','true');
  bar.prepend(cursor);
  const mobileLinks = Array.from(header.querySelectorAll('.mobile-section-links a'));
  let current = bar.querySelector('[aria-current]'), frame;
  function highlight(item) {
    cursor.hidden = !item;
    if (!item) return;
    cursor.style.transform = 'translateX(' + item.offsetLeft + 'px)';
    cursor.style.width = item.offsetWidth + 'px';
    bar.classList.add('ready');
  }
  function refresh() {
    frame = 0;
    header.classList.toggle('scrolled', scrollY > 28);
    const cutoff = Math.max(110, innerHeight * .28);
    const hideChannel = photosArea.getBoundingClientRect().bottom > cutoff ||
      invitation.getBoundingClientRect().top < innerHeight * .8;
    if (floatingChannel.hidden !== hideChannel) floatingChannel.hidden = hideChannel;
    let next = links[0];
    sections.forEach((section, index) => {
      if (section.getBoundingClientRect().top <= cutoff) next = links[index];
    });
    if (place.getBoundingClientRect().top <= cutoff ||
        scrollY + innerHeight >= document.documentElement.scrollHeight - 2) next = where;
    if (current !== next) {
      current?.removeAttribute('aria-current');
      current = next;
      current.setAttribute('aria-current', 'location');
      for (const link of mobileLinks) {
        if (link.hash === current.hash) link.setAttribute('aria-current','location');
        else link.removeAttribute('aria-current');
      }
    }
    highlight(current === where ? null : current);
  }
  function requestRefresh() {
    if (!frame) frame = requestAnimationFrame(refresh);
  }
  window.addEventListener('resize', requestRefresh);
  window.addEventListener('scroll', requestRefresh, {passive:true});
  if (document.fonts) document.fonts.ready.then(requestRefresh);
  if ('ResizeObserver' in window) new ResizeObserver(requestRefresh).observe(document.body);
  refresh();

  // The map is optional. Directions remain an ordinary link, even offline or without scripts.
  const mapButton = document.querySelector('.show-map');
  const map = document.querySelector('.map-frame iframe');
  mapButton.hidden = false;
  mapButton.addEventListener('click', () => {
    if (map.hidden) {
      map.src = map.dataset.src;
      map.hidden = false;
      mapButton.textContent = 'Закрыть карту';
    } else {
      map.hidden = true;
      map.removeAttribute('src');
      mapButton.textContent = 'Показать карту';
    }
    mapButton.setAttribute('aria-expanded', String(!map.hidden));
    map.parentElement.classList.toggle('is-loaded', !map.hidden);
    if (!map.hidden) map.parentElement.scrollIntoView({block:'nearest',behavior:'auto'});
  });

  const menu = document.getElementById('site-menu');
  const menuTrigger = menu.querySelector('summary');
  const churchLinks = menu.querySelector('.church-links');
  const closeMenu = () => { menu.open = false; churchLinks.open = false; };
  menu.addEventListener('toggle', () => { if (!menu.open) churchLinks.open = false; });
  document.addEventListener('click', event => {
    if (menu.open && (!menu.contains(event.target) || event.target.closest('a'))) closeMenu();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.open) { closeMenu(); menuTrigger.focus(); }
  });
  menu.addEventListener('focusout', event => {
    if (event.relatedTarget && !menu.contains(event.relatedTarget)) closeMenu();
  });
  // Keep one row open per group on engines without native details[name] exclusivity.
  const folds = [...document.querySelectorAll('details.fold[name]')];
  folds.forEach(fold => fold.addEventListener('toggle', () => {
    if (fold.open) for (const other of folds) {
      if (other !== fold && other.getAttribute('name') === fold.getAttribute('name')) other.open = false;
    }
  }));

  const photos = [...document.querySelectorAll('.photo-link')];
  const viewer = document.querySelector('dialog.lightbox');
  if (photos.length && typeof viewer.showModal === 'function') {
    const full = viewer.querySelector('.viewer-image');
    const caption = viewer.querySelector('figcaption');
    const count = viewer.querySelector('.image-count');
    const close = viewer.querySelector('.viewer-close');
    let index = 0, opener;
    function show(i) {
      index = (i + photos.length) % photos.length;
      const link=photos[index];
      full.src=link.getAttribute('href');
      full.alt=link.querySelector('img').alt;
      caption.textContent=link.closest('figure').querySelector('figcaption').textContent;
      count.textContent=(index+1)+' / '+photos.length;
      viewer.dataset.photoIndex=String(index);
      viewer.dispatchEvent(new CustomEvent('album:change',{detail:{index}}));
    }
    photos.forEach((link,i) => link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      opener=link;
      closeMenu();
      show(i);
      viewer.showModal();
      document.body.classList.add('viewing');
      close.focus();
    }));
    viewer.addEventListener('album:select', event => show(event.detail.index));
    close.addEventListener('click',()=>viewer.close());
    viewer.addEventListener('keydown', event => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      if (!['ArrowRight','ArrowLeft'].includes(event.key)) return;
      event.preventDefault();
      show(index+(event.key==='ArrowRight'?1:-1));
    });
    viewer.addEventListener('click', event => {
      if (event.target !== viewer) return;
      const rect=viewer.getBoundingClientRect();
      if(event.clientX<rect.left || event.clientX>rect.right || event.clientY<rect.top || event.clientY>rect.bottom) viewer.close();
    });
    viewer.addEventListener('close', () => {
      document.body.classList.remove('viewing');
      viewer.dispatchEvent(new CustomEvent('album:closed',{detail:{index}}));
      (photos[index] || opener)?.focus({preventScroll:true});
    });
  }

  const counter=Number(document.body.dataset.metrika);
  if (Number.isSafeInteger(counter) && counter>0) {
    if(!window.ym) {
      window.ym=function(){(window.ym.a=window.ym.a||[]).push(arguments);};
      window.ym.l=Date.now();
      const script=document.createElement('script');
      script.async=true;
      script.src='https://mc.yandex.ru/metrika/tag.js';
      document.head.append(script);
    }
    window.ym(counter,'init',{clickmap:false,trackLinks:true,accurateTrackBounce:true});
    document.addEventListener('click',event=>{
      const target=event.target.closest('[data-goal]');
      if(target) window.ym(counter,'reachGoal',target.dataset.goal);
    });
  }
})();
