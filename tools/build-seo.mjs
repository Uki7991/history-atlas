// Статичные страницы для поисковиков и превью ссылок:
//   /story/<id>/, /country/<slug>/ (+ /en/… для переведённых), оглавления /story/, /country/,
//   журнал проверки /corrections/, регион /central-asia/ и sitemap.xml.
//   Источники, статус проверки и журнал исправлений — data/sources.json и data/corrections.json (их же читает атлас).
// Запуск: node tools/build-seo.mjs   (домен берётся из tools/site.json)
import fs from 'node:fs';
import path from 'node:path';
import { loadStories, loadRuNames, ROOT } from './stories.mjs';

const SITE = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/site.json'), 'utf8'));
const ORIGIN = SITE.origin.replace(/\/$/, '');
const rd = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const has = f => fs.existsSync(path.join(ROOT, f));
const NOW_Y = 2026;

// ---------- данные ----------
const E_RU = loadStories();
const CORE_EN = rd('i18n/core-en.json');
const E_EN = loadStories();
for (const e of E_EN){   // как applyCore в map.html
  const m = CORE_EN[e.id]; if (!m) continue;
  for (const [p, txt] of Object.entries(m)){
    const ks = p.split('.'); let o = e;
    for (let i = 0; i < ks.length - 1 && o; i++) o = o[ks[i]];
    if (o && typeof txt === 'string' && typeof o[ks[ks.length - 1]] === 'string') o[ks[ks.length - 1]] = txt;
  }
}
const RU = loadRuNames();
const FACTS = rd('data/sources.json');
const FIXES = rd('data/corrections.json').items || [];
const REGIONS = rd('data/regions.json');
const NAMES = rd('data/story-names.json');   // распространённые названия сюжетов по языкам: title — для заголовка, aka — другие названия
for (const lang of ['ru', 'en']) for (const id of Object.keys(NAMES[lang])) if (!E_RU.some(e => e.id === id)) throw new Error(`story-names.json: нет сюжета ${id} (${lang})`);
const LIN = rd('geo/lineage.json');
const RUL2 = rd('geo/rulers2.json');
const rulChunk = new Map();
const rulersOf = slug => { const k = slug[0]; if (!rulChunk.has(k)) rulChunk.set(k, has(`geo/r/${k}.json`) ? rd(`geo/r/${k}.json`) : {}); return rulChunk.get(k)[slug] || []; };
const STORY_SLUG = { usa: 'united-states', china: 'china', russia: 'russia' };
const slugOf = n => n.toLowerCase().replace(/[^a-z0-9]+/g, '-');

const storyNames = new Map(E_RU.map(e => [e.name, e.id]));
// современные названия для показа (адреса страниц не меняются: slug строится из имени в historical-basemaps)
const NAME_FIX = {
  'Gambia, The': ['The Gambia'], 'Korea, Republic of': ['South Korea'], "Korea, Democratic People's Republic of": ['North Korea'],
  'Tanzania, United Republic of': ['Tanzania'], Byelarus: ['Belarus'], Burma: ['Myanmar', 'Мьянма'], Swaziland: ['Eswatini'],
  Macedonia: ['North Macedonia', 'Северная Македония'], 'Ivory Coast': ["Côte d'Ivoire"], Trinidad: ['Trinidad and Tobago'],
};
const COUNTRIES = LIN.c.filter(c => !/administered/.test(c.n)).map(c => {
  const slug = slugOf(c.n);
  const fx = NAME_FIX[c.n] || [];
  return { slug, en: fx[0] || c.n, ru: fx[1] || RU[c.n] || c.n, story: { 'United States': 'usa', China: 'china', Russia: 'russia' }[c.n] || storyNames.get(RU[c.n] || c.n) || null };
}).filter(c => has(`geo/hist/${c.slug}.json`));

