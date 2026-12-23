import { workflow, readField } from '../src/amazon.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
test('Amazon blueprint is portable, scoped and only reads one public product', () => {
  assert.ok(
    !/__IMTCONN__|Authorization|accessToken|apiKey|webhook|https?:\/\/api\./i.test(JSON.stringify(workflow)),
  );
  assert.equal(workflow.flow.filter((m) => m.module.startsWith('app#')).length, 1);
  assert.equal(workflow.flow[1].mapper.resolveRefs, true);
  const url = workflow.flow[0].mapper.variables[0].value;
  assert.equal(readField(url, 'Market'), 'amazon.co.jp');
  assert.equal(readField(url, 'ASIN'), 'B00MNV8E0C');
});
test('Amazon extraction retains original price units and does not invent missing values', () => {
  const page =
    '# Example cells\n\n [Visit the Sample Store]\n [4.3 *4.3 out of 5 stars*](javascript:void(0)) [(911,336)](#reviews)\n 5K+ bought in past month\n---\n ¥2,028  ¥2,028 Tax included';
  for (const [key, expected] of Object.entries({
    Title: 'Example cells',
    Brand: 'Sample',
    Stars: '4.3',
    Ratings: '911,336',
    PriceText: '¥2,028',
    Monthly: '5K+ bought in past month',
  })) {
    assert.equal(readField(page, key), expected);
    assert.equal(readField('Robot Check', key), '');
  }
  assert.equal(readField('Robot Check', 'Block'), 'Robot Check');
  assert.equal(readField('     EUR 11.72  EUR11.72', 'PriceText'), 'EUR 11.72');
  assert.equal(readField('List price: $23.89', 'PriceText'), '');
});
