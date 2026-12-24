// Fields are shared across editor sections to keep output types and mapping names stable.
export const field = (name, label, type = 'text', extra = {}) => ({ name, label, type, ...extra });
export const input = (name, label, type, extra = {}) =>
  field(name, label, type, { required: true, ...extra });
export const toggle = (name, label, value, help) =>
  input(name, label, 'boolean', { default: value, help, advanced: true });
export const number = (name, label, value, min, max, help) =>
  input(name, label, 'uinteger', { default: value, validate: { min, max }, help });
export const select = (name, label, choices, extra = {}) =>
  input(name, label, 'select', {
    options: choices.map(([value, label]) => ({ value, label })),
    default: choices[0][0],
    ...extra,
  });
export const taskId = field('taskId', 'Task ID');
export const crawlId = field('crawlId', 'Crawl ID');
export const status = field('status', 'Status');
export const idInput = (id) => ({
  ...id,
  required: true,
  validate: { pattern: '^[A-Za-z0-9_-]+$' },
  help:
    id.name === 'taskId'
      ? 'Map the task ID returned by Scrape a page.'
      : 'Map the crawl ID returned by Start a crawl.',
});
export const content = [
  field('title', 'Title'),
  field('markdown', 'Markdown'),
  field('html', 'HTML'),
  field('links', 'Links', 'array', { spec: { type: 'text' } }),
  field('metadata', 'Metadata', 'collection', {
    spec: [
      field('title', 'Title'),
      field('description', 'Description'),
      field('language', 'Language'),
      field('canonical', 'Canonical URL'),
      field('statusCode', 'HTTP status code', 'number'),
      field('ogImage', 'Open Graph image'),
    ],
  }),
  field('markdownRef', 'Markdown reference'),
  field('htmlRef', 'HTML reference'),
  field('truncated', 'Truncated', 'boolean'),
];
// Common shortcuts. A mapped two-letter country is not limited to the menu.
const countries = [
  ['ar', 'Argentina'],
  ['au', 'Australia'],
  ['at', 'Austria'],
  ['be', 'Belgium'],
  ['br', 'Brazil'],
  ['ca', 'Canada'],
  ['cl', 'Chile'],
  ['co', 'Colombia'],
  ['dk', 'Denmark'],
  ['eg', 'Egypt'],
  ['fi', 'Finland'],
  ['fr', 'France'],
  ['de', 'Germany'],
  ['hk', 'Hong Kong'],
  ['in', 'India'],
  ['id', 'Indonesia'],
  ['ie', 'Ireland'],
  ['il', 'Israel'],
  ['it', 'Italy'],
  ['jp', 'Japan'],
  ['my', 'Malaysia'],
  ['mx', 'Mexico'],
  ['nl', 'Netherlands'],
  ['nz', 'New Zealand'],
  ['no', 'Norway'],
  ['ph', 'Philippines'],
  ['pl', 'Poland'],
  ['pt', 'Portugal'],
  ['sa', 'Saudi Arabia'],
  ['sg', 'Singapore'],
  ['za', 'South Africa'],
  ['kr', 'South Korea'],
  ['es', 'Spain'],
  ['se', 'Sweden'],
  ['ch', 'Switzerland'],
  ['tw', 'Taiwan'],
  ['th', 'Thailand'],
  ['tr', 'Türkiye'],
  ['ae', 'United Arab Emirates'],
  ['gb', 'United Kingdom'],
  ['us', 'United States'],
  ['vn', 'Vietnam'],
];
const requestSettings = () => [
  field('country', 'Proxy country', 'select', {
    advanced: true,
    editable: true,
    options: countries.map(([value, label]) => ({ value, label: label + ' (' + value.toUpperCase() + ')' })),
    validate: { pattern: '^[A-Za-z]{2}$' },
    help: 'Choose a preferred exit country or map a two-letter code such as jp or gb. Leave blank for automatic routing. Availability depends on the service.',
  }),
  field('cookies', 'Custom cookies', 'array', {
    advanced: true,
    validate: { maxItems: 100 },
    help: 'Add up to 100 cookies for authorized targets. Map sensitive values at runtime. Saved inputs, run history and exports may reveal them. Restrict each cookie to the intended domain and path.',
    spec: [
      input('name', 'Name', 'text', {
        validate: { pattern: "^[!#$%&'*+.^_|~0-9A-Za-z\\x60-]+$", max: 8192 },
      }),
      input('value', 'Value', 'text', {
        validate: { pattern: '^[^\\r\\n\\x00;]+$', max: 8192 },
        help: 'Use the cookie value only. This field is plain text.',
      }),
      field('domain', 'Domain', 'text', {
        validate: { pattern: '^\\.?[A-Za-z0-9-]+(?:\\.[A-Za-z0-9-]+)*$', max: 253 },
        help: 'For example, shop.example.org. Omit the scheme and port.',
      }),
      field('path', 'Path', 'text', {
        validate: { pattern: '^/[^\\r\\n\\x00;]*$', max: 8192 },
        help: 'For example, / or /products/.',
      }),
      field('secure', 'Secure', 'boolean', { help: 'Send this cookie over HTTPS only.' }),
      field('httpOnly', 'HTTP only', 'boolean', { help: 'Restrict access from page scripts.' }),
    ],
  }),
];

