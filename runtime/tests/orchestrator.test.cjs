'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { WorkspaceStore } = require('../workspace-store.cjs');
const { createCouncilOrchestrator } = require('../orchestrator.cjs');

async function createStore(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'council-orchestrator-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  return new WorkspaceStore(root);
}

test('council agents hand work to one another and persist every stage', async t => {
  const store = await createStore(t);
  const calls = [];
  const events = [];
  const orchestrator = createCouncilOrchestrator({
    store,
    onEvent: event => events.push(event),
    chat: async (messages, context) => {
      calls.push({ messages, context });
      return { text: 'گزارش ' + context.stage, model: context.model };
    }
  });
  const result = await orchestrator.run('ساخت قابلیت جدید', { model: 'omni/model-a' });
  assert.equal(result.status, 'completed');
  assert.equal(result.stageIndex, 5);
  assert.deepEqual(calls.map(call => call.context.stage), ['architect', 'builder', 'critic', 'builder_revision', 'synthesis']);
  assert.ok(calls[2].messages.some(message => message.content.includes('گزارش builder')));
  assert.ok(calls[3].messages.some(message => message.content.includes('گزارش critic')));
  assert.ok(events.some(event => event.type === 'agent_message' && event.payload.to === 'منتقد'));
  assert.ok(events.some(event => event.type === 'run_completed'));
  const persisted = await store.getRun('default', result.id);
  assert.equal(persisted.status, 'completed');
  assert.equal((await store.listEvents('default', { runId: result.id })).length, events.length);
  assert.match(await store.getMemory('default'), /Last run:/);
});

test('paused council run resumes at the failed stage with a different model', async t => {
  const store = await createStore(t);
  let failCritic = true;
  const calls = [];
  const orchestrator = createCouncilOrchestrator({
    store,
    chat: async (messages, context) => {
      calls.push(context);
      if (context.stage === 'critic' && failCritic) throw new Error('model_rate_limited');
      return { text: 'گزارش ' + context.stage, model: context.model };
    }
  });
  await assert.rejects(orchestrator.run('ادامه توسعه', { model: 'provider/model-old' }), /model_rate_limited/);
  const runs = await store.listRuns('default');
  const paused = runs[0];
  assert.equal(paused.status, 'paused');
  assert.equal(paused.stageIndex, 2);
  failCritic = false;
  const resumed = await orchestrator.resume(paused.id, { model: 'provider/model-new' });
  assert.equal(resumed.status, 'completed');
  assert.equal(resumed.agentModels.critic, 'provider/model-new');
  assert.ok(calls.filter(item => item.stage === 'architect').length === 1);
  assert.ok(calls.some(item => item.stage === 'builder_revision' && item.model === 'provider/model-new'));
});

test('provider selection persists across every council stage and resume', async t => {
  const store = await createStore(t);
  const calls = [];
  let failOnce = true;
  const orchestrator = createCouncilOrchestrator({
    store,
    chat: async (_messages, context) => {
      calls.push({ stage: context.stage, provider: context.provider, model: context.model });
      if (context.stage === 'critic' && failOnce) { failOnce = false; throw new Error('temporary_failure'); }
      return { text: 'report', model: context.model };
    }
  });
  await assert.rejects(orchestrator.run('local run', { provider: 'ollama', model: 'qwen2.5-coder:0.5b' }), /temporary_failure/);
  const paused = (await store.listRuns('default'))[0];
  assert.equal(paused.provider, 'ollama');
  assert.equal(paused.agentProviders.architect, 'ollama');
  const resumed = await orchestrator.resume(paused.id, { model: 'qwen2.5-coder:1.5b' });
  assert.equal(resumed.status, 'completed');
  assert.equal(resumed.provider, 'ollama');
  assert.ok(calls.filter(item => item.stage !== 'architect' && item.stage !== 'builder').every(item => item.provider === 'ollama'));
  assert.ok(calls.some(item => item.stage === 'builder_revision' && item.model === 'qwen2.5-coder:1.5b'));
});

test('council rejects blank tasks and missing models', async t => {
  const store = await createStore(t);
  const orchestrator = createCouncilOrchestrator({ store, chat: async () => ({ text: 'ok' }) });
  await assert.rejects(orchestrator.run(' '), /orchestrator_task_required/);
  await assert.rejects(orchestrator.run('task'), /orchestrator_model_required/);
});
