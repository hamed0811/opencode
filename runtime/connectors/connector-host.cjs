'use strict';

const crypto = require('node:crypto');

const RISKS = new Set(['read', 'write', 'send', 'publish', 'delete']);
const PENDING_KEY = 'connector-approvals:pending';
const AUDIT_KEY = 'connector-approvals:audit';

function createConnectorHost(options = {}) {
  const connectors = new Map();
  const pending = new Map();
  const vault = options.vault;
  const now = options.now || (() => Date.now());
  const approvalTtlMs = options.approvalTtlMs || 5 * 60 * 1000;
  const maxAuditEntries = options.maxAuditEntries || 300;
  let auditEntries = [];
  let initialized = null;
  let queue = Promise.resolve();

  if (!vault || typeof vault.get !== 'function' || typeof vault.set !== 'function' || typeof vault.delete !== 'function') {
    throw new TypeError('connector_vault_required');
  }

  async function initialize() {
    if (!initialized) {
      initialized = (async () => {
        const [savedPending, savedAudit] = await Promise.all([vault.get(PENDING_KEY), vault.get(AUDIT_KEY)]);
        if (Array.isArray(savedPending)) {
          for (const item of savedPending) {
            if (item && typeof item.requestId === 'string' && typeof item.connectorId === 'string' &&
                typeof item.operationId === 'string' && Number(item.expiresAt) > now()) {
              pending.set(item.requestId, item);
            }
          }
        }
        if (Array.isArray(savedAudit)) auditEntries = savedAudit.slice(-maxAuditEntries);
        await persistPending();
      })().catch(error => {
        initialized = null;
        throw error;
      });
    }
    return initialized;
  }

  function serialize(work) {
    const next = queue.catch(() => {}).then(work);
    queue = next;
    return next;
  }

  async function persistPending() {
    await vault.set(PENDING_KEY, [...pending.values()]);
  }

  async function recordAudit(entry) {
    const row = {
      id: crypto.randomUUID(), timestamp: now(),
      requestId: String(entry.requestId || ''),
      connectorId: String(entry.connectorId || ''),
      operationId: String(entry.operationId || ''),
      operation: String(entry.operation || entry.operationId || ''),
      risk: String(entry.risk || ''),
      status: String(entry.status || 'requested')
    };
    auditEntries.push(row);
    auditEntries = auditEntries.slice(-maxAuditEntries);
    await vault.set(AUDIT_KEY, auditEntries);
    return row;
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
    await initialize();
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
    await initialize();
    const entry = connectors.get(id);
    if (!entry) throw new Error('connector_not_found');
    const safeCredentials = await entry.implementation.validateCredentials(credentials);
    await vault.set(id, safeCredentials);
    return { connected: true };
  }

  async function disconnect(id) {
    await initialize();
    const entry = connectors.get(id);
    if (!entry) throw new Error('connector_not_found');
    await vault.delete(id);
    const removed = [];
    for (const [requestId, request] of pending) {
      if (request.connectorId === id) {
        pending.delete(requestId);
        removed.push(request);
      }
    }
    await serialize(async () => {
      await persistPending();
      for (const request of removed) await recordAudit({ ...request, operation: request.operationName, status: 'cancelled_on_disconnect' });
    });
    return { connected: false };
  }

  async function status(id) {
    await initialize();
    const entry = connectors.get(id);
    if (!entry) throw new Error('connector_not_found');
    const credentials = await vault.get(id);
    if (!credentials) return { connected: false, healthy: false };
    const health = await entry.implementation.healthCheck(credentials);
    return { connected: true, ...health };
  }

  async function execute(id, operationId, input = {}) {
    await initialize();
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
      const request = {
        requestId, connectorId: id, operationId,
        operationName: operation.name || operationId,
        risk: operation.risk, input: cleanInput,
        createdAt: now(), expiresAt: now() + approvalTtlMs
      };
      await serialize(async () => {
        pending.set(requestId, request);
        await persistPending();
        await recordAudit({ ...request, operation: request.operationName, status: 'requested' });
      });
      return { requiresApproval: true, requestId, connectorId: id, operation: operation.name || operationId, risk: operation.risk, expiresAt: request.expiresAt };
    }
    const handler = entry.implementation.operations[operationId];
    if (typeof handler !== 'function') throw new Error('operation_not_implemented');
    return handler(cleanInput, credentials);
  }

  async function listPending() {
    await initialize();
    const current = now();
    let changed = false;
    for (const [id, request] of pending) {
      if (request.expiresAt <= current) {
        pending.delete(id);
        changed = true;
        await recordAudit({ ...request, operation: request.operationName, status: 'expired' });
      }
    }
    if (changed) await serialize(persistPending);
    return [...pending.values()].map(request => ({
      requestId: request.requestId, connectorId: request.connectorId, operationId: request.operationId,
      operation: request.operationName, risk: request.risk,
      createdAt: request.createdAt, expiresAt: request.expiresAt,
      details: connectors.get(request.connectorId)?.implementation.describeApproval?.(request.operationId, request.input) || {}
    }));
  }

  async function listAudit(limit = 100) {
    await initialize();
    const count = Math.max(1, Math.min(Number(limit) || 100, maxAuditEntries));
    return auditEntries.slice(-count).reverse().map(item => ({ ...item }));
  }

  async function approve(requestId) {
    await initialize();
    const request = pending.get(requestId);
    if (!request) throw new Error('approval_request_not_found_or_expired');
    if (request.expiresAt <= now()) {
      pending.delete(requestId);
      await serialize(async () => {
        await persistPending();
        await recordAudit({ ...request, operation: request.operationName, status: 'expired' });
      });
      throw new Error('approval_request_expired');
    }
    pending.delete(requestId);
    await serialize(async () => {
      await persistPending();
      await recordAudit({ ...request, operation: request.operationName, status: 'approved' });
    });
    try {
      const entry = connectors.get(request.connectorId);
      if (!entry) throw new Error('connector_not_found');
      const credentials = await vault.get(request.connectorId);
      if (!credentials) throw new Error('connector_not_connected');
      const handler = entry.implementation.operations[request.operationId];
      if (typeof handler !== 'function') throw new Error('operation_not_implemented');
      const result = await handler(request.input, credentials);
      await recordAudit({ ...request, operation: request.operationName, status: 'executed' });
      return { approved: true, result };
    } catch (error) {
      await recordAudit({ ...request, operation: request.operationName, status: 'execution_failed' });
      throw error;
    }
  }

  async function deny(requestId) {
    await initialize();
    const request = pending.get(requestId);
    if (!request || !pending.delete(requestId)) throw new Error('approval_request_not_found_or_expired');
    await serialize(async () => {
      await persistPending();
      await recordAudit({ ...request, operation: request.operationName, status: 'denied' });
    });
    return { denied: true };
  }

  return Object.freeze({ register, list, connect, disconnect, status, execute, listPending, listAudit, approve, deny });
}

module.exports = { createConnectorHost };
