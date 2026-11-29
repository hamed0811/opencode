'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Electron entry page uses relative local assets and packages runtime modules', () => {
  const root = path.resolve(__dirname, '../..');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const asset of ['styles.css', 'desktop-companion.css', 'app.js', 'desktop-companion.js']) {
    assert.match(html, new RegExp(`(?:href|src)="\\./${asset}"`), asset + ' must use a relative path');
    assert.equal(fs.existsSync(path.join(root, asset)), true, asset + ' must exist');
  }
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.ok(pkg.build.files.includes('runtime/**/*'));
  assert.ok(pkg.build.files.includes('desktop/**/*'));
});
