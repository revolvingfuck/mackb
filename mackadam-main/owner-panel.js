// Owner-only floating stats panel for mackb.design.
// tracker.js loads this only in a browser that has the stats key saved, or when a page is opened with #owner.
// It contains no secrets: without your key it can only show a key box.
(function () {
  if (window.__ownerPanel) return;
  window.__ownerPanel = 1;
  var LS = localStorage, D = null, msg = '';
  var el = document.querySelector('script[data-endpoint]');
  var base = LS.getItem('wu') || (el ? el.getAttribute('data-endpoint').replace(/\/collect.*$/, '') : '');
  var key = LS.getItem('wk') || '', days = LS.getItem('wd') || '7', min = LS.getItem('wmin') === '1';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var num = function (n) { return Number(n || 0).toLocaleString(); };

  var host = document.createElement('div');
  host.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:2147483647';
  var root = host.attachShadow({ mode: 'open' });
  root.innerHTML = '<style>' +
    '*{box-sizing:border-box}' +
    '.p{font:12px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;color:#e8e8f2;background:rgba(11,11,20,.6);-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);border:1px solid rgba(255,255,255,.18);border-radius:16px;box-shadow:0 12px 40px rgba(0,0,0,.4);padding:12px;width:min(280px,calc(100vw - 24px))}' +
    '.p.s{width:auto;padding:2px;border-radius:999px}' +
    '.h{display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:8px}.h b{font-size:13px}' +
    'button,select,input{font:inherit;color:inherit;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.15);border-radius:8px;padding:3px 7px;cursor:pointer}' +
    'input{width:100%;margin-bottom:8px;padding:7px;cursor:text}' +
    '.b{width:100%;padding:7px;background:#f43f7a;border-color:#f43f7a;color:#fff}' +
    '.pill{border:0;background:none;padding:6px 12px;font-weight:600}' +
    '.n{display:flex;gap:18px;margin-bottom:6px}.n b{display:block;font-size:22px}.n div{color:#a8a8c0}' +
    '.t{margin:8px 0 4px;color:#a8a8c0;font-size:10px;text-transform:uppercase;letter-spacing:.06em}' +
    '.r{display:flex;justify-content:space-between;gap:8px}.r span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.r span:last-child{color:#a8a8c0;white-space:nowrap}' +
    '.e{color:#f43f7a;margin-top:6px}svg{width:100%;height:40px;display:block}' +
    '</style><div class="p" id="p"></div>';
  (document.body || document.documentElement).appendChild(host);

  function hdr() {
    var o = [['1', '24h'], ['7', '7d'], ['30', '30d']].map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === days ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('');
    return '<div class="h"><b>Analytics</b><span><select id="d">' + o + '</select> <button id="m" title="Minimize">&ndash;</button> <button id="x" title="Disconnect">&times;</button></span></div>';
  }
  function spark() {
    var d = D.by_day, max = Math.max(1, d.length ? Math.max.apply(null, d.map(function (x) { return x.views; })) : 1);
    if (d.length < 2) return '';
    var pts = d.map(function (x, i) { return (i * 256 / (d.length - 1)).toFixed(1) + ',' + (38 - 36 * x.views / max).toFixed(1); }).join(' ');
    return '<svg viewBox="0 0 256 40" preserveAspectRatio="none"><polyline points="' + pts + '" fill="none" stroke="#22c55e" stroke-width="2"/></svg>';
  }
  function draw() {
    var p = root.getElementById('p');
    p.className = min && key ? 'p s' : 'p';
    if (!key) {
      p.innerHTML = '<div class="h"><b>Owner view</b></div><input id="k" type="password" placeholder="Stats key"><button class="b" id="c">Connect</button><div class="e">' + esc(msg) + '</div>';
      return;
    }
    if (min) { p.innerHTML = '<button class="pill" id="m">Analytics &#9656;</button>'; return; }
    if (!D) { p.innerHTML = hdr() + '<div class="e">' + esc(msg || 'Loading\u2026') + '</div>'; return; }
    var pages = D.pages.slice(0, 3).map(function (x) { return '<div class="r"><span>' + (x.k === '/' ? 'Home' : esc(x.k)) + '</span><span>' + num(x.n) + '</span></div>'; }).join('') || '<div class="r"><span>No data yet</span></div>';
    var recent = D.recent.slice(0, 3).map(function (x) {
      var t = new Date(String(x.time).replace(' ', 'T') + 'Z');
      var tm = isNaN(t) ? '' : t.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      return '<div class="r"><span>' + esc(x.path) + '</span><span>' + esc([x.city || x.country, tm].filter(Boolean).join(' \u00b7 ')) + '</span></div>';
    }).join('');
    p.innerHTML = hdr() +
      '<div class="n"><div><b>' + num(D.totals.views) + '</b>views</div><div><b>' + num(D.totals.sessions) + '</b>sessions</div></div>' + spark() +
      '<div class="t">Top pages</div>' + pages + (recent ? '<div class="t">Latest</div>' + recent : '') +
      (msg ? '<div class="e">' + esc(msg) + '</div>' : '');
  }
  function load() {
    if (!key) return draw();
    if (!base) { msg = 'No Worker address found'; return draw(); }
    fetch(base + '/stats?days=' + days, { headers: { 'x-stats-key': key } }).then(function (r) {
      if (r.status === 401) { LS.removeItem('wk'); key = ''; D = null; msg = 'Key not accepted'; return draw(); }
      if (!r.ok) throw 0;
      return r.json().then(function (j) { D = j; msg = ''; draw(); });
    }).catch(function () { msg = 'Could not reach stats'; draw(); });
  }

  root.addEventListener('click', function (e) {
    var id = e.target.id;
    if (id === 'c') {
      var v = root.getElementById('k').value;
      if (v) { key = v; LS.setItem('wk', key); LS.setItem('wu', base); msg = ''; load(); }
    } else if (id === 'm') {
      min = !min; LS.setItem('wmin', min ? '1' : ''); draw(); if (!min) load();
    } else if (id === 'x') {
      LS.removeItem('wk'); LS.removeItem('wu'); key = ''; D = null; msg = ''; draw();
    }
  });
  root.addEventListener('change', function (e) {
    if (e.target.id === 'd') { days = e.target.value; LS.setItem('wd', days); load(); }
  });
  setInterval(function () { if (key && !min && !document.hidden) load(); }, 60000);
  draw(); load();
})();
