'use strict';

const { EventEmitter } = require('node:events');
const { randomUUID } = require('node:crypto');

const DEFAULT_AGENTS = Object.freeze([
  { id: 'architect', name: 'معمار', instructions: 'هدف را تحلیل کن. مراحل و وابستگی‌ها را مشخص کن. برنامه‌ای دقیق و قابل اجرا بساز.' },
  { id: 'builder', name: 'مجری', instructions: 'برنامه معمار را به کارهای مشخص تبدیل کن. خروجی قبلی را ادامه بده. فرض نکن کاری اجرا شده است.' },
  { id: 'critic', name: 'منتقد امنیت و کیفیت', instructions: 'گزارش معمار و مجری را بررسی کن. خطا، تناقض، ریسک و موارد جاافتاده را مشخص کن.' }
]);

const STAGES = Object.freeze([
  { id: 'architect', agentId: 'architect', agentName: 'معمار', recipient: 'مجری' },
  { id: 'builder', agentId: 'builder', agentName: 'مجری', recipient: 'منتقد' },
  { id: 'critic', agentId: 'critic', agentName: 'منتقد امنیت و کیفیت', recipient: 'مجری' },
  { id: 'builder_revision', agentId: 'builder', agentName: 'مجری', recipient: 'هماهنگ‌کننده' },
  { id: 'synthesis', agentId: 'orchestrator', agentName: 'هماهنگ‌کننده', recipient: 'کاربر' }
]);

function clip(value, max = 18000) {
  return String(value || '').slice(0, max);
}

function normalizeRunAgents(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new TypeError('orchestrator_agents_invalid');
  if (value.length > 12) throw new RangeError('orchestrator_too_many_agents');
  const seen = new Set();
  return value.map(item => {
    const id = String(item?.id || '').trim();
    const name = String(item?.name || '').trim().slice(0, 48);
    const role = String(item?.role || item?.instructions || '').trim().slice(0, 240);
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(id) || !name || !role) {
      throw new TypeError('orchestrator_agent_invalid');
    }
    if (seen.has(id) || ['architect', 'builder', 'critic', 'orchestrator'].includes(id)) {
      throw new TypeError('orchestrator_agent_duplicate');
    }
    seen.add(id);
    return { id, name, role };
  });
}

function buildStages(customAgents = []) {
  const base = STAGES.slice(0, -1).map(stage => ({ ...stage }));
  const specialists = customAgents.map(agent => ({
    id: 'custom_' + agent.id,
    agentId: agent.id,
    agentName: agent.name,
    instructions: agent.role,
    recipient: 'هماهنگ‌کننده',
    custom: true
  }));
  return [...base, ...specialists, { ...STAGES[STAGES.length - 1] }];
}

