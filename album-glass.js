/* One moving lens selects a photograph. The ordinary SVG filter reads only the
   current photograph and leaves the buttons and the rest of the page untouched. */
(() => {
  "use strict";
  const viewer = document.querySelector("dialog.lightbox");
  const picker = viewer?.querySelector(".album-picker");
  const stage = picker?.closest(".album-stage");
  const photo = stage?.querySelector("img.viewer-image");
  const links = Array.from(document.querySelectorAll("a.photo-link"));
  if (!picker || !stage || !photo) return;
  picker.hidden = links.length < 2;
  if (picker.hidden) return;

  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const isSolid = () => document.documentElement.dataset.glass === "solid";
  const forced = matchMedia("(forced-colors: active)");
  const svgNS = "http://www.w3.org/2000/svg";
  function svg(name, attrs = {}) {
    const node = document.createElementNS(svgNS, name);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    return node;
  }

  const track = document.createElement("div");
  track.className = "album-track";
  const lens = document.createElement("span");
  lens.className = "album-lens";
  lens.setAttribute("aria-hidden", "true");
  const surface = svg("svg", { focusable: "false", preserveAspectRatio: "none" });
  const defs = svg("defs");
  const sampler = svg("g");
  const image = svg("image", { preserveAspectRatio: "none" });
  sampler.append(image);
  surface.append(defs, sampler);
  lens.append(surface);
  track.append(lens);
  picker.append(track);

  const choices = links.map((link, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "album-choice";
    const number = document.createElement("span");
    number.className = "album-page-number";
    number.textContent = String(i + 1).padStart(2, "0");
    const title = link.closest("figure")?.querySelector("figcaption")?.textContent.trim();
    button.setAttribute("aria-label", "Фото " + (i + 1) + (title ? ". " + title : ""));
    button.append(number);
    button.addEventListener("click", () => select(i));
    track.append(button);
    return button;
  });
  function select(index) {
    viewer.dispatchEvent(new CustomEvent("album:select", { detail: { index } }));
  }

  let filterId = 0;
  let previousShape = "";
  // Encode a capsule's normals once per size. The padded source lets the rim
  // pull in real pixels from just outside its own boundary.
  function setProfile(w, h) {
    const key = w + "/" + h;
    if (key === previousShape) return true;
    if (!window.SVGFEDisplacementMapElement || !window.SVGFEImageElement) return false;
    const reach = Math.min(17, h * .36);
    const pad = Math.ceil(reach + 3);
    const wide = w + 2 * pad, tall = h + 2 * pad;
    const raster = document.createElement("canvas");
    raster.width = wide * 2;
    raster.height = tall * 2;
    const ctx = raster.getContext("2d");
    if (!ctx) return false;
    const map = ctx.createImageData(raster.width, raster.height);
    const radius = h / 2;
    const straight = (w - h) / 2;
    const band = radius * .91;
    for (let y = 0; y < raster.height; y++) {
      const py = (y + .5) / 2 - pad - h / 2;
      for (let x = 0; x < raster.width; x++) {
        const px = (x + .5) / 2 - pad - w / 2;
        const dx = Math.sign(px) * Math.max(Math.abs(px) - straight, 0);
        const radial = Math.hypot(dx, py);
        const depth = radius - radial;
        const strength = depth > 0 && depth < band
          ? 124 * Math.pow(Math.sin(Math.PI * depth / band), .8) : 0;
        const p = (y * raster.width + x) * 4;
        map.data[p] = 128 + strength * dx / (radial || 1);
        map.data[p + 1] = 128 + strength * py / (radial || 1);
        map.data[p + 2] = 128;
        map.data[p + 3] = 255;
      }
    }
    ctx.putImageData(map, 0, 0);
    const id = "album-page-bevel-" + (++filterId);
    const region = { x: -pad, y: -pad, width: wide, height: tall };
    const filter = svg("filter", {
      id, ...region, filterUnits: "userSpaceOnUse", primitiveUnits: "userSpaceOnUse",
      "color-interpolation-filters": "sRGB"
    });
    const transfer = svg("feImage", {
      ...region, href: raster.toDataURL(), result: "profile", preserveAspectRatio: "none"
    });
    filter.append(transfer, svg("feDisplacementMap", {
      ...region, in: "SourceGraphic", in2: "profile", scale: 2 * reach,
      xChannelSelector: "R", yChannelSelector: "G"
    }));
    defs.replaceChildren(filter);
    sampler.setAttribute("filter", "url(#" + id + ")");
    surface.setAttribute("viewBox", "0 0 " + w + " " + h);
    previousShape = key;
    return true;
  }

  let active = 0, position = 0, destination = 0, frame = 0, lastTime = 0;
  let velocity = 0, low = 0, high = 0;
  let picture = null;
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    lastTime = 0;
    velocity = 0;
    lens.style.removeProperty("--highlight");
  }
  function paint() {
    if (!viewer.open) return;
    lens.style.transform = "translateX(" + position.toFixed(2) + "px)";
    if (!picture || isSolid() || forced.matches || surface.style.visibility === "hidden") return;
    // Only the reflection leans into the turn. The photograph stays registered.
    if (velocity) lens.style.setProperty("--highlight", (34 + Math.max(-23, Math.min(48, velocity * .05))) + "%");
    image.setAttribute("x", (picture.origin - position).toFixed(2));
  }
  function step(time) {
    if (!viewer.open) return stop();
    const half = (lastTime ? Math.min(time - lastTime, 32) : 16) / 2000;
    lastTime = time;
    // Short jumps between nearby numbers. Retarget without losing speed.
    const stiffness = 1024, damping = 2 * .84 * Math.sqrt(stiffness);
    for (let i = 0; i < 2; i++) {
      velocity += ((destination - position) * stiffness - damping * velocity) * half;
      position += velocity * half;
    }
    if (position < low || position > high) {
      position = Math.max(low, Math.min(high, position));
      velocity = 0;
    }
    if (Math.abs(position - destination) < .4 && Math.abs(velocity) < 10) position = destination;
    paint();
    if (position !== destination) frame = requestAnimationFrame(step);
    else stop();
  }

  function measure(snap) {
    if (!viewer.open || !stage.offsetWidth) return;
    const frameBox = photo.getBoundingClientRect();
    const scene = stage.getBoundingClientRect();
    const loaded = photo.complete && photo.naturalWidth > 0 && photo.currentSrc === photo.src;
    if (loaded) {
      // object-fit:contain with object-position:50% 50% from album-glass.css.
      const scale = Math.min(frameBox.width / photo.naturalWidth, frameBox.height / photo.naturalHeight);
      const w = photo.naturalWidth * scale, h = photo.naturalHeight * scale;
      picture = {
        left: frameBox.left + (frameBox.width - w) / 2,
        top: frameBox.top + (frameBox.height - h) / 2, width: w, height: h
      };
      const inset = parseFloat(getComputedStyle(stage).getPropertyValue("--album-lens-inset")) || 0;
      stage.style.setProperty("--album-photo-width", Math.max(48, picture.width - 8) + "px");
      stage.style.setProperty("--album-lens-bottom", (scene.bottom - picture.top - h + inset) + "px");
      const src = photo.currentSrc || photo.src;
      if (image.getAttribute("href") !== src) image.setAttribute("href", src);
      image.setAttribute("width", w.toFixed(2));
      image.setAttribute("height", h.toFixed(2));
    } else {
      picture = null;
      image.removeAttribute("href");
    }
    const button = choices[active];
    const offset = button.offsetLeft;
    if (offset < picker.scrollLeft) picker.scrollLeft = Math.max(0, offset - 4);
    if (offset + button.offsetWidth > picker.scrollLeft + picker.clientWidth) {
      picker.scrollLeft = offset + button.offsetWidth - picker.clientWidth + 4;
    }
    let visible = false;
    if (loaded && !isSolid() && !forced.matches) {
      try { visible = setProfile(button.offsetWidth, button.offsetHeight); }
      catch { /* Canvas access may be denied. Keep native selection and the CSS rim. */ }
    }
    surface.style.visibility = visible ? "visible" : "hidden";
    low = choices[0].offsetLeft;
    high = choices[choices.length - 1].offsetLeft;
    registerPhoto();
    destination = offset;
    if (snap || reducedMotion.matches || forced.matches || document.hidden) {
      stop(); position = destination; paint();
    } else if (!frame && position !== destination) { frame = requestAnimationFrame(step); }
    else paint();
  }

  // Re-measure only after layout or scrolling, never on each animation frame.
  function registerPhoto() {
    if (!viewer.open || !picture) return;
    picture.origin = picture.left - track.getBoundingClientRect().left;
    image.setAttribute("y", (picture.top - lens.getBoundingClientRect().top).toFixed(2));
  }

  function sync(snap) {
    const fromPage = Number(viewer.dataset.photoIndex);
    active = Number.isInteger(fromPage) && fromPage >= 0 && fromPage < choices.length ? fromPage : 0;
    const focused = track.contains(document.activeElement);
    for (let i = 0; i < choices.length; i++) {
      choices[i].setAttribute("aria-pressed", String(i === active));
      choices[i].tabIndex = i === active ? 0 : -1;
    }
    if (focused) choices[active].focus({ preventScroll: true });
    measure(snap);
  }

  viewer.addEventListener("album:change", () => sync(false));
  // Re-register the lens at rest after the opening scale or a swipe.
  viewer.addEventListener("animationend", e => { if (e.target === viewer) measure(true); });
  stage.addEventListener("transitionend", e => { if (e.target === stage && e.propertyName === "translate") measure(true); });
  viewer.addEventListener("close", () => { if (!viewer.open) stop(); });
  track.addEventListener("keydown", event => {
    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      select(event.key === "Home" ? 0 : choices.length - 1);
    }
  });
  // Page scrolling and the filmstrip's own scroll can alter the sampling origin.
  picker.addEventListener("scroll", () => { registerPhoto(); paint(); }, { passive: true });
  viewer.addEventListener("scroll", () => measure(true), { passive: true });
  photo.addEventListener("load", () => measure(false));
  photo.addEventListener("error", () => measure(false));
  new MutationObserver(() => { if (viewer.open) sync(true); else stop(); })
    .observe(viewer, { attributes: true, attributeFilter: ["open"] });
  if ("ResizeObserver" in window) new ResizeObserver(() => measure(true)).observe(photo);
  window.addEventListener("resize", () => measure(true), { passive: true });
  document.addEventListener("mvb:material", () => measure(true));
  document.addEventListener("visibilitychange", () => document.hidden ? stop() : measure(true));
  for (const query of [reducedMotion, forced]) {
    query.addEventListener("change", () => measure(true));
  }
  sync(true);
})();
