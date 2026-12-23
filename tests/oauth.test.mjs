import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import { oauth, oauthModules } from '../src/oauth.mjs';
import { simulate, render, envelope } from './fixture.mjs';
const url = 'https://example.org/';
test('Make PKCE expression matches RFC 7636 Appendix B and URL-safe alphabet', () => {
  const expr = oauth.api.authorize.qs.code_challenge.slice(2, -2);
  const challenge = (verifier) =>
    runInNewContext(
      expr,
      {
        temp: { verifier },
        emptystring: '',
        sha256: (s, enc) => createHash('sha256').update(s).digest(enc),
        replace: (s, pat, value) => {
          const last = pat.lastIndexOf('/');
          return s.replace(new RegExp(pat.slice(1, last), pat.slice(last + 1)), value);
        },
      },
      { timeout: 150 },
    );
  assert.equal(
    challenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'),
    'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
  );
  for (const v of ['a', 'e', 'x', 's', 'Z']) {
    assert.equal(challenge(v.repeat(64)), createHash('sha256').update(v.repeat(64)).digest('base64url'));
  }
});
const response = (obj, isError = false, sse = true) => ({
  statusCode: 200,
  body:
    (sse ? 'event: message\ndata: ' : '') +
    JSON.stringify({ jsonrpc: '2.0', id: 1, result: { isError, structuredContent: obj } }) +
    '\n\n',
});
test('OAuth client uses authorization code with PKCE, resource binding and token rotation', () => {
  const { authorize, token, refresh, info } = oauth.api;
  assert.equal(authorize.qs.redirect_uri, '{{oauth.makeRedirectUri}}');
  assert.equal(authorize.qs.code_challenge_method, 'S256');
  assert.match(authorize.qs.code_challenge, /sha256\(temp.verifier/);
  assert.equal(token.body.code_verifier, '{{temp.verifier}}');
  for (const req of [token, refresh]) {
    assert.equal(req.body.resource, 'https://mcp.nstdata.io/crawl');
    assert.equal(req.body.client_id, authorize.qs.client_id);
    assert.equal(req.url, 'https://mcp.nstdata.io/token');
    assert.equal(req.followAllRedirects, false);
    assert.ok(req.log.sanitize.includes('response.body'));
  }
  assert.equal(info.body.method, 'tools/list');
  assert.equal(refresh.body.grant_type, 'refresh_token');
  assert.match(refresh.response.data.refreshToken, /body.refresh_token, data.refreshToken/);
  assert.ok(!JSON.stringify(oauth).includes('client_secret'));
});
test('MCP requests use the fixed provider and never receive an API key', () => {
  assert.equal(oauthModules.length, 6);
  for (const { api } of oauthModules) {
    assert.equal(api.url, 'https://mcp.nstdata.io/crawl');
    assert.equal(api.followRedirects, false);
    assert.equal(api.headers.Authorization, 'Bearer {{connection.accessToken}}');
    assert.ok(api.log.sanitize.includes('request.headers.authorization'));
    assert.equal(api.body.method, 'tools/call');
    assert.ok(!JSON.stringify(api).includes('connection.apiKey'));
    assert.ok(!api.body.params.name.includes('{{'));
  }
});
test('SSE single scrape and chunk continuation preserve page text containing data:', () => {
  const a = simulate('scrapePageOAuth', { url }, [
    response({
      status: 'completed',
      success: true,
      id: 'S',
      data: { metadata: { title: 'Title' }, markdownRef: 'ref' },
    }),
  ]);
  assert.equal(a.result.title, 'Title');
  assert.equal(a.trace[0].headers['x-api-key'], undefined);
  assert.deepEqual(a.trace[0].body.params.arguments, {
    url,
    formats: ['markdown'],
    options: { onlyMainContent: true },
    mode: 'sync',
  });
  const b = simulate('readContentOAuth', { ref: a.result.markdownRef }, [
    response({ format: 'markdown', offset: 0, total: 20, text: 'data: 🙂', nextOffset: 7 }),
  ]);
  assert.equal(b.result.text, 'data: 🙂');
  assert.equal(b.result.nextOffset, 7);
});
test('Only read-only tasks repeat, including direct JSON replies', () => {
  const { result } = simulate('scrapePageOAuth', { url, mode: 'async' }, [response({ id: 'S' })]);
  const b = simulate('getScrapeResultOAuth', { taskId: result.taskId, wait: true }, [
    response({ id: 'S', status: 'pending' }),
    response({ id: 'S', status: 'completed', data: { markdown: 'done' } }, false, false),
  ]);
  assert.equal(b.trace.length, 2);
  assert.equal(b.result.markdown, 'done');
  assert.ok(b.trace.every((r) => r.body.params.name === 'nstdata_crawl_scrape_result'));
});
test('MCP site crawl passes status and pages through existing IDs and cursors', () => {
  const a = simulate('startCrawlOAuth', { url, maxPages: 2 }, [response({ id: 'C' })]);
  assert.equal(a.trace[0].body.params.arguments.maxPages, 2);
  const crawlId = a.result.crawlId;
  const b = simulate('getCrawlStatusOAuth', { crawlId, wait: true }, [
    response({ status: 'running' }),
    response({ status: 'completed', total: 2, completed: 2, failed: 0 }),
  ]);
  assert.equal(b.result.completed, 2);
  const c = simulate('getCrawlPagesOAuth', { crawlId: b.result.crawlId, limit: 1, afterCursor: 'p1' }, [
    response({ total: 2, data: [{ url }] }),
  ]);
  assert.equal(c.result.pages[0].url, url);
  assert.equal(c.trace[0].body.params.arguments.afterCursor, 'p1');
});
test('Reject MCP tool errors and invalid responses without repeating submissions', () => {
  for (const reply of [
    response({ error: { code: 'OUTPUT_LIMIT' } }, true),
    response({ status: 'failed', id: 'S' }),
    { statusCode: 200, body: '{"jsonrpc":"2.0","id":1,"error":{"message":"failed"}}' },
    { statusCode: 401, body: '' },
    { statusCode: 403, body: '' },
  ]) {
    const trace = [];
    assert.throws(() => simulate('scrapePageOAuth', { url }, [reply], trace), /Crawl MCP failed|HTTP 40/);
    assert.equal(trace.length, 1);
  }
});
test('Real processing envelope with false success polls only the same read-only task', () => {
  const processing = response({ taskId: 'S', status: 'processing', success: false }, true);
  const { result, trace } = simulate('getScrapeResultOAuth', { taskId: 'S', wait: true }, [
    processing,
    response({ id: 'S', taskId: 'S', status: 'completed', success: true, data: { htmlRef: 'ref' } }),
  ]);
  assert.equal(result.htmlRef, 'ref');
  assert.equal(trace.length, 2);
  assert.ok(
    trace.every(
      (r) => r.body.params.name === 'nstdata_crawl_scrape_result' && r.body.params.arguments.taskId === 'S',
    ),
  );
  const early = simulate('getScrapeResultOAuth', { taskId: 'S', wait: false }, [processing]);
  assert.equal(early.result.status, 'processing');
  assert.equal(early.result.taskId, 'S');
  assert.equal(early.trace.length, 1);
  const bounded = simulate('getScrapeResultOAuth', { taskId: 'S', wait: true }, Array(6).fill(processing));
  assert.equal(bounded.trace.length, 6);
  assert.equal(bounded.result.status, 'processing');
});
test('MCP processing exception excludes other IDs, explicit errors and terminal failures', () => {
  for (const patch of [
    { id: 'other' },
    { taskId: 'other' },
    { error: { code: 'UPSTREAM_ERROR' } },
    { errorCode: 'TIMEOUT' },
    { errorMessage: 'failed' },
    { status: 'failed' },
    { status: 'expired' },
    { status: 'canceled' },
    { status: 'completed', data: {}, success: true },
    { success: true },
    { status: 'unexpected' },
  ]) {
    const trace = [];
    const reply = response({ id: 'S', taskId: 'S', status: 'processing', success: false, ...patch }, true);
    assert.throws(
      () => simulate('getScrapeResultOAuth', { taskId: 'S', wait: true }, [reply], trace),
      /Crawl query failed/,
    );
    assert.equal(trace.length, 1);
  }
});

test('refresh is idle outside the window, rotates twice and retains a missing replacement', () => {
  const { refresh } = oauth.api;
  const now = new Date('2026-01-01T00:00:00Z');
  let data = { expires: new Date(now.getTime() + 61000), refreshToken: 'fake-first' };
  const due = () => render(refresh.condition, { data, now });
  assert.equal(due(), false);
  for (const [expected, replacement] of [
    ['fake-first', 'fake-second'],
    ['fake-second', 'fake-third'],
    ['fake-third', undefined],
  ]) {
    data.expires = new Date(now.getTime() + 59000);
    assert.equal(due(), true);
    assert.equal(render(refresh.body, { data, now }).refresh_token, expected);
    const context = {
      statusCode: 200,
      now,
      data,
      body: { access_token: 'fake-access', expires_in: 900, refresh_token: replacement },
    };
    assert.ok(render(refresh.response.valid.condition, context));
    data = render(refresh.response.data, context);
    assert.equal(data.refreshToken, replacement ?? expected);
    assert.equal(data.expires.toISOString(), '2026-01-01T00:15:00.000Z');
    assert.equal(due(), false);
  }
  for (const body of [{}, { access_token: 'fake', expires_in: 0 }, { error: 'invalid_grant' }]) {
    assert.ok(!render(refresh.response.valid.condition, { data, now, statusCode: 200, body }));
  }
});
test('tool error labels provide a safe recovery action and never echo arbitrary messages', () => {
  const privateText = 'sensitive-test-reference';
  for (const [code, label] of [
    ['UPSTREAM_ERROR', 'UPSTREAM_ERROR'],
    [privateText, 'unknown'],
  ]) {
    const reply = response({ error: { code, message: privateText } }, true);
    assert.throws(
      () => simulate('getScrapeResultOAuth', { taskId: 'S' }, [reply]),
      (e) =>
        e.message.includes('HTTP 200, MCP ' + label) &&
        e.message.includes('retention') &&
        !e.message.includes(privateText),
    );
  }
  assert.throws(
    () =>
      simulate('getCrawlPagesOAuth', { crawlId: 'test' }, [
        response({ error: { code: 'OUTPUT_LIMIT' } }, true),
      ]),
    /reduce Page limit/,
  );
});
test('REST errors separate HTTP from business status and exclude provider text and arbitrary IDs', () => {
  const bad = envelope({ id: 'sensitive-marker', status: 'sensitive-marker' });
  bad.body.msg = 'sensitive-marker';
  bad.body.err = true;
  for (const code of [403, 'sensitive-marker']) {
    bad.body.code = code;
    assert.throws(
      () => simulate('startCrawl', { url }, [bad]),
      (e) =>
        e.message.includes('HTTP 200, API ' + (code === 403 ? '403' : 'unknown')) &&
        !e.message.includes('sensitive-marker') &&
        e.message.includes('dashboard'),
    );
  }
});
