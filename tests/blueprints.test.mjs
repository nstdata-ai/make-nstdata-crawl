import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { blueprints } from '../scripts/blueprints.mjs';

const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
test('published examples use existing modules and include required input fields', () => {
  const files = blueprints();
  assert.equal(Object.keys(files).length, 9);
  for (const [name, bp] of Object.entries(files)) {
    assert.deepEqual(read('examples/workflows/' + name + '.blueprint.json'), bp);
    const raw = JSON.stringify(bp);
    assert.ok(Buffer.byteLength(raw) < 2_000_000);
    assert.doesNotMatch(
      raw,
      /__IMTCONN__|__IMTWH__|app#.*?-qa-|\.make\.com\/\d+|docs\.google\.com|accessToken|refreshToken|apiKey|client_id|authorization|REPLACE_WITH_QA/i,
    );
    const ids = new Set();
    for (const m of bp.flow) {
      assert.ok(!ids.has(m.id));
      ids.add(m.id);
      assert.deepEqual(m.parameters, {});
      if (!m.module.startsWith('app#')) continue;
      assert.ok(m.module.startsWith('app#nstdata-crawl:'));
      const id = m.module.split(':')[1];
      const dir = (id.endsWith('OAuth') ? 'oauth' : 'app') + '/modules/' + id;
      const spec = read(dir + '/expect.json');
      assert.equal(read(dir + '/metadata.json').name, id);
      for (const key of Object.keys(m.mapper))
        assert.ok(
          spec.some((f) => f.name === key),
          name + '/' + key,
        );
      for (const f of spec.filter((x) => x.required && x.default === undefined))
        assert.ok(Object.hasOwn(m.mapper, f.name), name + '/' + f.name);
    }
    assert.equal(
      bp.flow.some((s) => s.module.startsWith('google-email:')),
      name === 'amazon-monitor-gmail',
    );
  }
});
test('local app binding changes module IDs only, leaving the portable files intact', () => {
  for (const id of ['', 'app#foo', '../other', 'foo:bar', 'https://example.org/'])
    assert.throws(() => blueprints(id));
  const local = blueprints('my-private-app');
  assert.equal(local['page-markdown'].flow[0].module, 'app#my-private-app:scrapePage');
  assert.deepEqual(
    JSON.parse(JSON.stringify(local).replaceAll('app#my-private-app:', 'app#nstdata-crawl:')),
    blueprints(),
  );
});
test('website examples request pages only after the crawl is completed', () => {
  for (const name of ['website-pages', 'website-oauth']) {
    const [, status, pages] = blueprints()[name].flow;
    assert.equal(status.mapper.crawlId, '{{1.crawlId}}');
    assert.equal(pages.mapper.crawlId, status.mapper.crawlId);
    assert.equal(pages.filter.conditions[0][0].b, 'completed');
  }
});
