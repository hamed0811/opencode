'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');

class EncryptedSecretVault {
  constructor(options = {}) {
    if (!options.safeStorage || typeof options.safeStorage.encryptString !== 'function') throw new TypeError('safe_storage_required');
    if (typeof options.filePath !== 'string' || !options.filePath.trim()) throw new TypeError('vault_file_path_required');
    this.safeStorage = options.safeStorage;
    this.filePath = path.resolve(options.filePath);
    this.cache = null;
    this.queue = Promise.resolve();
  }
  async _load() {
    if (this.cache) return this.cache;
    if (!this.safeStorage.isEncryptionAvailable()) throw new Error('secure_storage_unavailable');
    try {
      const raw = await fs.readFile(this.filePath);
      const data = JSON.parse(this.safeStorage.decryptString(raw));
      this.cache = data && typeof data === 'object' && !Array.isArray(data) ? data : {};
    } catch (error) {
      if (error.code === 'ENOENT') this.cache = {};
      else throw new Error('secret_vault_unreadable');
    }
    return this.cache;
  }
  async _save() {
    const data = await this._load();
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    const temp = this.filePath + '.tmp';
    await fs.writeFile(temp, this.safeStorage.encryptString(JSON.stringify(data)), { mode: 0o600 });
    await fs.rename(temp, this.filePath);
  }
  async get(id) { const data = await this._load(); return data[id] || null; }
  async has(id) { return Boolean(await this.get(id)); }
  set(id, credentials) {
    this.queue = this.queue.catch(() => {}).then(async () => { const data = await this._load(); data[id] = credentials; await this._save(); });
    return this.queue;
  }
  delete(id) {
    this.queue = this.queue.catch(() => {}).then(async () => { const data = await this._load(); delete data[id]; await this._save(); });
    return this.queue;
  }
}
module.exports = { EncryptedSecretVault };
