'use strict';

const DEFAULT_MODEL = 'gemini-2.5-flash';
const DEFAULT_TIMEOUT_MS = 60000;

function createGeminiClient(options = {}) {
  const apiKey = String(options.apiKey || '').trim();
  if (!apiKey) throw new TypeError('gemini_api_key_required');
  const fetchImpl = options.fetch || globalThis.fetch;
  if (typeof fetchImpl !== 'function') throw new TypeError('fetch_not_available');
  const timeoutMs = Number.isFinite(options.timeoutMs) ? options.timeoutMs : DEFAULT_TIMEOUT_MS;

  return Object.freeze({
    async listModels() {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl('https://generativelanguage.googleapis.com/v1beta/models', {
          method: 'GET', headers: { 'x-goog-api-key': apiKey }, signal: controller.signal
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          if (response.status === 401 || response.status === 403) throw new Error('gemini_key_rejected');
          if (response.status === 429) throw new Error('gemini_rate_limited');
          throw new Error(`gemini_http_${response.status}`);
        }
        return (data.models || []).map(item => ({ id: String(item.name || '').replace(/^models\\//, ''), displayName: item.displayName || '' })).filter(item => item.id);
      } catch (error) {
        if (error.name === 'AbortError') throw new Error('gemini_timeout');
        throw error;
      } finally { clearTimeout(timer); }
    },
    async generateContent(messages, model = DEFAULT_MODEL) {
      if (!Array.isArray(messages) || messages.length === 0) throw new TypeError('gemini_message_required');
      const modelId = String(model || DEFAULT_MODEL).trim();
      if (!/^[a-zA-Z0-9._-]{2,100}$/.test(modelId)) throw new TypeError('invalid_gemini_model');
      const boundedMessages = messages.slice(-21);
      const systemText = boundedMessages.filter(message => message.role === 'system').map(message => String(message.text || '').slice(0, 12000)).filter(Boolean).join('\n\n');
      const contents = boundedMessages.filter(message => message.role !== 'system').map(message => ({
        role: message.role === 'model' || message.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(message.text || '').slice(0, 12000) }]
      })).filter(item => item.parts[0].text.trim());
      if (!contents.length || contents[contents.length - 1].role !== 'user') throw new TypeError('gemini_user_message_required');

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify({ ...(systemText ? { systemInstruction: { parts: [{ text: systemText }] } } : {}), contents, generationConfig: { temperature: 0.3, maxOutputTokens: 4096 } }),
          signal: controller.signal
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          if (response.status === 400) throw new Error('gemini_bad_request');
          if (response.status === 401 || response.status === 403) throw new Error('gemini_key_rejected');
          if (response.status === 404) throw new Error('gemini_model_not_found');
          if (response.status === 429) throw new Error('gemini_rate_limited');
          throw new Error(`gemini_http_${response.status}`);
        }
        const text = (data.candidates?.[0]?.content?.parts || []).map(part => part.text || '').join('').trim();
        if (!text) throw new Error(data.promptFeedback?.blockReason ? 'gemini_prompt_blocked' : 'gemini_empty_response');
        return { text, model: data.modelVersion || modelId };
      } catch (error) {
        if (error.name === 'AbortError') throw new Error('gemini_timeout');
        throw error;
      } finally { clearTimeout(timer); }
    }
  });
}

module.exports = { DEFAULT_MODEL, createGeminiClient };
