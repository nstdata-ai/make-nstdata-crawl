// The deployer injects the registered public client ID in memory.
import { flags, iml, moduleDef, pageContent, failed, targetOptions } from './common.mjs';
import { field, input, number, select, crawlId } from './fields.mjs';
import { scrape, getResult } from './scrape.mjs';
import { start, progress, pages } from './crawl.mjs';

const issuer = 'https://mcp.nstdata.io';
const resource = issuer + '/crawl';
const client_id = 'REPLACE_WITH_PUBLIC_CLIENT_ID';
const redirect_uri = '{{oauth.makeRedirectUri}}';
const log = {
  sanitize: [
    'request.headers.authorization',
    'request.headers.Authorization',
    'request.headers.x-api-key',
    'request.url',
    'request.qs',
    'request.body',
    'response.body',
    'response.headers.set-cookie',
  ],
};
const transport = {
  url: resource,
  method: 'POST',
  type: 'json',
  ...flags,
  log,
  headers: {
    Authorization: 'Bearer {{connection.accessToken}}',
    Accept: 'application/json, text/event-stream',
    'MCP-Protocol-Version': '2025-06-18',
  },
};
const rpc = (method, params) => ({ jsonrpc: '2.0', id: 1, method, ...(params && { params }) });
const exchange = (refresh) => ({
  url: issuer + '/token',
  method: 'POST',
  type: 'urlencoded',
  ...flags,
  log,
  ...(refresh && { condition: '{{data.expires < addMinutes(now, 1)}}' }),
  body: {
    client_id,
    resource,
    ...(refresh
      ? { grant_type: 'refresh_token', refresh_token: '{{data.refreshToken}}' }
      : {
          grant_type: 'authorization_code',
          code: '{{temp.code}}',
          code_verifier: '{{temp.verifier}}',
          redirect_uri,
        }),
  },
  response: {
    type: 'json',
    valid: {
      condition: iml(
        'statusCode === 200 && body.access_token && body.expires_in > 0 && ' +
          (refresh ? '(body.refresh_token || data.refreshToken)' : 'body.refresh_token'),
      ),
      message: 'Could not authorize Crawl (HTTP {{statusCode}}). Reconnect your Nstdata account.',
    },
    data: {
      accessToken: '{{body.access_token}}',
      refreshToken: refresh ? '{{ifempty(body.refresh_token, data.refreshToken)}}' : '{{body.refresh_token}}',
      expires: '{{addSeconds(now, body.expires_in)}}',
    },
    error: { message: 'Nstdata OAuth failed (HTTP {{statusCode}}). Reconnect the account.' },
  },
});
export const oauth = {
  metadata: { type: 'oauth', label: 'Nstdata Crawl OAuth' },
  parameters: [],
  scopes: {
    'crawl:use': 'Use Nstdata Crawl tools in the selected workspace',
    offline_access: 'Refresh this connection while you are offline',
  },
  scope: ['crawl:use', 'offline_access'],
  api: {
    authorize: {
      url: issuer + '/auth',
      temp: { verifier: '{{uuid}}.{{uuid}}' },
      qs: {
        client_id,
        redirect_uri,
        resource,
        response_type: 'code',
        scope: 'crawl:use offline_access',
        prompt: 'consent',
        code_challenge_method: 'S256',
        // base64url in the Airtable example is a custom helper, not a Make built-in.
        code_challenge:
          "{{replace(replace(replace(sha256(temp.verifier, 'base64'), '/[+]/g', '-'), '/[/]/g', '_'), '/=+$/', emptystring)}}",
      },
      response: { temp: { code: '{{query.code}}' } },
      log,
    },
    token: exchange(false),
    refresh: exchange(true),
    info: {
      ...transport,
      body: rpc('tools/list'),
      response: {
        type: 'text',
        metadata: { type: 'text', value: 'Nstdata Crawl OAuth' },
        valid: {
          condition:
            "{{statusCode === 200 && contains(body, 'nstdata_crawl_scrape') && contains(body, 'nstdata_crawl_start')}}",
          message: 'Cannot verify Crawl tools (HTTP {{statusCode}}). Check the OAuth grant and workspace.',
        },
        error: {
          message:
            'Could not verify Crawl access (HTTP {{statusCode}}). Check workspace access and reconnect.',
        },
      },
    },
  },
};

// The stateless endpoint returns a single JSON-RPC message as JSON or SSE.
// Only strip transport framing at the start. Page text itself may contain "data:".
const decode = "{{parseJSON(trim(replace(trim(body), '/^(event: *message[^a-z]+)?data: */', emptystring)))}}";
const sc = 'temp.rpc.result.structuredContent';
const ref = (path) => iml(sc + '.' + path);
const activeState =
  '(' +
  ['processing', 'pending', 'queued', 'running', 'scraping']
    .map((s) => sc + ".status === '" + s + "'")
    .join(' || ') +
  ')';
