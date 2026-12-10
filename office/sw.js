/* 핏자 비서실 - service worker (scope: /office/)
   목적: 홈 화면에 단독 PWA 앱(WebAPK)으로 설치되기 위한 최소 구성.
   전략: 네트워크 우선 → 실패할 때만 캐시로 연다. 그래서 항상 최신 index.html이 뜬다.
   가계부 본체(/bina/)의 서비스워커와는 캐시를 공유하지 않는다. */
var CACHE = 'pitja-office-standalone-v21';
var SHELL = ['./', './index.html', './weekend/', './food/', './cycle/', './manifest.json', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      // 일부 파일이 없어도 설치가 막히지 않도록 하나씩 넣는다
      return Promise.all(SHELL.map(function (url) {
        return cache.add(url).catch(function () {});
      }));
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key !== CACHE) return caches.delete(key);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;

  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;   // 구글 로그인·Apps Script 등 외부 요청은 건드리지 않음
  if (url.pathname.indexOf('/office/') !== 0) return;

  // 네트워크 우선
  event.respondWith(
    fetch(req).then(function (res) {
      if (res && res.status === 200 && (res.type === 'basic' || res.type === 'default')) {
        var copy = res.clone();
        caches.open(CACHE).then(function (cache) { cache.put(req, copy); }).catch(function () {});
      }
      return res;
    }).catch(function () {
      // 오프라인일 때만 캐시
      return caches.match(req).then(function (hit) {
        if (hit) return hit;
        if (req.mode === 'navigate') {
          return caches.match('./index.html').then(function (shell) {
            return shell || caches.match('./');
          });
        }
        return Response.error();
      });
    })
  );
});
