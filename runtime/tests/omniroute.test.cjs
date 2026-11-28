'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createOmniRouteClient, DEFAULT_BASE_URL } = require('../providers/omniroute.cjs');

test('OmniRoute client discovers models with the supplied endpoint key', async () => {
  let request;
  const client = createOmniRouteClient({ apiKey: 'sk-test-key-123456789', model: 'auto' }, {
    fetch: async (url, init) => {
      request = { url: String(url), init };
      return { ok: true, status: 200, json: async () => ({ data: [{ id: 'free/model-a' }, { id: 'free/model-b' }] }) };
    }
  });
  const models = await client.listModels();
  assert.equal(request.url, DEFAULT_BASE_URL + '/models');
  assert.equal(request.init.headers.authorization, 'Bearer sk-test-key-123456789');
  assert.deepEqual(models.map(model => model.id), ['free/model-a', 'free/model-b']);
});

test('OmniRoute client sends agent messages to the selected model', async () => {
  let body;
  const client = createOmniRouteClient({ apiKey: 'sk-test-key-123456789', model: 'auto' }, {
    fetch: async (_url, init) => {
      body = JSON.parse(init.body);
      return { ok: true, status: 200, json: async () => ({ model: 'free/model-a', choices: [{ message: { content: 'پاسخ مدل' } }] }) };
    }
  });
  const result = await client.chat([{ role: 'user', content: 'سلام' }], { model: 'free/model-a' });
  assert.equal(body.model, 'free/model-a');
  assert.equal(result.text, 'پاسخ مدل');
  assert.equal(result.model, 'free/model-a');
});

test('OmniRoute client rejects invalid keys and non-local endpoints', () => {
  assert.throws(() => createOmniRouteClient({ apiKey: 'not-a-key' }), /omniroute_key_invalid/);
  assert.throws(() => createOmniRouteClient({ apiKey: 'sk-test-key-123456789', baseUrl: 'https://example.com/v1' }), /omniroute_endpoint_not_allowed/);
});
