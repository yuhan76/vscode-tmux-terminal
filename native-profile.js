'use strict';

const fs = require('node:fs');
const path = require('node:path');

const PROFILE_TITLE = 'Tmux Terminal: zsh';

async function configureNativeProfile(vscode, context, tmux) {
  // A native profile is available to the workbench before extension activation
  // and contributed-profile discovery. Keep its config outside the versioned
  // extension directory so an update cannot invalidate the next startup.
  const scriptChanged = syncFile(context, 'pane-drag.js');
  const configChanged = syncFile(context, 'tmux.conf');
  const configPath = path.join(context.globalStorageUri.fsPath, 'tmux.conf');

  const terminal = vscode.workspace.getConfiguration('terminal.integrated');
  const profiles = terminal.inspect('profiles.osx').globalValue || {};
  const profile = {
    path: tmux,
    args: ['-L', 'vscode-integrated', '-f', configPath, 'new-session'],
    overrideName: true
  };
  if (JSON.stringify(profiles[PROFILE_TITLE]) !== JSON.stringify(profile)) {
    await terminal.update('profiles.osx', { ...profiles, [PROFILE_TITLE]: profile }, vscode.ConfigurationTarget.Global);
  }
  return scriptChanged || configChanged;
}

function syncFile(context, name) {
  const configPath = path.join(context.globalStorageUri.fsPath, name);
  const source = fs.readFileSync(path.join(context.extensionPath, name), 'utf8');
  let existing;
  try {
    existing = fs.readFileSync(configPath, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (existing !== source) {
    fs.mkdirSync(context.globalStorageUri.fsPath, { recursive: true });
    const temporary = `${configPath}.tmp`;
    fs.writeFileSync(temporary, source);
    fs.renameSync(temporary, configPath);
  }
  return existing !== source;
}

module.exports = { configureNativeProfile };
