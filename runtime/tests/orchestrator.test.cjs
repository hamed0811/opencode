'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createCouncilOrchestrator } = require('../orchestrator.cjs');

test('council runs specialist agents in parallel and synthesizes a final answer', async () => {
  let active = 0;
  let maximum = 0;
  const orchestrator = createCouncilOrchestrator({
    concurrency: 3,
    chat: async (messages, context) => {
      active += 1; maximum = Math.max(maximum, active);
      await new Promise(resolve => setTimeout(resolve, 5));
      active -= 1;
      if (context.agentId === 'orchestrator') return { text: 'نتیجه نهایی شورا' };
      return { text: 'گزارش ' + context.agentId };
    }
  });
  const result = await orchestrator.run('یک قابلیت جدید طراحی کن');
  assert.equal(result.agents.length, 3);
  assert.equal(result.final, 'نتیجه نهایی شورا');
  assert.ok(maximum >= 2);
  assert.equal(result.events.at(-1).type, 'run_completed');
});
test('council validates tasks and reports provider failures', async () => {
  const orchestrator = createCouncilOrchestrator({ chat: async () => { throw new Error('provider_offline'); } });
  await assert.rejects(orchestrator.run(' '), /orchestrator_task_required/);
  await assert.rejects(orchestrator.run('task'), /provider_offline/);
});
