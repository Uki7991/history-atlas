// Язык сайта — одно правило для атласа (map.html), витрины, страниц сюжетов и стран и формы обратной связи.
// Подключается обычным <script src="/lang.js"></script> в <head> (без defer: язык нужен до отрисовки).
//   atlasLang.pick()  — выбранный язык: сохранённый выбор (localStorage 'atlas-lang'), иначе по языкам браузера:
//                       языки СНГ → 'ru', остальные → 'en'; поисковым роботам — 'ru'.
//   atlasLang.save(l) — запомнить выбор человека.
// Статичные страницы сообщают свой язык (<html lang>) и адрес другой версии (<link rel="alternate" hreflang>).
// Если нужен другой язык, страница сама переходит на свою вторую версию. Клик по ссылке с hreflang ru/en
// (переключатель RU/EN) запоминает выбор — тот же ключ читает атлас.
(() => {
  const KEY = 'atlas-lang', OK = /^(ru|en)$/;
  const isBot = () => navigator.webdriver || /bot|crawl|spider|slurp|preview|facebookexternalhit/i.test(navigator.userAgent);
  const browser = () => {
    const langs = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || '']).join(',');
    return /(^|,)(ru|uk|be|kk|ky|uz|tg|az|hy|ka)\b/i.test(langs) ? 'ru' : 'en';
  };
  const saved = () => { try { const v = localStorage.getItem(KEY); return OK.test(v || '') ? v : null; } catch { return null; } };
  const save = l => { if (OK.test(l)) try { localStorage.setItem(KEY, l); } catch {} };
  const pick = () => saved() || (isBot() ? 'ru' : browser());
  window.atlasLang = { pick, save, saved, isBot };

  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[hreflang]');
    if (a && OK.test(a.hreflang) && a.closest('.lang, .lang-switch, .lng')) save(a.hreflang);
  });

  // Атлас и форма обратной связи выбирают язык сами (через atlasLang.pick) — переходить некуда.
  const here = document.documentElement.lang === 'en' ? 'en' : 'ru';
  const alt = document.querySelector(`link[rel="alternate"][hreflang="${here === 'en' ? 'ru' : 'en'}"]`);
  if (!alt || window.__forwarding) return;          // __forwarding: главная уже переадресует старую ссылку атласа на /map
  const q = new URLSearchParams(location.search).get('lang');
  if (OK.test(q || '')) save(q);
  const want = OK.test(q || '') ? q : saved() || (isBot() ? null : browser());
  if (want && want !== here) location.replace(new URL(alt.getAttribute('href'), location.href).pathname + location.hash);
})();