// ---------- оформление ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const fmtY = (y, en) => { y = Math.floor(y); const a = Math.abs(y); return y < 0 ? (en ? `${a} BC` : `${a} до н. э.`) : String(a); };
const spanTxt = ([a, b], en) => {
  const end = b >= NOW_Y - 1 ? (en ? 'present' : 'наши дни') : fmtY(b, en);
  if (a < 0 && b < 0) return en ? `${-Math.floor(a)}–${-Math.floor(b)} BC` : `${-Math.floor(a)}–${-Math.floor(b)} до н. э.`;
  return `${fmtY(a, en)} – ${end}`;
};
const cut = (s, n = 158) => { s = String(s || '').replace(/\s+/g, ' ').trim(); if (s.length <= n) return s; const t = s.slice(0, n); const w = t.slice(0, t.lastIndexOf(' ')); return /\.$/.test(w) ? w : w.replace(/[,;:—–-]$/, '') + '…'; };
// ---------- заголовки и описания для поиска (одно место для всех страниц сюжетов и стран) ----------
const plRu = (n, one, few, many) => { const a = n % 10, h = n % 100; return `${n} ${a === 1 && h !== 11 ? one : a >= 2 && a <= 4 && (h < 12 || h > 14) ? few : many}`; };
const plEn = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const spanShort = (s, en) => spanTxt(s, en).replace(/^(\d+) – (\d+)$/, (m, a, b) => a === b ? a : `${a}–${b}`);
// что именно показывает страница: по этим словам ищут («карта монгольской империи», «ход войны»)
function storyAngle(e, en){
  const n = E_RU.find(x => x.id === e.id)?.name || e.name;   // род сюжета определяем по русскому имени и для английской страницы
  if (e.type === 'war') return /битв/i.test(n) ? (en ? 'course of the battle' : 'ход битвы') : /револю/i.test(n) ? (en ? 'key events' : 'ход событий') : (en ? 'course of the war' : 'ход войны');
  if (e.type === 'state') return /^[А-ЯЁ][а-яё-]+[ыи]$/.test(n) && n !== 'Византия' ? (en ? 'lands by year' : 'владения по годам') : (en ? 'borders by year' : 'границы по годам');
  if (e.type === 'person') return en ? 'biography' : 'биография';
  if (e.type === 'people') return /^Народы/.test(n) ? (en ? 'history' : 'история') : (en ? 'history of the people' : 'история народа');
  return en ? 'key events' : 'главные события';
}
// бренд в конце — только если заголовок короткий: Google показывает ~60 знаков
const withSite = (s, site) => s.length + site.length + 3 <= 65 ? `${s} · ${site}` : s;
function storyTitle(e, lang){
  const en = lang === 'en', sp = spanShort(e.span, en), alt = NAMES[lang][e.id]?.title, name = alt || e.name;
  const realm = alt && /(Empire|Khanate)$|империя|каганат|государство/i.test(alt);   // «Aztec Empire» — это уже государство, а не народ
  const a = realm ? (en ? 'borders by year' : 'границы по годам') : storyAngle(e, en);
  const core = !realm && (e.type === 'person' || e.type === 'people') ? `${name}: ${a} ${en ? 'on the map' : 'на карте'}, ${sp}` : `${name} ${en ? 'on the map' : 'на карте'}: ${a}, ${sp}`;
  // длинное имя: уточнение убираем, чтобы заголовок не обрезался в выдаче
  return withSite(core.length > 65 ? `${name} ${en ? 'on the map' : 'на карте'}, ${sp}` : core, T[lang].site);
}
// все названия сюжета, кроме основного: строка «Другие названия» / «Also known as» на странице
const otherNames = (e, lang) => [NAMES[lang][e.id]?.title, ...(NAMES[lang][e.id]?.aka || [])].filter(Boolean);
const akaLabel = (e, lang, n) => lang === 'en' ? 'Also known as' : e.type === 'person' ? (n > 1 ? 'Другие имена' : 'Другое имя') : (n > 1 ? 'Другие названия' : 'Другое название');
function storyDesc(e, nRul, lang){
  const en = lang === 'en', n = e.ev.length;
  const what = en ? `${plEn(n, 'event')} on an interactive map${nRul ? `, list of ${plEn(nRul, 'ruler')}` : ''}.` : `${plRu(n, 'событие', 'события', 'событий')} на интерактивной карте${nRul ? `, список правителей (${nRul})` : ''}.`;
  const aka = NAMES[lang][e.id]?.aka?.[0];
  return cut(`${what}${aka ? ` ${akaLabel(e, lang, 1)}${en ? '' : ':'} ${aka}.` : ''} ${e.sum}`);
}
// страна: «Франция на карте: история с древности и правители»; хвосты — только если есть что показать
function countryTitle(name, parts, nRul, lang){
  if (lang === 'en'){   // «History of France…», с артиклем там, где он нужен
    const the = /^The /.test(name) ? name.replace(/^The /, 'the ') : /^(United |Netherlands|Bahamas|Philippines|Maldives|Comoros|Seychelles|Czech Republic|Dominican Republic|Central African Republic|Solomon Islands|Marshall Islands)/.test(name) ? 'the ' + name : name;
    const s = `History of ${the} on the map${nRul ? ' and list of rulers' : ''}`;
    return withSite(s.length > 65 ? `History of ${the} on the map` : s, T.en.site);
  }
  const s = `${name} на карте: ${parts[0]?.ev?.length ? 'история с древности' : 'история по эпохам'}${nRul ? ' и правители' : ''}`;
  return withSite(s.length > 65 ? `${name} на карте: история и правители` : s, T.ru.site);
}
function countryDesc(sum, parts, nRul, lang){
  const en = lang === 'en', n = parts.reduce((s, p) => s + (p?.ev?.length || 0), 0);
  const what = en ? `${plEn(n, 'event')} on an interactive map${nRul ? `, list of ${plEn(nRul, 'ruler')}` : ''}.` : `${plRu(n, 'событие', 'события', 'событий')} на интерактивной карте${nRul ? `, список правителей (${nRul})` : ''}.`;
  return cut(`${what} ${sum}`);
}
const T = {
  ru: { site: SITE.name.ru, map: 'Карта', stories: 'Сюжеты', countries: 'Страны', about: 'О проекте', open: 'Открыть на карте', onMap: 'на карте', rulers: 'Правители', years: 'Годы', ruler: 'Имя', title: 'Титул', state: 'Государство', events: 'События', related: 'Связанные сюжеты', present: 'н. в.', approx: 'ок. ', other: 'English',
    types: { people: 'Народы', state: 'Государства', person: 'Личности', war: 'Войны', era: 'Эпохи' }, type1: { people: 'Народ', state: 'Государство', person: 'Личность', war: 'Война', era: 'Эпоха' },
    parts: ['Древность', 'Средние века (1000–1499)', 'С 1500 года до наших дней'], country: 'Страна',
    note: 'Тексты обобщают открытые источники и могут содержать неточности. Границы — по историческим картам historical-basemaps (GPL-3.0) и Natural Earth.',
    allStories: 'Все сюжеты', allCountries: 'Все страны', storyIdx: 'Сюжеты атласа: народы, государства, войны и личности', countryIdx: 'История стран мира на карте', ruleCount: n => `${n} правителей и глав государств` },
  en: { site: SITE.name.en, map: 'Map', stories: 'Stories', countries: 'Countries', about: 'About', open: 'Open on the map', onMap: 'on the map', rulers: 'Rulers', years: 'Years', ruler: 'Name', title: 'Title', state: 'State', events: 'Events', related: 'Related stories', present: 'present', approx: 'c. ', other: 'Русский',
    types: { people: 'Peoples', state: 'States', person: 'People in history', war: 'Wars', era: 'Eras' }, type1: { people: 'People', state: 'State', person: 'Person', war: 'War', era: 'Era' },
    parts: ['Antiquity', 'Middle Ages (1000–1499)', 'From 1500 to the present'], country: 'Country',
    note: 'Texts summarise open sources and may contain inaccuracies. Borders follow the historical-basemaps maps (GPL-3.0) and Natural Earth.',
    allStories: 'All stories', allCountries: 'All countries', storyIdx: 'Atlas stories: peoples, states, wars and people', countryIdx: 'History of the world\'s countries on the map', ruleCount: n => `${n} rulers and heads of state` },
};
Object.assign(T.ru, { fix: 'Проверка фактов', ca: 'Центральная Азия' });
Object.assign(T.en, { fix: 'Fact-checking', ca: 'Central Asia' });
const pre = lang => lang === 'en' ? '/en' : '';
const home = lang => lang === 'en' ? '/map?lang=en' : '/map';
const atlas = (lang, q) => `/map?${q}${lang === 'en' ? '&lang=en' : ''}`;
const KC = { battle: '#b9352c', move: '#2a67ab', rule: '#2a7a4c', turn: '#a3700a', life: '#68717c' };

