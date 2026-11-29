'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createNotionConnector, API_ORIGIN } = require('../connectors/notion.cjs');

test('Notion connector pins API host and sends token in authorization header', async () => {
  let seen;
  const connector = createNotionConnector({ fetch: async (url, options) => {
    seen = { url: String(url), options };
    return { ok: true, json: async () => ({ results: [{ id: 'page-1' }] }) };
  }});
  const result = await connector.operations.search({ query: 'budget', pageSize: 10 }, { token: 'notion-test-token' });
  assert.equal(result.results.length, 1);
  assert.equal(new URL(seen.url).origin, API_ORIGIN);
  assert.equal(seen.options.headers.authorization, 'Bearer notion-test-token');
  assert.equal(seen.url.includes('notion-test-token'), false);
});
