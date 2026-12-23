import { field, input, select } from './fields.mjs';
import { moduleDef, host, restStatus } from './common.mjs';
const pairs = [input('key', 'Key', 'text'), field('value', 'Value')];
export const universal = moduleDef(
  'makeApiCall',
  'Make an API call',
  'Performs an arbitrary authorized API call.',
  [
    input('url', 'URL', 'text', {
      help: 'Enter a path relative to https://api.nstdata.io, for example /api/v1/crawl/{crawlId}. Put query parameters below.',
      validate: { pattern: '^/api/v[0-9]+(?:/[A-Za-z0-9_-]+)+/?$' },
    }),
    select(
      'method',
      'Method',
      ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((x) => [x, x]),
    ),
    field('headers', 'Headers', 'array', {
      spec: [
        {
          ...pairs[0],
          validate: {
            pattern: '^(?:[Aa]ccept|[Cc]ontent-[Tt]ype|[Aa]ccept-[Ll]anguage|[Xx]-[Rr]equest-[Ii][Dd])$',
          },
        },
        pairs[1],
      ],
      default: [{ key: 'Content-Type', value: 'application/json' }],
      help: 'Accept, Content-Type, Accept-Language or X-Request-ID. Authentication is added automatically.',
    }),
    field('qs', 'Query string', 'array', { spec: pairs }),
    field('body', 'Body', 'text', {
      multiline: true,
      help: 'Enter a JSON request body for write methods. Leave blank for GET.',
    }),
  ],
  {
    // Use a fixed absolute origin even for a dynamically mapped URL.
    url: host + "/{{replace(parameters.url, '/^\\//', emptystring)}}",
    method: '{{parameters.method}}',
    type: 'text',
    headers: { '{{...}}': "{{toCollection(parameters.headers, 'key', 'value')}}" },
    qs: { '{{...}}': "{{toCollection(parameters.qs, 'key', 'value')}}" },
    body: "{{if(parameters.method === 'GET', undefined, parameters.body)}}",
    response: {
      valid: {
        condition: '{{statusCode >= 200 && statusCode < 300 && body.err !== true}}',
        message:
          'Nstdata rejected the API call ' +
          restStatus +
          '. Check the method, relative path and request parameters.',
      },
      output: { body: '{{body}}', headers: '{{headers}}', statusCode: '{{statusCode}}' },
    },
  },
  [
    field('body', 'Body', 'any'),
    field('headers', 'Headers', 'collection'),
    field('statusCode', 'Status code', 'number'),
  ],
  {
    body: { code: 200, err: false, data: { status: 'processing' } },
    headers: { 'content-type': 'application/json' },
    statusCode: 200,
  },
  12,
);
