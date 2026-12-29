'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const vscode = require('vscode');
const { hasInstalledShortcuts, installShortcuts } = require('./keybindings');
const { configureNativeProfile } = require('./native-profile');
const { paste } = require('./clipboard');

const PROFILE_ID = 'tmux-terminal.zsh';
const PROFILE_TITLE = 'Tmux Terminal: zsh';
const LEGACY_PROFILE_TITLE = 'Tmux Panels: zsh';
const SOCKET_NAME = 'vscode-integrated';
const ENABLED_CONTEXT = 'tmuxTerminal.enabled';
const AUTO_SETUP_KEY = 'automaticDefaultConfigured';

const sequences = {
  splitRight: '\u0002%',
  splitDown: '\u0002"',
  focusLeft: '\u0002\u001b[D',
  focusRight: '\u0002\u001b[C',
  focusUp: '\u0002\u001b[A',
  focusDown: '\u0002\u001b[B',
  closePane: '\u0002X',
  insertNewline: '\u001b[13;2u'
};

function findExecutable(name, locations) {
  const candidates = [...locations];
  for (const directory of (process.env.PATH || '').split(path.delimiter)) {
    if (directory) candidates.push(path.join(directory, name));
  }
  for (const candidate of candidates) {
    try {
      fs.accessSync(candidate, fs.constants.X_OK);
      if (fs.statSync(candidate).isFile()) return candidate;
    } catch {
      // Try the next location.
    }
  }
  return undefined;
}

function findTmux() {
  return findExecutable('tmux', ['/opt/homebrew/bin/tmux', '/usr/local/bin/tmux', '/usr/bin/tmux']);
}

function findBrew() {
  return findExecutable('brew', ['/opt/homebrew/bin/brew', '/usr/local/bin/brew']);
}

