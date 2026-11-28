'use strict';

const { createOpenAICompatibleProvider } = require('./openai-compatible.cjs');
const { createGeminiClient, DEFAULT_MODEL: GEMINI_DEFAULT_MODEL } = require('./gemini-rest.cjs');

const providers = new Map();

function registerOpenAICompatible(config, options = {}) {
  const provider = createOpenAICompatibleProvider(config, options);
  if (providers.has(provider.id)) throw new Error('provider_already_registered');
  providers.set(provider.id, provider);
  return provider;
}

function registerGemini(config, options = {}) {
  const id = String(config?.id || 'gemini').trim();
  const model = String(config?.model || GEMINI_DEFAULT_MODEL).trim();
  const apiKeyEnv = String(config?.apiKeyEnv || 'GEMINI_API_KEY').trim();
  if (!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(id)) throw new TypeError('invalid_provider_id');
  if (!/^[A-Z][A-Z0-9_]{1,127}$/.test(apiKeyEnv)) throw new TypeError('invalid_api_key_env');
  if (providers.has(id)) throw new Error('provider_already_registered');
  const env = options.env || process.env;
  const provider = Object.freeze({
    id, model, type: 'gemini',
    async healthCheck() {
      const key = options.apiKey || env[apiKeyEnv];
      if (!key) throw new Error('provider_api_key_missing');
      const client = createGeminiClient({ apiKey: key, fetch: options.fetch, timeoutMs: options.timeoutMs });
      const result = await client.generateContent([{ role: 'user', text: 'Reply with OK.' }], model);
      return { ok: true, provider: id, model: result.model };
    },
    async chat(messages, params = {}) {
      if (!Array.isArray(messages) || messages.length === 0) throw new TypeError('messages_required');
      const key = options.apiKey || env[apiKeyEnv];
      if (!key) throw new Error('provider_api_key_missing');
      const contents = messages.map(message => ({
        role: message.role === 'assistant' || message.role === 'model' ? 'model' : 'user',
        text: typeof message.content === 'string' ? message.content : String(message.text || '')
      }));
      const client = createGeminiClient({ apiKey: key, fetch: options.fetch, timeoutMs: options.timeoutMs });
      const result = await client.generateContent(contents, params.model || model);
      return { provider: id, model: result.model, text: result.text };
    }
  });
  providers.set(id, provider);
  return provider;
}

function getProvider(id) { return providers.get(id) || null; }
function listProviders() {
  return [...providers.values()].map(provider => ({ id: provider.id, model: provider.model, type: provider.type || 'openai-compatible' }));
}
function removeProvider(id) { return providers.delete(id); }

module.exports = { registerOpenAICompatible, registerGemini, getProvider, listProviders, removeProvider };
