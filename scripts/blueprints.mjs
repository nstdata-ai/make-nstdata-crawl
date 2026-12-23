import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { monitor, sheetRequest } from '../monitor/build.mjs';

const app = 'nstdata-crawl';
const name = 'amazon-monitor-gmail.blueprint.json';

export function blueprint(id = app) {
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(id))
    throw Error('Use the Make app ID only, without the URL or app# prefix.');
  const bp = monitor();
  for (const module of bp.flow) {
    if (module.module.startsWith('app#' + app + ':'))
      module.module = 'app#' + id + ':' + module.module.split(':')[1];
  }
  return bp;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const check = args.length === 1 && args[0] === '--check';
  const custom = args.length === 2 && args[0] === '--app-id';
  if (args.length && !check && !custom) throw Error('Use no arguments, --check, or --app-id <Make app ID>.');
  const base = custom ? 'local-blueprints' : 'examples/workflows';
  if (check && readdirSync(base).some((f) => f.endsWith('.json') && f !== name))
    throw Error('Only the Amazon competitor monitor belongs in examples/workflows.');
  const files = [[join(base, name), blueprint(custom ? args[1] : app)]];
  // The setup payload goes into a Google Sheets request body, never into the Make blueprint importer.
  if (!custom) files.push(['docs/google-sheets-request.json', sheetRequest()]);
  for (const [path, value] of files) {
    const text = JSON.stringify(value, null, 2) + '\n';
    if (check) {
      if (readFileSync(path, 'utf8') !== text) throw Error('Regenerate ' + path + ' with npm run examples.');
    } else {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text);
    }
  }
  console.log((check ? 'Checked ' : 'Generated ') + join(base, name));
}
