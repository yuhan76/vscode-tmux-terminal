'use strict';

const assert = require('node:assert/strict');
const EventEmitter = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createHarness(hasBrew) {
  let installed = false;
  let installations = 0;
  let provider;
  const errors = [];
  const log = [];
  const commands = new Map();
  const fakeFs = {
    constants: fs.constants,
    accessSync(file) {
      if (file === '/opt/homebrew/bin/brew' && hasBrew) return;
      if (file === '/opt/homebrew/bin/tmux' && installed) return;
      throw new Error('missing');
    },
    statSync() { return { isFile: () => true }; }
  };
  const fakeSpawn = (file, args, options) => {
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    if (file === '/opt/homebrew/bin/tmux') {
      assert.equal(args[2], 'source-file');
      process.nextTick(() => child.emit('close', 0));
      return child;
    }
    assert.equal(file, '/opt/homebrew/bin/brew');
    assert.deepEqual(Array.from(args), ['install', '--no-ask', 'tmux']);
    assert.equal(options.env.HOMEBREW_NO_ASK, '1');
    assert.equal(options.stdio[0], 'ignore');
    installations++;
    process.nextTick(() => {
      installed = true;
      child.stdout.emit('data', Buffer.from('installed tmux\n'));
      child.emit('close', 0);
    });
    return child;
  };
  const vscode = {
    ProgressLocation: { Notification: 15 },
    ConfigurationTarget: { Global: 1 },
    TerminalProfile: class { constructor(options) { this.options = options; } },
    window: {
      registerTerminalProfileProvider(id, value) {
        assert.equal(id, 'tmux-terminal.zsh');
        provider = value;
        return { dispose() {} };
      },
      withProgress(options, callback) {
        assert.equal(options.location, 15);
        return callback();
      },
      createOutputChannel() {
        return {
          appendLine(message) { log.push(message); },
          append(message) { log.push(message); },
          show() {},
          dispose() {}
        };
      },
      showErrorMessage(message) { errors.push(message); },
      showWarningMessage(message) { errors.push(message); },
      showInformationMessage() {}
    },
    workspace: {
      onDidChangeConfiguration() { return { dispose() {} }; },
      getConfiguration() {
        return { get() { return undefined; }, inspect() { return {}; }, async update() {} };
      }
    },
    commands: {
      registerCommand(id, callback) {
        commands.set(id, callback);
        return { dispose() {} };
      },
      async executeCommand() {}
    }
  };
  const sandbox = {
    module: { exports: {} },
    process: { platform: 'darwin', env: { PATH: '' } },
    require(id) {
      if (id === 'vscode') return vscode;
      if (id === './native-profile') return require('../native-profile');
      if (id === 'node:fs') return fakeFs;
      if (id === 'node:child_process') return { spawn: fakeSpawn };
      if (id === './keybindings') return { hasInstalledShortcuts: async () => false, installShortcuts: async () => true };
      return require(id);
    }
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'extension.js'), 'utf8'), sandbox);
  sandbox.module.exports.activate({
    extensionPath: path.join(__dirname, '..'),
    globalStorageUri: { fsPath: '/tmp/User/globalStorage/local.tmux-terminal' },
    globalState: { get() { return undefined; }, async update() {} },
    subscriptions: []
  });
  return { get provider() { return provider; }, commands, errors, log, get installations() { return installations; } };
}

(async () => {
  const working = createHarness(true);
  const [first, second] = await Promise.all([
    working.provider.provideTerminalProfile(),
    working.provider.provideTerminalProfile()
  ]);
  assert.equal(working.installations, 1, 'concurrent terminals share one installation');
  assert.equal(first.options.shellPath, '/opt/homebrew/bin/tmux');
  assert.equal(second.options.shellPath, '/opt/homebrew/bin/tmux');
  assert.ok(working.log.some(line => line.includes('installed tmux')));
  assert.deepEqual(working.errors, []);
  await working.commands.get('tmuxTerminal.useAsDefault')();
  assert.equal(working.installations, 1, 'already installed tmux is reused');

  const missingBrew = createHarness(false);
  assert.equal(await missingBrew.provider.provideTerminalProfile(), undefined);
  assert.equal(missingBrew.installations, 0);
  assert.ok(missingBrew.errors[0].includes('Homebrew'));
})().catch(error => { console.error(error); process.exitCode = 1; });