export const pageFields = (site) => [
  input('url', site ? 'Start URL' : 'Page URL', 'url', {
    help: site
      ? 'Start from one public URL. Linked pages can also use Crawl credits.'
      : 'Map a public HTTP or HTTPS URL. Each submission can use Crawl credits.',
    validate: { pattern: '^https?://[^/\\s@]+(?:[/?#][^\\s]*)?$' },
  }),
  select(
    'formats',
    'Output formats',
    [
      ['markdown', 'Markdown'],
      ['html', 'HTML'],
      ['links', 'Links'],
    ],
    { multiple: true, default: ['markdown'] },
  ),
  toggle(
    'onlyMainContent',
    'Only main content',
    !site,
    site
      ? 'Leave off to keep navigation links for discovery.'
      : 'Exclude navigation and other secondary content.',
  ),
  ...requestSettings(),
  field('jsRender', 'JavaScript rendering', 'collection', {
    advanced: true,
    help: 'Leave empty for normal requests. Configure a wait for a dynamic page.',
    spec: [
      field('waitFor', 'Wait (milliseconds)', 'uinteger', { validate: { min: 0 } }),
      field('waitForSelector', 'Wait for CSS selector'),
    ],
  }),
  field('targetSelector', 'Content CSS selector', 'text', {
    advanced: true,
    help: 'For example, article or main.',
  }),
  field('removeSelectors', 'Remove CSS selectors', 'array', { advanced: true, spec: { type: 'text' } }),
  field('timeout', 'Page timeout (milliseconds)', 'uinteger', {
    advanced: true,
    validate: { min: 1, max: 60000 },
    help: 'Crawl page timeout in milliseconds. For slow pages, use an asynchronous scrape.',
  }),
];
export const wait = toggle(
  'wait',
  'Wait briefly for completion',
  false,
  'Repeat the status check up to five times at three-second intervals. If still running, check the same ID later.',
);
export const resolveRefs = toggle(
  'resolveRefs',
  'Read referenced content',
  true,
  'Fetch missing Markdown and HTML from storage on completion. Disable to pass references to a later module.',
);
export const example = {
  url: 'https://example.org/',
  title: 'Example Domain',
  markdown: '# Example Domain',
  metadata: { statusCode: 200, title: 'Example Domain', language: 'en' },
  truncated: false,
};
export const sampleTask = 'EXAMPLE_TASK_ID';
export const sampleCrawl = 'EXAMPLE_CRAWL_ID';
