import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const json = (path) => JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8'));

test('documented page output tracks the module sample', () => {
  assert.deepEqual(json('examples/results/page.json'), json('app/modules/scrapePage/samples.json'));
});

test('the exported preview reproduces the tutorial at the exact drop threshold without sending', () => {
  const { flow } = json('examples/workflows/amazon-monitor-preview.blueprint.json');
  const module = flow.find((m) => m.id === 5);
  const execute = new Function('input', module.mapper.codeEditorJavascript);
  const asin = 'B00O869KJE';
  const url = 'https://www.amazon.co.jp/-/en/dp/' + asin;
  const price = '<span class="a-price apex-pricetopay-value"><span class="a-offscreen">¥648</span></span>';
  const box = [
    ['merchantID', 'DEMOSELLER'],
    ['ASIN', asin],
    ...Object.entries({ amount: '648', currencyCode: 'JPY', displayString: '¥648' }).map(([k, v]) => [
      'items[0.base][customerVisiblePrice][' + k + ']',
      v,
    ]),
  ];
  const html =
    '<span id="productTitle">Example product</span><input id="ASIN" value="' +
    asin +
    '">' +
    '<div id="corePrice_feature_div" data-csa-c-asin="' +
    asin +
    '">' +
    price +
    '</div>' +
    '<div id="buybox">' +
    box.map(([k, v]) => '<input id="' + k + '" value="' + v + '">').join('') +
    '</div>';
  const input = {
    asin,
    market: 'amazon.co.jp',
    url,
    canonical: url,
    html,
    country: 'JP',
    expected: 'JPY',
    httpStatus: 200,
    scrapeStatus: 'completed',
    threshold: 0.1,
    emailMode: module.mapper.input.find((p) => p.name === 'emailMode').value,
  };
  const initial = execute({ ...input, prior: {} });
  assert.equal(initial.decision, 'baseline');
  const observation = execute({
    ...input,
    prior: { 'JPY@JP@DEMOSELLER': { price: 720, time: '2024-01-01T00:00:00Z' } },
  });
  const expected = json('examples/results/price-drop.json');
  assert.deepEqual(Object.fromEntries(Object.keys(expected).map((k) => [k, observation[k]])), expected);
  assert.equal(
    flow.some((m) => m.module.startsWith('google-email:')),
    false,
  );
  assert.equal(execute({ ...input, prior: { 'JPY@JP@OTHERSELLER': { price: 720 } } }).decision, 'new_offer');
});
