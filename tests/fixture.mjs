// A small interpreter for the expression subset used by these LOCAL, trusted sections.
// Deliberately not a Make runtime. Fixture data enters as values, never source text.
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
export const section = (path) => JSON.parse(readFileSync('app/' + path + '.json', 'utf8'));
export const envelope = (data) => ({
  statusCode: 200,
  body: { code: 200, err: false, msg: 'SUCCESS', data },
});
const funcs = {
  addSeconds: (date, n) => new Date(date.getTime() + n * 1000),
  addMinutes: (date, n) => new Date(date.getTime() + n * 60000),
  parseJSON: JSON.parse,
  pick: (source, ...keys) =>
    Object.fromEntries(keys.filter((k) => Object.hasOwn(source, k)).map((k) => [k, source[k]])),
  trim: (v) => v.trim(),
  ifElse: (test, yes, no) => (test ? yes : no),
  ifempty: (val, alt) => (val == null || val === '' ? alt : val),
  min: Math.min,
  add: (items, value) => [...items, value],
  contains: (items, value) => items.includes(value),
  length: (x) => x?.length ?? 0,
  emptyarray: [],
  emptystring: '',
  replace: (value, pattern, to) => value.replace(new RegExp(pattern.slice(1, -1)), to),
  toCollection: (pairs, k, v) => Object.fromEntries((pairs ?? []).map((row) => [row[k], row[v]])),
};
function expression(raw, context) {
  const code = raw
    // In IML both spellings mean strict comparison, including null vs undefined.
    .replace(/!=(?!=)/g, '!==')
    .replace(/(?<![=!])==(?!=)/g, '===')
    .replace(/\bif\(/g, 'ifElse(')
    .replace(/\b(?:body|parameters|connection|temp|item)(?:\.\w+)+/g, (s) => s.replaceAll('.', '?.'));
  return runInNewContext(
    code,
    { ...context, ...funcs },
    { contextCodeGeneration: { strings: false, wasm: false }, timeout: 150 },
  );
}
export function render(x, ctx) {
  if (typeof x === 'string') {
    const whole = /^\{\{([^{}]*)\}\}$/.exec(x);
    return whole
      ? expression(whole[1], ctx)
      : x.replace(/\{\{([^{}]*)\}\}/g, (_, part) => String(expression(part, ctx)));
  }
  if (Array.isArray(x)) return x.map((v) => render(v, ctx));
  if (!x || typeof x !== 'object') return x;
  const out = {};
  for (const [k, v] of Object.entries(x)) {
    const val = render(v, ctx);
    if (k === '{{...}}') Object.assign(out, val);
    else if (val !== undefined) out[k] = val;
  }
  return out;
}
function form(fields, values) {
  const out = {};
  for (const f of fields) {
    let val = values[f.name] ?? f.default;
    if (f.required && (val === undefined || val === '' || (Array.isArray(val) && !val.length)))
      throw Error('Missing ' + f.name);
    if (val === undefined) continue;
    if (f.type === 'uinteger' && (!Number.isSafeInteger(val) || val < 0)) throw Error('Invalid ' + f.name);
    if (!f.required && val === '') continue;
    if (f.type === 'select' && !f.editable) {
      const choices = f.multiple ? val : [val];
      if (!Array.isArray(choices) || choices.some((x) => !f.options.some((o) => o.value === x)))
        throw Error('Invalid ' + f.name);
    }
    if (f.validate?.pattern && !new RegExp(f.validate.pattern).test(val)) throw Error('Invalid ' + f.name);
    const magnitude = typeof val === 'string' ? val.length : val;
    if (magnitude < f.validate?.min || magnitude > f.validate?.max) throw Error('Out of range ' + f.name);
    if (f.type === 'array' && (!Array.isArray(val) || val.length > f.validate?.maxItems))
      throw Error('Invalid ' + f.name);
    if (f.type === 'boolean' && typeof val !== 'boolean') throw Error('Invalid ' + f.name);
    if (f.type === 'array' && Array.isArray(f.spec)) val = val.map((row) => form(f.spec, row));
    if (f.type === 'collection') val = form(f.spec, val);
    out[f.name] = val;
  }
  return out;
}
export function* requests(name, values) {
  const conn = name === 'connection',
    folder = conn ? 'connections/nstdata/' : 'modules/' + name + '/';
  const oauth = name.endsWith('OAuth');
  const part = (key) =>
    oauth ? JSON.parse(readFileSync('oauth/' + folder + key + '.json', 'utf8')) : section(folder + key);
  const base = conn ? {} : section('base');
  const ctx = {
    parameters: form(part(conn ? 'parameters' : 'expect'), values),
    connection: oauth ? { accessToken: 'test-oauth-only' } : { apiKey: 'test-only' },
    temp: {},
    body: null,
    headers: {},
    item: null,
  };
  const steps = [part('api')].flat();
  let result;
  for (const req of steps) {
    const cond = req.condition;
    if (cond && !render(cond.condition ?? cond, ctx)) {
      if (Object.hasOwn(cond, 'default')) result = render(cond.default, ctx);
      continue;
    }
    const rule = req.response;
    const bundles = [];
    let repeats = 0,
      qs = render(req.qs ?? {}, ctx);
    for (let round = 0; ; round++) {
      if (round > 50) throw Error('Too many pagination requests');
      const url = new URL(render(req.url, ctx), base.baseUrl);
      const reply = yield {
        method: req.method ? render(req.method, ctx) : 'GET',
        url: url.href,
        headers: { ...render(base.headers, ctx), ...render(req.headers, ctx) },
        body: render(req.body, ctx),
        qs,
        requestType: req.type,
        responseType: rule.type,
      };
      if (!reply) throw Error('Unexpected extra request');
      Object.assign(ctx, { body: reply.body, statusCode: reply.statusCode, headers: reply.headers ?? {} });
      if (ctx.statusCode >= 400) throw Error('HTTP ' + ctx.statusCode);
      Object.assign(ctx.temp, render(rule.temp ?? {}, ctx));
      if (rule.valid && !render(rule.valid.condition, ctx)) throw Error(render(rule.valid.message, ctx));
      if (req.repeat && repeats < req.repeat.limit && render(req.repeat.condition, ctx)) {
        repeats++;
        continue;
      }
      if (rule.iterate) {
        for (const item of render(rule.iterate, ctx)) {
          if (bundles.length >= render(rule.limit, ctx)) break;
          ctx.item = item;
          bundles.push(render(rule.output, ctx));
        }
        result = bundles;
        if (bundles.length < render(rule.limit, ctx) && render(req.pagination.condition, ctx)) {
          qs = { ...qs, ...render(req.pagination.qs, ctx) };
          continue;
        }
      } else {
        // In Make, even an intermediate response defaults to the raw body.
        // A string cannot be the output bundle of an Action.
        result = rule.output || rule.metadata ? render(rule.output ?? rule.metadata, ctx) : ctx.body;
        if (!conn && (!result || typeof result !== 'object' || Array.isArray(result)))
          throw Error('Invalid module output: expected a collection');
      }
      break;
    }
  }
  return result;
}

export function simulate(name, values, replies, trace = []) {
  const it = requests(name, values);
  let step = it.next();
  let i = 0;
  while (!step.done) {
    trace.push(step.value);
    step = it.next(replies[i++]);
  }
  return { result: step.value, trace };
}
