// Offline support. The build fills in the two constants (see vite.config.ts).
// Everything the game needs is stored once per version, except the 20 MB explainer video.
const VERSION = '__VERSION__';
const FILES = __FILES__;
// other games on the same web address have caches too: only ever touch our own
const MINE = `rogues-card ${self.registration.scope} `;
const CACHE = MINE + VERSION;
const url = (f) => new URL(f, self.registration.scope).href;
const KNOWN = new Set(FILES.map(url));

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(url(f), { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith(MINE) && k !== CACHE).map((k) => caches.delete(k)))));
});

/** Newest page when online; the stored one, which matches the stored files, when not. */
async function page(request) {
  const stored = () => caches.open(CACHE).then((c) => c.match(url('index.html')));
  const slow = new Promise((r) => setTimeout(r, 4000)).then(stored);
  const fresh = fetch(request).then((r) => (r.ok ? r : stored().then((s) => s ?? r)), stored);
  return (await Promise.race([fresh, slow])) ?? fresh;
}

/** Safari asks for sounds in pieces and refuses a complete answer. */
async function file(request) {
  const stored = await caches.open(CACHE).then((c) => c.match(request.url.split(/[?#]/)[0]));
  if (!stored) return fetch(request);
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') ?? '');
  if (!range) return stored;
  const all = await stored.arrayBuffer();
  const from = Number(range[1]);
  const to = Math.min(range[2] ? Number(range[2]) : Infinity, all.byteLength - 1);
  if (from > to) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${all.byteLength}` } });
  return new Response(all.slice(from, to + 1), {
    status: 206,
    headers: { 'Content-Type': stored.headers.get('Content-Type') ?? '', 'Content-Length': String(to - from + 1), 'Content-Range': `bytes ${from}-${to}/${all.byteLength}`, 'Accept-Ranges': 'bytes' },
  });
}

self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  if (r.mode === 'navigate') e.respondWith(page(r));
  else if (KNOWN.has(r.url.split(/[?#]/)[0])) e.respondWith(file(r));
});
