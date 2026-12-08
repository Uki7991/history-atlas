// Umami (своя аналитика без cookies) — одно место для всех страниц сайта.
// Подключение: <script src="/stats.js" defer></script>. Пока HOST или ID пустые, ничего не грузится.
//   HOST — адрес, по которому снаружи открыт Umami (без завершающего /): Caddy на сервере отдаёт его через catchform.dev/stats
//   ID   — Website ID сайта atlasoferas.com из панели Umami (Settings → Websites)
// В атласе (/map) адрес меняется при каждом движении шкалы, поэтому там Umami не считает смены адреса сам:
// один просмотр на загрузку + событие «story» на каждый открытый сюжет (atlasTrack в map.html).
(() => {
  const HOST = 'https://catchform.dev/stats', ID = 'ea0b167d-6e6f-4afc-9122-bf53ee5ea9b6';
  const queue = [];
  window.atlasTrack = (name, data) => { if (window.umami) window.umami.track(name, data); else queue.push([name, data]); };
  if (!HOST || !ID || !/(^|\.)atlasoferas\.com$/.test(location.hostname)) return;   // локально и на чужих копиях не считаем
  const map = location.pathname === '/map';
  const s = document.createElement('script');
  s.defer = true; s.src = HOST + '/script.js';
  s.dataset.websiteId = ID; s.dataset.hostUrl = HOST;
  if (map) s.dataset.autoTrack = 'false';
  s.onload = () => {
    if (map) window.umami.track();                       // просмотр страницы карты
    for (const [n, d] of queue.splice(0)) window.umami.track(n, d);
  };
  document.head.appendChild(s);
})();