function page(lang, { title, desc, url, alt, body, crumbs, og }){
  const t = T[lang], abs = ORIGIN + url;
  const ld = [{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbs.map(([n, u], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: ORIGIN + u })) }];
  if (og.article) ld.push({ '@context': 'https://schema.org', '@type': 'Article', headline: og.h1, description: desc, inLanguage: lang, image: og.img, mainEntityOfPage: abs, publisher: { '@type': 'Organization', name: t.site } });
  const altL = lang === 'ru' ? 'en' : 'ru';
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${abs}">
${alt ? `<link rel="alternate" hreflang="${lang}" href="${abs}">\n<link rel="alternate" hreflang="${altL}" href="${ORIGIN + alt}">\n` : ''}<meta property="og:type" content="${og.article ? 'article' : 'website'}">
<meta property="og:site_name" content="${esc(t.site)}">
<meta property="og:title" content="${esc(og.h1)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${abs}">
<meta property="og:image" content="${og.img}">
<meta property="og:locale" content="${lang === 'en' ? 'en_US' : 'ru_RU'}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-48.png" sizes="48x48" type="image/png">
<link rel="stylesheet" href="/fonts/fonts.css">
<link rel="stylesheet" href="/seo.css">
<script type="application/ld+json">${JSON.stringify(ld.length === 1 ? ld[0] : ld).replace(/</g, '\\u003c')}</script>
<script src="/lang.js"></script>
<script src="/stats.js" defer></script>
</head>
<body>
<header class="top"><div class="wrap">
<a class="logo" href="${pre(lang)}/story/" aria-label="${esc(t.site)}"><img src="/favicon.svg" alt="" width="22" height="22">${esc(t.site)}</a>
<nav><a href="${home(lang)}">${t.map}</a><a href="${pre(lang)}/story/">${t.stories}</a><a href="${pre(lang)}/country/">${t.countries}</a><a href="${lang === 'en' ? '/en/' : '/'}">${t.about}</a><a class="lng" href="${alt || (lang === 'ru' ? '/en/story/' : '/story/')}" hreflang="${altL}">${t.other}</a></nav>
</div></header>
<main class="wrap">
<nav class="crumbs" aria-label="breadcrumbs">${crumbs.slice(0, -1).map(([n, u]) => `<a href="${u}">${esc(n)}</a>`).join(' / ')}</nav>
${body}
</main>
<footer class="foot"><div class="wrap"><p>${esc(t.note)}</p><p><a href="${pre(lang)}/story/">${t.allStories}</a> · <a href="${pre(lang)}/country/">${t.allCountries}</a> · <a href="${pre(lang)}/central-asia/">${t.ca}</a> · <a href="${pre(lang)}/corrections/">${t.fix}</a> · <a href="${home(lang)}">${t.map}</a> · <a href="https://boosty.to/atlasoferas" rel="noopener">${lang==='en'?'Support on Boosty':'Поддержать на Boosty'}</a> · <a href="https://t.me/atlasoferas" rel="noopener">Telegram</a></p></div></footer>
</body>
</html>
`;
}

const evList = (lang, evs, q) => `<ol class="tl">${evs.filter(v => v && v.t).map(v => `
<li><div class="y"><span class="dot" style="background:${KC[v.k] || KC.rule}"></span>${esc(v.yl || fmtY(v.y, lang === 'en'))}</div><div class="b">
<h3>${esc(v.t)}</h3>
${v.d ? `<p>${esc(v.d)}</p>` : ''}${v.q ? `<p class="q">${esc(v.q)}</p>` : ''}
<p class="m">${v.pl ? `<span>${esc(v.pl)}</span>` : ''}<a rel="nofollow" href="${atlas(lang, `${q}&y=${Math.floor(v.y)}`)}">${T[lang].onMap} →</a></p>
</div></li>`).join('')}
</ol>`;

function rulTable(lang, list){
  if (!list || !list.length) return '';
  const t = T[lang], en = lang === 'en';
  const rows = [...list].sort((a, b) => a.y0 - b.y0 || (a.y1 ?? 1e9) - (b.y1 ?? 1e9)).map(r => {
    const y1 = r.y1 == null ? t.present : fmtY(r.y1, en);
    const yrs = `${r.c ? t.approx : ''}${fmtY(r.y0, en)}${r.y1 === r.y0 ? '' : `–${y1}`}`;
    return `<tr><td class="num">${esc(yrs)}</td><td>${esc(en ? r.ne || r.n : r.n)}</td><td>${esc(en ? r.te || r.t : r.t)}</td><td>${esc(en ? r.se || r.s : r.s)}</td></tr>`;
  }).join('\n');
  return `<section class="rul"><h2>${t.rulers} <small>${t.ruleCount(list.length)}</small></h2>
