'use strict';

const API_ORIGIN = 'https://api.github.com';

function createGitHubConnector(options = {}) {
  const fetchImpl = options.fetch || globalThis.fetch;
  async function request(path, token) {
    const url = new URL(path, API_ORIGIN);
    if (url.origin !== API_ORIGIN || url.pathname.includes('..') || !/^\/[a-zA-Z0-9_./-]+$/.test(url.pathname)) {
      throw new Error('github_path_not_allowed');
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs || 20000);
    let response;
    try {
      response = await fetchImpl(url, {
        headers: { authorization: 'Bearer ' + token, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' },
        signal: controller.signal
      });
    } catch (error) {
      if (error.name === 'AbortError') throw new Error('github_request_timeout');
      throw new Error('github_request_failed');
    } finally { clearTimeout(timer); }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401) throw new Error('github_token_invalid');
      if (response.status === 403) throw new Error('github_access_denied_or_rate_limited');
      if (response.status === 429) throw new Error('github_rate_limited');
      throw new Error('github_api_error_' + response.status);
    }
    return data;
  }
  return {
    validateCredentials(credentials) {
      const token = String(credentials?.token || '').trim();
      if (!token || token.length > 4096) throw new Error('github_token_invalid');
      return { token };
    },
    validateInput(operationId, input = {}) {
      return { page: Math.min(Math.max(Number(input.page) || 1, 1), 10), perPage: Math.min(Math.max(Number(input.perPage) || 20, 1), 50) };
    },
    async healthCheck(credentials) {
      try {
        const user = await request('/user', credentials.token);
        return { healthy: true, account: { login: user.login || '', name: user.name || '' } };
      } catch (error) { return { healthy: false, error: error.message }; }
    },
    operations: {
      async list_repositories(input, credentials) {
        const query = new URLSearchParams({ sort: 'updated', per_page: String(input.perPage), page: String(input.page) });
        return request('/user/repos?' + query.toString(), credentials.token);
      }
    }
  };
}
const manifest = Object.freeze({
  id: 'github', name: 'GitHub', version: '1.0.0',
  description: 'Read your repositories using a fine-scoped GitHub token',
  capabilities: ['repositories:read'],
  operations: [{ id: 'list_repositories', name: 'مشاهده مخزن‌ها', risk: 'read' }]
});
module.exports = { manifest, createGitHubConnector, API_ORIGIN };