function activate(context) {
  if (process.platform !== 'darwin') return;

  let installPromise;
  let installOutput;
  function refreshTmuxConfig(tmux) {
    return new Promise(resolve => {
      const child = spawn(tmux, ['-L', SOCKET_NAME, 'source-file', path.join(context.extensionPath, 'tmux.conf')], {
        stdio: 'ignore'
      });
      child.on('error', () => resolve());
      child.on('close', () => resolve());
    });
  }
  async function ensureTmux() {
    const existing = findTmux();
    if (existing) return existing;

    const brew = findBrew();
    if (!brew) {
      vscode.window.showErrorMessage('Tmux Terminal could not find tmux or Homebrew. Install Homebrew, then open a new terminal.');
      return undefined;
    }

    if (!installPromise) {
      installPromise = vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: 'Tmux Terminal: Installing tmux with Homebrew',
        cancellable: false
      }, async () => {
        if (!installOutput) {
          installOutput = vscode.window.createOutputChannel('Tmux Terminal');
          context.subscriptions.push(installOutput);
        }
        installOutput.appendLine(`Running ${brew} install --no-ask tmux`);
        await new Promise((resolve, reject) => {
          const child = spawn(brew, ['install', '--no-ask', 'tmux'], {
            env: {
              ...process.env,
              PATH: `${path.dirname(brew)}${path.delimiter}${process.env.PATH || ''}`,
              HOMEBREW_NO_ASK: '1'
            },
            stdio: ['ignore', 'pipe', 'pipe']
          });
          child.stdout.on('data', data => installOutput.append(data.toString()));
          child.stderr.on('data', data => installOutput.append(data.toString()));
          child.on('error', reject);
          child.on('close', code => code === 0 ? resolve() : reject(new Error(`brew install --no-ask tmux exited with code ${code}`)));
        });
        const installed = findTmux();
        if (!installed) throw new Error('Homebrew completed, but tmux was not found');
        return installed;
      }).catch(error => {
        installOutput?.appendLine(`\nInstallation failed: ${error.message}`);
        installOutput?.show(true);
        vscode.window.showErrorMessage(`Tmux Terminal could not install tmux: ${error.message}. See the Tmux Terminal output for details.`);
        return undefined;
      }).finally(() => { installPromise = undefined; });
    }
    return installPromise;
  }

  const updateEnabledContext = () => {
    const terminal = vscode.workspace.getConfiguration('terminal.integrated');
    return vscode.commands.executeCommand('setContext', ENABLED_CONTEXT,
      terminal.get('defaultProfile.osx') === PROFILE_TITLE);
  };
  void updateEnabledContext();
  context.subscriptions.push(vscode.workspace.onDidChangeConfiguration(event => {
    if (event.affectsConfiguration('terminal.integrated.defaultProfile.osx')) {
      void updateEnabledContext();
    }
  }));

  const profile = vscode.window.registerTerminalProfileProvider(PROFILE_ID, {
    async provideTerminalProfile() {
      const tmux = await ensureTmux();
      if (!tmux) return undefined;
      await configureNativeProfile(vscode, context, tmux);
      await refreshTmuxConfig(tmux);
      return new vscode.TerminalProfile({
        name: 'zsh',
        shellPath: tmux,
        shellArgs: ['-L', SOCKET_NAME, '-f', path.join(context.extensionPath, 'tmux.conf'), 'new-session']
      });
    }
  });
  context.subscriptions.push(profile);
  context.subscriptions.push(vscode.commands.registerCommand('tmuxTerminal.paste', () => paste(vscode)));

  for (const [name, text] of Object.entries(sequences)) {
    context.subscriptions.push(vscode.commands.registerCommand(`tmuxTerminal.${name}`, () =>
      vscode.commands.executeCommand('workbench.action.terminal.sendSequence', { text })
    ));
  }

  context.subscriptions.push(vscode.commands.registerCommand('tmuxTerminal.useAsDefault', async () => {
    const tmux = await ensureTmux();
    if (!tmux) return;
    await configureNativeProfile(vscode, context, tmux);
    await refreshTmuxConfig(tmux);
    const terminal = vscode.workspace.getConfiguration('terminal.integrated');
    const global = vscode.ConfigurationTarget.Global;
    await terminal.update('defaultProfile.osx', PROFILE_TITLE, global);
    await terminal.update('tabs.enabled', true, global);
    if (!terminal.get('automationProfile.osx')) {
      await terminal.update('automationProfile.osx', { path: '/bin/zsh' }, global);
    }
    await updateEnabledContext();
    await context.globalState.update(AUTO_SETUP_KEY, true);
    try {
      await installShortcuts(context.globalStorageUri.fsPath);
    } catch (error) {
      vscode.window.showWarningMessage(`Tmux Terminal could not install keyboard shortcuts: ${error.message || error}`);
    }
    vscode.window.showInformationMessage('Tmux Terminal is now the default terminal. Open a new terminal to use it.');
  }));

  context.subscriptions.push(vscode.commands.registerCommand('tmuxTerminal.installShortcuts', async () => {
    try {
      const added = await installShortcuts(context.globalStorageUri.fsPath);
      vscode.window.showInformationMessage(added
        ? 'Tmux Terminal keyboard shortcuts were added to your user keybindings.'
        : 'Tmux Terminal keyboard shortcuts are already installed.');
    } catch (error) {
      vscode.window.showErrorMessage(`Tmux Terminal could not install keyboard shortcuts: ${error.message || error}`);
    }
  }));

  // Early activation alone cannot prevent the workbench from creating a terminal
  // before contributed profiles are discovered. Persist a native profile for
  // subsequent window/folder startups, including upgrades with a setup marker.
  return (async () => {
    const terminal = vscode.workspace.getConfiguration('terminal.integrated');
    const current = terminal.get('defaultProfile.osx');
    if (current === LEGACY_PROFILE_TITLE) {
      await terminal.update('defaultProfile.osx', PROFILE_TITLE, vscode.ConfigurationTarget.Global);
      await updateEnabledContext();
    }
    const inspected = terminal.inspect('defaultProfile.osx');
    const workspaceOverride = inspected.workspaceValue !== undefined ||
      inspected.workspaceFolderValue !== undefined;
    // Persist our manifest default as well: terminal profile detection refreshes
    // its configuration schema during startup. Do this even for existing users
    // whose one-time setup marker was saved without an explicit default.
    if (current === PROFILE_TITLE && inspected.globalValue === undefined && !workspaceOverride) {
      await terminal.update('defaultProfile.osx', PROFILE_TITLE, vscode.ConfigurationTarget.Global);
    }
    if (terminal.get('defaultProfile.osx') === PROFILE_TITLE) {
      const tmux = findTmux();
      // A running tmux server ignores the updated -f file until it is sourced.
      if (tmux && await configureNativeProfile(vscode, context, tmux)) await refreshTmuxConfig(tmux);
      await installShortcuts(context.globalStorageUri.fsPath);
    }
    if (context.globalState.get(AUTO_SETUP_KEY)) return;

    const previousSetup = inspected.globalValue === PROFILE_TITLE ||
      inspected.globalValue === LEGACY_PROFILE_TITLE ||
      await hasInstalledShortcuts(context.globalStorageUri.fsPath);
    if (!previousSetup && !workspaceOverride && current !== PROFILE_TITLE) {
      await terminal.update('defaultProfile.osx', PROFILE_TITLE, vscode.ConfigurationTarget.Global);
    }
    if (terminal.get('defaultProfile.osx') === PROFILE_TITLE) {
      const tmux = findTmux();
      if (tmux) await configureNativeProfile(vscode, context, tmux);
      await terminal.update('tabs.enabled', true, vscode.ConfigurationTarget.Global);
      if (!terminal.get('automationProfile.osx')) {
        await terminal.update('automationProfile.osx', { path: '/bin/zsh' }, vscode.ConfigurationTarget.Global);
      }
      if (current !== PROFILE_TITLE) await installShortcuts(context.globalStorageUri.fsPath);
      await updateEnabledContext();
    }
    await context.globalState.update(AUTO_SETUP_KEY, true);
  })().catch(error => {
    vscode.window.showWarningMessage(`Tmux Terminal could not configure the default terminal: ${error.message || error}`);
  });
}

function deactivate() {}

module.exports = { activate, deactivate };