<div class="tw"><table><thead><tr><th>${t.years}</th><th>${t.ruler}</th><th>${t.title}</th><th>${t.state}</th></tr></thead><tbody>
${rows}
</tbody></table></div></section>`;
}

// источники и статус проверки сюжета (тексты пояснений — в data/sources.json → _ui)
const dateTxt = d => d.split('-').reverse().join('.');
function factsBlock(lang, e){
  const u = FACTS._ui[lang], f = FACTS.stories[e.id] || {}, src = f.src || [];
  const notes = [e.type === 'people' && u.people, e.type === 'era' && u.era, e.span[0] < 500 && u.ancient].filter(Boolean);
  return `<section class="facts"><h2>${esc(u.title)}</h2>
${notes.map(n => `<p>${esc(n)}</p>`).join('')}
<p class="fst${f.check ? ' ok' : ''}">${esc(f.check ? `${u[f.check.level]} · ${dateTxt(f.check.date)}.${f.check.level === 'reviewed' ? ' ' + u.next : ''}` : u.draft)} <a href="${pre(lang)}/corrections/">${esc(u.log)}</a></p>
${src.length ? `<ol class="src">${src.map(x => `<li><a href="${esc(x.u)}" rel="noopener">${esc(x.t)}</a> — ${esc(x.by)}</li>`).join('')}</ol>` : ''}
</section>`;
}

const ogImg = key => has(`og/${key}.png`) ? `${ORIGIN}/og/${key}.png` : `${ORIGIN}/og.png`;
const out = [];   // [путь, html]
const sitemap = [];   // {url, alt}

// ---------- сюжеты ----------
for (const lang of ['ru', 'en']){
  const E = lang === 'en' ? E_EN : E_RU, en = lang === 'en', t = T[lang];
  const byId = Object.fromEntries(E.map(e => [e.id, e]));
  const ok = e => !en || CORE_EN[e.id];
  for (const e of E){
    if (!ok(e)) continue;
    const url = `${pre(lang)}/story/${e.id}/`;
    const alt = en ? `/story/${e.id}/` : CORE_EN[e.id] ? `/en/story/${e.id}/` : null;
    const sp = spanTxt(e.span, en);
    let rul = RUL2['e:' + e.id] || [];
    if (STORY_SLUG[e.id]) rul = [...rul, ...rulersOf(STORY_SLUG[e.id])];
    const rel = (e.rel || []).map(id => byId[id]).filter(r => r && ok(r));
    const body = `<article>
