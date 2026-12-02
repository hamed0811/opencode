'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeLocalBaseUrl,
  scanLocalModelProviders,
  createLocalOpenAIClient
} = require('../providers/local-openai.cjs');

function response(payload, ok = true) {
  return { ok, status: ok ? 200 : 404, json: async () => payload };
}

test('local endpoint validation only accepts loopback OpenAI API roots', () => {
  assert.equal(normalizeLocalBaseUrl('http://127.0.0.1:1234/v1/'), 'http://127.0.0.1:1234/v1');
  assert.throws(() => normalizeLocalBaseUrl('https://api.example.com/v1'), /local_provider_endpoint_not_allowed/);
  assert.throws(() => normalizeLocalBaseUrl('http://192.168.1.10:1234/v1'), /local_provider_endpoint_not_allowed/);
  assert.throws(() => normalizeLocalBaseUrl('http://127.0.0.1:1234/admin'), /local_provider_endpoint_not_allowed/);
});

test('discovery finds local Ollama and OpenAI-compatible providers without sending credentials', async () => {
  const calls = [];
  const found = await scanLocalModelProviders({
    fetch: async (url, init) => {
      calls.push({ url, init });
      if (url === 'http://127.0.0.1:11434/api/tags') return response({ models: [{ name: 'qwen2.5-coder:0.5b' }] });
      if (url === 'http://127.0.0.1:1234/v1/models') return response({ data: [{ id: 'local-model' }] });
      return response({}, false);
    },
    timeoutMs: 200
  });
  assert.deepEqual(found.map(item => item.id).sort(), ['lm-studio', 'ollama']);
  assert.equal(found.find(item => item.id === 'ollama').models[0].id, 'qwen2.5-coder:0.5b');
  assert.equal(found.find(item => item.id === 'lm-studio').models[0].id, 'local-model');
  assert.ok(calls.every(call => call.url.startsWith('http://127.0.0.1:')));
  assert.ok(calls.every(call => !call.init.headers.authorization));
});

test('local chat sends messages to the discovered model endpoint', async () => {
  let sent = null;
  const client = createLocalOpenAIClient({ id: 'lm-studio', baseUrl: 'http://127.0.0.1:1234/v1' }, {
    fetch: async (url, init) => {
      sent = { url, init };
      return response({ model: 'local-model', choices: [{ message: { content: 'ready' } }] });
    }
  });
  const result = await client.chat([{ role: 'user', content: 'ping' }], { model: 'local-model' });
  assert.equal(result.text, 'ready');
  assert.equal(sent.url, 'http://127.0.0.1:1234/v1/chat/completions');
  assert.equal(JSON.parse(sent.init.body).model, 'local-model');
});
