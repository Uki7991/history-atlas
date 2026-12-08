// Подставляет домен сайта везде, где он нужен, и пересобирает страницы сюжетов и стран.
// node tools/set-domain.mjs atlas-example.com
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT } from './stories.mjs';

const host = (process.argv[2] || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '').toLowerCase();
if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(host)) { console.error('Укажите домен: node tools/set-domain.mjs example.org'); process.exit(1); }
const origin = 'https://' + host;

const siteFile = path.join(ROOT, 'tools/site.json');
const site = JSON.parse(fs.readFileSync(siteFile, 'utf8'));
const old = site.origin.replace(/\/$/, '');
site.origin = origin;
fs.writeFileSync(siteFile, JSON.stringify(site, null, 2) + '\n');

const pages = ['sources', 'creators', 'schools', 'support', 'feedback'].flatMap(d => [`${d}/index.html`, `en/${d}/index.html`]);
for (const f of ['index.html', 'en/index.html', 'map.html', 'robots.txt', ...pages]){
  const p = path.join(ROOT, f);
  if (!fs.existsSync(p)) continue;
  const s = fs.readFileSync(p, 'utf8');
  const t = s.split(old).join(origin).split('https://example.com').join(origin).replace(/^# Замените example\.com.*\r?\n/m, '');
  if (t !== s) { fs.writeFileSync(p, t); console.log('обновлён', f); }
}
execFileSync(process.execPath, [path.join(ROOT, 'tools/build-seo.mjs')], { stdio: 'inherit' });
console.log('Готово:', origin);