<p class="eyebrow">${t.type1[e.type] || ''} · <span class="num">${esc(sp)}</span></p>
<h1>${esc(e.name)}</h1>
<p class="lead">${esc(e.sum)}</p>
${otherNames(e, lang).length ? `<p>${akaLabel(e, lang, otherNames(e, lang).length)}: ${esc(otherNames(e, lang).join(', '))}</p>\n` : ''}<p><a class="btn" href="${atlas(lang, `e=${e.id}`)}">${t.open}</a></p>
<h2>${t.events}</h2>
${evList(lang, e.ev, `e=${e.id}`)}
${factsBlock(lang, e)}
${rulTable(lang, rul)}
${rel.length ? `<section><h2>${t.related}</h2><ul class="chips">${rel.map(r => `<li><a href="${pre(lang)}/story/${r.id}/">${esc(r.name)}</a></li>`).join('')}</ul></section>` : ''}
</article>`;
    const title = storyTitle(e, lang);
    out.push([url, page(lang, { title, desc: storyDesc(e, rul.length, lang), url, alt, body, og: { h1: e.name, img: ogImg('story-' + e.id), article: true },
      crumbs: [[t.site, home(lang)], [t.stories, `${pre(lang)}/story/`], [e.name, url]] })]);
    sitemap.push({ url, alt });
  }
  // оглавление
  const groups = ['people', 'state', 'war', 'person', 'era'].map(k => [k, E.filter(e => e.type === k && ok(e)).sort((a, b) => a.span[0] - b.span[0])]).filter(g => g[1].length);
  const url = `${pre(lang)}/story/`;
  const body = `<h1>${t.storyIdx}</h1>
<p><a href="${pre(lang)}/central-asia/">${t.ca}</a> · <a href="${pre(lang)}/corrections/">${t.fix}</a></p>
${groups.map(([k, l]) => `<section><h2>${t.types[k]}</h2><ul class="idx">${l.map(e => `<li><a href="${pre(lang)}/story/${e.id}/">${esc(e.name)}</a> <span class="num">${esc(spanTxt(e.span, en))}</span></li>`).join('')}</ul></section>`).join('\n')}`;
  out.push([url, page(lang, { title: `${t.storyIdx} · ${t.site}`, desc: cut(en ? `${groups.reduce((s, g) => s + g[1].length, 0)} stories on an interactive historical map: borders from antiquity to the present, campaigns, battles and lists of rulers.` : `${groups.reduce((s, g) => s + g[1].length, 0)} сюжетов на интерактивной исторической карте: границы от древности до наших дней, походы, сражения и списки правителей.`),
    url, alt: en ? '/story/' : '/en/story/', body, og: { h1: t.storyIdx, img: `${ORIGIN}/og.png` }, crumbs: [[t.site, en ? '/en/' : '/'], [t.stories, url]] })]);
  sitemap.push({ url, alt: en ? '/story/' : '/en/story/' });
}

// ---------- страны ----------
for (const lang of ['ru', 'en']){
  const en = lang === 'en', t = T[lang];
  const E = en ? E_EN : E_RU, byId = Object.fromEntries(E.map(e => [e.id, e]));
  const list = [];
  for (const c of COUNTRIES){
    const file = en ? `geo/en/${c.slug}.json` : `geo/hist/${c.slug}.json`;
    if (!has(file)) continue;
    const pack = rd(file);
    const parts = 'a' in pack || 'm' in pack || 'h' in pack ? [pack.a, pack.m, pack.h] : [null, null, pack];
    const name = en ? c.en : c.ru;
    const sum = parts.filter(p => p && p.sum).map(p => p.sum)[0] || '';
    const url = `${pre(lang)}/country/${c.slug}/`, alt = en ? `/country/${c.slug}/` : has(`geo/en/${c.slug}.json`) ? `/en/country/${c.slug}/` : null;
    const q = c.story ? `e=${c.story}` : `e=c-${c.slug}`;
    const rel = c.story && byId[c.story] && (!en || CORE_EN[c.story]) ? byId[c.story] : null;
    const rul = rulersOf(c.slug);
    const body = `<article>
<p class="eyebrow">${t.country}</p>
<h1>${esc(name)}</h1>
<p class="lead">${esc(sum)}</p>
<p><a class="btn" href="${atlas(lang, q)}">${t.open}</a>${rel ? ` <a class="btn btn--ghost" href="${pre(lang)}/story/${rel.id}/">${esc(rel.name)}</a>` : ''}</p>
${parts.map((p, i) => p && p.ev && p.ev.length ? `<h2>${t.parts[i]}</h2>${p.sum && p.sum !== sum ? `<p>${esc(p.sum)}</p>` : ''}\n${evList(lang, [...p.ev].sort((a, b) => a.y - b.y), q)}` : '').join('\n')}
${rulTable(lang, rul)}
</article>`;
    const title = countryTitle(name, parts, rul.length, lang);
    out.push([url, page(lang, { title, desc: countryDesc(sum, parts, rul.length, lang), url, alt, body, og: { h1: name, img: ogImg('country-' + c.slug), article: true },
      crumbs: [[t.site, home(lang)], [t.countries, `${pre(lang)}/country/`], [name, url]] })]);
    sitemap.push({ url, alt });
    list.push({ name, slug: c.slug, n: rul.length });
  }
  const coll = new Intl.Collator(lang);
  list.sort((a, b) => coll.compare(a.name, b.name));
  const letters = [...new Set(list.map(c => c.name[0].toUpperCase()))];
  const url = `${pre(lang)}/country/`;
  const body = `<h1>${t.countryIdx}</h1>
