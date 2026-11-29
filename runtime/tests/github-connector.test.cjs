'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createGitHubConnector, API_ORIGIN } = require('../connectors/github.cjs');

test('GitHub connector uses fixed API origin and read-only repository route', async () => {
  let seen;
  const connector = createGitHubConnector({ fetch: async (url, options) => {
    seen = { url: String(url), options };
    return { ok: true, json: async () => [{ id: 1, full_name: 'owner/repo' }] };
  }});
  const result = await connector.operations.list_repositories({ page: 1, perPage: 20 }, { token: 'github-test-token' });
  assert.equal(result[0].full_name, 'owner/repo');
  assert.equal(new URL(seen.url).origin, API_ORIGIN);
  assert.match(new URL(seen.url).pathname, /\/user\/repos$/);
  assert.equal(seen.options.headers.authorization, 'Bearer github-test-token');
});
