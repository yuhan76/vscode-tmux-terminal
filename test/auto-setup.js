'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const extensionPath = path.resolve(__dirname, '..');
const defaultProfile = 'Tmux Terminal: zsh';

function activateHarness(initialProfile, priorShortcuts = false) {
  const values = new Map();
  if (initialProfile !== undefined) values.set('defaultProfile.osx', initialProfile);
  const state = new Map();
  const updates = [];
  const contexts = [];
  let shortcutsInstalled = 0;
  let provider;
  const config = {
    get(key) { return values.has(key) ? values.get(key) : key === 'defaultProfile.osx' ? defaultProfile : undefined; },
    inspect(key) { return { globalValue: values.get(key) }; },
    async update(key, value, target) {
      assert.equal(target, 1);
      values.set(key, value);
      updates.push([key, value]);
    }
  };
  const vscode = {
    ConfigurationTarget: { Global: 1 },
    window: {
      registerTerminalProfileProvider(id, value) {
        assert.equal(id, 'tmux-terminal.zsh');
        provider = value;
        return { dispose() {} };
      },
      showWarningMessage(message) { throw new Error(message); },
      showInformationMessage() {},
      showErrorMessage(message) { throw new Error(message); }
    },
    workspace: {
      getConfiguration(section) { assert.equal(section, 'terminal.integrated'); return config; },
      onDidChangeConfiguration() { return { dispose() {} }; }
    },
    commands: {
      registerCommand() { return { dispose() {} }; },
      async executeCommand(id, key, enabled) {
        if (id === 'setContext') contexts.push([key, enabled]);
      }
    }
  };
  const sandbox = {
    module: { exports: {} },
    process: { platform: 'darwin', env: { PATH: '' } },
    require(id) {
      if (id === 'vscode') return vscode;
      if (id === './keybindings') return {
        hasInstalledShortcuts: async () => priorShortcuts,
        installShortcuts: async () => { shortcutsInstalled++; return true; }
      };
      return require(id);
    }
  };
  vm.runInNewContext(fs.readFileSync(path.join(extensionPath, 'extension.js'), 'utf8'), sandbox);
  const context = {
    extensionPath,
    globalStorageUri: { fsPath: '/tmp/User/globalStorage/local.tmux-terminal' },
    globalState: {
      get(key) { return state.get(key); },
      async update(key, value) { state.set(key, value); }
    },
    subscriptions: []
  };
  const activate = () => sandbox.module.exports.activate(context);
  return { activate, values, state, updates, contexts, get provider() { return provider; }, get shortcutsInstalled() { return shortcutsInstalled; } };
}

async function settle() {
  await new Promise(setImmediate);
  await new Promise(setImmediate);
}

(async () => {
  const fresh = activateHarness('zsh');
  fresh.activate();
  await settle();
  assert.ok(fresh.provider, 'profile is registered');
  assert.equal(fresh.values.get('defaultProfile.osx'), defaultProfile);
  assert.equal(fresh.values.get('tabs.enabled'), true);
  assert.equal(fresh.values.get('automationProfile.osx').path, '/bin/zsh');
  assert.equal(fresh.shortcutsInstalled, 1);
  assert.equal(fresh.state.get('automaticDefaultConfigured'), true);
  fresh.values.set('defaultProfile.osx', 'zsh');
  fresh.activate();
  await settle();
  assert.equal(fresh.values.get('defaultProfile.osx'), 'zsh', 'later user change is preserved');

  const noExplicitProfile = activateHarness();
  noExplicitProfile.activate();
  await settle();
  assert.equal(noExplicitProfile.values.has('defaultProfile.osx'), false, 'manifest default is enough');
  assert.equal(noExplicitProfile.shortcutsInstalled, 1);
  assert.ok(noExplicitProfile.contexts.some(([key, enabled]) => key === 'tmuxTerminal.enabled' && enabled));

  const previousUser = activateHarness('zsh', true);
  previousUser.activate();
  await settle();
  assert.equal(previousUser.values.get('defaultProfile.osx'), 'zsh', 'upgrade preserves a previous choice');
})().catch(error => { console.error(error); process.exitCode = 1; });
