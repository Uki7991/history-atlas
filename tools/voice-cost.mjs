// Сколько стоит озвучить сюжеты студийным голосом (ElevenLabs) и какой брать цену с наценкой.
// Считает тот же текст, что читает озвучка в атласе (eventText в index.html): год, заголовок, описание, «Значение».
//
//   node tools/voice-cost.mjs                        — все сюжеты, цены по умолчанию
//   node tools/voice-cost.mjs --story=mongol         — один сюжет
//   node tools/voice-cost.mjs --price=0.04 --margin=0.4 --takes=1.5 --fee=0.1
//
// --price   $ за 1000 знаков (ElevenLabs API, 6 декабря 2026: v4 — 0.08, v4 Turbo — 0.04; elevenlabs.io/pricing/api)
// --margin  маржа от цены продажи: цена = себестоимость / (1 − margin − fee)
// --takes   сколько раз в среднем генерируется каждый текст (дубли, переозвучка после правок)
// --fee     комиссия платёжной площадки, доля от цены
import fs from 'node:fs';
import path from 'node:path';
import { loadStories, ROOT } from './stories.mjs';

const arg = (k, d) => { const a = process.argv.find(s => s.startsWith(`--${k}=`)); return a ? a.split('=')[1] : d; };
const PRICE = +arg('price', 0.08), MARGIN = +arg('margin', 0.4), TAKES = +arg('takes', 1.5), FEE = +arg('fee', 0), ONLY = arg('story', '');
const CHARS_PER_SEC = 14.5;            // как estimateMs в index.html
const MP3_KBPS = 64;
if (MARGIN + FEE >= 1) throw new Error('margin + fee должны быть меньше 1');

const E = loadStories();
const EN = JSON.parse(fs.readFileSync(path.join(ROOT, 'i18n/core-en.json'), 'utf8'));

// Длина текста одного события так, как его читает narrate(): «год. заголовок. описание Значение. …»
const evLen = (yl, t, d, q, sig) => yl.length + 2 + t.length + 2 + d.length + (q ? sig.length + q.length : 0);
const ruLen = s => s.ev.reduce((a, e) => a + evLen(e.yl || String(e.y), e.t, e.d, e.q, 'Значение. '), 0);
const enLen = s => s.ev.reduce((a, e, i) => {
  const tr = EN[s.id] || {}, g = k => tr[`ev.${i}.${k}`] ?? e[k] ?? '';
  return a + evLen(String(g('yl') || e.y), g('t'), g('d'), e.q ? g('q') : '', 'Significance. ');
}, 0);

const list = ONLY ? E.filter(s => s.id === ONLY) : E;
if (!list.length) throw new Error(`нет сюжета ${ONLY}`);
const rows = list.map(s => ({ id: s.id, ev: s.ev.length, ru: ruLen(s), en: enLen(s) }));

const usd = c => c / 1000 * PRICE * TAKES;
const sale = c => usd(c) / (1 - MARGIN - FEE);
const $ = v => '$' + (v < 1 ? v.toFixed(3) : v.toFixed(2));
const min = c => (c / CHARS_PER_SEC / 60);

const sum = k => rows.reduce((a, r) => a + r[k], 0);
const stat = k => { const v = rows.map(r => r[k]).sort((a, b) => a - b); return { total: sum(k), mean: Math.round(sum(k) / v.length), median: v[v.length >> 1], max: v[v.length - 1] }; };

console.log(`Цена: ${$(PRICE)} за 1000 знаков · дублей в среднем ×${TAKES} · маржа ${MARGIN * 100}% · комиссия ${FEE * 100}%`);
console.log(`Сюжетов: ${rows.length}, событий: ${sum('ev')}\n`);
for (const [k, name] of [['ru', 'Русский'], ['en', 'English']]){
  const s = stat(k);
  console.log(`${name}: ${s.total.toLocaleString('ru')} знаков, ${(min(s.total) / 60).toFixed(1)} ч звука, ~${Math.round(min(s.total) * 60 * MP3_KBPS / 8 / 1024)} МБ mp3`);
  console.log(`  озвучить всё один раз:   ${$(usd(s.total))}`);
  console.log(`  один сюжет (медиана):    ${s.median} знаков, ${min(s.median).toFixed(1)} мин → себестоимость ${$(usd(s.median))}, цена с маржой ${$(sale(s.median))}`);
  console.log(`  самый длинный сюжет:     ${s.max} знаков, ${min(s.max).toFixed(1)} мин → себестоимость ${$(usd(s.max))}, цена с маржой ${$(sale(s.max))}`);
}
const both = usd(sum('ru') + sum('en'));
console.log(`\nОба языка, все сюжеты: себестоимость ${$(both)}; чтобы окупить с маржой ${MARGIN * 100}%, нужно выручки ${$(both / (1 - MARGIN - FEE))}`);
if (ONLY) console.log(rows[0]);