// Only return known service codes, never the unfiltered MCP message or tool arguments.
const serviceCode = 'ifempty(' + sc + '.errorCode, ' + sc + '.error.code)';
const knownCodes = [
  'OUTPUT_LIMIT',
  'UPSTREAM_ERROR',
  'RATE_LIMITED',
  'AUTHORIZATION_FAILED',
  'TIMEOUT',
  'CANCELLED',
];
const mcpStatus =
  '(HTTP {{statusCode}}, MCP {{if(' +
  knownCodes.map((code) => serviceCode + " === '" + code + "'").join(' || ') +
  ', ' +
  serviceCode +
  ", 'unknown')}})";
const rpcOK = 'statusCode === 200 && temp.rpc.id === 1 && !temp.rpc.error';
function invoke(tool, args, check, output, poll = false) {
  return {
    ...transport,
    body: rpc('tools/call', { name: 'nstdata_crawl_' + tool, arguments: args }),
    ...(poll && {
      repeat: {
        condition: iml('parameters.wait && !temp.rpc.result.isError && ' + activeState),
        delay: 3000,
        limit: 5,
      },
    }),
    response: {
      type: 'text',
      temp: { rpc: decode },
      valid: {
        condition: iml(
          'statusCode === 200 && temp.rpc.id === 1 && !temp.rpc.error && ' +
            '!temp.rpc.result.isError && ' +
            sc +
            ' && (' +
            check +
            ')',
        ),
        message:
          'Crawl MCP failed ' +
          mcpStatus +
          '. ' +
          (tool === 'pages'
            ? 'Check the crawl ID and cursor. For OUTPUT_LIMIT, reduce Page limit.'
            : tool === 'read_result'
              ? 'Use a current content reference and a smaller chunk.'
              : tool === 'status'
                ? 'Check the crawl ID and workspace.'
                : 'Check the dashboard before submitting another task.'),
      },
      error: {
        message:
          'Crawl MCP request failed (HTTP {{statusCode}}). Check the dashboard before submitting again.',
        401: { message: 'Authorization expired (HTTP 401). Reconnect Nstdata Crawl OAuth.' },
        429: { message: 'Rate limit reached (HTTP 429). Wait before checking the same task again.' },
        403: { message: 'Access denied (HTTP 403). Check the Crawl grant and workspace.' },
      },
      output,
    },
  };
}
const param = (key) => iml('parameters.' + key);
const byName = (keys, fn = param) => Object.fromEntries(keys.map((key) => [key, fn(key)]));
const commonArgs = {
  ...byName(['url', 'formats']),
  options: {
    ...byName(['onlyMainContent', 'targetSelector', 'removeSelectors', 'timeout', 'jsRender']),
    ...targetOptions,
  },
};
const expect = (mod) =>
  structuredClone(mod.expect.filter((f) => f.name !== 'resolveRefs')).map((f) => {
    if (f.name === 'timeout') f.validate.min = 1000;
    if (f.name === 'jsRender') f.spec[0].validate = { min: 1000, max: 30000 };
    if (f.name === 'maxDepth') f.validate = { min: 0, max: 100 };
    if (f.name === 'maxPages') {
      f.default = 3;
      f.validate.max = 10;
    }
    return f;
  });
