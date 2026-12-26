const CACHE = 'kolobok-v1.14.0';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './engine.js',
  './music.js',
  './voices-data.js',
  './voices.js',
  './modules.js',
  './reading.js',
  './drawing.js',
  './app.js',
  './manifest.json',
  './icon.svg',
  './fonts/nunito-cyrillic.woff2',
  './fonts/nunito-latin.woff2'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => Promise.all(
        ASSETS.map(asset =>
          fetch(new Request(asset, { cache: 'no-cache' }))
            .then(res => (res && res.status === 200) ? cache.put(asset, res) : null)
        )
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key => key.startsWith('kolobok-') && key !== CACHE)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

function buildRangeResponse(buffer, rangeHeader) {
  const total = buffer.byteLength;
  const m = /bytes=(\d*)-(\d*)/.exec(rangeHeader || '');
  if (!m) return null;
  let start = m[1] ? parseInt(m[1], 10) : 0;
  let end = m[2] ? parseInt(m[2], 10) : total - 1;
  if (Number.isNaN(start)) start = 0;
  if (Number.isNaN(end) || end >= total) end = total - 1;
  if (start > end || start >= total) {
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${total}` }
    });
  }
  const slice = buffer.slice(start, end + 1);
  return new Response(slice, {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': 'audio/mpeg',
      'Accept-Ranges': 'bytes',
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Content-Length': String(slice.byteLength)
    }
  });
}

const mp3Prefetching = new Set();

function handleMp3(req, url) {
  const baseUrl = url.origin + url.pathname;
  const baseReq = new Request(baseUrl, { method: 'GET' });
  const rangeHeader = req.headers.get('range');

  return caches.match(baseReq).then(cached => {
    if (cached && cached.status === 200) {
      if (!rangeHeader) return cached;
      return cached.arrayBuffer().then(buf => buildRangeResponse(buf, rangeHeader) || cached);
    }

    // Не закешировано: отдаём запрос сети и один раз кладём полный 200-ответ в кэш
    if (rangeHeader && !mp3Prefetching.has(baseUrl)) {
      mp3Prefetching.add(baseUrl);
      fetch(baseReq).then(fullRes => {
        if (fullRes && fullRes.status === 200) {
          caches.open(CACHE).then(cache => cache.put(baseReq, fullRes.clone()));
        }
      }).catch(() => {}).finally(() => mp3Prefetching.delete(baseUrl));
    }

    return fetch(req).then(res => {
      if (!rangeHeader && res && res.status === 200) {
        const copy = res.clone();
        caches.open(CACHE).then(cache => cache.put(baseReq, copy));
      }
      return res;
    });
  });
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.endsWith('.mp3')) {
    event.respondWith(handleMp3(req, url));
    return;
  }

  const isImmutable = url.pathname.endsWith('.woff2') || url.pathname.endsWith('.svg');

  if (isImmutable) {
    event.respondWith(
      caches.match(req).then(cached => {
        if (cached) return cached;
        return fetch(req).then(res => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE).then(cache => cache.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  event.respondWith(
    fetch(new Request(req, { cache: 'no-cache' }))
      .then(res => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then(cache => cache.put(req, copy));
        }
        return res;
      })
      .catch(() =>
        caches.match(req).then(cached => {
          if (cached) return cached;
          if (req.mode === 'navigate') return caches.match('./index.html');
          return Response.error();
        })
      )
  );
});
