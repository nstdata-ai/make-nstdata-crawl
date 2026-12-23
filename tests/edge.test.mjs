import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simulate, envelope, section } from './fixture.mjs';

test('text storage GETs also emit a collection at intermediate steps', () => {
  for (const name of ['scrapePage', 'getScrapeResult', 'readContent']) {
    for (const req of [section('modules/' + name + '/api')].flat()) {
      if (req.response.type !== 'text') continue;
      assert.ok(req.response.output && typeof req.response.output === 'object');
    }
  }
});

test('sync and lookup preserve matching reference content when both text bodies are external', () => {
  const md = '# Example Domain';
  const html = '<h1>Example Domain</h1>';
  const data = { markdownRef: 'mdRef', htmlRef: 'htmlRef', metadata: { title: 'Example Domain' } };
  const raw = (body) => ({ statusCode: 200, body });
  for (const [name, input] of [
    ['scrapePage', { url }],
    ['getScrapeResult', { taskId }],
  ]) {
    const { result, trace } = simulate(name, input, [
      {
        ...envelope({ id: taskId, status: 'completed', success: true, data }),
        statusCode: name === 'scrapePage' ? 201 : 200,
      },
      raw(md),
      raw(html),
    ]);
    assert.deepEqual(
      trace.slice(1).map((x) => x.qs.st),
      ['mdRef', 'htmlRef'],
    );
    assert.equal(result.title, data.metadata.title);
    assert.equal(result.markdown, md);
    assert.equal(result.html, html);
    assert.equal(result.taskId, taskId);
  }
});

test('POST accepts HTTP 201 with code 200 for sync, async and website tasks', () => {
  const created = (data) => ({ ...envelope(data), statusCode: 201 });
  const sync = simulate('scrapePage', { url }, [
    created({ status: 'completed', success: true, data: { markdown: 'ok' } }),
  ]);
  assert.equal(sync.result.markdown, 'ok');
  const asyncPage = simulate('scrapePage', { url, mode: 'async' }, [
    created({ id: taskId, status: 'processing' }),
  ]);
  assert.equal(asyncPage.result.taskId, taskId);
  const crawl = simulate('startCrawl', { url }, [created({ id: crawlId, status: 'processing' })]);
  assert.equal(crawl.result.crawlId, crawlId);
});

test('HTTP 201 does not mask business failures or missing receipt IDs', () => {
  const reply = { ...envelope({ id: taskId, status: 'processing' }), statusCode: 201 };
  for (const bad of [
    { ...reply, body: { ...reply.body, err: true } },
    { ...reply, body: { ...reply.body, code: 401 } },
    { ...reply, body: { ...reply.body, data: { status: 'processing' } } },
    { ...reply, statusCode: 302 },
  ]) {
    assert.throws(() => simulate('scrapePage', { url, mode: 'async' }, [bad]), /invalid/);
    assert.throws(() => simulate('startCrawl', { url }, [bad]), /dashboard/);
  }
});

const url = 'https://example.org/';
const taskId = 'task-1';
const crawlId = 'site-1';
const batch = (id, cursor) =>
  envelope({ data: [{ taskId: id, status: 'completed' }], nextCursor: cursor, total: 10 });

test('successful connection envelope still requires a nonempty email', () => {
  for (const data of [{}, null, { email: null }, { email: '' }]) {
    assert.throws(() => simulate('connection', { apiKey: 'dummy' }, [envelope(data)]), /verify/);
  }
});

test('a completed sync scrape or result lookup must include a payload', () => {
  for (const data of [undefined, null]) {
    const reply = envelope({ id: taskId, status: 'completed', success: true, data });
    for (const [name, params] of [
      ['scrapePage', { url }],
      ['getScrapeResult', { taskId }],
    ]) {
      const trace = [];
      assert.throws(() => simulate(name, params, [reply], trace), /invalid/);
      assert.equal(trace.length, 1);
    }
  }
});

test('cached async submission returns its ID even without an inline result', () => {
  const { result, trace } = simulate('scrapePage', { url, mode: 'async' }, [
    envelope({ id: taskId, status: 'completed', cached: true }),
  ]);
  assert.equal(result.taskId, taskId);
  assert.equal(result.status, 'completed');
  assert.equal(trace.length, 1);
});

test('an empty cursor does not count as resuming a previous page', () => {
  for (const data of [{ data: [], total: 2 }, { total: 10 }, { data: null }]) {
    assert.throws(
      () => simulate('listCrawledPages', { crawlId, afterCursor: '' }, [envelope(data)]),
      /stalled/,
    );
  }
});

test('a cursor returning to any earlier batch triggers an error before the next GET', () => {
  const trace = [];
  assert.throws(
    () =>
      simulate(
        'listCrawledPages',
        { crawlId },
        [batch('one', 'a'), batch('two', 'b'), batch('three', 'a')],
        trace,
      ),
    /stalled/,
  );
  assert.equal(trace.length, 3);
  assert.throws(
    () =>
      simulate('listCrawledPages', { crawlId, afterCursor: 'a' }, [batch('two', 'b'), batch('three', 'a')]),
    /stalled/,
  );
});

