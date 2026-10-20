'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const extensionPath = path.resolve(__dirname, '..');
const commands = new Map();
const sent = [];
const updated = [];
const settings = new Map();
settings.set('defaultProfile.osx', 'Tmux Panels: zsh');
let provider;
let configurationListener;

class TerminalProfile {
  constructor(options) { this.options = options; }
}

const vscode = {
  TerminalProfile,
  ConfigurationTarget: { Global: 1 },
  ProgressLocation: { Notification: 15 },
  window: {
    registerTerminalProfileProvider(id, value) {
      assert.equal(id, 'tmux-terminal.zsh');
      provider = value;
      return { dispose() {} };
    },
    showErrorMessage(message) { throw new Error(message); },
    showInformationMessage() {},
    showWarningMessage(message) { throw new Error(message); }
  },
  commands: {
    registerCommand(id, callback) {
      commands.set(id, callback);
      return { dispose() {} };
    },
    async executeCommand(id, ...args) { sent.push([id, ...args]); }
  },
  workspace: {
    onDidChangeConfiguration(callback) {
      configurationListener = callback;
      return { dispose() {} };
    },
    getConfiguration(section) {
      assert.equal(section, 'terminal.integrated');
      return {
        get(key) { return settings.get(key); },
        inspect(key) { return { globalValue: settings.get(key) }; },
        async update(key, value, target) {
          updated.push([key, value, target]);
          settings.set(key, value);
        }
      };
    }
  }
};

const sandbox = {
  module: { exports: {} },
  require(id) {
    if (id === 'vscode') return vscode;
    if (id === './native-profile') return require('../native-profile');
    if (id === './keybindings') return { hasInstalledShortcuts: async () => false, installShortcuts: async () => true };
    return require(id);
  },
  process
};
vm.runInNewContext(fs.readFileSync(path.join(extensionPath, 'extension.js'), 'utf8'), sandbox);
sandbox.module.exports.activate({
  extensionPath,
  globalStorageUri: { fsPath: '/tmp/User/globalStorage/local.tmux-terminal' },
  globalState: { get() { return undefined; }, async update() {} },
  subscriptions: []
});

assert.ok(provider, 'terminal profile provider registered');
(async () => {
  await new Promise(setImmediate);
  assert.equal(settings.get('defaultProfile.osx'), 'Tmux Terminal: zsh', 'old profile is migrated');
  const profile = (await provider.provideTerminalProfile()).options;
  assert.ok(profile.shellPath.endsWith('/tmux'));
  assert.ok(fs.existsSync(profile.shellPath));
  assert.equal(profile.shellArgs[0], '-L');
  assert.equal(profile.shellArgs[1], 'vscode-integrated');
  assert.equal(profile.shellArgs[2], '-f');
  assert.ok(fs.existsSync(profile.shellArgs[3]), 'bundled tmux configuration exists');
  assert.equal(profile.shellArgs[4], 'new-session');

  await commands.get('tmuxTerminal.splitRight')();
  await commands.get('tmuxTerminal.insertNewline')();
  const sequences = sent.filter(([id]) => id === 'workbench.action.terminal.sendSequence');
  assert.equal(sequences[0][1].text, '\u0002%');
  assert.equal(sequences[1][1].text, '\u001b[13;2u');
  assert.ok(sent.some(([id, key, enabled]) => id === 'setContext' && key === 'tmuxTerminal.enabled' && enabled === false));
  await commands.get('tmuxTerminal.useAsDefault')();
  assert.ok(updated.some(([key, value]) => key === 'defaultProfile.osx' && value === 'Tmux Terminal: zsh'));
  assert.ok(updated.some(([key, value]) => key === 'automationProfile.osx' && value.path === '/bin/zsh'));
  assert.ok(sent.some(([id, key, enabled]) => id === 'setContext' && key === 'tmuxTerminal.enabled' && enabled === true));
  assert.ok(!updated.some(([key]) => key === 'defaultLocation'), 'terminal location is unchanged');
  assert.ok(!sent.some(([id]) => id === 'vscode.moveViews'), 'terminal view is not moved');
  await commands.get('tmuxTerminal.useAsDefault')();
  assert.ok(!sent.some(([id]) => id === 'vscode.moveViews'));
  assert.ok(configurationListener, 'configuration change listener registered');
})().catch(error => { console.error(error); process.exitCode = 1; });
