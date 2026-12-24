import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { NstDataClient } from '@nstdata-ai/crawl';
import { requests, envelope } from './fixture.mjs';

const url = 'https://example.org/?a=1&b=中文';
const markdown = '# 测试 🧭\n\nA + B';
const html = '<main>中文 &amp; HTML</main>';
const refs = { markdownRef: 'md+/= %&汉字', htmlRef: 'html:#?+/' };
const cursor = 'next/+?&= %页';
const api = '/api/v1/crawl';
const scrape = { url, formats: ['markdown', 'html'], onlyMainContent: true };
const site = {
  url,
  maxPages: 3,
  maxDepth: 1,
  formats: ['markdown'],
  ignoreQuery: false,
  onlyMainContent: false,
};

// The same HTTP service receives the actual SDK traffic and our locally rendered
// Make configuration. Only use a random loopback port and synthetic credentials.
async function service(t) {
  const calls = [];
  const server = createServer(async (req, res) => {
    const target = new URL(req.url, 'http://127.0.0.1');
    const path = target.pathname;
    const qs = Object.fromEntries(target.searchParams);
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const raw = Buffer.concat(chunks).toString();
    const body = raw ? JSON.parse(raw) : undefined;
    calls.push({ method: req.method, path, qs, body });
    const json = (payload, code = 200) => {
      res.writeHead(code, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(payload));
    };
    // Nstdata returns HTTP 201 for task creation while the JSON code is still 200.
    const ok = (data) => json(envelope(data).body, req.method === 'POST' ? 201 : 200);
    if (req.headers['x-api-key'] !== 'test-only') return json({ err: true }, 401);
    if (raw && !req.headers['content-type']?.startsWith('application/json')) return json({ err: true }, 415);
    // A task can be accepted before its HTTP response is lost.
    if (req.method === 'POST' && body?.url === 'https://example.org/stall') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.write('{"code":');
      return;
    }
    if (req.method === 'POST' && path === api + '/scrape') {
      if (qs.async === 'true') return ok({ id: 'task-1', status: 'processing' });
      return ok({ status: 'completed', success: true, data: { markdown, html } });
    }
    if (req.method === 'POST' && path === api) return ok({ id: 'site-1', status: 'scraping' });
    if (req.method !== 'GET') return json({}, 405);
    if (path === '/api/v1/api/user/info') return ok({ email: 'tester@example.org' });
    if (path === api + '/scrape/task-1') {
      if (calls.filter((c) => c.path === path).length === 1) return ok({ status: 'processing' });
      return ok({ status: 'completed', success: true, data: { ...refs, metadata: { title: '标题' } } });
    }
    if (path === api + '/storage/read') {
      if (!Object.values(refs).includes(qs.st)) return json({ err: true }, 404);
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end(qs.st === refs.markdownRef ? markdown : html);
    }
    if (path === api + '/site-1') {
      if (calls.filter((c) => c.path === path).length === 1) return ok({ status: 'scraping', pending: 3 });
      return ok({ status: 'completed', total: 3, completed: 2, failed: 1, pending: 0 });
    }
    if (path === api + '/site-1/pages') {
      if (!qs.after_cursor && qs.limit === '3')
        return ok({
          total: 3,
          nextCursor: cursor,
          data: [
            { taskId: 'p1', success: true, status: 'completed', data: refs },
            { taskId: 'p2', success: false, status: 'failed', data: null, errorCode: 'TEST_ERROR' },
          ],
        });
      if (qs.after_cursor === cursor && qs.limit === '1')
        return ok({
          total: 3,
          data: [{ taskId: 'p3', success: true, status: 'completed', data: { markdown: 'last' } }],
        });
      return json({}, 400);
    }
    if (path === api + '/redirect') {
      res.writeHead(302, { location: '/should-never-run' });
      return res.end();
    }
    if (path === api + '/business-error') return json({ err: true, code: 403, msg: 'test-only' });
    return json({ err: true, msg: 'test-only' }, 404);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  const baseURL = 'http://127.0.0.1:' + server.address().port;
  async function run(name, input, timeoutMs = 5000) {
    const iterator = requests(name, input);
    let step = iterator.next();
    while (!step.done) {
      const req = step.value;
      const source = new URL(req.url);
      assert.equal(source.origin, 'https://api.nstdata.io');
      const dest = new URL(baseURL);
      dest.pathname = source.pathname;
      dest.search = source.search;
      for (const [key, value] of Object.entries(req.qs)) dest.searchParams.set(key, value);
      const headers = new Headers(req.headers);
      const json = req.requestType === 'json';
      if (json) headers.set('Content-Type', 'application/json');
      const reply = await fetch(dest, {
        method: req.method,
        headers,
        body: json ? JSON.stringify(req.body) : req.body,
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
      });
      const raw = await reply.text();
      const parse =
        req.responseType === 'json' ||
        (!req.responseType && reply.headers.get('content-type')?.includes('application/json'));
      step = iterator.next({
        statusCode: reply.status,
        headers: Object.fromEntries(reply.headers),
        body: parse && raw ? JSON.parse(raw) : raw,
      });
    }
    return step.value;
  }
  return { run, calls, baseURL };
}

test('loopback: credentials, inline sync page, async lookup, both references and manual read', async (t) => {
  const { run, calls } = await service(t);
  await assert.rejects(run('connection', { apiKey: 'bad' }), /HTTP 401/);
  await run('connection', { apiKey: 'test-only' });
  assert.ok(calls.every((c) => c.method === 'GET'));
  const inline = await run('scrapePage', scrape);
  assert.equal(inline.markdown, markdown);
  assert.equal(inline.html, html);
  const receipt = await run('scrapePage', { ...scrape, mode: 'async' });
  const result = await run('getScrapeResult', { taskId: receipt.taskId, wait: true });
  assert.equal(result.title, '标题');
  assert.equal(result.markdown, inline.markdown);
  assert.equal(result.html, inline.html);
  const manual = await run('readContent', { reference: result.htmlRef, format: 'html' });
  assert.equal(manual.html, result.html);
  assert.equal(calls.filter((c) => c.method === 'POST').length, 2);
  assert.equal(calls.length, 9);
});

test('loopback: site to status to paginated results to text, plus universal call', async (t) => {
  const { run, calls } = await service(t);
  const { crawlId } = await run('startCrawl', site);
  const progress = await run('getCrawlStatus', { crawlId, wait: true });
  assert.equal(progress.completed, 2);
  assert.equal(progress.failed, 1);
  const rows = await run('listCrawledPages', { crawlId: progress.crawlId, limit: 3 });
  assert.deepEqual(
    rows.map((r) => r.taskId),
    ['p1', 'p2', 'p3'],
  );
  assert.equal(rows[1].errorCode, 'TEST_ERROR');
  assert.equal(rows[2].markdown, 'last');
  const last = await run('listCrawledPages', { crawlId, limit: 1, afterCursor: rows[1].nextCursor });
  assert.deepEqual(last, rows.slice(-1));
  const content = await run('readContent', { reference: rows[0].markdownRef });
  assert.equal(content.markdown, markdown);
  const custom = await run('makeApiCall', { url: api + '/' + crawlId });
  assert.equal(custom.body.data.failed, 1);
  assert.equal(custom.statusCode, 200);
  assert.equal(calls.filter((c) => c.method === 'POST').length, 1);
});

test('loopback: redirect, business error and HTTP failure are never accepted or retried', async (t) => {
  const { run, calls } = await service(t);
  for (const suffix of ['/redirect', '/business-error', '/missing']) {
    await assert.rejects(
      run('makeApiCall', { url: api + suffix }),
      (e) => /rejected|HTTP 404/.test(e.message) && !e.message.includes('test-only'),
    );
  }
  assert.equal(calls.length, 3);
  assert.ok(calls.every((c) => c.path !== '/should-never-run'));
});

test('loopback: an interrupted response body does not replay either task submission', async (t) => {
  const { run, calls } = await service(t);
  for (const name of ['scrapePage', 'startCrawl']) {
    await assert.rejects(run(name, { url: 'https://example.org/stall' }, 250), (e) =>
      ['TimeoutError', 'AbortError'].includes(e.name),
    );
  }
  assert.deepEqual(
    calls.map((r) => [r.method, r.path]),
    [
      ['POST', api + '/scrape'],
      ['POST', api],
    ],
  );
});

test('loopback: compare requests from generated sections with Nstdata Node SDK 2.0.1', async (t) => {
  const { run, calls, baseURL } = await service(t);
  await run('scrapePage', scrape);
  const receipt = await run('scrapePage', { ...scrape, mode: 'async' });
  await run('getScrapeResult', { taskId: receipt.taskId, wait: true });
  const { crawlId } = await run('startCrawl', site);
  await run('getCrawlStatus', { crawlId, wait: true });
  await run('listCrawledPages', { crawlId, limit: 3 });
  const appRequests = calls.splice(0);
  const client = new NstDataClient('test-only', {
    baseURL,
    timeoutMs: 5000,
    fetch: (input, init) => {
      assert.equal(new URL(input).origin, baseURL);
      return fetch(input, { ...init, redirect: 'manual' });
    },
  });
  await client.submitScrapeTaskSync(scrape);
  const asyncJob = await client.submitScrapeTask(scrape);
  await client.getScrapeTaskResult(asyncJob.id);
  const page = await client.getScrapeTaskResult(asyncJob.id);
  assert.equal(await page.data.getMarkdown(), markdown);
  assert.equal(await page.data.getHtml(), html);
  const crawl = await client.submitCrawlTask(site);
  await client.getCrawlStatus(crawl.id);
  await client.getCrawlStatus(crawl.id);
  const first = await client.listCrawlPages(crawl.id, { limit: 3 });
  await client.listCrawlPages(crawl.id, { limit: 1, afterCursor: first.nextCursor });
  assert.equal(calls.length, 11);
  assert.deepEqual(appRequests, calls);
});

test('loopback: country and cookie wire format matches the SDK for both endpoints', async (t) => {
  const { run, calls, baseURL } = await service(t);
  const cookies = [
    {
      name: 'example',
      value: 'sample+123=',
      domain: 'example.org',
      path: '/',
      secure: true,
      httpOnly: false,
    },
    { name: 'lang', value: 'en' },
  ];
  const settings = { country: 'gb', cookies };
  await run('scrapePage', { ...scrape, ...settings });
  await run('startCrawl', { ...site, ...settings });
  const appRequests = calls.splice(0);
  const client = new NstDataClient('test-only', { baseURL, timeoutMs: 5000 });
  const target = { proxy: { country: 'gb' }, cookies };
  await client.submitScrapeTaskSync({ ...scrape, ...target });
  await client.submitCrawlTask({ ...site, ...target });
  assert.equal(calls.length, 2);
  assert.deepEqual(appRequests, calls);
});
