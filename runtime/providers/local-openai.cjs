'use strict';

const LOCAL_MODEL_ENDPOINTS = Object.freeze([
  { id: 'ollama', name: 'Ollama', port: 11434, type: 'ollama' },
  { id: 'lm-studio', name: 'LM Studio', port: 1234 },
  { id: 'vllm', name: 'vLLM', port: 8000 },
  { id: 'llama-local', name: 'llama.cpp / LocalAI', port: 8080 },
  { id: 'jan', name: 'Jan', port: 1337 },
  { id: 'gpt4all', name: 'GPT4All', port: 4891 },
  { id: 'koboldcpp', name: 'KoboldCpp', port: 5001 },
  { id: 'litellm', name: 'LiteLLM', port: 4000 },
  { id: 'textgen', name: 'Text Generation WebUI', port: 5000 }
]);

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

function normalizeLocalBaseUrl(value) {
  let url;
  try { url = new URL(String(value || '').trim()); }
  catch { throw new TypeError('local_provider_url_invalid'); }
  if (url.protocol !== 'http:' || !LOOPBACK_HOSTS.has(url.hostname) ||
      !url.port || url.username || url.password || url.search || url.hash ||
      url.pathname.replace(/\/+$/, '') !== '/v1') {
    throw new TypeError('local_provider_endpoint_not_allowed');
  }
  return url.toString().replace(/\/+$/, '');
}

function normalizeModels(payload) {
  const items = Array.isArray(payload?.data) ? payload.data :
    Array.isArray(payload?.models) ? payload.models : [];
  return items.map(item => {
    const id = typeof item === 'string' ? item : item?.id || item?.name || item?.model;
    return String(id || '').trim();
  }).filter(id => id && id.length <= 200).slice(0, 300).map(id => ({ id, name: id }));
}

async function fetchJson(fetchImpl, url, timeoutMs = 900) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, {
      method: 'GET',
      headers: { accept: 'application/json' },
      signal: controller.signal
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function scanLocalModelProviders(options = {}) {
  const fetchImpl = options.fetch || globalThis.fetch;
  if (typeof fetchImpl !== 'function') throw new TypeError('fetch_not_available');
  const results = await Promise.all(LOCAL_MODEL_ENDPOINTS.map(async candidate => {
    if (candidate.type === 'ollama') {
      const baseUrl = 'http://127.0.0.1:' + candidate.port;
      const payload = await fetchJson(fetchImpl, baseUrl + '/api/tags', options.timeoutMs || 900);
      const models = Array.isArray(payload?.models) ? payload.models.map(item => ({
        id: String(item.name || ''), name: String(item.name || '')
      })).filter(item => item.id) : [];
      if (!models.length) return null;
      return { id: candidate.id, name: candidate.name, type: 'ollama', baseUrl, port: candidate.port, status: 'connected', models, modelsCount: models.length };
    }
    const baseUrl = 'http://127.0.0.1:' + candidate.port + '/v1';
    const payload = await fetchJson(fetchImpl, baseUrl + '/models', options.timeoutMs || 900);
    if (!payload) return null;
    const models = normalizeModels(payload);
    if (!models.length) return null;
    return {
      id: candidate.id,
      name: candidate.name,
      type: 'openai-compatible-local',
      baseUrl,
      port: candidate.port,
      status: 'connected',
      models,
      modelsCount: models.length
    };
  }));
  return results.filter(Boolean);
}

function createLocalOpenAIClient(config = {}, options = {}) {
  const baseUrl = normalizeLocalBaseUrl(config.baseUrl);
  const fetchImpl = options.fetch || globalThis.fetch;
  const timeoutMs = options.timeoutMs || 30000;
  if (typeof fetchImpl !== 'function') throw new TypeError('fetch_not_available');

  async function request(path, init = {}, externalSignal) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const abortFromCaller = () => controller.abort();
    if (externalSignal?.aborted) controller.abort();
    else externalSignal?.addEventListener('abort', abortFromCaller, { once: true });
    try {
      const response = await fetchImpl(baseUrl + path, {
        ...init,
        headers: { accept: 'application/json', 'content-type': 'application/json', ...(init.headers || {}) },
        signal: controller.signal
      });
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) throw new Error('local_provider_auth_required');
        throw new Error('local_provider_http_' + response.status);
      }
      return await response.json();
    } catch (error) {
      if (externalSignal?.aborted) throw new Error('request_aborted');
      if (error.name === 'AbortError') throw new Error('local_provider_timeout');
      if (/^local_provider_/.test(error.message)) throw error;
      throw new Error('local_provider_unavailable');
    } finally {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', abortFromCaller);
    }
  }

  return Object.freeze({
    baseUrl,
    async listModels() {
      const payload = await request('/models');
      return normalizeModels(payload);
    },
    async healthCheck() {
      const models = await this.listModels();
      return { ok: true, models: models.length };
    },
    async chat(messages, params = {}) {
      if (!Array.isArray(messages) || !messages.length) throw new TypeError('messages_required');
      const model = String(params.model || config.model || '').trim();
      if (!model) throw new Error('local_provider_model_required');
      const payload = await request('/chat/completions', {
        method: 'POST',
        body: JSON.stringify({
          model,
          messages,
          temperature: Number.isFinite(params.temperature) ? params.temperature : 0.2,
          max_tokens: Number.isInteger(params.maxTokens) ? params.maxTokens : 4096,
          stream: false
        })
      }, params.signal);
      const text = payload.choices?.[0]?.message?.content;
      if (typeof text !== 'string') throw new Error('local_provider_invalid_response');
      return { provider: 'local:' + String(config.id || 'custom'), model: payload.model || model, text };
    }
  });
}

module.exports = {
  LOCAL_MODEL_ENDPOINTS,
  LOOPBACK_HOSTS,
  normalizeLocalBaseUrl,
  normalizeModels,
  scanLocalModelProviders,
  createLocalOpenAIClient
};
