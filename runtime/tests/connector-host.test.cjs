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


test('approval requests and audit history survive connector host restart', async () => {
  const vault = makeVault();
  const manifest = { id: 'sample', name: 'Sample', version: '1', operations: [{ id: 'publish', risk: 'publish', name: 'Publish post' }] };
  const implementation = {
    validateCredentials: value => value,
    healthCheck: async () => ({ healthy: true }),
    operations: { publish: async input => ({ posted: input.text }) }
  };
  const first = createConnectorHost({ vault });
  first.register(manifest, implementation);
  await first.connect('sample', { token: 'encrypted-by-vault' });
  const queued = await first.execute('sample', 'publish', { text: 'persist me' });
  assert.equal((await first.listPending()).length, 1);

  const second = createConnectorHost({ vault });
  second.register(manifest, implementation);
  assert.equal((await second.listPending())[0].requestId, queued.requestId);
  const denied = await second.deny(queued.requestId);
  assert.equal(denied.denied, true);
  const audit = await second.listAudit();
  assert.ok(audit.some(row => row.status === 'requested'));
  assert.ok(audit.some(row => row.status === 'denied'));
  assert.equal(audit.some(row => JSON.stringify(row).includes('persist me')), false);
});
