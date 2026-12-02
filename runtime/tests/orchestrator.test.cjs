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

test('council accepts configured CLI defaults and requires models for endpoint providers', async t => {
  const store = await createStore(t);
  const calls = [];
  const orchestrator = createCouncilOrchestrator({ store, chat: async (_messages, context) => { calls.push(context); return { text: 'ok' }; } });
  await assert.rejects(orchestrator.run(' '), /orchestrator_task_required/);
  const local = await orchestrator.run('local OpenCode task', { provider: 'opencode-local' });
  assert.equal(local.status, 'completed');
  assert.equal(local.model, '');
  assert.ok(calls.every(call => call.provider === 'opencode-local'));
  await assert.rejects(orchestrator.run('remote task', { provider: 'omniroute' }), /orchestrator_model_required/);
  await assert.rejects(orchestrator.run('local endpoint task', { provider: 'local:lm-studio' }), /orchestrator_model_required/);
});

test('council accepts provider IDs for detected coding agent CLIs', async t => {
  const store = await createStore(t);
  const orchestrator = createCouncilOrchestrator({ store, chat: async (_messages, context) => ({ text: context.provider }) });
  const result = await orchestrator.run('Claude CLI task', { provider: 'agent-cli:claude' });
  assert.equal(result.status, 'completed');
  assert.equal(result.provider, 'agent-cli:claude');
});


test('selected user agents join a mission as specialist stages', async t => {
  const store = await createStore(t);
  const calls = [];
  const orchestrator = createCouncilOrchestrator({
    store,
    chat: async (messages, context) => {
      calls.push({ messages, context });
      return { text: 'گزارش ' + context.stage, model: context.model };
    }
  });
  const result = await orchestrator.run('تحلیل سامانه', {
    model: 'provider/model',
    agents: [{ id: 'agent-data', name: 'تحلیل‌گر داده', role: 'کیفیت داده و شاخص‌ها' }]
  });
  assert.equal(result.status, 'completed');
  assert.deepEqual(calls.map(item => item.context.stage), ['architect', 'builder', 'critic', 'builder_revision', 'custom_agent-data', 'synthesis']);
  assert.ok(calls[4].messages.some(message => message.content.includes('کیفیت داده و شاخص‌ها')));
  assert.equal(result.customAgents[0].id, 'agent-data');
});

test('active council work can pause and then resume from the interrupted stage', async t => {
  const store = await createStore(t);
  let firstArchitectAttempt = true;
  let signalStarted;
  const requestStarted = new Promise(resolve => { signalStarted = resolve; });
  const orchestrator = createCouncilOrchestrator({
    store,
    chat: async (_messages, context) => {
      if (context.stage === 'architect' && firstArchitectAttempt) {
        firstArchitectAttempt = false;
        signalStarted(context.signal);
        await new Promise((resolve, reject) => {
          const abort = () => reject(new Error('request_aborted'));
          if (context.signal.aborted) abort();
          else context.signal.addEventListener('abort', abort, { once: true });
        });
      }
      return { text: 'ok ' + context.stage, model: context.model };
    }
  });

  const running = orchestrator.run('pause this', { model: 'provider/model' });
  const signal = await requestStarted;
  const runId = orchestrator.activeRunIds()[0];
  assert.ok(runId);
  assert.equal(signal.aborted, false);
  assert.equal(orchestrator.pause(runId), true);

  const paused = await running;
  assert.equal(paused.status, 'paused');
  assert.equal(paused.stageIndex, 0);
  const resumed = await orchestrator.resume(runId, { model: 'provider/model' });
  assert.equal(resumed.status, 'completed');
});

test('active council work can be cancelled and cannot be resumed', async t => {
  const store = await createStore(t);
  let signalStarted;
  const requestStarted = new Promise(resolve => { signalStarted = resolve; });
  const orchestrator = createCouncilOrchestrator({
    store,
    chat: async (_messages, context) => {
      signalStarted(context.signal);
      await new Promise((resolve, reject) => {
        const abort = () => reject(new Error('request_aborted'));
        if (context.signal.aborted) abort();
        else context.signal.addEventListener('abort', abort, { once: true });
      });
      return { text: 'unreachable', model: context.model };
    }
  });

  const running = orchestrator.run('cancel this', { model: 'provider/model' });
  const signal = await requestStarted;
  const runId = orchestrator.activeRunIds()[0];
  assert.ok(runId);
  assert.equal(signal.aborted, false);
  assert.equal(orchestrator.cancel(runId), true);

  const cancelled = await running;
  assert.equal(cancelled.status, 'cancelled');
  await assert.rejects(orchestrator.resume(runId, { model: 'provider/model' }), /run_cancelled_not_resumable/);
});


test('selected workflow skills are included in every stage and saved with the mission', async t => {
  const store = await createStore(t);
  const captured = [];
  const skills = [{ id: 'software-engineer', name: 'Software Engineering' }];
  const orchestrator = createCouncilOrchestrator({
    store,
    chat: async (messages, context) => {
      captured.push({ messages, context });
      return { text: 'stage complete', model: context.model };
    }
  });
  const result = await orchestrator.run('Build a feature', {
    provider: 'opencode-local',
    skillInstructions: 'WORKFLOW SKILL MARKER: inspect, plan, implement and test.',
    selectedSkills: skills
  });
  assert.equal(result.status, 'completed');
  assert.deepEqual(result.selectedSkills, skills);
  assert.ok(captured.every(call => call.messages[0].content.includes('WORKFLOW SKILL MARKER')));
  const created = (await store.listEvents('default', { runId: result.id })).find(event => event.type === 'run_created');
  assert.deepEqual(created.payload.selectedSkills, skills);
});
