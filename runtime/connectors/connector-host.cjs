'use strict';

const crypto = require('node:crypto');

const RISKS = new Set(['read', 'write', 'send', 'publish', 'delete']);

function createConnectorHost(options = {}) {
  const connectors = new Map();
  const pending = new Map();
  const vault = options.vault;
  const now = options.now || (() => Date.now());
  const approvalTtlMs = options.approvalTtlMs || 5 * 60 * 1000;
  if (!vault || typeof vault.get !== 'function' || typeof vault.set !== 'function' || typeof vault.delete !== 'function') {
    throw new TypeError('connector_vault_required');
  }

  function register(manifest, implementation) {
    if (!manifest || !/^[a-z0-9][a-z0-9-]{1,63}$/.test(manifest.id || '') || !Array.isArray(manifest.operations)) {
      throw new TypeError('invalid_connector_manifest');
    }
    if (!implementation || typeof implementation.healthCheck !== 'function' || !implementation.operations) {
      throw new TypeError('connector_implementation_required');
    }
    const ids = new Set();
    for (const op of manifest.operations) {
      if (!op || !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(op.id || '') || !RISKS.has(op.risk) || ids.has(op.id)) {
        throw new TypeError('invalid_connector_operation');
      }
      ids.add(op.id);
    }
    if (connectors.has(manifest.id)) throw new Error('connector_already_registered');
    connectors.set(manifest.id, { manifest: Object.freeze({ ...manifest, operations: manifest.operations.map(op => Object.freeze({ ...op })) }), implementation });
  }

  async function list() {
    const items = [];
    for (const { manifest } of connectors.values()) items.push({
      id: manifest.id, name: manifest.name, version: manifest.version,
      description: manifest.description || '', capabilities: [...(manifest.capabilities || [])],
      operations: manifest.operations.map(op => ({ ...op })),
      connected: Boolean(await vault.get(manifest.id))
    });
    return items;
  }

  async function connect(id, credentials) {
    const entry = connectors.get(id);
    if (!entry) throw new Error('connector_not_found');
    const safeCredentials = await entry.implementation.validateCredentials(credentials);
    await vault.set(id, safeCredentials);
    return { connected: true };
  }

  async function disconnect(id) {
    if (!connectors.has(id)) throw new Error('connector_not_found');
    await vault.delete(id);
    for (const [requestId, request] of pending) if (request.connectorId === id) pending.delete(requestId);
    return { connected: false };
  }

  async function status(id) {
    const entry = connectors.get(id);
    if (!entry) throw new Error('connector_not_found');
    const credentials = await vault.get(id);
    if (!credentials) return { connected: false, healthy: false };
    const health = await entry.implementation.healthCheck(credentials);
    return { connected: true, ...health };
  }

  async function execute(id, operationId, input = {}) {
    const entry = connectors.get(id);
    if (!entry) throw new Error('connector_not_found');
    const operation = entry.manifest.operations.find(item => item.id === operationId);
    if (!operation) throw new Error('operation_not_found');
    const credentials = await vault.get(id);
    if (!credentials) throw new Error('connector_not_connected');
    const cleanInput = entry.implementation.validateInput
      ? entry.implementation.validateInput(operationId, input)
      : input;
    if (operation.risk !== 'read') {
      const requestId = crypto.randomUUID();
      pending.set(requestId, {
        requestId, connectorId: id, operationId, operationName: operation.name || operationId, risk: operation.risk,
        input: cleanInput, createdAt: now(), expiresAt: now() + approvalTtlMs
      });
      return { requiresApproval: true, requestId, connectorId: id, operation: operation.name || operationId, risk: operation.risk, expiresAt: now() + approvalTtlMs };
    }
    const handler = entry.implementation.operations[operationId];
    if (typeof handler !== 'function') throw new Error('operation_not_implemented');
    return handler(cleanInput, credentials);
  }

  async function listPending() {
    const current = now();
    for (const [id, request] of pending) if (request.expiresAt <= current) pending.delete(id);
    return [...pending.values()].map(request => ({
      requestId: request.requestId, connectorId: request.connectorId, operationId: request.operationId,
      operation: request.operationName, risk: request.risk, createdAt: request.createdAt, expiresAt: request.expiresAt,
      details: connectors.get(request.connectorId)?.implementation.describeApproval?.(request.operationId, request.input) || {}
    }));
  }

  async function approve(requestId) {
    const request = pending.get(requestId);
    if (!request) throw new Error('approval_request_not_found_or_expired');
    if (request.expiresAt <= now()) { pending.delete(requestId); throw new Error('approval_request_expired'); }
    pending.delete(requestId);
    const entry = connectors.get(request.connectorId);
    const credentials = await vault.get(request.connectorId);
    if (!credentials) throw new Error('connector_not_connected');
    const handler = entry.implementation.operations[request.operationId];
    if (typeof handler !== 'function') throw new Error('operation_not_implemented');
    const result = await handler(request.input, credentials);
    return { approved: true, result };
  }

  async function deny(requestId) {
    if (!pending.delete(requestId)) throw new Error('approval_request_not_found_or_expired');
    return { denied: true };
  }

  return Object.freeze({ register, list, connect, disconnect, status, execute, listPending, approve, deny });
}

module.exports = { createConnectorHost };
