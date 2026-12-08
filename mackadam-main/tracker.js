// DIY analytics tracker for mackb.design
// Add to every page:  <script defer src="/tracker.js" data-endpoint="https://YOUR-WORKER.workers.dev/collect"></script>
// Custom events:      window.track('game_start', { level: 1 })   or   <button data-track="play_demo">
(function () {
  var tag = document.currentScript;
  var ENDPOINT = tag && tag.getAttribute('data-endpoint');
  if (!ENDPOINT || /^(localhost|127\.)/.test(location.hostname)) return;
  // Owner mode loads the panel and prevents this browser from adding analytics hits.
  try {
    var owner = !!localStorage.getItem('wk');
    if (owner || location.hash === '#owner') {
      var ps = document.createElement('script');
      ps.src = (tag && tag.src ? tag.src.replace(/tracker\.js.*$/, '') : '/') + 'owner-panel.js';
      document.head.appendChild(ps);
    }
    if (owner) { window.track = function () {}; return; }
  } catch (e) {}
  if (navigator.doNotTrack === '1' || navigator.globalPrivacyControl) return; // delete this line to count everyone

  var sid = '', pid = '', curPath = '', shown = 0, since = 0, maxScroll = 0, first = true;
  var rnd = function () { return Math.random().toString(36).slice(2, 12); };
  try { sid = sessionStorage.getItem('_sid') || rnd(); sessionStorage.setItem('_sid', sid); } catch (e) {}

  function send(o) {
    o.sid = sid; o.pid = pid; o.path = o.path || location.pathname; o.title = document.title;
    var body = JSON.stringify(o);
    if (navigator.sendBeacon) navigator.sendBeacon(ENDPOINT, body);
    else fetch(ENDPOINT, { method: 'POST', body: body, keepalive: true, mode: 'no-cors' });
  }

  function scrollPct() {
    var el = document.documentElement, max = el.scrollHeight - el.clientHeight;
    return max > 0 ? Math.min(100, Math.round(100 * el.scrollTop / max)) : 100;
  }
  addEventListener('scroll', function () { maxScroll = Math.max(maxScroll, scrollPct()); }, { passive: true });

  function leave() {
    if (since) { shown += Date.now() - since; since = 0; }
    if (pid) send({ type: 'leave', path: curPath, duration: Math.round(shown / 1000), scroll: maxScroll });
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') leave(); else if (!since) since = Date.now();
  });
  addEventListener('pagehide', leave);

  function pageview() {
    pid = rnd(); curPath = location.pathname; shown = 0; since = Date.now(); maxScroll = scrollPct();
    var q = new URLSearchParams(location.search), c = navigator.connection || {};
    var n = (performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || {};
    var o = {
      type: 'pageview', ref: first ? document.referrer : '',
      utm_source: q.get('utm_source'), utm_medium: q.get('utm_medium'), utm_campaign: q.get('utm_campaign'),
      screen: screen.width + 'x' + screen.height, viewport: innerWidth + 'x' + innerHeight, dpr: devicePixelRatio,
      lang: navigator.language, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, conn: c.effectiveType,
      touch: navigator.maxTouchPoints > 0 ? 1 : 0,
      dark: matchMedia('(prefers-color-scheme: dark)').matches ? 1 : 0,
      cores: navigator.hardwareConcurrency, mem: navigator.deviceMemory
    };
    if (first) { o.ttfb = n.responseStart; o.dcl = n.domContentLoadedEventEnd; o.load_ms = n.loadEventEnd; }
    first = false;
    send(o);
  }

  // single-page-app navigation support
  function nav() { if (curPath && location.pathname !== curPath) { leave(); pageview(); } }
  var push = history.pushState;
  history.pushState = function () { push.apply(this, arguments); nav(); };
  addEventListener('popstate', nav);

  // custom events, outbound links, downloads
  window.track = function (name, props) {
    send({ type: 'event', name: String(name).slice(0, 80), props: props ? JSON.stringify(props) : '' });
  };
  document.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('[data-track],a[href]');
    if (!el) return;
    if (el.hasAttribute('data-track')) return window.track(el.getAttribute('data-track'));
    if (el.host && el.host !== location.host) window.track('outbound', { url: el.href });
    else if (/\.(pdf|zip|mp3|wav|mp4|png|jpg|psd|ai)$/i.test(el.pathname)) window.track('download', { file: el.pathname });
  }, true);

  var go = function () { setTimeout(pageview, 0); };
  document.readyState === 'complete' ? go() : addEventListener('load', go);
})();
