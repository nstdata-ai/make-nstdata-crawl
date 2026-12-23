import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { workflow as snapshot } from '../src/amazon.mjs';
import { bootstrap, monitor, qa as batch } from '../monitor/build.mjs';

const app = 'nstdata-crawl';
const basePage = { url: 'https://example.org/', formats: ['markdown'], onlyMainContent: true };
function step(id, module, label, mapper) {
  return {
    id,
    module: 'app#' + app + ':' + module,
    version: 1,
    parameters: {},
    mapper,
    metadata: { designer: { x: (id - 1) * 300, y: 0, name: label } },
  };
}
function example(name, ...flow) {
  return { name: 'Nstdata Crawl · ' + name, flow, metadata: structuredClone(snapshot.metadata) };
}

function site(oauth) {
  const suffix = oauth ? 'OAuth' : '';
  const start = step(1, 'startCrawl' + suffix, 'Start a three-page crawl', {
    url: 'https://docs.nstdata.io/docs/crawl/overview',
    formats: ['markdown'],
    onlyMainContent: false,
    maxPages: 3,
    maxDepth: 1,
    ignoreQuery: true,
  });
  const status = step(2, 'getCrawlStatus' + suffix, 'Check the same crawl', {
    crawlId: '{{1.crawlId}}',
    wait: true,
  });
  const pages = step(
    3,
    oauth ? 'getCrawlPagesOAuth' : 'listCrawledPages',
    oauth ? 'Read the first batch' : 'List pages individually',
    { crawlId: '{{1.crawlId}}', limit: oauth ? 2 : 3 },
  );
  pages.filter = {
    name: 'Completed crawls only',
    conditions: [[{ a: '{{2.status}}', o: 'text:equal', b: 'completed' }]],
  };
  return example(oauth ? 'Website to a page batch (OAuth)' : 'Website to page bundles', start, status, pages);
}

export function blueprints(id = app) {
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(id))
    throw Error('Use the Make app ID only, without the URL or app# prefix.');
  const files = {
    'page-markdown': example(
      'Page to Markdown',
      step(1, 'scrapePage', 'Read one page', { ...basePage, mode: 'sync', resolveRefs: true }),
    ),
    'page-oauth': example(
      'Async page with OAuth',
      step(1, 'scrapePageOAuth', 'Request a task ID', { ...basePage, mode: 'async' }),
      step(2, 'getScrapeResultOAuth', 'Check the original task', { taskId: '{{1.taskId}}', wait: true }),
    ),
    'website-pages': site(false),
    'website-oauth': site(true),
    'amazon-snapshot': snapshot,
    'amazon-batch': batch,
    'amazon-create-sheet': bootstrap,
    'amazon-monitor-preview': monitor(false),
    'amazon-monitor-gmail': monitor(true),
  };
  const result = structuredClone(files);
  for (const bp of Object.values(result)) {
    for (const module of bp.flow) {
      if (module.module.startsWith('app#' + app + ':'))
        module.module = 'app#' + id + ':' + module.module.split(':')[1];
    }
  }
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const check = args.length === 1 && args[0] === '--check';
  const custom = args.length === 2 && args[0] === '--app-id';
  if (args.length && !check && !custom) throw Error('Use no arguments, --check, or --app-id <Make app ID>.');
  const base = custom ? 'local-blueprints' : 'examples/workflows';
  const files = blueprints(custom ? args[1] : app);
  if (!check) mkdirSync(base, { recursive: true });
  for (const [name, bp] of Object.entries(files)) {
    const path = join(base, name + '.blueprint.json');
    const text = JSON.stringify(bp, null, 2) + '\n';
    if (check) {
      if (readFileSync(path, 'utf8') !== text) throw Error('Regenerate ' + path + ' with npm run examples.');
    } else writeFileSync(path, text);
  }
  console.log(
    (check ? 'Checked ' : 'Generated ') + Object.keys(files).length + ' blueprints in ' + base + '.',
  );
}
