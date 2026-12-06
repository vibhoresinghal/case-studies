(() => {
  const root = document.documentElement;
  const wide = matchMedia('(min-width: 960px)');
  const still = matchMedia('(prefers-reduced-motion: reduce)');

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

  // A phone that plays one flow. Loading a URL again restarts it.
  const mountPhone = phone => {
    const screen = phone.querySelector('.screen');
    let frame = null;
    let width = 360;
    const fit = () => { if (frame) frame.style.transform = `scale(${screen.clientWidth / width})`; };
    new ResizeObserver(fit).observe(screen);
    return {
      load(flow, scene) {
        this.clear();
        width = flow.width;
        phone.style.setProperty('--w', flow.width);
        phone.style.setProperty('--h', flow.height);
        frame = document.createElement('iframe');
        frame.title = 'Live prototype';
        frame.width = flow.width;
        frame.height = flow.height;
        frame.allow = 'fullscreen';
        frame.src = scene.embed;
        frame.addEventListener('load', () => phone.classList.add('is-live'), {once: true});
        screen.append(frame);
        fit();
      },
      clear() { frame?.remove(); frame = null; phone.classList.remove('is-live'); }
    };
  };

  // Index: one phone stays on screen while the story scrolls past it.
  const story = document.querySelector('.story');
  if (story) {
    const stage = story.querySelector('.story-stage');
    const videos = new Map([...stage.querySelectorAll('video')].map(video => [video.dataset.clip, video]));
    const order = [...videos.keys()];
    const word = stage.querySelector('.stage-word');
    const labelNumber = stage.querySelector('.stage-label-number');
    const labelTitle = stage.querySelector('.stage-label-title');
    let active = '';

    const warm = clip => { const video = videos.get(clip); if (video && !video.src) { video.preload = 'auto'; video.src = video.dataset.src; } };
    const setClip = clip => {
      if (clip === active || !videos.has(clip)) return;
      const previous = videos.get(active);
      active = clip;
      const video = videos.get(clip);
      warm(clip);
      warm(order[order.indexOf(clip) + 1]);
      for (const other of videos.values()) other.classList.toggle('is-on', other === video);
      previous?.pause();
      if (still.matches) return;
      try { video.currentTime = 0; } catch {}
      video.play().catch(() => {});
    };
    const setChapter = chapter => {
      stage.style.setProperty('--accent', chapter ? chapter.dataset.accent : 'transparent');
      stage.classList.toggle('in-chapter', Boolean(chapter));
      if (!chapter) return;
      word.textContent = chapter.dataset.title;
      labelNumber.textContent = chapter.dataset.number;
      labelTitle.textContent = chapter.dataset.title;
    };

    const chapters = [...story.querySelectorAll('.chapter')];
    const cues = [...story.querySelectorAll('[data-clip]:not(video)')];
    setClip(order[0]);

    if (window.gsap && window.ScrollTrigger) {
      gsap.registerPlugin(ScrollTrigger);
      root.classList.add('has-story');
      const phone = stage.querySelector('.phone');

      for (const cue of cues) ScrollTrigger.create({trigger: cue, start: 'top 62%', end: 'bottom 62%', onToggle: self => { if (self.isActive) setClip(cue.dataset.clip); }});
      chapters.forEach((chapter, index) => {
        ScrollTrigger.create({trigger: chapter, start: 'top 62%', end: 'bottom 62%', onToggle: self => {
          if (self.isActive) setChapter(chapter);
          else if ((index === 0 && self.direction < 0) || (index === chapters.length - 1 && self.direction > 0)) setChapter(null);
        }});
      });

      if (!still.matches) {
        // The phone rises in during the intro and leaves at the end.
        gsap.fromTo(phone, {yPercent: 62, scale: 0.86, rotate: -5}, {yPercent: 0, scale: 1, rotate: 0, ease: 'none', scrollTrigger: {trigger: '.intro', start: 'top top', end: 'bottom 55%', scrub: 0.6}});
        gsap.to(stage, {autoAlpha: 0, scale: 0.94, ease: 'none', scrollTrigger: {trigger: '.outro', start: 'top 95%', end: 'top 45%', scrub: 0.4}});
        gsap.to('.intro > *', {y: -70, autoAlpha: 0, stagger: 0.06, ease: 'none', scrollTrigger: {trigger: '.intro', start: 'top top', end: '55% top', scrub: 0.4}});

        for (const chapter of chapters) {
          const open = chapter.querySelector('.chapter-open');
          // The title drifts across behind the phone while its chapter opens.
          gsap.fromTo(word, {xPercent: 38}, {xPercent: -38, ease: 'none', immediateRender: false, scrollTrigger: {trigger: open, start: 'top bottom', end: 'bottom top', scrub: 0.5}});
          gsap.timeline({scrollTrigger: {trigger: open, start: 'top 85%', end: 'bottom 15%', scrub: 0.5}})
            .fromTo(word, {autoAlpha: 0}, {autoAlpha: 1, duration: 0.3, immediateRender: false})
            .to(word, {autoAlpha: 0, duration: 0.3}, 0.7);
          gsap.timeline({scrollTrigger: {trigger: open, start: 'top 80%', end: 'bottom 20%', scrub: 0.5}})
            .from(open.children, {y: 60, autoAlpha: 0, stagger: 0.08, duration: 0.35})
            .to(open.children, {y: -60, autoAlpha: 0, stagger: 0.05, duration: 0.3}, 0.7);
          // A small turn of the phone marks each new project.
          gsap.timeline({scrollTrigger: {trigger: open, start: 'top 90%', end: 'top 20%', scrub: 0.6}})
            .to(phone, {rotate: 3, scale: 0.95, duration: 0.5, ease: 'power1.inOut'})
            .to(phone, {rotate: 0, scale: 1, duration: 0.5, ease: 'power1.inOut'});

          for (const beat of chapter.querySelectorAll('.beat')) {
            const line = beat.querySelector('p');
            gsap.timeline({scrollTrigger: {trigger: beat, start: 'top 78%', end: 'bottom 22%', scrub: 0.5}})
              .fromTo(line, {y: 90, autoAlpha: 0, filter: 'blur(10px)'}, {y: 0, autoAlpha: 1, filter: 'blur(0px)', duration: 0.32, ease: 'power2.out'})
              .to(line, {y: -90, autoAlpha: 0, filter: 'blur(10px)', duration: 0.3, ease: 'power2.in'}, 0.7);
          }
          const close = chapter.querySelector('.chapter-close a');
          gsap.from(close, {y: 30, autoAlpha: 0, ease: 'none', scrollTrigger: {trigger: close, start: 'top 92%', end: 'top 70%', scrub: 0.4}});
        }
        gsap.from('.outro > *', {y: 50, autoAlpha: 0, stagger: 0.1, ease: 'none', scrollTrigger: {trigger: '.outro', start: 'top 70%', end: 'top 30%', scrub: 0.4}});
      }
      document.fonts?.ready.then(() => ScrollTrigger.refresh());
    }
  }

  // Project page: the prototype sits beside the story.
  const dataNode = document.getElementById('flow-data');
  const stage = document.querySelector('.stage');
  if (!dataNode || !stage) return;
  const data = JSON.parse(dataNode.textContent);
  const phone = mountPhone(stage.querySelector('.phone'));
  const select = stage.querySelector('select');
  const openLink = stage.querySelector('.open-flow');
  let current = data.first;
  let live = false;
  const scene = id => data.scenes.find(item => item.id === id) || data.scenes[0];

  const load = id => {
    current = scene(id).id;
    if (select) select.value = current;
    openLink.href = scene(current).open;
    for (const link of document.querySelectorAll('.scene-link')) link.classList.toggle('is-playing', live && link.dataset.scene === current);
    if (!wide.matches) return;
    phone.load(data, scene(current));
  };

  select?.addEventListener('change', () => { live = true; load(select.value); });
  stage.querySelector('.restart')?.addEventListener('click', () => load(current));

  // "Play ..." buttons drive the phone on wide screens and open the flow on phones.
  for (const link of document.querySelectorAll('.scene-link')) {
    link.addEventListener('click', event => {
      if (!wide.matches || event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      live = true;
      load(link.dataset.scene);
    });
  }

  const sync = () => { if (wide.matches) load(current); else phone.clear(); };
  wide.addEventListener('change', sync);
  sync();
})();
