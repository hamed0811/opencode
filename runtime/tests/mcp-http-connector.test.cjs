'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMcpHttpConnector, isPrivateAddress } = require('../connectors/mcp-http.cjs');

test('MCP connector rejects insecure and private server destinations', async () => {
  const connector = createMcpHttpConnector({ lookup: async () => [{ address: '127.0.0.1', family: 4 }] });
  await assert.rejects(connector.validateCredentials({ serverUrl: 'http://example.com/mcp' }), /mcp_server_url_not_allowed/);
  await assert.rejects(connector.validateCredentials({ serverUrl: 'https://mcp.example.com/mcp' }), /mcp_server_resolves_to_private_address/);
  assert.equal(isPrivateAddress('10.0.0.5'), true);
  assert.equal(isPrivateAddress('8.8.8.8'), false);
  assert.equal(isPrivateAddress('fd00::1'), true);
});

test('MCP connector initializes a session and lists tools', async () => {
  const calls = [];
  const connector = createMcpHttpConnector({
    lookup: async () => [{ address: '93.184.216.34', family: 4 }],
    fetch: async (_url, options) => {
      const body = JSON.parse(options.body);
      calls.push({ body, headers: options.headers });
      if (body.method === 'initialize') {
        return { ok: true, status: 200, headers: { get: name => name === 'mcp-session-id' ? 'session-1' : 'application/json' }, json: async () => ({ jsonrpc: '2.0', id: body.id, result: { protocolVersion: '2025-03-26' } }) };
      }
      if (body.method === 'notifications/initialized') {
        return { ok: true, status: 202, headers: { get: () => 'session-1' } };
      }
      return { ok: true, status: 200, headers: { get: name => name === 'content-type' ? 'application/json' : 'session-1' }, json: async () => ({ jsonrpc: '2.0', id: body.id, result: { tools: [{ name: 'search' }] } }) };
    }
  });
  const credentials = await connector.validateCredentials({ serverUrl: 'https://mcp.example.com/mcp', token: 'test-token' });
  const result = await connector.operations.list_tools({}, credentials);
  assert.equal(result.tools[0].name, 'search');
  assert.equal(calls.length, 3);
  assert.equal(calls[0].body.method, 'initialize');
  assert.equal(calls[1].body.method, 'notifications/initialized');
  assert.equal(calls[2].headers['mcp-session-id'], 'session-1');
  assert.equal(calls[2].headers.authorization, 'Bearer test-token');
});

test('MCP tool calls validate input before execution', () => {
  const connector = createMcpHttpConnector({ lookup: async () => [{ address: '93.184.216.34', family: 4 }] });
  assert.throws(() => connector.validateInput('call_tool', { name: '../secret', arguments: {} }), /mcp_tool_name_invalid/);
  assert.throws(() => connector.validateInput('call_tool', { name: 'search', arguments: { data: 'x'.repeat(40000) } }), /mcp_tool_arguments_too_large/);
  assert.deepEqual(connector.validateInput('call_tool', { name: 'search', arguments: { query: 'hello' } }), { name: 'search', arguments: { query: 'hello' } });
});
