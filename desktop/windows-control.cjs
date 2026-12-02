'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { execFile, spawn } = require('node:child_process');

const SAFE_DOCUMENT_EXTENSIONS = new Set([
  '.txt', '.md', '.pdf', '.docx', '.xlsx', '.csv', '.png', '.jpg', '.jpeg', '.webp'
]);

const APP_ALLOWLIST = Object.freeze({
  notepad: { executable: 'notepad.exe', label: 'Notepad' },
  calculator: { executable: 'calc.exe', label: 'Calculator' },
  explorer: { executable: 'explorer.exe', label: 'File Explorer' },
  task_manager: { executable: 'taskmgr.exe', label: 'Task Manager' },
  paint: { executable: 'mspaint.exe', label: 'Paint' }
});

function isWithin(root, target, pathApi = path) {
  const relative = pathApi.relative(root, target);
  return relative === '' || (
    relative !== '..' &&
    !relative.startsWith('..' + pathApi.sep) &&
    !pathApi.isAbsolute(relative)
  );
}

function parseCsvRow(line) {
  const fields = [];
  let value = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (quoted && char === '"' && line[index + 1] === '"') {
      value += '"';
      index += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === ',' && !quoted) {
      fields.push(value);
      value = '';
    } else {
      value += char;
    }
  }
  fields.push(value);
  return fields;
}

function parseTasklistOutput(output) {
  return String(output || '').split(/\r?\n/).filter(Boolean).slice(0, 80).map(line => {
    const fields = parseCsvRow(line);
    return {
      name: String(fields[0] || '').slice(0, 100),
      pid: String(fields[1] || '').slice(0, 16),
      memory: String(fields[4] || '').slice(0, 32)
    };
  }).filter(item => item.name && /^\d+$/.test(item.pid));
}

function listWindowsProcesses() {
  return new Promise((resolve, reject) => {
    execFile('tasklist.exe', ['/FO', 'CSV', '/NH'], {
      windowsHide: true,
      timeout: 5000,
      maxBuffer: 1024 * 1024
    }, (error, stdout) => {
      if (error) {
        reject(new Error(error.code === 'ENOENT' ? 'windows_process_list_unavailable' : 'windows_process_list_failed'));
        return;
      }
      resolve(parseTasklistOutput(stdout));
    });
  });
}

function launchAllowlistedApp(executable) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, [], {
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
      shell: false
    });
    child.once('error', () => reject(new Error('windows_app_launch_failed')));
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
  });
}