function createCouncilOrchestrator(options = {}) {
  if (typeof options.chat !== 'function') throw new TypeError('orchestrator_chat_required');
  if (!options.store || typeof options.store.saveRun !== 'function') throw new TypeError('orchestrator_store_required');
  const agents = new Map((options.agents || DEFAULT_AGENTS).map(agent => [agent.id, agent]));
  const emitter = new EventEmitter();
  const activeRuns = new Map();
  const projectId = options.projectId || 'default';

  async function emit(snapshot, type, payload = {}) {
    const event = {
      eventId: randomUUID(), runId: snapshot.id, projectId: snapshot.projectId,
      type, timestamp: Date.now(), payload
    };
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
    const reportText = Object.entries(reports).map(([id, value]) => {
      const stage = (snapshot.stages || STAGES).find(item => item.id === id);
      return 'گزارش ' + (stage?.agentName || id) + ':\n' + clip(value, 9000);
    }).join('\n\n');
    return {
      task: snapshot.task,
      memory: clip(snapshot.memory, 12000),
      architect: clip(reports.architect, 14000),
      builder: clip(reports.builder, 14000),
      critic: clip(reports.critic, 14000),
      revision: clip(reports.builder_revision, 14000),
      reports: reportText,
      skillInstructions: clip(snapshot.skillInstructions, 11000)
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
      context.reports ? 'گزارش‌های قبلی تیم:\n' + context.reports : '',
      context.skillInstructions ? 'مهارت‌های مرتبط که به‌صورت خودکار انتخاب شده‌اند:\n' + context.skillInstructions : ''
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
    if (stage.custom) return [
      {
        role: 'system',
        content: 'تو ایجنت تخصصی «' + stage.agentName + '» در این پروژه هستی. مسئولیت تو: ' +
          clip(stage.instructions, 1000) + '. فقط از زاویه مسئولیت خود بررسی کن. نتیجه را با شواهد، فرض‌ها، پیشنهادهای عملی و ریسک‌های باز ارائه کن. اگر موضوع بیرون از نقش تو است، آن را روشن بگو.\n' + shared
      },
      { role: 'user', content: 'بر اساس مسئولیت تخصصی خود، گزارش کاربردی تهیه کن و کارهای قبلی را با هم هماهنگ کن.' }
    ];
    return [
      { role: 'system', content: 'تو هماهنگ‌کننده شورای ایجنت‌ها هستی. تمام گزارش‌ها و اختلاف‌ها را ترکیب کن. وضعیت واقعی را از پیشنهاد جدا کن.\n' + shared },
      { role: 'user', content: 'تصمیم نهایی، برنامه ادامه کار، ریسک‌های باز و اقدام بعدی را ارائه کن.' }
    ];
  }

  async function continueRun(snapshot, settings = {}) {
    if (activeRuns.has(snapshot.id)) throw new Error('run_already_running');
    const model = String(settings.model || snapshot.model || '').trim();
    const provider = String(settings.provider || snapshot.provider || 'opencode-local').trim().toLowerCase();
    const defaultModelAllowed = provider === 'opencode-local' || provider === 'opencode-free' || provider === 'gemini' || provider.startsWith('agent-cli:');
    if (!model && !defaultModelAllowed) throw new TypeError('orchestrator_model_required');
    if (!/^(?:opencode-local|opencode-free|omniroute|ollama|gemini|agent-cli:[a-z0-9_-]{1,80}|local:[a-z0-9_-]{1,80})$/.test(provider)) throw new TypeError('orchestrator_provider_invalid');

    const control = { controller: new AbortController(), pauseRequested: false, cancelRequested: false };
    activeRuns.set(snapshot.id, control);
    snapshot.provider = provider;
    snapshot.model = model;
    snapshot.status = 'running';
    snapshot.lastError = null;
    const stages = Array.isArray(snapshot.stages) && snapshot.stages.length ? snapshot.stages : STAGES;

    try {
      await emit(snapshot, 'run_resumed', { model, provider, fromStage: snapshot.stageIndex, totalStages: stages.length });
      await persist(snapshot);
      while (snapshot.stageIndex < stages.length) {
        if (control.cancelRequested) throw new Error('run_cancel_requested');
        if (control.pauseRequested) throw new Error('run_pause_requested');
        const stage = stages[snapshot.stageIndex];
        if (stage.id === 'synthesis') await emit(snapshot, 'synthesis_started', { agentCount: snapshot.messages.length });
        const context = buildContext(snapshot);
        const agent = agents.get(stage.agentId) || snapshot.customAgents?.find(item => item.id === stage.agentId) ||
          { id: stage.agentId, name: stage.agentName, instructions: stage.instructions || 'گزارش‌های قبلی را بررسی کن.' };
        await emit(snapshot, 'agent_started', {
          agentId: stage.agentId, agentName: stage.agentName, stage: stage.id,
          model, provider, stageIndex: snapshot.stageIndex + 1, totalStages: stages.length,
          role: agent.role || stage.instructions || ''
        });
        const result = await options.chat(messagesFor(stage, context), {
          model, provider, agentId: stage.agentId, stage: stage.id,
          runId: snapshot.id, projectId: snapshot.projectId, signal: control.controller.signal
        });
        if (control.cancelRequested) throw new Error('run_cancel_requested');
        if (control.pauseRequested) throw new Error('run_pause_requested');
        const responseText = clip(typeof result === 'string' ? result : result?.text, 24000).trim();
        if (!responseText) throw new Error('agent_empty_response:' + stage.agentId);
        snapshot.reports[stage.id] = responseText;
        snapshot.agentModels[stage.id] = result?.model || model;
        snapshot.agentProviders[stage.id] = provider;
        snapshot.messages.push({
          id: randomUUID(), from: stage.agentId, fromName: agent.name || stage.agentName,
          to: stage.recipient, stage: stage.id, model: result?.model || model,
          text: responseText, createdAt: Date.now()
        });
        await emit(snapshot, 'agent_message', {
          from: stage.agentId, fromName: agent.name || stage.agentName, to: stage.recipient,
          stage: stage.id, model: result?.model || model, provider, text: responseText
        });
        snapshot.stageIndex += 1;
        await persist(snapshot);
        await emit(snapshot, 'agent_completed', {
          agentId: stage.agentId, stage: stage.id,
          nextStage: stages[snapshot.stageIndex]?.id || null,
          stageIndex: snapshot.stageIndex, totalStages: stages.length
        });
      }
      snapshot.final = snapshot.reports.synthesis || '';
      snapshot.status = 'completed';
      snapshot.completedAt = Date.now();
      await emit(snapshot, 'run_completed', { model, provider, stages: stages.length });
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
          '## Specialist notes',
          ...snapshot.customAgents.map(agent => agent.name + ':\n' + clip(snapshot.reports['custom_' + agent.id], 2500)),
          '## Risks',
          clip(snapshot.reports.critic, 5000),
          '## Latest result',
          clip(snapshot.final, 7000)
        ].join('\n\n');
        await options.store.saveMemory(snapshot.projectId, (prior + '\n\n---\n\n' + section).slice(-40000));
      }
      return snapshot;
    } catch (error) {
      const cancelled = control.cancelRequested;
      const pausedByUser = control.pauseRequested;
      snapshot.status = cancelled ? 'cancelled' : 'paused';
      snapshot.lastError = cancelled ? 'cancelled_by_user' : pausedByUser ? 'paused_by_user' : String(error?.message || 'agent_failed').slice(0, 300);
      snapshot.failedStage = stages[snapshot.stageIndex]?.id || null;
      if (cancelled) {
        snapshot.cancelledAt = Date.now();
        await emit(snapshot, 'run_cancelled', { stage: snapshot.failedStage, canResume: false });
      } else {
        await emit(snapshot, 'run_paused', { stage: snapshot.failedStage, error: snapshot.lastError, canResume: true, requested: pausedByUser });
      }
      await persist(snapshot);
      if (cancelled || pausedByUser) return snapshot;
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
    const customAgents = normalizeRunAgents(settings.agents || []);
    const memory = typeof options.store.getMemory === 'function' ? await options.store.getMemory(selectedProject) : '';
    const selectedStages = buildStages(customAgents);
    const snapshot = {
      id: randomUUID(), projectId: selectedProject, task: prompt, status: 'queued',
      model: String(settings.model || ''), provider: String(settings.provider || 'opencode-local').trim().toLowerCase(),
      createdAt: Date.now(), updatedAt: Date.now(),
      stageIndex: 0, stages: selectedStages, customAgents,
      reports: {}, agentModels: {}, agentProviders: {}, messages: [], events: [],
      memory: clip(memory, 12000), skillInstructions: clip(settings.skillInstructions, 11000),
      selectedSkills: Array.isArray(settings.selectedSkills) ? settings.selectedSkills.slice(0, 4).map(skill => ({ id: String(skill.id || ''), name: String(skill.name || '') })) : [],
      final: '', lastError: null
    };
    for (const agent of customAgents) agents.set(agent.id, { ...agent, instructions: agent.role });
    await persist(snapshot);
    await emit(snapshot, 'run_created', {
      task: prompt, model: snapshot.model, provider: snapshot.provider,
      customAgents: customAgents.map(({ id, name, role }) => ({ id, name, role })),
      selectedSkills: snapshot.selectedSkills,
      totalStages: selectedStages.length
    });
    return continueRun(snapshot, settings);
  }

  async function resume(runId, settings = {}) {
    const snapshot = await options.store.getRun(settings.projectId || projectId, runId);
    if (!snapshot) throw new Error('run_not_found');
    if (snapshot.status === 'completed') return snapshot;
    if (snapshot.status === 'cancelled') throw new Error('run_cancelled_not_resumable');
    if (snapshot.status === 'running') throw new Error('run_already_running');
    for (const agent of snapshot.customAgents || []) agents.set(agent.id, { ...agent, instructions: agent.role });
    return continueRun(snapshot, settings);
  }

  function pause(runId) {
    const control = activeRuns.get(String(runId || ''));
    if (!control) return false;
    control.pauseRequested = true;
    control.controller.abort();
    return true;
  }

  function cancel(runId) {
    const control = activeRuns.get(String(runId || ''));
    if (!control) return false;
    control.cancelRequested = true;
    control.controller.abort();
    return true;
  }

  return Object.freeze({
    run, resume, pause, cancel,
    isActive: runId => activeRuns.has(String(runId || '')),
    activeRunIds: () => [...activeRuns.keys()],
    on: emitter.on.bind(emitter), off: emitter.off.bind(emitter),
    listRuns: (id = projectId, limit) => options.store.listRuns(id, limit),
    getRun: (id, project = projectId) => options.store.getRun(project, id),
    getMemory: (id = projectId) => options.store.getMemory(id)
  });
}

module.exports = { createCouncilOrchestrator, DEFAULT_AGENTS, STAGES, buildStages, normalizeRunAgents };
