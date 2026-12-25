// Small helpers for every page. Every page still reads and links properly without this file.
(() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Video: swap the still for YouTube's player, at a moment if one was asked for.
  const video = document.querySelector('[data-video]');
  const play = t => {
    if (!video) return;
    const f = document.createElement('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${video.dataset.video}?autoplay=1&rel=0&start=${t || 0}`;
    f.title = video.dataset.title; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true;
    video.replaceChildren(f); video.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' }); f.focus({ preventScroll: true });
  };
  video?.querySelector('a').addEventListener('click', e => { e.preventDefault(); play(0); });
  document.querySelectorAll('[data-at]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); play(a.dataset.at); }));

  // Contents: open beside the page on wide screens, folded on phones; mark the section being read.
  const toc = document.querySelector('.toc'), wide = matchMedia('(min-width: 1100px)');
  if (toc) {
    const fit = () => { toc.open = wide.matches; }; fit(); wide.addEventListener('change', fit);
    const links = [...toc.querySelectorAll('a[href^="#"]')];
    const seen = links.map(a => document.getElementById(a.hash.slice(1)));
    const mark = () => { let i = -1; seen.forEach((s, n) => { if (s && s.getBoundingClientRect().top < innerHeight * .35) i = n; }); links.forEach((a, n) => n === i ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')); };
    addEventListener('scroll', mark, { passive: true }); mark();
    toc.addEventListener('click', e => { if (e.target.closest('a') && !wide.matches) toc.open = false; });
  }

  // Clips: play while on screen, never for reduced motion, always with a pause button.
  document.querySelectorAll('.clip video').forEach(v => {
    const b = v.parentElement.querySelector('.clip__toggle'); let stopped = calm;
    const show = () => { b.setAttribute('aria-label', v.paused ? 'Play clip' : 'Pause clip'); b.querySelector('use').setAttribute('href', v.paused ? '#i-play' : '#i-pause'); };
    v.addEventListener('play', show); v.addEventListener('pause', show); b.hidden = false; show();
    b.addEventListener('click', () => { stopped = !v.paused; v.paused ? v.play() : v.pause(); });
    new IntersectionObserver(([e]) => { if (e.isIntersecting && !stopped) v.play().catch(() => {}); else v.pause(); }, { threshold: .4 }).observe(v);
  });

  // Hero list: role buttons and search. The chosen role is kept in the address, so it can be linked.
  const list = document.querySelector('[data-heroes]');
  if (list) {
    const tiles = [...list.children], q = document.querySelector('[data-hero-search]'), out = document.querySelector('[data-hero-count]'), btns = [...document.querySelectorAll('[data-role]')];
    let role = btns.some(b => b.dataset.role === location.hash.slice(1)) ? location.hash.slice(1) : 'all';
    const run = () => {
      const s = q.value.trim().toLowerCase(); let n = 0;
      tiles.forEach(t => { const ok = (role === 'all' || t.dataset.tags.split(' ').includes(role)) && t.dataset.name.includes(s); t.hidden = !ok; n += ok; });
      btns.forEach(b => b.setAttribute('aria-pressed', b.dataset.role === role));
      out.textContent = n ? `${n} ${n === 1 ? 'hero' : 'heroes'}` : 'No hero matches. Clear the search or choose All.';
    };
    btns.forEach(b => b.addEventListener('click', () => { role = b.dataset.role; history.replaceState(null, '', role === 'all' ? location.pathname + location.search : '#' + role); run(); }));
    q.value = new URLSearchParams(location.search).get('q') || '';
    q.addEventListener('input', run); run();
  }

  // Daisy's wardrobe: press a costume to see its ultimate.
  document.querySelectorAll('.wardrobe button').forEach(b => b.addEventListener('click', () => {
    const img = b.querySelector('img'), on = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', on); img.src = on ? b.dataset.ult : b.dataset.still;
    img.style.setProperty('--w', on ? b.dataset.uw : img.getAttribute('width')); img.style.setProperty('--h', on ? b.dataset.uh : img.getAttribute('height'));
  }));
})();


// Lessons finished, kept in this browser only.
(() => {
  const KEY = 'ra-done';
  const read = () => { try { return new Set(JSON.parse(localStorage.getItem(KEY)) || []); } catch { return new Set(); } };
  const save = s => { try { localStorage.setItem(KEY, JSON.stringify([...s])); return true; } catch { return false; } };
  const rows = [...document.querySelectorAll('.course [data-lesson]')];
  const paint = () => {
    const done = read();
    rows.forEach(r => r.toggleAttribute('data-finished', done.has(r.dataset.lesson)));
    const n = rows.filter(r => done.has(r.dataset.lesson)).length, last = rows.findLastIndex(r => done.has(r.dataset.lesson)), next = rows.slice(last + 1).find(r => !done.has(r.dataset.lesson)) || rows.find(r => !done.has(r.dataset.lesson));
    document.querySelectorAll('[data-progress]').forEach(p => { p.hidden = !n; p.textContent = n === rows.length ? `All ${n} lessons done. Nice work.` : `${n} of ${rows.length} lessons done.`; });
    const go = document.querySelector('[data-resume]');
    if (go && n && next) { go.href = next.getAttribute('href'); go.textContent = `Carry on at lesson ${next.dataset.lesson}`; }
  };
  const box = document.querySelector('[data-done]');
  if (box) {
    const b = box.querySelector('button'), id = box.dataset.done; box.hidden = false;
    const show = () => { const on = read().has(id); b.setAttribute('aria-pressed', on); b.textContent = on ? `Lesson ${id} is done` : `Mark lesson ${id} as done`; };
    b.addEventListener('click', () => { const s = read(); s.has(id) ? s.delete(id) : s.add(id); save(s); show(); }); show();
  }
  paint(); addEventListener('pageshow', paint);
})();

// Search page. The index is made by Pagefind when the site is built, so nothing is sent anywhere.
(async () => {
  const q = document.querySelector('[data-search]'); if (!q) return;
  const out = document.querySelector('[data-search-results]'), status = document.querySelector('[data-search-status]');
  const say = t => { status.textContent = t; }, idle = status.textContent;
  let pf, turn = 0;
  const run = async () => {
    const term = q.value.trim(), mine = ++turn;
    history.replaceState(null, '', term ? `?q=${encodeURIComponent(term)}` : location.pathname);
    if (!term) { out.replaceChildren(); return say(idle); }
    try { pf ??= await import('/pagefind/pagefind.js'); } catch { return say("Search didn't load. Try refreshing the page."); }
    const found = await pf.search(term); const top = await Promise.all(found.results.slice(0, 20).map(r => r.data()));
    if (mine !== turn) return;
    out.replaceChildren(...top.map(r => {
      const li = document.createElement('li'), a = document.createElement('a'), s = document.createElement('span'), b = document.createElement('b'), p = document.createElement('small');
      a.className = 'lesson-row lesson-row--plain'; a.href = r.url;
      b.textContent = `${r.meta.title}${r.filters?.type ? ` (${r.filters.type[0].toLowerCase()})` : ''}`;
      p.innerHTML = r.excerpt; // Pagefind escapes the page text and adds only <mark>
      s.append(b, p); a.append(s); li.append(a); return li;
    }));
    say(found.results.length ? `${found.results.length} ${found.results.length === 1 ? 'page' : 'pages'} for "${term}"${found.results.length > 20 ? ', best 20 shown' : ''}` : `Nothing for "${term}". Try a hero or ability name.`);
  };
  q.value = new URLSearchParams(location.search).get('q') || ''; q.form.addEventListener('submit', e => { e.preventDefault(); run(); });
  let t; q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(run, 200); });
  if (q.value) run(); q.focus({ preventScroll: true });
})();

// Marked pictures open larger, where there's room for the words beside each number.
(() => {
  const pics = [...document.querySelectorAll('.marked__pic')]; if (!pics.length || !window.HTMLDialogElement) return;
  const box = document.createElement('dialog'); box.className = 'zoom'; box.setAttribute('aria-label', 'Larger picture');
  const hold = document.createElement('div'); hold.className = 'marked';
  const shut = document.createElement('button'); shut.type = 'button'; shut.className = 'zoom__close'; shut.textContent = 'Close';
  box.append(shut, hold); document.body.append(box);
  shut.addEventListener('click', () => box.close()); box.addEventListener('click', e => { if (e.target === box) box.close(); });
  pics.forEach(p => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'marked__zoom'; b.setAttribute('aria-label', `Show larger: ${p.querySelector('img')?.alt || 'picture'}`);
    b.addEventListener('click', () => { const c = p.cloneNode(true); c.querySelector('.marked__zoom')?.remove(); hold.replaceChildren(c); box.showModal(); });
    p.append(b);
  });
})();
