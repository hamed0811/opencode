'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createInstagramConnector, API_ORIGIN } = require('../connectors/instagram.cjs');

test('Instagram connector pins requests to Meta host and keeps token out of URL', async () => {
  let request;
  const connector = createInstagramConnector({ fetch: async (url, options) => {
    request = { url: String(url), options };
    return { ok: true, json: async () => ({ user_id: '123', username: 'demo', account_type: 'BUSINESS' }) };
  }});
  const profile = await connector.operations.get_profile({}, { accessToken: 'test-instagram-token' });
  assert.equal(profile.username, 'demo');
  assert.equal(new URL(request.url).origin, API_ORIGIN);
  assert.equal(request.options.headers.authorization, 'Bearer test-instagram-token');
  assert.equal(request.url.includes('test-instagram-token'), false);
});
test('Instagram publish requires HTTPS and valid bounded caption', async () => {
  const connector = createInstagramConnector({ fetch: async () => { throw new Error('must_not_call'); } });
  assert.throws(() => connector.validateInput('publish_image', { imageUrl: 'http://example.com/a.jpg' }), /instagram_image_url_must_be_https/);
  assert.throws(() => connector.validateInput('publish_image', { imageUrl: 'https://example.com/a.jpg', caption: 'x'.repeat(2201) }), /instagram_caption_too_long/);
  assert.equal(connector.validateInput('list_media', { limit: 500 }).limit, 25);
});
test('Instagram connector maps invalid tokens and permissions', async () => {
  for (const [status, code, expected] of [[401, 190, 'instagram_token_invalid_or_expired'], [403, 10, 'instagram_permission_denied']]) {
    const connector = createInstagramConnector({ fetch: async () => ({ ok: false, status, json: async () => ({ error: { code } }) }) });
    await assert.rejects(connector.operations.get_profile({}, { accessToken: 'token' }), new RegExp(expected));
  }
});
