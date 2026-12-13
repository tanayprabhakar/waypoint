#!/usr/bin/env bash
# Build the phone app for browsers (iPhone Safari, laptops) into docs/app, served by GitHub Pages at /waypoint/app/.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/docs/app"

cd "$ROOT/apps/mobile"
rm -rf dist-web
npx expo export -p web --output-dir dist-web
rm -rf "$OUT" && cp -R dist-web "$OUT" && rm -rf dist-web

node - "$OUT" <<'JS'
const fs = require('fs'), path = require('path');
const out = process.argv[2];

// iPhone home-screen support: manifest, icon, full-screen and status bar
const head = [
  '<link rel="manifest" href="/waypoint/app/manifest.webmanifest">',
  '<link rel="apple-touch-icon" href="/waypoint/app/apple-touch-icon.png">',
  '<meta name="apple-mobile-web-app-capable" content="yes">',
  '<meta name="mobile-web-app-capable" content="yes">',
  '<meta name="apple-mobile-web-app-status-bar-style" content="black">',
  '<meta name="apple-mobile-web-app-title" content="Waypoint">',
  '<meta name="theme-color" content="#0b0b0b">',
  // text fields show focus with their cursor; buttons keep the browser's focus ring for keyboard users
  '<style>html,body{background:#0b0b0b}input:focus,textarea:focus{outline:none}</style>',
  "<script>if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('/waypoint/app/sw.js'))</script>",
].join('');
const index = path.join(out, 'index.html');
fs.writeFileSync(index, fs.readFileSync(index, 'utf8')
  .replace(/<title>[^<]*<\/title>/, '<title>Waypoint</title>')
  .replace('</head>', head + '</head>'));

// precache every built file so the app opens with no connection after the first visit
const files = [];
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : files.push('/waypoint/app/' + path.relative(out, p).split(path.sep).join('/')); } })(out);
const version = require('crypto').createHash('sha256').update(files.join()).digest('hex').slice(0, 12);
fs.writeFileSync(path.join(out, 'sw.js'), `const CACHE = 'waypoint-${version}';
const FILES = ${JSON.stringify(files.filter(f => !f.endsWith('metadata.json')))};
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  // pages: try the network for updates; any screen path, or being offline, falls back to the cached app shell
  const shell = () => caches.match('/waypoint/app/index.html');
  if (r.mode === 'navigate') { e.respondWith(fetch(r).then(res => (res.ok ? res : shell().then(s => s || res))).catch(shell)); return; }
  e.respondWith(caches.match(r).then(hit => hit || fetch(r)));
});
`);
console.log('web app:', files.length, 'files, cache', version);
JS
