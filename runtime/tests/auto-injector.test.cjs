'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { ensureSkills, selectRelevantSkills, buildSkillContext } = require('../skills/auto-injector.cjs');

test('built-in skills are registered once with bounded capability metadata', () => {
  const skills = ensureSkills();
  assert.ok(skills.some(skill => skill.id === 'software-engineer'));
  assert.ok(skills.some(skill => skill.id === 'research-analyst'));
  assert.ok(skills.every(skill => skill.id && skill.name && skill.description));
  assert.ok(ensureSkills().length === skills.length);
});

test('automatic routing selects software engineering for a code task', () => {
  const selected = selectRelevantSkills('کد پروژه را اصلاح کن. خطا را debug کن و تست بنویس.');
  assert.ok(selected.some(skill => skill.id === 'software-engineer'));
});

test('automatic routing selects research and document skills for a report request', () => {
  const selected = selectRelevantSkills('تحقیق انجام بده و یک گزارش PDF با منابع معتبر تهیه کن.');
  assert.ok(selected.some(skill => skill.id === 'research-analyst'));
  assert.ok(selected.some(skill => skill.id === 'office-documents'));
});

test('skill injection is capped and never grants tool permissions', () => {
  const result = buildSkillContext('کد برنامه را اصلاح کن، تست بزن، گزارش بساز و پروژه را زمان‌بندی کن.', { limit: 2 });
  assert.ok(result.skills.length <= 2);
  assert.ok(result.instructions.includes('Skills do not grant new tools'));
  assert.ok(!result.instructions.includes('allow shell'));
});

test('generic greetings do not inject unrelated skills', () => {
  const result = buildSkillContext('سلام، حالت چطور است؟');
  assert.deepEqual(result.skills, []);
  assert.equal(result.instructions, '');
});
