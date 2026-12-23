import {
  field,
  input,
  select,
  taskId,
  idInput,
  status,
  content,
  pageFields,
  wait,
  resolveRefs,
  example,
  sampleTask,
} from './fields.mjs';
import {
  moduleDef,
  iml,
  mapFields,
  pageContent,
  valid,
  failed,
  repeat,
  read,
  storage,
  path,
} from './common.mjs';

const fields = pageFields(false);
const outputs = [taskId, status, field('url', 'Page URL'), ...content];
const sample = { taskId: sampleTask, status: 'completed', ...example };
// The async submit DTO can be a cached task receipt without page content.
// A completed synchronous result or GET must return the actual page object.
function resultOK(submit) {
  const payload = '(body.data.data !== undefined && body.data.data !== null)';
  const completed = submit ? "(parameters.mode === 'async' || " + payload + ')' : payload;
  return (
    failed('body.data.status') +
    " && (body.data.status !== 'completed' || (body.data.success !== false && " +
    completed +
    '))'
  );
}
const resultError =
  'Scrape failed or returned an invalid response {status}. Check the existing task in the dashboard before resubmitting.';

// Both scrape modes preserve the original ID. Only GET may repeat. The last conditional
// request has an explicit default so a skipped HTML fetch still returns the page.
function chain(submit) {
  const first = submit
    ? {
        method: 'POST',
        url: path + '/scrape',
        type: 'json',
        body: mapFields(fields),
        qs: { async: "{{if(parameters.mode === 'async', true, undefined)}}" },
      }
    : { method: 'GET', url: path + '/scrape/{{parameters.taskId}}', repeat };
  const shape = {
    taskId: '{{temp.task.id}}',
    status: '{{temp.task.status}}',
    url: '{{temp.task.url}}',
    ...pageContent('temp.task.data'),
    markdown: '{{temp.markdown}}',
  };
  const need = (key) =>
    iml(
      (submit ? "parameters.mode !== 'async' && " : '') +
        "parameters.resolveRefs && temp.task.status === 'completed' && temp.task.data." +
        key +
        'Ref && (temp.task.data.' +
        key +
        ' === undefined || temp.task.data.' +
        key +
        ' === null)',
    );
  const acceptance = submit
    ? "(parameters.mode !== 'async' || body.data.id) && (body.data.status === 'completed' || body.data.id)"
    : 'body.data.status';
  first.response = {
    type: 'json',
    valid: valid('(' + acceptance + ') && ' + resultOK(submit), resultError, submit),
    temp: {
      state: '{{body.data.status}}',
      task: {
        id: submit ? '{{body.data.id}}' : '{{parameters.taskId}}',
        status: submit ? "{{ifempty(body.data.status, 'processing')}}" : '{{body.data.status}}',
        url: submit ? '{{parameters.url}}' : '{{body.data.data.metadata.canonical}}',
        data: '{{body.data.data}}',
      },
      markdown: '{{body.data.data.markdown}}',
    },
  };
  return [
    first,
    {
      ...read('temp.task.data.markdownRef'),
      condition: need('markdown'),
      // Make validates this intermediate Action bundle even when HTML follows.
      response: {
        ...storage,
        temp: { markdown: '{{body}}' },
        output: { ...shape, markdown: '{{body}}' },
      },
    },
    {
      ...read('temp.task.data.htmlRef'),
      condition: { condition: need('html'), default: shape },
      response: { ...storage, output: { ...shape, html: '{{body}}' } },
    },
  ];
}
export const scrape = moduleDef(
  'scrapePage',
  'Scrape a page',
  'Scrapes one webpage or returns a task ID for later retrieval.',
  [
    fields[0],
    select(
      'mode',
      'Return',
      [
        ['sync', 'Wait for the page'],
        ['async', 'Return a task ID'],
      ],
      {
        help: 'Use a task ID for slow pages. If a submission times out, check the dashboard before sending it again.',
      },
    ),
    ...fields.slice(1),
    resolveRefs,
  ],
  chain(true),
  outputs,
  sample,
);
export const getResult = moduleDef(
  'getScrapeResult',
  'Get a scrape result',
  'Retrieves the current status and content of a single-page task.',
  [idInput(taskId), wait, resolveRefs],
  chain(false),
  outputs,
  sample,
);
export const readContent = moduleDef(
  'readContent',
  'Read referenced content',
  'Retrieves Markdown or HTML stored by Nstdata.',
  [
    select('format', 'Content type', [
      ['markdown', 'Markdown'],
      ['html', 'HTML'],
    ]),
    input('reference', 'Content reference', 'text', {
      help: 'Map the corresponding Markdown reference or HTML reference from a completed page.',
    }),
  ],
  {
    ...read('parameters.reference'),
    response: {
      ...storage,
      output: {
        markdown: "{{if(parameters.format === 'markdown', body, undefined)}}",
        html: "{{if(parameters.format === 'html', body, undefined)}}",
      },
    },
  },
  [field('markdown', 'Markdown'), field('html', 'HTML')],
  { markdown: example.markdown },
);
