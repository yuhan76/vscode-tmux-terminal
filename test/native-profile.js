'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { configureNativeProfile } = require('../native-profile');

(async () => {
  const storage = fs.mkdtempSync(path.join(os.tmpdir(), 'tmux-native-profile-'));
  const title = 'Tmux Terminal: zsh';
  const values = { 'profiles.osx': { Custom: { path: '/bin/bash' }, Disabled: null } };
  const updates = [];
  const vscode = {
    ConfigurationTarget: { Global: 1 },
    workspace: {
      getConfiguration() {
        return {
          inspect(key) { return { globalValue: values[key] }; },
          async update(key, value, target) {
            assert.equal(target, 1);
            values[key] = value;
            updates.push(key);
          }
        };
      }
    }
  };
  const context = { extensionPath: path.resolve(__dirname, '..'), globalStorageUri: { fsPath: storage } };
  try {
    assert.equal(await configureNativeProfile(vscode, context, '/opt/homebrew/bin/tmux'), true);
    const profile = values['profiles.osx'][title];
    assert.equal(profile.path, '/opt/homebrew/bin/tmux');
    assert.deepEqual(profile.args, ['-L', 'vscode-integrated', '-f', path.join(storage, 'tmux.conf'), 'new-session']);
    assert.equal(fs.readFileSync(profile.args[3], 'utf8'), fs.readFileSync(path.join(context.extensionPath, 'tmux.conf'), 'utf8'));
    const script = path.join(storage, 'pane-drag.js');
    assert.ok(require('../package.json').files.includes('pane-drag.js'));
    assert.equal(fs.readFileSync(script, 'utf8'), fs.readFileSync(path.join(context.extensionPath, 'pane-drag.js'), 'utf8'));
    assert.equal(values['profiles.osx'].Custom.path, '/bin/bash');
    assert.equal(values['profiles.osx'].Disabled, null);
    assert.equal(values['defaultProfile.osx'], undefined, 'native registration does not change default selection');
    assert.ok(!profile.args.some(arg => arg.startsWith(context.extensionPath)), 'launch survives extension version removal');
    assert.equal(await configureNativeProfile(vscode, context, '/opt/homebrew/bin/tmux'), false);
    assert.equal(updates.length, 1, 'startup does not repeatedly update settings');
    fs.writeFileSync(profile.args[3], '# previous version');
    assert.equal(await configureNativeProfile(vscode, context, '/opt/homebrew/bin/tmux'), true);
    assert.equal(fs.readFileSync(profile.args[3], 'utf8'), fs.readFileSync(path.join(context.extensionPath, 'tmux.conf'), 'utf8'));
    // Upgrade an old native profile without replacing unrelated profile entries.
    values['profiles.osx'][title] = { path: '/old/tmux', args: ['-f', '/removed-extension/tmux.conf'] };
    await configureNativeProfile(vscode, context, '/opt/homebrew/bin/tmux');
    assert.deepEqual(values['profiles.osx'][title], profile);
  } finally {
    fs.rmSync(storage, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
