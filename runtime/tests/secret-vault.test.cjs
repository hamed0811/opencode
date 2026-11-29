'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { EncryptedSecretVault } = require('../../desktop/secret-vault.cjs');

test('encrypted vault persists secrets without plaintext on disk', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'council-vault-'));
  const filePath = path.join(dir, 'secrets.enc');
  const safeStorage = {
    isEncryptionAvailable: () => true,
    encryptString: value => Buffer.from(value.split('').reverse().join(''), 'utf8'),
    decryptString: value => Buffer.from(value).toString('utf8').split('').reverse().join('')
  };
  try {
    const vault = new EncryptedSecretVault({ safeStorage, filePath });
    await vault.set('instagram', { accessToken: 'very-secret-token' });
    assert.deepEqual(await vault.get('instagram'), { accessToken: 'very-secret-token' });
    const onDisk = await fs.readFile(filePath, 'utf8');
    assert.equal(onDisk.includes('very-secret-token'), false);
    const restarted = new EncryptedSecretVault({ safeStorage, filePath });
    assert.deepEqual(await restarted.get('instagram'), { accessToken: 'very-secret-token' });
    await restarted.delete('instagram');
    assert.equal(await restarted.get('instagram'), null);
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});
