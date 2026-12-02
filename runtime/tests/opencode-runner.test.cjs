'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {
  AGENT_COMMANDS,
  ensureOpenCodeAgentConfig,
  formatConversation,
  parseModelList,
  parseAuthProviders,
  runDetectedAgent
} = require('../../desktop/opencode-runner.cjs');

test('OpenCode conversation formatting keeps role boundaries', () => {
  const prompt = formatConversation([
    { role: 'system', content: 'Be careful.' },
    { role: 'user', content: 'Hello.' },
    { role: 'assistant', content: 'Hi.' }
  ]);
  assert.match(prompt, /--- SYSTEM ---/);
  assert.match(prompt, /--- USER ---/);
  assert.match(prompt, /--- ASSISTANT ---/);
  assert.match(prompt, /Be careful\./);
});

test('OpenCode model discovery parses provider/model identifiers', () => {
  const models = parseModelList('Available models:\nopenai/gpt-4.1-mini  GPT-4.1 mini\nanthropic/claude-sonnet-4  Claude Sonnet\nopenai/gpt-4.1-mini');
  assert.deepEqual(models.map(item => item.id), ['openai/gpt-4.1-mini', 'anthropic/claude-sonnet-4']);
});

test('OpenCode auth discovery returns provider names only', () => {
  const names = parseAuthProviders('{"openai":{"type":"oauth","access":"secret"},"anthropic":{"type":"key","key":"hidden"}}');
  assert.deepEqual(names.sort(), ['anthropic', 'openai']);
  assert.equal(JSON.stringify(names).includes('secret'), false);
});

test('coding-agent CLI adapters keep default runs in read-only or plan mode', () => {
  assert.ok(AGENT_COMMANDS.claude.build('prompt').includes('plan'));
  assert.ok(AGENT_COMMANDS.codex.build('prompt', 'D:\\\\Tom\\\\workspace').includes('read-only'));
  assert.ok(AGENT_COMMANDS.gemini.build('prompt').includes('--sandbox'));
  assert.ok(AGENT_COMMANDS.cursor.build('prompt').includes('ask'));
});

test('unknown CLI agents are not launched', async () => {
  await assert.rejects(
    runDetectedAgent('unknown-agent', [{ role: 'user', content: 'hello' }]),
    /agent_adapter_not_available/
  );
});


test('Tom OpenCode workspace denies built-in tools with a V1/V2-compatible agent file', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'tom-opencode-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const workspace = await ensureOpenCodeAgentConfig(directory);
  const agentFile = path.join(directory, '.opencode', 'agents', 'tom-bridge.md');
  const definition = await fs.readFile(agentFile, 'utf8');
  assert.equal(workspace, directory);
  assert.match(definition, /mode: primary/);
  assert.match(definition, /hidden: true/);
  assert.match(definition, /permissions:\s+- action: "\*"\s+resource: "\*"\s+effect: deny/);
  assert.match(definition, /Do not use, request, or call any built-in tool/);
  const unchanged = await ensureOpenCodeAgentConfig(directory);
  assert.equal(unchanged, directory);
  assert.equal(await fs.readFile(agentFile, 'utf8'), definition);
});
