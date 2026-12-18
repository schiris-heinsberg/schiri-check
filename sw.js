/* Schiri-Check – Service Worker für die Offline-Nutzung.
   Strategie: erst Internet versuchen (damit neue Fragen sofort ankommen),
   bei fehlender Verbindung die gespeicherte Kopie nehmen. */
var CACHE = 'schiri-check';
var DATEIEN = [
  './',
  'index.html',
  'style.css',
  'app.js',
  'questions.json',
  'manifest.webmanifest',
  'img/logo.png',
  'img/favicon.png',
  'img/icon-192.png',
  'img/icon-512.png',
  'img/apple-touch-icon.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      // einzeln laden, damit eine fehlende Datei nicht alles verhindert
      return Promise.all(DATEIEN.map(function (url) {
        return fetch(url, { cache: 'no-cache' })
          .then(function (r) { if (r.ok) return c.put(url, r); })
          .catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(self.clients.claim());
});

function mitZeitlimit(promise, ms) {
  return new Promise(function (ok, fehler) {
    var t = setTimeout(function () { fehler(new Error('Zeitlimit')); }, ms);
    promise.then(function (r) { clearTimeout(t); ok(r); }, function (err) { clearTimeout(t); fehler(err); });
  });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  e.respondWith(
    mitZeitlimit(fetch(req, { cache: 'no-cache' }), 4000)
      .then(function (antwort) {
        if (antwort.ok) {
          var kopie = antwort.clone();
          caches.open(CACHE).then(function (c) { c.put(req, kopie); });
        }
        return antwort;
      })
      .catch(function () {
        return caches.match(req, { ignoreSearch: true }).then(function (r) {
          return r || (req.mode === 'navigate' ? caches.match('index.html') : Response.error());
        });
      })
  );
});