${letters.map(L => `<section><h2>${L}</h2><ul class="idx">${list.filter(c => c.name[0].toUpperCase() === L).map(c => `<li><a href="${pre(lang)}/country/${c.slug}/">${esc(c.name)}</a></li>`).join('')}</ul></section>`).join('\n')}`;
  out.push([url, page(lang, { title: `${t.countryIdx} · ${t.site}`, desc: cut(en ? `The history of ${list.length} countries on an interactive map: what states existed on their land from antiquity to the present, key events and full lists of rulers.` : `История ${list.length} стран мира на интерактивной карте: какие государства были на их земле с древности до наших дней, главные события и полные списки правителей.`),
    url, alt: en ? '/country/' : '/en/country/', body, og: { h1: t.countryIdx, img: `${ORIGIN}/og.png` }, crumbs: [[t.site, en ? '/en/' : '/'], [t.countries, url]] })]);
  sitemap.push({ url, alt: en ? '/country/' : '/en/country/' });
}

// ---------- проверка фактов: /corrections/ ----------
const CX = {
  ru: { h1: 'Проверка фактов и журнал исправлений',
    lead: 'Тексты атласа собраны из открытых источников с помощью ИИ. Теперь они сверяются с энциклопедиями и научными работами — сюжет за сюжетом. Каждое исправление записывается сюда: что было, что стало и на каком источнике это основано.',
    stat: (c, k, n, s, f) => `Проверено: ${c} из ${n} сюжетов, из них сверено с научными изданиями: ${k}. Источники указаны у ${s} сюжетов. Исправлений: ${f}.`,
    how: 'Как проверяем', howL: ['События сверяются с энциклопедиями и первоисточниками. У каждого сюжета указаны источники; каждая ссылка проверена.', 'Даты древней и кочевой истории часто условны — они помечены «ок.» или веком. Спорное помечается как спорное.', 'Две ступени. «Проверено по открытым справочникам» — события сверены с энциклопедическими статьями и первоисточниками в открытом доступе, найденные ошибки исправлены. «Сверено с научными изданиями» — следующая ступень: проверка по научным книгам и статьям.'],
    done: 'Проверенные сюжеты', none: 'Пока нет.', log: 'Журнал исправлений', noFix: 'Исправлений пока нет.',
    was: 'Было', now: 'Стало', why: 'Почему', src: 'Источник', sum: 'описание сюжета', ev: t => `событие «${t}»`, reader: 'по сообщению читателя',
    found: 'Нашли ошибку?', foundP: 'Напишите через форму — исправление появится в этом журнале.', form: 'Сообщить об ошибке', title: 'Проверка фактов и журнал исправлений' },
  en: { h1: 'Fact-checking and corrections log',
    lead: 'The atlas texts were compiled from open sources with AI help. They are now being checked against encyclopedias and scholarly works, story by story. Every correction is recorded here: what it said, what it says now, and the source behind the change.',
    stat: (c, k, n, s, f) => `Checked: ${c} of ${n} stories, of which checked against scholarly publications: ${k}. Sources listed for ${s} stories. Corrections: ${f}.`,
    how: 'How we check', howL: ['Events are checked against encyclopedias and primary sources. Every story lists its sources, and every link has been checked.', 'Dates in ancient and nomadic history are often conventional — they are marked "c." or by century. Disputed points are marked as disputed.', 'Two levels. "Checked against open reference works" means the events were compared with encyclopedia articles and openly available primary sources, and the errors found were fixed. "Checked against scholarly publications" is the next level: checking against academic books and articles.'],
    done: 'Checked stories', none: 'None yet.', log: 'Corrections log', noFix: 'No corrections yet.',
    was: 'Was', now: 'Now', why: 'Why', src: 'Source', sum: 'story summary', ev: t => `event “${t}”`, reader: 'reported by a reader',
    found: 'Found a mistake?', foundP: 'Tell us through the form — the fix will appear in this log.', form: 'Report a mistake', title: 'Fact-checking and corrections log' },
};
for (const lang of ['ru', 'en']){
  const en = lang === 'en', t = T[lang], c = CX[lang];
  const E = en ? E_EN : E_RU, byId = Object.fromEntries(E.map(e => [e.id, e]));
  const ok = e => !en || CORE_EN[e.id];
  const ckOf = e => FACTS.stories[e.id]?.check;
  const list = E.filter(e => ok(e) && ckOf(e)).sort((a, b) => ckOf(b).date.localeCompare(ckOf(a).date) || a.name.localeCompare(b.name, lang));
  const strong = list.filter(e => ckOf(e).level === 'checked').length;
  const withSrc = E.filter(e => ok(e) && (FACTS.stories[e.id]?.src || []).length).length;
  const place = x => { const e = byId[x.id]; if (!e) return ''; const m = /^ev\.(\d+)\./.exec(x.where); return m && e.ev[+m[1]] ? c.ev(e.ev[+m[1]].t) : c.sum; };
  const fixes = [...FIXES].filter(x => byId[x.id] && ok(byId[x.id])).sort((a, b) => b.d.localeCompare(a.d));
  const url = `${pre(lang)}/corrections/`;
  const body = `<article>
