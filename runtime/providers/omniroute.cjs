'use strict';

const { createOpenAICompatibleProvider } = require('./openai-compatible.cjs');

const DEFAULT_BASE_URL = 'http://127.0.0.1:20128/v1';
const DEFAULT_MODEL = 'auto';

function createOmniRouteClient(credentials, options = {}) {
  const apiKey = String(credentials?.apiKey || '').trim();
  if (!/^sk-[A-Za-z0-9._-]{8,4090}$/.test(apiKey)) throw new TypeError('omniroute_key_invalid');
  const baseUrl = String(credentials.baseUrl || DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
  const parsed = new URL(baseUrl);
  if (parsed.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(parsed.hostname) || parsed.port !== '20128' || parsed.pathname.replace(/\/+$/, '') !== '/v1' || parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new TypeError('omniroute_endpoint_not_allowed');
  }
  const model = String(credentials.model || DEFAULT_MODEL).trim();
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,180}$/.test(model)) throw new TypeError('omniroute_model_invalid');
  const provider = createOpenAICompatibleProvider({
    id: 'omniroute',
    baseUrl,
    model,
    apiKeyEnv: 'OMNIROUTE_API_KEY'
  }, {
    env: { OMNIROUTE_API_KEY: apiKey },
    fetch: options.fetch,
    timeoutMs: options.timeoutMs || 60000
  });
  return Object.freeze({
    model,
    async listModels() { return provider.listModels(); },
    async healthCheck() { return provider.healthCheck(); },
    async chat(messages, params = {}) { return provider.chat(messages, params); }
  });
}

module.exports = { DEFAULT_BASE_URL, DEFAULT_MODEL, createOmniRouteClient };
