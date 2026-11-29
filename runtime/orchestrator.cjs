'use strict';

const { EventEmitter } = require('node:events');
const { randomUUID } = require('node:crypto');

const DEFAULT_AGENTS = Object.freeze([
  { id: 'architect', name: 'معمار', instructions: 'هدف را تحلیل کن. مراحل و وابستگی‌ها را مشخص کن. برنامه‌ای دقیق و قابل اجرا بساز.' },
  { id: 'builder', name: 'مجری', instructions: 'برنامه معمار را به کارهای مشخص تبدیل کن. خروجی قبلی را ادامه بده. فرض نکن کاری اجرا شده است.' },
  { id: 'critic', name: 'منتقد امنیت و کیفیت', instructions: 'گزارش معمار و مجری را بررسی کن. خطا، تناقض، ریسک و موارد جاافتاده را مشخص کن.' }
]);

const STAGES = [
  { id: 'architect', agentId: 'architect', agentName: 'معمار', recipient: 'مجری' },
  { id: 'builder', agentId: 'builder', agentName: 'مجری', recipient: 'منتقد' },
  { id: 'critic', agentId: 'critic', agentName: 'منتقد امنیت و کیفیت', recipient: 'مجری' },
  { id: 'builder_revision', agentId: 'builder', agentName: 'مجری', recipient: 'هماهنگ‌کننده' },
  { id: 'synthesis', agentId: 'orchestrator', agentName: 'هماهنگ‌کننده', recipient: 'کاربر' }
];

function clip(value, max = 18000) {
  return String(value || '').slice(0, max);
}

