'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  CHAT_MODES,
  normalizeChatMode,
  canUseTomTools,
  getChatModeInstruction
} = require('../chat-mode.cjs');

test('chat modes are explicit and unknown values fall back to Agent', () => {
  assert.deepEqual(CHAT_MODES, ['agent', 'ask', 'plan', 'debug']);
  assert.equal(normalizeChatMode('PLAN'), 'plan');
  assert.equal(normalizeChatMode('unknown'), 'agent');
  assert.equal(normalizeChatMode(''), 'agent');
});

test('only the primary agent in Agent mode can receive Tom tools', () => {
  assert.equal(canUseTomTools(true, 'agent'), true);
  assert.equal(canUseTomTools(true, 'ask'), false);
  assert.equal(canUseTomTools(true, 'plan'), false);
  assert.equal(canUseTomTools(true, 'debug'), false);
  assert.equal(canUseTomTools(false, 'agent'), false);
});

test('Ask Plan and Debug modes block tool execution in their system instructions', () => {
  for (const mode of ['ask', 'plan', 'debug']) {
    const instruction = getChatModeInstruction(mode, true).toLowerCase();
    assert.match(instruction, /do not/);
    assert.equal(canUseTomTools(true, mode), false);
  }
});
