'use strict';

const { loadBuiltinSkills, getBuiltinSkillManifests } = require('./builtin.cjs');
let initialized = false;

const ROUTES = Object.freeze([
  { id: 'software-engineer', terms: ['code', 'coding', 'software', 'bug', 'debug', 'fix', 'implement', 'implementation', 'refactor', 'test', 'api', 'کد', 'برنامه نویسی', 'برنامه‌نویسی', 'باگ', 'خطا', 'تست', 'پیاده سازی', 'پیاده‌سازی', 'معماری نرم افزار', 'معماری نرم‌افزار'] },
  { id: 'research-analyst', terms: ['research', 'analysis', 'analyse', 'analyze', 'compare', 'evidence', 'sources', 'report', 'تحقیق', 'پژوهش', 'تحلیل', 'مقایسه', 'منابع', 'گزارش', 'بررسی بازار'] },
  { id: 'office-documents', terms: ['excel', 'spreadsheet', 'xlsx', 'word', 'docx', 'pdf', 'document', 'powerpoint', 'اسناد', 'سند', 'اکسل', 'صفحه گسترده', 'صفحه‌گسترده', 'ورد', 'پی دی اف', 'پی‌دی‌اف', 'گزارش رسمی'] },
  { id: 'data-entry', terms: ['data entry', 'csv', 'import', 'export', 'database', 'schema', 'validation', 'data cleanup', 'داده', 'ورود اطلاعات', 'ورود داده', 'خروجی اکسل', 'واردسازی', 'اعتبارسنجی', 'پایگاه داده'] },
  { id: 'project-manager', terms: ['project', 'milestone', 'roadmap', 'sprint', 'timeline', 'delivery', 'project plan', 'پروژه', 'نقشه راه', 'نقشه‌راه', 'زمان بندی', 'زمان‌بندی', 'تحویل', 'برنامه پروژه'] },
  { id: 'daily-planner', terms: ['daily plan', 'schedule', 'calendar', 'routine', 'today', 'برنامه روزانه', 'برنامه‌ریزی روزانه', 'تقویم', 'زمان بندی روز', 'زمان‌بندی روز', 'کارهای امروز'] },
  { id: 'motion-design', terms: ['video', 'motion', 'animation', 'storyboard', 'reel', 'shorts', 'ویدیو', 'ویدئو', 'موشن', 'انیمیشن', 'استوری‌بورد', 'کلیپ', 'تدوین'] }
]);

function ensureSkills() {
  if (!initialized) {
    loadBuiltinSkills();
    initialized = true;
  }
  return getBuiltinSkillManifests();
}

function scoreRoute(text, terms) {
  const haystack = String(text || '').toLocaleLowerCase();
  let score = 0;
  for (const term of terms) {
    const needle = term.toLocaleLowerCase();
    if (haystack.includes(needle)) score += needle.includes(' ') ? 2 : 1;
  }
  return score;
}

function selectRelevantSkills(text, options = {}) {
  const available = new Map(ensureSkills().map(skill => [skill.id, skill]));
  const limit = Math.max(1, Math.min(Number(options.limit) || 2, 4));
  const minimumScore = Number.isFinite(options.minimumScore) ? options.minimumScore : 1;
  return ROUTES.map(route => {
    const skill = available.get(route.id);
    return skill ? { ...skill, score: scoreRoute(text, route.terms) } : null;
  }).filter(skill => skill && skill.score >= minimumScore)
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, limit);
}

function buildSkillContext(text, options = {}) {
  const selected = selectRelevantSkills(text, options);
  if (!selected.length) return { skills: [], instructions: '' };
  const instructions = [
    'AUTOMATIC WORKFLOW SKILLS',
    'The following skills were selected from the user request. Use them as workflow guidance.',
    'Skills do not grant new tools, permissions, or approval authority.',
    ...selected.map(skill => '## ' + skill.name + '\n' + skill.instructions)
  ].join('\n\n');
  return {
    skills: selected.map(skill => ({ id: skill.id, name: skill.name, description: skill.description })),
    instructions: instructions.slice(0, 11000)
  };
}

module.exports = { ensureSkills, selectRelevantSkills, buildSkillContext };
