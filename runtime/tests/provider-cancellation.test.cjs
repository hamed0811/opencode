'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createOpenCodeFreeClient } = require('../providers/opencode-free.cjs');
const { createOpenAICompatibleProvider } = require('../providers/openai-compatible.cjs');
const { createOllamaClient } = require('../providers/ollama.cjs');

function pendingFetch(_url, options = {}) {
  return new Promise((_resolve, reject) => {
    options.signal?.addEventListener('abort', () => {
      const error = new Error('aborted');
      error.name = 'AbortError';
      reject(error);
    }, { once: true });
  });
}

test('OpenCode Free requests support caller cancellation', async () => {
  const controller = new AbortController();
  const client = createOpenCodeFreeClient({ fetch: pendingFetch });
  const request = client.chat([{ role: 'user', content: 'test' }], { signal: controller.signal });
  controller.abort();
  await assert.rejects(request, /request_aborted/);
});

test('OpenAI-compatible requests support caller cancellation', async () => {
  const controller = new AbortController();
  const provider = createOpenAICompatibleProvider({
    id: 'sample-provider', baseUrl: 'https://example.com/v1',
    model: 'sample-model', apiKeyEnv: 'SAMPLE_PROVIDER_KEY'
  }, { env: { SAMPLE_PROVIDER_KEY: 'test-key' }, fetch: pendingFetch });
  const request = provider.chat([{ role: 'user', content: 'test' }], { signal: controller.signal });
  controller.abort();
  await assert.rejects(request, /request_aborted/);
});

test('Ollama requests support caller cancellation', async () => {
  const controller = new AbortController();
  const client = createOllamaClient({}, { fetch: pendingFetch });
  const request = client.chat([{ role: 'user', content: 'test' }], { model: 'test-model', signal: controller.signal });
  controller.abort();
  await assert.rejects(request, /request_aborted/);
});
