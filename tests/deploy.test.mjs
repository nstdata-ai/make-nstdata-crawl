// Real @makehq/sdk client against an in-memory HTTP stub. No outbound requests.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connect, deploy as sdkDeploy, loadPlan } from '../scripts/upload.ts';
import { readFileSync } from 'node:fs';
const client = () => connect('us1.make.com', 'dummy-for-local-testing');
const noop = () => {};
const prodId = 'company-test-client-42';
const deploy = (make, mode, log) => sdkDeploy(make, mode, log, prodId, 'developer@example.org');
function service(t, options = {}) {
  const state = { app: undefined, modules: {}, connections: {}, sections: {}, calls: [] };
  t.mock.method(globalThis, 'fetch', async (input, init = {}) => {
    const u = new URL(input);
    assert.equal(u.origin, 'https://us1.make.com');
    const path = u.pathname.replace('/api/v2', '');
    const method = init.method || 'GET';
    const root = '/sdk/apps/nstdata-crawl/1';
    state.calls.push({ path, method });
    const send = (obj) => Response.json(obj);
    if (path === '/users/me') return send({ authUser: { email: options.email ?? 'developer@example.org' } });
    if (path === '/sdk/apps') {
      if (method === 'GET') return send({ apps: state.app ? [state.app] : [] });
      assert.equal(method, 'POST');
      if (options.down) return new Response('Unavailable', { status: 503 });
      const data = JSON.parse(init.body);
      assert.equal(data.private, true);
      state.app = { ...data, public: !!options.public, version: 1, approved: false };
      return send({ app: state.app });
    }
    if (path === root) return send({ app: state.app });
    if (path === root + '/readme') {
      if (method === 'GET') return new Response(state.docs, { headers: { 'Content-Type': 'text/markdown' } });
      assert.equal(method, 'PUT');
      state.docs = init.body;
      return send({ changed: true });
    }
    if (path === '/sdk/apps/nstdata-crawl/connections') {
      if (method === 'GET') return send({ appConnections: Object.values(state.connections).reverse() });
      const def = JSON.parse(init.body),
        name = options.duplicate ? 'shared' : 'assigned-' + def.type;
      state.connections[name] = { ...def, name };
      return send({ appConnection: state.connections[name] });
    }
    if (/^\/sdk\/apps\/connections\/[^/]+$/.test(path))
      return send({ appConnection: state.connections[path.split('/').at(-1)] });
    if (path === root + '/modules') {
      if (method === 'GET') return send({ appModules: Object.values(state.modules) });
      const mod = JSON.parse(init.body);
      assert.equal(mod.moduleInitMode, 'blank');
      state.modules[mod.name] = mod;
      return send({ appModule: mod });
    }
    if (path.startsWith(root + '/modules/') && path.split('/').length === 7) {
      const mod = state.modules[path.split('/').at(-1)];
      if (method === 'PATCH') Object.assign(mod, JSON.parse(init.body));
      return send({ appModule: mod });
    }
    if (path === root + '/icon' && method === 'PUT') {
      state.icon = init.body;
      return send({ changed: true });
    }
    if (path === root + '/icon/512')
      return new Response(state.icon, { headers: { 'Content-Type': 'image/png' } });
    if (method === 'PUT') {
      assert.equal(typeof init.body, 'string');
      JSON.parse(init.body);
      state.sections[path] = init.body;
      return new Response('ok');
    }
    assert.ok(Object.hasOwn(state.sections, path), 'Unrecognized path: ' + path);
    return new Response(state.sections[path], { headers: { 'Content-Type': 'application/jsonc' } });
  });
  return state;
}
test('private SDK provisioning and readback of both connections, 72 sections, guide and 13 bindings', async (t) => {
  const state = service(t);
  await deploy(client(), 'create', noop);
  assert.equal(Object.keys(state.sections).length, 72);
  assert.equal(Object.keys(state.modules).length, 13);
  assert.deepEqual(Object.keys(state.connections), ['assigned-basic', 'assigned-oauth']);
  for (const m of Object.values(state.modules))
    assert.equal(m.connection, m.name.endsWith('OAuth') ? 'assigned-oauth' : 'assigned-basic');
  assert.equal(state.docs, readFileSync('USAGE.md', 'utf8').trim());
  const auth = Object.entries(state.sections).find(
    ([path]) => path.includes('assigned-oauth') && path.endsWith('/api'),
  );
  const api = JSON.parse(auth[1]);
  for (const node of [api.authorize.qs, api.token.body, api.refresh.body])
    assert.equal(node.client_id, prodId);
  assert.equal(api.refresh.condition, '{{data.expires < addMinutes(now, 1)}}');
  assert.ok(!JSON.stringify(state.sections).includes('qaExpiresUtc'));
  assert.deepEqual(Buffer.from(state.icon), readFileSync('assets/make-icon.png'));
  assert.ok(state.calls.every((c) => c.method !== 'DELETE' && !c.path.endsWith('/public')));
  state.calls = [];
  await deploy(client(), 'verify', noop);
  assert.ok(state.calls.every((c) => c.method === 'GET'));
  await assert.rejects(deploy(client(), 'create', noop), /already exists/);
  assert.ok(state.calls.every((c) => c.method === 'GET'));
  state.sections['/sdk/apps/nstdata-crawl/1/base'] = '{}';
  await assert.rejects(deploy(client(), 'verify', noop), /mismatch/);
});
test('check credential owner before any write', async (t) => {
  const state = service(t, { email: 'unrelated@example.org' });
  await assert.rejects(deploy(client(), 'create', noop), /Wrong Make account/);
  assert.equal(state.calls.length, 1);
});
test('reject wrong zones and ignore accidental public targets', async (t) => {
  for (const zone of ['eu1.make.com', 'us1.make.com.example.org', 'us1.make.com/'])
    assert.throws(() => connect(zone, 'dummy'), /zone/);
  const state = service(t, { public: true });
  await assert.rejects(deploy(client(), 'create', noop), /creation result/);
  assert.equal(Object.keys(state.sections).length, 0);
});
test('ambiguous 503 never retries a creation request', async (t) => {
  const state = service(t, { down: true });
  await assert.rejects(deploy(client(), 'create', noop));
  assert.equal(state.calls.filter((c) => c.method === 'POST').length, 1);
});
test('samples and output interfaces match, all metadata sections present', () => {
  const plan = loadPlan();
  for (const { def, parts } of plan.modules) {
    const map = Object.fromEntries(parts.map(({ key, text }) => [key, JSON.parse(text)]));
    assert.ok(def.description.endsWith('.'));
    const keys = new Set(map.interface.map((f) => f.name));
    assert.ok(Object.keys(map.samples).every((k) => keys.has(k)));
    assert.equal(map.expect.length, new Set(map.expect.map((f) => f.name)).size);
  }
});

