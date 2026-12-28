// Zonix: offline werken. Zet dit bestand in dezelfde map als index.html.
const CACHE = 'zonix-v1';
const FONTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(async c => {
    await c.add(new Request('./', { cache: 'reload' }));
    await c.add('apple-touch-icon.png').catch(() => {});
    // lettertypes al meteen bewaren
    const html = await (await c.match('./')).text();
    const urls = html.match(/https:\/\/fonts\.googleapis\.com\/css2[^"')]+/g) || [];
    await Promise.all(urls.map(async u => {
      try {
        const css = await fetch(u);
        await c.put(u, css.clone());
        const files = (await css.text()).match(/https:\/\/fonts\.gstatic\.com[^)]+/g) || [];
        await Promise.all(files.map(f => c.add(f).catch(() => {})));
      } catch (err) {}
    }));
  }).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('zonix-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  const own = url.origin === location.origin;
  // chat en andere online diensten nooit bewaren
  if (req.method !== 'GET' || (!own && !FONTS.includes(url.hostname))) return;

  const save = res => {
    if (res.ok || res.type === 'opaque') {
      const copy = res.clone();
      e.waitUntil(caches.open(CACHE).then(c => c.put(req.mode === 'navigate' ? './' : req, copy)));
    }
    return res;
  };

  if (req.mode === 'navigate') {
    // eerst online voor de nieuwste versie, bij geen of zwak bereik de bewaarde versie
    const net = fetch(req).then(save);
    const slow = new Promise((_, no) => setTimeout(no, 3000));
    e.respondWith(Promise.race([net, slow]).catch(() => caches.match('./').then(r => r || net)));
    e.waitUntil(net.catch(() => {}));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(save)));
});
