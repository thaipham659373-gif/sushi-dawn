/* Service worker của app quản lý (PWA, M26/M27).
 * Đặt ở gốc site để phạm vi được là "/quan-ly" (gồm cả trang /quan-ly lẫn /quan-ly/...).
 * Chỉ xử lý điều hướng trang trong /quan-ly: luôn lấy từ mạng trước; mất mạng thì hiện trang
 * "đang offline". Không lưu đệm API hay số liệu: báo cáo luôn là số mới từ máy chủ. */
const CACHE = 'sd-quan-ly-v1';
const OFFLINE = '/quan-ly/offline.html';
const ASSETS = [OFFLINE, '/quan-ly/icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith('sd-quan-ly-') && k !== CACHE).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.mode !== 'navigate') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith('/quan-ly')) return;
  event.respondWith(fetch(request).catch(() => caches.match(OFFLINE).then((res) => res || Response.error())));
});
