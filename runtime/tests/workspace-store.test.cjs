'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { WorkspaceStore } = require('../workspace-store.cjs');

test('workspace store persists runs, events and project memory with secret redaction', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'council-workspace-'));
  try {
    const store = new WorkspaceStore(root);
    const run = { id: 'run_001', projectId: 'default', status: 'paused', task: 'use key sk-12345678901234567890', stageIndex: 1, createdAt: 1 };
    await store.saveRun('default', run);
    const loaded = await store.getRun('default', 'run_001');
    assert.match(loaded.task, /REDACTED_API_KEY/);
    await store.appendEvent('default', { runId: 'run_001', type: 'agent_message', timestamp: 2, payload: { text: 'Bearer abcdefghijklmnop12345' } });
    const events = await store.listEvents('default', { runId: 'run_001' });
    assert.match(events[0].payload.text, /REDACTED/);
    await store.saveMemory('default', 'Project key: sk-12345678901234567890');
    assert.match(await store.getMemory('default'), /REDACTED_API_KEY/);
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});

test('workspace store marks active runs as paused after an app restart', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'council-recovery-'));
  try {
    const store = new WorkspaceStore(root);
    await store.saveRun('default', { id: 'active_run', projectId: 'default', status: 'running', task: 'continue', stageIndex: 2, createdAt: 1 });
    const recovered = await store.recoverInterruptedRuns('default');
    assert.deepEqual(recovered, ['active_run']);
    const run = await store.getRun('default', 'active_run');
    assert.equal(run.status, 'paused');
    assert.equal(run.stageIndex, 2);
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});

test('workspace store creates and lists independent named projects', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'council-projects-'));
  try {
    const store = new WorkspaceStore(root);
    const first = await store.createProject('سامانه بودجه');
    const second = await store.createProject('Arina');
    assert.match(first.id, /^p_[a-f0-9]{20}$/);
    assert.notEqual(first.id, second.id);
    const projects = await store.listProjects();
    assert.ok(projects.some(project => project.id === 'default'));
    assert.equal(projects.find(project => project.id === first.id).name, 'سامانه بودجه');
    await assert.rejects(() => store.createProject('Arina'), /workspace_project_name_exists/);
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});

test('runs, events and memory stay isolated between projects', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'council-project-isolation-'));
  try {
    const store = new WorkspaceStore(root);
    const alpha = await store.createProject('Alpha');
    const beta = await store.createProject('Beta');
    await store.saveRun(alpha.id, { id: 'run_alpha', projectId: alpha.id, status: 'completed', task: 'alpha task', createdAt: 1 });
    await store.appendEvent(alpha.id, { runId: 'run_alpha', type: 'agent_message', payload: { text: 'alpha event' } });
    await store.saveMemory(alpha.id, 'alpha memory');
    assert.equal((await store.listRuns(alpha.id)).length, 1);
    assert.equal((await store.listRuns(beta.id)).length, 0);
    assert.equal((await store.listEvents(beta.id)).length, 0);
    assert.equal(await store.getMemory(beta.id), '');
    assert.match(await store.getMemory(alpha.id), /alpha memory/);
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});
