'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

function sanitizeText(value) {
  return String(value || '')
    .replace(/\bsk-[A-Za-z0-9._-]{12,}\b/g, '[REDACTED_API_KEY]')
    .replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, '[REDACTED_API_KEY]')
    .replace(/\bgh[pousr]_[A-Za-z0-9]{20,}\b/g, '[REDACTED_TOKEN]')
    .replace(/\bgithub_pat_[A-Za-z0-9_]{20,}\b/g, '[REDACTED_TOKEN]')
    .replace(/\bxox[baprs]-[A-Za-z0-9-]{15,}\b/g, '[REDACTED_TOKEN]')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+\/-]{12,}/gi, '$1[REDACTED]');
}

function sanitize(value, key = '') {
  if (/(api.?key|secret|token|password|authorization|credential)/i.test(key)) return '[REDACTED]';
  if (typeof value === 'string') return sanitizeText(value);
  if (Array.isArray(value)) return value.map(item => sanitize(item));
  if (value && typeof value === 'object') {
    const output = {};
    for (const [childKey, child] of Object.entries(value)) output[childKey] = sanitize(child, childKey);
    return output;
  }
  return value;
}

function safeId(value) {
  const id = String(value || '').trim();
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(id)) throw new TypeError('workspace_id_invalid');
  return id;
}

class WorkspaceStore {
  constructor(rootPath) {
    if (typeof rootPath !== 'string' || !rootPath.trim()) throw new TypeError('workspace_path_required');
    this.rootPath = path.resolve(rootPath);
    this.queue = Promise.resolve();
  }

  _projectDir(projectId) { return path.join(this.rootPath, safeId(projectId)); }
  _runPath(projectId, runId) { return path.join(this._projectDir(projectId), 'runs', safeId(runId) + '.json'); }
  _memoryPath(projectId) { return path.join(this._projectDir(projectId), 'MEMORY.md'); }
  _eventsPath(projectId) { return path.join(this._projectDir(projectId), 'events.jsonl'); }

  _projectsPath() { return path.join(this.rootPath, 'projects.json'); }

  async listProjects() {
    await this.queue;
    let projects;
    try { projects = JSON.parse(await fs.readFile(this._projectsPath(), 'utf8')); }
    catch (error) {
      if (error.code !== 'ENOENT') throw new Error('workspace_projects_unreadable');
      projects = [];
    }
    const normalized = Array.isArray(projects) ? projects : [];
    if (!normalized.some(project => project.id === 'default')) {
      normalized.unshift({ id: 'default', name: 'پروژهٔ پیش‌فرض', createdAt: 0, updatedAt: 0 });
    }
    return normalized.filter(project => {
      try { safeId(project.id); return typeof project.name === 'string'; } catch { return false; }
    }).sort((a, b) => Number(a.createdAt) - Number(b.createdAt));
  }

  async createProject(name) {
    const label = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    if (label.length < 2) throw new TypeError('workspace_project_name_required');
    await this.queue;
    const projects = await this.listProjects();
    if (projects.some(project => project.name.toLocaleLowerCase() === label.toLocaleLowerCase())) {
      throw new Error('workspace_project_name_exists');
    }
    const id = 'p_' + crypto.randomUUID().replace(/-/g, '').slice(0, 20);
    const now = Date.now();
    const next = [...projects, { id, name: label, createdAt: now, updatedAt: now }];
    await this._atomicWrite(this._projectsPath(), JSON.stringify(next, null, 2));
    await fs.mkdir(this._projectDir(id), { recursive: true });
    return next[next.length - 1];
  }

  async _atomicWrite(filePath, data) {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const temp = filePath + '.' + crypto.randomUUID() + '.tmp';
    await fs.writeFile(temp, data, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
    await fs.rename(temp, filePath);
  }

  saveRun(projectId, snapshot) {
    const filePath = this._runPath(projectId, snapshot.id);
    const data = JSON.stringify(sanitize(snapshot), null, 2);
    this.queue = this.queue.catch(() => {}).then(() => this._atomicWrite(filePath, data));
    return this.queue;
  }

  async getRun(projectId, runId) {
    await this.queue;
    try { return JSON.parse(await fs.readFile(this._runPath(projectId, runId), 'utf8')); }
    catch (error) { if (error.code === 'ENOENT') return null; throw new Error('workspace_run_unreadable'); }
  }

  async listRuns(projectId, limit = 30) {
    await this.queue;
    const dir = path.join(this._projectDir(projectId), 'runs');
    let names;
    try { names = await fs.readdir(dir); } catch (error) { if (error.code === 'ENOENT') return []; throw error; }
    const files = names.filter(name => /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}\.json$/.test(name)).slice(0, 200);
    const rows = await Promise.all(files.map(async name => {
      try { return JSON.parse(await fs.readFile(path.join(dir, name), 'utf8')); } catch { return null; }
    }));
    return rows.filter(Boolean).sort((a, b) => Number(b.updatedAt || b.createdAt) - Number(a.updatedAt || a.createdAt)).slice(0, Math.max(1, Math.min(Number(limit) || 30, 100)));
  }

  appendEvent(projectId, event) {
    if (!event || typeof event.runId !== 'string' || typeof event.type !== 'string') return Promise.reject(new TypeError('workspace_event_invalid'));
    const line = JSON.stringify(sanitize(event)) + '\n';
    const filePath = this._eventsPath(projectId);
    this.queue = this.queue.catch(() => {}).then(async () => {
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await fs.appendFile(filePath, line, { encoding: 'utf8', mode: 0o600, flag: 'a' });
    });
    return this.queue;
  }

  async listEvents(projectId, options = {}) {
    await this.queue;
    let raw;
    try { raw = await fs.readFile(this._eventsPath(projectId), 'utf8'); }
    catch (error) { if (error.code === 'ENOENT') return []; throw error; }
    const rows = raw.split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line));
    const filtered = options.runId ? rows.filter(row => row.runId === options.runId) : rows;
    const limit = Math.max(1, Math.min(Number(options.limit) || 300, 2000));
    return filtered.slice(-limit);
  }

  async saveMemory(projectId, memory) {
    const text = sanitizeText(String(memory || '')).trim();
    if (text.length > 100000) throw new RangeError('workspace_memory_too_large');
    await this._atomicWrite(this._memoryPath(projectId), text + '\n');
    return { saved: true, characters: text.length };
  }

  async recoverInterruptedRuns(projectId) {
    const runs = await this.listRuns(projectId, 100);
    const recovered = [];
    for (const run of runs) {
      if (run.status === 'running' || run.status === 'queued') {
        run.status = 'paused';
        run.lastError = 'app_closed_before_run_finished';
        run.updatedAt = Date.now();
        await this.saveRun(projectId, run);
        recovered.push(run.id);
      }
    }
    return recovered;
  }

  async getMemory(projectId) {
    try { return await fs.readFile(this._memoryPath(projectId), 'utf8'); }
    catch (error) { if (error.code === 'ENOENT') return ''; throw new Error('workspace_memory_unreadable'); }
  }
}

module.exports = { WorkspaceStore, safeId, sanitizeText, sanitize };
