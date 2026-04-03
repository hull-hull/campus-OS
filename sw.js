// ─── CampusOS Service Worker ─────────────────────────────────────────────────
// キャッシュ戦略: Cache First（オフライン優先）
// アプリシェルを完全キャッシュ → オフラインでも動作

const CACHE_NAME = 'campusos-v1';
const CACHE_URLS = [
  './',
  './index.html',
  './manifest.json',
  // Google Fonts（オフライン用フォールバック付き）
  'https://fonts.googleapis.com/css2?family=Syne:wght@400;600;700;800&family=Noto+Sans+JP:wght@300;400;500;700&display=swap',
];

// ─── Install: キャッシュにリソースを保存 ─────────────────────────────────────
self.addEventListener('install', (event) => {
  console.log('[SW] Installing CampusOS v1...');
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      // 必須リソースを先にキャッシュ
      await cache.addAll(['./index.html', './manifest.json']);

      // Googleフォントはネットワークエラー時にスキップ
      try {
        await cache.add('https://fonts.googleapis.com/css2?family=Syne:wght@400;600;700;800&family=Noto+Sans+JP:wght@300;400;500;700&display=swap');
      } catch (e) {
        console.log('[SW] Font cache skipped (offline)');
      }

      console.log('[SW] Core assets cached');
    })
  );
  // 新しいSWを即座にアクティブにする
  self.skipWaiting();
});

// ─── Activate: 古いキャッシュを削除 ──────────────────────────────────────────
self.addEventListener('activate', (event) => {
  console.log('[SW] Activating...');
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => {
            console.log('[SW] Deleting old cache:', key);
            return caches.delete(key);
          })
      )
    )
  );
  // 開いているタブすべてにSWを適用
  self.clients.claim();
});

// ─── Fetch: キャッシュ優先、なければネット ───────────────────────────────────
self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Googleフォント・外部リソース: ネットワーク優先 → キャッシュフォールバック
  if (
    request.url.includes('fonts.googleapis.com') ||
    request.url.includes('fonts.gstatic.com')
  ) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // アプリシェル: キャッシュ優先 → ネットワーク → オフラインページ
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;

      return fetch(request)
        .then((response) => {
          // 有効なレスポンスはキャッシュに保存
          if (response && response.status === 200 && response.type !== 'opaque') {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => {
          // オフライン時: HTMLリクエストにはindex.htmlを返す
          if (request.destination === 'document') {
            return caches.match('./index.html');
          }
        });
    })
  );
});

// ─── Message: skipWaiting（強制アップデート用）────────────────────────────────
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    console.log('[SW] Skip waiting — applying update');
    self.skipWaiting();
  }
});

// ─── Push通知（将来の課題リマインダー用・現在は基盤のみ）────────────────────
self.addEventListener('push', (event) => {
  const data = event.data ? event.data.json() : { title: 'CampusOS', body: 'お知らせ' };
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: './icons/icon-192x192.png',
      badge: './icons/icon-72x72.png',
      vibrate: [200, 100, 200],
      tag: 'campusos-reminder',
    })
  );
});