function createCouncilOrchestrator(options = {}) {
  if (typeof options.chat !== 'function') throw new TypeError('orchestrator_chat_required');
  if (!options.store || typeof options.store.saveRun !== 'function') throw new TypeError('orchestrator_store_required');
  const agents = new Map((options.agents || DEFAULT_AGENTS).map(agent => [agent.id, agent]));
  const emitter = new EventEmitter();
  const activeRuns = new Set();
  const projectId = options.projectId || 'default';

  async function emit(snapshot, type, payload = {}) {
    const event = { eventId: randomUUID(), runId: snapshot.id, projectId: snapshot.projectId, type, timestamp: Date.now(), payload };
    snapshot.events.push(event);
    snapshot.updatedAt = event.timestamp;
    emitter.emit('event', event);
    if (typeof options.onEvent === 'function') options.onEvent(event);
    if (typeof options.store.appendEvent === 'function') await options.store.appendEvent(snapshot.projectId, event);
    return event;
  }

  async function persist(snapshot) {
    snapshot.updatedAt = Date.now();
    await options.store.saveRun(snapshot.projectId, snapshot);
  }

  function buildContext(snapshot) {
    const reports = snapshot.reports || {};
    return {
      task: snapshot.task,
      memory: clip(snapshot.memory, 12000),
      architect: clip(reports.architect, 14000),
      builder: clip(reports.builder, 14000),
      critic: clip(reports.critic, 14000),
      revision: clip(reports.builder_revision, 14000)
    };
  }

  function messagesFor(stage, context) {
    const shared = [
      'تو عضو یک تیم کاری چندایجنتی هستی.',
      'تمام اطلاعات پروژه در متن زیر آمده است. حافظه مشترک پروژه را مرجع پایدار بدان.',
      'گزارش ایجنت‌های قبلی را بخوان و کار آن‌ها را ادامه بده. دوباره از ابتدا شروع نکن.',
      'اگر مدرک اجرای یک کار وجود ندارد، آن را انجام‌شده اعلام نکن.',
      'پاسخ را به فارسی روشن و عملی بنویس.',
      '',
      'هدف اصلی:\n' + context.task,
      context.memory ? 'حافظه پایدار پروژه:\n' + context.memory : '',
      context.architect ? 'گزارش معمار:\n' + context.architect : '',
      context.builder ? 'گزارش مجری:\n' + context.builder : '',
      context.critic ? 'نقد امنیت و کیفیت:\n' + context.critic : '',
      context.revision ? 'اصلاحیه مجری:\n' + context.revision : ''
    ].filter(Boolean).join('\n\n');

    if (stage.id === 'architect') return [
      { role: 'system', content: 'نقش تو معمار پروژه است. هدف، محدوده، معماری، گام‌ها و معیار پذیرش را تعیین کن.\n' + shared },
      { role: 'user', content: 'برای این درخواست یک برنامه اجرایی مرحله‌ای و قابل تحویل تهیه کن.' }
    ];
    if (stage.id === 'builder') return [
      { role: 'system', content: 'نقش تو مجری پروژه است. خروجی معمار را بخوان و آن را به وظایف دقیق، فایل‌ها، رابط‌ها و تست‌ها تبدیل کن.\n' + shared },
      { role: 'user', content: 'گام بعدی را از روی گزارش معمار آماده کن. موارد مبهم را مشخص کن.' }
    ];
    if (stage.id === 'critic') return [
      { role: 'system', content: 'نقش تو منتقد مستقل امنیت و کیفیت است. دو گزارش قبلی را بررسی کن.\n' + shared },
      { role: 'user', content: 'نقد فنی و امنیتی بنویس. ریسک‌ها را اولویت‌بندی کن و راه اصلاح بده.' }
    ];
    if (stage.id === 'builder_revision') return [
      { role: 'system', content: 'نقش تو مجری است. به نقد منتقد پاسخ بده و طرح اصلاح‌شده را ارائه کن. موارد ردشده را با دلیل توضیح بده.\n' + shared },
      { role: 'user', content: 'برنامه را با توجه به نقد اصلاح کن. خروجی را به بسته‌های قابل اجرا تقسیم کن.' }
    ];
    return [
      { role: 'system', content: 'تو هماهنگ‌کننده شورای ایجنت‌ها هستی. تمام گزارش‌ها و اختلاف‌ها را ترکیب کن. وضعیت واقعی را از پیشنهاد جدا کن.\n' + shared },
      { role: 'user', content: 'تصمیم نهایی، برنامه ادامه کار، ریسک‌های باز و اقدام بعدی را ارائه کن.' }
    ];
  }

  async function continueRun(snapshot, settings = {}) {
    if (activeRuns.has(snapshot.id)) throw new Error('run_already_running');
    const model = String(settings.model || snapshot.model || '').trim();
    const provider = String(settings.provider || snapshot.provider || 'omniroute').trim().toLowerCase();
    if (!model) throw new TypeError('orchestrator_model_required');
    if (!/^[a-z0-9][a-z0-9._-]{0,40}$/.test(provider)) throw new TypeError('orchestrator_provider_invalid');
    snapshot.provider = provider;
    activeRuns.add(snapshot.id);
    snapshot.model = model;
    snapshot.status = 'running';
    snapshot.lastError = null;
    try {
      await emit(snapshot, 'run_resumed', { model, provider, fromStage: snapshot.stageIndex });
      await persist(snapshot);
      while (snapshot.stageIndex < STAGES.length) {
        const stage = STAGES[snapshot.stageIndex];
        if (stage.id === 'synthesis') await emit(snapshot, 'synthesis_started', { agentCount: snapshot.messages.length });
        const context = buildContext(snapshot);
        const agent = agents.get(stage.agentId) || { id: stage.agentId, name: stage.agentName, instructions: 'گزارش‌های قبلی را ترکیب کن.' };
        await emit(snapshot, 'agent_started', { agentId: stage.agentId, agentName: stage.agentName, stage: stage.id, model, provider });
        const result = await options.chat(messagesFor(stage, context), {
          model, provider, agentId: stage.agentId, stage: stage.id, runId: snapshot.id, projectId: snapshot.projectId
        });
        const text = clip(typeof result === 'string' ? result : result?.text, 24000).trim();
        if (!text) throw new Error('agent_empty_response:' + stage.agentId);
        snapshot.reports[stage.id] = text;
        snapshot.agentModels[stage.id] = result?.model || model;
        snapshot.agentProviders[stage.id] = provider;
        snapshot.messages.push({
          id: randomUUID(), from: stage.agentId, fromName: agent.name,
          to: stage.recipient, stage: stage.id, model: result?.model || model,
          text, createdAt: Date.now()
        });
        await emit(snapshot, 'agent_message', {
          from: stage.agentId, fromName: agent.name, to: stage.recipient,
          stage: stage.id, model: result?.model || model, provider, text
        });
        snapshot.stageIndex += 1;
        await persist(snapshot);
        await emit(snapshot, 'agent_completed', { agentId: stage.agentId, stage: stage.id, nextStage: STAGES[snapshot.stageIndex]?.id || null });
      }
      snapshot.final = snapshot.reports.synthesis || '';
      snapshot.status = 'completed';
      snapshot.completedAt = Date.now();
      await emit(snapshot, 'run_completed', { model, provider, stages: STAGES.length });
      await persist(snapshot);
      if (typeof options.store.getMemory === 'function' && typeof options.store.saveMemory === 'function') {
        const prior = await options.store.getMemory(snapshot.projectId);
        const section = [
          '# Project memory',
          'Updated: ' + new Date().toISOString(),
          'Last run: ' + snapshot.id,
          'Task: ' + snapshot.task,
          'Current provider: ' + provider,
          'Current provider model: ' + model,
          '## Decisions and progress',
          clip(snapshot.reports.architect, 5000),
          clip(snapshot.reports.builder_revision, 5000),
          '## Risks',
          clip(snapshot.reports.critic, 5000),
          '## Latest result',
          clip(snapshot.final, 7000)
        ].join('\n\n');
        await options.store.saveMemory(snapshot.projectId, (prior + '\n\n---\n\n' + section).slice(-40000));
      }
      return snapshot;
    } catch (error) {
      snapshot.status = 'paused';
      snapshot.lastError = String(error?.message || 'agent_failed').slice(0, 300);
      snapshot.failedStage = STAGES[snapshot.stageIndex]?.id || null;
      await emit(snapshot, 'run_paused', { stage: snapshot.failedStage, error: snapshot.lastError, canResume: true });
      await persist(snapshot);
      throw error;
    } finally {
      activeRuns.delete(snapshot.id);
    }
  }

  async function run(task, settings = {}) {
    const prompt = String(task || '').trim();
    if (!prompt) throw new TypeError('orchestrator_task_required');
    if (prompt.length > 12000) throw new RangeError('orchestrator_task_too_long');
    const selectedProject = settings.projectId || projectId;
    const memory = typeof options.store.getMemory === 'function' ? await options.store.getMemory(selectedProject) : '';
    const snapshot = {
      id: randomUUID(), projectId: selectedProject, task: prompt, status: 'queued',
      model: String(settings.model || ''), provider: String(settings.provider || 'omniroute').trim().toLowerCase(), createdAt: Date.now(), updatedAt: Date.now(),
      stageIndex: 0, reports: {}, agentModels: {}, agentProviders: {}, messages: [], events: [],
      memory: clip(memory, 12000), final: '', lastError: null
    };
    await persist(snapshot);
    await emit(snapshot, 'run_created', { task: prompt, model: snapshot.model, provider: snapshot.provider });
    return continueRun(snapshot, settings);
  }

  async function resume(runId, settings = {}) {
    const snapshot = await options.store.getRun(settings.projectId || projectId, runId);
    if (!snapshot) throw new Error('run_not_found');
    if (snapshot.status === 'completed') return snapshot;
    if (snapshot.status === 'running') throw new Error('run_already_running');
    return continueRun(snapshot, settings);
  }

  return Object.freeze({
    run, resume, on: emitter.on.bind(emitter), off: emitter.off.bind(emitter),
    listRuns: (id = projectId, limit) => options.store.listRuns(id, limit),
    getRun: (id, project = projectId) => options.store.getRun(project, id),
    getMemory: (id = projectId) => options.store.getMemory(id)
  });
}

module.exports = { createCouncilOrchestrator, DEFAULT_AGENTS, STAGES };
