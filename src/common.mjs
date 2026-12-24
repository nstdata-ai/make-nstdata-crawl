import { input } from './fields.mjs';
export const host = 'https://api.nstdata.io';
export const path = '/api/v1/crawl';
export const iml = (expr) => '{{' + expr + '}}';
export const flags = { followRedirects: false, followAllRedirects: false };
const protectedFields = [
  'request.headers.x-api-key',
  'request.headers.X-API-Key',
  'request.qs.st',
  'request.url',
  'request.body',
  'response.body',
  'response.headers.set-cookie',
];
const log = { sanitize: protectedFields };
// Never interpolate provider prose, credentials, references or arbitrary error codes.
export const restStatus =
  "(HTTP {{statusCode}}, API {{if(body.code === 200 || body.code === 400 || body.code === 401 || body.code === 403 || body.code === 404 || body.code === 408 || body.code === 409 || body.code === 422 || body.code === 429 || body.code === 500 || body.code === 502 || body.code === 503 || body.code === 504, body.code, 'unknown')}})";
const error = {
  message: 'Nstdata request failed (HTTP {{statusCode}}). Check the dashboard before creating another task.',
  401: { message: 'Authentication failed (HTTP 401). Check the API key in your connection.' },
  403: { message: 'Access denied (HTTP 403). Check Crawl access for the selected workspace.' },
  404: {
    message:
      'Resource not found (HTTP 404). Check the ID, workspace and API path. For expired references, query the task again.',
  },
  408: { message: 'Request timed out (HTTP 408). Check the dashboard before submitting again.' },
  429: { message: 'Rate limit reached (HTTP 429). Wait before checking the same task again.' },
};
export const base = {
  baseUrl: host,
  headers: { 'x-api-key': '{{connection.apiKey}}' },
  timeout: 90000,
  ...flags,
  log,
  response: { error },
};
export const connection = {
  metadata: { type: 'basic', label: 'Nstdata Crawl' },
  parameters: [
    input('apiKey', 'API key', 'password', {
      help: 'Use a key with Crawl access from the [Nstdata dashboard](https://app.nstdata.io/). Saving this connection does not submit a scrape.',
    }),
  ],
  api: {
    url: host + '/api/v1/api/user/info',
    method: 'GET',
    ...flags,
    headers: { 'x-api-key': '{{parameters.apiKey}}' },
    log,
    response: {
      type: 'json',
      error,
      metadata: { type: 'text', value: 'Nstdata Crawl' },
      valid: {
        condition:
          '{{statusCode === 200 && body.err === false && body.code === 200 && ifempty(body.data.email, emptystring) !== emptystring}}',
        message: 'Nstdata could not verify the account ' + restStatus + '. Check the API key and workspace.',
      },
    },
  },
};
export function moduleDef(name, label, description, expect, api, output, samples, typeId = 4) {
  return {
    metadata: { name, label, description, typeId },
    parameters: [],
    expect,
    api,
    interface: output,
    samples,
  };
}
// POST may return Created or Accepted. The service envelope still uses code 200.
export function valid(extra, message, submit = false) {
  const http = submit ? 'statusCode >= 200 && statusCode < 300' : 'statusCode === 200';
  const ok = 'body.err === false && body.code === 200 && body.data !== undefined && body.data !== null';
  return {
    condition: iml(http + ' && ' + ok + ' && ' + extra),
    message: message.replace(
      '{status}',
      restStatus.slice(0, -1) +
        ", task {{if(body.data.status === 'failed' || body.data.status === 'expired' || body.data.status === 'canceled' || body.data.status === 'cancelled', body.data.status, 'unknown')}})",
    ),
  };
}
export const read = (ref) => ({ method: 'GET', url: path + '/storage/read', qs: { st: iml(ref) } });
export const storage = {
  type: 'text',
  valid: {
    condition: '{{statusCode === 200}}',
    message:
      'Could not read stored content (HTTP {{statusCode}}). Query the task again and map its latest reference.',
  },
};
// Both transports use the same target options. Never forward the form wholesale.
export const targetOptions = {
  proxy: iml("if(parameters.country, pick(parameters, 'country'), undefined)"),
  cookies: iml('if(length(ifempty(parameters.cookies, emptyarray)) > 0, parameters.cookies, undefined)'),
};
export const mapFields = (fields) => ({
  ...Object.fromEntries(
    fields
      .filter((f) => !['country', 'cookies'].includes(f.name))
      .map((f) => [f.name, iml('parameters.' + f.name)]),
  ),
  ...targetOptions,
});
export const pageContent = (prefix) =>
  Object.fromEntries(
    ['title', 'markdown', 'html', 'markdownRef', 'htmlRef', 'links', 'truncated', 'metadata'].map((key) => [
      key,
      iml(prefix + '.' + (key === 'title' ? 'metadata.title' : key)),
    ]),
  );
export const repeat = {
  condition:
    "{{parameters.wait && (temp.state === 'processing' || temp.state === 'pending' || temp.state === 'scraping' || temp.state === 'queued' || temp.state === 'running')}}",
  delay: 3000,
  limit: 5,
};
export const failed = (name) =>
  ['failed', 'expired', 'cancelled', 'canceled'].map((x) => name + " !== '" + x + "'").join(' && ');