<h1>${c.h1}</h1>
<p class="lead">${c.lead}</p>
<p><b>${c.stat(list.length, strong, E.filter(ok).length, withSrc, fixes.length)}</b></p>
<h2>${c.how}</h2><ul>${c.howL.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
<h2>${c.done}</h2>
${list.length ? `<ul class="idx">${list.map(e => `<li><a href="${pre(lang)}/story/${e.id}/">${esc(e.name)}</a> <span class="num">${dateTxt(ckOf(e).date)}</span></li>`).join('')}</ul>` : `<p>${c.none}</p>`}
<h2>${c.log}</h2>
${fixes.length ? `<ol class="fixes">${fixes.map(x => `<li><p class="m"><span class="num">${dateTxt(x.d)}</span> · <a href="${pre(lang)}/story/${x.id}/">${esc(byId[x.id].name)}</a>, ${esc(place(x))}${x.from === 'reader' ? ` · ${c.reader}` : ''}</p>
<p><b>${c.was}:</b> ${esc(x.was[lang])}</p><p><b>${c.now}:</b> ${esc(x.now[lang])}</p><p><b>${c.why}:</b> ${esc(x.why[lang])}${x.src ? ` <a href="${esc(x.src)}" rel="noopener">${c.src}</a>` : ''}</p></li>`).join('')}</ol>` : `<p>${c.noFix}</p>`}
<h2>${c.found}</h2><p>${c.foundP} <a href="/feedback/${en ? '?lang=en' : ''}">${c.form}</a></p>
</article>`;
  out.push([url, page(lang, { title: `${c.title} · ${t.site}`, desc: cut(c.lead), url, alt: en ? '/corrections/' : '/en/corrections/', body, og: { h1: c.h1, img: `${ORIGIN}/og.png` }, crumbs: [[t.site, en ? '/en/' : '/'], [c.h1, url]] })]);
  sitemap.push({ url, alt: en ? '/corrections/' : '/en/corrections/' });
}

// ---------- регион: /central-asia/ (состав — data/regions.json) ----------
const RX = {
  ru: { h1: 'История Центральной Азии на карте', title: 'История Центральной Азии на карте: сюжеты, страны и правители',
    lead: n => `От скифов и хунну до Казахского и Кокандского ханств: ${n} ${n % 10 === 1 && n % 100 !== 11 ? "сюжет" : [2,3,4].includes(n % 10) && ![12,13,14].includes(n % 100) ? "сюжета" : "сюжетов"} на живой карте и история стран региона со всеми правителями.`,
    open: 'Открыть Шёлковый путь на карте', st: 'Сюжеты', co: 'Страны региона', checked: 'проверено',
    dist: 'Что важно различать', distL: ['Государство — кто контролировал территорию.', 'Народ — кто её населял. Под одной властью обычно жили разные народы.', 'Археологическая культура — набор находок. Она не всегда совпадает с одним народом.', 'Генетическое происхождение современного населения — отдельный вопрос, его не решают ни границы, ни названия.'],
    prim: 'Первоисточники по истории региона', primP: 'На эти хроники опираются энциклопедии и исследования, с которыми сверяются сюжеты атласа.',
    primL: [['Сыма Цянь, «Ши цзи»', 'ок. 100 до н. э.', 'хунну, усуни, Давань (Фергана)'], ['Бань Гу, «Хань шу»', 'I век', 'хунну и Западный край'], ['Орхонские надписи в честь Кюль-тегина и Бильге-кагана', 'VIII век', 'Тюркский каганат о себе'], ['«Синь Тан шу»', 'XI век', 'уйгуры и енисейские кыргызы'], ['Махмуд Кашгари, «Диван лугат ат-тюрк»', '1070-е', 'тюркские народы и их языки'], ['Ала ад-Дин Джувейни, «История завоевателя мира»', 'XIII век', 'монгольские завоевания'], ['Рашид ад-Дин, «Джами ат-таварих»', 'начало XIV века', 'монголы и тюркские племена'], ['Мухаммад Хайдар Дулати, «Тарих-и Рашиди»', 'XVI век', 'Моголистан и начало Казахского ханства'], ['Захир ад-Дин Бабур, «Бабур-наме»', 'XVI век', 'Фергана и Мавераннахр']] },
  en: { h1: 'History of Central Asia on the map', title: 'History of Central Asia on the map: stories, countries and rulers',
    lead: n => `From the Scythians and the Xiongnu to the Kazakh and Kokand khanates: ${n} stories on a live map, plus the history of the region's countries with all their rulers.`,
    open: 'Open the Silk Road on the map', st: 'Stories', co: 'Countries of the region', checked: 'checked',
    dist: 'What to tell apart', distL: ['A state — who controlled the land.', 'A people — who lived on it. Different peoples usually lived under one rule.', 'An archaeological culture — a set of finds. It does not always match a single people.', 'The genetic origin of today\'s population is a separate question that neither borders nor names settle.'],
    prim: 'Primary sources for the region\'s history', primP: 'These chronicles underlie the encyclopedias and studies the atlas stories are checked against.',
    primL: [['Sima Qian, Shiji (Records of the Grand Historian)', 'c. 100 BC', 'the Xiongnu, the Wusun, Dayuan (Ferghana)'], ['Ban Gu, Book of Han', '1st century', 'the Xiongnu and the Western Regions'], ['Orkhon inscriptions for Kul Tigin and Bilge Khagan', '8th century', 'the Turkic Khaganate in its own words'], ['New Book of Tang', '11th century', 'the Uyghurs and the Yenisei Kyrgyz'], ['Mahmud al-Kashgari, Dīwān Lughāt al-Turk', '1070s', 'the Turkic peoples and their languages'], ['Ata-Malik Juvayni, History of the World Conqueror', '13th century', 'the Mongol conquests'], ['Rashid al-Din, Jami al-tawarikh', 'early 14th century', 'the Mongols and the Turkic tribes'], ['Mirza Muhammad Haidar Dughlat, Tarikh-i Rashidi', '16th century', 'Moghulistan and the rise of the Kazakh Khanate'], ['Zahir al-Din Babur, Baburnama', '16th century', 'Ferghana and Transoxiana']] },
};
for (const lang of ['ru', 'en']){
  const en = lang === 'en', t = T[lang], r = RX[lang], R = REGIONS['central-asia'];
  const E = en ? E_EN : E_RU, byId = Object.fromEntries(E.map(e => [e.id, e]));
  const st = R.stories.map(id => byId[id]).filter(e => e && (!en || CORE_EN[e.id])).sort((a, b) => a.span[0] - b.span[0]);
  const co = R.countries.map(sl => COUNTRIES.find(c => c.slug === sl)).filter(c => c && has(en ? `geo/en/${c.slug}.json` : `geo/hist/${c.slug}.json`));
  const url = `${pre(lang)}/central-asia/`;
  const body = `<article>
<h1>${r.h1}</h1>
<p class="lead">${esc(r.lead(st.length))}</p>
<p><a class="btn" href="${atlas(lang, 'e=silk_road')}">${r.open}</a></p>
<h2>${r.st}</h2>
<ul class="idx">${st.map(e => `<li><a href="${pre(lang)}/story/${e.id}/">${esc(e.name)}</a> <span class="num">${esc(spanTxt(e.span, en))}</span>${FACTS.stories[e.id]?.check ? ` · ✓ ${r.checked}` : ''}</li>`).join('')}</ul>
<h2>${r.co}</h2>
<ul class="chips">${co.map(c => `<li><a href="${pre(lang)}/country/${c.slug}/">${esc(en ? c.en : c.ru)}</a></li>`).join('')}</ul>
<h2>${r.dist}</h2><ul>${r.distL.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
<h2>${r.prim}</h2><p>${r.primP}</p>
<ul>${r.primL.map(([n, y, w]) => `<li><b>${esc(n)}</b> (${esc(y)}) — ${esc(w)}</li>`).join('')}</ul>
<p><a href="${pre(lang)}/corrections/">${t.fix}</a></p>
</article>`;
  out.push([url, page(lang, { title: `${r.title} · ${t.site}`, desc: cut(r.lead(st.length)), url, alt: en ? '/central-asia/' : '/en/central-asia/', body, og: { h1: r.h1, img: ogImg('story-silk_road') }, crumbs: [[t.site, en ? '/en/' : '/'], [r.h1, url]] })]);
  sitemap.push({ url, alt: en ? '/central-asia/' : '/en/central-asia/' });
}

