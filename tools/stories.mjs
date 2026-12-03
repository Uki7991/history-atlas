// Достаёт встроенные сюжеты (массив E) из index.html без браузера.
// import { loadStories } from './stories.mjs';  const E = loadStories();
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function loadStories(){
  const lines = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').split(/\r?\n/);
  const a = lines.findIndex(l => l.startsWith('const SNAPS = ['));
  const b = lines.findIndex((l, i) => i > a && l.startsWith('const E = ['));
  let c = b; while (c < lines.length && lines[c] !== '];') c++;
  if (a < 0 || b < 0 || c >= lines.length) throw new Error('index.html: не найден массив сюжетов');
  const code = 'const EN = false, L = (r, e) => r, NOW_Y = 2026;\n' + lines.slice(a, c + 1).join('\n') + '\nglobalThis.__E = E;';
  const ctx = { Math, JSON, Object, Array, Number, String, console };
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  return ctx.__E;
}

// Русские названия держав на исторических картах (const RU = {…} и Object.assign(RU, {…}) в index.html)
export function loadRuNames(){
  const lines = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').split(/\r?\n/);
  // блок от «const RU = {» до первой строки, которая не продолжает словарь
  const a = lines.findIndex(l => l.startsWith('const RU = {'));
  let b = a + 1;
  while (b < lines.length && /^(Object\.assign\(RU|\s*"|\s*$)/.test(lines[b])) b++;
  const code = lines.slice(a, b).join('\n') + '\nglobalThis.__RU = RU;';
  const ctx = { Object };
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  return ctx.__RU;
}

if (process.argv[1] &&fileURLToPath(import.meta.url) === path.resolve(process.argv[1])){
  const E = loadStories();
  const tr = JSON.parse(fs.readFileSync(path.join(ROOT, 'i18n/core-en.json'), 'utf8'));
  const by = {};
  for (const e of E) (by[e.type] ||= []).push(e.id);
  console.log('сюжетов:', E.length, Object.fromEntries(Object.entries(by).map(([k, v]) => [k, v.length])));
  const miss = E.filter(e => !tr[e.id]).map(e => e.id);
  console.log('без перевода:', miss.length);
  console.log(miss.join(' '));
}