test('reject oversized pages instead of losing records on cursor resume', () => {
  const reply = envelope({ data: [{ taskId: '1' }, { taskId: '2' }], nextCursor: 'more' });
  assert.throws(() => simulate('listCrawledPages', { crawlId, limit: 1 }, [reply]), /stalled/);
  assert.throws(
    () => simulate('listCrawledPages', { crawlId, limit: 2 }, [batch('one', 'a'), reply]),
    /stalled/,
  );
});

test('500 result limit: 25 batches, 500 unique pages and a usable continuation cursor', () => {
  const batches = Array.from({ length: 25 }, (_, i) =>
    envelope({
      total: 501,
      data: Array.from({ length: 20 }, (_, j) => ({
        taskId: 'p' + (20 * i + j),
        url: url + (20 * i + j),
        success: true,
        status: 'completed',
      })),
      nextCursor: 'cursor-' + (i + 1),
    }),
  );
  const { result, trace } = simulate('listCrawledPages', { crawlId, limit: 500 }, batches);
  assert.equal(trace.length, 25);
  assert.ok(trace.every((r) => r.method === 'GET' && r.qs.limit === 20));
  assert.deepEqual(
    result.map((p) => p.taskId),
    Array.from({ length: 500 }, (_, i) => 'p' + i),
  );
  assert.equal(result.at(-1).nextCursor, 'cursor-25');
  const last = simulate('listCrawledPages', { crawlId, limit: 1, afterCursor: result.at(-1).nextCursor }, [
    envelope({ total: 501, data: [{ taskId: 'p500' }] }),
  ]);
  assert.deepEqual(last.trace[0].qs, { after_cursor: 'cursor-25', limit: 1 });
  assert.equal(last.result[0].taskId, 'p500');
});

test('required formats, integer limits, timeouts and nested fields reject invalid mapped input', () => {
  for (const [name, values] of [
    ['scrapePage', { url, formats: [] }],
    ['scrapePage', { url, formats: ['unsupported'] }],
    ['scrapePage', { url, jsRender: { waitFor: -1 } }],
    ['scrapePage', { url, timeout: 60001 }],
    ['startCrawl', { url, maxDepth: 0 }],
    ['startCrawl', { url, maxPages: 1.5 }],
    ['listCrawledPages', { crawlId, limit: 501 }],
    ['listCrawledPages', { crawlId, limit: 0 }],
    ['readContent', { reference: '' }],
    ['getScrapeResult', { taskId: '' }],
    ['makeApiCall', { url: '/api/v1/crawl', method: 'INVALID' }],
  ]) {
    const trace = [];
    assert.throws(() => simulate(name, values, [], trace), /Invalid|Missing|range/);
    assert.equal(trace.length, 0);
  }
});

test('a failed final storage GET leaves a single paid submission', () => {
  const trace = [];
  const done = envelope({
    id: taskId,
    status: 'completed',
    success: true,
    data: { markdownRef: 'm', htmlRef: 'h' },
  });
  assert.throws(
    () =>
      simulate('scrapePage', { url }, [done, { statusCode: 200, body: 'ok' }, { statusCode: 503 }], trace),
    /503/,
  );
  assert.deepEqual(
    trace.map((r) => r.method),
    ['POST', 'GET', 'GET'],
  );
});

test('HTTP 408, 429 and 5xx errors stop both submit modules without retries', () => {
  for (const name of ['scrapePage', 'startCrawl']) {
    for (const statusCode of [408, 429, 500, 503, 504]) {
      const trace = [];
      assert.throws(() => simulate(name, { url }, [{ statusCode }], trace), /HTTP/);
      assert.deepEqual(
        trace.map((r) => r.method),
        ['POST'],
      );
    }
  }
});

test('polling stops immediately on cancellation and retains an exhausted site ID', () => {
  for (const name of ['getCrawlStatus', 'getScrapeResult']) {
    const trace = [];
    assert.throws(
      () =>
        simulate(
          name,
          { crawlId, taskId, wait: true },
          [envelope({ status: 'processing' }), envelope({ status: 'cancelled' })],
          trace,
        ),
      /cancelled/,
    );
    assert.deepEqual(
      trace.map((r) => r.method),
      ['GET', 'GET'],
    );
  }
  const { result, trace } = simulate(
    'getCrawlStatus',
    { crawlId, wait: true },
    Array(6).fill(envelope({ status: 'scraping', pending: 4 })),
  );
  assert.equal(trace.length, 6);
  assert.equal(result.status, 'scraping');
  assert.equal(result.pending, 4);
  assert.equal(result.crawlId, crawlId);
});

test('async receipt never fetches references, even when a cached job includes them', () => {
  const { result, trace } = simulate('scrapePage', { url, mode: 'async' }, [
    envelope({ id: taskId, status: 'completed', data: { markdownRef: 'cached' } }),
  ]);
  assert.equal(trace.length, 1);
  assert.equal(result.taskId, taskId);
});
