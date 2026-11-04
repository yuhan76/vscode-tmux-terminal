'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { addShortcuts, installShortcuts } = require('../keybindings');

(async () => {
  const existing = '[\n  // Keep the user binding\n  {"key":"cmd+d","command":"my.command"}, // trailing comma is allowed\n]\n';
  const updated = addShortcuts(existing);
  assert.ok(updated.includes('"command":"my.command"'), 'existing shortcut remains');
  assert.ok(updated.includes('// Keep the user binding'), 'comments remain');
  assert.equal((updated.match(/Tmux Terminal shortcuts/g) || []).length, 1);
  assert.equal((updated.match(/"tmuxTerminal\.splitRight"/g) || []).length, 1);
  assert.equal(addShortcuts(updated), updated, 'running setup again is idempotent');
  const previous = updated.replace(/.*"command":"tmuxTerminal\.paste".*\n/, '');
  const upgraded = addShortcuts(previous);
  assert.ok(upgraded.includes('"command":"tmuxTerminal.paste"'), 'existing installs gain image paste');
  assert.equal((upgraded.match(/Tmux Terminal shortcuts/g) || []).length, 1);
  assert.equal((upgraded.match(/"tmuxTerminal\.splitRight"/g) || []).length, 1);
  assert.equal(addShortcuts(upgraded), upgraded, 'upgrade is idempotent');

  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tmux-terminal-shortcuts-'));
  try {
    const storage = path.join(root, 'User', 'globalStorage', 'local.tmux-terminal');
    const file = path.join(root, 'User', 'keybindings.json');
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, existing);
    assert.equal(await installShortcuts(storage), true);
    assert.equal(await installShortcuts(storage), false);
    assert.equal(await fs.readFile(file, 'utf8'), updated);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
