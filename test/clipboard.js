'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');

(async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tmux-terminal-clipboard-test-'));
  try {
    let mode = 'image';
    let lastFile;
    let beforeReturn = () => {};
    const sandbox = {
      module: { exports: {} },
      require(id) {
        if (id === 'node:util') return {
          promisify: fn => (...args) => new Promise((resolve, reject) => {
            fn(...args, (error, stdout, stderr) => error ? reject(error) : resolve({ stdout, stderr }));
          })
        };
        if (id === 'node:os') return { tmpdir: () => root };
        if (id === 'node:child_process') return {
          execFile(executable, args, options, callback) {
            assert.equal(executable, '/usr/bin/osascript');
            assert.deepEqual(Array.from(args.slice(0, 3)), ['-l', 'JavaScript', '-e']);
            assert.equal(options.timeout, 10000);
            lastFile = args.at(-1);
            setImmediate(async () => {
              if (mode === 'image') await fs.writeFile(lastFile, 'mock PNG');
              beforeReturn();
              callback(mode === 'error' ? new Error('clipboard unavailable') : null, mode === 'image' ? 'image\n' : '', '');
            });
          }
        };
        return require(id);
      }
    };
    vm.runInNewContext(await fs.readFile(path.join(__dirname, '..', 'clipboard.js'), 'utf8'), sandbox);
    const { paste } = sandbox.module.exports;
    const sent = [];
    const commands = [];
    const warnings = [];
    const terminal = { sendText: (...args) => sent.push(args) };
    const vscode = {
      window: { activeTerminal: terminal, showWarningMessage: message => warnings.push(message) },
      commands: { executeCommand: async command => commands.push(command) }
    };
    await paste(vscode);
    assert.equal(sent.length, 1);
    assert.deepEqual(sent[0], [`\x1b[200~'${lastFile}'\x1b[201~`, false]);
    assert.ok((await fs.stat(lastFile)).isFile(), 'attachment survives paste');
    assert.equal((await fs.stat(path.dirname(lastFile))).mode & 0o077, 0, 'image directory is private');
    assert.equal(commands.length, 0);

    mode = 'text';
    await paste(vscode);
    assert.equal(commands.at(-1), 'workbench.action.terminal.paste');
    await assert.rejects(fs.stat(path.dirname(lastFile)), { code: 'ENOENT' });
    assert.equal(sent.length, 1, 'plain text uses native paste');

    mode = 'error';
    await paste(vscode);
    assert.ok(warnings[0].includes('clipboard unavailable'));
    assert.equal(commands.length, 2, 'native paste remains available after clipboard errors');
    await assert.rejects(fs.stat(path.dirname(lastFile)), { code: 'ENOENT' });

    mode = 'image';
    beforeReturn = () => { vscode.window.activeTerminal = undefined; };
    await paste(vscode);
    assert.equal(sent.length, 1, 'switching terminals during clipboard read cancels insertion');
    await paste(vscode);
    assert.equal(sent.length, 1, 'no active terminal is a no-op');

    const manifest = require('../package.json');
    assert.ok(manifest.files.includes('clipboard.js'));
    assert.ok(manifest.contributes.commands.some(c => c.command === 'tmuxTerminal.paste'));
    assert.ok(manifest.contributes.keybindings.some(b => b.key === 'cmd+v' && b.command === 'tmuxTerminal.paste' && b.when.includes('terminalFocus')));
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
