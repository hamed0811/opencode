'use strict';

const TOOL_TAG = 'tom_tool_call';
const MAX_TOOL_OUTPUT = 7000;

const PRIMARY_AGENT_TOOL_GUIDE = [
  'You are Tom, the primary agent and the only agent that can use desktop tools.',
  'You control the subordinate agents. Specialist agents do not have direct Windows access.',
  'Use tools only when they help with the user request. Never claim that an action ran unless a tool result confirms it.',
  'For each tool call, output exactly one XML-style tag with a JSON object. Do not use Markdown fences.',
  '<tom_tool_call>{"name":"get_windows_info","arguments":{}}</tom_tool_call>',
  'Available tools:',
  'get_windows_info: read Windows version, CPU, memory and architecture.',
  'list_windows_processes: read the current Windows process list.',
  'list_directory: read names and types in a folder under the current Windows user profile. Arguments: {"path":"Documents"}.',
  'open_app: open one allowlisted app after a confirmation dialog. Arguments: {"app":"notepad|calculator|explorer|task_manager|paint"}.',
  'open_path: open a folder or a safe document under the current user profile after confirmation. Arguments: {"path":"Documents/notes.txt"}.',
  'open_url: open an HTTP or HTTPS URL after confirmation. Arguments: {"url":"https://example.com"}.',
  'delegate_task: ask the built-in specialist team to work on a task. Arguments: {"task":"...","agentIds":["agent-id"]}. The core architect, builder and critic stages always run. Add only agent IDs from the available user-created agents below. Use this only when the user asks you to delegate or involve other agents.',
  'get_agent_status: inspect the current and recent team run status.',
  'list_connected_apps: list connected apps and their available operation IDs.',
  'use_connector: call one operation of a connected app. Arguments: {"connectorId":"github","operationId":"list_repositories","input":{}}. Write, send, publish and delete operations are placed in the approval queue. Never claim they ran until approved and completed.',
  'pause_agents: pause the active team run. Arguments: {"runId":"optional-run-id"}.',
  'cancel_agents: cancel the active team run after a confirmation dialog. Arguments: {"runId":"optional-run-id"}.',
  'Never execute shell commands, PowerShell, scripts, registry changes, deletion, or arbitrary executable paths.',
  'Never try to bypass an approval dialog. If the user declines, stop that action.',
  'Do not give desktop tools to custom agents. Do not start missions without a user request.',
  'Available user-created agents will be listed in the next system message.'
].join('\n');

function parseToolCall(responseText) {
  const source = String(responseText || '');
  const open = '<' + TOOL_TAG + '>';
  const close = '</' + TOOL_TAG + '>';
  const start = source.indexOf(open);
  if (start < 0) return null;
  const end = source.indexOf(close, start + open.length);
  if (end < 0) throw new Error('primary_tool_call_invalid');
  if (source.indexOf(open, start + open.length) >= 0 || source.indexOf(close, end + close.length) >= 0) {
    throw new Error('primary_tool_call_multiple_not_allowed');
  }
  let payload;
  try {
    payload = JSON.parse(source.slice(start + open.length, end).trim());
  } catch {
    throw new Error('primary_tool_call_json_invalid');
  }
  if (!payload || Array.isArray(payload) || typeof payload !== 'object') throw new Error('primary_tool_call_invalid');
  const name = String(payload.name || '').trim();
  const args = payload.arguments === undefined ? {} : payload.arguments;
  if (!/^[a-z][a-z0-9_]{1,63}$/.test(name) || !args || Array.isArray(args) || typeof args !== 'object') {
    throw new Error('primary_tool_call_invalid');
  }
  return { name, arguments: args, responseText: source.slice(0, start) + source.slice(end + close.length) };
}

function clipToolResult(value) {
  let output;
  try { output = JSON.stringify(value); } catch { output = '"tool_result_not_serializable"'; }
  return String(output || 'null').slice(0, MAX_TOOL_OUTPUT);
}

