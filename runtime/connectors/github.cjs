'use strict';

const API_ORIGIN = 'https://api.github.com';

function createGitHubConnector(options = {}) {
  const fetchImpl = options.fetch || globalThis.fetch;
  async function request(path, token) {
    if (!/^\/[a-zA-Z0-9_./-]+$/.test(path) || path.includes('..')) throw new Error('github_path_not_allowed');
    const response = await fetchImpl(new URL(path, API_ORIGIN), {
      headers: { authorization: 'Bearer ' + token, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401) throw new Error('github_token_invalid');
      if (response.status === 403) throw new Error('github_access_denied_or_rate_limited');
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
        return request('/user/repos?sort=updated&per_page=' + input.perPage + '&page=' + input.page, credentials.token);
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
