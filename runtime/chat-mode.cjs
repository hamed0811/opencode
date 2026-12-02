'use strict';

const CHAT_MODES = Object.freeze(['agent', 'ask', 'plan', 'debug']);

function normalizeChatMode(value) {
  const mode = String(value || 'agent').trim().toLowerCase();
  return CHAT_MODES.includes(mode) ? mode : 'agent';
}

function canUseTomTools(isPrimary, mode) {
  return Boolean(isPrimary) && normalizeChatMode(mode) === 'agent';
}

function getChatModeInstruction(mode, isPrimary) {
  const selected = normalizeChatMode(mode);
  const instructions = {
    agent: isPrimary
      ? 'MODE: AGENT. Use only the tools listed by Tom. Ask before sensitive actions. Never claim success without a tool result.'
      : 'MODE: AGENT. This specialist has no Windows tools. Give a practical answer. Do not claim to control Windows.',
    ask: 'MODE: ASK. Read and explain only. Do not call tools, delegate work, edit files, or start missions. State facts and uncertainty.',
    plan: 'MODE: PLAN. Produce a plan with ordered steps, dependencies, risks, and acceptance checks. Do not execute steps, call tools, or delegate work.',
    debug: 'MODE: DEBUG. Diagnose from the evidence in the conversation. State likely causes, tests, and safe fixes. Do not change anything or call tools.'
  };
  return instructions[selected];
}

module.exports = { CHAT_MODES, normalizeChatMode, canUseTomTools, getChatModeInstruction };
