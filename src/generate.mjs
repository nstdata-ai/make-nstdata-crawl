import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { base, connection } from './common.mjs';
import { scrape, getResult, readContent } from './scrape.mjs';
import { start, progress, pages } from './crawl.mjs';
import { universal } from './universal.mjs';
import { oauth, oauthModules } from './oauth.mjs';
const modules = [scrape, getResult, readContent, start, progress, pages, universal];
const metadata = {
  name: 'nstdata-crawl',
  label: 'Nstdata Crawl',
  theme: '#4226DE',
  language: 'en',
  audience: 'global',
  private: true,
  description: 'Convert webpages to Markdown, HTML or links and crawl websites with Nstdata Crawl.',
};
const check = process.argv.includes('--check');
function emit(dir, sections) {
  for (const [key, data] of Object.entries(sections)) {
    const file = dir + '/' + key + '.json',
      raw = JSON.stringify(data, null, 2) + '\n';
    if (check) {
      if (readFileSync(file, 'utf8') !== raw) throw Error('Stale section: ' + file);
    } else {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, raw);
    }
  }
}
emit('app', { metadata, base });
emit('app/connections/nstdata', connection);
for (const m of modules) emit('app/modules/' + m.metadata.name, m);
emit('oauth/connections/crawlOAuth', oauth);
for (const m of oauthModules) emit('oauth/modules/' + m.metadata.name, m);
console.log(check ? 'Generated sections match source.' : 'Generated 7 REST modules and 6 private OAuth modules.');
