// DIY analytics collector for mackb.design (Cloudflare Worker + D1)
// Secrets needed: SALT (any random string), STATS_KEY (your password for /stats)

const ALLOWED = ['https://mackb.design', 'https://www.mackb.design'];
const clip = (v, n = 200) => (v == null ? '' : String(v).slice(0, n));
const num = (v) => (v !== '' && v != null && Number.isFinite(+v) ? Math.round(+v * 100) / 100 : null);

async function sha(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function parseUA(ua) {
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera'
    : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome'
    : /Safari\//.test(ua) ? 'Safari' : 'Other';
  const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android'
    : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS'
    : /Linux/.test(ua) ? 'Linux' : 'Other';
  const device = /iPad|Tablet/.test(ua) ? 'tablet' : /Mobi|iPhone|Android/.test(ua) ? 'mobile' : 'desktop';
  return { browser, os, device };
}

async function collect(req, env) {
  if (!ALLOWED.includes(req.headers.get('Origin') || '')) return new Response(null, { status: 403 });
  const ua = req.headers.get('User-Agent') || '';
  if (/bot|crawl|spider|headless|lighthouse|preview/i.test(ua)) return new Response(null, { status: 204 });

  let d;
  try { d = JSON.parse(await req.text()); } catch { return new Response(null, { status: 400 }); }
  if (!['pageview', 'leave', 'event'].includes(d.type)) return new Response(null, { status: 400 });

  const cf = req.cf || {};
  const ip = req.headers.get('CF-Connecting-IP') || '';
  const day = new Date().toISOString().slice(0, 10);
  // raw IP is never stored; this hash changes every day, so visitors can't be followed across days
  const visitor = (await sha(`${ip}|${ua}|${day}|${env.SALT}`)).slice(0, 16);

  let refHost = '';
  try { refHost = new URL(d.ref).hostname.replace(/^www\./, ''); } catch {}
  if (refHost === 'mackb.design') refHost = '';

  const row = {
    ts: Math.floor(Date.now() / 1000), type: d.type,
    pid: clip(d.pid, 20), sid: clip(d.sid, 20), visitor,
    path: clip(d.path), title: clip(d.title), referrer: clip(d.ref, 300), ref_host: refHost,
    utm_source: clip(d.utm_source, 80), utm_medium: clip(d.utm_medium, 80), utm_campaign: clip(d.utm_campaign, 80),
    name: clip(d.name, 80), props: clip(d.props, 500),
    country: clip(cf.country, 4), region: clip(cf.region, 80), city: clip(cf.city, 80),
    lat: num(cf.latitude), lon: num(cf.longitude), tz: clip(d.tz || cf.timezone, 60),
    asn: num(cf.asn), isp: clip(cf.asOrganization, 100), colo: clip(cf.colo, 8),
    ...parseUA(ua), ua: clip(ua, 300), lang: clip(d.lang, 20),
    screen: clip(d.screen, 20), viewport: clip(d.viewport, 20), dpr: num(d.dpr), conn: clip(d.conn, 10),
    touch: num(d.touch), dark: num(d.dark), cores: num(d.cores), mem: num(d.mem),
    ttfb: num(d.ttfb), dcl: num(d.dcl), load_ms: num(d.load_ms),
    duration: num(d.duration), scroll: num(d.scroll),
  };
  const cols = Object.keys(row);
  await env.DB.prepare(`INSERT INTO hits (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`)
    .bind(...Object.values(row)).run();
  return new Response(null, { status: 204 });
}

async function stats(url, req, env) {
  const key = req.headers.get('x-stats-key') || url.searchParams.get('key');
  if (key !== env.STATS_KEY) return new Response('nope', { status: 401 });
  const days = Math.min(+url.searchParams.get('days') || 30, 365);
  const since = Math.floor(Date.now() / 1000) - days * 86400;
  const q = (sql) => env.DB.prepare(sql).bind(since);
  const top = (col, type = 'pageview') => q(
    `SELECT ${col} AS k, COUNT(*) AS n FROM hits WHERE type='${type}' AND ts>? AND ${col} IS NOT NULL AND ${col}!='' GROUP BY ${col} ORDER BY n DESC LIMIT 15`);

  const r = await env.DB.batch([
    q(`SELECT COUNT(*) AS views, COUNT(DISTINCT sid) AS sessions FROM hits WHERE type='pageview' AND ts>?`),
    q(`SELECT date(ts,'unixepoch') AS day, COUNT(*) AS views, COUNT(DISTINCT visitor) AS visitors FROM hits WHERE type='pageview' AND ts>? GROUP BY day ORDER BY day`),
    top('path'), top('ref_host'), top('utm_source'), top('country'), top('city'), top('isp'),
    top('browser'), top('os'), top('device'), top('screen'), top('lang'), top('conn'),
    top('name', 'event'),
    q(`SELECT path AS k, ROUND(AVG(d)) AS avg_seconds, ROUND(AVG(s)) AS avg_scroll_pct, COUNT(*) AS n FROM (SELECT path, MAX(duration) AS d, MAX(scroll) AS s FROM hits WHERE type='leave' AND ts>? GROUP BY pid) GROUP BY path ORDER BY n DESC LIMIT 15`),
    q(`SELECT path AS k, ROUND(AVG(ttfb)) AS ttfb_ms, ROUND(AVG(load_ms)) AS load_ms, COUNT(*) AS n FROM hits WHERE type='pageview' AND ts>? AND load_ms>0 GROUP BY path ORDER BY n DESC LIMIT 15`),
    q(`SELECT datetime(ts,'unixepoch') AS time, path, city, country, browser, os, ref_host FROM hits WHERE type='pageview' AND ts>? ORDER BY ts DESC LIMIT 25`),
  ]);
  const [totals, by_day, pages, referrers, utm_sources, countries, cities, networks, browsers, os, devices,
    screens, languages, connections, events, engagement, speed, recent] = r.map((x) => x.results);

  return new Response(JSON.stringify({ days, totals: totals[0], by_day, pages, referrers, utm_sources, countries,
    cities, networks, browsers, os, devices, screens, languages, connections, events, engagement, speed, recent }, null, 2),
    { headers: { 'content-type': 'application/json' } });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const origin = req.headers.get('Origin') || '';
    const allowedOrigin = ALLOWED.includes(origin);
    const headers = allowedOrigin ? {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, x-stats-key',
      'Vary': 'Origin',
    } : {};

    if (req.method === 'OPTIONS' && allowedOrigin) return new Response(null, { status: 204, headers });

    let response;
    if (url.pathname === '/collect' && req.method === 'POST') response = await collect(req, env);
    else if (url.pathname === '/stats') response = await stats(url, req, env);
    else response = new Response('ok');

    if (allowedOrigin) {
      for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
    }
    return response;
  },
};
