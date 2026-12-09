(() => {
  const root = document.documentElement;
  const wide = matchMedia('(min-width: 900px)');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const hasGsap = Boolean(window.gsap && window.ScrollTrigger);
  if (hasGsap) gsap.registerPlugin(ScrollTrigger);
  // The scroll story needs motion. With reduced motion (or if the animation library did not load) the page is a plain
  // column instead: each scene's text beside its own clip, which plays only when asked. The style sheet keys off has-story.
  const cinematic = hasGsap && !still.matches;
  root.classList.toggle('has-story', cinematic);
  const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = t => t * t * (3 - 2 * t);

  // Theme: shares the saved choice with the rest of vibhoresinghal.com.
  const toggle = document.querySelector('.theme-toggle');
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const syncTheme = () => {
    const dark = root.classList.contains('is-dark');
    // The browser's own bars take the colour the page currently shows at its edge: the story's tint, or paper.
    let edge = '';
    if (root.classList.contains('project') && root.classList.contains('has-story')) {
      // Painted and read back, because the computed colour can be in a notation the meta tag does not take.
      const dot = document.createElement('canvas').getContext('2d');
      dot.canvas.width = dot.canvas.height = 1;
      dot.fillStyle = getComputedStyle(root).backgroundColor;
      dot.fillRect(0, 0, 1, 1);
      edge = `#${[...dot.getImageData(0, 0, 1, 1).data].slice(0, 3).map(n => n.toString(16).padStart(2, '0')).join('')}`;
    }
    themeColor?.setAttribute('content', edge || (dark ? '#141311' : '#f4f1ea'));
    toggle?.setAttribute('aria-pressed', String(dark));
    toggle?.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
  };
  toggle?.addEventListener('click', () => {
    const dark = !root.classList.contains('is-dark');
    root.classList.toggle('is-dark', dark);
    try { localStorage.setItem('vs-theme', dark ? 'dark' : 'light'); } catch {}
    syncTheme();
  });
  syncTheme();

  // Past the story the page is paper again, and so is what shows beyond its edges.
  const tinted = document.querySelector('.story');
  if (tinted && root.classList.contains('project')) {
    let end = 0, past = false;
    const edge = () => {
      const now = scrollY > end;
      if (now === past) return;
      past = now;
      root.classList.toggle('past-story', past);
      syncTheme();
    };
    const size = () => { end = tinted.getBoundingClientRect().bottom + scrollY - innerHeight * 0.5; edge(); };
    new ResizeObserver(size).observe(tinted);
    addEventListener('resize', size);
    addEventListener('scroll', edge, {passive: true});
    size();
  }

  // Clips: small files on phones, loaded only when needed. H.264 mp4 wherever the browser plays it
  // (Safari and iOS need it); the webm copy is for the few browsers that ship without H.264.
  const mp4 = Boolean(document.createElement('video').canPlayType('video/mp4; codecs="avc1.640028"'));
  const warm = video => {
    if (!video || video.src) return;
    const {mp4: large, mp4Small: small, src: largeWebm, srcSmall: smallWebm} = video.dataset;
    if (video.dataset.poster) video.poster = video.dataset.poster;
    video.preload = 'auto';
    video.src = mp4 ? (wide.matches ? large : small) : (wide.matches ? largeWebm : smallWebm);
  };
  const start = video => {
    warm(video);
    if (still.matches) return;
    video.play().catch(() => {});
  };

  // Index: each project door plays its clip while on screen.
  const doors = [...document.querySelectorAll('.door')];
  if (doors.length) {
    const watch = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const video = entry.target.querySelector('video');
        if (entry.isIntersecting) start(video); else video.pause();
      }
    }, {threshold: 0.25});
    for (const door of doors) watch.observe(door);
    if (hasGsap && !still.matches) {
      for (const door of doors) {
        gsap.fromTo(door.querySelector('.phone'), {yPercent: 14}, {yPercent: -8, ease: 'none', scrollTrigger: {trigger: door, start: 'top bottom', end: 'bottom top', scrub: 0.6}});
        // Reveals fade with opacity, not visibility: a hidden link drops out of the Tab order, and keyboard users
        // tabbing from the top used to skip every card that had not been scrolled into view yet.
        gsap.from(door, {y: 70, opacity: 0, duration: 1, ease: 'power3.out', scrollTrigger: {trigger: door, start: 'top 92%', once: true}});
      }
    }
  }

  // Project story: one phone stays on screen and is directed by the scenes scrolling past.
  const story = document.querySelector('.story');
  if (story && !cinematic) {
    const shape = story.querySelector('.story-stage .screen').getAttribute('style');
    for (const scene of story.querySelectorAll('.hero[data-clip], .beat[data-clip]')) {
      const clip = `../media/beats/${scene.dataset.clip}`;
      const holder = document.createElement('span');
      holder.className = `phone beat-still${scene.matches('.hero') ? ' hero-still' : ''}`;
      const screen = document.createElement('span');
      screen.className = 'screen';
      if (shape) screen.setAttribute('style', shape);
      const video = document.createElement('video');
      Object.assign(video, {controls: true, muted: true, loop: true, playsInline: true, preload: 'none', poster: `${clip}.jpg`, src: mp4 ? `${clip}-s.mp4` : `${clip}-s.webm`});
      video.setAttribute('aria-label', `Recording: ${scene.querySelector('h1, h2').textContent.trim()}`);
      screen.append(video);
      holder.append(screen);
      (scene.querySelector('.facts') || scene.lastElementChild).after(holder);
    }
  }
  if (story && cinematic) {
    const stage = story.querySelector('.story-stage');
    const phone = stage.querySelector('.phone');
    const rig = stage.querySelector('.phone-rig');
    const videos = new Map([...stage.querySelectorAll('video')].map(video => [video.dataset.clip, video]));
    const order = [...videos.keys()];
    const scenes = [...story.querySelectorAll('.scene')].map(el => ({el, kind: el.dataset.phone, clip: el.dataset.clip, zoom: el.dataset.zoom?.split(',').map(Number)}));
    let activeClip = '';

    const setClip = clip => {
      if (clip === activeClip || !videos.has(clip)) return;
      videos.get(activeClip)?.pause();
      activeClip = clip;
      const video = videos.get(clip);
      for (const other of videos.values()) other.classList.toggle('is-on', other === video);
      try { if (video.src) video.currentTime = 0; } catch {}
      start(video);
      warm(videos.get(order[order.indexOf(clip) + 1]));
    };

    // On a phone the device gets everything above the text: the tallest scene text is measured, and the device is made
    // as large as fits whole in what is left. Nothing of it runs under the words, so no veil has to hide the overlap.
    const screen = phone.querySelector('.screen');
    const copies = [...story.querySelectorAll('.beat-copy')];
    // On a phone a walkthrough's chapter index sits along the top, so its frame starts below that.
    const fit = {top: document.querySelector('.index') ? 62 : 22, room: 0};
    const fitPhone = () => {
      if (wide.matches) { story.style.removeProperty('--phone-w'); story.style.removeProperty('--text-top'); return; }
      const h = stage.clientHeight, w = stage.clientWidth;
      const tallest = Math.max(0, ...copies.map(copy => copy.offsetHeight));
      const textTop = h * 0.96 - tallest;
      fit.room = Math.max(160, textTop - 26 - fit.top);
      const shape = getComputedStyle(screen);
      const width = Math.min(w * 0.78, fit.room * parseFloat(shape.getPropertyValue('--w')) / parseFloat(shape.getPropertyValue('--h')));
      story.style.setProperty('--phone-w', `${width.toFixed(1)}px`);
      story.style.setProperty('--text-top', `${textTop.toFixed(0)}px`);
    };
    // A close-up on a phone is made inside the frame: the recording grows about the point of interest and the frame holds still.
    const lens = {x: 0.5, y: 0.5, s: 1};
    const showLens = () => { screen.style.setProperty('--zs', lens.s.toFixed(3)); screen.style.setProperty('--zo', `${(lens.x * 100).toFixed(1)}% ${(lens.y * 100).toFixed(1)}%`); };

    // Everything the director needs to know about the page's layout. Read once per refresh (see measure) so that a
    // scroll frame only does arithmetic: reading layout while also writing styles is what made scrolling stutter.
    const lay = {tops: [], parts: [], poses: [], storyTop: 0, storyHeight: 0, statement: null, firstBeat: null, numbers: [], phoneW: 0, phoneH: 0, stageH: 0, heroBottom: 0};

    // Where the phone sits for a scene, in pixels from the centre of the screen.
    const pose = scene => {
      const vw = innerWidth, vh = innerHeight, mobile = !wide.matches;
      const width = lay.phoneW, height = lay.phoneH;
      const side = Math.min(vw * 0.2, 290);
      const base = {x: 0, y: 0, scale: 1, rotate: 0};
      if (scene.kind === 'hero') {
        // Sit just under the title block, whatever its height, with enough phone left in view.
        const top = Math.min(lay.heroBottom + (mobile ? 36 : 52), vh * 0.72);
        return {x: 0, y: top + height / 2 - vh / 2, scale: 1, rotate: 0};
      }
      // During the opening paragraph the phone is off screen below; it comes back up for the first beat.
      if (scene.kind === 'low') return {x: 0, y: vh * 0.5 + height * 0.62, scale: 0.9, rotate: 0};
      if (scene.kind === 'exit') return {x: 0, y: vh * 0.5 + height * 0.7, scale: 0.84, rotate: 3};
      if (mobile) {
        base.y = fit.top + fit.room / 2 - lay.stageH / 2;
        if (scene.zoom) base.lens = {x: scene.zoom[0], y: scene.zoom[1], s: scene.zoom[3] || Math.min(scene.zoom[2], 1.4)};  // a fourth number is the phone's own zoom, for screens whose content runs edge to edge
        return base;
      }
      base.x = scene.kind === 'left' ? -side : side;
      if (scene.zoom) {
        const [fx, fy, zoom] = scene.zoom;
        base.scale = zoom;
        base.x += (0.5 - fx) * width * zoom;
        base.y += (0.5 - fy) * height * zoom;
      }
      return base;
    };

    // Decoration behind the phone: real artwork from each prototype, set at three depths.
    // Far pieces are small, soft and slow; near pieces are large, out of focus and fast, like objects close to a lens.
    const motif = stage.querySelector('.motif');
    const kind = story.dataset.motif;
    const art = '../media/motif/';
    const SETS = {
      // [file, width in px on a 1440 screen, depth: f(ar) m(id) n(ear), tilt in degrees]
      pixels: {crisp: true, items: [['chai.png', 78, 'm', -6], ['bubble3.png', 62, 'f', 0], ['calendar-tick.png', 150, 'n', 8], ['currency-note.png', 92, 'm', 10], ['bubble1.png', 58, 'f', 0], ['heart.png', 60, 'm', -8], ['smartphone.png', 150, 'n', -10], ['calendar.png', 70, 'm', 6], ['bubble2.png', 54, 'f', 0], ['bubble4.png', 76, 'm', 0], ['heart.png', 34, 'f', 12], ['chai.png', 44, 'f', 8]]},
      petals: {items: [['g3.png', 250, 'm', 0], ['c1.png', 230, 'f', 0], ['g6.png', 210, 'm', 0], ['g1.png', 400, 'n', -6], ['c2.png', 200, 'f', 0], ['g7.png', 230, 'm', 0], ['g5.png', 220, 'm', 4], ['g2.png', 180, 'f', 0], ['g4.png', 420, 'n', 5], ['c1.png', 300, 'f', 0]]},
      cards: {items: [['card-4.png', 150, 'm', -14], ['bank.svg', 84, 'f', 0], ['card-2.png', 250, 'n', 12], ['phone.svg', 104, 'm', 0], ['gold.svg', 84, 'f', 0], ['card-1.png', 140, 'm', 9], ['setup.svg', 150, 'n', -6], ['mail.svg', 76, 'm', 0], ['card-5.png', 110, 'f', -8], ['piggy.svg', 110, 'm', 0], ['card-3.png', 120, 'f', 14]]},
      // The Growth walkthrough changes its set as it goes (see `parts` below), and borrows the sets of the projects it
      // covers: the road for Milestone Offers, `pixels` for Recap, `petals` for the Valentine. Its own sets are `steady`:
      // the pieces keep the tilt they are given and do not turn as the page scrolls (stumps and islands look wrong on
      // their side), and so can be placed to clear the text exactly.
      'growth-island': {steady: true, items: [['island-1.png', 170, 'm', -8], ['cloud.png', 120, 'f', 0], ['island-2.png', 300, 'n', 6], ['island-4.png', 130, 'm', 10], ['clouds.png', 150, 'f', 0], ['island-3.png', 180, 'm', -5], ['island-1.png', 320, 'n', 14], ['island-2.png', 110, 'f', -10], ['cloud.png', 170, 'm', 0], ['island-4.png', 90, 'f', 6]]},
      'growth-offers': {steady: true, items: [['coupon.svg', 150, 'm', -8], ['coin.svg', 58, 'f', 0], ['coin.svg', 240, 'n', 10], ['coupon.svg', 120, 'm', 7], ['coin.svg', 46, 'f', -8], ['coin.svg', 96, 'm', 0], ['coupon.svg', 300, 'n', -6], ['coin.svg', 70, 'm', 12], ['coupon.svg', 90, 'f', 5], ['coin.svg', 38, 'f', 0]]},
      'growth-ipl': {steady: true, items: [['stumps.png', 84, 'm', -6], ['coin.png', 44, 'f', 0], ['gift.png', 300, 'n', 6], ['rakhi.png', 110, 'm', 8], ['present-1.png', 90, 'f', -6], ['diya.png', 140, 'm', 0], ['modak.png', 280, 'n', -5], ['bat.png', 190, 'm', -10], ['present-2.png', 84, 'f', 8], ['gift.png', 130, 'm', 0], ['coin.png', 34, 'f', 10]]},
      'growth-holi': {steady: true, items: [['gujiya.png', 130, 'm', 8], ['heart.png', 46, 'f', 0], ['powder.png', 320, 'n', -6], ['pichkari.png', 64, 'm', 12], ['gujiya.png', 84, 'f', -8], ['powder.png', 140, 'm', 0], ['gujiya.png', 300, 'n', 10], ['heart.png', 60, 'm', -10], ['pichkari.png', 44, 'f', 6], ['heart.png', 30, 'f', 0]]},
      pills: {items: [['pixel-pink.svg', 84, 'm', -12], ['coin.svg', 40, 'f', 0], ['pass.svg', 190, 'n', 8], ['mail.svg', 80, 'm', 0], ['pixel-cyan.svg', 60, 'f', 10], ['bill.svg', 104, 'm', -4], ['gold.svg', 220, 'n', 0], ['pixel-yellow.svg', 80, 'm', 12], ['piggy.svg', 96, 'f', 0], ['hand.svg', 120, 'm', 0], ['coin.svg', 30, 'f', 0]]},
    };
    const DEPTH = {f: {speed: 0.1, band: [6.5, 10]}, m: {speed: 0.2, band: [2.5, 7.5]}, n: {speed: 0.36, band: [-2, 2.5]}};
    let seed = 11;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    // A walkthrough can give a chapter, or a single scene, its own set (data-motif on the scene). The sets then take turns:
    // the one for the part on screen is shown and the others are faded out (Vibhore, 8 December 2026: "when I'm
    // talking about island adventure, I'm expecting the background elements to revolve around that particular topic").
    const parts = [...story.querySelectorAll('.scene[data-motif]')];
    const kinds = parts.length ? [...new Set(parts.map(part => part.dataset.motif))] : [kind];
    // Far and near pieces are out of focus. A live blur on something that never stops moving is filtered again on
    // every frame, so the blur is drawn once into a canvas and the filter is switched off (is-baked). Browsers whose
    // canvas cannot filter keep the live one. Pieces styled as cards keep theirs too: their corners come from CSS.
    const canBake = 'filter' in CanvasRenderingContext2D.prototype;
    const bake = (el, img, depth, set, kind) => {
      const blur = depth === 'n' ? (set.crisp ? 4 : 7) : depth === 'f' && !set.crisp ? 1.2 : 0;
      if (!blur || !canBake || (kind === 'cards' && img.src.endsWith('.png'))) return;
      img.decode().then(() => {
        const width = el.offsetWidth || 1, height = width * img.naturalHeight / img.naturalWidth;
        const pad = Math.ceil(blur * 3), ratio = Math.min(2, devicePixelRatio || 1);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round((width + pad * 2) * ratio);
        canvas.height = Math.round((height + pad * 2) * ratio);
        const context = canvas.getContext('2d');
        context.imageSmoothingEnabled = !set.crisp;
        context.filter = `blur(${blur * ratio}px)`;
        context.drawImage(img, pad * ratio, pad * ratio, width * ratio, height * ratio);
        // Sized in proportion to the piece, so it follows when the artwork is rescaled.
        canvas.style.cssText = `width:${(100 + 200 * pad / width).toFixed(2)}%;margin:${(-100 * pad / width).toFixed(2)}% 0 ${(-100 * pad / width).toFixed(2)}% ${(-100 * pad / width).toFixed(2)}%`;
        img.replaceWith(canvas);
        el.classList.add('is-baked');
      }).catch(() => {});
    };
    let settle = 0;
    const groups = kinds.filter(name => SETS[name]).map(kind => {
      const set = SETS[kind];
      // A set on its own sits straight in the layer. One of several gets a holder that fades in for its part.
      const holder = parts.length ? document.createElement('div') : motif;
      if (parts.length) { holder.className = 'motif-set'; motif.append(holder); }
      const items = set.items.map(([file, width, depth, tilt], index, all) => {
      const el = document.createElement('i');
      el.className = `bit depth-${depth}${set.crisp ? ' is-crisp' : ''}${index >= 7 ? ' is-extra' : ''}`;
      const img = new Image();
      img.src = art + kind + '/' + file;
      img.alt = '';
      img.decoding = 'async';
      el.append(img);
      bake(el, img, depth, set, kind);
      // Alternate sides, keep to the edges of the screen, and spread evenly down the page.
      const [from, to] = DEPTH[depth].band;
      // On a phone there is no margin to spare, so pieces sit half off the edge and never cross the text.
      const inset = (from + random() * (to - from)) * (wide.matches ? 1 : 0.3);
      el.style.left = `${index % 2 ? 100 - inset : inset}%`;  // placeBits refines this once the layout is known
      el.style.setProperty('--w', width);
      el.style.setProperty('--float', `${(5 + random() * 4).toFixed(1)}s`);
      el.style.setProperty('--delay', `${(-random() * 6).toFixed(1)}s`);
      holder.append(el);
      const bit = {el, inset, right: index % 2 === 1, width, ratio: 1, speed: DEPTH[depth].speed, top: (index + 0.15 + random() * 0.5) / all.length, tilt, turn: set.steady ? 0 : depth === 'n' ? 0.012 : 0.004};
      // Its proportions are only known once it has loaded; they decide how far it must stand off from the text.
      img.addEventListener('load', () => { bit.ratio = img.naturalHeight / img.naturalWidth || 1; clearTimeout(settle); settle = setTimeout(() => placeBits(), 120); }, {once: true});
      return bit;
      });
      return {kind, holder, items, on: false, until: 0};
    });
    const bits = groups.flatMap(group => group.items);
    // The road is drawn straight into the layer when it is the page's own background (Milestone offers), or into a
    // holder of its own when it belongs to one part of a walkthrough. There it is travelled across that part alone.
    const roadPart = parts.findIndex(part => part.dataset.motif === 'road');
    let roadHost = kind === 'road' && !parts.length ? motif : null;
    if (roadPart >= 0) {
      roadHost = document.createElement('div');
      roadHost.className = 'motif-set is-road';
      motif.append(roadHost);
      groups.push({kind: 'road', holder: roadHost, items: [], on: false, until: 0});
    }
    // Which set is showing. Only called when the part changes, so nothing is written to the page while it merely scrolls.
    let partShown = -1;
    const showPart = part => {
      if (part === partShown) return;
      partShown = part;
      const name = parts[part].dataset.motif, now = performance.now();
      for (const group of groups) {
        const on = group.kind === name;
        if (on !== group.on) { group.on = on; group.until = now + 900; group.holder.classList.toggle('is-on', on); }
      }
      // The road runs to the screen's edges, so the soft fade at the top and bottom of the stage steps aside for it.
      story.classList.toggle('shows-road', name === 'road');
    };

    // Milestone offers gets a map instead: a road round the edge of the screen that is travelled as you scroll.
    let road = null;
    // Width over height of each drawing, so pieces can be placed before they load.
    const SHAPE = {'tree-1.svg': 21.7 / 31, 'tree-2.svg': 30.1 / 43, 'tree-3.svg': 32.9 / 47, 'tree-4.svg': 32.9 / 47, 'house-1.svg': 44.85 / 24.24, 'house-2.svg': 64 / 31.18, 'mountain-1.svg': 112 / 80.6, 'mountain-2.svg': 62 / 48};
    // [file, x%, y% of its base, width]. Nothing sits in the middle of the screen, where the text and the phone are.
    const SCENERY = [['tree-1.svg', 10.5, 17, 34], ['tree-3.svg', 2.6, 34, 40], ['house-1.svg', 10.2, 47, 44], ['tree-4.svg', 1.8, 56, 30], ['tree-2.svg', 2.4, 72, 34], ['mountain-2.svg', 10.5, 84, 64], ['house-1.svg', 35, 82, 40], ['house-2.svg', 64, 82, 50], ['mountain-1.svg', 96.5, 88, 76], ['tree-1.svg', 98.2, 67, 28], ['tree-3.svg', 89.5, 58, 38], ['tree-2.svg', 98, 47, 32], ['house-1.svg', 89, 31, 44], ['tree-4.svg', 97.6, 21, 36]];
    // The map has depth: things low on the screen are near and large; things high up are far and small.
    const depthAt = (y, h) => 0.55 + 1.05 * clamp(y / h, 0, 1.1) ** 1.6;
    const drawRoad = () => {
      if (!roadHost) return;
      const w = stage.clientWidth, h = stage.clientHeight, narrow = w < 900;
      // The road keeps to the margin outside the text column: tight to the edge on a phone or a small window, roomier on a big one.
      const column = story.querySelector('.beat:not(.is-right) .beat-copy');
      const gutter = column ? column.getBoundingClientRect().left - stage.getBoundingClientRect().left : w * 0.135;
      const k = narrow ? 0.3 : clamp((gutter - 40) / (0.11 * w + 14), 0.3, 1);
      // Wide: down the left edge, along the bottom under the phone, up the right edge.
      // Phone: the words sit along the bottom, so the road crosses higher up, behind the device, and nothing is drawn below it.
      const d = narrow
        ? `M${-0.04 * w} ${0.08 * h} C${0.06 * k * w} ${0.05 * h} ${0.11 * k * w} ${0.14 * h} ${0.075 * k * w} ${0.24 * h} S${0.02 * k * w} ${0.36 * h} ${0.07 * k * w} ${0.45 * h} S${0.12 * w} ${0.575 * h} ${0.32 * w} ${0.58 * h} S${0.62 * w} ${0.5 * h} ${0.8 * w} ${0.555 * h} S${(1 - 0.08 * k) * w} ${0.52 * h} ${(1 - 0.06 * k) * w} ${0.41 * h} S${(1 - 0.1 * k) * w} ${0.23 * h} ${(1 - 0.05 * k) * w} ${0.15 * h} S${(1 - 0.07 * k) * w} ${0.05 * h} ${1.04 * w} ${0.01 * h}`
        : `M${-0.04 * w} ${0.1 * h} C${0.06 * k * w} ${0.06 * h} ${0.11 * k * w} ${0.16 * h} ${0.075 * k * w} ${0.28 * h} S${0.02 * k * w} ${0.46 * h} ${0.07 * k * w} ${0.6 * h} S${0.1 * k * w} ${0.84 * h} ${0.24 * w} ${0.89 * h} S${0.52 * w} ${0.84 * h} ${0.7 * w} ${0.91 * h} S${(1 - 0.07 * k) * w} ${0.9 * h} ${(1 - 0.06 * k) * w} ${0.72 * h} S${(1 - 0.1 * k) * w} ${0.5 * h} ${(1 - 0.05 * k) * w} ${0.36 * h} S${(1 - 0.07 * k) * w} ${0.14 * h} ${1.04 * w} ${0.08 * h}`;
      roadHost.replaceChildren();
      roadHost.insertAdjacentHTML('afterbegin', `<svg class="road" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><path class="road-edge" d="${d}"/><path class="road-bed" d="${d}"/><path class="road-dash" d="${d}"/></svg><svg class="road road-progress" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><path class="road-under" d="${d}"/><path class="road-done" d="${d}"/></svg>`);
      // The travelled part is drawn by the two paths' own dash patterns, in a layer of their own, so moving along the
      // road repaints two thin lines. (It used to be an SVG mask over the whole map, repainted every frame.)
      const path = roadHost.querySelector('.road-dash');
      const length = path.getTotalLength();
      const under = roadHost.querySelector('.road-under'), done = roadHost.querySelector('.road-done');
      under.style.strokeDasharray = `${length} ${length + 50}`;
      const size = narrow ? 0.7 : Math.min(1.15, Math.max(0.8, w / 1440));
      {
        // Redraw the road as a ribbon that widens as it comes towards you.
        const ribbon = grow => {
          const left = [], right = [], steps = 220;
          for (let i = 0; i <= steps; i += 1) {
            const a = path.getPointAtLength(length * Math.max(0, i - 1) / steps), b = path.getPointAtLength(length * Math.min(steps, i + 1) / steps), p = path.getPointAtLength(length * i / steps);
            const run = Math.hypot(b.x - a.x, b.y - a.y) || 1, half = (narrow ? 13 : 19) * depthAt(p.y, h) * grow;
            const nx = -(b.y - a.y) / run * half, ny = (b.x - a.x) / run * half;
            left.push(`${(p.x + nx).toFixed(1)} ${(p.y + ny).toFixed(1)}`);
            right.unshift(`${(p.x - nx).toFixed(1)} ${(p.y - ny).toFixed(1)}`);
          }
          return `M${left.join('L')}L${right.join('L')}Z`;
        };
        const edge = roadHost.querySelector('.road-edge'), bed = roadHost.querySelector('.road-bed');
        edge.setAttribute('d', ribbon(1.24)); edge.classList.add('is-ribbon');
        bed.setAttribute('d', ribbon(1)); bed.classList.add('is-ribbon');
      }
      const scenery = [];
      const samples = Array.from({length: 201}, (_, i) => { const point = path.getPointAtLength(length * i / 200); return {x: point.x, y: point.y, at: i / 200, half: (narrow ? 13 : 19) * depthAt(point.y, h) * 1.24}; });
      const near = !narrow ? [['tree-3.svg', 21, 112, 74, 1], ['tree-4.svg', 57, 115, 66, 1], ['tree-1.svg', 94.5, 113, 78, 1]] : [];
      for (const [file, x, y, width, front] of SCENERY.concat(near)) {
        // A phone has room only for the pieces right at the screen edge, above the words.
        if (narrow && ((x > 4 && x < 96) || y > 60)) continue;
        // In a small window there is no ground between the road and the text, so the pieces on that side are left out.
        if (!narrow && k < 0.75 && ((x > 4 && x < 20) || (x > 80 && x < 96))) continue;
        const img = new Image();
        img.className = 'scenery';
        img.src = art + 'road/' + file;
        img.alt = '';
        const edge = x < 20 ? x * k : x > 80 ? 100 - (100 - x) * k : x;
        const broad = Math.round(width * size * depthAt(y / 100 * h, h)), tall = broad / SHAPE[file];
        // Work from the middle of the piece and push it off the road until there is clear ground between them.
        let cx = edge / 100 * w, cy = y / 100 * h - tall / 2, at = 0;
        const reach = Math.max(broad, tall) * 0.5;
        for (let pass = 0; pass < (front ? 0 : 6); pass += 1) {
          let nearest = null, gap = Infinity;
          for (const point of samples) { const far = Math.hypot(cx - point.x, cy - point.y) - point.half; if (far < gap) { gap = far; nearest = point; } }
          at = nearest.at;
          const need = reach + (narrow ? 4 : 10) - gap;
          if (need <= 0) break;
          const dx = cx - nearest.x, dy = cy - nearest.y, far = Math.hypot(dx, dy) || 1;
          cx += dx / far * need; cy += dy / far * need;
        }
        img.style.cssText = `left:${cx.toFixed(1)}px;top:${(cy + tall / 2).toFixed(1)}px;width:${broad}px;z-index:${front ? 4000 : Math.round(cy + tall / 2)};--sway:${(3.4 + (x * 7 % 3)).toFixed(1)}s;--lag:${(-(y % 5)).toFixed(1)}s`;
        if (file.startsWith('tree')) img.classList.add('is-tree');
        if (front) img.classList.add('is-near');
        roadHost.append(img);
        scenery.push({el: img, at});
      }
      // Clouds cross the sky along the top edge, clear of the text, so the map moves even when the page does not.
      for (const [top, width, seconds, delay] of narrow ? [[1.5, 64, 46, -8], [5, 48, 60, -31]] : [[1.5, 120, 70, -12], [6, 84, 95, -50], [3, 100, 82, -70]]) {
        const cloud = new Image();
        cloud.className = 'cloud';
        cloud.src = art + 'road/clouds.svg';
        cloud.alt = '';
        cloud.style.cssText = `top:${top}%;width:${width}px;animation-duration:${seconds}s;animation-delay:${delay}s`;
        roadHost.append(cloud);
      }
      // The traveller: a pulsing dot at the head of the line.
      const traveller = document.createElement('i');
      traveller.className = 'traveller';
      traveller.style.setProperty('--stop', `${Math.round(40 * size)}px`);
      traveller.innerHTML = '<u></u>';
      roadHost.append(traveller);
      // Four reward stops along the way. Each turns from a coin into a tick once the road reaches it.
      // On a phone the stops sit on the two edges, where they are not hidden behind the device.
      const level = (from, to, y) => samples.filter(point => point.at >= from && point.at <= to).reduce((best, point) => Math.abs(point.y - y * h) < Math.abs(best.y - y * h) ? point : best).at;
      const stops = (narrow ? [level(0, 0.4, 0.21), level(0, 0.4, 0.4), level(0.6, 1, 0.42), level(0.6, 1, 0.22)] : [0.17, 0.4, 0.63, 0.86]).map(at => {
        const point = path.getPointAtLength(length * at);
        const el = document.createElement('i');
        el.className = 'stop';
        el.style.cssText = `left:${point.x}px;top:${point.y}px;--stop:${Math.round(44 * size * depthAt(point.y, h))}px`;
        el.innerHTML = `<img class="stop-coin" src="${art}road/coin.svg" alt=""><img class="stop-tick" src="${art}road/tick.svg" alt=""><img class="stop-spark" src="${art}road/sparkle.svg" alt="">`;
        roadHost.append(el);
        return {el, at};
      });
      road = {path, length, stops, scenery, traveller, under, done, samples, dash: narrow ? 7 : 9, pairs: -1, head: '', at: road ? road.at : 0, w, h};
      placeRoad();
    };

    // Artwork is sized for a 1440px screen and scales a little either way; smaller again on phones.
    const scaleArt = () => story.style.setProperty('--unit', wide.matches ? clamp(innerWidth / 1440, 0.72, 1.15).toFixed(3) : '0.6');
    scaleArt();
    // The pieces keep out of the words. On a wide window they sit a set distance in from the edge; where the margin
    // beside the text column is too narrow for that, each one is pushed outwards until it clears the column, even if
    // that leaves part of it off the screen.
    const placeBits = () => {
      const width = stage.clientWidth;
      const column = wide.matches && story.querySelector('.beat:not(.is-right) .beat-copy');
      const gutter = column ? column.getBoundingClientRect().left - stage.getBoundingClientRect().left : Infinity;
      const unit = parseFloat(story.style.getPropertyValue('--unit')) || 1;
      for (const bit of bits) {
        // A steady piece is given the room of its tilted box. A turning one is given half its width, as it always has
        // been on the pages whose sets are borrowed here, so those sets sit where they sit on their own pages.
        const w = bit.width * unit, h = w * bit.ratio, tilt = bit.tilt * Math.PI / 180;
        const reach = bit.turn ? w / 2 : (w * Math.abs(Math.cos(tilt)) + h * Math.abs(Math.sin(tilt))) / 2;
        const x = Math.min(bit.inset / 100 * width, gutter - 24 - reach);
        bit.el.style.left = `${(bit.right ? width - x : x).toFixed(1)}px`;
      }
    };
    placeBits();

    const placeRoad = () => {
      const {length, at, samples, dash} = road;
      const reached = length * at;
      road.under.style.strokeDashoffset = length - reached;
      // The dashed line: whole dashes up to where the journey has reached, then nothing.
      const pairs = Math.floor(reached / (dash * 2));
      if (pairs !== road.pairs) { road.pairs = pairs; road.head = `${dash} ${dash} `.repeat(pairs); }
      road.done.style.strokeDasharray = `${road.head}${Math.min(reached - pairs * dash * 2, dash).toFixed(1)} ${length + 50}`;
      // Position from the points sampled when the road was drawn, not from the path each frame.
      const f = clamp(at) * (samples.length - 1), i = Math.min(samples.length - 2, Math.floor(f));
      const here = {x: mix(samples[i].x, samples[i + 1].x, f - i), y: mix(samples[i].y, samples[i + 1].y, f - i)};
      road.traveller.style.transform = `translate3d(${here.x.toFixed(1)}px, ${here.y.toFixed(1)}px, 0) scale(${depthAt(here.y, road.h).toFixed(3)})`;
      {
        // The camera leans towards wherever the journey has reached, so the framing changes through the story.
        const hx = clamp(here.x, 0, road.w), hy = clamp(here.y, 0, road.h);
        roadHost.style.transformOrigin = `${hx.toFixed(0)}px ${hy.toFixed(0)}px`;
        roadHost.style.transform = `translate3d(${((hx / road.w - 0.5) * road.w * 0.02).toFixed(1)}px, 0, 0) scale(1.16)`;
      }
      const shown = at < 0.999 && here.x > -10 && here.x < road.w + 10;
      if (shown !== road.shown) { road.shown = shown; road.traveller.classList.toggle('is-shown', shown); }
      for (const stop of road.stops) { const on = at >= stop.at; if (on !== stop.on) { stop.on = on; stop.el.classList.toggle('is-done', on); } }
      for (const piece of road.scenery) { const on = at >= piece.at - 0.02; if (on !== piece.on) { piece.on = on; piece.el.classList.toggle('is-awake', on); } }
    };

    const moveMotif = (travelled, progress, vh) => {
      const span = vh * 1.5;
      // With several sets, only the one showing (and one still fading out) is moved.
      const now = parts.length ? performance.now() : 0;
      for (const group of groups) if (!parts.length || group.on || group.until > now) for (const bit of group.items) {
        const y = (((bit.top * span - travelled * bit.speed) % span) + span) % span - vh * 0.25;
        bit.el.style.transform = `translate3d(-50%, ${y.toFixed(1)}px, 0) rotate(${(bit.tilt + travelled * bit.turn).toFixed(2)}deg)`;
      }
      if (road) {
        // The traveller eases after the scroll rather than snapping to it.
        if (hasGsap && !still.matches) gsap.to(road, {at: progress, duration: 0.9, ease: 'power3.out', overwrite: true, onUpdate: placeRoad});
        else { road.at = progress; placeRoad(); }
      }
    };

    // A move of more than a screen only happens while the phone is out of sight, so it is made at once.
    const jump = (el, values) => Math.abs(values.y - gsap.getProperty(el, 'y')) > innerHeight * 1.1;
    const setPhone = hasGsap ? values => jump(phone, values) ? gsap.set(phone, {...values, overwrite: true}) : gsap.to(phone, {...values, duration: still.matches ? 0 : 0.55, ease: 'power2.out', overwrite: true}) : values => { phone.style.transform = `translate(${values.x}px, ${values.y}px) scale(${values.scale}) rotate(${values.rotate}deg)`; };

    const glow = document.createElement('i');
    glow.className = 'glow';
    rig.prepend(glow);
    const setGlow = hasGsap ? values => jump(glow, values) ? gsap.set(glow, {...values, overwrite: true}) : gsap.to(glow, {...values, duration: still.matches ? 0 : 0.9, ease: 'power2.out', overwrite: true}) : () => {};

    const quiet = {statement: story.querySelector('.statement'), firstBeat: story.querySelector('.beat')};
    const figures = [...story.querySelectorAll('.numbers')], lastScene = [...story.querySelectorAll('.scene')].pop();
    const docTop = el => el.getBoundingClientRect().top + scrollY;
    const measure = () => {
      lay.tops = scenes.map(scene => docTop(scene.el));
      lay.parts = parts.map(docTop);
      lay.storyTop = docTop(story);
      lay.storyHeight = story.offsetHeight;
      for (const key of Object.keys(quiet)) lay[key] = quiet[key] ? docTop(quiet[key]) : null;
      // Each block of numbers, as [top, bottom]. One that closes the story has no bottom: nothing follows it.
      lay.numbers = figures.map(el => { const top = docTop(el); return [top, el === lastScene ? Infinity : top + el.offsetHeight]; });
      lay.phoneW = phone.offsetWidth;
      lay.phoneH = phone.offsetHeight;
      lay.stageH = stage.clientHeight;
      const hero = scenes[0].el, last = hero.querySelector('.facts') || hero.lastElementChild;
      lay.heroBottom = story.offsetTop + hero.offsetTop + last.offsetTop + last.offsetHeight;
      lay.poses = scenes.map(pose);
    };
    let shownMap = '';
    const direct = () => {
      const vh = innerHeight, y = scrollY;
      let index = 0, t = 1;
      for (let i = 1; i < scenes.length; i++) {
        const p = clamp((vh * 0.92 - (lay.tops[i] - y)) / (vh * 0.7));
        if (p > 0) { index = i; t = p; }
      }
      const to = lay.poses[index];
      const from = index ? lay.poses[index - 1] : to;
      // Into the opening paragraph the phone sinks quickly, so it is gone before the first words arrive.
      // On a phone it also comes back up quickly for the first scene, so it has passed the text area before those words appear.
      const e = smooth(scenes[index].kind === 'low' ? clamp(t * 1.4) : !wide.matches && index && (scenes[index - 1].kind === 'low' || scenes[index].kind === 'exit') ? clamp(t * 1.6) : t);
      // A small lean in the direction of travel, gone again by the time the phone settles.
      const lean = Math.sin(Math.PI * e) * clamp((to.x - from.x) / 300, -1, 1) * 2.5;
      const now = {x: mix(from.x, to.x, e), y: mix(from.y, to.y, e), scale: mix(from.scale, to.scale, e), rotate: mix(from.rotate, to.rotate, e) + lean};
      setPhone(now);
      setGlow({x: now.x * 0.72, y: now.y * 0.72, scale: 0.85 + now.scale * 0.15});
      const near = from.lens || {x: (to.lens || lens).x, y: (to.lens || lens).y, s: 1}, far = to.lens || {x: near.x, y: near.y, s: 1};
      const aim = {x: mix(near.x, far.x, e), y: mix(near.y, far.y, e), s: mix(near.s, far.s, e)};
      if (hasGsap) gsap.to(lens, {...aim, duration: still.matches ? 0 : 0.55, ease: 'power2.out', overwrite: true, onUpdate: showLens});
      else { Object.assign(lens, aim); showLens(); }

      let clipIndex = t >= 0.5 ? index : index - 1;
      while (clipIndex > 0 && !scenes[clipIndex].clip) clipIndex -= 1;
      setClip(scenes[Math.max(0, clipIndex)].clip || order[0]);

      const travelled = y - lay.storyTop;
      const progress = clamp(travelled / Math.max(1, lay.storyHeight - vh));
      if (parts.length) {
        // A part's set comes in as its title screen reaches the middle of the window; before the first, the first.
        let part = 0;
        for (let i = 1; i < lay.parts.length; i++) if (lay.parts[i] <= y + vh * 0.5) part = i;
        showPart(part);
      }
      // A road that belongs to one part is travelled from that part's opening to the next part's.
      const along = roadPart < 0 ? progress : clamp((y + vh * 0.5 - lay.parts[roadPart]) / ((lay.parts[roadPart + 1] ?? lay.storyTop + lay.storyHeight) - lay.parts[roadPart]));
      moveMotif(travelled, along, vh);

      // On a phone the text runs edge to edge, so the background bows out while the opening paragraph or a block of
      // numbers is on screen and returns for the scenes with the device. A walkthrough has numbers part-way through,
      // so the background comes back once such a block has gone by. Written only when the value changes.
      if (!wide.matches) {
        const entered = (top, from, over) => top === null ? 0 : clamp((vh * from - (top - y)) / (vh * over));
        const reading = entered(lay.statement, 0.9, 0.3) * (1 - entered(lay.firstBeat, 0.95, 0.3));
        let clear = 1;
        for (const [top, bottom] of lay.numbers) clear *= 1 - entered(top, 1.05, 0.35) * (1 - clamp((vh * 0.4 - (bottom - y)) / (vh * 0.3)));
        const map = ((1 - reading) * clear).toFixed(2);
        if (map !== shownMap) { shownMap = map; motif.style.opacity = map; }
      } else if (shownMap) { shownMap = ''; motif.style.opacity = ''; }
    };

    fitPhone();
    drawRoad();
    measure();
    if (hasGsap) {
      // A phone's address bar sliding away resizes the window; rebuilding the page for that made scrolling hitch.
      ScrollTrigger.config({ignoreMobileResize: true});
      root.classList.add('has-story');
      ScrollTrigger.create({trigger: story, start: 'top bottom', end: 'bottom top', onUpdate: direct, onRefresh: () => { fitPhone(); drawRoad(); measure(); direct(); }});
      if (!still.matches) {
        gsap.from(rig, {y: innerHeight * 0.35, autoAlpha: 0, rotate: -6, duration: 1.4, ease: 'power4.out', delay: 0.15});

        const hero = story.querySelector('.hero');
        // The start is spelled out. Left to read it from the page, a load that begins part-way down (a refresh, or coming
        // back to the page) caught the title mid entrance, still invisible, and returned it to that on the way back up.
        // One tween per line, each a few pixels of scroll behind the one above, in place of a single staggered tween.
        [...hero.children].forEach((line, index) => {
          const top = () => story.offsetTop + hero.offsetTop + index * 16;
          gsap.fromTo(line, {y: 0, autoAlpha: 1}, {y: -90, autoAlpha: 0, ease: 'none', immediateRender: false, scrollTrigger: {start: top, end: () => top() + hero.offsetHeight * 0.5, scrub: 0.4, invalidateOnRefresh: true}});
        });

        // The opening paragraph lights up word by word.
        const statement = story.querySelector('.statement-text');
        statement.innerHTML = statement.textContent.split(/\s+/).map(word => `<span>${word}</span>`).join(' ');
        gsap.fromTo(statement.children, {opacity: 0.14}, {opacity: 1, stagger: 0.1, ease: 'none', scrollTrigger: {trigger: statement, start: 'top 72%', end: 'bottom 48%', scrub: 0.4}});
        // It arrives faint and only firms up once it is above the map along the bottom.
        gsap.fromTo(statement, {autoAlpha: 0, y: 40}, {autoAlpha: 1, y: 0, ease: 'none', immediateRender: true, scrollTrigger: {trigger: statement.parentElement, start: 'top 44%', end: 'top 2%', scrub: 0.4}});
        gsap.fromTo(statement, {y: 0, autoAlpha: 1}, {y: -60, autoAlpha: 0, immediateRender: false, ease: 'none', scrollTrigger: {trigger: statement, start: 'bottom 40%', end: 'bottom 10%', scrub: 0.4}});

        for (const copy of story.querySelectorAll('.beat-copy')) {
          // On a phone the text is pinned under the device. It has to be gone before the end of its scene releases it
          // (it would ride up into the device), and the first one waits for the device to arrive from below.
          const beat = copy.parentElement;
          const beatTop = () => beat.getBoundingClientRect().top + scrollY;
          // The soft-focus arrival is a wide-screen touch; a phone repainting blurred text on every frame is not worth it.
          const soft = wide.matches ? {filter: 'blur(8px)'} : {}, sharp = wide.matches ? {filter: 'blur(0px)'} : {};
          gsap.set([...copy.children], {autoAlpha: 0});  // hidden until their scene, including the staggered lines
          // On a wide screen the words appear once the phone has settled and they are clear of the road along the bottom,
          // then hold beside the phone until the next scene starts to move it.
          gsap.timeline({scrollTrigger: {trigger: beat, start: () => wide.matches ? beatTop() + parseFloat(getComputedStyle(beat).paddingTop) + copy.offsetHeight - innerHeight * 0.72 : copy === copies[0] ? 'top 46%' : 'top 92%', end: () => wide.matches ? beatTop() + beat.offsetHeight - innerHeight * 0.75 : 'bottom 100%', scrub: 0.5, invalidateOnRefresh: true}})
            .fromTo(copy, {'--veil': 0}, {'--veil': 1, duration: 0.2, ease: 'none'}, 0)
            .fromTo([...copy.children], {y: 44, autoAlpha: 0, ...soft}, {y: 0, autoAlpha: 1, ...sharp, stagger: 0.04, duration: 0.2, ease: 'power2.out', immediateRender: true}, 0)
            .to([...copy.children], {y: -50, autoAlpha: 0, ...soft, stagger: 0.03, duration: 0.16, ease: 'power2.in'}, 0.78)
            .to(copy, {'--veil': 0, duration: 0.2, ease: 'none'}, 0.8);
        }
      }
      document.fonts?.ready.then(() => ScrollTrigger.refresh());
    } else {
      addEventListener('scroll', direct, {passive: true});
    }
    addEventListener('resize', () => { scaleArt(); placeBits(); drawRoad(); direct(); });
    direct();
  }

  if (hasGsap && !still.matches) {
    const progress = document.querySelector('.progress');
    if (progress) gsap.fromTo(progress, {scaleX: 0}, {scaleX: 1, ease: 'none', scrollTrigger: {start: 0, end: 'max', scrub: 0.2}});

    // Figures count up once, the first time they are seen.
    for (const figure of document.querySelectorAll('[data-count]')) {
      const end = Number(figure.dataset.count);
      if (!Number.isFinite(end)) continue;
      const counter = {value: 0};
      figure.textContent = '0';
      gsap.to(counter, {value: end, duration: 1.6, ease: 'power3.out', scrollTrigger: {trigger: figure, start: 'top 85%', once: true}, onUpdate: () => { figure.textContent = Math.round(counter.value); }});
    }
    gsap.utils.toArray('.number').forEach((item, index) => gsap.from(item, {y: 60, opacity: 0, duration: 1, delay: index * 0.12, ease: 'power3.out', scrollTrigger: {trigger: item, start: 'top 90%', once: true}}));

    // Decisions travel sideways while the section holds still.
    const decisions = document.querySelector('.decisions');
    if (decisions) {
      gsap.matchMedia().add('(min-width: 900px)', () => {
        const track = decisions.querySelector('.decisions-track');
        const distance = () => Math.max(0, track.scrollWidth - track.clientWidth);
        // Plain sticky positioning holds the block; the section only needs the extra height to scroll through.
        const size = () => { decisions.style.height = `${innerHeight + distance()}px`; };
        size();
        const tween = gsap.to(track, {x: () => -distance(), ease: 'none', scrollTrigger: {trigger: decisions, start: 'top top', end: 'bottom bottom', scrub: 0.6, invalidateOnRefresh: true, onRefreshInit: size}});
        return () => { tween.scrollTrigger?.kill(); tween.kill(); decisions.style.height = ''; gsap.set(track, {clearProps: 'transform'}); };
      });
    }
    // Reels travel sideways the same way: the strip is held by sticky positioning and the scroll moves the track.
    // A counter names the screen at the left edge, and warms to the accent while a highlighted group passes.
    for (const reel of document.querySelectorAll('.reel')) {
      const view = reel.querySelector('.reel-window'), track = reel.querySelector('.reel-track');
      const count = reel.querySelector('.reel-count'), figure = count.querySelector('b'), bar = reel.querySelector('.reel-bar i');
      // Cards in a closing group (is-home) are where the strip ends up, not part of the count.
      const cards = [...track.querySelectorAll('.reel-group:not(.is-home) .reel-card')];
      let travel = 0, centres = [], reach = 0, shown = 0;
      // Layout is read here only, when the page is measured. Moving the strip is then arithmetic.
      const size = () => {
        const pad = parseFloat(getComputedStyle(view).paddingLeft);
        const left = track.getBoundingClientRect().left;
        travel = Math.max(0, track.scrollWidth - (view.clientWidth - pad * 2));
        centres = cards.map(card => { const box = card.getBoundingClientRect(); return box.left - left + box.width / 2; });
        reach = cards[0].offsetWidth * 0.7;
      };
      const mark = () => {
        const x = -gsap.getProperty(track, 'x');
        bar.style.transform = `scaleX(${travel ? clamp(x / travel).toFixed(4) : 0})`;
        let nearest = 1, best = Infinity;
        centres.forEach((centre, index) => { const gap = Math.abs(centre - x - reach); if (gap < best) { best = gap; nearest = index + 1; } });
        if (x > travel - 4) nearest = cards.length;
        if (nearest === shown) return;
        shown = nearest;
        figure.textContent = String(nearest).padStart(2, '0');
        count.classList.toggle('is-setup', Boolean(cards[nearest - 1].closest('.is-setup')));
      };
      size();
      // A short hold at each end, so the first and the last screens get a moment of their own.
      gsap.to(track, {x: () => -travel, ease: t => clamp((t - 0.06) / 0.86), onUpdate: mark, scrollTrigger: {trigger: reel, start: 'top top', end: 'bottom bottom', scrub: 0.5, invalidateOnRefresh: true, onRefreshInit: size}});
    }
    // The section arrives as one, a beat apart from top to bottom. Each piece used to wait for its own top to pass 90%
    // of the window, so the last line could sit below that mark, unseen, with the section centred on a short screen.
    [...document.querySelectorAll('.live-copy > *, .live-stage')].forEach((el, order) => gsap.from(el, {y: 50, opacity: 0, duration: 1, delay: Math.min(order, 5) * 0.06, ease: 'power3.out', scrollTrigger: {trigger: el.closest('.live'), start: 'top 72%', once: true}}));
    const next = document.querySelector('.next-title');
    if (next) gsap.from([...next.parentElement.children], {y: 16, opacity: 0, stagger: 0.05, duration: 0.6, ease: 'power3.out', scrollTrigger: {trigger: '.next', start: 'top 80%', once: true}});
  }

  // A desktop recording (the window in a walkthrough) plays while it is on screen. With reduced motion it waits to be asked.
  const windows = [...document.querySelectorAll('.window video')];
  if (windows.length) {
    const pick = clip => mp4 ? (clip.clientWidth * devicePixelRatio > 760 ? clip.dataset.large : clip.dataset.small) : clip.dataset.webm;
    if (still.matches) for (const clip of windows) { clip.controls = true; clip.src = pick(clip); }
    else {
      const watch = new IntersectionObserver(entries => {
        for (const {target, isIntersecting} of entries) {
          if (!isIntersecting) { target.pause(); continue; }
          if (!target.src) { target.preload = 'auto'; target.src = pick(target); }
          target.play().catch(() => {});
        }
      }, {threshold: 0.3});
      for (const clip of windows) watch.observe(clip);
    }
  }

  // Chapter index (walkthroughs): a pill that names the part on screen and opens into a list for jumping about.
  const index = document.querySelector('.index');
  if (index) {
    const details = index.querySelector('details'), number = index.querySelector('.index-num'), now = index.querySelector('.index-now');
    const links = [...index.querySelectorAll('a')].map(a => ({a, el: document.getElementById(a.hash.slice(1)), label: a.lastChild.textContent, n: a.querySelector('i').textContent})).filter(link => link.el);
    const parts = Number(index.dataset.parts);
    // Positions are read when the page is measured, never while it scrolls.
    let tops = [], stops = [], end = 0;
    const size = () => {
      tops = links.map(link => link.el.getBoundingClientRect().top + scrollY);
      // A chapter opener holds its title about a third of the way down its own height; everything else starts at its top.
      stops = links.map((link, at) => tops[at] + (link.el.classList.contains('chapter') ? link.el.offsetHeight * 0.3 : -16));
      end = root.scrollHeight - innerHeight * 1.5;
    };
    let current = null, queued = false;
    const update = () => {
      queued = false;
      const line = scrollY + innerHeight * 0.55;
      let here = null;
      links.forEach((link, at) => { if (tops[at] <= line) here = link; });
      index.classList.toggle('is-shown', Boolean(here) && scrollY < end);
      if (!here || here === current) return;
      current = here;
      number.textContent = here.n ? `${here.n} / ${parts}` : '';
      number.hidden = !here.n;
      now.textContent = here.label;
      for (const link of links) link.a.toggleAttribute('aria-current', link === here);
    };
    const remeasure = () => { size(); update(); };
    addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(update); } }, {passive: true});
    addEventListener('resize', remeasure);
    if (hasGsap) ScrollTrigger.addEventListener('refresh', remeasure);
    links.forEach((link, at) => link.a.addEventListener('click', event => {
      event.preventDefault();
      details.open = false;
      scrollTo({top: stops[at], behavior: still.matches ? 'auto' : 'smooth'});
    }));
    addEventListener('click', event => { if (details.open && !index.contains(event.target)) details.open = false; });
    addEventListener('keydown', event => { if (event.key === 'Escape') details.open = false; });
    addEventListener('load', remeasure);
    remeasure();
  }

  // The real prototype, loaded only when the reader reaches it.
  const dataNode = document.getElementById('flow-data');
  // A pen-drawn arrow along cubic segments [[p0, c1, c2, p1], ...], as an SVG path: a filled outline that swells and
  // tapers as a pen stroke does, and a head of two short uneven flicks (the live section's cue, Vibhore, 9 December 2026).
  const bez = ([a, b, c, d], t) => { const u = 1 - t; return [u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]]; };
  const along = (segs, n = 90) => { const pts = []; segs.forEach((seg, i) => { for (let k = i ? 1 : 0; k <= n; k++) pts.push(bez(seg, k / n)); }); return pts; };
  const penStroke = (pts, w, start = 0.35, end = 0.25, seed = 1) => {
    const left = [], right = [];
    for (let i = 0; i < pts.length; i++) {
      const t = i / (pts.length - 1), a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const len = Math.hypot(nx, ny) || 1; nx /= len; ny /= len;
      const press = Math.min(1, t / 0.12) * (1 - Math.pow(t, 3) * (1 - end)) * (start + (1 - start) * Math.min(1, t / 0.12));
      const half = Math.max(0.35, w * press * (1 + 0.08 * Math.sin(t * 9 + seed) + 0.05 * Math.sin(t * 23 + seed * 2)) / 2);
      left.push([pts[i][0] + nx * half, pts[i][1] + ny * half]); right.push([pts[i][0] - nx * half, pts[i][1] - ny * half]);
    }
    return 'M' + [...left, ...right.reverse()].map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') + 'Z';
  };
  const penArrow = (segs, w = 3, size = 13, spread = 0.5) => {
    const pts = along(segs), tip = pts[pts.length - 1], prev = pts[pts.length - 6], angle = Math.atan2(tip[1] - prev[1], tip[0] - prev[0]);
    const flick = (da, len, bend) => {
      const a = angle + Math.PI + da, end = [tip[0] + Math.cos(a) * len, tip[1] + Math.sin(a) * len];
      const mid = [(tip[0] + end[0]) / 2 + Math.cos(a + Math.PI / 2) * bend, (tip[1] + end[1]) / 2 + Math.sin(a + Math.PI / 2) * bend];
      return penStroke(along([[tip, mid, mid, end]], 20), w * 0.9, 0.9, 0.2);
    };
    return penStroke(pts, w) + flick(spread, size, 1.2) + flick(-spread * 0.9, size * 0.82, -1);
  };
  const live = document.querySelector('.live');
  if (dataNode && live) {
    const data = JSON.parse(dataNode.textContent);
    const phone = live.querySelector('.phone');
    const screen = phone.querySelector('.screen');
    const poster = screen.querySelector('.poster-still');
    const openButton = live.querySelector('.live-open');
    const picks = [...live.querySelectorAll('.live-scenes button')];
    // What covers the phone while a prototype loads: the name of the starting point and how far along it is.
    const veil = document.createElement('div');
    veil.className = 'live-veil';
    veil.setAttribute('aria-hidden', 'true');
    veil.innerHTML = '<b></b><span><i></i></span>';
    screen.append(veil);
    let current = data.first;
    let frame = null;
    let near = false;
    let run = 0, poll = 0, startedAt = 0, shownProgress = '';
    const scene = id => data.scenes.find(item => item.id === id) || data.scenes[0];
    // The note and arrow beside the phone (build.mjs, liveCue), pointing at the button that starts the journey: they come
    // in once most of the phone is on screen, even while the prototype loads. They go once
    // the reader moves onto the phone or touches the section, for the rest of that visit to the page. (Remembering that
    // across pages hid it from Vibhore for good after one look, 9 December 2026.)
    let cueGone = false, cueInView = false;
    const showCue = () => {
      if (cueGone || !cueInView || !live.dataset.state || live.classList.contains('is-cued')) return;
      live.classList.add('is-cued');
      placeCue();
    };
    // The note goes beside the phone as close to level with the button as it can without covering any of the copy on
    // the left (on narrower screens the chips reach almost to the phone), and the arrow is drawn from it to the button.
    const cueNote = live.querySelector('.cue-note'), cuePath = live.querySelector('.cue-arrow path');
    const placeCue = () => {
      if (cuePath && live.classList.contains('is-hint')) {
        // The arrow alone, a short stroke from just left of the phone to the new starting point's button.
        // From the right when the button is on the phone's right half and there is room beside the phone for it (Vibhore,
        // 9 December 2026); otherwise from the left as usual.
        const box = phone.getBoundingClientRect(), tap = scene(current).tap || [0, 0.45], target = box.height * tap[1];
        const right = tap[0] > 0.6 && box.right + 120 < document.documentElement.clientWidth, flip = x => right ? box.width - x : x;
        live.classList.toggle('is-hint-right', right);
        const start = [flip(-104), target - 56], end = [flip(14), target];
        cuePath.setAttribute('d', penArrow([[start, [flip(-98), start[1] + 36], [flip(-36), end[1] - 6], end]]));
        return;
      }
      if (!cueNote || !live.classList.contains('is-cued') || cueGone) return;
      const box = phone.getBoundingClientRect(), tap = scene(current).tap || [0, 0.45];
      const target = box.height * tap[1], w = 136, h = 120, left = -226, margin = 28;
      // The chips count as one block: a note tucked in a gap between them still reads as crowding them (Vibhore,
      // 9 December 2026), so it goes clear of the whole set, or beside it with room to spare.
      const blocks = [];
      const add = rect => blocks.push({l: rect.left - box.left, r: rect.right - box.left, t: rect.top - box.top, b: rect.bottom - box.top});
      for (const el of live.querySelectorAll('.live-copy > h2, .live-copy > p')) { const range = document.createRange(); range.selectNodeContents(el); add(range.getBoundingClientRect()); }
      const chips = [...live.querySelectorAll('.live-scenes > button')].map(el => el.getBoundingClientRect());
      if (chips.length) add({left: Math.min(...chips.map(r => r.left)), right: Math.max(...chips.map(r => r.right)), top: Math.min(...chips.map(r => r.top)), bottom: Math.max(...chips.map(r => r.bottom))});
      const clear = top => blocks.every(k => k.r + margin < left || k.l - margin > left + w || k.b + margin < top || k.t - margin > top + h);
      const ideal = target - 211;
      let top = null;
      for (let step = 0; step < 120 && top === null; step++) for (const at of [ideal - step * 8, ideal + step * 8]) if (top === null && at > -80 && at + h < box.height + 80 && clear(at)) top = at;
      if (top === null) { live.classList.add('is-cue-gone'); return; }
      live.classList.remove('is-cue-gone');
      cueNote.style.top = `${top}px`;
      cueNote.style.left = `${left}px`;
      // From the note's corner nearest the button to just inside the phone's edge, level with the button.
      const end = [14, target];
      const start = target > top + h + 20 ? [left + 128, top + 122] : target < top - 20 ? [left + 124, top - 4] : [left + w + 4, top + h / 2];
      const dy = end[1] - start[1], bend = Math.sign(dy) * Math.min(40, Math.abs(dy) * 0.5);
      cuePath.setAttribute('d', penArrow([[start, [start[0] + 10, start[1] + bend], [end[0] - 50, end[1] - Math.sign(dy) * 6], end]]));
    };
    addEventListener('resize', () => { if (live.classList.contains('is-cued') || live.classList.contains('is-hint')) placeCue(); });
    const dropCue = () => {
      dropHint();
      if (cueGone) return;
      cueGone = true;
      if (live.classList.contains('is-cued')) live.classList.add('is-cue-gone');
    };
    // After a chip switches the prototype, the arrow alone comes back to point at the new starting point's button,
    // until the reader moves onto the phone (Vibhore, 9 December 2026).
    const cueArrow = live.querySelector('.cue-arrow');
    const showHint = () => {
      if (!cueArrow) return;
      live.classList.remove('is-hint-gone');
      live.classList.add('is-hint');
      placeCue();
      cueArrow.style.animation = 'none';
      void cueArrow.offsetWidth;
      cueArrow.style.animation = '';
    };
    const dropHint = () => { if (live.classList.contains('is-hint')) live.classList.add('is-hint-gone'); };
    // The prototype's frame covers the phone, and the page does not hear the pointer going into it, so the cue goes when
    // the pointer comes within a few pixels of the phone or leaves the page for it. A tap inside the frame gives it focus, which blurs the page.
    const nearPhone = event => {
      const hinting = live.classList.contains('is-hint') && !live.classList.contains('is-hint-gone');
      if (!hinting && (cueGone || !live.classList.contains('is-cued'))) return;
      const box = phone.getBoundingClientRect();
      if (event.clientX > box.left - 24 && event.clientX < box.right + 24 && event.clientY > box.top - 24 && event.clientY < box.bottom + 24) dropCue();
    };
    addEventListener('pointermove', nearPhone, {passive: true});
    // Going into the frame, the last thing the page hears is the pointer leaving for it.
    document.addEventListener('pointerout', event => { if (event.relatedTarget ? phone.contains(event.relatedTarget) : true) nearPhone(event); });
    document.addEventListener('pointerover', event => { if (phone.contains(event.target)) dropCue(); });
    addEventListener('blur', () => { if (frame && document.activeElement === frame) dropCue(); });
    // A press on a chip puts the note away but leaves the arrow the chip brings back.
    live.addEventListener('pointerdown', event => { if (event.target.closest('.live-scenes button')) { cueGone = true; if (live.classList.contains('is-cued')) live.classList.add('is-cue-gone'); } else dropCue(); });
    live.addEventListener('keydown', event => { if (!event.target.closest('.live-scenes button')) dropCue(); });
    new IntersectionObserver(entries => { cueInView = entries[entries.length - 1].isIntersecting; showCue(); }, {threshold: 0.6}).observe(phone);
    const fit = () => { if (frame) frame.style.transform = `scale(${screen.clientWidth / data.width})`; };
    new ResizeObserver(fit).observe(screen);

    // Loading ahead. A prototype fetches every one of its images before it starts (tens of megabytes for some), so a
    // first press used to mean a long wait. While the section is on screen the files of the other starting points
    // are fetched quietly, one prototype at a time, so that a press finds them already on the machine. Nothing is
    // run or drawn: the files are read to the end and dropped, which is enough for the browser to keep them.
    const net = navigator.connection;
    const mayWarm = 'fetch' in window && 'AbortController' in window && !(net && (net.saveData || /2g|3g/.test(net.effectiveType || '')));
    const fileOf = id => new URL(scene(id).embed, location.href).pathname;
    const warmed = new Set();   // prototype files whose assets are on the machine
    let queue = [], busy = null, paused = true, reach = false, opened = false;
    const pull = async (url, signal, text) => {
      // Quietly while the reader is still on the way; at full speed once the first prototype is up and they are here.
      // Measured against the live prototypes: twelve at a time at normal priority brings in about 40% more in half a
      // minute than six at low priority.
      const response = await fetch(url, {signal, priority: opened ? 'auto' : 'low'});
      if (!response.ok) return '';
      if (text) return response.text();
      const reader = response.body && response.body.getReader();
      if (!reader) { await response.arrayBuffer(); return ''; }
      while (!(await reader.read()).done);
      return '';
    };
    const warm = async (id, signal) => {
      const page = new URL(scene(id).embed, location.href);
      const files = new Set(), styles = [], scripts = [];
      const add = (ref, base) => { try { const url = new URL(ref, base); if (url.origin === page.origin) files.add(url.href); } catch (error) {} };
      let list = '';
      const read = async at => {
        const markup = await pull(at, signal, true);
        for (const [, ref] of markup.matchAll(/<(?:script|link|img|source)\b[^>]*?\b(?:src|href)="([^"#]+)"/g)) {
          if (/-loader\.js/.test(ref)) list = ref;
          else if (/\.css(\?|$)/.test(ref)) styles.push(new URL(ref, at));
          else if (/\.m?js(\?|$)/.test(ref)) scripts.push(new URL(ref, at));
          else add(ref, at);
        }
        return markup;
      };
      const html = await read(page);
      if (list) {
        // The prototype's own list of what it needs before it can start.
        const found = (await pull(new URL(list, page), signal, true)).match(/prototypeAssets=(\{[\s\S]*?\});/);
        if (found) { const assets = JSON.parse(found[1]); for (const image of assets.images || []) add(image, page); if (assets.script) add(assets.script, page); }
        for (const script of scripts) add(script.href, page);
      } else {
        // The prototypes built another way fetch a list of their files from their script (IPL), or run in a page of
        // their own inside the first (the letter-style ones). Only files they name are asked for: a guess that
        // misses would put an error in the console.
        if (/id="experience"/.test(html)) await read(new URL('experience.html', page));
        for (const script of scripts) {
          add(script.href, page);
          if (script.origin !== page.origin) continue;
          for (const [, , name] of (await pull(script, signal, true)).matchAll(/fetch\((["'])([\w-]+\.json)/g)) {
            try { const listed = JSON.parse(await pull(new URL(name, page), signal, true)); for (const ref of Array.isArray(listed) ? listed : Object.keys(listed)) if (typeof ref === 'string' && /\.\w{2,5}$/.test(ref)) add(ref, page); }
            catch (error) { if (signal.aborted) throw error; }
          }
        }
      }
      for (const url of styles) {
        for (const [, ref] of (await pull(url, signal, true)).matchAll(/url\(\s*['"]?([^'")]+?)['"]?\s*\)/g)) if (!ref.startsWith('data:')) add(ref, url);
      }
      const todo = [...files];
      let next = 0;
      await Promise.all(Array.from({length: 12}, async () => {
        while (next < todo.length) await pull(todo[next++], signal).catch(error => { if (signal.aborted) throw error; });
      }));
    };
    const pump = () => {
      if (!mayWarm || paused || busy || !reach) return;
      while (queue.length && warmed.has(fileOf(queue[0]))) queue.shift();
      // Until the first prototype is showing, only its own files are fetched.
      if (!queue.length || (!opened && queue[0] !== data.first)) return;
      const id = queue[0], control = busy = new AbortController();
      warm(id, control.signal).then(() => { warmed.add(fileOf(id)); }, () => { if (!control.signal.aborted) queue = queue.filter(item => item !== id); }).then(() => { if (busy === control) busy = null; pump(); });
    };
    const hold = () => { paused = true; if (busy) { busy.abort(); busy = null; } };
    const resume = () => { paused = false; pump(); };
    // The pointer resting on a card is a fair sign of what comes next: its files go to the front.
    const prefer = id => {
      if (!mayWarm || warmed.has(fileOf(id)) || queue[0] === id) return;
      queue = [id, ...queue.filter(item => item !== id)];
      if (busy) { busy.abort(); busy = null; }
      pump();
    };

    const setProgress = value => {
      const text = value === null ? 'unsure' : clamp(value).toFixed(2);
      if (text === shownProgress) return;
      shownProgress = text;
      live.classList.toggle('is-unsure', value === null);
      if (value !== null) live.style.setProperty('--live-progress', text);
    };
    // How far along the prototype is. Each one shows its own loading screen while it fetches; this reads that screen
    // (the prototypes are on this site) so the page can show the real figure and step aside the moment the prototype
    // is ready. Waiting for the frame's load event instead left the old picture up with no sign of life.
    // The loading screens differ by prototype: these are the ones in use. One counts while it can be seen.
    const loaderIn = doc => {
      const el = doc.querySelector('#prototype-loader, #loading, #preloader, #loader-overlay');
      if (!el || el.hidden) return null;
      const style = doc.defaultView.getComputedStyle(el);
      return style.display === 'none' || style.visibility === 'hidden' || +style.opacity < 0.1 ? null : el;
    };
    const status = () => {
      try {
        const doc = frame.contentDocument;
        if (!doc || !doc.body || doc.location.href === 'about:blank' || doc.readyState === 'loading') return {progress: 0};
        // The letter-style prototypes run inside a frame of their own, which has the loading screen.
        const inner = doc.querySelector('iframe'), within = inner && inner.contentDocument;
        if (within && (within.location.href === 'about:blank' || within.readyState === 'loading' || !within.body)) return {progress: null};
        const loader = loaderIn(doc) || (within && loaderIn(within));
        if (loader) {
          // A button to press on it ("Try again") means it has given up: show it, that button is the way forward.
          if (loader.dataset.state === 'error' || loader.querySelector('button:not([hidden])')) return {ready: true};
          const bar = loader.querySelector('progress');
          return {progress: bar ? bar.value / (bar.max || 100) : null};
        }
        if (doc.body.classList.contains('prototype-loading')) return {progress: 1};
        return {ready: true};
      } catch (error) { return {foreign: true, progress: null}; }
    };
    const reveal = () => {
      clearTimeout(poll);
      phone.classList.add('is-live');
      live.dataset.state = 'live';
      opened = true;
      showCue();
      warmed.add(fileOf(current));
      resume();
    };
    const watch = mine => {
      if (mine !== run || !frame) return;
      const now = status();
      // Half a minute with nothing to show: step aside anyway, so whatever the prototype has to say can be seen.
      if (now.ready || performance.now() - startedAt > 30000) { reveal(); return; }
      setProgress(now.progress);
      poll = setTimeout(() => watch(mine), 60);
    };

    const load = id => {
      const next = scene(id), mine = ++run, old = frame;
      current = next.id;
      clearTimeout(poll);
      openButton.href = next.open;
      for (const pick of picks) pick.toggleAttribute('aria-current', pick.dataset.scene === current);
      frame = null;
      phone.classList.remove('is-live');
      live.dataset.state = '';
      if (!wide.matches || !near) { if (old) old.remove(); return; }
      // The picture of where this starting point begins goes up at once; the prototype takes over when it is ready.
      if (next.poster && poster.dataset.shows !== next.poster) { poster.dataset.shows = next.poster; poster.src = next.poster; }
      veil.firstChild.textContent = next.title;
      shownProgress = '';
      setProgress(0);
      live.dataset.state = 'loading';
      showCue();
      hold();  // the connection belongs to the prototype being opened
      startedAt = performance.now();
      // Taking a running prototype down can hold the page for a moment (half a second for the gift box animation),
      // so the card and the picture are painted first and the swap of frames comes after.
      const swap = () => {
        if (old) old.remove();
        if (mine !== run) return;
        frame = document.createElement('iframe');
        frame.title = 'Live prototype';
        frame.width = data.width;
        frame.height = data.height;
        frame.allow = 'fullscreen';
        frame.src = next.embed;
        frame.addEventListener('load', () => { if (mine === run && status().foreign) reveal(); }, {once: true});
        screen.insertBefore(frame, veil);
        fit();
        watch(mine);
      };
      if (old) requestAnimationFrame(() => setTimeout(swap, 0)); else swap();
    };
    const choose = pick => {
      // On a phone there is no room for a phone in a phone: open the flow itself.
      if (!wide.matches) { location.href = scene(pick.dataset.scene).open; return; }
      load(pick.dataset.scene);
      showHint();
    };
    let pressed = null, dwell = 0;
    for (const pick of picks) {
      // The ripple of a press starts where the finger or pointer came down, on every screen.
      pick.addEventListener('pointerdown', event => {
        const box = pick.getBoundingClientRect();
        pick.style.setProperty('--tap-x', `${event.clientX - box.left}px`);
        pick.style.setProperty('--tap-y', `${event.clientY - box.top}px`);
        pick.classList.remove('is-tapped');
        void pick.offsetWidth;
        pick.classList.add('is-tapped');
      });
      pick.addEventListener('animationend', event => { if (event.animationName === 'pick-ripple') pick.classList.remove('is-tapped'); });
      // With a mouse the switch starts as the button goes down, not when it comes back up; the click that follows
      // is then already spent. Touch and the keyboard arrive as a click.
      pick.addEventListener('pointerdown', event => { if (event.pointerType !== 'mouse' || event.button !== 0 || !wide.matches) return; pressed = pick; choose(pick); });
      pick.addEventListener('click', () => { if (pressed === pick) { pressed = null; return; } choose(pick); });
      pick.addEventListener('pointerenter', event => { if (event.pointerType !== 'mouse' || !wide.matches || !near) return; clearTimeout(dwell); dwell = setTimeout(() => prefer(pick.dataset.scene), 120); });
      pick.addEventListener('pointerleave', () => clearTimeout(dwell));
    }
    addEventListener('pointerup', () => setTimeout(() => { pressed = null; }, 0));
    new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting) || near) return;
      near = true;
      load(current);
    }, {rootMargin: '300px'}).observe(live);
    // Two screens out, the first prototype's files start to arrive, so it is ready by the time the reader is; the
    // other starting points follow once it is showing. Scrolled well away again, the fetching stops.
    let pictures = null;
    new IntersectionObserver(entries => {
      reach = entries[entries.length - 1].isIntersecting && wide.matches;
      if (!reach) { if (busy) { busy.abort(); busy = null; } return; }
      if (!pictures) {
        pictures = data.scenes.filter(item => item.poster).map(item => { const image = new Image(); image.src = item.poster; if (image.decode) image.decode().catch(() => {}); return image; });
        queue = [data.first, ...data.scenes.map(item => item.id).filter(id => id !== data.first)];
        paused = false;
      }
      pump();
    }, {rootMargin: '200% 0px'}).observe(live);
    wide.addEventListener('change', () => load(current));

    // A magnet: when scrolling slows down with the prototype within reach, the page pulls it to the middle with a
    // quick, firm move, so nobody has to nudge it into place by hand. It reaches almost half a screen either way.
    // It does not wait for the page to stop: a trackpad or a flick keeps coasting for a second or more, and waiting
    // for that made the magnet feel late (Vibhore, twice: "needs to be stronger", then "kicking in very late"). So a
    // coast that has been fast and has slowed below `slow` is caught in mid-glide. A slow drag never arms that; it
    // gets the short wait after stopping instead. A new wheel gesture, touch or key press takes the scroll back.
    if (hasGsap && !still.matches) {
      const pull = {y: 0};
      const slow = 0.55, fast = 1.1;  // pixels per millisecond
      let tween = null, idle = 0, held = false, armed = false;
      let lastY = scrollY, lastT = performance.now(), speed = 0, wheelSize = 0, wheelAt = 0;
      // While the magnet has the page, what is left of the coast must not move it. A browser will not let a script
      // cancel wheel steps part-way through a gesture, so the page is simply made unscrollable (the scrollbar gutter
      // is reserved, so nothing shifts) until the coast has run out. A wheel step that grows, or comes after a gap,
      // is the person scrolling again and gets the page back at once.
      let locked = false, watch = 0, lockedAt = 0;
      const unlock = () => { if (!locked) return; locked = false; clearInterval(watch); root.style.overflowY = ''; lastY = scrollY; lastT = performance.now(); speed = 0; };
      const lock = () => {
        locked = true; lockedAt = performance.now(); root.style.overflowY = 'hidden';
        watch = setInterval(() => { const now = performance.now(); if (now - lockedAt > 3000 || (!tween && now - wheelAt > 140)) unlock(); }, 50);
      };
      const release = () => { tween?.kill(); tween = null; unlock(); };
      const after = document.querySelector('.next') || document.querySelector('.foot');
      const settle = () => {
        if (held || tween || locked) return;
        // On a phone the frame and the button under it are centred together.
        const box = (wide.matches ? phone : phone.parentElement).getBoundingClientRect();
        const off = box.top + box.height / 2 - innerHeight / 2;
        if (Math.abs(off) < 2 || Math.abs(off) > innerHeight * 0.46) return;
        // Scrolled on to what comes after (the next project, the footer): leave the reader there.
        if (off < 0 && after && after.getBoundingClientRect().top < innerHeight * 0.82) return;
        armed = false;
        pull.y = scrollY;
        lock();
        // Once more after it lands: the section's entrance animation can still be moving the frame.
        tween = gsap.to(pull, {y: scrollY + off, duration: 0.24 + Math.min(0.3, Math.abs(off) / 1400), ease: 'power3.out', onUpdate: () => scrollTo(0, pull.y), onComplete: () => { tween = null; clearTimeout(idle); idle = setTimeout(settle, 650); }});
      };
      addEventListener('scroll', () => {
        if (tween || locked) return;
        const now = performance.now(), dt = Math.max(1, now - lastT);
        speed = dt > 120 ? 0 : speed * 0.5 + Math.abs(scrollY - lastY) / dt * 0.5;
        lastY = scrollY; lastT = now;
        clearTimeout(idle);
        if (speed > fast) armed = true;
        else if (armed && !held && speed < slow) { settle(); if (tween) return; }
        idle = setTimeout(() => { armed = false; settle(); }, 90);
      }, {passive: true});
      addEventListener('wheel', event => {
        const size = Math.abs(event.deltaY), now = performance.now();
        if (locked && (size > wheelSize + 6 || now - wheelAt > 140)) release();
        wheelSize = size; wheelAt = now;
      }, {passive: true});
      addEventListener('keydown', release);
      addEventListener('touchstart', () => { held = true; release(); }, {passive: true});
      for (const type of ['touchend', 'touchcancel']) addEventListener(type, () => { held = false; clearTimeout(idle); idle = setTimeout(settle, 90); }, {passive: true});
    }
  }
})();
