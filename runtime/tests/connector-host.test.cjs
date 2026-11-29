'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createConnectorHost } = require('../connectors/connector-host.cjs');

function makeVault() {
  const values = new Map();
  return { get: async id => values.get(id) || null, set: async (id, value) => values.set(id, value), delete: async id => values.delete(id) };
}
test('connector host validates and executes read operations', async () => {
  const host = createConnectorHost({ vault: makeVault() });
  host.register({ id: 'sample', name: 'Sample', version: '1', operations: [{ id: 'read', risk: 'read' }] }, {
    validateCredentials: value => ({ token: value.token }),
    healthCheck: async () => ({ healthy: true }),
    operations: { read: async (_input, credentials) => ({ tokenPresent: Boolean(credentials.token) }) }
  });
  assert.equal((await host.list())[0].connected, false);
  await host.connect('sample', { token: 'secret' });
  assert.deepEqual(await host.execute('sample', 'read'), { tokenPresent: true });
  assert.equal((await host.status('sample')).healthy, true);
});
test('connector host requires a one-time human approval for publish actions', async () => {
  const host = createConnectorHost({ vault: makeVault() });
  let calls = 0;
  host.register({ id: 'sample', name: 'Sample', version: '1', operations: [{ id: 'publish', risk: 'publish', name: 'Publish post' }] }, {
    validateCredentials: value => value,
    healthCheck: async () => ({ healthy: true }),
    operations: { publish: async input => { calls += 1; return { posted: input.text }; } }
  });
  await host.connect('sample', { token: 'x' });
  const queued = await host.execute('sample', 'publish', { text: 'hello' });
  assert.equal(queued.requiresApproval, true);
  assert.equal(calls, 0);
  assert.equal((await host.listPending())[0].risk, 'publish');
  const approved = await host.approve(queued.requestId);
  assert.deepEqual(approved.result, { posted: 'hello' });
  assert.equal(calls, 1);
  await assert.rejects(host.approve(queued.requestId), /approval_request_not_found_or_expired/);
});
test('connector host rejects unregistered and expired approvals', async () => {
  let time = 100;
  const host = createConnectorHost({ vault: makeVault(), now: () => time, approvalTtlMs: 10 });
  host.register({ id: 'sample', name: 'Sample', version: '1', operations: [{ id: 'write', risk: 'write' }] }, {
    validateCredentials: value => value, healthCheck: async () => ({ healthy: true }), operations: { write: async () => ({ ok: true }) }
  });
  await assert.rejects(host.connect('missing', {}), /connector_not_found/);
  await host.connect('sample', { token: 'x' });
  const queued = await host.execute('sample', 'write', {});
  time = 111;
  await assert.rejects(host.approve(queued.requestId), /approval_request_expired/);
});
