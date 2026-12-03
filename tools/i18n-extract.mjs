// Выгружает русские тексты сюжетов без перевода в i18n/todo-ru.json (формат как core-ru.json).
// node tools/i18n-extract.mjs            — все сюжеты без перевода в core-en.json
// node tools/i18n-extract.mjs id1 id2    — только эти
import fs from 'node:fs';
import path from 'node:path';
import { loadStories, ROOT } from './stories.mjs';

const SKIP = new Set(['id', 'alias', 'color', 'type']);
const CYR = /[А-Яа-яЁё]/;
export function ruStrings(e){
  const out = {};
  const walk = (o, p) => {
    if (typeof o === 'string'){ if (CYR.test(o)) out[p.join('.')] = o; return; }
    if (Array.isArray(o)) o.forEach((v, i) => walk(v, [...p, i]));
    else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (!(p.length === 0 && SKIP.has(k))) walk(v, [...p, k]);
  };
  walk(e, []);
  return out;
}
const E = loadStories();
const tr = JSON.parse(fs.readFileSync(path.join(ROOT, 'i18n/core-en.json'), 'utf8'));
const want = process.argv.slice(2);
const res = {};
for (const e of E) if (want.length ? want.includes(e.id) : !tr[e.id]) res[e.id] = ruStrings(e);
fs.writeFileSync(path.join(ROOT, 'i18n/todo-ru.json'), JSON.stringify(res, null, 1));
console.log(Object.keys(res).length, 'сюжетов,', Object.values(res).reduce((s, m) => s + Object.keys(m).length, 0), 'строк');
