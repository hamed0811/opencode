'use strict';

const dns = require('node:dns').promises;
const net = require('node:net');

const DEFAULT_PROTOCOL_VERSION = '2025-03-26';

function isPrivateAddress(address) {
  const family = net.isIP(address);
  if (family === 4) {
    const parts = address.split('.').map(Number);
    return parts[0] === 0 || parts[0] === 10 || parts[0] === 127 ||
      (parts[0] === 169 && parts[1] === 254) ||
      (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
      (parts[0] === 192 && parts[1] === 168) ||
      (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) ||
      parts[0] >= 224;
  }
  if (family === 6) {
    const value = address.toLowerCase();
    return value === '::1' || value === '::' || value.startsWith('fc') ||
      value.startsWith('fd') || value.startsWith('fe80:') || value.startsWith('ff') || value.startsWith('::ffff:');
  }
  return true;
}

function createMcpHttpConnector(options = {}) {
  const fetchImpl = options.fetch || globalThis.fetch;
  const lookup = options.lookup || dns.lookup;
  const timeoutMs = options.timeoutMs || 25000;
  const sessions = new Map();
  let nextId = 1;

  async function validateServerUrl(value) {
    let url;
    try { url = new URL(String(value || '')); } catch { throw new Error('mcp_server_url_invalid'); }
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
        (url.port && url.port !== '443') || net.isIP(url.hostname) ||
        url.hostname === 'localhost' || url.hostname.endsWith('.local')) {
      throw new Error('mcp_server_url_not_allowed');
    }
    const records = await lookup(url.hostname, { all: true, verbatim: true });
    if (!records.length || records.some(record => isPrivateAddress(record.address))) throw new Error('mcp_server_resolves_to_private_address');
    return url;
  }

  async function post(credentials, payload, sessionId) {
    const headers = { accept: 'application/json, text/event-stream', 'content-type': 'application/json' };
    if (credentials.token) headers.authorization = 'Bearer ' + credentials.token;
    if (sessionId) { headers['mcp-session-id'] = sessionId; headers['mcp-protocol-version'] = DEFAULT_PROTOCOL_VERSION; }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(credentials.serverUrl, {
        method: 'POST', headers, body: JSON.stringify(payload), signal: controller.signal, redirect: 'error'
      });
      if (response.status === 401 || response.status === 403) throw new Error('mcp_authentication_failed');
      if (response.status === 404 || response.status === 405) throw new Error('mcp_http_transport_not_supported');
      if (response.status === 429) throw new Error('mcp_rate_limited');
      if (!response.ok) throw new Error('mcp_http_' + response.status);
      const returnedSession = response.headers?.get?.('mcp-session-id') || sessionId || null;
      if (response.status === 202 || response.status === 204) return { result: null, sessionId: returnedSession };
      const type = response.headers?.get?.('content-type') || '';
      if (type.includes('text/event-stream')) {
        const raw = await response.text();
        const data = raw.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5).trim()).filter(Boolean).pop();
        if (!data) return { result: null, sessionId: returnedSession };
        return { result: JSON.parse(data), sessionId: returnedSession };
      }
      return { result: await response.json(), sessionId: returnedSession };
    } catch (error) {
      if (error.name === 'AbortError') throw new Error('mcp_request_timeout');
      throw error;
    } finally { clearTimeout(timer); }
  }

  async function rpc(credentials, method, params = {}) {
    let session = sessions.get(credentials.serverUrl);
    if (!session) {
      const initialized = await post(credentials, {
        jsonrpc: '2.0', id: nextId++, method: 'initialize',
        params: {
          protocolVersion: DEFAULT_PROTOCOL_VERSION,
          capabilities: {},
          clientInfo: { name: 'Council Room', version: '0.1.0' }
        }
      });
      if (initialized.error || initialized.result?.error) throw new Error('mcp_initialize_failed');
      session = { sessionId: initialized.sessionId };
      sessions.set(credentials.serverUrl, session);
      await post(credentials, { jsonrpc: '2.0', method: 'notifications/initialized' }, session.sessionId);
    }
    const response = await post(credentials, { jsonrpc: '2.0', id: nextId++, method, params }, session.sessionId);
    const envelope = response.result;
    if (envelope?.error) throw new Error('mcp_tool_error');
    return envelope?.result ?? envelope;
  }

  return {
    async validateCredentials(credentials) {
      const url = await validateServerUrl(credentials?.serverUrl);
      const token = String(credentials?.token || '').trim();
      if (token.length > 4096) throw new Error('mcp_token_invalid');
      return { serverUrl: url.toString(), token };
    },
    validateInput(operationId, input = {}) {
      if (operationId === 'call_tool') {
        const name = String(input.name || '');
        if (!/^[a-zA-Z0-9_.-]{1,128}$/.test(name)) throw new Error('mcp_tool_name_invalid');
        const args = input.arguments && typeof input.arguments === 'object' && !Array.isArray(input.arguments) ? input.arguments : {};
        if (Buffer.byteLength(JSON.stringify(args), 'utf8') > 32768) throw new Error('mcp_tool_arguments_too_large');
        return { name, arguments: args };
      }
      return {};
    },
    describeApproval(operationId, input) {
      if (operationId === 'call_tool') return { toolName: input.name, argumentKeys: Object.keys(input.arguments || {}).slice(0, 20) };
      return {};
    },
    async healthCheck(credentials) {
      try {
        const result = await rpc(credentials, 'tools/list');
        return { healthy: true, toolCount: Array.isArray(result?.tools) ? result.tools.length : 0 };
      } catch (error) { return { healthy: false, error: error.message }; }
    },
    operations: {
      async list_tools(_input, credentials) { return rpc(credentials, 'tools/list'); },
      async call_tool(input, credentials) { return rpc(credentials, 'tools/call', { name: input.name, arguments: input.arguments }); }
    }
  };
}

const manifest = Object.freeze({
  id: 'mcp-server', name: 'MCP Server', version: '1.0.0',
  description: 'Connect an HTTPS Model Context Protocol server and discover its tools',
  capabilities: ['mcp:tools:list', 'mcp:tools:call'],
  operations: [
    { id: 'list_tools', name: 'فهرست ابزارها', risk: 'read' },
    { id: 'call_tool', name: 'اجرای ابزار MCP', risk: 'write' }
  ]
});
module.exports = { manifest, createMcpHttpConnector, isPrivateAddress, DEFAULT_PROTOCOL_VERSION };
