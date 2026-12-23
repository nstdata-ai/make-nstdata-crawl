// Local generator for an importable Make blueprint. No connection IDs in the portable file.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
const sample = 'https://www.amazon.co.jp/-/en/dp/B00MNV8E0C';
const md = 'substring(ifempty(2.markdown; emptystring); 0; 50000)';
const raw = String.raw;
export const patterns = {
  ASIN: raw`\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:[\/?#]|$)`,
  Market: raw`https:\/\/(?:www\.)?(amazon\.[a-z.]+)\/`,
  Title: raw`(?:^|\n)[ \t]*# +([^\r\n]+)`,
  Brand: raw`(?:\[Visit the ([^\]\r\n]{1,160}) Store\])`,
  Stars: raw`([0-5](?:[.,]\d)?) out of 5 stars`,
  Ratings: raw`out of 5 stars[^\n]{0,130}?\[\(?([0-9][0-9,\.]*)\)?(?: ratings)?\]`,
  PriceText: raw`(?:^|\n)[ \t]*(?:-\d+%[ \t]+)?((?:US\$|\$|¥|￥|£|€|USD|EUR|JPY|GBP|CAD|AUD|INR|₹)[ \t]*\d[\d.,]*)(?=[ \t\r\n]|$)`,
  Monthly: raw`(?:^|\n)[ \t]*([0-9.,]+[KM]?\+? bought in past month)`,
  Block: raw`(robot check|enter the characters you see below|sorry, we just need to make sure|click the button below to continue shopping|validateCaptcha)`,
};
const wrap = (pattern) => raw`^(?:[\s\S]*?` + pattern + raw`[\s\S]*|[\s\S]*)$`;
export const readField = (text, field) => text.replace(new RegExp(wrap(patterns[field]), 'i'), '$1').trim();
const match = (expr, key) => '{{trim(replace(' + expr + '; "/' + wrap(patterns[key]) + '/i"; "$1"))}}';
const vars = (id, name, items) => ({
  id,
  module: 'util:SetVariables',
  version: 1,
  parameters: {},
  mapper: { variables: Object.entries(items).map(([name, value]) => ({ name, value })), scope: 'roundtrip' },
  metadata: {
    designer: { x: (id - 1) * 300, y: 0, name },
    interface: Object.keys(items).map((name) => ({ name, label: name, type: 'any' })),
  },
});
const url = 'ifempty(2.metadata.canonical; emptystring)';
const target = '1.productUrl';
const product = raw`(?:^|\n)[ \t]*# +([^\n][\s\S]{0,7000})`;
const block = 'replace(' + md + '; "/' + wrap(product) + '/i"; "$1")';
const review =
  '{{if(length(3.Block) > 0; "blocked"; if(length(3.ASIN) = 0; "check_url"; if(length(3.Title) = 0; "no_product"; if(length(3.ActualASIN) = 0; "unverified"; if(3.ASIN != 3.ActualASIN; "asin_changed"; if(3.Market != 3.ActualMarket; "market_changed"; if(length(3.PriceText) = 0; "no_price"; "ok")))))))}}';
const out = (k) => '{{if(length(3.Block) > 0; emptystring; 3.' + k + ')}}';
const safePrice =
  '{{if(3.ASIN = 3.ActualASIN; if(3.Market = 3.ActualMarket; if(length(3.Block) = 0; 3.PriceText; emptystring); emptystring); emptystring)}}';
export const workflow = {
  name: 'Nstdata Crawl · Amazon product snapshot',
  flow: [
    vars(1, 'Amazon product URL', { productUrl: sample }),
    {
      id: 2,
      module: 'app#nstdata-crawl:scrapePage',
      version: 1,
      parameters: {},
      mapper: {
        url: '{{1.productUrl}}',
        mode: 'sync',
        formats: ['markdown'],
        onlyMainContent: false,
        resolveRefs: true,
      },
      metadata: { designer: { x: 300, y: 0, name: 'Nstdata · Amazon product page' } },
    },
    vars(3, 'Read product fields', {
      ASIN: match(target, 'ASIN'),
      Market: match(target, 'Market'),
      ActualASIN: match(url, 'ASIN'),
      ActualMarket: match(url, 'Market'),
      Title: match(md, 'Title'),
      Block: match('ifempty(2.title; emptystring)', 'Block'),
      ...Object.fromEntries(
        ['Brand', 'Stars', 'Ratings', 'PriceText', 'Monthly'].map((k) => [k, match(block, k)]),
      ),
    }),
    vars(4, 'Amazon product snapshot', {
      status: review,
      requestedUrl: '{{1.productUrl}}',
      canonicalUrl: '{{2.metadata.canonical}}',
      ASIN: '{{3.ASIN}}',
      returnedASIN: '{{3.ActualASIN}}',
      market: '{{3.Market}}',
      returnedMarket: '{{3.ActualMarket}}',
      title: out('Title'),
      brand: out('Brand'),
      priceText: safePrice,
      stars: out('Stars'),
      ratingsCount: out('Ratings'),
      boughtLastMonth: out('Monthly'),
      httpStatus: '{{2.metadata.statusCode}}',
      observedAt: '{{now}}',
    }),
  ],
  metadata: {
    instant: false,
    version: 1,
    scenario: {
      roundtrips: 1,
      maxErrors: 1,
      autoCommit: true,
      autoCommitTriggerLast: true,
      sequential: false,
      slots: null,
      confidential: false,
      dataloss: false,
      dlq: false,
      freshVariables: false,
    },
    designer: { orphans: [] },
    notes: [],
  },
};
if (process.argv[2] && process.argv[1]?.endsWith('/amazon.mjs')) {
  mkdirSync(process.argv[2], { recursive: true });
  writeFileSync(
    join(process.argv[2], 'Amazon-商品快照.blueprint.json'),
    JSON.stringify(workflow, null, 2) + '\n',
  );
}