test('reject missing, placeholder and malformed client IDs before contacting Make', async (t) => {
  const state = service(t);
  const templateId = JSON.parse(readFileSync('oauth/connections/crawlOAuth/api.json', 'utf8')).token.body
    .client_id;
  for (const id of [
    '',
    'offline-preview-no-client',
    templateId,
    '{{connection.secret}}',
    'line\nbreak',
    'x/../../y',
  ]) {
    await assert.rejects(sdkDeploy(client(), 'create', noop, id, 'developer@example.org'), /CLIENT_ID/);
  }
  assert.equal(state.calls.length, 0);
});
test('duplicate connection IDs halt before module creation', async (t) => {
  const state = service(t, { duplicate: true });
  await assert.rejects(deploy(client(), 'create', noop), /duplicate/);
  assert.equal(Object.keys(state.modules).length, 0);
});
test('read-only verify detects a crossed binding, scope drift, missing OAuth module, docs drift and wrong client', async (t) => {
  const state = service(t);
  await deploy(client(), 'create', noop);
  state.calls = [];
  const mod = state.modules.scrapePageOAuth;
  mod.connection = 'assigned-basic';
  await assert.rejects(deploy(client(), 'verify', noop), /metadata mismatch/);
  mod.connection = 'assigned-oauth';
  await assert.rejects(
    sdkDeploy(client(), 'verify', noop, 'other-client', 'developer@example.org'),
    /mismatch/,
  );
  const scope = Object.keys(state.sections).find((k) => k.includes('assigned-oauth') && k.endsWith('/scope'));
  const orig = state.sections[scope];
  state.sections[scope] = '[]';
  await assert.rejects(deploy(client(), 'verify', noop), /oauth\/scope/);
  state.sections[scope] = orig;
  delete state.modules.scrapePageOAuth;
  await assert.rejects(deploy(client(), 'verify', noop), /inventory/);
  state.docs = 'wrong';
  await assert.rejects(deploy(client(), 'verify', noop), /Readme/);
  assert.ok(state.calls.every((c) => c.method === 'GET'));
});

test('private provisioning halts on metadata drift or approval and never tries to repair it', async (t) => {
  const state = service(t);
  await deploy(client(), 'create', noop);
  state.calls = [];
  for (const [field, value] of [
    ['approved', true],
    ['public', true],
    ['theme', '#ffffff'],
    ['language', 'other'],
    ['description', 'different'],
  ]) {
    const old = state.app[field];
    state.app[field] = value;
    await assert.rejects(deploy(client(), 'verify', noop), /private version/);
    state.app[field] = old;
  }
  assert.ok(state.calls.every((c) => c.method === 'GET'));
});

test('a missing expected account fails before contacting Make', async (t) => {
  const state = service(t);
  await assert.rejects(sdkDeploy(client(), 'create', noop, prodId, ''), /MAKE_ACCOUNT_EMAIL/);
  assert.equal(state.calls.length, 0);
});
