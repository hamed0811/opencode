'use strict';

const API_VERSION = 'v27.0';
const API_ORIGIN = 'https://graph.instagram.com';

function createInstagramConnector(options = {}) {
  const fetchImpl = options.fetch || globalThis.fetch;
  if (typeof fetchImpl !== 'function') throw new TypeError('fetch_not_available');
  const timeoutMs = options.timeoutMs || 20000;

  async function request(path, token, params = {}, method = 'GET') {
    if (!/^\/[a-zA-Z0-9_./-]+$/.test(path) || path.includes('..')) throw new Error('instagram_path_not_allowed');
    const url = new URL(API_VERSION + path, API_ORIGIN + '/');
    if (method === 'GET') for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(url, {
        method, headers: { authorization: 'Bearer ' + token, 'content-type': 'application/x-www-form-urlencoded' },
        body: method === 'GET' ? undefined : new URLSearchParams(params), signal: controller.signal
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.error) {
        const code = data.error?.code;
        if (code === 190 || response.status === 401) throw new Error('instagram_token_invalid_or_expired');
        if (code === 10 || response.status === 403) throw new Error('instagram_permission_denied');
        if (response.status === 429) throw new Error('instagram_rate_limited');
        throw new Error('instagram_api_error_' + response.status);
      }
      return data;
    } catch (error) {
      if (error.name === 'AbortError') throw new Error('instagram_request_timeout');
      throw error;
    } finally { clearTimeout(timer); }
  }

  return {
    validateCredentials(credentials) {
      const accessToken = String(credentials?.accessToken || '').trim();
      if (accessToken.length < 20 || accessToken.length > 4096) throw new Error('instagram_access_token_invalid');
      return { accessToken };
    },
    validateInput(operationId, input = {}) {
      if (operationId === 'list_media') {
        const limit = Number.isInteger(input.limit) ? Math.min(Math.max(input.limit, 1), 25) : 10;
        return { limit };
      }
      if (operationId === 'publish_image') {
        const imageUrl = new URL(String(input.imageUrl || ''));
        if (imageUrl.protocol !== 'https:' || imageUrl.username || imageUrl.password) throw new Error('instagram_image_url_must_be_https');
        const caption = String(input.caption || '');
        if (caption.length > 2200) throw new Error('instagram_caption_too_long');
        return { imageUrl: imageUrl.toString(), caption };
      }
      return {};
    },
    describeApproval(operationId, input) {
      if (operationId === 'publish_image') return { imageUrl: input.imageUrl, caption: input.caption };
      return {};
    },
    async healthCheck(credentials) {
      try {
        const profile = await request('/me', credentials.accessToken, { fields: 'user_id,username,account_type,media_count' });
        return { healthy: true, account: { id: String(profile.user_id || profile.id || ''), username: profile.username || '', accountType: profile.account_type || '', mediaCount: profile.media_count ?? null } };
      } catch (error) { return { healthy: false, error: error.message }; }
    },
    operations: {
      async get_profile(_input, credentials) {
        return request('/me', credentials.accessToken, { fields: 'user_id,username,account_type,media_count' });
      },
      async list_media(input, credentials) {
        const data = await request('/me/media', credentials.accessToken, {
          fields: 'id,caption,media_type,media_url,permalink,timestamp,thumbnail_url',
          limit: input.limit
        });
        return { data: data.data || [], paging: data.paging || {} };
      },
      async publish_image(input, credentials) {
        const container = await request('/me/media', credentials.accessToken, { image_url: input.imageUrl, caption: input.caption }, 'POST');
        if (!container.id) throw new Error('instagram_media_container_missing');
        return request('/me/media_publish', credentials.accessToken, { creation_id: container.id }, 'POST');
      }
    }
  };
}

const manifest = Object.freeze({
  id: 'instagram', name: 'Instagram', version: '1.0.0',
  description: 'Instagram professional account profile, media and approved image publishing',
  capabilities: ['profile:read', 'media:read', 'media:publish'],
  operations: [
    { id: 'get_profile', name: 'مشاهده پروفایل', risk: 'read' },
    { id: 'list_media', name: 'مشاهده پست‌ها', risk: 'read' },
    { id: 'publish_image', name: 'انتشار تصویر', risk: 'publish' }
  ]
});
module.exports = { manifest, createInstagramConnector, API_VERSION, API_ORIGIN };