function createWindowsControl(options = {}) {
  const platform = options.platform || process.platform;
  const pathApi = options.path || path;
  const fileSystem = options.fs || fs;
  const osApi = options.os || os;
  const homeDir = options.homeDir || osApi.homedir();
  const getProcesses = options.listProcesses || listWindowsProcesses;
  const launchApp = options.launchApp || launchAllowlistedApp;
  const openPath = options.openPath || (async () => { throw new Error('windows_open_path_unavailable'); });
  const openExternal = options.openExternal || (async () => { throw new Error('windows_open_url_unavailable'); });
  const requestApproval = options.requestApproval || (async () => false);
  const audit = options.audit || (async () => {});

  function ensureWindows() {
    if (platform !== 'win32') throw new Error('windows_control_unsupported');
  }

  async function approved(action, details) {
    const allowed = await requestApproval({ action, ...details });
    await audit({ action, status: allowed ? 'approved' : 'denied' });
    return Boolean(allowed);
  }

  async function resolveProfilePath(input) {
    const root = await fileSystem.realpath(homeDir);
    const raw = String(input || '.').trim();
    if (!raw || raw.length > 800) throw new Error('windows_path_invalid');
    const candidate = pathApi.resolve(root, raw);
    if (!isWithin(root, candidate, pathApi)) throw new Error('windows_path_outside_profile');
    const target = await fileSystem.realpath(candidate);
    if (!isWithin(root, target, pathApi)) throw new Error('windows_path_outside_profile');
    const info = await fileSystem.stat(target);
    return { root, target, info };
  }

  async function getSystemInfo() {
    ensureWindows();
    const cpus = osApi.cpus();
    const firstCpu = cpus[0] || {};
    return {
      platform: 'Windows',
      version: typeof osApi.version === 'function' ? osApi.version() : osApi.release(),
      architecture: osApi.arch(),
      processor: String(firstCpu.model || 'Unknown').slice(0, 160),
      logicalProcessors: cpus.length,
      memoryTotalBytes: osApi.totalmem(),
      memoryFreeBytes: osApi.freemem()
    };
  }

  async function listProcesses() {
    ensureWindows();
    const processes = await getProcesses();
    return { processes: (Array.isArray(processes) ? processes : []).slice(0, 80) };
  }

  async function listDirectory(args = {}) {
    ensureWindows();
    const resolved = await resolveProfilePath(args.path);
    if (!resolved.info.isDirectory()) throw new Error('windows_path_not_directory');
    const entries = await fileSystem.readdir(resolved.target, { withFileTypes: true });
    return {
      path: resolved.target,
      entries: entries.filter(entry => !entry.isSymbolicLink()).slice(0, 80).map(entry => ({
        name: String(entry.name).slice(0, 180),
        type: entry.isDirectory() ? 'directory' : 'file'
      })),
      truncated: entries.length > 80
    };
  }

  async function openApprovedApp(args = {}) {
    ensureWindows();
    const appId = String(args.app || '').trim();
    const app = APP_ALLOWLIST[appId];
    if (!app) throw new Error('windows_app_not_allowed');
    if (!await approved('open_app', { app: appId, label: app.label })) {
      return { opened: false, denied: true, app: appId };
    }
    await launchApp(app.executable);
    await audit({ action: 'open_app', status: 'executed', app: appId });
    return { opened: true, app: appId, label: app.label };
  }

  async function openApprovedPath(args = {}) {
    ensureWindows();
    const resolved = await resolveProfilePath(args.path);
    if (!resolved.info.isDirectory()) {
      const extension = pathApi.extname(resolved.target).toLowerCase();
      if (!SAFE_DOCUMENT_EXTENSIONS.has(extension)) throw new Error('windows_file_type_not_allowed');
    }
    if (!await approved('open_path', { path: resolved.target })) {
      return { opened: false, denied: true, path: resolved.target };
    }
    const error = await openPath(resolved.target);
    if (error) throw new Error('windows_open_path_failed');
    await audit({ action: 'open_path', status: 'executed', path: resolved.target });
    return { opened: true, path: resolved.target };
  }

  async function openApprovedUrl(args = {}) {
    ensureWindows();
    const raw = String(args.url || '').trim();
    if (raw.length > 2048) throw new Error('windows_url_invalid');
    let url;
    try { url = new URL(raw); } catch { throw new Error('windows_url_invalid'); }
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('windows_url_protocol_not_allowed');
    if (!await approved('open_url', { url: url.toString() })) {
      return { opened: false, denied: true, url: url.toString() };
    }
    await openExternal(url.toString());
    await audit({ action: 'open_url', status: 'executed', url: url.toString() });
    return { opened: true, url: url.toString() };
  }

  async function execute(action, args = {}) {
    switch (String(action || '')) {
      case 'get_windows_info': return getSystemInfo();
      case 'list_windows_processes': return listProcesses();
      case 'list_directory': return listDirectory(args);
      case 'open_app': return openApprovedApp(args);
      case 'open_path': return openApprovedPath(args);
      case 'open_url': return openApprovedUrl(args);
      default: throw new Error('windows_action_not_allowed');
    }
  }

  return Object.freeze({ execute });
}

module.exports = {
  APP_ALLOWLIST,
  SAFE_DOCUMENT_EXTENSIONS,
  createWindowsControl,
  isWithin,
  parseTasklistOutput
};
