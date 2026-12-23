import {
  Make,
  type CreateSDKAppBody,
  type CreateSDKConnectionBody,
  type CreateSDKModuleBody,
} from '@makehq/sdk';
import { readFileSync, readdirSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const sections = ['parameters', 'expect', 'api', 'interface', 'samples'] as const;
const raw = (file: string) => readFileSync(file + '.json', 'utf8').trim();
const meta = <T>(dir: string): T => JSON.parse(raw(dir + 'metadata'));
class Guard extends Error {}
function check(ok: unknown, msg: string): asserts ok {
  if (!ok) throw new Guard(msg);
}
function compare(path: string, expected: string, actual: unknown) {
  let parsed;
  try {
    parsed = typeof actual === 'string' ? JSON.parse(actual) : actual;
  } catch {
    throw new Guard('Unreadable remote section: ' + path);
  }
  check(isDeepStrictEqual(parsed, JSON.parse(expected)), 'Readback mismatch: ' + path);
}
const pngOK = (image: Buffer) =>
  image.length >= 24 &&
  image.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' &&
  image.readUInt32BE(16) === 512 &&
  image.readUInt32BE(20) === 512;

const previewId = 'offline-preview-no-client';
const restNames = [
  'getCrawlStatus',
  'getScrapeResult',
  'listCrawledPages',
  'makeApiCall',
  'readContent',
  'scrapePage',
  'startCrawl',
];
const oauthNames = [
  'getCrawlPagesOAuth',
  'getCrawlStatusOAuth',
  'getScrapeResultOAuth',
  'readContentOAuth',
  'scrapePageOAuth',
  'startCrawlOAuth',
];

// Use the public client ID only in memory. Reject the example value before making network calls.
function configureOAuth(text: string, id: string) {
  const api = JSON.parse(text);
  const clientFields = [api.authorize.qs, api.token.body, api.refresh.body];
  const templateId = clientFields[0].client_id;
  check(
    templateId === 'REPLACE_WITH_PUBLIC_CLIENT_ID' &&
      clientFields.every((f) => f.client_id === templateId && !('client_secret' in f)),
    'Unexpected OAuth template settings.',
  );
  check(
    /^[A-Za-z0-9._~-]+$/.test(id) && id !== templateId,
    'Set NSTDATA_MAKE_CLIENT_ID to a separate registered production public client ID.',
  );
  check(
    api.authorize.url === 'https://mcp.nstdata.io/auth' &&
      api.info.url === 'https://mcp.nstdata.io/crawl' &&
      [api.token, api.refresh].every((r) => r.url === 'https://mcp.nstdata.io/token') &&
      api.authorize.qs.code_challenge_method === 'S256' &&
      api.authorize.qs.redirect_uri === api.token.body.redirect_uri &&
      ['{{oauth.makeRedirectUri}}', '{{oauth.localRedirectUri}}'].includes(api.authorize.qs.redirect_uri) &&
      api.authorize.qs.resource === api.info.url &&
      [api.token, api.refresh].every((r) => r.body.resource === api.info.url) &&
      api.authorize.qs.scope === 'crawl:use offline_access' &&
      api.refresh.condition === '{{data.expires < addMinutes(now, 1)}}' &&
      api.refresh.response.data.expires === '{{addSeconds(now, body.expires_in)}}' &&
      api.refresh.body.grant_type === 'refresh_token',
    'Unexpected OAuth transport, callback or refresh rule.',
  );
  for (const field of clientFields) field.client_id = id;
  const updated = JSON.stringify(api, null, 2);
  check(!updated.includes(templateId), 'Template client reference remains.');
  return updated;
}

export function loadPlan(clientId = previewId) {
  const app = meta<CreateSDKAppBody>('app/');
  check(
    app.name === 'nstdata-crawl' &&
      app.label === 'Nstdata Crawl' &&
      app.private === true &&
      app.audience === 'global',
    'Unexpected app metadata.',
  );
  const icon = readFileSync('assets/make-icon.png');
  check(pngOK(icon) && icon.length <= 500000, 'Expected a 512x512 PNG under 500 kB.');
  const docs = readFileSync('USAGE.md', 'utf8').trim();
  check(
    docs.startsWith('# Nstdata Crawl') &&
      docs.includes('OAuth') &&
      docs.includes('API key') &&
      !docs.includes('/scenarios/'),
    'Invalid app guide.',
  );
  const base = raw('app/base');
  check(JSON.parse(base).baseUrl === 'https://api.nstdata.io', 'Unexpected API origin.');
  const specs = [
    {
      root: 'app',
      dir: 'nstdata',
      type: 'basic',
      label: app.label,
      names: restNames,
      keys: ['parameters', 'api'],
    },
    {
      root: 'oauth',
      dir: 'crawlOAuth',
      type: 'oauth',
      label: 'Nstdata Crawl OAuth',
      names: oauthNames,
      keys: ['parameters', 'scopes', 'scope', 'api'],
    },
  ] as const;
  const connections = specs.map(({ root, dir, type, label, keys }) => {
    const path = root + '/connections/' + dir + '/';
    const def = meta<CreateSDKConnectionBody>(path);
    check(def.type === type && def.label === label, 'Unexpected connection definition.');
    const parts = keys.map((key) => {
      const text = raw(path + key);
      const value = JSON.parse(text);
      if (type === 'oauth' && key === 'scope')
        check(isDeepStrictEqual(value, ['crawl:use', 'offline_access']), 'Unexpected default scopes.');
      if (type === 'oauth' && key === 'scopes')
        check(
          isDeepStrictEqual(Object.keys(value).sort(), ['crawl:use', 'offline_access']),
          'Unexpected available scopes.',
        );
      return { key, text: type === 'oauth' && key === 'api' ? configureOAuth(text, clientId) : text };
    });
    return { type, def, parts };
  });
  const modules = specs.flatMap(({ root, names, type }) => {
    const found = readdirSync(root + '/modules')
      .filter((n) => !n.startsWith('.'))
      .sort();
    check(isDeepStrictEqual(found, names), 'Unexpected module set in ' + root);
    return found.map((name) => {
      const dir = root + '/modules/' + name + '/';
      const def = meta<CreateSDKModuleBody>(dir);
      const typeId = name === 'makeApiCall' ? 12 : name === 'listCrawledPages' ? 9 : 4;
      check(
        def.name === name &&
          def.typeId === typeId &&
          def.label &&
          def.description &&
          def.label.endsWith(' (OAuth)') === (type === 'oauth'),
        'Unexpected module metadata: ' + name,
      );
      const parts = sections.map((key) => {
        const text = raw(dir + key);
        const content = JSON.parse(text);
        if (key === 'api') {
          check(!text.includes('qaExpiresUtc'), 'QA diagnostic output in ' + name);
          if (type === 'oauth')
            check(
              content.url === 'https://mcp.nstdata.io/crawl' &&
                content.headers.Authorization === 'Bearer {{connection.accessToken}}' &&
                !text.includes('connection.apiKey'),
              'Invalid OAuth module transport.',
            );
          else check(!text.includes('connection.accessToken'), 'OAuth binding on REST module.');
        }
        return { key, text };
      });
      return { type, def, parts };
    });
  });
  const count = 1 + [...modules, ...connections].reduce((n, m) => n + m.parts.length, 0);
  check(count === 72 && new Set(modules.map((m) => m.def.label)).size === 13, 'Incomplete deployment plan.');
  return { app, base, connections, modules, icon, docs, count };
}

// Initial private provisioning only. No makePublic, overwrite, delete or implicit retries.
export async function deploy(
  client: Make,
  mode: 'create' | 'verify',
  log: (s: string) => void = console.log,
  clientId = process.env.NSTDATA_MAKE_CLIENT_ID,
  account = process.env.MAKE_ACCOUNT_EMAIL,
) {
  check(mode === 'verify' || mode === 'create', 'Invalid deployment mode.');
  check(
    clientId && clientId !== previewId,
    'Set NSTDATA_MAKE_CLIENT_ID to your registered public client ID.',
  );
  const plan = loadPlan(clientId);
  check(
    account && /^[^@\s]+@[^@\s]+$/.test(account),
    'Set MAKE_ACCOUNT_EMAIL to the expected Make account before connecting.',
  );
  const write = mode === 'create';
  const user = await client.users.me();
  check(user.email?.toLowerCase() === account.toLowerCase(), 'Wrong Make account. No changes made.');
  const { apps, connections, modules } = client.sdk;
  const name = plan.app.name;
  const existing = (await apps.list({ cols: ['name', 'label', 'version', 'public'] })).filter(
    (a) => a.name === name || a.label === plan.app.label,
  );
  if (write)
    check(
      existing.length === 0,
      'Matching app already exists. Run verify and inspect the target. No replacement attempted.',
    );
  else
    check(
      existing.length === 1 && existing[0]?.name === name,
      'Cannot identify a unique matching private app.',
    );
  const created = write ? await apps.create(plan.app) : existing[0]!;
  const v = created.version;
  check(
    created.name === name && created.public !== true && Number.isInteger(v) && v > 0,
    write ? 'Unexpected app creation result.' : 'The target is not the expected private version.',
  );
  const assertPrivate = async () => {
    const info = await apps.get(name, v, {
      cols: ['name', 'version', 'public', 'label', 'approved', 'theme', 'language', 'description'],
    });
    check(
      info.name === name &&
        info.version === v &&
        info.label === plan.app.label &&
        info.public === false &&
        info.approved === false &&
        info.theme?.toLowerCase() === plan.app.theme?.toLowerCase() &&
        info.language === plan.app.language &&
        info.description === plan.app.description,
      'The remote app is not the expected private version.',
    );
  };
  await assertPrivate();
  log('Verified private app ' + name + ' v' + v);
  if (write) await apps.setSection(name, v, 'base', plan.base);
  compare('base', plan.base, await apps.getSection(name, v, 'base'));
  if (write) {
    await assertPrivate();
    await apps.setDocs(name, v, plan.docs);
  }
  const docs = await apps.getDocs(name, v);
  check(
    typeof docs === 'string' && docs.replace(/\r\n/g, '\n').trim() === plan.docs,
    'Readme readback mismatch.',
  );
  const known = await connections.list(name);
  check(
    known.length === (write ? 0 : plan.connections.length),
    'Unexpected connections. Inspect the private app.',
  );
  const ids = new Map<string, string>();
  for (const { type, def, parts } of plan.connections) {
    if (write) await assertPrivate();
    const c = write
      ? await connections.create(name, def)
      : known.find((x) => x.type === type && x.label === def.label);
    check(
      c &&
        /^[a-zA-Z0-9_-]+$/.test(c.name) &&
        c.type === type &&
        c.label === def.label &&
        ![...ids.values()].includes(c.name),
      'Unexpected or duplicate connection: ' + type,
    );
    const saved = await connections.get(c.name);
    check(
      saved.name === c.name && saved.type === type && saved.label === c.label,
      'Connection readback mismatch: ' + type,
    );
    for (const { key, text } of parts) {
      if (write) await connections.setSection(c.name, key, text);
      compare(type + '/' + key, text, await connections.getSection(c.name, key));
    }
    ids.set(type, c.name);
    log('Verified ' + type + ' connection.');
  }
  const all = await modules.list(name, v);
  check(
    all.length === (write ? 0 : plan.modules.length),
    'Unexpected module inventory. Inspect the private app.',
  );
  for (const { type, def, parts } of plan.modules) {
    const binding = ids.get(type);
    check(binding, 'Missing connection binding.');
    const id = def.name;
    if (write) {
      await assertPrivate();
      const mod = await modules.create(name, v, { ...def, moduleInitMode: 'blank' });
      check(mod.name === id && mod.typeId === def.typeId, 'Unexpected module: ' + id);
      await modules.update(name, v, id, { connection: binding });
    }
    const saved = await modules.get(name, v, id);
    check(
      saved.connection === binding &&
        !saved.altConnection &&
        saved.name === id &&
        saved.typeId === def.typeId &&
        saved.label === def.label &&
        saved.description === def.description,
      'Module metadata mismatch: ' + id,
    );
    for (const { key, text } of parts) {
      if (write) await modules.setSection(name, v, id, key, text);
      compare(id + '/' + key, text, await modules.getSection(name, v, id, key));
    }
    log('Verified ' + id);
  }
  if (write) {
    await assertPrivate();
    await apps.setIcon(name, v, plan.icon);
  }
  const finalConns = await connections.list(name);
  check(
    finalConns.length === ids.size &&
      plan.connections.every(({ type, def }) =>
        finalConns.some((c) => c.name === ids.get(type) && c.type === type && c.label === def.label),
      ),
    'Connection inventory mismatch.',
  );
  const finalMods = await modules.list(name, v);
  check(
    finalMods.length === plan.modules.length &&
      plan.modules.every(({ def }) => finalMods.some((m) => m.name === def.name)),
    'Module inventory mismatch.',
  );
  check(pngOK(Buffer.from(await apps.getIcon(name, v, 512))), 'Invalid icon response.');
  await assertPrivate();
  log(
    'Verified 72 sections, 2 connections, 13 bindings, Readme and PNG dimensions. Private only. Scenario QA is still required.',
  );
}

export function connect(zone: string, token: string) {
  check(/^us[1-9][0-9]*\.make\.com$/.test(zone), 'Set MAKE_ZONE to the exact US zone host in Make.');
  check(token && token.trim() === token, 'Set MAKE_API_KEY via a secure environment.');
  return new Make(token, zone, { retry: { maxRetries: 0, onRateLimit: false, onServerError: false } });
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const flags = process.argv.slice(2);
  try {
    loadPlan(process.env.NSTDATA_MAKE_CLIENT_ID);
    if (flags.length === 0)
      console.log(
        'Dry run only. Plan: one new private US app, 2 connections (API key and OAuth), 13 modules, 72 sections, Readme and icon. Pass --create to provision or --verify to read.',
      );
    else {
      check(flags.length === 1 && ['--verify', '--create'].includes(flags[0]), 'Use --create or --verify.');
      check(process.env.NSTDATA_MAKE_CLIENT_ID, 'Set NSTDATA_MAKE_CLIENT_ID before deployment.');
      check(
        process.env.NSTDATA_MAKE_CLIENT_ID !== process.env.MAKE_API_KEY,
        'OAuth public client ID must differ from the Make API token.',
      );
      const client = connect(process.env.MAKE_ZONE ?? '', process.env.MAKE_API_KEY ?? '');
      await deploy(client, flags[0] === '--create' ? 'create' : 'verify');
    }
  } catch (e) {
    const code =
      e && typeof e === 'object' && 'statusCode' in e && typeof e.statusCode === 'number'
        ? e.statusCode
        : 'unknown';
    console.error(
      e instanceof Guard
        ? e.message
        : 'Make request failed (HTTP ' +
            code +
            '). Check the private app and current permissions before retrying. No response body logged.',
    );
    process.exitCode = 1;
  }
}