// ---------- запись ----------
for (const dir of ['story', 'country', 'en/story', 'en/country', 'corrections', 'en/corrections', 'central-asia', 'en/central-asia']) fs.rmSync(path.join(ROOT, dir), { recursive: true, force: true });
for (const [url, html] of out){
  const f = path.join(ROOT, url, 'index.html');
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, html);
}
// витрина: русская страница и её английская пара /en/…
const extra = ['/', '/sources/', '/creators/', '/schools/', '/support/']
  .filter(u => has(u.slice(1) + 'index.html'))
  .flatMap(u => has('en' + u + 'index.html') ? [{ url: u, alt: '/en' + u }, { url: '/en' + u, alt: u }] : [{ url: u }]);
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
  <url><loc>${ORIGIN}/map</loc><xhtml:link rel="alternate" hreflang="ru" href="${ORIGIN}/map"/><xhtml:link rel="alternate" hreflang="en" href="${ORIGIN}/map?lang=en"/></url>
  <url><loc>${ORIGIN}/map?lang=en</loc><xhtml:link rel="alternate" hreflang="ru" href="${ORIGIN}/map"/><xhtml:link rel="alternate" hreflang="en" href="${ORIGIN}/map?lang=en"/></url>
${[...extra, ...sitemap].map(({ url, alt }) => {
  if (!alt) return `  <url><loc>${ORIGIN}${url}</loc></url>`;
  const [ru, enU] = url.startsWith('/en/') ? [alt, url] : [url, alt];
  return `  <url><loc>${ORIGIN}${url}</loc><xhtml:link rel="alternate" hreflang="ru" href="${ORIGIN}${ru}"/><xhtml:link rel="alternate" hreflang="en" href="${ORIGIN}${enU}"/></url>`;
}).join('\n')}
</urlset>
`;
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), xml);
const bytes = out.reduce((s, [, h]) => s + Buffer.byteLength(h), 0);
console.log(`страниц: ${out.length} (${(bytes / 1e6).toFixed(1)} МБ), в sitemap: ${sitemap.length + 2 + extra.length}`);
