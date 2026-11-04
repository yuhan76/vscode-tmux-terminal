'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');

const WHEN = 'terminalFocus && isMac && tmuxTerminal.enabled';
const MARKER = '// Tmux Terminal shortcuts';
const SHORTCUTS = [
  ['cmd+v', 'tmuxTerminal.paste'],
  ['cmd+d', 'tmuxTerminal.splitRight'],
  ['cmd+shift+d', 'tmuxTerminal.splitDown'],
  ['cmd+alt+left', 'tmuxTerminal.focusLeft'],
  ['cmd+alt+right', 'tmuxTerminal.focusRight'],
  ['cmd+alt+up', 'tmuxTerminal.focusUp'],
  ['cmd+alt+down', 'tmuxTerminal.focusDown'],
  ['cmd+w', 'tmuxTerminal.closePane'],
  ['shift+enter', 'workbench.action.terminal.sendSequence', { text: '\u001b[13;2u' }]
];

function findTopLevelArrayEnd(source) {
  let depth = 0;
  let inString = false;
  let inLineComment = false;
  let inBlockComment = false;
  let escaped = false;
  let lastToken = -1;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    const next = source[i + 1];
    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') { inBlockComment = false; i++; }
      continue;
    }
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') { inString = false; lastToken = i; }
      continue;
    }
    if (ch === '/' && next === '/') { inLineComment = true; i++; continue; }
    if (ch === '/' && next === '*') { inBlockComment = true; i++; continue; }
    if (ch === '"') { inString = true; lastToken = i; continue; }
    if (ch === '[') { depth++; lastToken = i; continue; }
    if (ch === ']') {
      depth--;
      if (depth === 0) return { close: i, lastToken };
      if (depth < 0) break;
      lastToken = i;
      continue;
    }
    if (depth > 0 && !/\s/.test(ch)) lastToken = i;
  }
  throw new Error('keybindings.json must contain a JSON array');
}

function addShortcuts(source) {
  const upgrading = source.includes(MARKER);
  if (upgrading && /"command"\s*:\s*"tmuxTerminal\.paste"/.test(source)) return source;
  const { close, lastToken } = findTopLevelArrayEnd(source);
  const shortcuts = upgrading ? SHORTCUTS.filter(([, command]) => command === 'tmuxTerminal.paste') : SHORTCUTS;
  const entries = shortcuts.map(([key, command, args]) => {
    const binding = { key, command, ...(args ? { args } : {}), when: WHEN };
    return '  ' + JSON.stringify(binding);
  });
  const needsComma = source[lastToken] !== '[' && source[lastToken] !== ',';
  const prefix = source.slice(0, lastToken + 1) + (needsComma ? ',' : '');
  return prefix + source.slice(lastToken + 1, close) +
    `\n${upgrading ? '' : `  ${MARKER}\n`}${entries.join(',\n')}\n` + source.slice(close);
}

function keybindingsPath(globalStoragePath) {
  if (path.basename(path.dirname(globalStoragePath)) !== 'globalStorage') {
    throw new Error('Could not locate the VS Code user profile');
  }
  const userDirectory = path.dirname(path.dirname(globalStoragePath));
  return path.join(userDirectory, 'keybindings.json');
}

async function hasInstalledShortcuts(globalStoragePath) {
  try {
    const source = await fs.readFile(keybindingsPath(globalStoragePath), 'utf8');
    return source.includes(MARKER) || source.includes('tmuxTerminal.');
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

async function installShortcuts(globalStoragePath) {
  const target = keybindingsPath(globalStoragePath);
  let source;
  try {
    source = await fs.readFile(target, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    source = '[]\n';
  }
  const updated = addShortcuts(source);
  if (updated === source) return false;
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, updated);
  return true;
}

module.exports = { addShortcuts, hasInstalledShortcuts, installShortcuts };
