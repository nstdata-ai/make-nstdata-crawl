import { test } from 'node:test';
import assert from 'node:assert/strict';
import { section, simulate, envelope } from './fixture.mjs';
const url = 'https://example.org/',
  taskId = 'task-A',
  crawlId = 'site-A';
const done = (data) => envelope({ id: taskId, status: 'completed', success: true, data });
const text = (body) => ({ body, statusCode: 200 });
test('connection verifies account without creating a task, rejects a business error', () => {
  const { trace } = simulate('connection', { apiKey: 'test-only' }, [
    envelope({ email: 'test@example.org' }),
  ]);
  assert.equal(trace.length, 1);
  assert.equal(trace[0].method, 'GET');
  assert.equal(trace[0].url, 'https://api.nstdata.io/api/v1/api/user/info');
  assert.equal(trace[0].headers['x-api-key'], 'test-only');
  assert.throws(() => simulate('connection', { apiKey: 'bad' }, [text({ code: 401, err: true })]), /verify/);
  for (const def of [section('base'), section('connections/nstdata/api')]) {
    assert.equal(def.followRedirects, false);
    assert.equal(def.followAllRedirects, false);
    assert.ok(def.log.sanitize.includes('request.headers.x-api-key'));
  }
});
test('single page sends real wire field names, preserves false, zero and inline text', () => {
  const { result, trace } = simulate(
    'scrapePage',
    { url, onlyMainContent: false, jsRender: { waitFor: 0 } },
    [
      done({
        metadata: { title: 'Page' },
        markdown: '',
        markdownRef: 'not-needed',
        truncated: false,
        links: [url],
      }),
    ],
  );
  assert.equal(trace.length, 1);
  assert.deepEqual(trace[0].body, {
    url,
    formats: ['markdown'],
    onlyMainContent: false,
    jsRender: { waitFor: 0 },
  });
  assert.deepEqual(trace[0].qs, {});
  assert.equal(trace[0].method, 'POST');
  assert.equal(result.title, 'Page');
  assert.equal(result.markdown, '');
  assert.equal(result.truncated, false);
});
test('async accepts only once, returns ID and skips storage calls', () => {
  const { trace, result } = simulate('scrapePage', { url, mode: 'async' }, [
    envelope({ id: taskId, status: 'processing' }),
  ]);
  assert.equal(trace.length, 1);
  assert.deepEqual(trace[0].qs, { async: true });
  assert.equal(result.taskId, taskId);
  assert.equal(result.status, 'processing');
  assert.throws(
    () => simulate('scrapePage', { url, mode: 'async' }, [envelope({ status: 'processing' })]),
    /invalid/,
  );
});
test('follow an existing job and resolve both references in order', () => {
  const { trace, result } = simulate('getScrapeResult', { taskId, wait: true }, [
    envelope({ status: 'processing', success: false }),
    done({ markdownRef: 'a+b/', htmlRef: 'c==', truncated: true }),
    text('some text'),
    text('<p>some text</p>'),
  ]);
  assert.deepEqual(
    trace.map((r) => r.method),
    ['GET', 'GET', 'GET', 'GET'],
  );
  assert.equal(trace[0].url, trace[1].url);
  assert.equal(trace[2].qs.st, 'a+b/');
  assert.equal(result.markdown, 'some text');
  assert.equal(result.html, '<p>some text</p>');
  assert.equal(result.truncated, true);
});
test('skip optional HTML request without losing Markdown, allow manual read', () => {
  const data = { markdownRef: 'sample', html: 'inline' };
  const res = simulate('scrapePage', { url }, [done(data), text('body')]);
  assert.equal(res.result.markdown, 'body');
  assert.equal(res.result.html, 'inline');
  const noRead = simulate('getScrapeResult', { taskId, resolveRefs: false }, [done(data)]);
  assert.equal(noRead.result.markdownRef, 'sample');
  assert.equal(noRead.trace.length, 1);
  const manual = simulate('readContent', { reference: 'ref', format: 'html' }, [text('<p>body</p>')]);
  assert.deepEqual(manual.result, { html: '<p>body</p>' });
});
test('end of wait preserves original ID and pending status', () => {
  const { result, trace } = simulate(
    'getScrapeResult',
    { taskId, wait: true },
    Array(6).fill(envelope({ status: 'processing' })),
  );
  assert.equal(trace.length, 6);
  assert.equal(result.taskId, taskId);
  assert.equal(result.status, 'processing');
});
test('HTTP and provider failures never trigger another paid submission', () => {
  for (const response of [
    { statusCode: 429 },
    text({ err: true, code: 403 }),
    envelope({ status: 'failed' }),
    envelope({ status: 'expired' }),
    envelope({ status: 'completed', success: false, data: {} }),
  ]) {
    const trace = [];
    assert.throws(() => simulate('scrapePage', { url }, [response], trace));
    assert.equal(trace.length, 1);
  }
  assert.throws(() => simulate('getScrapeResult', { taskId: '../foo' }, []), /Invalid/);
  assert.throws(() => simulate('scrapePage', { url: 'file:///tmp/x' }, []), /Invalid/);
});
test('website defaults bound crawl, no form-only flags sent', () => {
  const { trace, result } = simulate('startCrawl', { url }, [
    envelope({ id: crawlId, status: 'processing' }),
  ]);
  assert.deepEqual(trace[0].body, {
    url,
    maxPages: 10,
    maxDepth: 1,
    onlyMainContent: false,
    ignoreQuery: false,
    formats: ['markdown'],
  });
  assert.equal(result.crawlId, crawlId);
  assert.equal(trace[0].url, 'https://api.nstdata.io/api/v1/crawl');
  assert.throws(() => simulate('startCrawl', { url, maxPages: 0 }, []), /range/);
});
test('crawl status checks never post and report partial failures', () => {
  const { trace, result } = simulate('getCrawlStatus', { crawlId, wait: true }, [
    envelope({ status: 'scraping' }),
    envelope({ status: 'completed', completed: 8, failed: 2, pending: 0, total: 10 }),
  ]);
  assert.deepEqual(
    trace.map((t) => t.method),
    ['GET', 'GET'],
  );
  assert.equal(result.failed, 2);
  assert.equal(result.pending, 0);
  assert.throws(() => simulate('getCrawlStatus', { crawlId }, [envelope({ status: 'failed' })]), /stopped/);
});
const row = (i) => ({
  url: url + i,
  taskId: 't' + i,
  status: 'completed',
  success: true,
  data: { markdownRef: 'r' + i },
});
const batch = (data, nextCursor) => envelope({ data, nextCursor, total: 3 });
test('3 pages in two unequal batches, preserve failed records and opaque cursors', () => {
  const { trace, result } = simulate('listCrawledPages', { crawlId, limit: 3 }, [
    batch([row(1), row(2)], 'a+/='),
    batch([{ taskId: 't3', success: false, status: 'failed', errorCode: 'ERR', data: null }]),
  ]);
  assert.deepEqual(trace[1].qs, { limit: 1, after_cursor: 'a+/=' });
  assert.deepEqual(
    result.map((r) => r.taskId),
    ['t1', 't2', 't3'],
  );
  assert.equal(result[2].success, false);
  assert.equal(result[2].errorCode, 'ERR');
  assert.equal(result[1].markdownRef, 'r2');
});
test('page size and output cap are independent, support resuming after full batch', () => {
  const { trace, result } = simulate('listCrawledPages', { crawlId, limit: 21, afterCursor: 'resume' }, [
    batch(
      Array.from({ length: 20 }, (_, i) => row(i)),
      'next',
    ),
    batch([row(20)], 'more'),
  ]);
  assert.deepEqual(
    trace.map((r) => r.qs),
    [
      { limit: 20, after_cursor: 'resume' },
      { limit: 1, after_cursor: 'next' },
    ],
  );
  assert.equal(result.length, 21);
  assert.equal(result.at(-1).nextCursor, 'more');
});
test('empty and non-advancing pages are handled without repeating requests', () => {
  assert.deepEqual(simulate('listCrawledPages', { crawlId }, [envelope({ data: [], total: 0 })]).result, []);
  assert.throws(
    () => simulate('listCrawledPages', { crawlId }, [batch([row(1)], 'a'), batch([row(2)], 'a')]),
    /stalled/,
  );
  assert.throws(
    () => simulate('listCrawledPages', { crawlId, afterCursor: 'a' }, [batch([row(1)], 'a')]),
    /stalled/,
  );
});
test('universal call path and authentication stay bound to Nstdata', () => {
  const { trace, result } = simulate(
    'makeApiCall',
    { url: '/api/v1/crawl/abc', qs: [{ key: 'limit', value: '2' }] },
    [envelope({ status: 'completed' })],
  );
  assert.equal(trace[0].url, 'https://api.nstdata.io/api/v1/crawl/abc');
  assert.equal(trace[0].headers['x-api-key'], 'test-only');
  assert.equal(trace[0].qs.limit, '2');
  assert.equal(result.statusCode, 200);
  for (const path of ['//example.org', 'https://example.org', '/api/v1/../account', '/api/v1/x?key=value'])
    assert.throws(() => simulate('makeApiCall', { url: path }, []), /Invalid/);
  assert.throws(
    () =>
      simulate('makeApiCall', { url: '/api/v1/crawl', headers: [{ key: 'X-API-Key', value: 'test' }] }, []),
    /Invalid/,
  );
});
test('missing rows in a known nonempty first batch are not treated as completion', () => {
  assert.throws(() => simulate('listCrawledPages', { crawlId }, [batch([])]), /stalled/);
  assert.throws(() => simulate('listCrawledPages', { crawlId }, [batch([], 'next')]), /stalled/);
});
test('reference read failure never replays the scrape', () => {
  const trace = [];
  assert.throws(
    () => simulate('scrapePage', { url }, [done({ markdownRef: 'x' }), { statusCode: 404 }], trace),
    /404/,
  );
  assert.deepEqual(
    trace.map((r) => r.method),
    ['POST', 'GET'],
  );
});
test('crawl honors explicit filters, format selection and URL scope', () => {
  const params = {
    url,
    includeUrls: ['*example.org/docs/*'],
    excludeUrls: ['*example.org/private/*'],
    ignoreQuery: true,
    formats: ['html', 'markdown'],
    maxPages: 5,
    maxDepth: 2,
    onlyMainContent: false,
  };
  const { trace } = simulate('startCrawl', params, [envelope({ id: crawlId })]);
  assert.deepEqual(trace[0].body, params);
});
test('HTML-only storage response keeps previous inline Markdown', () => {
  const result = simulate('scrapePage', { url }, [
    done({ markdown: 'inline', htmlRef: 'x' }),
    text('<p>body</p>'),
  ]).result;
  assert.equal(result.markdown, 'inline');
  assert.equal(result.html, '<p>body</p>');
});
