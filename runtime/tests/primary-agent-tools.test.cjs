'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createPrimaryAgentTools,
  parseToolCall,
  runPrimaryAssistantTurn
} = require('../primary-agent-tools.cjs');

test('primary agent tool calls require one exact JSON tag', () => {
  const parsed = parseToolCall('قبل <tom_tool_call>{"name":"get_windows_info","arguments":{}}</tom_tool_call> بعد');
  assert.equal(parsed.name, 'get_windows_info');
  assert.deepEqual(parsed.arguments, {});
  assert.equal(parsed.responseText.trim(), 'قبل  بعد');
  assert.equal(parseToolCall('پاسخ عادی'), null);
  assert.throws(() => parseToolCall('<tom_tool_call>{bad}</tom_tool_call>'), /primary_tool_call_json_invalid/);
  assert.throws(() => parseToolCall(
    '<tom_tool_call>{"name":"get_windows_info","arguments":{}}</tom_tool_call>' +
    '<tom_tool_call>{"name":"list_windows_processes","arguments":{}}</tom_tool_call>'
  ), /primary_tool_call_multiple_not_allowed/);
});

test('primary assistant executes a tool and sends its result back to the model', async () => {
  const calls = [];
  const chatResponses = [
    { text: '<tom_tool_call>{"name":"get_agent_status","arguments":{}}</tom_tool_call>', model: 'test-model' },
    { text: 'یک اجرای فعال وجود ندارد.', model: 'test-model' }
  ];
  const tools = {
    execute: async name => {
      calls.push(name);
      return { active: false, runs: [] };
    }
  };
  const result = await runPrimaryAssistantTurn({
    messages: [{ role: 'user', content: 'وضعیت ایجنت‌ها چیست؟' }],
    tools,
    chat: async messages => {
      calls.push(messages[messages.length - 1].content);
      return chatResponses.shift();
    }
  });
  assert.equal(result.text, 'یک اجرای فعال وجود ندارد.');
  assert.deepEqual(result.toolCalls, [{ name: 'get_agent_status', status: 'completed' }]);
  assert.ok(calls.includes('get_agent_status'));
  assert.ok(calls.some(item => typeof item === 'string' && item.includes('"active":false')));
});

test('delegation accepts only user-created agents supplied to the primary agent', async () => {
  let delegated;
  const tools = createPrimaryAgentTools({
    windows: { execute: async () => ({ ok: true }) },
    availableAgents: [{ id: 'agent-data', name: 'تحلیل‌گر داده', role: 'بررسی کیفیت داده' }],
    delegateTask: async value => {
      delegated = value;
      return { id: 'run-1', status: 'completed', stageIndex: 6, stages: [{}, {}, {}, {}, {}, {}], final: 'گزارش نهایی' };
    }
  });
  const result = await tools.execute('delegate_task', {
    task: 'بررسی داده‌ها',
    agentIds: ['agent-data']
  });
  assert.equal(delegated.task, 'بررسی داده‌ها');
  assert.deepEqual(delegated.agents, [{
    id: 'agent-data', name: 'تحلیل‌گر داده', role: 'بررسی کیفیت داده'
  }]);
  assert.equal(result.runId, 'run-1');
  assert.equal(result.status, 'completed');
  await assert.rejects(
    tools.execute('delegate_task', { task: 'کار', agentIds: ['agent-unknown'] }),
    /agent_not_available/
  );
  await assert.rejects(
    tools.execute('run_shell', {}),
    /primary_tool_not_allowed/
  );
});

test('custom agents only receive explicitly exposed actions from the primary runtime', async () => {
  const called = [];
  const tools = createPrimaryAgentTools({
    windows: { execute: async action => { called.push(action); return { ok: true }; } },
    availableAgents: []
  });
  await tools.execute('get_windows_info', {});
  assert.deepEqual(called, ['get_windows_info']);
});

test('primary agent can discover connectors and route read and approval-required operations', async () => {
  const calls = [];
  const connectors = {
    list: async () => [{
      id: 'github', name: 'GitHub', connected: true,
      operations: [{ id: 'list_repositories', name: 'فهرست مخزن‌ها', risk: 'read' }, { id: 'create_issue', name: 'ساخت Issue', risk: 'write' }]
    }],
    execute: async (id, operation, input) => {
      calls.push({ id, operation, input });
      return operation === 'create_issue'
        ? { requiresApproval: true, requestId: 'approval-1', risk: 'write' }
        : { repositories: ['repo-a'] };
    }
  };
  const tools = createPrimaryAgentTools({
    windows: { execute: async () => ({ ok: true }) },
    connectors
  });
  const list = await tools.execute('list_connected_apps', {});
  assert.equal(list[0].id, 'github');
  assert.equal(list[0].connected, true);
  const read = await tools.execute('use_connector', {
    connectorId: 'github', operationId: 'list_repositories', input: { limit: 10 }
  });
  assert.deepEqual(read, { repositories: ['repo-a'] });
  const write = await tools.execute('use_connector', {
    connectorId: 'github', operationId: 'create_issue', input: { title: 'Issue' }
  });
  assert.deepEqual(write, {
    requiresApproval: true, requestId: 'approval-1', connectorId: 'github', operationId: 'create_issue', risk: 'write'
  });
  assert.equal(calls.length, 2);
  await assert.rejects(tools.execute('use_connector', {
    connectorId: '../github', operationId: 'list_repositories'
  }), /connector_operation_invalid/);
});


test('approval-required tool calls remain pending in the chat trace', async () => {
  const result = await runPrimaryAssistantTurn({
    messages: [{ role: 'user', content: 'Create an issue.' }],
    tools: {
      execute: async () => ({ requiresApproval: true, requestId: 'approval-42', connectorId: 'github' })
    },
    chat: async messages => messages.length === 1
      ? { text: '<tom_tool_call>{"name":"use_connector","arguments":{"connectorId":"github","operationId":"create_issue"}}</tom_tool_call>' }
      : { text: 'درخواست برای تأیید کاربر ثبت شد.' }
  });
  assert.deepEqual(result.toolCalls, [{ name: 'use_connector', status: 'pending_approval' }]);
});
