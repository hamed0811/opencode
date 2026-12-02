'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createWindowsControl, parseTasklistOutput } = require('../../desktop/windows-control.cjs');

test('tasklist parser returns process names, ids and memory only', () => {
  const rows = parseTasklistOutput(
    '"notepad.exe","1234","Console","1","10,000 K"\r\n' +
    '"explorer.exe","22","Console","1","80,000 K"\r\n'
  );
  assert.deepEqual(rows, [
    { name: 'notepad.exe', pid: '1234', memory: '10,000 K' },
    { name: 'explorer.exe', pid: '22', memory: '80,000 K' }
  ]);
});

test('Windows inspection reports only platform and hardware facts', async () => {
  const control = createWindowsControl({
    platform: 'win32',
    os: {
      homedir: () => 'C:\\Users\\Test',
      cpus: () => [{ model: 'Test CPU' }, { model: 'Test CPU' }],
      version: () => 'Windows test',
      arch: () => 'x64',
      totalmem: () => 1600,
      freemem: () => 800
    }
  });
  const result = await control.execute('get_windows_info');
  assert.equal(result.platform, 'Windows');
  assert.equal(result.processor, 'Test CPU');
  assert.equal(result.logicalProcessors, 2);
  assert.equal(result.memoryTotalBytes, 1600);
});

test('directory listing is read-only and restricted to the user profile', async t => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'tom-windows-control-'));
  t.after(() => fs.rm(home, { recursive: true, force: true }));
  await fs.mkdir(path.join(home, 'Documents'));
  await fs.writeFile(path.join(home, 'Documents', 'notes.txt'), 'private contents are not returned');
  const control = createWindowsControl({ platform: 'win32', homeDir: home });
  const result = await control.execute('list_directory', { path: 'Documents' });
  assert.deepEqual(result.entries, [
    { name: 'notes.txt', type: 'file' }
  ]);
  assert.equal(Object.hasOwn(result.entries[0], 'content'), false);
  await assert.rejects(control.execute('list_directory', { path: '../outside' }), /windows_path_outside_profile/);
});

test('process listing is read-only and bounded', async () => {
  const control = createWindowsControl({
    platform: 'win32',
    listProcesses: async () => Array.from({ length: 100 }, (_, index) => ({ name: 'app' + index, pid: String(index) }))
  });
  const result = await control.execute('list_windows_processes');
  assert.equal(result.processes.length, 80);
});

test('app launch requires approval and only uses the fixed allowlist', async () => {
  let launchCount = 0;
  let allowed = false;
  const control = createWindowsControl({
    platform: 'win32',
    requestApproval: async () => allowed,
    launchApp: async executable => { launchCount += 1; assert.equal(executable, 'notepad.exe'); }
  });
  const denied = await control.execute('open_app', { app: 'notepad' });
  assert.equal(denied.denied, true);
  assert.equal(launchCount, 0);
  allowed = true;
  const opened = await control.execute('open_app', { app: 'notepad' });
  assert.equal(opened.opened, true);
  assert.equal(launchCount, 1);
  await assert.rejects(control.execute('open_app', { app: 'powershell' }), /windows_app_not_allowed/);
});

test('opening a document requires approval and blocks executable files', async t => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'tom-open-path-'));
  t.after(() => fs.rm(home, { recursive: true, force: true }));
  await fs.writeFile(path.join(home, 'notes.txt'), 'content');
  await fs.writeFile(path.join(home, 'payload.exe'), 'not an executable');
  let openedPath = '';
  let allowed = false;
  const control = createWindowsControl({
    platform: 'win32',
    homeDir: home,
    requestApproval: async () => allowed,
    openPath: async target => { openedPath = target; return ''; }
  });
  await assert.rejects(control.execute('open_path', { path: 'payload.exe' }), /windows_file_type_not_allowed/);
  const denied = await control.execute('open_path', { path: 'notes.txt' });
  assert.equal(denied.denied, true);
  assert.equal(openedPath, '');
  allowed = true;
  const opened = await control.execute('open_path', { path: 'notes.txt' });
  assert.equal(opened.opened, true);
  assert.equal(await fs.realpath(openedPath), await fs.realpath(path.join(home, 'notes.txt')));
});

test('web links are limited to HTTP and HTTPS and require approval', async () => {
  let opened = '';
  const control = createWindowsControl({
    platform: 'win32',
    requestApproval: async () => true,
    openExternal: async url => { opened = url; }
  });
  await assert.rejects(control.execute('open_url', { url: 'file:///C:/Windows/win.ini' }), /windows_url_protocol_not_allowed/);
  const result = await control.execute('open_url', { url: 'https://example.com/path' });
  assert.equal(result.opened, true);
  assert.equal(opened, 'https://example.com/path');
});

test('unsupported systems and unknown Windows actions fail closed', async () => {
  const control = createWindowsControl({ platform: 'linux' });
  await assert.rejects(control.execute('get_windows_info'), /windows_control_unsupported/);
  await assert.rejects(control.execute('run_shell'), /windows_action_not_allowed/);
});
