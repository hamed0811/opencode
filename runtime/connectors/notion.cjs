'use strict';

const API_ORIGIN = 'https://api.notion.com';
const API_VERSION = '2022-06-28';

function createNotionConnector(options = {}) {
  const fetchImpl = options.fetch || globalThis.fetch;
  async function request(path, token, body) {
    if (!/^\/[a-zA-Z0-9_/-]+$/.test(path)) throw new Error('notion_path_not_allowed');
    const response = await fetchImpl(new URL(path, API_ORIGIN), {
      method: 'POST',
      headers: { authorization: 'Bearer ' + token, 'notion-version': API_VERSION, 'content-type': 'application/json' },
      body: JSON.stringify(body || {})
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401) throw new Error('notion_token_invalid');
      if (response.status === 403) throw new Error('notion_access_denied');
      if (response.status === 429) throw new Error('notion_rate_limited');
      throw new Error('notion_api_error_' + response.status);
    }
    return data;
  }
  return {
    validateCredentials(credentials) {
      const token = String(credentials?.token || '').trim();
      if (!token || token.length > 4096) throw new Error('notion_token_invalid');
      return { token };
    },
    validateInput(operationId, input = {}) {
      if (operationId !== 'search') return {};
      return { query: String(input.query || '').slice(0, 200), pageSize: Math.min(Math.max(Number(input.pageSize) || 10, 1), 50) };
    },
    async healthCheck(credentials) {
      try {
        const response = await fetchImpl(new URL('/v1/users/me', API_ORIGIN), {
          headers: { authorization: 'Bearer ' + credentials.token, 'notion-version': API_VERSION }
        });
        if (!response.ok) throw new Error(response.status === 401 ? 'notion_token_invalid' : 'notion_api_error_' + response.status);
        const user = await response.json();
        return { healthy: true, account: { name: user.name || '', type: user.type || '' } };
      } catch (error) { return { healthy: false, error: error.message }; }
    },
    operations: {
      search(input, credentials) { return request('/v1/search', credentials.token, { query: input.query, page_size: input.pageSize }); }
    }
  };
}
const manifest = Object.freeze({
  id: 'notion', name: 'Notion', version: '1.0.0',
  description: 'Search pages and databases shared with a Notion integration',
  capabilities: ['search:read'],
  operations: [{ id: 'search', name: 'جست‌وجوی صفحات', risk: 'read' }]
});
module.exports = { manifest, createNotionConnector, API_VERSION, API_ORIGIN };
