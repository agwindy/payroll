/* Service Worker - Payroll SPBU 3417603 (PWA)
   Aturan cache:
   - File aplikasi (index, manifest, ikon, script CDN Supabase):
     disimpan agar aplikasi bisa dibuka walau sinyal lemah / offline.
   - config.js: selalu coba jaringan dulu supaya perubahan kunci Supabase
     langsung terpakai; cache hanya cadangan saat offline.
   - Data Supabase (api.supabase.co / auth / rest): TIDAK pernah di-cache,
     selalu lewat jaringan, supaya data gaji & login selalu terbaru. */
const CACHE = 'payroll-spbu-v11';
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './config.js',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(CORE.map((u) => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 1. Data & login Supabase: selalu jaringan, jangan di-cache.
  if (url.hostname.includes('supabase.co')) return;

  // 1b. version.json: selalu jaringan (cek pembaruan), jangan di-cache.
  if (url.pathname.endsWith('/version.json')) return;

  // 2. Halaman aplikasi: coba jaringan dulu, kalau gagal pakai cache.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // 3. config.js: jaringan dulu supaya kunci terbaru langsung terpakai.
  if (url.pathname.endsWith('/config.js')) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // 4. File statis (ikon, manifest, script CDN): cache dulu, perbarui di belakang.
  e.respondWith(
    caches.match(req).then((cached) => {
      const net = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || net;
    })
  );
});
