// Shows the "John's live now" box only while halkstar13 is streaming on Twitch.
// No key needed. If the check fails for any reason, the box stays hidden.
(() => {
  const box = document.querySelector('[data-live-box]');
  if (!box) return;
  const CHANNEL = 'halkstar13';
  const CLOSED = 'ra-live-closed';
  const EVERY = 3 * 60 * 1000;
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const preview = local && new URLSearchParams(location.search).has('live'); // ?live on the local preview
  const store = {
    get: () => { try { return Number(sessionStorage.getItem(CLOSED)) || 0; } catch { return 0; } },
    set: () => { try { sessionStorage.setItem(CLOSED, Date.now()); } catch { /* private browsing */ } },
  };
  // The answer is shared between pages and tabs, so browsing around asks the service once every three minutes, not once a page.
  const SEEN = 'ra-live-seen';
  const recent = () => { try { const s = JSON.parse(localStorage.getItem(SEEN)); return s && Date.now() - s.at < EVERY ? s : null; } catch { return null; } };
  const keep = on => { try { localStorage.setItem(SEEN, JSON.stringify({ at: Date.now(), on })); } catch { /* private browsing */ } };
  let last = 0;

  const show = on => {
    const badge = document.querySelectorAll('[data-live-badge]');
    badge.forEach(b => { b.hidden = !on; });
    const visible = on && !store.get();
    if (visible && box.hidden) {
      const img = box.querySelector('[data-live-thumb]');
      if (img && !preview) {
        img.onerror = () => { img.hidden = true; };
        img.src = `https://static-cdn.jtvnw.net/previews-ttv/live_user_${CHANNEL}-440x248.jpg?t=${Math.floor(Date.now() / 300000)}`;
      } else if (img) img.hidden = true;
    }
    box.hidden = !visible;
  };

  async function check() {
    if (document.hidden || Date.now() - last < EVERY - 1000) return;
    last = Date.now();
    if (preview) return show(true);
    const known = recent();
    if (known) return show(known.on);
    try {
      const stop = new AbortController();
      const timer = setTimeout(() => stop.abort(), 8000);
      const res = await fetch(`https://decapi.me/twitch/uptime/${CHANNEL}`, { signal: stop.signal, referrerPolicy: 'no-referrer', credentials: 'omit' });
      clearTimeout(timer);
      const text = res.ok ? await res.text() : '';
      const on = /^\s*\d+\s+(second|minute|hour|day|week)s?\b/i.test(text); // "2 hours, 3 minutes" when live
      keep(on); show(on);
    } catch { keep(false); show(false); }
  }

  box.querySelector('[data-live-close]')?.addEventListener('click', () => { store.set(); box.hidden = true; });
  document.addEventListener('visibilitychange', check);
  setInterval(check, EVERY);
  check();
})();
