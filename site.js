(() => {
  const root = document.documentElement;
  const wide = matchMedia('(min-width: 900px)');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const hasGsap = Boolean(window.gsap && window.ScrollTrigger);
  if (hasGsap) gsap.registerPlugin(ScrollTrigger);
  const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = t => t * t * (3 - 2 * t);

  // Theme: shares the saved choice with the rest of vibhoresinghal.com.
  const toggle = document.querySelector('.theme-toggle');
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const syncTheme = () => {
    const dark = root.classList.contains('is-dark');
    themeColor?.setAttribute('content', dark ? '#141311' : '#f4f1ea');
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

  // Clips: small files on phones, loaded only when needed. H.264 mp4 wherever the browser plays it
  // (Safari and iOS need it); the webm copy is for the few browsers that ship without H.264.
  const mp4 = Boolean(document.createElement('video').canPlayType('video/mp4; codecs="avc1.640028"'));
  const warm = video => {
    if (!video || video.src) return;
    const {mp4: large, mp4Small: small, src: largeWebm, srcSmall: smallWebm} = video.dataset;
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
        gsap.from(door, {y: 70, autoAlpha: 0, duration: 1, ease: 'power3.out', scrollTrigger: {trigger: door, start: 'top 92%', once: true}});
      }
    }
  }

  // Project story: one phone stays on screen and is directed by the scenes scrolling past.
  const story = document.querySelector('.story');
  if (story) {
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

    // Where the phone sits for a scene, in pixels from the centre of the screen.
    const pose = scene => {
      const vw = innerWidth, vh = innerHeight, mobile = !wide.matches;
      const width = phone.offsetWidth, height = phone.offsetHeight;
      const side = Math.min(vw * 0.2, 290);
      const base = {x: 0, y: mobile ? -vh * 0.13 : 0, scale: 1, rotate: 0};
      if (scene.kind === 'hero') {
        // Sit just under the title block, whatever its height, with enough phone left in view.
        const last = scene.el.querySelector('.facts') || scene.el.lastElementChild;
        const bottom = story.offsetTop + scene.el.offsetTop + last.offsetTop + last.offsetHeight;
        const top = Math.min(bottom + (mobile ? 36 : 52), vh * 0.72);
        return {x: 0, y: top + height / 2 - vh / 2, scale: 1, rotate: 0};
      }
      if (scene.kind === 'low') return {x: 0, y: vh * 0.6 + height * 0.1, scale: 0.9, rotate: 0};
      if (scene.kind === 'exit') return {x: 0, y: vh * 0.5 + height * 0.7, scale: 0.84, rotate: 3};
      if (!mobile) base.x = scene.kind === 'left' ? -side : side;
      if (scene.zoom) {
        const [fx, fy, zoom] = scene.zoom;
        const scale = mobile ? Math.min(zoom, 1.28) : zoom;
        base.scale = scale;
        base.x += (0.5 - fx) * width * scale;
        base.y += (0.5 - fy) * height * scale * (mobile ? 0.55 : 1);
      }
      return base;
    };

    // Decoration behind the phone, drawn per project and drifting with the scroll.
    const motif = stage.querySelector('.motif');
    const kind = story.dataset.motif;
    let seed = 7;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const shapes = {pixels: 18, petals: 12, cards: 7, pills: 8, road: 9, dots: 10}[kind] || 0;
    const bits = Array.from({length: shapes}, (_, index) => {
      const el = document.createElement('i');
      el.className = `bit bit-${kind} tone-${index % 4}`;
      const depth = 0.25 + random() * 0.75;
      // Keep the middle of the screen, where the phone sits, mostly clear.
      const edge = random() < 0.5 ? random() * 30 : 70 + random() * 30;
      el.style.left = `${edge}%`;
      el.style.setProperty('--size', (0.5 + depth * 0.9).toFixed(2));
      motif.append(el);
      return {el, depth, top: random(), spin: (random() - 0.5) * 50};
    });
    let road = null;
    const drawRoad = () => {
      if (kind !== 'road') return;
      const w = stage.clientWidth, h = stage.clientHeight;
      const d = `M${-0.05 * w} ${0.16 * h} C${0.2 * w} ${0.02 * h} ${0.36 * w} ${0.2 * h} ${0.2 * w} ${0.4 * h} S${0.02 * w} ${0.72 * h} ${0.3 * w} ${0.8 * h} S${0.74 * w} ${0.5 * h} ${0.84 * w} ${0.7 * h} S${0.8 * w} ${1.02 * h} ${1.06 * w} ${0.9 * h}`;
      motif.querySelector('svg')?.remove();
      motif.insertAdjacentHTML('afterbegin', `<svg class="road" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><defs><mask id="road-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}"><path class="road-draw" d="${d}"/></mask></defs><g mask="url(#road-mask)"><path class="road-bed" d="${d}"/><path class="road-line" d="${d}"/></g></svg>`);
      const path = motif.querySelector('.road-draw');
      const length = path.getTotalLength();
      path.style.strokeDasharray = length;
      road = {path, length};
    };

    const setPhone = hasGsap ? values => gsap.to(phone, {...values, duration: still.matches ? 0 : 0.55, ease: 'power2.out', overwrite: true}) : values => { phone.style.transform = `translate(${values.x}px, ${values.y}px) scale(${values.scale}) rotate(${values.rotate}deg)`; };

    const glow = document.createElement('i');
    glow.className = 'glow';
    rig.prepend(glow);
    const setGlow = hasGsap ? values => gsap.to(glow, {...values, duration: still.matches ? 0 : 0.9, ease: 'power2.out', overwrite: true}) : () => {};

    const direct = () => {
      const vh = innerHeight;
      let index = 0, t = 1;
      scenes.forEach((scene, i) => {
        if (!i) return;
        const p = clamp((vh * 0.92 - scene.el.getBoundingClientRect().top) / (vh * 0.7));
        if (p > 0) { index = i; t = p; }
      });
      const to = pose(scenes[index]);
      const from = index ? pose(scenes[index - 1]) : to;
      const e = smooth(t);
      // A small lean in the direction of travel, gone again by the time the phone settles.
      const lean = Math.sin(Math.PI * e) * clamp((to.x - from.x) / 300, -1, 1) * 2.5;
      const now = {x: mix(from.x, to.x, e), y: mix(from.y, to.y, e), scale: mix(from.scale, to.scale, e), rotate: mix(from.rotate, to.rotate, e) + lean};
      setPhone(now);
      setGlow({x: now.x * 0.72, y: now.y * 0.72, scale: 0.85 + now.scale * 0.15});

      let clipIndex = t >= 0.5 ? index : index - 1;
      while (clipIndex > 0 && !scenes[clipIndex].clip) clipIndex -= 1;
      setClip(scenes[Math.max(0, clipIndex)].clip || order[0]);

      const rect = story.getBoundingClientRect();
      const travelled = -rect.top;
      const progress = clamp(travelled / Math.max(1, rect.height - vh));
      for (const bit of bits) {
        const span = vh * 1.3;
        const y = (((bit.top * span - travelled * bit.depth * 0.32) % span) + span) % span - vh * 0.15;
        bit.el.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0) rotate(${(bit.spin + travelled * bit.depth * 0.02).toFixed(1)}deg) scale(var(--size))`;
      }
      if (road) road.path.style.strokeDashoffset = road.length * (1 - progress);
    };

    drawRoad();
    if (hasGsap) {
      root.classList.add('has-story');
      ScrollTrigger.create({trigger: story, start: 'top bottom', end: 'bottom top', onUpdate: direct, onRefresh: () => { drawRoad(); direct(); }});
      if (!still.matches) {
        gsap.from(rig, {y: innerHeight * 0.35, autoAlpha: 0, rotate: -6, duration: 1.4, ease: 'power4.out', delay: 0.15});

        const hero = story.querySelector('.hero');
        gsap.to([...hero.children], {y: -90, autoAlpha: 0, stagger: 0.04, ease: 'none', scrollTrigger: {trigger: hero, start: 'top top', end: '55% top', scrub: 0.4}});

        // The opening paragraph lights up word by word.
        const statement = story.querySelector('.statement-text');
        statement.innerHTML = statement.textContent.split(/\s+/).map(word => `<span>${word}</span>`).join(' ');
        gsap.fromTo(statement.children, {opacity: 0.14}, {opacity: 1, stagger: 0.1, ease: 'none', scrollTrigger: {trigger: statement, start: 'top 72%', end: 'bottom 48%', scrub: 0.4}});
        gsap.to(statement, {y: -60, autoAlpha: 0, ease: 'none', scrollTrigger: {trigger: statement, start: 'bottom 40%', end: 'bottom 10%', scrub: 0.4}});

        for (const copy of story.querySelectorAll('.beat-copy')) {
          // On a phone the text is pinned under the device, so one beat hands over to the next without overlap.
          gsap.timeline({scrollTrigger: {trigger: copy.parentElement, start: () => wide.matches ? 'top 70%' : 'top 75%', end: () => wide.matches ? 'bottom 30%' : 'bottom 75%', scrub: 0.5, invalidateOnRefresh: true}})
            .fromTo(copy, {'--veil': 0}, {'--veil': 1, duration: 0.2, ease: 'none'}, 0)
            .fromTo([...copy.children], {y: 70, autoAlpha: 0, filter: 'blur(8px)'}, {y: 0, autoAlpha: 1, filter: 'blur(0px)', stagger: 0.05, duration: 0.3, ease: 'power2.out'}, 0)
            .to([...copy.children], {y: -70, autoAlpha: 0, filter: 'blur(8px)', stagger: 0.03, duration: 0.26, ease: 'power2.in'}, 0.74)
            .to(copy, {'--veil': 0, duration: 0.2, ease: 'none'}, 0.8);
        }
      }
      document.fonts?.ready.then(() => ScrollTrigger.refresh());
    } else {
      addEventListener('scroll', direct, {passive: true});
    }
    addEventListener('resize', () => { drawRoad(); direct(); });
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
    gsap.utils.toArray('.number').forEach((item, index) => gsap.from(item, {y: 60, autoAlpha: 0, duration: 1, delay: index * 0.12, ease: 'power3.out', scrollTrigger: {trigger: item, start: 'top 90%', once: true}}));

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
    for (const el of document.querySelectorAll('.live-copy > *, .live-stage')) gsap.from(el, {y: 50, autoAlpha: 0, duration: 1, ease: 'power3.out', scrollTrigger: {trigger: el, start: 'top 90%', once: true}});
    const next = document.querySelector('.next-title');
    if (next) gsap.from([...next.parentElement.children], {y: 60, autoAlpha: 0, stagger: 0.08, duration: 1, ease: 'power3.out', scrollTrigger: {trigger: '.next', start: 'top 80%', once: true}});
  }

  // The real prototype, loaded only when the reader reaches it.
  const dataNode = document.getElementById('flow-data');
  const live = document.querySelector('.live');
  if (dataNode && live) {
    const data = JSON.parse(dataNode.textContent);
    const phone = live.querySelector('.phone');
    const screen = phone.querySelector('.screen');
    const openLink = live.querySelector('.open-flow');
    const chips = [...live.querySelectorAll('.live-scenes button')];
    let current = data.first;
    let frame = null;
    let near = false;
    const scene = id => data.scenes.find(item => item.id === id) || data.scenes[0];
    const fit = () => { if (frame) frame.style.transform = `scale(${screen.clientWidth / data.width})`; };
    new ResizeObserver(fit).observe(screen);

    const load = id => {
      current = scene(id).id;
      openLink.href = scene(current).open;
      for (const chip of chips) chip.toggleAttribute('aria-current', chip.dataset.scene === current);
      frame?.remove();
      frame = null;
      phone.classList.remove('is-live');
      if (!wide.matches || !near) return;
      frame = document.createElement('iframe');
      frame.title = 'Live prototype';
      frame.width = data.width;
      frame.height = data.height;
      frame.allow = 'fullscreen';
      frame.src = scene(current).embed;
      frame.addEventListener('load', () => phone.classList.add('is-live'), {once: true});
      screen.append(frame);
      fit();
    };
    for (const chip of chips) chip.addEventListener('click', () => {
      // On a phone there is no room for a phone in a phone: open the flow itself.
      if (!wide.matches) { location.href = scene(chip.dataset.scene).open; return; }
      load(chip.dataset.scene);
    });
    live.querySelector('.restart').addEventListener('click', () => load(current));
    new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting) || near) return;
      near = true;
      load(current);
    }, {rootMargin: '300px'}).observe(live);
    wide.addEventListener('change', () => load(current));
  }
})();
