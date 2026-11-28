'use strict';

const { EventEmitter } = require('node:events');
const { randomUUID } = require('node:crypto');
const { runTasks } = require('./agent-pool.cjs');

const DEFAULT_AGENTS = Object.freeze([
  { id: 'architect', name: 'معمار', instructions: 'از دید معماری، طراحی، وابستگی‌ها و مسیر اجرا بررسی کن.' },
  { id: 'builder', name: 'مجری', instructions: 'از دید پیاده‌سازی، مراحل عملی، فایل‌ها و معیار پذیرش پیشنهاد بده.' },
  { id: 'critic', name: 'منتقد امنیت و کیفیت', instructions: 'فرض‌ها را به چالش بکش. ریسک‌ها، خطاها و نقاط شکست را پیدا کن.' }
]);

function createCouncilOrchestrator(options = {}) {
  if (typeof options.chat !== 'function') throw new TypeError('orchestrator_chat_required');
  const agents = Array.isArray(options.agents) && options.agents.length ? options.agents : DEFAULT_AGENTS;
  const concurrency = Number.isInteger(options.concurrency) ? Math.min(Math.max(options.concurrency, 1), 8) : 3;
  const emitter = new EventEmitter();

  async function run(task, settings = {}) {
    const prompt = String(task || '').trim();
    if (!prompt) throw new TypeError('orchestrator_task_required');
    if (prompt.length > 12000) throw new RangeError('orchestrator_task_too_long');
    const runId = randomUUID();
    const events = [];
    const emit = async (type, payload = {}) => {
      const event = { eventId: randomUUID(), runId, type, timestamp: Date.now(), payload };
      events.push(event);
      emitter.emit('event', event);
      if (options.eventStore) await options.eventStore.append(event);
    };
    await emit('run_created', { task: prompt });
    const outputs = await runTasks(agents.map(agent => async () => {
      await emit('agent_started', { agentId: agent.id, agentName: agent.name });
      const result = await options.chat([
        { role: 'system', content: `تو ایجنت تخصصی «${agent.name}» هستی. ${agent.instructions} پاسخ را به فارسی، دقیق و عملی بنویس. ادعای اجرای کاری که انجام نداده‌ای نکن. اگر اطلاعات کافی نیست، آن را مشخص کن.` },
        { role: 'user', content: prompt }
      ], { model: settings.model, agentId: agent.id, signal: settings.signal });
      const text = typeof result === 'string' ? result : String(result?.text || '');
      if (!text.trim()) throw new Error('agent_empty_response:' + agent.id);
      const output = { agentId: agent.id, agentName: agent.name, text, model: result?.model || settings.model || null };
      await emit('agent_completed', { agentId: agent.id, characters: text.length });
      return output;
    }), { concurrency, signal: settings.signal });

    await emit('synthesis_started', { agentCount: outputs.length });
    const synthesis = await options.chat([
      { role: 'system', content: 'تو هماهنگ‌کننده شورای ایجنت‌ها هستی. نظرهای تخصصی را تلفیق کن. اختلاف‌ها و ریسک‌ها را روشن کن. یک پاسخ نهایی عملی به فارسی بده. ادعای اجرای واقعی نکن.' },
      { role: 'user', content: JSON.stringify({ task: prompt, agentReports: outputs.map(item => ({ agent: item.agentName, report: item.text })) }) }
    ], { model: settings.model, agentId: 'orchestrator', signal: settings.signal });
    const finalText = typeof synthesis === 'string' ? synthesis : String(synthesis?.text || '');
    if (!finalText.trim()) throw new Error('orchestrator_empty_synthesis');
    await emit('run_completed', { agentCount: outputs.length, finalCharacters: finalText.length });
    return { runId, task: prompt, agents: outputs, final: finalText, events };
  }

  return Object.freeze({ run, on: emitter.on.bind(emitter), off: emitter.off.bind(emitter) });
}

module.exports = { createCouncilOrchestrator, DEFAULT_AGENTS };
