import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { blueprint } from '../scripts/blueprints.mjs';
import { columns, sheetRequest } from '../monitor/build.mjs';
import { listHeader } from '../monitor/sheets.mjs';

const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const name = 'amazon-monitor-gmail.blueprint.json';
const bp = read('examples/workflows/' + name);

test('only the full monitor is distributed and its inputs match the app', () => {
  assert.deepEqual(
    readdirSync('examples/workflows').filter((f) => f.endsWith('.json')),
    [name],
  );
  assert.deepEqual(bp, blueprint());
  const raw = JSON.stringify(bp);
  assert.ok(Buffer.byteLength(raw) < 2_000_000);
  assert.doesNotMatch(
    raw,
    /__IMTCONN__|__IMTWH__|app#.*?-qa-|\.make\.com\/\d+|docs\.google\.com|accessToken|refreshToken|apiKey|client_id|authorization|REPLACE_WITH_QA/i,
  );
  const ids = new Set();
  const appModules = [];
  for (const m of bp.flow) {
    assert.ok(!ids.has(m.id));
    ids.add(m.id);
    assert.deepEqual(m.parameters, {});
    if (!m.module.startsWith('app#')) continue;
    assert.ok(m.module.startsWith('app#nstdata-crawl:'));
    const id = m.module.split(':')[1];
    appModules.push(id);
    const dir = 'app/modules/' + id;
    const spec = read(dir + '/expect.json');
    assert.equal(read(dir + '/metadata.json').name, id);
    for (const key of Object.keys(m.mapper))
      assert.ok(
        spec.some((f) => f.name === key),
        key,
      );
    for (const f of spec.filter((x) => x.required && x.default === undefined))
      assert.ok(Object.hasOwn(m.mapper, f.name), f.name);
  }
  assert.deepEqual(appModules, ['makeApiCall', 'getScrapeResult']);
});

test('the Sheets request creates the exact workbook expected by the monitor', () => {
  const request = read('docs/google-sheets-request.json');
  assert.deepEqual(request, sheetRequest());
  assert.deepEqual(Object.keys(request).sort(), ['properties', 'sheets']);
  const { sheets } = request;
  assert.deepEqual(
    sheets.map((s) => [s.properties.sheetId, s.properties.title]),
    [
      [1, 'Watchlist'],
      [2, 'History'],
      [3, 'Alerts'],
    ],
  );
  const headers = sheets.map((s) => s.data[0].rowData[0].values.map((c) => c.userEnteredValue.stringValue));
  assert.deepEqual(headers[0], listHeader);
  assert.deepEqual(headers[1], columns);
  assert.equal(headers[1].length, 28);
  assert.equal(sheets[1].data[0].rowData.length, 1);
  assert.match(
    sheets[2].data[0].rowData[1].values[0].userEnteredValue.formulaValue,
    /History!J2:J="price_drop"/,
  );
  const block = (sheetId, startColumnIndex, range, values) => ({
    dataFilters: [{ gridRange: { sheetId, startColumnIndex } }],
    valueRange: { range, values },
  });
  const list = sheets[0].data[0].rowData.map((row) =>
    row.values.map((cell) => Object.values(cell.userEnteredValue)[0]),
  );
  const valueRanges = [
    block(1, 0, 'Watchlist!A1:D', list),
    block(2, 0, 'History!A1:I', [headers[1].slice(0, 9)]),
    block(2, 24, 'History!Y1:AB', [headers[1].slice(24)]),
  ];
  const run = new Function('input', bp.flow.find((m) => m.id === 2).mapper.codeEditorJavascript);
  const first = run({ batch: { valueRanges } });
  assert.equal(first.activeCount, 2);
  assert.ok(first.items.every((item) => item.prior === '{}' && item.threshold === 0.1));
});

test('history is written before Gmail and all delivery conditions are mandatory', () => {
  assert.deepEqual(
    bp.flow.map((m) => m.id),
    [8, 1, 2, 3, 13, 4, 5, 6, 7],
  );
  const [write, mail] = bp.flow.slice(-2);
  assert.equal(write.module, 'google-sheets:makeAPICall');
  assert.equal(write.mapper.body, '{{5.result.writeBody}}');
  assert.equal(mail.module, 'google-email:sendAnEmail');
  assert.deepEqual(mail.mapper.to, ['{{5.result.recipient}}']);
  assert.deepEqual(mail.filter.conditions, [
    [
      { a: '{{8.emailMode}}', o: 'text:equal', b: 'LIVE' },
      { a: '{{5.result.dispatch}}', o: 'text:equal', b: 'SEND' },
      { a: '{{5.result.decision}}', o: 'text:equal', b: 'price_drop' },
    ],
  ]);
});

test('local app binding changes only the module IDs', () => {
  for (const id of ['', 'app#foo', '../other', 'foo:bar', 'https://example.org/'])
    assert.throws(() => blueprint(id));
  const local = blueprint('my-private-app');
  assert.equal(local.flow.find((m) => m.id === 13).module, 'app#my-private-app:makeApiCall');
  assert.deepEqual(
    JSON.parse(JSON.stringify(local).replaceAll('app#my-private-app:', 'app#nstdata-crawl:')),
    bp,
  );
});
