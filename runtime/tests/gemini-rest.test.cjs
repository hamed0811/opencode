'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createGeminiClient } = require('../providers/gemini-rest.cjs');

test('Gemini client sends API key in header and parses model text', async () => {
  let request;
  const client = createGeminiClient({
    apiKey: 'test-secret-key',
    fetch: async (url, options) => {
      request = { url, options };
      return {
        ok: true,
        status: 200,
        json: async () => ({ modelVersion: 'gemini-test', candidates: [{ content: { parts: [{ text: 'سلام' }] } }] })
      };
    }
  });
  const result = await client.generateContent([{ role: 'user', text: 'سلام' }], 'gemini-test');
  assert.equal(result.text, 'سلام');
  assert.equal(result.model, 'gemini-test');
  assert.equal(request.options.headers['x-goog-api-key'], 'test-secret-key');
  assert.equal(request.url.includes('test-secret-key'), false);
  assert.equal(JSON.parse(request.options.body).contents[0].parts[0].text, 'سلام');
});

test('Gemini client maps authentication and rate-limit errors', async () => {
  for (const [status, expected] of [[403, 'gemini_key_rejected'], [429, 'gemini_rate_limited']]) {
    const client = createGeminiClient({
      apiKey: 'test-secret-key',
      fetch: async () => ({ ok: false, status, json: async () => ({}) })
    });
    await assert.rejects(
      client.generateContent([{ role: 'user', text: 'test' }]),
      new RegExp(expected)
    );
  }
});

test('Gemini client rejects missing user message and unsafe model names', async () => {
  const client = createGeminiClient({ apiKey: 'test-secret-key', fetch: async () => { throw new Error('must_not_call'); } });
  await assert.rejects(client.generateContent([{ role: 'model', text: 'answer' }]), /gemini_user_message_required/);
  await assert.rejects(client.generateContent([{ role: 'user', text: 'hi' }], '../other'), /invalid_gemini_model/);
});

test('Gemini client maps system messages to systemInstruction', async () => {
  let body;
  const client = createGeminiClient({ apiKey: 'test-secret-key', fetch: async (_url, options) => {
    body = JSON.parse(options.body);
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }) };
  }});
  await client.generateContent([
    { role: 'system', text: 'You are a specialist.' },
    { role: 'user', text: 'Do the task.' }
  ]);
  assert.equal(body.systemInstruction.parts[0].text, 'You are a specialist.');
  assert.equal(body.contents.length, 1);
  assert.equal(body.contents[0].role, 'user');
});

test('Gemini client lists available models without generation', async () => {
  let requestUrl;
  const client = createGeminiClient({ apiKey: 'test-secret-key', fetch: async (url, options) => {
    requestUrl = String(url);
    assert.equal(options.method, 'GET');
    return { ok: true, json: async () => ({ models: [{ name: 'models/gemini-2.5-flash', displayName: 'Flash' }] }) };
  }});
  assert.deepEqual(await client.listModels(), [{ id: 'gemini-2.5-flash', displayName: 'Flash' }]);
  assert.match(requestUrl, /v1beta\/models$/);
});
