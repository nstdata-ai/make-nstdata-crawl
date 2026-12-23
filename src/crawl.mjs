import {
  field,
  number,
  toggle,
  crawlId,
  taskId,
  idInput,
  status,
  content,
  pageFields,
  wait,
  example,
  sampleTask,
  sampleCrawl,
} from './fields.mjs';
import { moduleDef, path, iml, mapFields, pageContent, valid, failed, repeat } from './common.mjs';
const [url, ...options] = pageFields(true);
const startFields = [
  url,
  number(
    'maxPages',
    'Maximum pages',
    10,
    1,
    undefined,
    'Caps how many pages Nstdata can crawl. More pages may use more credits.',
  ),
  number(
    'maxDepth',
    'Maximum depth',
    1,
    1,
    undefined,
    'Maximum number of link levels to follow from the start URL.',
  ),
  ...options,
  field('includeUrls', 'Include URL patterns', 'array', {
    advanced: true,
    spec: { type: 'text' },
    help: 'Example: *example.org/docs/*',
  }),
  field('excludeUrls', 'Exclude URL patterns', 'array', {
    advanced: true,
    spec: { type: 'text' },
    help: 'Example: *example.org/archive/*',
  }),
  toggle(
    'ignoreQuery',
    'Ignore query parameters',
    false,
    'Treat URLs that differ only by query string as the same page.',
  ),
];
export const start = moduleDef(
  'startCrawl',
  'Start a crawl',
  'Starts a website crawl from a single URL and returns a crawl ID.',
  startFields,
  {
    method: 'POST',
    url: path,
    type: 'json',
    body: mapFields(startFields),
    response: {
      type: 'json',
      valid: valid(
        'body.data.id && ' + failed('body.data.status'),
        'Invalid crawl response {status}. Check the dashboard before submitting another crawl.',
        true,
      ),
      output: { crawlId: '{{body.data.id}}', status: "{{ifempty(body.data.status, 'processing')}}" },
    },
  },
  [crawlId, status],
  { crawlId: sampleCrawl, status: 'processing' },
);
const counts = ['total', 'completed', 'failed', 'pending'];
const details = path + '/{{parameters.crawlId}}';
export const progress = moduleDef(
  'getCrawlStatus',
  'Get crawl status',
  'Checks the progress and page counts of an existing crawl.',
  [idInput(crawlId), wait],
  {
    method: 'GET',
    url: details,
    repeat,
    response: {
      type: 'json',
      valid: valid(
        'body.data.status && ' + failed('body.data.status'),
        'Crawl unavailable or stopped {status}. Check the crawl ID and workspace in the dashboard.',
      ),
      temp: { state: '{{body.data.status}}' },
      output: {
        crawlId: '{{parameters.crawlId}}',
        status: '{{body.data.status}}',
        ...Object.fromEntries(counts.map((key) => [key, iml('body.data.' + key)])),
      },
    },
  },
  [crawlId, status, ...counts.map((key) => field(key, key[0].toUpperCase() + key.slice(1), 'number'))],
  { crawlId: sampleCrawl, status: 'completed', total: 10, completed: 8, failed: 2, pending: 0 },
);

// Keep the API batch size separate from Make's total bundle limit. Never consume
// more rows than the remaining budget, even if a previous API batch was short.
export const pages = moduleDef(
  'listCrawledPages',
  'List crawled pages',
  'Lists individual page results from a completed website crawl.',
  [
    idInput(crawlId),
    field('afterCursor', 'After cursor', 'text', {
      advanced: true,
      help: 'Resume after the last fully processed batch. Leave blank to start at the beginning.',
    }),
    number(
      'limit',
      'Limit',
      10,
      1,
      500,
      'Maximum page records returned in this run. This does not change the crawl budget.',
    ),
  ],
  {
    method: 'GET',
    url: details + '/pages',
    qs: {
      limit: '{{min(20, parameters.limit)}}',
      after_cursor: '{{ifempty(parameters.afterCursor, undefined)}}',
    },
    response: {
      type: 'json',
      temp: {
        // Remember every cursor used to request a page, including the resume cursor.
        seen: '{{add(ifempty(temp.seen, emptyarray), ifempty(temp.next, ifempty(parameters.afterCursor, emptystring)))}}',
        next: '{{body.data.nextCursor}}',
        size: '{{length(ifempty(body.data.data, emptyarray))}}',
        count: '{{ifempty(temp.count, 0) + length(ifempty(body.data.data, emptyarray))}}',
      },
      valid: valid(
        'temp.count <= parameters.limit && temp.size <= 20' +
          ' && (!body.data.nextCursor || (temp.size > 0 && !contains(temp.seen, body.data.nextCursor)))' +
          ' && (temp.count > 0 || body.data.total === 0 || ifempty(parameters.afterCursor, emptystring) !== emptystring)',
        'Invalid or stalled page batch {status}. Keep the existing crawl ID and resume from your last fully processed batch.',
      ),
      iterate: '{{ifempty(body.data.data, emptyarray)}}',
      limit: '{{parameters.limit}}',
      output: {
        crawlId: '{{parameters.crawlId}}',
        taskId: '{{item.taskId}}',
        url: '{{item.url}}',
        status: '{{item.status}}',
        success: '{{item.success}}',
        errorCode: '{{item.errorCode}}',
        errorMessage: '{{item.errorMessage}}',
        nextCursor: '{{body.data.nextCursor}}',
        ...pageContent('item.data'),
      },
    },
    pagination: {
      condition: '{{body.data.nextCursor && temp.count < parameters.limit}}',
      qs: { after_cursor: '{{body.data.nextCursor}}', limit: '{{min(20, parameters.limit - temp.count)}}' },
    },
  },
  [
    crawlId,
    taskId,
    field('url', 'Page URL'),
    status,
    field('success', 'Success', 'boolean'),
    field('errorCode', 'Error code'),
    field('errorMessage', 'Error message'),
    field('nextCursor', 'Next batch cursor'),
    ...content,
  ],
  { crawlId: sampleCrawl, taskId: sampleTask, status: 'completed', success: true, ...example },
  9,
);
