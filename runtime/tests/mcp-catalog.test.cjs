'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  services,
  getMcpService,
  getMcpConnectorId,
  createMcpConnectorManifest
} = require('../connectors/mcp-catalog.cjs');

test('MCP app catalogue has unique service IDs and valid category data', () => {
  assert.ok(services.length >= 15);
  assert.equal(new Set(services.map(item => item.id)).size, services.length);
  for (const item of services) {
    assert.match(item.id, /^[a-z0-9][a-z0-9-]{1,63}$/);
    assert.ok(item.name.length > 1);
    assert.ok(item.description.length > 5);
  }
});

test('catalogue can find known services and rejects unknown services', () => {
  assert.equal(getMcpService('gmail')?.name, 'Gmail');
  assert.equal(getMcpService('google-drive')?.category, 'files');
  assert.equal(getMcpService('not-a-service'), null);
  assert.equal(getMcpConnectorId('gmail'), 'mcp-gmail');
  assert.throws(() => getMcpConnectorId('not-a-service'), /mcp_catalog_service_not_found/);
});

test('each catalog service produces a connector manifest with approval for tool calls', () => {
  const manifest = createMcpConnectorManifest('github');
  assert.equal(manifest.id, 'mcp-github');
  assert.equal(manifest.name, 'GitHub');
  assert.deepEqual(manifest.operations.map(item => item.risk), ['read', 'write']);
  assert.throws(() => createMcpConnectorManifest('missing'), /mcp_catalog_service_not_found/);
});
