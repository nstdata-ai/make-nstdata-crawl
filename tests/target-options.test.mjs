import assert from 'node:assert/strict';
import { test } from 'node:test';
import { requests, simulate, section, envelope } from './fixture.mjs';
import { oauthModules } from '../src/oauth.mjs';

const url = 'https://shop.example.org/catalog/';
const cookies = [
  {
    name: 'region',
    value: 'demo+blue/24=',
    domain: 'shop.example.org',
    path: '/catalog/',
    secure: true,
    httpOnly: true,
  },
  { name: 'layout', value: 'compact', secure: false, httpOnly: false },
];
const modules = ['scrapePage', 'startCrawl', 'scrapePageOAuth', 'startCrawlOAuth'];
const request = (name, params) => requests(name, { url, ...params }).next().value;
const fields = (name) =>
  name.endsWith('OAuth')
    ? oauthModules.find((m) => m.metadata.name === name).expect
    : section('modules/' + name + '/expect');
const options = (req) => req.body.params?.arguments.options ?? req.body;

test('all four submit forms share optional advanced proxy and cookie fields', () => {
  const pair = (name) => fields(name).filter((f) => ['country', 'cookies'].includes(f.name));
  const [country, jar] = pair('scrapePage');
  for (const id of modules) assert.deepEqual(pair(id), [country, jar]);
  assert.equal(country.type, 'select');
  assert.equal(country.editable, true);
  assert.ok(country.options.some((c) => c.value === 'jp'));
  assert.ok(country.options.some((c) => c.value === 'gb'));
  assert.equal(new Set(country.options.map((o) => o.value)).size, country.options.length);
  assert.ok(country.options.every((o) => /^[a-z]{2}$/.test(o.value)));
  for (const f of [country, jar]) assert.ok(f.advanced && !f.required && f.default === undefined);
  assert.deepEqual(
    jar.spec.filter((f) => f.required).map((f) => f.name),
    ['name', 'value'],
  );
  assert.equal(jar.validate.maxItems, 100);
});

for (const id of modules) {
  const oauth = id.endsWith('OAuth');
  test(id + ' puts target settings in the provider payload only', () => {
    const req = request(id, {
      country: 'jp',
      cookies,
      jsRender: { waitForSelector: 'main' },
      removeSelectors: ['.ad'],
    });
    const payload = options(req);
    assert.deepEqual(payload.proxy, { country: 'jp' });
    assert.deepEqual(payload.cookies, cookies);
    assert.deepEqual(payload.jsRender, { waitForSelector: 'main' });
    assert.deepEqual(payload.removeSelectors, ['.ad']);
    assert.ok(!Object.hasOwn(payload, 'country'));
    assert.equal(req.method, 'POST');
    assert.equal(new URL(req.url).origin, oauth ? 'https://mcp.nstdata.io' : 'https://api.nstdata.io');
    assert.ok(!JSON.stringify([req.url, req.qs, req.headers]).includes(cookies[0].value));
    assert.ok(!Object.keys(req.headers).some((h) => h.toLowerCase() === 'cookie'));
    if (oauth) {
      const args = req.body.params.arguments;
      for (const key of ['proxy', 'country', 'cookies']) assert.ok(!Object.hasOwn(args, key));
      assert.equal(
        req.body.params.name,
        id.startsWith('scrape') ? 'nstdata_crawl_scrape' : 'nstdata_crawl_start',
      );
    }
  });
  test(id + ' omits empty settings, accepts independent values and mapped country codes', () => {
    const unset = options(request(id, {}));
    for (const params of [{ cookies: [] }, { country: '' }, { country: '', cookies: [] }]) {
      assert.deepEqual(options(request(id, params)), unset);
    }
    assert.equal(Object.hasOwn(unset, 'proxy'), false);
    assert.equal(Object.hasOwn(unset, 'cookies'), false);
    const mapped = options(request(id, { country: 'nz' }));
    assert.deepEqual(mapped.proxy, { country: 'nz' });
    assert.equal(Object.hasOwn(mapped, 'cookies'), false);
    assert.deepEqual(options(request(id, { country: 'uy' })).proxy, { country: 'uy' });
    const only = options(request(id, { cookies: [{ name: 'theme', value: 'dark' }] }));
    assert.deepEqual(only.cookies, [{ name: 'theme', value: 'dark' }]);
    assert.equal(Object.hasOwn(only, 'proxy'), false);
  });
  test(id + ' rejects malformed fields in the form fixture', () => {
    for (const country of ['j', 'USA', 'j1', '/x']) assert.throws(() => request(id, { country }), /country/);
    for (const bad of [
      { name: 'x' },
      { value: 'y' },
      { name: 'invalid name', value: 'y' },
      { name: 'k', value: 'one; other=two' },
      { name: 'k', value: 'line\nbreak' },
      { ...cookies[0], domain: 'https://example.org' },
      { ...cookies[0], path: 'relative' },
      { ...cookies[0], secure: 'yes' },
    ]) {
      assert.throws(() => request(id, { cookies: [bad] }), /Missing|Invalid/);
    }
    assert.throws(() => request(id, { cookies: Array(101).fill(cookies[0]) }), /cookies/);
  });
}

test('scrape modes keep the same target options and never forward cookies to result lookups', () => {
  for (const name of ['scrapePage', 'scrapePageOAuth']) {
    const sync = request(name, { country: 'gb', cookies, mode: 'sync' });
    const asyncReq = request(name, { country: 'gb', cookies, mode: 'async' });
    assert.deepEqual(options(sync), options(asyncReq));
  }
  for (const name of [
    'getScrapeResult',
    'getScrapeResultOAuth',
    'getCrawlStatus',
    'getCrawlStatusOAuth',
    'listCrawledPages',
    'getCrawlPagesOAuth',
  ]) {
    const req = request(name, { country: 'gb', cookies, taskId: 'task1', crawlId: 'site1' });
    assert.ok(!JSON.stringify(req).includes(cookies[0].value));
  }
});
test('request/response logs and provider error handling protect the cookie input', () => {
  const sensitive = cookies[0].value;
  for (const name of modules) {
    const oauth = name.endsWith('OAuth');
    const scope = oauth ? oauthModules.find((m) => m.metadata.name === name).api : section('base');
    for (const k of ['request.body', 'response.body', 'response.headers.set-cookie'])
      assert.ok(scope.log.sanitize.includes(k));
    const failure = oauth
      ? { statusCode: 200, body: JSON.stringify({ jsonrpc: '2.0', id: 1, error: { message: sensitive } }) }
      : envelope({ status: 'failed', errorMessage: sensitive });
    assert.throws(
      () => simulate(name, { url, cookies }, [failure]),
      (e) => e.message.includes('HTTP') && !e.message.includes(sensitive),
    );
  }
});