function createPrimaryAgentTools(options = {}) {
  if (!options.windows || typeof options.windows.execute !== 'function') throw new TypeError('primary_windows_tools_required');

  const availableAgents = (Array.isArray(options.availableAgents) ? options.availableAgents : [])
    .filter(agent => agent && /^agent-[a-z0-9_-]{1,70}$/i.test(String(agent.id || '')))
    .slice(0, 12)
    .map(agent => ({
      id: String(agent.id),
      name: String(agent.name || 'ایجنت').slice(0, 48),
      role: String(agent.role || 'ایجنت تخصصی').slice(0, 160)
    }));

  async function execute(name, args = {}) {
    switch (name) {
      case 'get_windows_info':
      case 'list_windows_processes':
      case 'list_directory':
      case 'open_app':
      case 'open_path':
      case 'open_url':
        return options.windows.execute(name, args);

      case 'delegate_task': {
        if (typeof options.delegateTask !== 'function') throw new Error('agent_delegation_unavailable');
        const task = String(args.task || '').trim();
        if (!task) throw new Error('agent_task_required');
        if (task.length > 8000) throw new Error('agent_task_too_long');
        const requestedIds = Array.isArray(args.agentIds) ? args.agentIds.map(String) : [];
        if (requestedIds.length > 12 || new Set(requestedIds).size !== requestedIds.length) {
          throw new Error('agent_selection_invalid');
        }
        const selectedAgents = requestedIds.map(id => {
          const agent = availableAgents.find(item => item.id === id);
          if (!agent) throw new Error('agent_not_available:' + id);
          return { ...agent };
        });
        const result = await options.delegateTask({ task, agents: selectedAgents });
        return {
          runId: result?.id || result?.runId || null,
          status: result?.status || 'unknown',
          completedStages: Number(result?.stageIndex || 0),
          totalStages: Array.isArray(result?.stages) ? result.stages.length : null,
          final: String(result?.final || '').slice(0, 5000)
        };
      }

      case 'list_connected_apps':
        if (!options.connectors || typeof options.connectors.list !== 'function') throw new Error('connectors_unavailable');
        return (await options.connectors.list()).map(item => ({
          id: item.id,
          name: item.name,
          connected: Boolean(item.connected),
          operations: item.operations.map(operation => ({ id: operation.id, name: operation.name, risk: operation.risk }))
        }));

      case 'use_connector': {
        if (!options.connectors || typeof options.connectors.execute !== 'function') throw new Error('connectors_unavailable');
        const connectorId = String(args.connectorId || '').trim();
        const operationId = String(args.operationId || '').trim();
        if (!/^[a-z0-9][a-z0-9-]{1,63}$/.test(connectorId) ||
            !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(operationId)) {
          throw new Error('connector_operation_invalid');
        }
        const input = args.input && typeof args.input === 'object' && !Array.isArray(args.input) ? args.input : {};
        const result = await options.connectors.execute(connectorId, operationId, input);
        return result?.requiresApproval
          ? { requiresApproval: true, requestId: result.requestId, connectorId, operationId, risk: result.risk }
          : result;
      }

      case 'get_agent_status':
        if (typeof options.getAgentStatus !== 'function') throw new Error('agent_status_unavailable');
        return options.getAgentStatus();

      case 'pause_agents': {
        if (typeof options.pauseAgentRun !== 'function') throw new Error('agent_control_unavailable');
        return options.pauseAgentRun(String(args.runId || ''));
      }

      case 'cancel_agents': {
        if (typeof options.cancelAgentRun !== 'function') throw new Error('agent_control_unavailable');
        return options.cancelAgentRun(String(args.runId || ''));
      }

      default:
        throw new Error('primary_tool_not_allowed');
    }
  }

  return Object.freeze({ execute, availableAgents });
}

async function runPrimaryAssistantTurn(options = {}) {
  if (typeof options.chat !== 'function') throw new TypeError('primary_chat_required');
  if (!options.tools || typeof options.tools.execute !== 'function') throw new TypeError('primary_tools_required');
  const conversation = (Array.isArray(options.messages) ? options.messages : []).map(message => ({
    role: message.role === 'assistant' ? 'assistant' : 'user',
    content: String(message.content || '').slice(0, 12000)
  }));
  if (!conversation.length) throw new Error('assistant_messages_required');

  const maxToolCalls = Math.max(0, Math.min(Number(options.maxToolCalls) || 4, 6));
  const toolCalls = [];
  let response = await options.chat(conversation, options.chatOptions || {});
  let responseText = String(response?.text || '');

  while (true) {
    let call;
    try { call = parseToolCall(responseText); }
    catch (error) {
      toolCalls.push({ name: 'invalid_tool_call', status: 'rejected', error: error.message });
      conversation.push({ role: 'assistant', content: responseText.slice(0, 12000) });
      conversation.push({ role: 'user', content: 'درخواست ابزار نامعتبر بود. از قالب ابزار دقیق استفاده کن یا پاسخ عادی بده.' });
      response = await options.chat(conversation, options.chatOptions || {});
      responseText = String(response?.text || '');
      if (toolCalls.length >= maxToolCalls) break;
      continue;
    }
    if (!call) break;
    if (toolCalls.filter(item => item.name !== 'invalid_tool_call').length >= maxToolCalls) {
      responseText = call.responseText.trim() + '\nمحدودیت تعداد فراخوانی ابزار در این پیام به پایان رسید. اقدام بیشتری انجام نشد.';
      break;
    }

    conversation.push({ role: 'assistant', content: responseText.slice(0, 12000) });
    let result;
    try {
      result = await options.tools.execute(call.name, call.arguments);
      const status = result?.denied ? 'denied' : result?.requiresApproval ? 'pending_approval' : 'completed';
      toolCalls.push({ name: call.name, status });
    } catch (error) {
      result = { ok: false, error: String(error?.message || 'tool_execution_failed').slice(0, 300) };
      toolCalls.push({ name: call.name, status: 'failed', error: result.error });
    }
    conversation.push({
      role: 'user',
      content: 'نتیجه ابزار ' + call.name + ':\n' + clipToolResult(result) +
        '\nاین نتیجه را در نظر بگیر. در صورت نیاز یک ابزار دیگر را در یک فراخوانی جداگانه اجرا کن. در غیر این صورت پاسخ نهایی بده.'
    });
    response = await options.chat(conversation, options.chatOptions || {});
    responseText = String(response?.text || '');
  }

  return {
    ...response,
    text: responseText.replace(/<tom_tool_call>[\s\S]*?<\/tom_tool_call>/g, '').trim(),
    toolCalls
  };
}

module.exports = {
  PRIMARY_AGENT_TOOL_GUIDE,
  createPrimaryAgentTools,
  parseToolCall,
  runPrimaryAssistantTurn
};
