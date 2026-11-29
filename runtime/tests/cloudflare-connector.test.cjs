'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createCloudflareConnector, API_ORIGIN } = require('../connectors/cloudflare.cjs');
const { createConnectorHost } = require('../connectors/connector-host.cjs');

function ok(result) {
  return { ok: true, status: 200, json: async () => ({ success: true, result }) };
}

test('Cloudflare API Token uses Bearer auth and verifies the token', async () => {
  let seen;
  const connector = createCloudflareConnector({ fetch: async (url, options) => {
    seen = { url: String(url), options };
    return ok({ id: 'token-id', status: 'active' });
  }});
  const credentials = connector.validateCredentials({ authType: 'api-token', apiToken: 'cfut-example-token' });
  const result = await connector.healthCheck(credentials);
  assert.equal(result.healthy, true);
  assert.equal(new URL(seen.url).origin, new URL(API_ORIGIN).origin);
  assert.equal(new URL(seen.url).pathname, '/client/v4/user/tokens/verify');
  assert.equal(seen.options.headers.authorization, 'Bearer cfut-example-token');
  assert.equal(seen.options.headers['X-Auth-Key'], undefined);
});

test('Cloudflare Global API Key uses email and legacy key headers', async () => {
  let seen;
  const connector = createCloudflareConnector({ fetch: async (url, options) => {
    seen = { url: String(url), options };
    return ok({ email: 'user@example.com', username: 'user' });
  }});
  const credentials = connector.validateCredentials({
    authType: 'global-api-key', email: 'user@example.com', globalApiKey: 'cfk-example-key'
  });
  const result = await connector.healthCheck(credentials);
  assert.equal(result.healthy, true);
  assert.equal(seen.options.headers['X-Auth-Email'], 'user@example.com');
  assert.equal(seen.options.headers['X-Auth-Key'], 'cfk-example-key');
  assert.equal(seen.options.headers.authorization, undefined);
});

test('Cloudflare connector lists DNS records and encodes filters', async () => {
  let seen;
  const connector = createCloudflareConnector({ fetch: async (url, options) => {
    seen = { url: String(url), options };
    return ok([{ id: 'record-1', name: 'www.example.com' }]);
  }});
  const result = await connector.operations.list_dns_records(
    connector.validateInput('list_dns_records', { zoneId: 'zone123', name: 'www.example.com', type: 'A' }),
    { authType: 'api-token', apiToken: 'token' }
  );
  assert.equal(result[0].name, 'www.example.com');
  const url = new URL(seen.url);
  assert.equal(url.origin, new URL(API_ORIGIN).origin);
  assert.match(url.pathname, /\/client\/v4\/zones\/zone123\/dns_records$/);
  assert.equal(url.searchParams.get('name'), 'www.example.com');
  assert.equal(url.searchParams.get('type'), 'A');
});

test('Cloudflare input validation rejects unsafe IDs and unsupported DNS record types', () => {
  const connector = createCloudflareConnector({ fetch: async () => ok([]) });
  assert.throws(() => connector.validateInput('list_dns_records', { zoneId: '../user' }), /cloudflare_zone_id_invalid/);
  assert.throws(() => connector.validateInput('create_dns_record', {
    zoneId: 'zone123', type: 'BAD', name: 'www.example.com', content: '127.0.0.1'
  }), /cloudflare_dns_type_invalid/);
  assert.throws(() => connector.validateCredentials({ authType: 'global-api-key', email: 'bad', globalApiKey: 'x' }), /cloudflare_email_invalid/);
});

test('Cloudflare DNS writes expose approval details without credential values', () => {
  const connector = createCloudflareConnector({ fetch: async () => ok({}) });
  const input = connector.validateInput('create_dns_record', {
    zoneId: 'zone123', type: 'A', name: 'www.example.com', content: '192.0.2.1', ttl: 300
  });
  assert.deepEqual(connector.describeApproval('create_dns_record', input), { caption: 'DNS A www.example.com' });
});


test('Cloudflare DNS mutations stay blocked until human approval', async () => {
  const values = new Map();
  const vault = {
    get: async id => values.get(id) || null,
    set: async (id, value) => values.set(id, value),
    delete: async id => values.delete(id)
  };
  let mutations = 0;
  const connector = createCloudflareConnector({ fetch: async (url, options) => {
    if (options.method === 'POST') mutations += 1;
    return ok({ id: 'record-new' });
  }});
  const host = createConnectorHost({ vault });
  host.register(require('../connectors/cloudflare.cjs').manifest, connector);
  await host.connect('cloudflare', { authType: 'api-token', apiToken: 'secret-token' });
  const queued = await host.execute('cloudflare', 'create_dns_record', {
    zoneId: 'zone123', type: 'A', name: 'www.example.com', content: '192.0.2.10'
  });
  assert.equal(queued.requiresApproval, true);
  assert.equal(mutations, 0);
  const completed = await host.approve(queued.requestId);
  assert.equal(completed.approved, true);
  assert.equal(mutations, 1);
});