function action(mod, api) {
  const { name, label, description } = mod.metadata;
  return moduleDef(
    name + 'OAuth',
    label + ' (OAuth)',
    description,
    expect(mod),
    api,
    mod.interface,
    mod.samples,
  );
}
function pageCall(submit) {
  const output = {
    taskId: submit ? ref('id') : param('taskId'),
    status: iml('ifempty(' + sc + ".status, 'processing')"),
    url: submit ? param('url') : ref('data.metadata.canonical'),
    ...pageContent(sc + '.data'),
  };
  const done = sc + ".status === 'completed' && " + sc + '.success !== false && ' + sc + '.data';
  if (!submit) {
    // Crawl MCP can flag a processing task as isError because success is still false.
    // Only a matched, error-free active task may bypass that flag. Never repeat a submission.
    const sameTask =
      'ifempty(' +
      sc +
      '.taskId, ' +
      sc +
      '.id) === parameters.taskId && (!' +
      sc +
      '.id || ' +
      sc +
      '.id === parameters.taskId)';
    const matched =
      rpcOK +
      ' && ' +
      sameTask +
      ' && !' +
      sc +
      '.error && !' +
      sc +
      '.errorCode && !' +
      sc +
      '.errorMessage';
    const active = activeState + ' && (!temp.rpc.result.isError || ' + sc + '.success === false)';
    const request = invoke('scrape_result', byName(['taskId']), done, output, true);
    request.response.valid.condition = iml(
      matched + ' && ((' + active + ') || (!temp.rpc.result.isError && ' + done + '))',
    );
    request.response.valid.message =
      'Crawl query failed ' + mcpStatus + '. Check the original task ID, workspace and retention period.';
    request.repeat.condition = iml('parameters.wait && ' + matched + ' && ' + active);
    return request;
  }
  const receipt = "(parameters.mode === 'async' && " + sc + '.id)';
  return invoke(
    'scrape',
    { ...commonArgs, mode: param('mode') },
    failed(sc + '.status') +
      ' && (' +
      receipt +
      ' || (' +
      done +
      ') || (' +
      sc +
      '.status && ' +
      sc +
      ".status !== 'completed' && " +
      sc +
      '.id))',
    output,
  );
}
const numbers = ['offset', 'total', 'nextOffset'];
export const oauthModules = [
  action(scrape, pageCall(true)),
  action(getResult, pageCall(false)),
  action(
    start,
    invoke(
      'start',
      {
        ...commonArgs,
        ...byName(['maxPages', 'maxDepth', 'ignoreQuery', 'includeUrls', 'excludeUrls']),
      },
      sc + '.id && ' + failed(sc + '.status'),
      {
        crawlId: ref('id'),
        status: iml('ifempty(' + sc + ".status, 'processing')"),
      },
    ),
  ),
  action(
    progress,
    invoke(
      'status',
      byName(['crawlId']),
      sc + '.status && ' + failed(sc + '.status'),
      {
        crawlId: param('crawlId'),
        ...byName(['status', 'total', 'completed', 'failed', 'pending'], ref),
      },
      true,
    ),
  ),
  moduleDef(
    'getCrawlPagesOAuth',
    'Get a batch of pages (OAuth)',
    'Returns one batch of crawled pages and a cursor for the next batch.',
    [
      ...pages.expect.slice(0, 2),
      number('limit', 'Page limit', 5, 1, 100, 'Reduce the batch size if the MCP result is too large.'),
    ],
    invoke(
      'pages',
      { ...byName(['crawlId', 'limit']), afterCursor: '{{ifempty(parameters.afterCursor, undefined)}}' },
      sc + '.data !== undefined && ' + sc + '.data !== null && length(' + sc + '.data) <= parameters.limit',
      { crawlId: param('crawlId'), pages: ref('data'), ...byName(['nextCursor', 'total'], ref) },
    ),
    [
      crawlId,
      field('pages', 'Pages', 'array', {
        spec: {
          type: 'collection',
          spec: [
            ...pages.interface.filter((f) =>
              ['taskId', 'url', 'status', 'success', 'errorCode', 'errorMessage'].includes(f.name),
            ),
            field('data', 'Page data', 'collection', {
              spec: scrape.interface.slice(3).filter((f) => f.name !== 'title'),
            }),
          ],
        },
      }),
      field('nextCursor', 'Next cursor'),
      field('total', 'Total', 'number'),
    ],
    {
      crawlId: 'EXAMPLE_CRAWL_ID',
      pages: [{ url: 'https://example.org/', status: 'completed', success: true }],
      total: 1,
    },
  ),
  moduleDef(
    'readContentOAuth',
    'Read stored content (OAuth)',
    'Reads a Markdown or HTML chunk. Map the next offset to continue.',
    [
      select('format', 'Format', [
        ['markdown', 'Markdown'],
        ['html', 'HTML'],
      ]),
      input('ref', 'Content reference', 'text', { help: 'Map the matching Markdown or HTML reference.' }),
      number('offset', 'Offset', 0, 0, undefined, 'Start at zero or use the previous next offset.'),
      number('length', 'Maximum characters', 16000, 1, 16000, 'The service may return a shorter chunk.'),
    ],
    invoke(
      'read_result',
      byName(['ref', 'format', 'offset', 'length']),
      sc +
        '.text !== undefined && ' +
        sc +
        '.format === parameters.format && ' +
        sc +
        '.offset === parameters.offset',
      byName(['text', 'format', ...numbers], ref),
    ),
    [
      field('text', 'Text'),
      field('format', 'Format'),
      ...numbers.map((name, i) => field(name, ['Offset', 'Total characters', 'Next offset'][i], 'number')),
    ],
    { text: '# Example Domain', format: 'markdown', offset: 0, total: 16 },
  ),
];
